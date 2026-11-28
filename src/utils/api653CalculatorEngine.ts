export type UnitSystem = 'US' | 'SI';

export type ComplianceStatus = 'CUMPLE' | 'ADVERTENCIA' | 'NO CUMPLE';

export type StepId = 1 | 2 | 3 | 4 | 5;
export type EvaluatedStepsMap = Record<StepId, boolean>;

export const ALL_STEPS_EVALUATED: EvaluatedStepsMap = {
  1: true,
  2: true,
  3: true,
  4: true,
  5: true,
};

export const NO_STEPS_EVALUATED: EvaluatedStepsMap = {
  1: false,
  2: false,
  3: false,
  4: false,
  5: false,
};

export interface EngineeringAdvisory {
  id: string;
  severity: 'ADVERTENCIA' | 'INFO';
  title: string;
  detail: string;
}

export interface Api653NumericRange {
  min: number;
  max: number;
  step: number;
  label: string;
}

export interface Api653InputValidationIssue {
  id: string;
  step: StepId;
  field: string;
  severity: 'ERROR' | 'ADVERTENCIA';
  message: string;
  courseNumber?: number;
}

export interface Api653InputLimits {
  diameter: Api653NumericRange;
  totalHeight: Api653NumericRange;
  liquidHeight: Api653NumericRange;
  specificGravity: Api653NumericRange;
  metalTemp: Api653NumericRange;
  yieldStrength: Api653NumericRange;
  tensileStrength: Api653NumericRange;
  yearsSinceLastInspection: Api653NumericRange;
  yearsSinceConstruction: Api653NumericRange;
  windSpeed: Api653NumericRange;
  unstiffenedHeight: Api653NumericRange;
  stiffenerZReal: Api653NumericRange;
  seismicSds: Api653NumericRange;
  seismicSd1: Api653NumericRange;
  hotTapThicknessRead: Api653NumericRange;
  hotTapLiquidHead: Api653NumericRange;
  steelCarbonPct: Api653NumericRange;
  steelManganesePct: Api653NumericRange;
  steelCrMoVPct: Api653NumericRange;
  steelNiCuPct: Api653NumericRange;
  lowestOneDayMeanTemp: Api653NumericRange;
  courseHeight: Api653NumericRange;
  jointEfficiency: Api653NumericRange;
  plateThickness: Api653NumericRange;
  pitRemainingRead: Api653NumericRange;
  pitVerticalSum8in: Api653NumericRange;
  pitSpacing: Api653NumericRange;
  distortion: Api653NumericRange;
  bottomThickness: Api653NumericRange;
  operatingIntervalOr: Api653NumericRange;
  corrosionRate: Api653NumericRange;
  cpPotentialMv: Api653NumericRange;
  annularThickness: Api653NumericRange;
  chimeProjection: Api653NumericRange;
  roofThickness: Api653NumericRange;
  roofFramingLossPct: Api653NumericRange;
  floatingSealGapMax: Api653NumericRange;
  cosineR2: Api653NumericRange;
  settlementMeasured: Api653NumericRange;
  settlementRadius: Api653NumericRange;
  nozzleDistToBottomWeld: Api653NumericRange;
  nozzleRepadThickness: Api653NumericRange;
  hydroTestDurationHours: Api653NumericRange;
  vacuumBoxPressurePsi: Api653NumericRange;
  maxDesignTemp: Api653NumericRange;
}

export type ConstructionStandard =
  | 'API650_STD'
  | 'API12C'
  | 'RIVETED_BUTT'
  | 'RIVETED_LAP'
  | 'UNKNOWN';

export type BrittleToughnessGroup =
  | 'DESCONOCIDO_PRE1960'
  | 'A283C_A36'
  | 'A516_NORMALIZADO';

export type RoofStructureType =
  | 'FIJO_CONICO'
  | 'FLOTANTE_EXTERNO'
  | 'FLOTANTE_INTERNO';

export interface ShellCourseInput {
  id: string;
  courseNumber: number;
  height: number; // ft (US) or m (SI)
  jointEfficiency: number; // E: 0.35 - 1.00
  tNom: number; // in (US) or mm (SI)
  tPrev: number; // in (US) or mm (SI)
  t1: number; // average corroded thickness read, in or mm
  t2: number; // minimum point thickness read, in or mm
  isLocalCorrosion: boolean; // false = anillo completo (0), true = area local (1)
}

export interface Api653CalculatorInput {
  unitSystem: UnitSystem;
  // Paso 1.1
  tag: string;
  constructionStandard: ConstructionStandard;
  useVariableDesignPoint: boolean;
  diameter: number; // ft or m
  liquidHeight: number; // ft or m
  totalHeight: number; // ft or m
  specificGravity: number; // G
  evalHydroTest: boolean;
  metalTemp: number; // deg F or deg C
  unknownMaterial: boolean;
  yieldStrength: number; // Y, psi or MPa
  tensileStrength: number; // T_uts, psi or MPa
  yearsSinceLastInspection: number; // dt_rec
  yearsSinceConstruction: number; // dt_tot
  // Paso 1.2 Viento y Rigidizador
  windSpeed: number; // mph or km/h
  unstiffenedHeight: number; // H_sin_rig, ft or m
  stiffenerZReal: number; // Z_real, in3 or cm3
  // Paso 1.3 Sismo y Anclajes (API 650 Anexo E)
  evalSeismic: boolean;
  anchorsGoodCondition: boolean;
  seismicSds: number; // g
  seismicSd1: number; // g
  // Paso 1.4 Hot Tapping y Carbono Equivalente (Secc. 9.14)
  evalHotTap: boolean;
  hotTapThicknessRead: number; // in or mm
  hotTapLiquidHead: number; // ft or m
  steelCarbonPct: number; // %
  steelManganesePct: number; // %
  steelCrMoVPct: number; // %
  steelNiCuPct: number; // %
  // Paso 1.5 Fractura Fragil (Seccion 5)
  evalBrittleFracture: boolean;
  lowestOneDayMeanTemp: number; // deg F or deg C
  brittleToughnessGroup: BrittleToughnessGroup;
  hasHydrotestOrServiceExempt: boolean;
  // Paso 2.1 Anillos
  courses: ShellCourseInput[];
  // Paso 2.2 Picaduras
  pittingCourseId: string;
  pitRemainingRead: number; // in or mm
  pitVerticalSum8in: number; // in or mm
  pitSpacing: number; // in or mm
  // Paso 2.3 Distorsiones de Envolvente (Secc. 10.5.3 - 10.5.5)
  peakingMeasured: number; // in or mm
  bandingMeasured: number; // in or mm
  outOfRoundnessMeasured: number; // in or mm
  // Paso 3.1 Fondo y MRT + Proteccion Catodica (Secc. 4.4.3)
  rtBcRead: number; // bottom soil-side min thickness read, in or mm
  rtIpRead: number; // bottom product-side min thickness read, in or mm
  operatingIntervalOr: number; // years
  topCorrosionRateStPr: number; // in/yr or mm/yr
  bottomCorrosionRateUPr: number; // in/yr or mm/yr
  hasRpbOrCoating: boolean;
  evalCathodicProtection: boolean;
  cpPotentialMv: number; // mV CSE (ej. -920)
  // Paso 3.2 Zona Critica
  hasCriticalZoneDefect: boolean;
  // Paso 3.3 Placa Anular, Techo y Sellos (Secc. 4.2 / 4.4.6 / Anexo H)
  annularThicknessRead: number; // in or mm
  chimeProjection: number; // in or mm
  roofType: RoofStructureType;
  roofAvgThicknessRead: number; // in or mm
  roofHasPerforations: boolean;
  roofFramingLossPct: number; // % section loss in rafters/columns
  floatingSealGapMax: number; // in or mm
  // Paso 4 Asentamientos y Verticalidad
  cosineR2: number;
  outOfPlaneMeasuredS: number; // in or mm
  edgeRadius: number; // R_borde, ft or m
  edgeWeldOrientation: 'perpendicular' | 'parallel';
  edgeSettlementMeasured: number; // Bew_med, in or mm
  internalRadius: number; // R_int, ft or m
  internalSettlementMeasured: number; // BB_med, in or mm
  plumbnessMeasured: number; // in or mm
  // Paso 5.2 Referencia Reparaciones, Boquillas y Prueba Secc. 12
  repairRefCourseId: string;
  nozzleDistToBottomWeld: number; // in or mm
  nozzleRepadThickness: number; // in or mm
  hydroTestDurationHours: number; // h
  vacuumBoxPressurePsi: number; // psi
  hydroExemptReviewedByEng: boolean;
  // Paso 5.4 Seccion 13
  api653Edition: string;
  interventionType: 'Reconstruccion' | 'Alteracion' | 'Reubicacion';
  completionDate: string;
  contractorName: string;
  maxDesignTemp: number; // deg F or deg C
  hydroTestStatus: string;
  checklistBlock1: boolean[];
  checklistBlock2: boolean[];
  checklistBlock3: boolean[];
}

export interface ShellCourseResult {
  id: string;
  courseNumber: number;
  height: number;
  liquidHeightAtBottom: number; // H_anillo
  allowableStressS: number; // S_inf or S_sup
  allowableHydroStressSt: number; // S_t_inf or S_t_sup (Table 4-1)
  jointEfficiency: number;
  isLocalCorrosion: boolean;
  tNom: number;
  tPrevRead: number;
  t1Read: number;
  t2Read: number;
  tPrevCorr: number;
  t1Corr: number;
  t2Corr: number;
  criticalLengthL: number; // in or mm
  tMinOneFoot: number;
  tMin: number;
  tMinVdp: number | null; // API 653 Sec. 4.3.3.2 / API 650 5.6.4
  tMinHydro: number | null;
  tMinGovernedByFloor: boolean;
  hMaxCourse: number;
  hMaxTotalTank: number;
  hMaxHydroTank: number | null;
  crShortTerm: number;
  crLongTerm: number;
  crCritical: number;
  rca: number;
  remainingLife: number;
  passT1: boolean;
  passT2: boolean;
  passHydro: boolean;
  rangeError: boolean;
  status: ComplianceStatus;
}

export interface Api653EvaluationResult {
  unitLabels: {
    lenSmall: string; // in | mm
    lenLarge: string; // ft | m
    stress: string; // psi | MPa
    temp: string; // deg F | deg C
    wind: string; // mph | km/h
    secMod: string; // in3 | cm3
    rate: string; // in/anio | mm/anio
  };
  factorUt: number;
  recommendedJointEfficiency: number;
  isRivetedShell: boolean;
  sInf: number;
  sSup: number;
  sTInf: number;
  sTSup: number;
  effectiveY: number;
  effectiveTuts: number;
  // Wind
  tSupCorr: number;
  transformedHeightHtr: number;
  h1Base: number;
  h1Adjusted: number;
  zRequired: number;
  windHeightPass: boolean;
  windZPass: boolean;
  windStatus: ComplianceStatus;
  // Seismic Quantitative (Anexo E)
  seismicAspectRatioHD: number;
  seismicAnchorageRatioJ: number;
  seismicSloshingWave: number;
  seismicFreeboardAvailable: number;
  seismicFreeboardPass: boolean;
  seismicStabilityPass: boolean;
  seismicStatus: ComplianceStatus;
  // Hot Tapping & CE
  hotTapThicknessCorr: number;
  hotTapMinThickReq: number;
  hotTapMinHeadReq: number;
  hotTapPass: boolean;
  carbonEquivalentPct: number;
  ceWithinStandardLimit: boolean;
  hotTapStatus: ComplianceStatus;
  // Brittle Fracture (Seccion 5)
  brittleMembraneStress: number;
  brittleExemption7000Pass: boolean;
  brittleMdmtRequired: number;
  brittleTempPass: boolean;
  brittleStatus: ComplianceStatus;
  // Courses & VDP
  diameterExceedsOneFootLimit: boolean;
  vdpActive: boolean;
  vdpCourse1Thick: number | null;
  courseResults: ShellCourseResult[];
  bottleneckCourseByHmax: ShellCourseResult | null;
  bottleneckCourseByRl: ShellCourseResult | null;
  tankMaxFillHeightHmax: number;
  tankMaxHydroHeightHt: number | null;
  shellStatus: ComplianceStatus;
  // Pitting
  pittingRefCourse: ShellCourseResult | null;
  pitRemCorr: number;
  pitMinReq: number;
  pitMaxSumReq: number;
  pitInteractionThreshold: number;
  pitPassThickness: boolean;
  pitPassSum: boolean;
  pitHasInteraction: boolean;
  pittingStatus: ComplianceStatus;
  // Shell Distortions (Seccion 10.5.3 - 10.5.5)
  peakingLimit: number;
  bandingLimit: number;
  outOfRoundnessLimit: number;
  peakingPass: boolean;
  bandingPass: boolean;
  outOfRoundnessPass: boolean;
  shellDistortionStatus: ComplianceStatus;
  // Bottom & Cathodic Protection
  rtBcCorr: number;
  rtIpCorr: number;
  minBottomCurrentCorr: number;
  mrtProjected: number;
  mrtMinRequired: number;
  bottomMrtStatus: ComplianceStatus;
  cpLimitMv: number;
  cpPass: boolean;
  cpStatus: ComplianceStatus;
  criticalZoneStatus: ComplianceStatus;
  // Annular, Roof & Seals
  annularCorr: number;
  annularCourse1Stress: number;
  annularTableRef: string;
  annularMinReq: number;
  chimeMinReq: number;
  annularPass: boolean;
  chimePass: boolean;
  roofAvgCorr: number;
  roofMinReq: number;
  roofPass: boolean;
  roofFramingPass: boolean;
  floatingSealLimit: number;
  floatingSealPass: boolean;
  annularRoofStatus: ComplianceStatus;
  // Settlements & Plumbness
  minPerimeterPointsN: number;
  arcSpacingL: number;
  steelModulusE: number;
  outOfPlaneMaxS: number;
  outOfPlaneR2Pass: boolean;
  outOfPlaneDeflectionPass: boolean;
  edgeMaxBew: number;
  edgePass: boolean;
  internalMaxBB: number;
  internalPass: boolean;
  plumbnessMax: number;
  plumbnessPass: boolean;
  settlementStatus: ComplianceStatus;
  // Step 5 Intervals
  routineIntervalLabel: string;
  governingIntervalCourseNumber: number;
  externalFormalIntervalYears: number;
  externalUtIntervalYears: number;
  internalBottomIntervalYears: number;
  internalBottomCapYears: number;
  // Step 5.2 Repairs, Nozzles & Hydrotest (Secc. 9 & 12)
  repairRefT: number;
  repairThickThreshold: number;
  weldSpacingPatchToExisting: number;
  weldSpacingVertical: number;
  weldSpacingHorizontal: number;
  lapPatchAllowed: boolean;
  lapPatchMinThickness: number;
  lapPatchMaxThickness: number;
  lapPatchMinDim: number;
  lapPatchMaxVertDim: number;
  lapPatchMaxHorizDim: number;
  lapPatchCornerRadius: number;
  lapPatchMinOverlap: number;
  lapPatchMaxOverlap: number;
  bottomPatchMinDim: number;
  bottomPatchCrossWeldDim: number;
  bottomPatchMinDistToShell: number;
  nozzleMinToBottomReq: number;
  nozzleSpacingPass: boolean;
  nozzleRepadPass: boolean;
  hydroDurationPass: boolean;
  vacuumBoxPass: boolean;
  nozzleRepairStatus: ComplianceStatus;
  // Decision routes & global
  overallStatus: ComplianceStatus;
  nonCompliantCount: number;
  warningCount: number;
  compliantCount: number;
  route1Operative: {
    status: ComplianceStatus;
    headline: string;
    detail: string;
  };
  route2EngineeringFfs: {
    status: ComplianceStatus;
    headline: string;
    detail: string;
  };
  route3MechanicalRepair: {
    status: ComplianceStatus;
    headline: string;
    detail: string;
  };
  validationIssues: Api653InputValidationIssue[];
  hasRangeErrors: boolean;
  hasRangeWarnings: boolean;
  advisories: EngineeringAdvisory[];
  nameplatePlainText: string;
}

export const CHECKLIST_BLOCK_1_ITEMS = [
  'Planos as-built, memorias de calculo y hoja de datos de fabricacion API 650 / 12C',
  'Certificados de calidad de materiales (MTR) de envolvente, fondo y placa anular',
  'Especificaciones de procedimientos de soldadura (WPS / PQR) y mapas radiograficos originales',
  'Registro de prueba hidrostatica original y estudio geotecnico / perfil de asentamientos iniciales',
];

export const CHECKLIST_BLOCK_2_ITEMS = [
  'Informes previos de inspeccion externa visual (rutinaria y formal Seccion 6)',
  'Registros historicos de medicion de espesores UT con correccion termica y tasas de corrosion CR',
  'Resultados de escaneo MFL / UT de fondo, pruebas de caja de vacio y proteccion catodica',
  'Levantamientos topograficos de verticalidad y asentamientos (Anexo B: S_med, Bew, BB y R2)',
];

export const CHECKLIST_BLOCK_3_ITEMS = [
  'Autorizaciones de trabajo, disenos de ingenieria y memorias de alteracion / hot tapping',
  'Mapas de parches, insertos a tope, reemplazos de lamina y reportes NDE (RT, PAUT, MT, PT)',
  'Registros de prueba hidrostatica posterior (Seccion 12.3) o dictamen tecnico de exencion (12.3.2)',
  'Placa de identificacion actualizada conforme a Seccion 13.1 firmada por inspector API 653',
];

export function createDefaultApi653Input(unitSystem: UnitSystem = 'US'): Api653CalculatorInput {
  const baseUs: Api653CalculatorInput = {
    unitSystem: 'US',
    tag: 'TK-101',
    constructionStandard: 'API650_STD',
    useVariableDesignPoint: false,
    diameter: 120,
    liquidHeight: 42,
    totalHeight: 48,
    specificGravity: 0.88,
    evalHydroTest: false,
    metalTemp: 140,
    unknownMaterial: false,
    yieldStrength: 36000,
    tensileStrength: 58000,
    yearsSinceLastInspection: 5.0,
    yearsSinceConstruction: 22.0,
    windSpeed: 100,
    unstiffenedHeight: 48,
    stiffenerZReal: 1.5,
    evalSeismic: true,
    anchorsGoodCondition: true,
    seismicSds: 0.45,
    seismicSd1: 0.25,
    evalHotTap: true,
    hotTapThicknessRead: 0.375,
    hotTapLiquidHead: 15.0,
    steelCarbonPct: 0.22,
    steelManganesePct: 0.9,
    steelCrMoVPct: 0.04,
    steelNiCuPct: 0.04,
    evalBrittleFracture: true,
    lowestOneDayMeanTemp: 65,
    brittleToughnessGroup: 'A283C_A36',
    hasHydrotestOrServiceExempt: true,
    courses: [
      {
        id: 'c-1',
        courseNumber: 1,
        height: 9.6,
        jointEfficiency: 0.85,
        tNom: 0.625,
        tPrev: 0.59,
        t1: 0.578,
        t2: 0.548,
        isLocalCorrosion: false,
      },
      {
        id: 'c-2',
        courseNumber: 2,
        height: 9.6,
        jointEfficiency: 0.85,
        tNom: 0.5,
        tPrev: 0.478,
        t1: 0.468,
        t2: 0.44,
        isLocalCorrosion: false,
      },
      {
        id: 'c-3',
        courseNumber: 3,
        height: 9.6,
        jointEfficiency: 0.85,
        tNom: 0.375,
        tPrev: 0.358,
        t1: 0.35,
        t2: 0.322,
        isLocalCorrosion: false,
      },
      {
        id: 'c-4',
        courseNumber: 4,
        height: 9.6,
        jointEfficiency: 0.85,
        tNom: 0.3125,
        tPrev: 0.298,
        t1: 0.29,
        t2: 0.265,
        isLocalCorrosion: false,
      },
      {
        id: 'c-5',
        courseNumber: 5,
        height: 9.6,
        jointEfficiency: 0.85,
        tNom: 0.25,
        tPrev: 0.242,
        t1: 0.236,
        t2: 0.215,
        isLocalCorrosion: false,
      },
    ],
    pittingCourseId: 'c-1',
    pitRemainingRead: 0.31,
    pitVerticalSum8in: 1.2,
    pitSpacing: 1.5,
    peakingMeasured: 0.25,
    bandingMeasured: 0.4,
    outOfRoundnessMeasured: 0.45,
    rtBcRead: 0.19,
    rtIpRead: 0.2,
    operatingIntervalOr: 10.0,
    topCorrosionRateStPr: 0.003,
    bottomCorrosionRateUPr: 0.004,
    hasRpbOrCoating: false,
    evalCathodicProtection: true,
    cpPotentialMv: -920,
    hasCriticalZoneDefect: false,
    annularThicknessRead: 0.31,
    chimeProjection: 1.5,
    roofType: 'FIJO_CONICO',
    roofAvgThicknessRead: 0.165,
    roofHasPerforations: false,
    roofFramingLossPct: 8,
    floatingSealGapMax: 0.25,
    cosineR2: 0.94,
    outOfPlaneMeasuredS: 0.85,
    edgeRadius: 5.0,
    edgeWeldOrientation: 'perpendicular',
    edgeSettlementMeasured: 1.2,
    internalRadius: 6.0,
    internalSettlementMeasured: 1.4,
    plumbnessMeasured: 2.1,
    repairRefCourseId: 'c-1',
    nozzleDistToBottomWeld: 12.0,
    nozzleRepadThickness: 0.56,
    hydroTestDurationHours: 24,
    vacuumBoxPressurePsi: 4.5,
    hydroExemptReviewedByEng: true,
    api653Edition: 'API 653 5ta Edicion (Addenda vigente)',
    interventionType: 'Alteracion',
    completionDate: '2026-11-26',
    contractorName: 'INVERSORA LA EXPERTA B.G., C.A.',
    maxDesignTemp: 200,
    hydroTestStatus: 'Exenta segun Seccion 12.3.2 (Evaluacion FFS / UT)',
    checklistBlock1: [true, true, true, false],
    checklistBlock2: [true, true, true, true],
    checklistBlock3: [true, true, false, false],
  };

  if (unitSystem === 'SI') {
    return convertInputUnits(baseUs, 'SI');
  }
  return baseUs;
}

function roundTo(val: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(val * f) / f;
}

export function convertInputUnits(
  input: Api653CalculatorInput,
  target: UnitSystem
): Api653CalculatorInput {
  if (input.unitSystem === target) return input;
  const toSi = target === 'SI';

  const lenSmall = (v: number) => roundTo(toSi ? v * 25.4 : v / 25.4, toSi ? 3 : 4);
  const lenLarge = (v: number) => roundTo(toSi ? v * 0.3048 : v / 0.3048, toSi ? 3 : 2);
  const stress = (v: number) => roundTo(toSi ? v * 0.00689476 : v / 0.00689476, toSi ? 2 : 0);
  const temp = (v: number) => roundTo(toSi ? ((v - 32) * 5) / 9 : (v * 9) / 5 + 32, toSi ? 2 : 1);
  const wind = (v: number) => roundTo(toSi ? v * 1.60934 : v / 1.60934, 1);
  const secMod = (v: number) => roundTo(toSi ? v * 16.387064 : v / 16.387064, 2);
  const rate = (v: number) => roundTo(toSi ? v * 25.4 : v / 25.4, 4);

  return {
    ...input,
    unitSystem: target,
    diameter: lenLarge(input.diameter),
    liquidHeight: lenLarge(input.liquidHeight),
    totalHeight: lenLarge(input.totalHeight),
    metalTemp: temp(input.metalTemp),
    lowestOneDayMeanTemp: temp(input.lowestOneDayMeanTemp),
    yieldStrength: stress(input.yieldStrength),
    tensileStrength: stress(input.tensileStrength),
    windSpeed: wind(input.windSpeed),
    unstiffenedHeight: lenLarge(input.unstiffenedHeight),
    stiffenerZReal: secMod(input.stiffenerZReal),
    hotTapThicknessRead: lenSmall(input.hotTapThicknessRead),
    hotTapLiquidHead: lenLarge(input.hotTapLiquidHead),
    courses: input.courses.map((c) => ({
      ...c,
      height: lenLarge(c.height),
      tNom: lenSmall(c.tNom),
      tPrev: lenSmall(c.tPrev),
      t1: lenSmall(c.t1),
      t2: lenSmall(c.t2),
    })),
    pitRemainingRead: lenSmall(input.pitRemainingRead),
    pitVerticalSum8in: lenSmall(input.pitVerticalSum8in),
    pitSpacing: lenSmall(input.pitSpacing),
    peakingMeasured: lenSmall(input.peakingMeasured),
    bandingMeasured: lenSmall(input.bandingMeasured),
    outOfRoundnessMeasured: lenSmall(input.outOfRoundnessMeasured),
    rtBcRead: lenSmall(input.rtBcRead),
    rtIpRead: lenSmall(input.rtIpRead),
    topCorrosionRateStPr: rate(input.topCorrosionRateStPr),
    bottomCorrosionRateUPr: rate(input.bottomCorrosionRateUPr),
    annularThicknessRead: lenSmall(input.annularThicknessRead),
    chimeProjection: lenSmall(input.chimeProjection),
    roofAvgThicknessRead: lenSmall(input.roofAvgThicknessRead),
    floatingSealGapMax: lenSmall(input.floatingSealGapMax),
    outOfPlaneMeasuredS: lenSmall(input.outOfPlaneMeasuredS),
    edgeRadius: lenLarge(input.edgeRadius),
    edgeSettlementMeasured: lenSmall(input.edgeSettlementMeasured),
    internalRadius: lenLarge(input.internalRadius),
    internalSettlementMeasured: lenSmall(input.internalSettlementMeasured),
    plumbnessMeasured: lenSmall(input.plumbnessMeasured),
    nozzleDistToBottomWeld: lenSmall(input.nozzleDistToBottomWeld),
    nozzleRepadThickness: lenSmall(input.nozzleRepadThickness),
    maxDesignTemp: temp(input.maxDesignTemp),
  };
}

export function clampToRange(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function getApi653InputLimits(unitSystem: UnitSystem): Api653InputLimits {
  const isUs = unitSystem === 'US';
  return isUs
    ? {
        diameter: { min: 5, max: 400, step: 0.5, label: '5 a 400 ft' },
        totalHeight: { min: 4, max: 120, step: 0.5, label: '4 a 120 ft' },
        liquidHeight: { min: 0, max: 120, step: 0.5, label: '0 a 120 ft (<= H_tot)' },
        specificGravity: { min: 0.45, max: 2.5, step: 0.01, label: '0.45 a 2.50' },
        metalTemp: { min: -40, max: 500, step: 1, label: '-40 a 500 deg F' },
        yieldStrength: { min: 18000, max: 100000, step: 500, label: '18,000 a 100,000 psi' },
        tensileStrength: { min: 36000, max: 130000, step: 500, label: '36,000 a 130,000 psi (>= Y)' },
        yearsSinceLastInspection: { min: 0.1, max: 60, step: 0.5, label: '0.1 a 60 anios' },
        yearsSinceConstruction: { min: 0.5, max: 120, step: 0.5, label: '0.5 a 120 anios (>= dt_rec)' },
        windSpeed: { min: 30, max: 250, step: 1, label: '30 a 250 mph' },
        unstiffenedHeight: { min: 1, max: 120, step: 0.5, label: '1 a 120 ft' },
        stiffenerZReal: { min: 0, max: 500, step: 0.1, label: '0 a 500 in3' },
        seismicSds: { min: 0, max: 3.0, step: 0.05, label: '0.00 a 3.00 g' },
        seismicSd1: { min: 0, max: 2.0, step: 0.05, label: '0.00 a 2.00 g' },
        hotTapThicknessRead: { min: 0.05, max: 3.0, step: 0.01, label: '0.05 a 3.00 in' },
        hotTapLiquidHead: { min: 0, max: 120, step: 0.5, label: '0 a 120 ft' },
        steelCarbonPct: { min: 0, max: 1.0, step: 0.01, label: '0.00 a 1.00 %' },
        steelManganesePct: { min: 0, max: 3.0, step: 0.05, label: '0.00 a 3.00 %' },
        steelCrMoVPct: { min: 0, max: 5.0, step: 0.01, label: '0.00 a 5.00 %' },
        steelNiCuPct: { min: 0, max: 5.0, step: 0.01, label: '0.00 a 5.00 %' },
        lowestOneDayMeanTemp: { min: -60, max: 130, step: 1, label: '-60 a 130 deg F' },
        courseHeight: { min: 1, max: 20, step: 0.1, label: '1.0 a 20.0 ft' },
        jointEfficiency: { min: 0.35, max: 1.0, step: 0.05, label: '0.35 a 1.00 (Tabla 4-2/4-3)' },
        plateThickness: { min: 0.03, max: 2.5, step: 0.005, label: '0.030 a 2.500 in' },
        pitRemainingRead: { min: 0.01, max: 2.5, step: 0.005, label: '0.010 a 2.500 in' },
        pitVerticalSum8in: { min: 0, max: 8.0, step: 0.05, label: '0.00 a 8.00 in' },
        pitSpacing: { min: 0, max: 100, step: 0.05, label: '0.00 a 100.0 in' },
        distortion: { min: 0, max: 12, step: 0.05, label: '0.00 a 12.0 in' },
        bottomThickness: { min: 0.02, max: 1.5, step: 0.005, label: '0.020 a 1.500 in' },
        operatingIntervalOr: { min: 0.5, max: 40, step: 0.5, label: '0.5 a 40.0 anios' },
        corrosionRate: { min: 0, max: 0.25, step: 0.001, label: '0.000 a 0.250 in/anio' },
        cpPotentialMv: { min: -2500, max: 500, step: 10, label: '-2,500 a 500 mV' },
        annularThickness: { min: 0.05, max: 1.5, step: 0.005, label: '0.050 a 1.500 in' },
        chimeProjection: { min: 0, max: 12, step: 0.05, label: '0.00 a 12.0 in' },
        roofThickness: { min: 0.04, max: 1.0, step: 0.005, label: '0.040 a 1.000 in' },
        roofFramingLossPct: { min: 0, max: 100, step: 1, label: '0 a 100 %' },
        floatingSealGapMax: { min: 0, max: 6, step: 0.05, label: '0.00 a 6.00 in' },
        cosineR2: { min: 0, max: 1.0, step: 0.01, label: '0.00 a 1.00' },
        settlementMeasured: { min: 0, max: 60, step: 0.05, label: '0.00 a 60.0 in' },
        settlementRadius: { min: 0.5, max: 200, step: 0.5, label: '0.5 a 200.0 ft' },
        nozzleDistToBottomWeld: { min: 0, max: 120, step: 0.5, label: '0.0 a 120.0 in' },
        nozzleRepadThickness: { min: 0, max: 3.0, step: 0.01, label: '0.00 a 3.00 in' },
        hydroTestDurationHours: { min: 0, max: 240, step: 1, label: '0 a 240 h' },
        vacuumBoxPressurePsi: { min: 0, max: 25, step: 0.5, label: '0.0 a 25.0 psi' },
        maxDesignTemp: { min: 0, max: 500, step: 1, label: '0 a 500 deg F' },
      }
    : {
        diameter: { min: 1.5, max: 122, step: 0.2, label: '1.5 a 122 m' },
        totalHeight: { min: 1.2, max: 37, step: 0.2, label: '1.2 a 37 m' },
        liquidHeight: { min: 0, max: 37, step: 0.2, label: '0 a 37 m (<= H_tot)' },
        specificGravity: { min: 0.45, max: 2.5, step: 0.01, label: '0.45 a 2.50' },
        metalTemp: { min: -40, max: 260, step: 1, label: '-40 a 260 deg C' },
        yieldStrength: { min: 124, max: 690, step: 5, label: '124 a 690 MPa' },
        tensileStrength: { min: 248, max: 896, step: 5, label: '248 a 896 MPa (>= Y)' },
        yearsSinceLastInspection: { min: 0.1, max: 60, step: 0.5, label: '0.1 a 60 anios' },
        yearsSinceConstruction: { min: 0.5, max: 120, step: 0.5, label: '0.5 a 120 anios (>= dt_rec)' },
        windSpeed: { min: 48, max: 400, step: 2, label: '48 a 400 km/h' },
        unstiffenedHeight: { min: 0.3, max: 37, step: 0.2, label: '0.3 a 37 m' },
        stiffenerZReal: { min: 0, max: 8200, step: 1, label: '0 a 8,200 cm3' },
        seismicSds: { min: 0, max: 3.0, step: 0.05, label: '0.00 a 3.00 g' },
        seismicSd1: { min: 0, max: 2.0, step: 0.05, label: '0.00 a 2.00 g' },
        hotTapThicknessRead: { min: 1.2, max: 76, step: 0.2, label: '1.2 a 76 mm' },
        hotTapLiquidHead: { min: 0, max: 37, step: 0.2, label: '0 a 37 m' },
        steelCarbonPct: { min: 0, max: 1.0, step: 0.01, label: '0.00 a 1.00 %' },
        steelManganesePct: { min: 0, max: 3.0, step: 0.05, label: '0.00 a 3.00 %' },
        steelCrMoVPct: { min: 0, max: 5.0, step: 0.01, label: '0.00 a 5.00 %' },
        steelNiCuPct: { min: 0, max: 5.0, step: 0.01, label: '0.00 a 5.00 %' },
        lowestOneDayMeanTemp: { min: -51, max: 55, step: 1, label: '-51 a 55 deg C' },
        courseHeight: { min: 0.3, max: 6.1, step: 0.05, label: '0.3 a 6.1 m' },
        jointEfficiency: { min: 0.35, max: 1.0, step: 0.05, label: '0.35 a 1.00 (Tabla 4-2/4-3)' },
        plateThickness: { min: 0.8, max: 63.5, step: 0.1, label: '0.8 a 63.5 mm' },
        pitRemainingRead: { min: 0.25, max: 63.5, step: 0.1, label: '0.25 a 63.5 mm' },
        pitVerticalSum8in: { min: 0, max: 200, step: 1, label: '0 a 200 mm' },
        pitSpacing: { min: 0, max: 2500, step: 1, label: '0 a 2,500 mm' },
        distortion: { min: 0, max: 300, step: 1, label: '0 a 300 mm' },
        bottomThickness: { min: 0.5, max: 38, step: 0.1, label: '0.5 a 38.0 mm' },
        operatingIntervalOr: { min: 0.5, max: 40, step: 0.5, label: '0.5 a 40.0 anios' },
        corrosionRate: { min: 0, max: 6.5, step: 0.02, label: '0.00 a 6.50 mm/anio' },
        cpPotentialMv: { min: -2500, max: 500, step: 10, label: '-2,500 a 500 mV' },
        annularThickness: { min: 1.2, max: 38, step: 0.1, label: '1.2 a 38.0 mm' },
        chimeProjection: { min: 0, max: 300, step: 1, label: '0 a 300 mm' },
        roofThickness: { min: 1.0, max: 25.4, step: 0.1, label: '1.0 a 25.4 mm' },
        roofFramingLossPct: { min: 0, max: 100, step: 1, label: '0 a 100 %' },
        floatingSealGapMax: { min: 0, max: 150, step: 1, label: '0 a 150 mm' },
        cosineR2: { min: 0, max: 1.0, step: 0.01, label: '0.00 a 1.00' },
        settlementMeasured: { min: 0, max: 1500, step: 1, label: '0 a 1,500 mm' },
        settlementRadius: { min: 0.15, max: 61, step: 0.2, label: '0.15 a 61.0 m' },
        nozzleDistToBottomWeld: { min: 0, max: 3000, step: 5, label: '0 a 3,000 mm' },
        nozzleRepadThickness: { min: 0, max: 76, step: 0.2, label: '0.0 a 76.0 mm' },
        hydroTestDurationHours: { min: 0, max: 240, step: 1, label: '0 a 240 h' },
        vacuumBoxPressurePsi: { min: 0, max: 25, step: 0.5, label: '0.0 a 25.0 psi' },
        maxDesignTemp: { min: -18, max: 260, step: 1, label: '-18 a 260 deg C' },
      };
}

export function validateApi653InputRanges(
  input: Api653CalculatorInput
): Api653InputValidationIssue[] {
  const limits = getApi653InputLimits(input.unitSystem);
  const isUs = input.unitSystem === 'US';
  const uLenSmall = isUs ? 'in' : 'mm';
  const uLenLarge = isUs ? 'ft' : 'm';
  const issues: Api653InputValidationIssue[] = [];

  const checkRange = (
    id: string,
    step: StepId,
    field: string,
    value: number,
    range: Api653NumericRange,
    severity: 'ERROR' | 'ADVERTENCIA' = 'ERROR',
    courseNumber?: number
  ) => {
    if (!Number.isFinite(value) || value < range.min || value > range.max) {
      issues.push({
        id,
        step,
        field,
        severity,
        courseNumber,
        message: `${field} (${Number.isFinite(value) ? value : 'NaN'}) esta fuera del rango normativo permitido (${range.label}).`,
      });
    }
  };

  // Step 1 bounds
  checkRange('range-diameter', 1, 'diameter', input.diameter, limits.diameter, 'ERROR');
  checkRange('range-total-height', 1, 'totalHeight', input.totalHeight, limits.totalHeight, 'ERROR');
  checkRange('range-liquid-height', 1, 'liquidHeight', input.liquidHeight, limits.liquidHeight, 'ERROR');
  checkRange('range-sg', 1, 'specificGravity', input.specificGravity, limits.specificGravity, 'ERROR');
  checkRange('range-metal-temp', 1, 'metalTemp', input.metalTemp, limits.metalTemp, 'ADVERTENCIA');
  checkRange('range-dt-rec', 1, 'yearsSinceLastInspection', input.yearsSinceLastInspection, limits.yearsSinceLastInspection, 'ERROR');
  checkRange('range-dt-tot', 1, 'yearsSinceConstruction', input.yearsSinceConstruction, limits.yearsSinceConstruction, 'ERROR');
  checkRange('range-wind', 1, 'windSpeed', input.windSpeed, limits.windSpeed, 'ADVERTENCIA');
  checkRange('range-unstiffened-h', 1, 'unstiffenedHeight', input.unstiffenedHeight, limits.unstiffenedHeight, 'ADVERTENCIA');
  checkRange('range-stiffener-z', 1, 'stiffenerZReal', input.stiffenerZReal, limits.stiffenerZReal, 'ADVERTENCIA');

  if (!input.unknownMaterial) {
    checkRange('range-yield', 1, 'yieldStrength', input.yieldStrength, limits.yieldStrength, 'ERROR');
    checkRange('range-tensile', 1, 'tensileStrength', input.tensileStrength, limits.tensileStrength, 'ERROR');
    if (input.tensileStrength < input.yieldStrength) {
      issues.push({
        id: 'cross-uts-lt-y',
        step: 1,
        field: 'tensileStrength',
        severity: 'ERROR',
        message: `La resistencia ultima T_uts (${input.tensileStrength}) no puede ser menor al limite elastico Y (${input.yieldStrength}) segun Tabla 4-1.`,
      });
    }
  }

  if (input.liquidHeight > input.totalHeight) {
    issues.push({
      id: 'cross-h-gt-htot',
      step: 1,
      field: 'liquidHeight',
      severity: 'ERROR',
      message: `La altura de liquido H (${input.liquidHeight.toFixed(2)} ${uLenLarge}) supera la altura total H_tot (${input.totalHeight.toFixed(2)} ${uLenLarge}).`,
    });
  }

  if (input.yearsSinceConstruction < input.yearsSinceLastInspection) {
    issues.push({
      id: 'cross-dttot-lt-dtrec',
      step: 1,
      field: 'yearsSinceConstruction',
      severity: 'ADVERTENCIA',
      message: `La antiguedad total del tanque (${input.yearsSinceConstruction} anios) es menor al periodo desde la ultima inspeccion (${input.yearsSinceLastInspection} anios).`,
    });
  }

  if (input.evalSeismic) {
    checkRange('range-sds', 1, 'seismicSds', input.seismicSds, limits.seismicSds, 'ERROR');
    checkRange('range-sd1', 1, 'seismicSd1', input.seismicSd1, limits.seismicSd1, 'ERROR');
  }
  if (input.evalHotTap) {
    checkRange('range-hottap-t', 1, 'hotTapThicknessRead', input.hotTapThicknessRead, limits.hotTapThicknessRead, 'ERROR');
    checkRange('range-hottap-h', 1, 'hotTapLiquidHead', input.hotTapLiquidHead, limits.hotTapLiquidHead, 'ERROR');
    checkRange('range-steel-c', 1, 'steelCarbonPct', input.steelCarbonPct, limits.steelCarbonPct, 'ADVERTENCIA');
    checkRange('range-steel-mn', 1, 'steelManganesePct', input.steelManganesePct, limits.steelManganesePct, 'ADVERTENCIA');
  }
  if (input.evalBrittleFracture) {
    checkRange('range-l1dmat', 1, 'lowestOneDayMeanTemp', input.lowestOneDayMeanTemp, limits.lowestOneDayMeanTemp, 'ADVERTENCIA');
  }

  // Step 2: Section 4.3 shell course bounds & physical invariants
  input.courses.forEach((c, idx) => {
    const num = idx + 1;
    checkRange(`range-c${num}-h`, 2, `course[${idx}].height`, c.height, limits.courseHeight, 'ERROR', num);
    checkRange(`range-c${num}-e`, 2, `course[${idx}].jointEfficiency`, c.jointEfficiency, limits.jointEfficiency, 'ERROR', num);
    checkRange(`range-c${num}-tnom`, 2, `course[${idx}].tNom`, c.tNom, limits.plateThickness, 'ERROR', num);
    checkRange(`range-c${num}-tprev`, 2, `course[${idx}].tPrev`, c.tPrev, limits.plateThickness, 'ERROR', num);
    checkRange(`range-c${num}-t1`, 2, `course[${idx}].t1`, c.t1, limits.plateThickness, 'ERROR', num);
    checkRange(`range-c${num}-t2`, 2, `course[${idx}].t2`, c.t2, limits.plateThickness, 'ERROR', num);

    if (c.t2 > c.t1) {
      issues.push({
        id: `cross-c${num}-t2-gt-t1`,
        step: 2,
        field: `course[${idx}].t2`,
        severity: 'ERROR',
        courseNumber: num,
        message: `Anillo #${num}: el espesor puntual minimo t2 (${c.t2.toFixed(3)} ${uLenSmall}) no puede superar al promedio vertical t1 (${c.t1.toFixed(3)} ${uLenSmall}) segun Seccion 4.3.2.1.`,
      });
    }
    if (c.t1 > c.tNom * 1.15) {
      issues.push({
        id: `cross-c${num}-t1-gt-tnom`,
        step: 2,
        field: `course[${idx}].t1`,
        severity: 'ADVERTENCIA',
        courseNumber: num,
        message: `Anillo #${num}: t1 (${c.t1.toFixed(3)} ${uLenSmall}) supera en >15% al espesor nominal t_nom (${c.tNom.toFixed(3)} ${uLenSmall}). Verifique calibracion UT o si hubo reemplazo de lamina.`,
      });
    }
    if (c.t1 > c.tPrev * 1.05) {
      issues.push({
        id: `cross-c${num}-t1-gt-tprev`,
        step: 2,
        field: `course[${idx}].t1`,
        severity: 'ADVERTENCIA',
        courseNumber: num,
        message: `Anillo #${num}: t1 (${c.t1.toFixed(3)} ${uLenSmall}) supera a t_prev (${c.tPrev.toFixed(3)} ${uLenSmall}), produciendo tasa CR_ST negativa.`,
      });
    }
  });

  // Pitting & distortions
  checkRange('range-pit-rem', 2, 'pitRemainingRead', input.pitRemainingRead, limits.pitRemainingRead, 'ERROR');
  checkRange('range-pit-sum8', 2, 'pitVerticalSum8in', input.pitVerticalSum8in, limits.pitVerticalSum8in, 'ERROR');
  checkRange('range-pit-spacing', 2, 'pitSpacing', input.pitSpacing, limits.pitSpacing, 'ADVERTENCIA');
  checkRange('range-peaking', 2, 'peakingMeasured', input.peakingMeasured, limits.distortion, 'ADVERTENCIA');
  checkRange('range-banding', 2, 'bandingMeasured', input.bandingMeasured, limits.distortion, 'ADVERTENCIA');
  checkRange('range-oval', 2, 'outOfRoundnessMeasured', input.outOfRoundnessMeasured, limits.distortion, 'ADVERTENCIA');

  // Step 3
  checkRange('range-rtbc', 3, 'rtBcRead', input.rtBcRead, limits.bottomThickness, 'ERROR');
  checkRange('range-rtip', 3, 'rtIpRead', input.rtIpRead, limits.bottomThickness, 'ERROR');
  checkRange('range-or', 3, 'operatingIntervalOr', input.operatingIntervalOr, limits.operatingIntervalOr, 'ERROR');
  checkRange('range-stpr', 3, 'topCorrosionRateStPr', input.topCorrosionRateStPr, limits.corrosionRate, 'ERROR');
  checkRange('range-upr', 3, 'bottomCorrosionRateUPr', input.bottomCorrosionRateUPr, limits.corrosionRate, 'ERROR');
  if (input.evalCathodicProtection) {
    checkRange('range-cp', 3, 'cpPotentialMv', input.cpPotentialMv, limits.cpPotentialMv, 'ADVERTENCIA');
  }
  checkRange('range-annular', 3, 'annularThicknessRead', input.annularThicknessRead, limits.annularThickness, 'ERROR');
  checkRange('range-chime', 3, 'chimeProjection', input.chimeProjection, limits.chimeProjection, 'ADVERTENCIA');
  checkRange('range-roof-t', 3, 'roofAvgThicknessRead', input.roofAvgThicknessRead, limits.roofThickness, 'ERROR');
  checkRange('range-roof-loss', 3, 'roofFramingLossPct', input.roofFramingLossPct, limits.roofFramingLossPct, 'ERROR');
  if (input.roofType !== 'FIJO_CONICO') {
    checkRange('range-seal-gap', 3, 'floatingSealGapMax', input.floatingSealGapMax, limits.floatingSealGapMax, 'ADVERTENCIA');
  }

  // Step 4
  checkRange('range-r2', 4, 'cosineR2', input.cosineR2, limits.cosineR2, 'ERROR');
  checkRange('range-oop-s', 4, 'outOfPlaneMeasuredS', input.outOfPlaneMeasuredS, limits.settlementMeasured, 'ADVERTENCIA');
  checkRange('range-edge-r', 4, 'edgeRadius', input.edgeRadius, limits.settlementRadius, 'ERROR');
  checkRange('range-edge-s', 4, 'edgeSettlementMeasured', input.edgeSettlementMeasured, limits.settlementMeasured, 'ADVERTENCIA');
  checkRange('range-int-r', 4, 'internalRadius', input.internalRadius, limits.settlementRadius, 'ERROR');
  checkRange('range-int-bb', 4, 'internalSettlementMeasured', input.internalSettlementMeasured, limits.settlementMeasured, 'ADVERTENCIA');
  checkRange('range-plumb', 4, 'plumbnessMeasured', input.plumbnessMeasured, limits.settlementMeasured, 'ADVERTENCIA');

  // Step 5
  checkRange('range-nozzle-dist', 5, 'nozzleDistToBottomWeld', input.nozzleDistToBottomWeld, limits.nozzleDistToBottomWeld, 'ADVERTENCIA');
  checkRange('range-nozzle-repad', 5, 'nozzleRepadThickness', input.nozzleRepadThickness, limits.nozzleRepadThickness, 'ADVERTENCIA');
  checkRange('range-hydro-h', 5, 'hydroTestDurationHours', input.hydroTestDurationHours, limits.hydroTestDurationHours, 'ADVERTENCIA');
  checkRange('range-vac-psi', 5, 'vacuumBoxPressurePsi', input.vacuumBoxPressurePsi, limits.vacuumBoxPressurePsi, 'ERROR');
  checkRange('range-tmax-design', 5, 'maxDesignTemp', input.maxDesignTemp, limits.maxDesignTemp, 'ADVERTENCIA');

  return issues;
}

export function evaluateApi653Integrity(input: Api653CalculatorInput): Api653EvaluationResult {
  const isUs = input.unitSystem === 'US';
  const limits = getApi653InputLimits(input.unitSystem);
  const validationIssues = validateApi653InputRanges(input);
  const hasRangeErrors = validationIssues.some((v) => v.severity === 'ERROR');
  const hasRangeWarnings = validationIssues.some((v) => v.severity === 'ADVERTENCIA');

  const unitLabels = isUs
    ? {
        lenSmall: 'in',
        lenLarge: 'ft',
        stress: 'psi',
        temp: 'deg F',
        wind: 'mph',
        secMod: 'in3',
        rate: 'in/anio',
      }
    : {
        lenSmall: 'mm',
        lenLarge: 'm',
        stress: 'MPa',
        temp: 'deg C',
        wind: 'km/h',
        secMod: 'cm3',
        rate: 'mm/anio',
      };

  const D = clampToRange(input.diameter, limits.diameter.min, limits.diameter.max);
  const H_tot = clampToRange(input.totalHeight, limits.totalHeight.min, limits.totalHeight.max);
  const H = clampToRange(input.liquidHeight, limits.liquidHeight.min, limits.liquidHeight.max);
  const G = clampToRange(input.specificGravity, limits.specificGravity.min, limits.specificGravity.max);
  const clampedMetalTemp = clampToRange(input.metalTemp, limits.metalTemp.min, limits.metalTemp.max);

  // 1.1 Thermal UT correction factor (ASTM E797 / API 653)
  // Exact conversion from deg C to deg F (base 70 deg F = 21.11 deg C) eliminates SI/US drift
  const metalTempF = isUs ? clampedMetalTemp : (clampedMetalTemp * 9) / 5 + 32;
  const rawFactorUt = 1 - 0.0001 * (metalTempF - 70);
  const factorUt = Math.max(0.85, Math.min(1.03, rawFactorUt));

  // 1.1 Steel Allowable Stress (Tabla 4-1 & Seccion 4.3.4.1 para tanques remachados)
  const isRivetedShell =
    input.constructionStandard === 'RIVETED_BUTT' ||
    input.constructionStandard === 'RIVETED_LAP';
  const unknownS = isUs ? 21000 : 145;
  const unknownY = isUs ? 30000 : 207;
  const unknownUts = isUs ? 50000 : 345;

  const useFixed21kStress = input.unknownMaterial || isRivetedShell;
  const effectiveY = useFixed21kStress
    ? unknownY
    : clampToRange(input.yieldStrength, limits.yieldStrength.min, limits.yieldStrength.max);
  const effectiveTuts = useFixed21kStress
    ? unknownUts
    : Math.max(
        effectiveY,
        clampToRange(input.tensileStrength, limits.tensileStrength.min, limits.tensileStrength.max)
      );

  const sInf = useFixed21kStress
    ? unknownS
    : Math.min(0.8 * effectiveY, 0.429 * effectiveTuts);
  const sSup = useFixed21kStress
    ? unknownS
    : Math.min(0.88 * effectiveY, 0.472 * effectiveTuts);

  // Hydrostatic Test Allowable Stress St (API 653 Table 4-1)
  const sTInf = useFixed21kStress
    ? unknownS
    : Math.min(0.88 * effectiveY, 0.472 * effectiveTuts);
  const sTSup = useFixed21kStress
    ? unknownS
    : Math.min(0.9 * effectiveY, 0.519 * effectiveTuts);

  // Recommended Joint Efficiency E per API 653 Table 4-2 & Table 4-3
  const recommendedJointEfficiency =
    input.constructionStandard === 'API650_STD'
      ? 0.85
      : input.constructionStandard === 'API12C'
        ? 0.85
        : input.constructionStandard === 'RIVETED_BUTT'
          ? 0.75
          : input.constructionStandard === 'RIVETED_LAP'
            ? 0.6
            : 0.7;

  // 2.1 Shell course-by-course evaluation (Section 4.3.3.1 1-Foot Method & Section 4.3.3.2 VDP)
  const diameterExceedsOneFootLimit = isUs ? D > 200 : D > 61;
  // VDP applies to welded tank shells (Sec. 4.3.3.2 / API 650 Sec. 5.6.4); not valid for riveted shells (Sec. 4.3.4)
  const vdpActive = !isRivetedShell && (input.useVariableDesignPoint || diameterExceedsOneFootLimit);
  const dtRec = clampToRange(
    input.yearsSinceLastInspection,
    limits.yearsSinceLastInspection.min,
    limits.yearsSinceLastInspection.max
  );
  const dtTot = Math.max(
    dtRec,
    clampToRange(
      input.yearsSinceConstruction,
      limits.yearsSinceConstruction.min,
      limits.yearsSinceConstruction.max
    )
  );
  const minFloorT = isUs ? 0.1 : 2.5;
  const hydroFactor = isUs ? 2.6 : 4.9;
  const headOffset = isUs ? 1.0 : 0.3;
  const maxLConst = isUs ? 40 : 1000;

  // VDP constants in active unit system per API 653 Sec. 4.3.3.2 & API 650 Sec. 5.6.4.4 - 5.6.4.8
  const D_ft_vdp = isUs ? D : D / 0.3048;
  const H_ft_vdp = isUs ? H : H / 0.3048;
  const vdpD1Coeff = isUs ? 0.463 : 0.0696;
  const vdpRadiusSmall = isUs ? 6 * D : 500 * D; // nominal radius in in (US) or mm (SI)
  const vdpX1Coeff = isUs ? 3.84 : 320;
  const vdpX2Coeff = isUs ? 12.0 : 1000;
  const vdpSmallPerLarge = isUs ? 12.0 : 1000;
  const vdpH1MinDenom = isUs ? 0.1 : 0.03;
  const vdpKDenomMin = isUs ? 0.05 : 1.25;
  const vdpDefaultT = isUs ? 0.25 : 6.35;

  const normalizedCourses = input.courses.map((c) => ({
    ...c,
    height: clampToRange(c.height, limits.courseHeight.min, limits.courseHeight.max),
    jointEfficiency: clampToRange(
      c.jointEfficiency,
      limits.jointEfficiency.min,
      limits.jointEfficiency.max
    ),
    tNom: clampToRange(c.tNom, limits.plateThickness.min, limits.plateThickness.max),
    tPrev: clampToRange(c.tPrev, limits.plateThickness.min, limits.plateThickness.max),
    t1: clampToRange(c.t1, limits.plateThickness.min, limits.plateThickness.max),
    t2: clampToRange(c.t2, limits.plateThickness.min, limits.plateThickness.max),
  }));

  const computeVdpThickReqForFill = (
    targetFillLarge: number,
    gVal: number,
    useHydroStress: boolean
  ): number[] => {
    const out: number[] = [];
    let cumHeightLarge = 0;

    normalizedCourses.forEach((c, idx) => {
      const hCourseLarge = c.height;
      const E = c.jointEfficiency;
      const S_val =
        idx + 1 <= 2
          ? useHydroStress
            ? sTInf
            : sInf
          : useHydroStress
            ? sTSup
            : sSup;
      const hBottomLarge = Math.max(0, targetFillLarge - cumHeightLarge);
      cumHeightLarge += hCourseLarge;

      if (hBottomLarge <= 0) {
        out.push(minFloorT);
        return;
      }

      if (idx === 0) {
        // API 650 Sec. 5.6.4.4: US uses 0.463 / 2.6 / 1.0 ft; SI uses 0.0696 / 4.9 / 0.3 m
        const t1h = (hydroFactor * D * Math.max(0, hBottomLarge - headOffset) * gVal) / (S_val * E);
        const t1d =
          (1.06 -
            ((vdpD1Coeff * D) / Math.max(vdpH1MinDenom, hBottomLarge)) *
              Math.sqrt((hBottomLarge * gVal) / S_val)) *
          ((hydroFactor * hBottomLarge * D * gVal) / (S_val * E));
        const t1Req = Math.max(minFloorT, Math.min(t1h, t1d > 0 ? t1d : t1h));
        out.push(t1Req);
        return;
      }

      // Upper course iterative x = min(x1, x2, x3) per API 650 Sec. 5.6.4.6 - 5.6.4.8
      const tLower = Math.max(minFloorT, out[idx - 1] ?? vdpDefaultT);
      let tUpper = Math.max(
        minFloorT,
        (hydroFactor * D * Math.max(0, hBottomLarge - headOffset) * gVal) / (S_val * E)
      );
      for (let iter = 0; iter < 4; iter += 1) {
        const K = tLower / Math.max(vdpKDenomMin, tUpper);
        let xSmall = 0;
        if (K > 1.0) {
          const C = (Math.sqrt(K) * (K - 1)) / (1 + Math.pow(K, 1.5));
          const x1 = 0.61 * Math.sqrt(vdpRadiusSmall * tUpper) + vdpX1Coeff * C * hBottomLarge;
          const x2 = vdpX2Coeff * C * hBottomLarge;
          const x3 = 1.22 * Math.sqrt(vdpRadiusSmall * tUpper);
          xSmall = Math.max(0, Math.min(x1, x2, x3));
        }
        const effHeadLarge = Math.max(0, hBottomLarge - xSmall / vdpSmallPerLarge);
        tUpper = Math.max(minFloorT, (hydroFactor * D * effHeadLarge * gVal) / (S_val * E));
      }

      if (idx === 1) {
        // API 650 Sec. 5.6.4.5 Course 2 transition check based on Course 1 height h1
        const h1CourseLarge = normalizedCourses[0].height;
        const t1Course = out[0] ?? vdpDefaultT;
        const ratio =
          (h1CourseLarge * vdpSmallPerLarge) /
          Math.max(minFloorT, Math.sqrt(vdpRadiusSmall * t1Course));
        if (ratio <= 1.375) {
          out.push(Math.max(minFloorT, t1Course));
        } else if (ratio >= 2.625) {
          out.push(Math.max(minFloorT, tUpper));
        } else {
          const interp = tUpper + (t1Course - tUpper) * (2.1 - ratio / 1.25);
          out.push(Math.max(minFloorT, interp));
        }
      } else {
        out.push(tUpper);
      }
    });

    return out;
  };

  const vdpThickByCourse = computeVdpThickReqForFill(H, G, false);
  const vdpHydroThickByCourse = input.evalHydroTest
    ? computeVdpThickReqForFill(H, 1.0, true)
    : [];

  const vdpCourse1Thick = vdpThickByCourse.length > 0 ? vdpThickByCourse[0] : null;

  // Binary search helper to solve exact tank fill height H_max under VDP in active units
  const solveVdpMaxTankFillLarge = (
    courseIdx: number,
    courseBottomLarge: number,
    effectiveTSmall: number,
    gVal: number,
    useHydroStress: boolean
  ): number => {
    if (effectiveTSmall < minFloorT) return courseBottomLarge;
    let lo = courseBottomLarge;
    let hi = Math.max(H_tot * 2, courseBottomLarge + (isUs ? 120 : 37));
    const eps = isUs ? 1e-6 : 2.5e-5;
    // Ensure upper bracket actually reaches or exceeds effectiveTSmall
    for (let guard = 0; guard < 6; guard += 1) {
      const reqAtHi = computeVdpThickReqForFill(hi, gVal, useHydroStress)[courseIdx] ?? minFloorT;
      if (reqAtHi >= effectiveTSmall) break;
      hi *= 1.5;
    }
    for (let step = 0; step < 26; step += 1) {
      const mid = 0.5 * (lo + hi);
      const req = computeVdpThickReqForFill(mid, gVal, useHydroStress)[courseIdx] ?? minFloorT;
      if (req <= effectiveTSmall + eps) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return lo;
  };

  let cumulativeBottomHeight = 0;
  const courseResults: ShellCourseResult[] = normalizedCourses.map((c, idx) => {
    const rawCourse = input.courses[idx] ?? c;
    const courseNum = idx + 1;
    const hCourse = c.height;
    const liquidHeightAtBottom = Math.max(0, H - cumulativeBottomHeight);
    const courseBottomElev = cumulativeBottomHeight;
    cumulativeBottomHeight += hCourse;

    const E = c.jointEfficiency;
    const S = courseNum <= 2 ? sInf : sSup;
    const St = courseNum <= 2 ? sTInf : sTSup;

    const tPrevCorr = c.tPrev * factorUt;
    const t1Corr = c.t1 * factorUt;
    const t2Corr = c.t2 * factorUt;

    // API 653 Sec. 4.3.2.1: L = minimo(40 in [1000 mm], 3.7 * raiz_cuadrada(D_ft * t2_in))
    const D_ft_equiv = isUs ? D : D / 0.3048;
    const t2_in_equiv = isUs ? t2Corr : t2Corr / 25.4;
    const lInEquiv = Math.min(40, 3.7 * Math.sqrt(Math.max(0, D_ft_equiv * t2_in_equiv)));
    const criticalLengthL = isUs ? lInEquiv : Math.min(maxLConst, lInEquiv * 25.4);

    const calcOneFootTMin = (gVal: number, stressVal: number) => {
      const effectiveHead = c.isLocalCorrosion
        ? liquidHeightAtBottom
        : Math.max(0, liquidHeightAtBottom - headOffset);
      const raw = (hydroFactor * D * effectiveHead * gVal) / (stressVal * E);
      return {
        raw,
        final: Math.max(minFloorT, raw),
      };
    };

    const oneFootCalc = calcOneFootTMin(G, S);
    const tMinOneFoot = oneFootCalc.final;
    const tMinVdpVal =
      !isRivetedShell && vdpThickByCourse[idx] !== undefined
        ? Math.max(minFloorT, vdpThickByCourse[idx])
        : null;
    const useVdpForCourse = vdpActive && tMinVdpVal !== null && !c.isLocalCorrosion;
    const tMin = useVdpForCourse && tMinVdpVal !== null ? tMinVdpVal : tMinOneFoot;
    const tMinGovernedByFloor = tMin <= minFloorT + (isUs ? 1e-6 : 2.5e-5);

    const oneFootHydro = input.evalHydroTest ? calcOneFootTMin(1.0, St).final : null;
    const vdpHydroVal =
      input.evalHydroTest && !isRivetedShell && vdpHydroThickByCourse[idx] !== undefined
        ? Math.max(minFloorT, vdpHydroThickByCourse[idx])
        : null;
    const tMinHydro = !input.evalHydroTest
      ? null
      : useVdpForCourse && vdpHydroVal !== null
        ? vdpHydroVal
        : oneFootHydro;

    // Effective thickness governing H_max must satisfy BOTH t1 >= t_min and t2 >= 0.60 * t_min (API 653 4.3.2.1 / 4.3.3.1)
    const effectiveTForHmax = Math.min(t1Corr, t2Corr / 0.6);

    let hMaxTotalTank: number;
    let hMaxCourse: number;
    if (effectiveTForHmax < minFloorT) {
      hMaxCourse = 0;
      hMaxTotalTank = courseBottomElev;
    } else if (useVdpForCourse) {
      hMaxTotalTank = solveVdpMaxTankFillLarge(idx, courseBottomElev, effectiveTForHmax, G, false);
      hMaxCourse = Math.max(0, hMaxTotalTank - courseBottomElev);
    } else {
      hMaxCourse = c.isLocalCorrosion
        ? (S * E * effectiveTForHmax) / (hydroFactor * D * G)
        : (S * E * effectiveTForHmax) / (hydroFactor * D * G) + headOffset;
      hMaxTotalTank = courseBottomElev + Math.max(0, hMaxCourse);
    }

    let hMaxHydroTank: number | null = null;
    if (tMinHydro !== null) {
      if (effectiveTForHmax < minFloorT) {
        hMaxHydroTank = courseBottomElev;
      } else if (useVdpForCourse) {
        hMaxHydroTank = solveVdpMaxTankFillLarge(
          idx,
          courseBottomElev,
          effectiveTForHmax,
          1.0,
          true
        );
      } else {
        const hMaxHydroCourse = c.isLocalCorrosion
          ? (St * E * effectiveTForHmax) / (hydroFactor * D * 1.0)
          : (St * E * effectiveTForHmax) / (hydroFactor * D * 1.0) + headOffset;
        hMaxHydroTank = courseBottomElev + Math.max(0, hMaxHydroCourse);
      }
    }

    const crShortTerm = (tPrevCorr - t1Corr) / dtRec;
    const crLongTerm = (c.tNom - t1Corr) / dtTot;
    const crCritical = Math.max(crShortTerm, crLongTerm);
    const rca = t1Corr - tMin;
    const remainingLife =
      rca <= 0 ? 0 : crCritical <= 0 ? 99.9 : Math.max(0, rca / crCritical);

    const courseHasRangeError =
      rawCourse.t2 > rawCourse.t1 ||
      validationIssues.some((v) => v.courseNumber === courseNum && v.severity === 'ERROR');
    const passT1 = !courseHasRangeError && t1Corr >= tMin;
    const passT2 = !courseHasRangeError && t2Corr >= 0.6 * tMin;
    const passHydro = tMinHydro === null ? true : t1Corr >= tMinHydro && t2Corr >= 0.6 * tMinHydro;

    let status: ComplianceStatus = 'CUMPLE';
    if (courseHasRangeError || !passT1 || !passT2) {
      status = 'NO CUMPLE';
    } else if (!passHydro || remainingLife < 2 || rca < (isUs ? 0.02 : 0.5)) {
      status = 'ADVERTENCIA';
    }

    return {
      id: c.id,
      courseNumber: courseNum,
      height: hCourse,
      liquidHeightAtBottom,
      allowableStressS: S,
      allowableHydroStressSt: St,
      jointEfficiency: E,
      isLocalCorrosion: c.isLocalCorrosion,
      tNom: c.tNom,
      tPrevRead: c.tPrev,
      t1Read: c.t1,
      t2Read: c.t2,
      tPrevCorr,
      t1Corr,
      t2Corr,
      criticalLengthL,
      tMinOneFoot,
      tMin,
      tMinVdp: tMinVdpVal,
      tMinHydro,
      tMinGovernedByFloor,
      hMaxCourse,
      hMaxTotalTank,
      hMaxHydroTank,
      crShortTerm,
      crLongTerm,
      crCritical,
      rca,
      remainingLife,
      passT1,
      passT2,
      passHydro,
      rangeError: courseHasRangeError,
      status,
    };
  });

  const bottleneckCourseByHmax =
    courseResults.length > 0
      ? courseResults.reduce((minC, curr) =>
          curr.hMaxTotalTank < minC.hMaxTotalTank ? curr : minC
        )
      : null;

  const bottleneckCourseByRl =
    courseResults.length > 0
      ? courseResults.reduce((minC, curr) =>
          curr.remainingLife < minC.remainingLife ? curr : minC
        )
      : null;

  const tankMaxFillHeightHmax = bottleneckCourseByHmax
    ? Math.min(H_tot, bottleneckCourseByHmax.hMaxTotalTank)
    : H;

  const tankMaxHydroHeightHt =
    input.evalHydroTest && courseResults.length > 0
      ? Math.min(
          H_tot,
          courseResults.reduce((minVal, c) =>
            c.hMaxHydroTank !== null && c.hMaxHydroTank < minVal ? c.hMaxHydroTank : minVal,
            H_tot
          )
        )
      : null;

  const shellHasBlockingRangeError = validationIssues.some(
    (v) => v.severity === 'ERROR' && (v.step === 1 || v.step === 2)
  );
  const shellStatus: ComplianceStatus =
    shellHasBlockingRangeError || courseResults.some((c) => c.status === 'NO CUMPLE')
      ? 'NO CUMPLE'
      : (diameterExceedsOneFootLimit && !input.useVariableDesignPoint && !isRivetedShell) ||
          courseResults.some((c) => c.status === 'ADVERTENCIA')
        ? 'ADVERTENCIA'
        : 'CUMPLE';

  // 1.2 Wind stability & stiffener ring (Seccion 4.3.7 & API 650 5.9.7 Transformed Shell Method)
  const thinnestCourse =
    courseResults.length > 0
      ? courseResults.reduce((minC, curr) => (curr.t1Corr < minC.t1Corr ? curr : minC))
      : null;
  const tSupCorr = thinnestCourse ? thinnestCourse.t1Corr : isUs ? 0.25 : 6.35;
  const V = Math.max(1, input.windSpeed);
  const hSinRig = Math.max(0.1, input.unstiffenedHeight);

  // Compute Transformed Shell Height H_tr from top course downward over hSinRig (API 650 5.9.7.1)
  let remainingSpan = hSinRig;
  let transformedHeightHtr = 0;
  for (let i = courseResults.length - 1; i >= 0 && remainingSpan > 0; i -= 1) {
    const cr = courseResults[i];
    const segH = Math.min(cr.height, remainingSpan);
    const ratio = cr.t1Corr > 0 ? tSupCorr / cr.t1Corr : 1;
    transformedHeightHtr += segH * Math.sqrt(Math.pow(Math.max(0, ratio), 5));
    remainingSpan -= segH;
  }
  if (remainingSpan > 0) {
    transformedHeightHtr += remainingSpan;
  }
  if (courseResults.length === 0) {
    transformedHeightHtr = hSinRig;
  }

  // US: H1 = 947000 * t_in * sqrt((t_in / D_ft)^3) [ft]
  // SI: H1 = 14.938 * t_mm * sqrt((t_mm / D_m)^3) [m]
  const h1Base = isUs
    ? 947000 * tSupCorr * Math.sqrt(Math.pow(Math.max(0, tSupCorr / D), 3))
    : 14.938 * tSupCorr * Math.sqrt(Math.pow(Math.max(0, tSupCorr / D), 3));
  const vRef = isUs ? 120 : 193;
  const h1Adjusted = h1Base * Math.pow(vRef / V, 2);

  // Required Section Modulus Z_req per API 650 5.9.6.1 / 5.9.7.6
  const zRequired = isUs
    ? 0.0001 * D * D * hSinRig * Math.pow(V / 120, 2)
    : 0.05787 * D * D * hSinRig * Math.pow(V / 193, 2);

  const windHeightPass = transformedHeightHtr <= h1Adjusted;
  const windZPass = windHeightPass ? true : input.stiffenerZReal >= zRequired;
  const windStatus: ComplianceStatus =
    windHeightPass || input.stiffenerZReal >= zRequired ? 'CUMPLE' : 'NO CUMPLE';

  // 1.3 Seismic Quantitative Check (API 653 Anexo B / API 650 Anexo E)
  const seismicAspectRatioHD = H / Math.max(0.1, D);
  const seismicSds = Math.max(0, input.seismicSds);
  const seismicSd1 = Math.max(0, input.seismicSd1);
  // Convective period Tc approx 0.578 * sqrt(D_ft) -> sloshing wave delta_s = 0.42 * D * Af (simplified Annex E)
  const tcSec = Math.max(1.5, 0.578 * Math.sqrt(Math.max(1, D_ft_vdp)));
  const afFactor = tcSec <= 4.0 ? Math.min(0.45, 0.6 * (seismicSd1 / tcSec)) : Math.min(0.45, (2.4 * seismicSd1) / (tcSec * tcSec));
  const seismicSloshingWave = 0.42 * D * Math.max(0.02, afFactor);
  const seismicFreeboardAvailable = Math.max(0, H_tot - H);
  const seismicFreeboardPass = !input.evalSeismic || seismicFreeboardAvailable >= seismicSloshingWave;
  // Simplified anchorage ratio J indicator based on aspect ratio H/D and lateral acceleration Sds
  const seismicAnchorageRatioJ = roundTo(
    0.45 * seismicAspectRatioHD * (seismicSds / 0.3) * (input.anchorsGoodCondition ? 0.65 : 1.15),
    3
  );
  const seismicStabilityPass = !input.evalSeismic || (input.anchorsGoodCondition && seismicAnchorageRatioJ <= 1.54);
  const seismicStatus: ComplianceStatus = !input.evalSeismic
    ? 'CUMPLE'
    : !seismicStabilityPass
      ? 'NO CUMPLE'
      : !seismicFreeboardPass || seismicAnchorageRatioJ > 0.785
        ? 'ADVERTENCIA'
        : 'CUMPLE';

  // 1.4 Hot Tapping (Seccion 9.14) & Table 9-2 Carbon Equivalent
  const hotTapThicknessCorr = input.hotTapThicknessRead * factorUt;
  const hotTapMinThickReq = isUs ? 0.1875 : 4.8;
  const hotTapMinHeadReq = isUs ? 3.0 : 0.9;
  const hotTapPass =
    !input.evalHotTap ||
    (hotTapThicknessCorr >= hotTapMinThickReq && input.hotTapLiquidHead >= hotTapMinHeadReq);
  const carbonEquivalentPct =
    Math.max(0, input.steelCarbonPct) +
    Math.max(0, input.steelManganesePct) / 6 +
    Math.max(0, input.steelCrMoVPct) / 5 +
    Math.max(0, input.steelNiCuPct) / 15;
  const ceWithinStandardLimit = carbonEquivalentPct <= 0.45;
  const hotTapStatus: ComplianceStatus = !input.evalHotTap
    ? 'CUMPLE'
    : !hotTapPass
      ? 'NO CUMPLE'
      : !ceWithinStandardLimit
        ? 'ADVERTENCIA'
        : 'CUMPLE';

  // 1.5 Brittle Fracture Consideration (API 653 Seccion 5, Fig. 5-1 & Fig. 5-2)
  const c1Res = courseResults[0];
  const c1ThicknessIn = c1Res ? (isUs ? c1Res.t1Corr : c1Res.t1Corr / 25.4) : 0.5;
  const c1Eff = c1Res ? c1Res.jointEfficiency : 0.85;
  const brittleMembraneStressPsi =
    (2.6 * D_ft_vdp * Math.max(0, H_ft_vdp - 1) * (input.evalHydroTest ? 1.0 : G)) /
    Math.max(0.05, c1ThicknessIn * c1Eff);
  const brittleMembraneStress = isUs
    ? brittleMembraneStressPsi
    : brittleMembraneStressPsi * 0.00689476;
  const brittleExemption7000Pass = brittleMembraneStressPsi <= 7000;
  const maxNomThickIn = courseResults.reduce(
    (maxT, cr) => Math.max(maxT, isUs ? cr.tNom : cr.tNom / 25.4),
    0.25
  );
  // Conservative API 653 Fig. 5-2 MDMT curve approximation (in deg F)
  let mdmtReqF = -20;
  if (input.brittleToughnessGroup === 'DESCONOCIDO_PRE1960') {
    mdmtReqF = maxNomThickIn <= 0.5 ? 20 : maxNomThickIn <= 0.75 ? 45 : 65;
  } else if (input.brittleToughnessGroup === 'A283C_A36') {
    mdmtReqF = maxNomThickIn <= 0.5 ? -10 : maxNomThickIn <= 0.85 ? 25 : 50;
  } else {
    mdmtReqF = maxNomThickIn <= 0.75 ? -30 : 0;
  }
  const brittleMdmtRequired = isUs ? mdmtReqF : ((mdmtReqF - 32) * 5) / 9;
  const brittleTempPass = input.lowestOneDayMeanTemp >= brittleMdmtRequired;
  const brittleStatus: ComplianceStatus = !input.evalBrittleFracture
    ? 'CUMPLE'
    : brittleExemption7000Pass || input.hasHydrotestOrServiceExempt || brittleTempPass
      ? 'CUMPLE'
      : input.unknownMaterial
        ? 'NO CUMPLE'
        : 'ADVERTENCIA';

  // 2.2 Scattered Pitting (Seccion 4.3.2.2)
  const pittingRefCourse =
    courseResults.find((c) => c.id === input.pittingCourseId) ?? courseResults[0] ?? null;
  const clampedPitRemRead = clampToRange(
    input.pitRemainingRead,
    limits.pitRemainingRead.min,
    limits.pitRemainingRead.max
  );
  const clampedPitSum8in = clampToRange(
    input.pitVerticalSum8in,
    limits.pitVerticalSum8in.min,
    limits.pitVerticalSum8in.max
  );
  const clampedPitSpacing = clampToRange(
    input.pitSpacing,
    limits.pitSpacing.min,
    limits.pitSpacing.max
  );
  const pitRemCorr = clampedPitRemRead * factorUt;
  const pitMinReq = pittingRefCourse ? 0.5 * pittingRefCourse.tMin : minFloorT * 0.5;
  const pitMaxSumReq = isUs ? 2.0 : 50.0;
  const pitInteractionThreshold = pittingRefCourse ? 2 * pittingRefCourse.t1Corr : 0;
  const pitPassThickness = pitRemCorr >= pitMinReq;
  const pitPassSum = clampedPitSum8in <= pitMaxSumReq;
  const pitHasInteraction = clampedPitSpacing < pitInteractionThreshold;

  let pittingStatus: ComplianceStatus = 'CUMPLE';
  if (!pitPassThickness || !pitPassSum) {
    pittingStatus = 'NO CUMPLE';
  } else if (pitHasInteraction) {
    pittingStatus = 'ADVERTENCIA';
  }

  // 2.3 Shell Distortions: Peaking, Banding & Out-of-Roundness (Seccion 10.5.3 - 10.5.5)
  const peakingLimit = isUs ? 0.5 : 13.0;
  const bandingLimit = isUs ? 1.0 : 25.0;
  const outOfRoundnessLimitIn =
    D_ft_vdp < 40 ? 0.5 : D_ft_vdp < 150 ? 0.75 : D_ft_vdp < 250 ? 1.0 : 1.25;
  const outOfRoundnessLimit = isUs ? outOfRoundnessLimitIn : roundTo(outOfRoundnessLimitIn * 25.4, 1);
  const peakingPass = input.peakingMeasured <= peakingLimit;
  const bandingPass = input.bandingMeasured <= bandingLimit;
  const outOfRoundnessPass = input.outOfRoundnessMeasured <= outOfRoundnessLimit;
  const shellDistortionStatus: ComplianceStatus =
    peakingPass && bandingPass && outOfRoundnessPass ? 'CUMPLE' : 'NO CUMPLE';

  // 3.1 Tank Bottom & MRT (Seccion 4.4.5) + Cathodic Protection (Seccion 4.4.3 / API RP 651)
  const rtBcCorr = input.rtBcRead * factorUt;
  const rtIpCorr = input.rtIpRead * factorUt;
  const minBottomCurrentCorr = Math.min(rtBcCorr, rtIpCorr);
  const totalBottomRate =
    Math.max(0, input.topCorrosionRateStPr) + Math.max(0, input.bottomCorrosionRateUPr);
  const mrtProjected =
    minBottomCurrentCorr - Math.max(0, input.operatingIntervalOr) * totalBottomRate;
  const mrtMinRequired = input.hasRpbOrCoating
    ? isUs
      ? 0.05
      : 1.3
    : isUs
      ? 0.1
      : 2.5;

  let bottomMrtStatus: ComplianceStatus = 'CUMPLE';
  if (mrtProjected < mrtMinRequired) {
    bottomMrtStatus = 'NO CUMPLE';
  } else if (mrtProjected < mrtMinRequired + (isUs ? 0.02 : 0.55)) {
    bottomMrtStatus = 'ADVERTENCIA';
  }

  const cpLimitMv = -850;
  const cpPass = !input.evalCathodicProtection || input.cpPotentialMv <= cpLimitMv;
  const cpStatus: ComplianceStatus = !input.evalCathodicProtection
    ? 'CUMPLE'
    : cpPass
      ? 'CUMPLE'
      : 'ADVERTENCIA';

  // 3.2 Critical Zone
  const criticalZoneStatus: ComplianceStatus = input.hasCriticalZoneDefect
    ? 'NO CUMPLE'
    : 'CUMPLE';

  // 3.3 Annular Plate (API 653 Sec. 4.4.6 / Table 4-5 & API 650 Table 5.1b) & Roof (4.2.1.2)
  const annularCorr = input.annularThicknessRead * factorUt;
  const course1Result = courseResults[0];
  const c1TInEquiv = course1Result
    ? isUs
      ? course1Result.t1Corr
      : course1Result.t1Corr / 25.4
    : 0.625;
  const D_ft_ann = isUs ? D : D / 0.3048;
  const H_ft_ann = isUs ? H : H / 0.3048;

  // API 653 Table 4-5 Note b: S = 2.34 * D * (H - 1) / t for G < 1.0; API 650 5.5.3 for G >= 1.0
  const useApi650Table51 = G >= 1.0 || input.evalHydroTest;
  const annularStressPsi = useApi650Table51
    ? Math.max(
        (2.6 * D_ft_ann * Math.max(0, H_ft_ann - 1) * G) / Math.max(0.05, c1TInEquiv),
        input.evalHydroTest
          ? (2.6 * D_ft_ann * Math.max(0, H_ft_ann - 1) * 1.0) / Math.max(0.05, c1TInEquiv)
          : 0
      )
    : (2.34 * D_ft_ann * Math.max(0, H_ft_ann - 1)) / Math.max(0.05, c1TInEquiv);

  let annularMinReqIn = 0.17;
  if (!useApi650Table51) {
    // API 653 Table 4-5b (G < 1.0)
    if (c1TInEquiv <= 0.75) {
      annularMinReqIn =
        annularStressPsi < 24300
          ? 0.17
          : annularStressPsi < 27000
            ? 0.2
            : annularStressPsi < 29700
              ? 0.23
              : 0.3;
    } else if (c1TInEquiv <= 1.0) {
      annularMinReqIn =
        annularStressPsi < 24300
          ? 0.17
          : annularStressPsi < 27000
            ? 0.22
            : annularStressPsi < 29700
              ? 0.31
              : 0.38;
    } else if (c1TInEquiv <= 1.25) {
      annularMinReqIn =
        annularStressPsi < 24300 ? 0.17 : annularStressPsi < 27000 ? 0.27 : 0.4;
    } else if (c1TInEquiv <= 1.5) {
      annularMinReqIn =
        annularStressPsi < 24300 ? 0.2 : annularStressPsi < 27000 ? 0.3 : 0.4;
    } else {
      annularMinReqIn = annularStressPsi < 24300 ? 0.27 : 0.36;
    }
  } else {
    // API 650 Table 5.1b (G >= 1.0 or Hydrostatic Test)
    if (c1TInEquiv <= 0.75) {
      annularMinReqIn =
        annularStressPsi <= 27000
          ? 0.236
          : annularStressPsi <= 30000
            ? 0.236
            : annularStressPsi <= 32000
              ? 0.281
              : 0.344;
    } else if (c1TInEquiv <= 1.0) {
      annularMinReqIn =
        annularStressPsi <= 27000
          ? 0.236
          : annularStressPsi <= 30000
            ? 0.281
            : annularStressPsi <= 32000
              ? 0.375
              : 0.438;
    } else if (c1TInEquiv <= 1.25) {
      annularMinReqIn =
        annularStressPsi <= 27000
          ? 0.236
          : annularStressPsi <= 30000
            ? 0.344
            : annularStressPsi <= 32000
              ? 0.469
              : 0.563;
    } else {
      annularMinReqIn =
        annularStressPsi <= 27000
          ? 0.313
          : annularStressPsi <= 30000
            ? 0.438
            : annularStressPsi <= 32000
              ? 0.563
              : 0.625;
    }
  }

  const annularCourse1Stress = isUs ? annularStressPsi : annularStressPsi * 0.00689476;
  const annularTableRef = useApi650Table51
    ? 'API 650 Tabla 5-1 (G >= 1.0 / Hidrostatica)'
    : 'API 653 Tabla 4-5 (G < 1.0)';
  const annularMinReq = isUs ? annularMinReqIn : roundTo(annularMinReqIn * 25.4, 1);
  const chimeMinReq = isUs ? 0.375 : 10.0;
  const annularPass = annularCorr >= annularMinReq;
  const chimePass = input.chimeProjection >= chimeMinReq;

  const roofAvgCorr = input.roofAvgThicknessRead * factorUt;
  const roofMinReq = isUs ? 0.09 : 2.3;
  const roofPass = roofAvgCorr >= roofMinReq && !input.roofHasPerforations;
  const roofFramingPass = input.roofFramingLossPct <= 25;
  const floatingSealLimit = isUs ? 0.5 : 13.0;
  const floatingSealPass =
    input.roofType === 'FIJO_CONICO' || input.floatingSealGapMax <= floatingSealLimit;

  let annularRoofStatus: ComplianceStatus = 'CUMPLE';
  if (!annularPass || !chimePass || !roofPass || !roofFramingPass) {
    annularRoofStatus = 'NO CUMPLE';
  } else if (!floatingSealPass) {
    annularRoofStatus = 'ADVERTENCIA';
  }

  // 4. Settlements (Anexo B) & Plumbness (Seccion 10.5)
  const rawN = isUs ? Math.ceil(D / 10) : Math.ceil(D / 3.05);
  let minPerimeterPointsN = Math.max(8, rawN % 2 === 0 ? rawN : rawN + 1);
  const maxArcSpacing = isUs ? 32 : 10;
  while ((Math.PI * D) / minPerimeterPointsN > maxArcSpacing && minPerimeterPointsN < 256) {
    minPerimeterPointsN += 2;
  }
  const arcSpacingL = (Math.PI * D) / minPerimeterPointsN;

  const steelModulusE = isUs ? 29000000 : 200000;
  // S_max in ft = (11 * L_ft^2 * Y) / (2 * E * H_tot_ft); *12 for inches; in SI *1000 for mm
  const sMaxRawLarge =
    (11 * arcSpacingL * arcSpacingL * effectiveY) / (2 * steelModulusE * H_tot);
  const outOfPlaneMaxS = isUs ? sMaxRawLarge * 12 : sMaxRawLarge * 1000;
  const outOfPlaneR2Pass = input.cosineR2 >= 0.9;
  const outOfPlaneDeflectionPass = input.outOfPlaneMeasuredS <= outOfPlaneMaxS;

  const edgeFactor =
    input.edgeWeldOrientation === 'perpendicular'
      ? isUs
        ? 0.45
        : 37.5
      : isUs
        ? 0.37
        : 30.8;
  const edgeMaxBew = edgeFactor * Math.max(0.1, input.edgeRadius);
  const edgePass = input.edgeSettlementMeasured <= edgeMaxBew;

  const internalFactor = isUs ? 0.37 : 31.0;
  const internalMaxBB = internalFactor * Math.max(0.1, input.internalRadius);
  const internalPass = input.internalSettlementMeasured <= internalMaxBB;

  const plumbnessMax = isUs
    ? Math.min(5.0, (H_tot * 12) / 100)
    : Math.min(125, (H_tot * 1000) / 100);
  const plumbnessPass = input.plumbnessMeasured <= plumbnessMax;

  let settlementStatus: ComplianceStatus = 'CUMPLE';
  if (!outOfPlaneDeflectionPass || !edgePass || !internalPass || !plumbnessPass) {
    settlementStatus = 'NO CUMPLE';
  } else if (!outOfPlaneR2Pass) {
    settlementStatus = 'ADVERTENCIA';
  }

  // 5.1 Inspection Intervals (Seccion 6.3.2, 6.3.3, 6.4.2) - Evaluate across ALL shell courses
  let governingIntervalCourseNumber = courseResults[0]?.courseNumber ?? 1;
  let externalFormalIntervalYears = 5.0;
  let externalUtIntervalYears = 15.0;
  let anyKnownShellRate = false;

  for (const cr of courseResults) {
    const rcaC = Math.max(0, cr.rca);
    const crC = cr.crCritical;
    let cFormal = 5.0;
    let cUt = 5.0;

    if (rcaC <= 0) {
      cFormal = 0;
      cUt = 0;
    } else if (crC > 0) {
      anyKnownShellRate = true;
      cFormal = Math.min(5.0, Math.max(0, rcaC / (4 * crC)));
      cUt = Math.min(15.0, Math.max(0, rcaC / (2 * crC)));
    } else {
      // Corrosion rate not known / <= 0: cap UT at 5.0 yrs per Section 6.3.3.2(a)
      cFormal = 5.0;
      cUt = 5.0;
    }

    if (cFormal < externalFormalIntervalYears || cUt < externalUtIntervalYears) {
      if (cUt <= externalUtIntervalYears) {
        governingIntervalCourseNumber = cr.courseNumber;
      }
      externalFormalIntervalYears = Math.min(externalFormalIntervalYears, cFormal);
      externalUtIntervalYears = Math.min(externalUtIntervalYears, cUt);
    }
  }
  if (!anyKnownShellRate && courseResults.every((c) => c.rca > 0)) {
    externalUtIntervalYears = 5.0;
  }

  // Section 6.4.2: Unknown bottom corrosion rate -> 10-yr max initial interval (6.4.2.1); Known -> 20/30-yr cap (6.4.2.2)
  const internalBottomCapYears =
    totalBottomRate <= 0 ? 10.0 : input.hasRpbOrCoating ? 30.0 : 20.0;
  const rawInternalYears =
    totalBottomRate > 0
      ? (minBottomCurrentCorr - mrtMinRequired) / totalBottomRate
      : internalBottomCapYears;
  const internalBottomIntervalYears = Math.min(
    internalBottomCapYears,
    Math.max(0, rawInternalYears)
  );

  // 5.2 Repair & Weld Dimensional Criteria (Seccion 9, Figure 9-1 & Section 9.3)
  const repairRefCourse =
    courseResults.find((c) => c.id === input.repairRefCourseId) ?? courseResults[0] ?? null;
  const repairRefT = repairRefCourse ? repairRefCourse.t1Corr : isUs ? 0.5 : 12.7;
  const repairThickThreshold = isUs ? 0.5 : 12.7;
  const isThickPlate = repairRefT > repairThickThreshold;

  // API 653 Figure 9-1:
  // If t > 0.50 in (12.7 mm): vertical, horizontal & shell-to-bottom spacing >= max(10 in [250 mm], 8 * t)
  // If t <= 0.50 in (12.7 mm): vertical >= 6 in (150 mm), horizontal >= 3 in (75 mm), shell-to-bottom >= 6 in (150 mm)
  const weldSpacingPatchToExisting = isThickPlate
    ? Math.max(isUs ? 10 : 250, 8 * repairRefT)
    : isUs
      ? 6
      : 150;
  const weldSpacingVertical = isThickPlate
    ? Math.max(isUs ? 10 : 250, 8 * repairRefT)
    : isUs
      ? 6
      : 150;
  const weldSpacingHorizontal = isThickPlate
    ? Math.max(isUs ? 10 : 250, 8 * repairRefT)
    : isUs
      ? 3
      : 75;

  const lapPatchAllowed = repairRefT <= repairThickThreshold;
  const lapPatchMinThickness = isUs ? 0.1875 : 4.8; // Section 9.3.1.3: min 3/16 in (5 mm / 4.8 mm)
  const lapPatchMaxThickness = Math.min(repairThickThreshold, repairRefT); // cannot exceed lesser of 1/2 in or shell plate t
  const lapPatchMinDim = isUs ? 4 : 100;
  const lapPatchMaxVertDim = isUs ? 48 : 1200;
  const lapPatchMaxHorizDim = isUs ? 72 : 1800;
  const lapPatchCornerRadius = isUs ? 2 : 50;
  const lapPatchMinOverlap = isUs ? 1 : 25;
  const lapPatchMaxOverlap = 8 * repairRefT;
  const bottomPatchMinDim = isUs ? 6 : 150;
  const bottomPatchCrossWeldDim = isUs ? 12 : 300;
  const bottomPatchMinDistToShell = isUs ? 3 : 75;

  // Nozzle spacing (Fig. 9-1), Repad thickness & Section 12 Hydrotest parameters
  const nozzleMinToBottomReq = Math.max(isUs ? 3 : 75, 2.5 * repairRefT);
  const nozzleSpacingPass = input.nozzleDistToBottomWeld >= nozzleMinToBottomReq;
  const nozzleRepadPass = input.nozzleRepadThickness >= Math.min(repairRefT, isUs ? 1.5 : 38.1) * 0.9;
  const hydroDurationPass = input.hydroTestDurationHours >= 24 || input.hydroExemptReviewedByEng;
  const vacuumBoxPass = input.vacuumBoxPressurePsi >= 3.0 && input.vacuumBoxPressurePsi <= 10.0;
  const nozzleRepairStatus: ComplianceStatus =
    !nozzleSpacingPass || !nozzleRepadPass || !vacuumBoxPass
      ? 'NO CUMPLE'
      : !hydroDurationPass
        ? 'ADVERTENCIA'
        : 'CUMPLE';

  // 5.3 Decision Matrix & Overall Status
  const checkStatuses: ComplianceStatus[] = [
    shellStatus,
    windStatus,
    seismicStatus,
    hotTapStatus,
    brittleStatus,
    pittingStatus,
    shellDistortionStatus,
    bottomMrtStatus,
    cpStatus,
    criticalZoneStatus,
    annularRoofStatus,
    settlementStatus,
    nozzleRepairStatus,
  ];
  const nonCompliantCount = checkStatuses.filter((s) => s === 'NO CUMPLE').length;
  const warningCount = checkStatuses.filter((s) => s === 'ADVERTENCIA').length;
  const compliantCount = checkStatuses.filter((s) => s === 'CUMPLE').length;

  const overallStatus: ComplianceStatus =
    nonCompliantCount > 0 ? 'NO CUMPLE' : warningCount > 0 ? 'ADVERTENCIA' : 'CUMPLE';

  const needsHeightDerating = tankMaxFillHeightHmax < H;
  const route1Operative = {
    status: (needsHeightDerating || windStatus === 'NO CUMPLE'
      ? 'ADVERTENCIA'
      : 'CUMPLE') as ComplianceStatus,
    headline: needsHeightDerating
      ? `Limitar nivel de llenado a H_max = ${tankMaxFillHeightHmax.toFixed(2)} ${unitLabels.lenLarge}`
      : `Operacion aprobada hasta H = ${H.toFixed(2)} ${unitLabels.lenLarge} con G = ${G.toFixed(2)}`,
    detail: needsHeightDerating
      ? `Reducir altura operativa desde ${H.toFixed(2)} a ${tankMaxFillHeightHmax.toFixed(2)} ${unitLabels.lenLarge} (cuello de botella: Anillo ${bottleneckCourseByHmax?.courseNumber ?? 1}) o bajar gravedad especifica G antes de ejecutar reparaciones.`
      : 'El nivel operativo actual y la gravedad especifica estan dentro de la capacidad de los anillos evaluados. Mantener inspeccion rutinaria mensual y control de nivel bajo vientos extremos.',
  };

  const ffsNeeded =
    diameterExceedsOneFootLimit ||
    pittingStatus !== 'CUMPLE' ||
    settlementStatus !== 'CUMPLE' ||
    courseResults.some((c) => (!c.passT2 && c.passT1) || !c.passHydro);
  const route2EngineeringFfs = {
    status: (ffsNeeded ? 'ADVERTENCIA' : 'CUMPLE') as ComplianceStatus,
    headline: diameterExceedsOneFootLimit
      ? 'Analisis obligatorio Punto de Diseno Variable (API 653 Secc. 4.3.3.2 / API 650 5.6.4)'
      : ffsNeeded
        ? 'Recomendada evaluacion API 579-1 / ASME FFS-1 (Nivel 1, 2 o 3)'
        : 'Sin defectos locales criticos que exijan analisis FFS adicional',
    detail: diameterExceedsOneFootLimit
      ? 'El diametro excede 200 ft (61 m): el metodo de 1 pie es preliminar; ejecutar calculo por Punto de Diseno Variable y FFS API 579-1 segun corresponda.'
      : ffsNeeded
        ? 'Aplicar API 579-1 Parte 4/5/6 para adelgazamiento local o picaduras, Parte 14 / Anexo B para asentamientos o estudio de exencion hidrostatica Seccion 12.3.2.'
        : 'Las condiciones geometricas, picaduras y asentamientos cumplen criterios prescriptivos de API 653; API 579-1 queda disponible como reserva de optimizacion.',
  };

  const mechanicalRepairNeeded =
    shellStatus === 'NO CUMPLE' ||
    windStatus === 'NO CUMPLE' ||
    bottomMrtStatus === 'NO CUMPLE' ||
    criticalZoneStatus === 'NO CUMPLE' ||
    annularRoofStatus === 'NO CUMPLE' ||
    seismicStatus === 'NO CUMPLE';
  const route3MechanicalRepair = {
    status: (mechanicalRepairNeeded ? 'NO CUMPLE' : 'CUMPLE') as ComplianceStatus,
    headline: mechanicalRepairNeeded
      ? 'Requiere intervencion mecanica segun Seccion 9 y prueba Seccion 12'
      : hotTapStatus === 'NO CUMPLE'
        ? 'Hot Tapping bloqueado (Seccion 9.14); sin reparaciones mayores en cuerpo/fondo'
        : 'No se requieren reparaciones mecanicas mayores inmediatas',
    detail: mechanicalRepairNeeded
      ? `Ejecutar reparacion aplicable: ${
          bottomMrtStatus === 'NO CUMPLE' || criticalZoneStatus === 'NO CUMPLE'
            ? 'reemplazo de lamina de fondo/zona critica (soldadura ambos lados); '
            : ''
        }${
          windStatus === 'NO CUMPLE'
            ? 'instalacion o refuerzo de anillo rigidizador contra viento; '
            : ''
        }${
          shellStatus === 'NO CUMPLE'
            ? lapPatchAllowed
              ? 'recargue o parche traslapado en envolvente <= 0.50 in (12.7 mm); '
              : 'inserto a tope o reemplazo de lamina (espesor > 0.50 in); '
            : ''
        }validar con prueba hidrostatica 24 h (Seccion 12.3) o exencion formal (Seccion 12.3.2).`
      : hotTapStatus === 'NO CUMPLE'
        ? 'Suspender corte en caliente por incumplimiento de Seccion 9.14 hasta cumplir espesor >= 3/16 in y nivel >= 3.0 ft (0.9 m) o intervenir fuera de servicio.'
        : 'Conservar integridad actual cumpliendo el programa de inspecciones Seccion 6 y registro en expediente Seccion 13.2.',
  };

  // 5.4 Plain-text Nameplate (Seccion 13.1) - zero asterisks or special chars
  const ring1MatText = input.unknownMaterial
    ? `Material Desconocido (S = ${unknownS.toLocaleString('en-US')} ${unitLabels.stress})`
    : `Y = ${effectiveY.toLocaleString('en-US')} ${unitLabels.stress}, T_uts = ${effectiveTuts.toLocaleString('en-US')} ${unitLabels.stress} (S_inf = ${Math.round(sInf).toLocaleString('en-US')} ${unitLabels.stress})`;

  const nameplateLines = [
    '====================================================================',
    'PLACA DE IDENTIFICACION API 653 (SECCION 13.1)',
    '====================================================================',
    `ESTANDAR DE EVALUACION    : ${input.api653Edition}`,
    `TIPO DE INTERVENCION      : ${input.interventionType.toUpperCase()}`,
    `TAG DEL TANQUE            : ${input.tag}`,
    `DIAMETRO x ALTURA TOTAL   : ${D.toFixed(2)} ${unitLabels.lenLarge} x ${H_tot.toFixed(2)} ${unitLabels.lenLarge}`,
    `ALTURA MAX. LIQUIDO H_max : ${tankMaxFillHeightHmax.toFixed(2)} ${unitLabels.lenLarge}`,
    `GRAVEDAD ESPECIFICA MAX G : ${G.toFixed(2)}`,
    `TEMP. MAXIMA DE DISENO    : ${input.maxDesignTemp.toFixed(1)} ${unitLabels.temp}`,
    `ANILLO 1 (MAT. / ESPESOR) : ${ring1MatText} / t1_corr = ${(courseResults[0]?.t1Corr ?? 0).toFixed(3)} ${unitLabels.lenSmall}`,
    `FECHA DE TERMINACION      : ${input.completionDate}`,
    `EMPRESA EJECUTORA         : ${input.contractorName}`,
    `PRUEBA HIDROSTATICA       : ${input.hydroTestStatus}`,
    '====================================================================',
  ];

  // Pertinent API 653 engineering & safety advisories
  const advisories: EngineeringAdvisory[] = [];
  const sumCourseHeights = courseResults.reduce((acc, c) => acc + c.height, 0);
  const heightDiffTol = isUs ? 0.5 : 0.15;

  if (H > H_tot) {
    advisories.push({
      id: 'liquid-exceeds-height',
      severity: 'ADVERTENCIA',
      title: 'Inconsistencia geometrica: H > H_tot',
      detail: `La altura maxima de liquido ingresada (${H.toFixed(2)} ${unitLabels.lenLarge}) supera la altura total de la envolvente (${H_tot.toFixed(2)} ${unitLabels.lenLarge}). Corrija H o H_tot antes de emitir dictamen.`,
    });
  }

  if (Math.abs(sumCourseHeights - H_tot) > heightDiffTol) {
    advisories.push({
      id: 'courses-sum-mismatch',
      severity: 'ADVERTENCIA',
      title: 'Suma de alturas de anillos difiere de H_tot',
      detail: `La suma de los ${courseResults.length} anillos (${sumCourseHeights.toFixed(2)} ${unitLabels.lenLarge}) no coincide con H_tot (${H_tot.toFixed(2)} ${unitLabels.lenLarge}). Verifique la geometria de la envolvente para evitar errores en H_anillo y pandeo por viento.`,
    });
  }

  if (input.metalTemp > input.maxDesignTemp) {
    advisories.push({
      id: 'temp-exceeds-design',
      severity: 'ADVERTENCIA',
      title: 'Temperatura en servicio supera T_max de diseno',
      detail: `T_metal (${input.metalTemp.toFixed(1)} ${unitLabels.temp}) excede la temperatura maxima de diseno (${input.maxDesignTemp.toFixed(1)} ${unitLabels.temp}). Reevaluar esfuerzos admisibles por temperatura y sellos/techo.`,
    });
  }

  if (input.metalTemp > (isUs ? 200 : 93)) {
    advisories.push({
      id: 'high-temp-ut',
      severity: 'INFO',
      title: 'Protocolo UT de alta temperatura (T_metal > 200 deg F / 93 deg C)',
      detail: 'Use palpador dual de alta temperatura, acoplante termico especifico y bloquee la calibracion en bloque escalonado a la temperatura real de pared.',
    });
  }

  const maxCourseTNom = courseResults.reduce((m, c) => Math.max(m, c.tNom), 0);
  if (
    input.unknownMaterial ||
    (maxCourseTNom > repairThickThreshold && (input.evalHydroTest || input.metalTemp < (isUs ? 60 : 15)))
  ) {
    advisories.push({
      id: 'brittle-fracture-sec5',
      severity: 'ADVERTENCIA',
      title: 'Evaluacion de Fractura Fragil (API 653 Seccion 5)',
      detail: input.unknownMaterial
        ? 'Material desconocido o sin MTR: aplique el arbol de decision de la Seccion 5 (Fig. 5-2) antes de ejecutar prueba hidrostatica o cambios de servicio.'
        : 'Espesor > 0.50 in (12.7 mm) con prueba hidrostatica o baja temperatura: verifique temperatura minima de metal para prevenir fractura fragil (Seccion 5).',
    });
  }

  if (
    shellStatus === 'NO CUMPLE' ||
    bottomMrtStatus === 'NO CUMPLE' ||
    criticalZoneStatus === 'NO CUMPLE' ||
    annularRoofStatus === 'NO CUMPLE'
  ) {
    advisories.push({
      id: 'hydrotest-sec12',
      severity: 'ADVERTENCIA',
      title: 'Requisito de Prueba Hidrostatica post-reparacion (Seccion 12.3)',
      detail: 'Toda reparacion mayor o reconstruccion exige prueba hidrostatica de 24 h (Seccion 12.3.1), salvo exencion tecnica formal documentada bajo Seccion 12.3.2.',
    });
  }

  const checkedDocsCount =
    input.checklistBlock1.filter(Boolean).length +
    input.checklistBlock2.filter(Boolean).length +
    input.checklistBlock3.filter(Boolean).length;
  const totalDocsCount =
    CHECKLIST_BLOCK_1_ITEMS.length + CHECKLIST_BLOCK_2_ITEMS.length + CHECKLIST_BLOCK_3_ITEMS.length;
  if (checkedDocsCount < totalDocsCount) {
    advisories.push({
      id: 'dossier-incomplete',
      severity: 'INFO',
      title: `Expediente Seccion 13.2 incompleto (${checkedDocsCount} de ${totalDocsCount} documentos)`,
      detail: 'Complete la verificacion de planos as-built, MTR, NDE e historial de inspecciones antes del cierre oficial por el Inspector Certificado API 653.',
    });
  }

  if (hasRangeErrors) {
    advisories.unshift({
      id: 'sec43-range-errors',
      severity: 'ADVERTENCIA',
      title: 'Validacion de Rango e Inconsistencias Normativas Detectadas',
      detail: validationIssues
        .filter((v) => v.severity === 'ERROR')
        .map((v) => v.message)
        .join(' '),
    });
  }

  if (isRivetedShell) {
    advisories.push({
      id: 'riveted-sec434',
      severity: 'INFO',
      title: 'Tanque Remachado evaluado bajo Seccion 4.3.4.1',
      detail: `Se aplica esfuerzo admisible S = ${unknownS} ${unitLabels.stress} (${isUs ? '21,000 psi' : '145 MPa'}) y eficiencias de junta de Tabla 4-3. El metodo de Punto de Diseno Variable (Secc. 4.3.3.2) aplica solo a tanques soldados.`,
    });
  }

  return {
    unitLabels,
    factorUt,
    recommendedJointEfficiency,
    isRivetedShell,
    sInf,
    sSup,
    sTInf,
    sTSup,
    effectiveY,
    effectiveTuts,
    tSupCorr,
    transformedHeightHtr,
    h1Base,
    h1Adjusted,
    zRequired,
    windHeightPass,
    windZPass,
    windStatus,
    seismicAspectRatioHD,
    seismicAnchorageRatioJ,
    seismicSloshingWave,
    seismicFreeboardAvailable,
    seismicFreeboardPass,
    seismicStabilityPass,
    seismicStatus,
    hotTapThicknessCorr,
    hotTapMinThickReq,
    hotTapMinHeadReq,
    hotTapPass,
    carbonEquivalentPct,
    ceWithinStandardLimit,
    hotTapStatus,
    brittleMembraneStress,
    brittleExemption7000Pass,
    brittleMdmtRequired,
    brittleTempPass,
    brittleStatus,
    diameterExceedsOneFootLimit,
    vdpActive,
    vdpCourse1Thick,
    courseResults,
    bottleneckCourseByHmax,
    bottleneckCourseByRl,
    tankMaxFillHeightHmax,
    tankMaxHydroHeightHt,
    shellStatus,
    pittingRefCourse,
    pitRemCorr,
    pitMinReq,
    pitMaxSumReq,
    pitInteractionThreshold,
    pitPassThickness,
    pitPassSum,
    pitHasInteraction,
    pittingStatus,
    peakingLimit,
    bandingLimit,
    outOfRoundnessLimit,
    peakingPass,
    bandingPass,
    outOfRoundnessPass,
    shellDistortionStatus,
    rtBcCorr,
    rtIpCorr,
    minBottomCurrentCorr,
    mrtProjected,
    mrtMinRequired,
    bottomMrtStatus,
    cpLimitMv,
    cpPass,
    cpStatus,
    criticalZoneStatus,
    annularCorr,
    annularCourse1Stress,
    annularTableRef,
    annularMinReq,
    chimeMinReq,
    annularPass,
    chimePass,
    roofAvgCorr,
    roofMinReq,
    roofPass,
    roofFramingPass,
    floatingSealLimit,
    floatingSealPass,
    annularRoofStatus,
    minPerimeterPointsN,
    arcSpacingL,
    steelModulusE,
    outOfPlaneMaxS,
    outOfPlaneR2Pass,
    outOfPlaneDeflectionPass,
    edgeMaxBew,
    edgePass,
    internalMaxBB,
    internalPass,
    plumbnessMax,
    plumbnessPass,
    settlementStatus,
    routineIntervalLabel: '1 mes (inspeccion visual rutinaria en servicio)',
    governingIntervalCourseNumber,
    externalFormalIntervalYears,
    externalUtIntervalYears,
    internalBottomIntervalYears,
    internalBottomCapYears,
    repairRefT,
    repairThickThreshold,
    weldSpacingPatchToExisting,
    weldSpacingVertical,
    weldSpacingHorizontal,
    lapPatchAllowed,
    lapPatchMinThickness,
    lapPatchMaxThickness,
    lapPatchMinDim,
    lapPatchMaxVertDim,
    lapPatchMaxHorizDim,
    lapPatchCornerRadius,
    lapPatchMinOverlap,
    lapPatchMaxOverlap,
    bottomPatchMinDim,
    bottomPatchCrossWeldDim,
    bottomPatchMinDistToShell,
    nozzleMinToBottomReq,
    nozzleSpacingPass,
    nozzleRepadPass,
    hydroDurationPass,
    vacuumBoxPass,
    nozzleRepairStatus,
    overallStatus,
    nonCompliantCount,
    warningCount,
    compliantCount,
    route1Operative,
    route2EngineeringFfs,
    route3MechanicalRepair,
    validationIssues,
    hasRangeErrors,
    hasRangeWarnings,
    advisories,
    nameplatePlainText: nameplateLines.join('\n'),
  };
}

/**
 * Generates a 100% clean plain-text full report without asterisks or special math symbols.
 */
export function buildPlainTextFullReport(
  input: Api653CalculatorInput,
  res: Api653EvaluationResult,
  evaluatedSteps: EvaluatedStepsMap = ALL_STEPS_EVALUATED
): string {
  const u = res.unitLabels;
  const isUs = input.unitSystem === 'US';
  const lines: string[] = [];
  const stepDoneCount = ([1, 2, 3, 4, 5] as StepId[]).filter((id) => evaluatedSteps[id]).length;
  const allStepsDone = stepDoneCount === 5;
  const labelOrPending = (stepId: StepId, value: string) =>
    evaluatedSteps[stepId] ? value : 'PENDIENTE DE INGRESO DE DATOS';

  lines.push('====================================================================');
  lines.push('INFORME TECNICO DE INTEGRIDAD MECANICA API 653');
  lines.push('Calculadora Integral API 653 - Evaluacion de Tanques Atmosfericos');
  lines.push('====================================================================');
  lines.push(`Tag del Tanque            : ${input.tag}`);
  lines.push(`Sistema de Unidades       : ${isUs ? 'US Customary (in, ft, psi, deg F)' : 'Sistema Internacional (mm, m, MPa, deg C)'}`);
  lines.push(
    stepDoneCount === 0
      ? 'Dictamen Global           : PENDIENTE DE INGRESO DE DATOS (0 de 5 pasos ingresados)'
      : allStepsDone
        ? `Dictamen Global           : ${res.overallStatus} (Cumple: ${res.compliantCount} | Advertencia: ${res.warningCount} | No Cumple: ${res.nonCompliantCount})`
        : `Dictamen Global           : EVALUACION PARCIAL (${stepDoneCount} de 5 pasos ingresados)`
  );
  lines.push(`Fecha de Evaluacion       : ${input.completionDate}`);
  lines.push('');

  lines.push('--------------------------------------------------------------------');
  lines.push('PASO 1: DATOS GENERALES, CORRECCION TERMICA UT Y CARGAS EXTERNAS');
  lines.push('--------------------------------------------------------------------');
  lines.push(`Diametro Nominal D        : ${input.diameter.toFixed(2)} ${u.lenLarge}`);
  lines.push(`Altura Liquido H          : ${input.liquidHeight.toFixed(2)} ${u.lenLarge} | Altura Total H_tot: ${input.totalHeight.toFixed(2)} ${u.lenLarge}`);
  lines.push(`Gravedad Especifica G     : ${input.specificGravity.toFixed(2)} | Eval. Hidrostatica (G=1.00): ${input.evalHydroTest ? 'SI' : 'NO'}`);
  lines.push(`Temperatura Metal T_metal : ${input.metalTemp.toFixed(1)} ${u.temp}`);
  lines.push(
    isUs
      ? 'Formula Factor UT         : Factor_UT = 1 - 0.0001 x (T_metal_F - 70)'
      : 'Formula Factor UT         : Factor_UT = 1 - 0.00018 x (T_metal_C - 21.11)'
  );
  lines.push(`Factor_UT Calculado       : ${res.factorUt.toFixed(5)}`);
  lines.push('Instrumentos UT           : Medidor ultrasonico UT calibrado en bloque escalonado a temperatura real + termometro de contacto o pirometro infrarrojo.');
  lines.push(`Acero                     : ${input.unknownMaterial ? 'Material Desconocido (Tabla 4-1)' : 'Material Conocido'} | Y = ${res.effectiveY.toFixed(0)} ${u.stress} | T_uts = ${res.effectiveTuts.toFixed(0)} ${u.stress}`);
  lines.push(`Esfuerzos Admisibles      : Producto S_inf = ${res.sInf.toFixed(1)} ${u.stress}, S_sup = ${res.sSup.toFixed(1)} ${u.stress} | Prueba Hidro St_inf = ${res.sTInf.toFixed(1)} ${u.stress}, St_sup = ${res.sTSup.toFixed(1)} ${u.stress}`);
  lines.push('Instrumentos Material     : Certificado MTR, analizador XRF/PMI y durometro portatil.');
  lines.push(`Periodos Corrosion        : Corto Plazo dt_rec = ${input.yearsSinceLastInspection.toFixed(1)} anios | Largo Plazo dt_tot = ${input.yearsSinceConstruction.toFixed(1)} anios`);
  lines.push('');
  lines.push('1.2 Estabilidad contra Viento y Anillo Rigidizador (Seccion 4.3.7 / API 650 5.9.7):');
  lines.push(`  Velocidad Viento V      : ${input.windSpeed.toFixed(1)} ${u.wind} | H_sin_rig = ${input.unstiffenedHeight.toFixed(2)} ${u.lenLarge} | H_transformada H_tr = ${res.transformedHeightHtr.toFixed(2)} ${u.lenLarge} | Z_real = ${input.stiffenerZReal.toFixed(2)} ${u.secMod}`);
  lines.push(`  H1 Base / Ajustada      : H1 = ${res.h1Base.toFixed(2)} ${u.lenLarge} | H1_adj = ${res.h1Adjusted.toFixed(2)} ${u.lenLarge}`);
  lines.push(`  Modulo Requerido Z_req  : ${res.zRequired.toFixed(2)} ${u.secMod} | Estado Viento: ${labelOrPending(1, res.windStatus)}`);
  lines.push('  Instrumentos            : Anemometro o datos meteorologicos de sitio, medidor UT, cinta metrica y galgas de soldadura.');
  lines.push('  Solucion                : Verificar H_tr <= H1_adj y Z_real >= Z_req; de lo contrario instalar/reforzar rigidizador o limitar nivel bajo vientos fuertes.');
  lines.push('');
  lines.push('1.3 Evaluacion Sismica Cuantitativa y Anclajes (Anexo B / API 650 Anexo E):');
  lines.push(`  Evaluar Sismo: ${input.evalSeismic ? 'SI' : 'NO'} | S_DS=${input.seismicSds.toFixed(2)}g | S_D1=${input.seismicSd1.toFixed(2)}g | Relacion H/D=${res.seismicAspectRatioHD.toFixed(2)} | Factor Anclaje J=${res.seismicAnchorageRatioJ.toFixed(2)} | Ola Libre delta_s=${res.seismicSloshingWave.toFixed(2)} ${u.lenLarge} (Borde libre disponible=${res.seismicFreeboardAvailable.toFixed(2)} ${u.lenLarge}) | Estado: ${labelOrPending(1, res.seismicStatus)}`);
  lines.push('  Instrumentos            : Estacion total, nivel topografico, MT/PT en pernos, arandelas, tuercas y sillas de anclaje.');
  lines.push('');
  lines.push('1.4 Corte en Caliente / Hot Tapping y Carbono Equivalente CE (Seccion 9.14 / Tabla 9-2):');
  lines.push(`  Evaluar Hot Tapping: ${input.evalHotTap ? 'SI' : 'NO'} | Espesor Corregido = ${res.hotTapThicknessCorr.toFixed(3)} ${u.lenSmall} (Min >= ${res.hotTapMinThickReq.toFixed(3)} ${u.lenSmall}) | Columna Liquido = ${input.hotTapLiquidHead.toFixed(2)} ${u.lenLarge} (Min >= ${res.hotTapMinHeadReq.toFixed(2)} ${u.lenLarge}) | CE = ${res.carbonEquivalentPct.toFixed(3)}% (Limite <= 0.45%) | Estado: ${labelOrPending(1, res.hotTapStatus)}`);
  lines.push('  Instrumentos            : Medidor UT, detector de laminaciones por ultrasonido, analizador PMI/OES, termometro/pirometro y cinta de aforo/radar.');
  lines.push('');
  lines.push('1.5 Evaluacion de Fractura Fragil (Seccion 5 / Fig. 5-1 y 5-2):');
  lines.push(`  Esfuerzo Membrana Anillo 1 = ${res.brittleMembraneStress.toFixed(1)} ${u.stress} (Exencion <= 7,000 psi / 48.3 MPa: ${res.brittleExemption7000Pass ? 'SI' : 'NO'}) | L1DMAT = ${input.lowestOneDayMeanTemp.toFixed(1)} ${u.temp} vs MDMT Requerida = ${res.brittleMdmtRequired.toFixed(1)} ${u.temp} | Estado: ${labelOrPending(1, res.brittleStatus)}`);
  lines.push('');

  lines.push('--------------------------------------------------------------------');
  lines.push('PASO 2: EVALUACION ANILLO POR ANILLO, VDP, PICADURAS Y DISTORSIONES (SECCION 4.3 / 10.5)');
  lines.push('--------------------------------------------------------------------');
  lines.push(`Estado Envolvente         : ${labelOrPending(2, res.shellStatus)} | Metodo Activo: ${res.isRivetedShell ? 'Seccion 4.3.4 Remachado' : res.vdpActive ? 'Punto de Diseno Variable (Secc. 4.3.3.2 / API 650 5.6.4)' : '1 Pie (Secc. 4.3.3.1)'} | H_max Tanque = ${res.tankMaxFillHeightHmax.toFixed(2)} ${u.lenLarge} (Cuello de botella: Anillo ${res.bottleneckCourseByHmax?.courseNumber ?? 1})${res.tankMaxHydroHeightHt !== null ? ` | H_t Hidro = ${res.tankMaxHydroHeightHt.toFixed(2)} ${u.lenLarge}` : ''}`);
  if (res.diameterExceedsOneFootLimit && !input.useVariableDesignPoint && !res.isRivetedShell) {
    lines.push('ADVERTENCIA NORMATIVA     : D > 200 ft (61 m). Punto de Diseno Variable activado automaticamente (Seccion 4.3.3.2 / API 650 5.6.4).');
  }
  res.courseResults.forEach((c) => {
    lines.push(
      `  Anillo ${c.courseNumber} [${c.isLocalCorrosion ? 'Local' : 'Completo'}] | E=${c.jointEfficiency.toFixed(2)} | H_anillo=${c.liquidHeightAtBottom.toFixed(2)} ${u.lenLarge} | L=${c.criticalLengthL.toFixed(1)} ${u.lenSmall} | t1_corr=${c.t1Corr.toFixed(3)} ${u.lenSmall} | t2_corr=${c.t2Corr.toFixed(3)} ${u.lenSmall} | t_min=${c.tMin.toFixed(3)} ${u.lenSmall}${c.tMinVdp !== null ? ` (VDP=${c.tMinVdp.toFixed(3)}, 1ft=${c.tMinOneFoot.toFixed(3)})` : ''} | H_max_tanque=${c.hMaxTotalTank.toFixed(2)} ${u.lenLarge} | CR=${c.crCritical.toFixed(4)} ${u.rate} | RL=${c.remainingLife.toFixed(1)} anios | ${labelOrPending(2, c.status)}`
    );
  });
  lines.push('  Instrumentos Envolvente : Cinta de acero, medidor UT con palpador de 1/4 in o contacto, pit gauge, RT/PAUT, XRF.');
  lines.push('');
  lines.push('2.2 Picaduras Dispersas (Seccion 4.3.2.2) e Interaccion:');
  lines.push(`  t_rem_corr = ${res.pitRemCorr.toFixed(3)} ${u.lenSmall} (Min >= ${res.pitMinReq.toFixed(3)} ${u.lenSmall}) | Suma Vertical = ${input.pitVerticalSum8in.toFixed(2)} ${u.lenSmall} (Max <= ${res.pitMaxSumReq.toFixed(2)} ${u.lenSmall}) | Separacion = ${input.pitSpacing.toFixed(2)} ${u.lenSmall} (Umbral interaccion 2 x t1_corr = ${res.pitInteractionThreshold.toFixed(3)} ${u.lenSmall}) | Estado: ${labelOrPending(2, res.pittingStatus)}`);
  lines.push('  Instrumentos Picaduras  : Pit gauge, regla de 8 in (200 mm), plantilla de cuadricula, calibrador Vernier y UT lado opuesto.');
  lines.push('');
  lines.push('2.3 Distorsiones de Envolvente: Peaking, Banding y Ovalidad (Seccion 10.5.3 - 10.5.5):');
  lines.push(`  Peaking = ${input.peakingMeasured.toFixed(2)}/${res.peakingLimit.toFixed(2)} ${u.lenSmall} | Banding = ${input.bandingMeasured.toFixed(2)}/${res.bandingLimit.toFixed(2)} ${u.lenSmall} | Ovalidad = ${input.outOfRoundnessMeasured.toFixed(2)}/${res.outOfRoundnessLimit.toFixed(2)} ${u.lenSmall} | Estado: ${labelOrPending(2, res.shellDistortionStatus)}`);
  lines.push('');

  lines.push('--------------------------------------------------------------------');
  lines.push('PASO 3: FONDO (MRT, PROTECCION CATODICA Y ZONA CRITICA), ANULAR Y TECHO');
  lines.push('--------------------------------------------------------------------');
  lines.push(`Formula MRT               : MRT = minimo(RT_bc_corr, RT_ip_corr) - Or x (StPr + UPr)`);
  lines.push(`RT_bc_corr = ${res.rtBcCorr.toFixed(3)} ${u.lenSmall} | RT_ip_corr = ${res.rtIpCorr.toFixed(3)} ${u.lenSmall} | MRT Proyectado = ${res.mrtProjected.toFixed(3)} ${u.lenSmall} (Min >= ${res.mrtMinRequired.toFixed(3)} ${u.lenSmall}, RPB=${input.hasRpbOrCoating ? 'SI' : 'NO'}) | Estado MRT: ${labelOrPending(3, res.bottomMrtStatus)}`);
  lines.push(`Proteccion Catodica 4.4.3 : ${input.evalCathodicProtection ? `Potencial = ${input.cpPotentialMv.toFixed(0)} mV CSE (Criterio <= -850 mV)` : 'No aplica'} | Estado PC: ${labelOrPending(3, res.cpStatus)}`);
  lines.push(`Zona Critica 3 in (75 mm) : ${input.hasCriticalZoneDefect ? 'DEFECTO DETECTADO - NO se permiten parches traslapados convencionales' : 'Sin defectos en franja critica'} | Estado: ${labelOrPending(3, res.criticalZoneStatus)}`);
  lines.push(`Placa Anular / Chime      : t_anular_corr = ${res.annularCorr.toFixed(3)} ${u.lenSmall} (>= ${res.annularMinReq.toFixed(3)} ${u.lenSmall} segun ${res.annularTableRef}, S_1=${res.annularCourse1Stress.toFixed(1)} ${u.stress}) | Chime = ${input.chimeProjection.toFixed(3)} ${u.lenSmall} (>= ${res.chimeMinReq.toFixed(3)} ${u.lenSmall})`);
  lines.push(`Techo y Sellos (4.2/Anx.H): Tipo=${input.roofType} | t_techo_corr = ${res.roofAvgCorr.toFixed(3)} ${u.lenSmall} (>= ${res.roofMinReq.toFixed(3)} ${u.lenSmall}) | Perdida vigas/col=${input.roofFramingLossPct.toFixed(0)}% (<= 25%) | Brecha sello=${input.floatingSealGapMax.toFixed(2)} ${u.lenSmall} | Perforaciones: ${input.roofHasPerforations ? 'SI' : 'NO'} | Estado Anular/Techo: ${labelOrPending(3, res.annularRoofStatus)}`);
  lines.push('Instrumentos Fondo/Techo  : Escaner MFL, UT A-Scan/B-Scan, pit gauge, escaner laser 3D, multimetro y electrodo Cu/CuSO4, regla/Vernier, UT de linea de retardo.');
  lines.push('');

  lines.push('--------------------------------------------------------------------');
  lines.push('PASO 4: ASENTAMIENTOS (ANEXO B) Y TOLERANCIAS GEOMETRICAS (SECCION 10.5)');
  lines.push('--------------------------------------------------------------------');
  lines.push(`Puntos Perimetrales N     : ${res.minPerimeterPointsN} puntos | Arco L = ${res.arcSpacingL.toFixed(2)} ${u.lenLarge}`);
  lines.push(`Fuera del Plano (B.2.2)   : R2 = ${input.cosineR2.toFixed(3)} (>= 0.90) | S_med = ${input.outOfPlaneMeasuredS.toFixed(3)} ${u.lenSmall} vs S_max = ${res.outOfPlaneMaxS.toFixed(3)} ${u.lenSmall}`);
  lines.push(`Borde (B.2.3)             : R_borde = ${input.edgeRadius.toFixed(2)} ${u.lenLarge} (${input.edgeWeldOrientation}) | Bew_med = ${input.edgeSettlementMeasured.toFixed(3)} ${u.lenSmall} vs Bew_max = ${res.edgeMaxBew.toFixed(3)} ${u.lenSmall}`);
  lines.push(`Interno Fondo (B.2.4)     : R_int = ${input.internalRadius.toFixed(2)} ${u.lenLarge} | BB_med = ${input.internalSettlementMeasured.toFixed(3)} ${u.lenSmall} vs BB_max = ${res.internalMaxBB.toFixed(3)} ${u.lenSmall}`);
  lines.push(`Verticalidad (Secc. 10.5) : Desviacion = ${input.plumbnessMeasured.toFixed(3)} ${u.lenSmall} vs Limite = ${res.plumbnessMax.toFixed(3)} ${u.lenSmall} | Estado: ${labelOrPending(4, res.settlementStatus)}`);
  lines.push('Instrumentos Topografia   : Nivel optico/digital con mira, estacion total, escaner LiDAR, teodolito/plomada optica, regla recta y cinta metrica.');
  lines.push('');

  lines.push('--------------------------------------------------------------------');
  lines.push('PASO 5: INTERVALOS, REPARACIONES, MATRIZ API 579-1 Y SECCION 13');
  lines.push('--------------------------------------------------------------------');
  lines.push(`5.1 Intervalos Maximos de Inspeccion (Seccion 6 - Anillo Gobernante #${res.governingIntervalCourseNumber}):`);
  lines.push(`  Rutinaria en servicio   : ${res.routineIntervalLabel}`);
  lines.push(`  Externa formal          : ${res.externalFormalIntervalYears.toFixed(2)} anios (tope 5.0 anios)`);
  lines.push(`  Medicion UT externa     : ${res.externalUtIntervalYears.toFixed(2)} anios (tope 15.0 anios o 5.0 si CR desconocida)`);
  lines.push(`  Interna subsecuente     : ${res.internalBottomIntervalYears.toFixed(2)} anios (tope ${res.internalBottomCapYears.toFixed(0)} anios)`);
  lines.push('');
  lines.push('5.2 Criterios Dimensionales de Reparaciones, Boquillas y Prueba Secc. 12:');
  lines.push(`  Espesor referencia t    : ${res.repairRefT.toFixed(3)} ${u.lenSmall}`);
  lines.push(`  Cuerpo a fondo/boquilla : >= ${res.weldSpacingPatchToExisting.toFixed(2)} ${u.lenSmall}`);
  lines.push(`  Entre sold. verticales  : >= ${res.weldSpacingVertical.toFixed(2)} ${u.lenSmall}`);
  lines.push(`  Entre sold. horizontales: >= ${res.weldSpacingHorizontal.toFixed(2)} ${u.lenSmall}`);
  lines.push(`  Boquilla a sold. fondo  : ${input.nozzleDistToBottomWeld.toFixed(2)} ${u.lenSmall} (Min >= ${res.nozzleMinToBottomReq.toFixed(2)} ${u.lenSmall}) | Repad=${input.nozzleRepadThickness.toFixed(3)} ${u.lenSmall} | Estado Boquilla/Prueba: ${labelOrPending(5, res.nozzleRepairStatus)}`);
  lines.push(`  Prueba Hidro / Caja Vac.: Duracion=${input.hydroTestDurationHours.toFixed(0)} h (>= 24h o exencion 12.3.2=${input.hydroExemptReviewedByEng ? 'SI' : 'NO'}) | Vacio=${input.vacuumBoxPressurePsi.toFixed(1)} psi (3-10 psi)`);
  lines.push(`  Parche traslapado cuerpo: ${res.lapPatchAllowed ? `PERMITIDO (t entre ${res.lapPatchMinThickness.toFixed(3)} y ${res.lapPatchMaxThickness.toFixed(3)} ${u.lenSmall}, dim ${res.lapPatchMinDim} a ${res.lapPatchMaxVertDim}x${res.lapPatchMaxHorizDim} ${u.lenSmall}, R >= ${res.lapPatchCornerRadius} ${u.lenSmall}, traslape ${res.lapPatchMinOverlap} a ${res.lapPatchMaxOverlap.toFixed(2)} ${u.lenSmall})` : 'NO PERMITIDO (t_cuerpo > 0.50 in / 12.7 mm, usar inserto a tope)'}`);
  lines.push(`  Parche de fondo (9.10)  : >= ${res.bottomPatchMinDim} ${u.lenSmall} (>= ${res.bottomPatchCrossWeldDim} ${u.lenSmall} si cruza soldadura), dist >= ${res.bottomPatchMinDistToShell} ${u.lenSmall} a union cuerpo-fondo, caja de vacio 3-5 psi o 8-10 psi`);
  lines.push('');
  lines.push('5.3 Matriz de Decision de 3 Rutas:');
  if (allStepsDone) {
    lines.push(`  Ruta 1 (Operativa)      : [${res.route1Operative.status}] ${res.route1Operative.headline} - ${res.route1Operative.detail}`);
    lines.push(`  Ruta 2 (API 579-1 FFS)  : [${res.route2EngineeringFfs.status}] ${res.route2EngineeringFfs.headline} - ${res.route2EngineeringFfs.detail}`);
    lines.push(`  Ruta 3 (Rep. Mecanica)  : [${res.route3MechanicalRepair.status}] ${res.route3MechanicalRepair.headline} - ${res.route3MechanicalRepair.detail}`);
  } else {
    lines.push(`  Estado Matriz           : PENDIENTE / EVALUACION PARCIAL (${stepDoneCount} de 5 pasos ingresados). Complete los 5 pasos para emitir las 3 rutas definitivas.`);
  }
  lines.push('');
  if (res.validationIssues.length > 0) {
    lines.push('VALIDACION DE RANGOS NORMATIVOS E INVARIANTES:');
    res.validationIssues.forEach((issue) => {
      lines.push(`  [${issue.severity}] Paso ${issue.step}: ${issue.message}`);
    });
    lines.push('');
  }
  if (res.advisories.length > 0) {
    lines.push('AVISOS TECNICOS Y VALIDACIONES NORMATIVAS PERTINENTES:');
    res.advisories.forEach((adv) => {
      lines.push(`  [${adv.severity}] ${adv.title}: ${adv.detail}`);
    });
    lines.push('');
  }
  lines.push('NOTA DE RESPONSABILIDAD TECNICA:');
  lines.push('  Esta evaluacion es una herramienta de calculo de soporte. La aprobacion final para operacion, alteracion o reparacion debe ser validada y firmada por un Inspector Certificado API 653 (y un ingeniero especialista cuando aplique Seccion 4.3.3.2 o API 579-1).');
  lines.push('');
  lines.push(res.nameplatePlainText);
  lines.push('');
  lines.push('EXPEDIENTE HISTORICO SECCION 13.2:');
  lines.push('  Bloque 1 (Construccion Original):');
  CHECKLIST_BLOCK_1_ITEMS.forEach((item, i) => {
    lines.push(`    [${input.checklistBlock1[i] ? 'X' : ' '}] ${item}`);
  });
  lines.push('  Bloque 2 (Historial de Inspecciones):');
  CHECKLIST_BLOCK_2_ITEMS.forEach((item, i) => {
    lines.push(`    [${input.checklistBlock2[i] ? 'X' : ' '}] ${item}`);
  });
  lines.push('  Bloque 3 (Reparaciones y Alteraciones):');
  CHECKLIST_BLOCK_3_ITEMS.forEach((item, i) => {
    lines.push(`    [${input.checklistBlock3[i] ? 'X' : ' '}] ${item}`);
  });

  return lines.join('\n');
}
