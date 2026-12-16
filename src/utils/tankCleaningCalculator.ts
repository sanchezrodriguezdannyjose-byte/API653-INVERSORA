import { INSTITUTIONAL_META, TANK_INFO, TankId } from '../data/activitiesData';

export type PrecisionMode = 'valuacion' | 'exacto';
export type FloorBasis = 'nominal' | 'interno';
export type RoofGeometryType = 'conico_soportado' | 'conico_autosoportado' | 'flotante';
export type RoofSlopePreset = '1:16' | '1:12' | '1:8' | '2:12' | '3:12' | 'custom';
export type ColumnDiameterMode = 'geometric' | 'nps_od';
export type ColumnHeightMode = 'uniform' | 'sloped';
export type ColumnLayoutPreset = '1_7_14' | '1_6_15' | '6_16' | '1_8_16' | '1_6' | 'custom';
export type CleaningPartidaKey = 'piso' | 'paredes' | 'parales' | 'techo';
export type TankPresetId = TankId | 'CUSTOM';

export interface CustomColumnRingInput {
  id: string;
  label: string;
  count: number;
  /** Fraction of internal radius R_int (0 = center column, e.g. 0.36, 0.70) */
  radiusRatio: number;
}

export interface TankCleaningInput {
  presetId: TankPresetId;
  tankCode: string;
  tankLabel: string;
  fuelType: string;
  reviewers: string;
  sheetDate: string;
  notes: string;

  // Shell & diameter geometry
  diameterNominalM: number;
  shellThicknessMm: number;
  shellHeightM: number;
  washedHeightM: number;
  courseCount: number;

  // Roof geometry
  roofType: RoofGeometryType;
  roofSlopePreset: RoofSlopePreset;
  customConeRiseM: number;
  pontoonWidthM: number;

  // Internal support columns (parales) or floating roof legs
  columnCount: number;
  columnDiameterIn: number;
  columnDiameterMode: ColumnDiameterMode;
  columnHeightM: number;
  columnHeightMode: ColumnHeightMode;
  columnLayoutPreset: ColumnLayoutPreset;
  customRings: CustomColumnRingInput[];

  // Calculation & valuation criteria
  precisionMode: PrecisionMode;
  floorBasis: FloorBasis;
  deductColumnFootprints: boolean;
  includeRoofFraming: boolean;
  roofFramingFactorPct: number;
  includeAccessories: boolean;
  manwayCount: number;
  manwayDiameterIn: number;
  manwayDepthM: number;
  nozzleCount: number;
  sumpAreaM2: number;

  // Per-partida activation & valuation progress (%)
  enabledPartidas: Record<CleaningPartidaKey, boolean>;
  progressPartidas: Record<CleaningPartidaKey, number>;

  // Internal tank cleaning activity toggles & editable field factors
  enabledActivities: {
    desgasificacion: boolean;
    extraccionLodos: boolean;
    transporteLodos: boolean;
    disposicionLodos: boolean;
    remocionFibra: boolean;
    lavadoSspcSp1: boolean;
    sandblastingSp10: boolean;
  };
  airChangesPerHour: number;
  totalAirChangesRequired: number;
  extractorCount: number;
  extractorCfmEach: number;
  sludgeThicknessCm: number;
  vacuumCapacityM3: number;
  sludgeDistanceKm: number;
  fiberRemovedPct: number;
  fiberM2PerBigBag: number;
  waterLitersPerM2: number;
  degreaserLitersPerM2: number;
  sandblastingSurfaces: Record<CleaningPartidaKey, boolean>;
  contractualPartida627M2: number;
}

export interface PartidaCalculationResult {
  key: CleaningPartidaKey;
  label: string;
  shortLabel: string;
  criterion: string;
  apiRef: string;
  formula: string;
  substitution: string;
  detailNote: string;
  enabled: boolean;
  areaFullM2: number;
  areaExactM2: number;
  deltaVsExactM2: number;
  pctExecuted: number;
  areaExecutedM2: number;
  sharePct: number;
  displayDecimals: number;
  colorHex: string;
}

export interface OptionalExtraResult {
  id: 'estructura_techo' | 'accesorios_internos';
  label: string;
  criterion: string;
  apiRef: string;
  enabled: boolean;
  areaM2: number;
  detailNote: string;
}

export interface ShellCourseBreakdown {
  courseNumber: number; // 1 = bottom course (API 653 §4.3)
  code: string;
  bottomElevM: number;
  topElevM: number;
  heightM: number;
  washedHeightM: number;
  washedPct: number;
  areaM2: number;
  washedAreaM2: number;
  nominalThicknessMm: number;
}

export interface ColumnPosition {
  id: string;
  index: number;
  ringLabel: string;
  radiusM: number;
  angleDeg: number;
  xM: number;
  yM: number;
  heightM: number;
}

export interface ColumnRingBreakdown {
  id: string;
  label: string;
  count: number;
  radiusRatio: number;
  radiusM: number;
  radialSpanFromPrevM: number;
  angleStepDeg: number;
  chordSpacingM: number;
  arcSpacingM: number;
  columnHeightM: number;
  areaEachM2: number;
  areaTotalM2: number;
  positions: ColumnPosition[];
}

export interface CleaningActivityResult {
  id: string;
  gtecCode: string;
  apiRef: string;
  name: string;
  formula: string;
  quantityDisplay: string;
  quantityValue: number;
  unit: string;
  secondaryNote: string;
  enabled: boolean;
}

export interface TankCleaningResult {
  // Derived geometry
  dNomM: number;
  tMm: number;
  tM: number;
  dIntM: number;
  rNomM: number;
  rIntM: number;
  shellHeightM: number;
  washedHeightM: number;
  perimeterNomM: number;
  perimeterIntExactM: number;
  perimeterIntUsedM: number;
  slopeLabel: string;
  slopeRatio: number;
  coneRiseM: number;
  coneAngleDeg: number;
  generatrixExactM: number;
  generatrixUsedM: number;
  coneSectorAngleDeg: number;
  coneNotchDeg: number;
  pontoonWidthM: number;
  annularWidthMinM: number;
  criticalZoneMm: number;

  // Column derived
  activeColumnCount: number;
  columnDiaInEffective: number;
  columnDiaM: number;
  columnPerimeterM: number;
  columnAreaUniformEachM2: number;
  columnFootprintEachM2: number;
  columnFootprintTotalM2: number;
  columnRingSummaryLabel: string;
  columnRings: ColumnRingBreakdown[];
  allColumns: ColumnPosition[];

  // Floor alternative comparisons
  floorNominalExactM2: number;
  floorInternalExactM2: number;

  // Core 4 partidas + optional extras
  partidas: PartidaCalculationResult[];
  partidasMap: Record<CleaningPartidaKey, PartidaCalculationResult>;
  optionalExtras: OptionalExtraResult[];
  courses: ShellCourseBreakdown[];

  // Totals
  coreTotalFullM2: number;
  coreTotalExactM2: number;
  coreDeltaVsExactM2: number;
  coreTotalExecutedM2: number;
  optionalExtrasTotalM2: number;
  grandTotalFullM2: number;
  grandTotalExecutedM2: number;
  weightedProgressPct: number;
  contractualCoveragePct: number;
  dominantPartida: PartidaCalculationResult | null;

  // Volumes & cleaning activity deliverables
  shellVolumeM3: number;
  coneVolumeM3: number;
  totalInternalVolumeM3: number;
  totalInternalVolumeFt3: number;
  totalInternalVolumeBbl: number;
  totalExtractorCfm: number;
  totalExtractorM3h: number;
  purgeHoursByCfm: number;
  sludgeVolumeM3: number;
  sludgeVolumeBbl: number;
  vacuumTrips: number;
  sludgeTransportM3Km: number;
  fiberRemovedM2: number;
  fiberRemainingM2: number;
  estimatedBigBags: number;
  waterLiters: number;
  degreaserLiters: number;
  sandblastingAreaM2: number;
  activities: CleaningActivityResult[];
}

export interface SavedCleaningSheet {
  id: string;
  name: string;
  savedAt: string;
  totalM2: number;
  tankCode: string;
  input: TankCleaningInput;
}

export const CLEANING_SHEETS_STORAGE_KEY = 'sgm_api653_tank_cleaning_sheets_v1';
const BBL_PER_M3 = 1 / 0.1589872949;
const FT3_PER_M3 = 35.31466672;
const M3H_PER_CFM = 1.6990108;

/** ASME B36.10M actual outside diameters (in) for common NPS pipe column sizes */
const NPS_OD_INCHES: Record<number, number> = {
  2: 2.375,
  3: 3.5,
  4: 4.5,
  6: 6.625,
  8: 8.625,
  10: 10.75,
  12: 12.75,
  14: 14,
  16: 16,
};

export function getNpsOdInches(nominalIn: number): number {
  const rounded = Math.round(nominalIn);
  if (Math.abs(nominalIn - rounded) < 0.05 && NPS_OD_INCHES[rounded] !== undefined) {
    return NPS_OD_INCHES[rounded];
  }
  return nominalIn;
}

export function roundTo(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function formatEsNumber(value: number, decimals = 2, trimTrailingZeros = false): string {
  if (!Number.isFinite(value)) return '0';
  return value.toLocaleString('es-VE', {
    minimumFractionDigits: trimTrailingZeros ? 0 : decimals,
    maximumFractionDigits: decimals,
  });
}

export function buildPresetRings(preset: ColumnLayoutPreset, totalColumns: number): CustomColumnRingInput[] {
  const n = Math.max(0, Math.round(totalColumns));
  if (n === 0) return [];
  if (preset === '1_7_14') {
    return [
      { id: 'r0', label: 'Columna Central', count: 1, radiusRatio: 0 },
      { id: 'r1', label: 'Anillo Interior (R1)', count: 7, radiusRatio: 0.36 },
      { id: 'r2', label: 'Anillo Exterior (R2)', count: 14, radiusRatio: 0.7 },
    ];
  }
  if (preset === '1_6_15') {
    return [
      { id: 'r0', label: 'Columna Central', count: 1, radiusRatio: 0 },
      { id: 'r1', label: 'Anillo Interior (R1)', count: 6, radiusRatio: 0.35 },
      { id: 'r2', label: 'Anillo Exterior (R2)', count: 15, radiusRatio: 0.7 },
    ];
  }
  if (preset === '6_16') {
    return [
      { id: 'r1', label: 'Anillo Interior (R1)', count: 6, radiusRatio: 0.33 },
      { id: 'r2', label: 'Anillo Exterior (R2)', count: 16, radiusRatio: 0.69 },
    ];
  }
  if (preset === '1_8_16') {
    return [
      { id: 'r0', label: 'Columna Central', count: 1, radiusRatio: 0 },
      { id: 'r1', label: 'Anillo Interior (R1)', count: 8, radiusRatio: 0.37 },
      { id: 'r2', label: 'Anillo Exterior (R2)', count: 16, radiusRatio: 0.72 },
    ];
  }
  if (preset === '1_6') {
    return [
      { id: 'r0', label: 'Columna Central', count: 1, radiusRatio: 0 },
      { id: 'r1', label: 'Anillo Único (R1)', count: 6, radiusRatio: 0.56 },
    ];
  }
  // Auto-distribute arbitrary totalColumns cleanly into concentric API 650-like rings
  if (n === 1) {
    return [{ id: 'r0', label: 'Columna Central', count: 1, radiusRatio: 0 }];
  }
  if (n <= 9) {
    return [
      { id: 'r0', label: 'Columna Central', count: 1, radiusRatio: 0 },
      { id: 'r1', label: 'Anillo Único (R1)', count: n - 1, radiusRatio: 0.56 },
    ];
  }
  if (n <= 28) {
    const inner = Math.max(4, Math.round((n - 1) / 3));
    const outer = n - 1 - inner;
    return [
      { id: 'r0', label: 'Columna Central', count: 1, radiusRatio: 0 },
      { id: 'r1', label: 'Anillo Interior (R1)', count: inner, radiusRatio: 0.36 },
      { id: 'r2', label: 'Anillo Exterior (R2)', count: outer, radiusRatio: 0.7 },
    ];
  }
  const r1 = Math.max(5, Math.round((n - 1) * 0.18));
  const r2 = Math.max(10, Math.round((n - 1) * 0.34));
  const r3 = Math.max(1, n - 1 - r1 - r2);
  return [
    { id: 'r0', label: 'Columna Central', count: 1, radiusRatio: 0 },
    { id: 'r1', label: 'Anillo Interior (R1)', count: r1, radiusRatio: 0.27 },
    { id: 'r2', label: 'Anillo Medio (R2)', count: r2, radiusRatio: 0.54 },
    { id: 'r3', label: 'Anillo Exterior (R3)', count: r3, radiusRatio: 0.79 },
  ];
}

export function createTankCleaningPreset(presetId: TankPresetId, todayYmd?: string): TankCleaningInput {
  const dateStr = todayYmd ?? new Date().toISOString().slice(0, 10);

  if (presetId === 'CUSTOM') {
    return {
      ...createTankCleaningPreset('T-23-01', dateStr),
      presetId: 'CUSTOM',
      tankCode: 'TANQUE PERSONALIZADO',
      tankLabel: 'Tanque Atmosférico Personalizado (API 650/653)',
      fuelType: 'Hidrocarburo',
      notes: 'Cálculo paramétrico personalizado según API 650 / API 653 / API 2015.',
    };
  }

  const meta = TANK_INFO[presetId];
  const isT2301 = presetId === 'T-23-01';
  const isFloating = meta.roofType === 'Flotante';
  const isSmallSelfSupporting = !isFloating && meta.diameterM <= 15;

  let roofType: RoofGeometryType = 'conico_soportado';
  if (isFloating) roofType = 'flotante';
  else if (isSmallSelfSupporting) roofType = 'conico_autosoportado';

  const defaultThicknessMm = isT2301 ? 14 : meta.diameterM >= 39 ? 16 : meta.diameterM >= 27 ? 12 : 6;
  const defaultCourses = meta.heightM > 12 ? 6 : 4;
  const defaultColumnCount = isT2301
    ? 22
    : roofType === 'conico_soportado'
      ? 25
      : roofType === 'flotante'
        ? 0
        : 0;
  const defaultLayout: ColumnLayoutPreset = isT2301
    ? '1_7_14'
    : roofType === 'conico_soportado'
      ? '1_8_16'
      : 'custom';
  const defaultColDiaIn = isFloating ? 3 : 10;
  const defaultColHeightM = isFloating ? 1.83 : meta.heightM;
  const defaultSlope: RoofSlopePreset = isSmallSelfSupporting ? '2:12' : '1:16';

  return {
    presetId,
    tankCode: meta.displayCode.replace(/\s+/g, ''),
    tankLabel: `Tanque ${meta.displayCode} · ${meta.planta}`,
    fuelType: meta.fuelType,
    reviewers: 'Ing. Samuel · Ing. Miranda · Yrania',
    sheetDate: dateStr,
    notes: isT2301
      ? 'Consolidado de superficies internas limpiadas del Tanque T23-01 para fines de valuación, integrando piso, envolvente cilíndrica interna, 22 parales de soporte de techo y superficie cónica interna del techo.'
      : isFloating
        ? `Geometría oficial ${meta.displayCode} (techo flotante externo, API 650 Anexo C). Ajuste espesor, ancho de pontón y patas de soporte si se incluyen en la valuación.`
        : `Geometría oficial ${meta.displayCode} (techo cónico, API 650). Verifique cantidad de parales y espesor real de plancha antes de emitir valuación.`,

    diameterNominalM: meta.diameterM,
    shellThicknessMm: defaultThicknessMm,
    shellHeightM: meta.heightM,
    washedHeightM: meta.heightM,
    courseCount: defaultCourses,

    roofType,
    roofSlopePreset: defaultSlope,
    customConeRiseM: roundTo((meta.diameterM - (2 * defaultThicknessMm) / 1000) / 32, 3),
    pontoonWidthM: isFloating ? roundTo(clampNum(meta.diameterM * 0.06, 1.5, 2.8), 2) : 0,

    columnCount: defaultColumnCount,
    columnDiameterIn: defaultColDiaIn,
    columnDiameterMode: 'geometric',
    columnHeightM: defaultColHeightM,
    columnHeightMode: 'uniform',
    columnLayoutPreset: defaultLayout,
    customRings: buildPresetRings(defaultLayout, defaultColumnCount),

    precisionMode: isT2301 ? 'valuacion' : 'exacto',
    floorBasis: isT2301 ? 'nominal' : 'interno',
    deductColumnFootprints: false,
    includeRoofFraming: false,
    roofFramingFactorPct: 20,
    includeAccessories: false,
    manwayCount: 2,
    manwayDiameterIn: 24,
    manwayDepthM: 0.45,
    nozzleCount: 4,
    sumpAreaM2: 1.5,

    enabledPartidas: {
      piso: true,
      paredes: true,
      parales: defaultColumnCount > 0,
      techo: true,
    },
    progressPartidas: {
      piso: 100,
      paredes: 100,
      parales: 100,
      techo: 100,
    },

    enabledActivities: {
      desgasificacion: true,
      extraccionLodos: true,
      transporteLodos: true,
      disposicionLodos: true,
      remocionFibra: isT2301,
      lavadoSspcSp1: true,
      sandblastingSp10: false,
    },
    airChangesPerHour: 6,
    totalAirChangesRequired: 5,
    extractorCount: 2,
    extractorCfmEach: 2500,
    sludgeThicknessCm: isT2301 ? 34 : 15,
    vacuumCapacityM3: 12,
    sludgeDistanceKm: 400,
    fiberRemovedPct: isT2301 ? 77 : 0,
    fiberM2PerBigBag: 25,
    waterLitersPerM2: 4,
    degreaserLitersPerM2: 0.05,
    sandblastingSurfaces: {
      piso: true,
      paredes: true,
      parales: false,
      techo: false,
    },
    contractualPartida627M2: 4050,
  };
}

function getSlopeDefinition(
  roofType: RoofGeometryType,
  preset: RoofSlopePreset,
  rInt: number,
  customConeRiseM: number
): { label: string; ratio: number; riseM: number } {
  if (roofType === 'flotante') {
    return { label: 'Plano / Pontón (Anexo C)', ratio: 0, riseM: 0 };
  }
  if (preset === 'custom') {
    const rise = Math.max(0, customConeRiseM);
    const ratio = rInt > 0 ? rise / rInt : 0;
    const inv = ratio > 0.0001 ? roundTo(1 / ratio, 1) : 0;
    return {
      label: ratio > 0.0001 ? `1:${formatEsNumber(inv, 1, true)} (pers.)` : 'Plano (0)',
      ratio,
      riseM: rise,
    };
  }
  const map: Record<Exclude<RoofSlopePreset, 'custom'>, { label: string; ratio: number }> = {
    '1:16': { label: '1:16 (¾ in/ft · API 650)', ratio: 1 / 16 },
    '1:12': { label: '1:12 (1 in/ft)', ratio: 1 / 12 },
    '1:8': { label: '1:8 (1½ in/ft)', ratio: 1 / 8 },
    '2:12': { label: '2:12 (1:6 · API 650 §5.10.5)', ratio: 2 / 12 },
    '3:12': { label: '3:12 (1:4)', ratio: 3 / 12 },
  };
  const def = map[preset];
  return { label: def.label, ratio: def.ratio, riseM: rInt * def.ratio };
}

export function computeTankCleaning(input: TankCleaningInput): TankCleaningResult {
  const dNomM = clampNum(input.diameterNominalM, 1, 120);
  const tMm = clampNum(input.shellThicknessMm, 0, 80);
  const tM = tMm / 1000;
  const dIntM = Math.max(0.2, dNomM - 2 * tM);
  const rNomM = dNomM / 2;
  const rIntM = dIntM / 2;
  const shellHeightM = clampNum(input.shellHeightM, 0.5, 45);
  const washedHeightM = clampNum(input.washedHeightM, 0, shellHeightM);
  const courseCount = Math.round(clampNum(input.courseCount, 1, 14));
  const isValuacion = input.precisionMode === 'valuacion';

  const perimeterNomM = Math.PI * dNomM;
  const perimeterIntExactM = Math.PI * dIntM;
  const perimeterIntUsedM = isValuacion ? roundTo(perimeterIntExactM, 2) : perimeterIntExactM;

  const slopeDef = getSlopeDefinition(
    input.roofType,
    input.roofSlopePreset,
    rIntM,
    input.customConeRiseM
  );
  const coneRiseM = slopeDef.riseM;
  const coneAngleDeg = rIntM > 0 ? (Math.atan(coneRiseM / rIntM) * 180) / Math.PI : 0;
  const generatrixExactM = Math.sqrt(rIntM * rIntM + coneRiseM * coneRiseM);
  const generatrixUsedM = isValuacion ? roundTo(generatrixExactM, 3) : generatrixExactM;
  const coneSectorAngleDeg =
    generatrixExactM > 0 ? clampNum((360 * rIntM) / generatrixExactM, 30, 360) : 360;
  const coneNotchDeg = Math.max(0, 360 - coneSectorAngleDeg);

  const pontoonWidthM =
    input.roofType === 'flotante' ? clampNum(input.pontoonWidthM, 0.4, rIntM * 0.45) : 0;
  const annularWidthMinM = 0.6; // API 650 §5.5.2 (600 mm minimum inside shell)
  const criticalZoneMm = 76.2; // API 653 §4.4.5.4 (3 in)

  // Columns / parales geometry & ring breakdown
  const rawRings =
    input.columnLayoutPreset === 'custom'
      ? input.customRings
      : buildPresetRings(input.columnLayoutPreset, input.columnCount);

  const columnDiaInInput = clampNum(input.columnDiameterIn, 1, 48);
  const columnDiaInEffective =
    input.columnDiameterMode === 'nps_od' ? getNpsOdInches(columnDiaInInput) : columnDiaInInput;
  const columnDiaM = columnDiaInEffective * 0.0254;
  const columnPerimeterM = Math.PI * columnDiaM;
  const baseColHeightM = clampNum(input.columnHeightM, 0.2, shellHeightM + 10);
  const columnAreaUniformEachM2 = columnPerimeterM * baseColHeightM;
  const columnFootprintEachM2 = Math.PI * Math.pow(columnDiaM / 2, 2);

  const columnRings: ColumnRingBreakdown[] = [];
  const allColumns: ColumnPosition[] = [];
  let colCursor = 1;
  let prevRadiusM = 0;
  const sortedRings = [...rawRings]
    .filter((r) => Math.round(r.count) > 0)
    .sort((a, b) => a.radiusRatio - b.radiusRatio);

  for (const ring of sortedRings) {
    const count = Math.max(0, Math.round(ring.count));
    const ratio = clampNum(ring.radiusRatio, 0, 0.92);
    const radiusM = ratio * rIntM;
    const colH =
      input.columnHeightMode === 'sloped' && input.roofType !== 'flotante'
        ? baseColHeightM + coneRiseM * Math.max(0, 1 - ratio)
        : baseColHeightM;
    const areaEach = columnPerimeterM * colH;
    const areaTotal = areaEach * count;
    const angleStepDeg = count > 0 ? 360 / count : 0;
    const chordSpacingM =
      count > 1 && radiusM > 0 ? 2 * radiusM * Math.sin(Math.PI / count) : 0;
    const arcSpacingM = count > 1 && radiusM > 0 ? (2 * Math.PI * radiusM) / count : 0;

    const positions: ColumnPosition[] = [];
    for (let i = 0; i < count; i += 1) {
      const angleDeg = count === 1 && radiusM === 0 ? 0 : i * angleStepDeg;
      // 0 deg = North (up on plan drawing, clockwise positive per API tank orientation)
      const rad = ((angleDeg - 90) * Math.PI) / 180;
      const pos: ColumnPosition = {
        id: `C-${String(colCursor).padStart(2, '0')}`,
        index: colCursor,
        ringLabel: ring.label,
        radiusM,
        angleDeg,
        xM: radiusM * Math.cos(rad),
        yM: radiusM * Math.sin(rad),
        heightM: colH,
      };
      positions.push(pos);
      allColumns.push(pos);
      colCursor += 1;
    }

    columnRings.push({
      id: ring.id,
      label: ring.label,
      count,
      radiusRatio: ratio,
      radiusM,
      radialSpanFromPrevM: Math.max(0, radiusM - prevRadiusM),
      angleStepDeg,
      chordSpacingM,
      arcSpacingM,
      columnHeightM: colH,
      areaEachM2: areaEach,
      areaTotalM2: areaTotal,
      positions,
    });
    prevRadiusM = radiusM;
  }

  const activeColumnCount = allColumns.length;
  const columnFootprintTotalM2 = activeColumnCount * columnFootprintEachM2;
  const columnRingSummaryLabel =
    columnRings.length > 0
      ? `${columnRings.map((r) => r.count).join(' + ')} = ${activeColumnCount}`
      : '0 (sin parales)';

  // 1. PISO
  const floorNominalExactM2 = Math.PI * rNomM * rNomM;
  const floorInternalExactM2 = Math.PI * rIntM * rIntM;
  const floorSelectedGrossExact =
    input.floorBasis === 'nominal' ? floorNominalExactM2 : floorInternalExactM2;
  const floorDeduction = input.deductColumnFootprints ? columnFootprintTotalM2 : 0;
  const floorExactM2 = Math.max(0, floorSelectedGrossExact - floorDeduction);
  const floorFullM2 = isValuacion ? roundTo(floorExactM2, 2) : floorExactM2;
  const rFloorUsed = input.floorBasis === 'nominal' ? rNomM : rIntM;

  // 2. PAREDES (Envolvente cilíndrica interna)
  const wallExactM2 = perimeterIntExactM * washedHeightM;
  const wallFullM2 = isValuacion ? roundTo(perimeterIntUsedM * washedHeightM, 3) : wallExactM2;

  // Shell courses (Virolas V1..Vn bottom-to-top per API 653 §4.3)
  const courses: ShellCourseBreakdown[] = [];
  const courseH = shellHeightM / courseCount;
  for (let i = 0; i < courseCount; i += 1) {
    const courseNumber = i + 1;
    const bottomElevM = i * courseH;
    const topElevM = (i + 1) * courseH;
    const washedInCourse = clampNum(washedHeightM - bottomElevM, 0, courseH);
    const washedPct = courseH > 0 ? (washedInCourse / courseH) * 100 : 0;
    const areaM2 = (isValuacion ? perimeterIntUsedM : perimeterIntExactM) * courseH;
    const washedAreaM2 = (isValuacion ? perimeterIntUsedM : perimeterIntExactM) * washedInCourse;
    // Reference taper from bottom tMm down to API 650 minimum 5–6 mm at top course
    const minTopT = dNomM > 30 ? 6 : 5;
    const taperRatio = courseCount > 1 ? i / (courseCount - 1) : 0;
    const nominalThicknessMm = roundTo(Math.max(minTopT, tMm - (tMm - minTopT) * taperRatio), 1);
    courses.push({
      courseNumber,
      code: `V${courseNumber}`,
      bottomElevM,
      topElevM,
      heightM: courseH,
      washedHeightM: washedInCourse,
      washedPct,
      areaM2,
      washedAreaM2,
      nominalThicknessMm,
    });
  }

  // 3. PARALES / COLUMNAS
  const paralesExactM2 = columnRings.reduce((acc, r) => acc + r.areaTotalM2, 0);
  const paralesFullM2 = isValuacion ? roundTo(paralesExactM2, 2) : paralesExactM2;

  // 4. TECHO
  const isFloating = input.roofType === 'flotante';
  const roofExactM2 = isFloating ? Math.PI * rIntM * rIntM : Math.PI * rIntM * generatrixExactM;
  const roofFullM2 = isValuacion
    ? roundTo(isFloating ? Math.PI * rIntM * rIntM : Math.PI * rIntM * generatrixUsedM, 2)
    : roofExactM2;

  const isPartialHeight = Math.abs(washedHeightM - shellHeightM) > 0.005;
  const colNoun = isFloating ? 'Patas de Soporte' : 'Parales';

  const rawPartidas: Omit<PartidaCalculationResult, 'sharePct'>[] = [
    {
      key: 'piso',
      label: 'Piso',
      shortLabel: 'Piso / Fondo',
      criterion: 'Superficie circular interior del fondo del tanque',
      apiRef: 'API 650 §5.4–5.5 · API 653 §4.4',
      formula: input.deductColumnFootprints ? 'A = π × R² − N × π × (d/2)²' : 'A = π × R²',
      substitution: input.deductColumnFootprints
        ? `π × (${formatEsNumber(rFloorUsed, 3)} m)² − ${activeColumnCount} × ${formatEsNumber(columnFootprintEachM2, 3)} m²`
        : `π × (${formatEsNumber(rFloorUsed, 3)} m)²`,
      detailNote:
        input.floorBasis === 'nominal'
          ? `Base Ø_nom = ${formatEsNumber(dNomM, 3)} m (con Ø_int = ${formatEsNumber(dIntM, 3)} m resulta ${formatEsNumber(floorInternalExactM2, 2)} m²; Δ = ${formatEsNumber(floorInternalExactM2 - floorNominalExactM2, 2)} m²).`
          : `Base Ø_int = Ø_nom − 2t = ${formatEsNumber(dIntM, 3)} m (R_int = ${formatEsNumber(rIntM, 3)} m).`,
      enabled: input.enabledPartidas.piso,
      areaFullM2: floorFullM2,
      areaExactM2: floorExactM2,
      deltaVsExactM2: floorFullM2 - floorExactM2,
      pctExecuted: clampNum(input.progressPartidas.piso, 0, 100),
      areaExecutedM2: floorFullM2 * (clampNum(input.progressPartidas.piso, 0, 100) / 100),
      displayDecimals: 2,
      colorHex: '#059669',
    },
    {
      key: 'paredes',
      label: 'Paredes',
      shortLabel: 'Paredes / Envolvente',
      criterion: isPartialHeight
        ? `Superficie lateral interna del cilindro (perímetro interno × H lavada ${formatEsNumber(washedHeightM, 3)} m)`
        : 'Superficie lateral interna del cilindro (perímetro interno × altura)',
      apiRef: 'API 650 §5.6 · API 653 §4.3',
      formula: 'A = (π × Ø_int) × H',
      substitution: `${formatEsNumber(perimeterIntUsedM, isValuacion ? 2 : 3)} m × ${formatEsNumber(washedHeightM, 3)} m`,
      detailNote: isValuacion
        ? `P_int = π × ${formatEsNumber(dIntM, 3)} = ${formatEsNumber(perimeterIntExactM, 3)} m (redondeado a ${formatEsNumber(perimeterIntUsedM, 2)} m según criterio de valuación; sin redondeo: ${formatEsNumber(wallExactM2, 3)} m²).`
        : `Ø_int = ${formatEsNumber(dNomM, 3)} − 2(${formatEsNumber(tM, 3)}) = ${formatEsNumber(dIntM, 3)} m · ${courseCount} virolas de ${formatEsNumber(courseH, 3)} m.`,
      enabled: input.enabledPartidas.paredes,
      areaFullM2: wallFullM2,
      areaExactM2: wallExactM2,
      deltaVsExactM2: wallFullM2 - wallExactM2,
      pctExecuted: clampNum(input.progressPartidas.paredes, 0, 100),
      areaExecutedM2: wallFullM2 * (clampNum(input.progressPartidas.paredes, 0, 100) / 100),
      displayDecimals: 3,
      colorHex: '#0369a1',
    },
    {
      key: 'parales',
      label: `Áreas de los ${activeColumnCount} ${colNoun}`,
      shortLabel: `${colNoun} (${activeColumnCount})`,
      criterion:
        input.columnHeightMode === 'sloped' && !isFloating
          ? `Área lateral externa de ${activeColumnCount} columnas de Ø = ${formatEsNumber(columnDiaInEffective, 2, true)} in (altura escalonada por cono)`
          : `Área lateral externa de ${activeColumnCount} columnas de Ø = ${formatEsNumber(columnDiaInEffective, 2, true)} in y altura H = ${formatEsNumber(baseColHeightM, 3)} m`,
      apiRef: isFloating ? 'API 650 Anexo C §C.3.10' : 'API 650 §5.10.4.5',
      formula:
        input.columnHeightMode === 'sloped' && !isFloating
          ? 'A = Σ (n_i × π × d × H_i)'
          : 'A = N × (π × d × H)',
      substitution:
        activeColumnCount === 0
          ? '0 columnas activas'
          : input.columnHeightMode === 'sloped' && !isFloating
            ? `Σ por anillo (${columnRingSummaryLabel}), d = ${formatEsNumber(columnDiaM, 3)} m`
            : `${activeColumnCount} × (π × ${formatEsNumber(columnDiaM, 3)} m × ${formatEsNumber(baseColHeightM, 3)} m)`,
      detailNote:
        activeColumnCount === 0
          ? 'No aplica para techo autosoportado sin columnas o si se excluyen patas.'
          : `${formatEsNumber(columnAreaUniformEachM2, 2)} m² por unidad base (exacto ${formatEsNumber(columnAreaUniformEachM2, 4)} m²) × ${activeColumnCount} und. Distribución referencial: ${columnRingSummaryLabel}.`,
      enabled: input.enabledPartidas.parales,
      areaFullM2: paralesFullM2,
      areaExactM2: paralesExactM2,
      deltaVsExactM2: paralesFullM2 - paralesExactM2,
      pctExecuted: clampNum(input.progressPartidas.parales, 0, 100),
      areaExecutedM2: paralesFullM2 * (clampNum(input.progressPartidas.parales, 0, 100) / 100),
      displayDecimals: 2,
      colorHex: '#b45309',
    },
    {
      key: 'techo',
      label: isFloating ? 'Área del Techo (Flotante)' : 'Área del Techo',
      shortLabel: isFloating ? 'Techo Flotante' : 'Techo Cónico',
      criterion: isFloating
        ? `Cara inferior del techo flotante (deck + pontón anular ${formatEsNumber(pontoonWidthM, 2)} m)`
        : 'Área lateral interna del cono (π × R_int × generatriz)',
      apiRef: isFloating
        ? 'API 650 Anexo C'
        : input.roofType === 'conico_autosoportado'
          ? 'API 650 §5.10.5'
          : 'API 650 §5.10.4',
      formula: isFloating ? 'A = π × R_int²' : 'A = π × R_int × g  (g = √(R_int² + h_c²))',
      substitution: isFloating
        ? `π × (${formatEsNumber(rIntM, 3)} m)²`
        : `π × ${formatEsNumber(rIntM, 3)} m × ${formatEsNumber(generatrixUsedM, isValuacion ? 3 : 4)} m`,
      detailNote: isFloating
        ? `Pontón anular: ${formatEsNumber(Math.PI * (rIntM * rIntM - Math.pow(rIntM - pontoonWidthM, 2)), 2)} m² · Membrana central: ${formatEsNumber(Math.PI * Math.pow(rIntM - pontoonWidthM, 2), 2)} m².`
        : `Pendiente ${slopeDef.label} · h_c = ${formatEsNumber(coneRiseM, 3)} m (${formatEsNumber(coneAngleDeg, 2)}°) · g = ${formatEsNumber(generatrixUsedM, 3)} m${isValuacion ? ` (sin redondear g: ${formatEsNumber(roofExactM2, 2)} m²)` : ''}.`,
      enabled: input.enabledPartidas.techo,
      areaFullM2: roofFullM2,
      areaExactM2: roofExactM2,
      deltaVsExactM2: roofFullM2 - roofExactM2,
      pctExecuted: clampNum(input.progressPartidas.techo, 0, 100),
      areaExecutedM2: roofFullM2 * (clampNum(input.progressPartidas.techo, 0, 100) / 100),
      displayDecimals: 2,
      colorHex: '#4338ca',
    },
  ];

  const coreTotalFullM2 = roundTo(
    rawPartidas.reduce((acc, p) => (p.enabled ? acc + p.areaFullM2 : acc), 0),
    3
  );
  const coreTotalExactM2 = roundTo(
    rawPartidas.reduce((acc, p) => (p.enabled ? acc + p.areaExactM2 : acc), 0),
    3
  );
  const coreTotalExecutedM2 = roundTo(
    rawPartidas.reduce((acc, p) => (p.enabled ? acc + p.areaExecutedM2 : acc), 0),
    3
  );

  const partidas: PartidaCalculationResult[] = rawPartidas.map((p) => ({
    ...p,
    sharePct: p.enabled && coreTotalFullM2 > 0 ? (p.areaFullM2 / coreTotalFullM2) * 100 : 0,
  }));

  const partidasMap: Record<CleaningPartidaKey, PartidaCalculationResult> = {
    piso: partidas[0],
    paredes: partidas[1],
    parales: partidas[2],
    techo: partidas[3],
  };

  // Optional structural / accessory surfaces (excluded by default so core matches T23-01 sheet)
  const roofFramingArea =
    !isFloating && roofFullM2 > 0
      ? roundTo(roofFullM2 * (clampNum(input.roofFramingFactorPct, 0, 60) / 100), 2)
      : 0;
  const manwayDiaM = clampNum(input.manwayDiameterIn, 12, 48) * 0.0254;
  const manwayArea =
    clampNum(input.manwayCount, 0, 12) *
    (Math.PI * manwayDiaM * clampNum(input.manwayDepthM, 0.1, 1.5) +
      Math.PI * Math.pow(manwayDiaM / 2, 2));
  const nozzleArea = clampNum(input.nozzleCount, 0, 30) * 0.45;
  const accessoriesArea = roundTo(manwayArea + nozzleArea + clampNum(input.sumpAreaM2, 0, 20), 2);

  const optionalExtras: OptionalExtraResult[] = [
    {
      id: 'estructura_techo',
      label: 'Estructura Interna de Techo (Rafters y Vigas)',
      criterion: `Factor estimado ${formatEsNumber(input.roofFramingFactorPct, 0)}% sobre área de techo cónico`,
      apiRef: 'API 650 §5.10.4.3–5.10.4.4',
      enabled: input.includeRoofFraming && !isFloating,
      areaM2: roofFramingArea,
      detailNote: 'Partida opcional para vigas radiales (rafters) y anillos portantes (girders).',
    },
    {
      id: 'accesorios_internos',
      label: 'Accesorios Internos (Manholes, Sumidero y Boquillas)',
      criterion: `${input.manwayCount} manholes ${input.manwayDiameterIn}" + ${input.nozzleCount} boquillas + sumidero`,
      apiRef: 'API 650 §5.7 / API 653',
      enabled: input.includeAccessories,
      areaM2: accessoriesArea,
      detailNote: `Manholes: ${formatEsNumber(manwayArea, 2)} m² · Boquillas: ${formatEsNumber(nozzleArea, 2)} m² · Sumidero: ${formatEsNumber(input.sumpAreaM2, 2)} m².`,
    },
  ];

  const optionalExtrasTotalM2 = roundTo(
    optionalExtras.reduce((acc, e) => (e.enabled ? acc + e.areaM2 : acc), 0),
    3
  );
  const grandTotalFullM2 = roundTo(coreTotalFullM2 + optionalExtrasTotalM2, 3);
  const grandTotalExecutedM2 = roundTo(coreTotalExecutedM2 + optionalExtrasTotalM2, 3);
  const weightedProgressPct =
    grandTotalFullM2 > 0 ? (grandTotalExecutedM2 / grandTotalFullM2) * 100 : 0;
  const contractualCoveragePct =
    input.contractualPartida627M2 > 0
      ? (grandTotalFullM2 / input.contractualPartida627M2) * 100
      : 0;

  const dominantPartida =
    partidas
      .filter((p) => p.enabled)
      .sort((a, b) => b.areaFullM2 - a.areaFullM2)[0] ?? null;

  // Volumes & cleaning activity calculations
  const shellVolumeM3 = Math.PI * rIntM * rIntM * shellHeightM;
  const coneVolumeM3 = isFloating ? 0 : (Math.PI * rIntM * rIntM * coneRiseM) / 3;
  const totalInternalVolumeM3 = shellVolumeM3 + coneVolumeM3;
  const totalInternalVolumeFt3 = totalInternalVolumeM3 * FT3_PER_M3;
  const totalInternalVolumeBbl = totalInternalVolumeM3 * BBL_PER_M3;

  const totalExtractorCfm =
    clampNum(input.extractorCount, 1, 20) * clampNum(input.extractorCfmEach, 100, 30000);
  const totalExtractorM3h = totalExtractorCfm * M3H_PER_CFM;
  const purgeHoursByCfm =
    totalExtractorM3h > 0
      ? (totalInternalVolumeM3 * clampNum(input.totalAirChangesRequired, 1, 30)) / totalExtractorM3h
      : 0;

  const sludgeThicknessM = clampNum(input.sludgeThicknessCm, 0, 300) / 100;
  const sludgeVolumeM3 = floorFullM2 * sludgeThicknessM;
  const sludgeVolumeBbl = sludgeVolumeM3 * BBL_PER_M3;
  const vacuumCap = Math.max(1, clampNum(input.vacuumCapacityM3, 1, 60));
  const vacuumTrips = sludgeVolumeM3 > 0 ? Math.ceil(sludgeVolumeM3 / vacuumCap) : 0;
  const sludgeTransportM3Km = sludgeVolumeM3 * clampNum(input.sludgeDistanceKm, 0, 2000);

  const fiberPct = clampNum(input.fiberRemovedPct, 0, 100);
  const fiberRemovedM2 = floorFullM2 * (fiberPct / 100);
  const fiberRemainingM2 = Math.max(0, floorFullM2 - fiberRemovedM2);
  const estimatedBigBags =
    input.fiberM2PerBigBag > 0 && floorFullM2 > 0
      ? Math.ceil(floorFullM2 / clampNum(input.fiberM2PerBigBag, 2, 200))
      : 0;

  const waterLiters = grandTotalExecutedM2 * clampNum(input.waterLitersPerM2, 0, 100);
  const degreaserLiters = grandTotalExecutedM2 * clampNum(input.degreaserLitersPerM2, 0, 10);

  const sandblastingAreaM2 = roundTo(
    partidas.reduce(
      (acc, p) => (input.sandblastingSurfaces[p.key] ? acc + p.areaFullM2 : acc),
      0
    ),
    2
  );

  const activities: CleaningActivityResult[] = [
    {
      id: 'desgasificacion',
      gtecCode: '6.2.2',
      apiRef: 'API 2015 / NFPA 326',
      name: 'Desgasificación y Ventilación Forzada',
      formula: isFloating ? 'V = π · R_int² · H' : 'V = π · R_int² · H + ⅓ · π · R_int² · h_c',
      quantityDisplay: formatEsNumber(totalInternalVolumeM3, 1),
      quantityValue: totalInternalVolumeM3,
      unit: 'm³',
      secondaryNote: `${formatEsNumber(totalInternalVolumeFt3, 0)} ft³ · ${input.totalAirChangesRequired} renov. ≈ ${formatEsNumber(purgeHoursByCfm, 1)} h (${input.extractorCount}×${formatEsNumber(input.extractorCfmEach, 0)} CFM).`,
      enabled: input.enabledActivities.desgasificacion,
    },
    {
      id: 'extraccionLodos',
      gtecCode: '6.2.4 / 6.2.5',
      apiRef: 'API 2016 §7–8',
      name: 'Extracción y Remoción de Lodos / Borras',
      formula: 'V_lodo = A_piso × e_lodo',
      quantityDisplay: formatEsNumber(sludgeVolumeM3, 2),
      quantityValue: sludgeVolumeM3,
      unit: 'm³',
      secondaryNote: `Espesor ${formatEsNumber(input.sludgeThicknessCm, 1)} cm · ${formatEsNumber(sludgeVolumeBbl, 1)} Bbl · ~${vacuumTrips} viajes vacuum (${formatEsNumber(vacuumCap, 0)} m³).`,
      enabled: input.enabledActivities.extraccionLodos,
    },
    {
      id: 'transporteLodos',
      gtecCode: '6.2.5',
      apiRef: 'Decreto 2635 / RACDA',
      name: 'Transporte de Lodos en Camión de Vacío',
      formula: 'Q = V_lodo × Distancia',
      quantityDisplay: formatEsNumber(sludgeTransportM3Km, 0),
      quantityValue: sludgeTransportM3Km,
      unit: 'm³×km',
      secondaryNote: `${formatEsNumber(sludgeVolumeM3, 2)} m³ × ${formatEsNumber(input.sludgeDistanceKm, 0)} km (ref. contractual 124.000 m³×km).`,
      enabled: input.enabledActivities.transporteLodos,
    },
    {
      id: 'disposicionLodos',
      gtecCode: '6.2.6',
      apiRef: 'MINEC / RACDA',
      name: 'Tratamiento y Disposición Final de Lodos',
      formula: 'Q = V_lodo',
      quantityDisplay: formatEsNumber(sludgeVolumeM3, 2),
      quantityValue: sludgeVolumeM3,
      unit: 'm³',
      secondaryNote: `50% inicio tratamiento / 50% certificado final MINEC (ref. T23-01: 300 m³ extraídos).`,
      enabled: input.enabledActivities.disposicionLodos,
    },
    {
      id: 'remocionFibra',
      gtecCode: '6.10 / Esp.',
      apiRef: 'API RP 652',
      name: 'Remoción de Fibra de Vidrio / Revestimiento en Fondo',
      formula: 'A_rem = A_piso × % avance',
      quantityDisplay: formatEsNumber(fiberRemovedM2, 2),
      quantityValue: fiberRemovedM2,
      unit: 'm²',
      secondaryNote: `${formatEsNumber(fiberPct, 1)}% ejecutado de ${formatEsNumber(floorFullM2, 2)} m² · Remanente: ${formatEsNumber(fiberRemainingM2, 2)} m² (~${estimatedBigBags} big-bags totales).`,
      enabled: input.enabledActivities.remocionFibra,
    },
    {
      id: 'lavadoSspcSp1',
      gtecCode: '6.2.7',
      apiRef: 'SSPC-SP-1 / API 2016',
      name: 'Lavado con Agua y Desengrasante Biodegradable',
      formula: 'Σ partidas activas × % ejec.',
      quantityDisplay: formatEsNumber(grandTotalExecutedM2, 3),
      quantityValue: grandTotalExecutedM2,
      unit: 'm²',
      secondaryNote: `Agua est.: ${formatEsNumber(waterLiters, 0)} L (${formatEsNumber(input.waterLitersPerM2, 1)} L/m²) · Desengrasante: ${formatEsNumber(degreaserLiters, 1)} L (${formatEsNumber(input.degreaserLitersPerM2, 3)} L/m²).`,
      enabled: input.enabledActivities.lavadoSspcSp1,
    },
    {
      id: 'sandblastingSp10',
      gtecCode: '6.10',
      apiRef: 'SSPC-SP-10 / NACE No. 2',
      name: 'Limpieza Abrasiva Interna (Metal Cercano al Blanco)',
      formula: 'Σ superficies marcadas',
      quantityDisplay: formatEsNumber(sandblastingAreaM2, 2),
      quantityValue: sandblastingAreaM2,
      unit: 'm²',
      secondaryNote: `Superficies: ${partidas.filter((p) => input.sandblastingSurfaces[p.key]).map((p) => p.shortLabel).join(' + ') || 'Ninguna'}.`,
      enabled: input.enabledActivities.sandblastingSp10,
    },
  ];

  return {
    dNomM,
    tMm,
    tM,
    dIntM,
    rNomM,
    rIntM,
    shellHeightM,
    washedHeightM,
    perimeterNomM,
    perimeterIntExactM,
    perimeterIntUsedM,
    slopeLabel: slopeDef.label,
    slopeRatio: slopeDef.ratio,
    coneRiseM,
    coneAngleDeg,
    generatrixExactM,
    generatrixUsedM,
    coneSectorAngleDeg,
    coneNotchDeg,
    pontoonWidthM,
    annularWidthMinM,
    criticalZoneMm,
    activeColumnCount,
    columnDiaInEffective,
    columnDiaM,
    columnPerimeterM,
    columnAreaUniformEachM2,
    columnFootprintEachM2,
    columnFootprintTotalM2,
    columnRingSummaryLabel,
    columnRings,
    allColumns,
    floorNominalExactM2,
    floorInternalExactM2,
    partidas,
    partidasMap,
    optionalExtras,
    courses,
    coreTotalFullM2,
    coreTotalExactM2,
    coreDeltaVsExactM2: coreTotalFullM2 - coreTotalExactM2,
    coreTotalExecutedM2,
    optionalExtrasTotalM2,
    grandTotalFullM2,
    grandTotalExecutedM2,
    weightedProgressPct,
    contractualCoveragePct,
    dominantPartida,
    shellVolumeM3,
    coneVolumeM3,
    totalInternalVolumeM3,
    totalInternalVolumeFt3,
    totalInternalVolumeBbl,
    totalExtractorCfm,
    totalExtractorM3h,
    purgeHoursByCfm,
    sludgeVolumeM3,
    sludgeVolumeBbl,
    vacuumTrips,
    sludgeTransportM3Km,
    fiberRemovedM2,
    fiberRemainingM2,
    estimatedBigBags,
    waterLiters,
    degreaserLiters,
    sandblastingAreaM2,
    activities,
  };
}

export function loadSavedCleaningSheets(): SavedCleaningSheet[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CLEANING_SHEETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as SavedCleaningSheet[]) : [];
  } catch {
    return [];
  }
}

export function saveCleaningSheets(sheets: SavedCleaningSheet[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CLEANING_SHEETS_STORAGE_KEY, JSON.stringify(sheets));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function buildCleaningPlainTextSummary(
  input: TankCleaningInput,
  result: TankCleaningResult
): string {
  const lines: string[] = [
    `${INSTITUTIONAL_META.empresa.toUpperCase()}`,
    `RESUMEN DE ÁREA LAVADA — ${input.tankCode}`,
    `Ø_nom = ${formatEsNumber(result.dNomM, 3)} m · Espesor t = ${formatEsNumber(result.tMm, 1, true)} mm · Ø_int = ${formatEsNumber(result.dIntM, 3)} m · H = ${formatEsNumber(result.shellHeightM, 3)} m`,
    `Revisión para valuaciones: ${input.reviewers}`,
    '',
    '1. CUADRO RESUMEN DE ÁREA LAVADA',
  ];

  for (const p of result.partidas) {
    if (!p.enabled) continue;
    const pctTag = p.pctExecuted < 100 ? ` (${formatEsNumber(p.pctExecuted, 1)}% = ${formatEsNumber(p.areaExecutedM2, p.displayDecimals)} m²)` : '';
    lines.push(`• ${p.label}: ${formatEsNumber(p.areaFullM2, p.displayDecimals)} m²${pctTag} — ${p.apiRef}`);
  }
  for (const e of result.optionalExtras) {
    if (!e.enabled) continue;
    lines.push(`• ${e.label}: ${formatEsNumber(e.areaM2, 2)} m² — ${e.apiRef}`);
  }

  lines.push(`• ÁREA TOTAL LAVADA (100%): ${formatEsNumber(result.grandTotalFullM2, 3)} m²`);
  if (Math.abs(result.weightedProgressPct - 100) > 0.05) {
    lines.push(
      `• ÁREA EJECUTADA VALUABLE (${formatEsNumber(result.weightedProgressPct, 1)}%): ${formatEsNumber(result.grandTotalExecutedM2, 3)} m²`
    );
  }
  lines.push('', '2. ACTIVIDADES DE LIMPIEZA INTERNA (API 2015 / 2016)');
  for (const act of result.activities) {
    if (!act.enabled) continue;
    lines.push(`• [${act.gtecCode}] ${act.name}: ${act.quantityDisplay} ${act.unit}`);
  }
  return lines.join('\n');
}
