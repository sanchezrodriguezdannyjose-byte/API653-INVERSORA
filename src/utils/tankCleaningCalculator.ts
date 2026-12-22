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
  officialCatalog: GuatireOfficialCatalogInfo | null;
}

export interface GuatireOfficialCatalogInfo {
  id: TankId;
  displayCode: string;
  planta: string;
  roofTypeLabel: string;
  fuelType: string;
  diameterM: number;
  radiusM: number;
  heightM: number;
  volumeM3: number;
  volumeLiters: number;
  volumeBarrels: number;
  sourceLabel: string;
}

export interface CalculationMemoLine {
  concept: string;
  formula: string;
  substitution: string;
  result: string;
  note?: string;
  isTotal?: boolean;
}

export interface CalculationMemoStep {
  stepNumber: number;
  title: string;
  normRef: string;
  summary: string;
  lines: CalculationMemoLine[];
}

export interface GuatireFleetRow {
  id: TankId;
  displayCode: string;
  roofType: string;
  fuelType: string;
  diameterM: number;
  radiusM: number;
  heightM: number;
  officialVolumeM3: number;
  officialVolumeLiters: number;
  officialVolumeBarrels: number;
  shellThicknessMm: number;
  courseCount: number;
  columnCount: number;
  pisoM2: number;
  paredesM2: number;
  paralesM2: number;
  techoM2: number;
  totalLavadoM2: number;
  internalVolumeM3: number;
  sludgeVolumeM3: number;
  precisionMode: PrecisionMode;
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

  const defaultThicknessMm = isT2301 ? 14 : meta.diameterM >= 39 ? 16 : meta.diameterM >= 33 ? 14 : meta.diameterM >= 27 ? 12 : 6;
  const defaultCourses = meta.heightM > 12 ? 6 : meta.heightM > 6 ? 3 : 2;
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
    reviewers: 'Ing. Samuel · Ing. John Miranda · Yrania',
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
    officialCatalog:
      input.presetId !== 'CUSTOM' && TANK_INFO[input.presetId]
        ? {
            id: input.presetId,
            displayCode: TANK_INFO[input.presetId].displayCode,
            planta: TANK_INFO[input.presetId].planta,
            roofTypeLabel: TANK_INFO[input.presetId].roofType,
            fuelType: TANK_INFO[input.presetId].fuelType,
            diameterM: TANK_INFO[input.presetId].diameterM,
            radiusM: TANK_INFO[input.presetId].radiusM,
            heightM: TANK_INFO[input.presetId].heightM,
            volumeM3: TANK_INFO[input.presetId].volumeM3,
            volumeLiters: TANK_INFO[input.presetId].volumeLiters,
            volumeBarrels: TANK_INFO[input.presetId].volumeBarrels,
            sourceLabel: 'Tabla Oficial Planta de Distribución y Llenado Guatire (MEDIDAS_TANQUES.pdf)',
          }
        : null,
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

/**
 * Generates an audit-ready, step-by-step calculation memorandum ("Memoria de Cálculo")
 * detailing every formula, numeric substitution, intermediate value, and API normative reference.
 */
export function buildTankCalculationMemo(
  input: TankCleaningInput,
  result: TankCleaningResult
): CalculationMemoStep[] {
  const isVal = input.precisionMode === 'valuacion';
  const isFloating = input.roofType === 'flotante';
  const piStr = '3,14159265';
  const rFloorUsed = input.floorBasis === 'nominal' ? result.rNomM : result.rIntM;
  const rFloorLabel = input.floorBasis === 'nominal' ? 'R_nom' : 'R_int';
  const rFloorSq = rFloorUsed * rFloorUsed;
  const floorGrossExact =
    input.floorBasis === 'nominal' ? result.floorNominalExactM2 : result.floorInternalExactM2;
  const colNoun = isFloating ? 'patas de soporte' : 'parales';
  const isPartialH = Math.abs(result.washedHeightM - result.shellHeightM) > 0.005;
  const firstCourse = result.courses[0];
  const activePartidas = result.partidas.filter((p) => p.enabled);
  const enabledExtras = result.optionalExtras.filter((e) => e.enabled);
  const steps: CalculationMemoStep[] = [];

  // STEP 1: Derived internal geometry
  const step1Lines: CalculationMemoLine[] = [
    {
      concept: 'Radio nominal (R_nom)',
      formula: 'R_nom = Ø_nom / 2',
      substitution: `${formatEsNumber(result.dNomM, 3)} / 2`,
      result: `${formatEsNumber(result.rNomM, 3)} m`,
      note: 'Dato base del tanque',
    },
    {
      concept: 'Espesor de pared en metros (t)',
      formula: 't = t_mm / 1.000',
      substitution: `${formatEsNumber(result.tMm, 1, true)} / 1.000`,
      result: `${formatEsNumber(result.tM, 4, true)} m`,
      note: 'Conversión mm → m',
    },
    {
      concept: 'Diámetro interno (Ø_int)',
      formula: 'Ø_int = Ø_nom − 2 × t',
      substitution: `${formatEsNumber(result.dNomM, 3)} − 2 × ${formatEsNumber(result.tM, 3)}`,
      result: `${formatEsNumber(result.dIntM, 3)} m`,
      note: 'Descuenta ambos lados de pared',
      isTotal: true,
    },
    {
      concept: 'Radio interno (R_int)',
      formula: 'R_int = Ø_int / 2',
      substitution: `${formatEsNumber(result.dIntM, 3)} / 2`,
      result: `${formatEsNumber(result.rIntM, 3)} m`,
    },
    {
      concept: 'Perímetro interno exacto (P_int)',
      formula: 'P_int = π × Ø_int',
      substitution: `${piStr} × ${formatEsNumber(result.dIntM, 3)}`,
      result: `${formatEsNumber(result.perimeterIntExactM, 4)} m`,
    },
  ];
  if (isVal) {
    step1Lines.push({
      concept: 'Perímetro interno adoptado (Valuación)',
      formula: 'redondeo(P_int; 2 dec.)',
      substitution: `redondeo(${formatEsNumber(result.perimeterIntExactM, 4)}; 2)`,
      result: `${formatEsNumber(result.perimeterIntUsedM, 2)} m`,
      note: 'Criterio de redondeo intermedio',
      isTotal: true,
    });
  }
  step1Lines.push({
    concept: 'Altura media por virola (h_v)',
    formula: 'h_v = H / n_virolas',
    substitution: `${formatEsNumber(result.shellHeightM, 3)} / ${result.courses.length}`,
    result: `${formatEsNumber(firstCourse ? firstCourse.heightM : result.shellHeightM, 3)} m`,
    note: `${result.courses.length} virolas (V1 fondo a V${result.courses.length} tope)`,
  });

  steps.push({
    stepNumber: 1,
    title: 'Geometría interna derivada y conversiones',
    normRef: 'API 650 §5.6 · API 653 §4.3',
    summary: `A partir del diámetro nominal (Ø_nom = ${formatEsNumber(result.dNomM, 3)} m) y el espesor de lámina (t = ${formatEsNumber(result.tMm, 1, true)} mm), se determina la geometría útil interior para calcular todas las superficies.`,
    lines: step1Lines,
  });

  // STEP 2: Floor area
  const step2Lines: CalculationMemoLine[] = [
    {
      concept: `Cuadrado del radio (${rFloorLabel}²)`,
      formula: `${rFloorLabel}² = ${rFloorLabel} × ${rFloorLabel}`,
      substitution: `${formatEsNumber(rFloorUsed, 3)} × ${formatEsNumber(rFloorUsed, 3)}`,
      result: `${formatEsNumber(rFloorSq, 4)} m²`,
      note: input.floorBasis === 'nominal' ? 'Base Ø_nom seleccionada' : 'Base Ø_int seleccionada',
    },
    {
      concept: 'Área circular bruta del fondo',
      formula: `A_bruta = π × ${rFloorLabel}²`,
      substitution: `${piStr} × ${formatEsNumber(rFloorSq, 4)}`,
      result: `${formatEsNumber(floorGrossExact, 4)} m²`,
    },
  ];
  if (input.deductColumnFootprints) {
    step2Lines.push({
      concept: `Descuento huella de ${colNoun}`,
      formula: 'A_desc = N × π × (d / 2)²',
      substitution: `${result.activeColumnCount} × π × (${formatEsNumber(result.columnDiaM / 2, 4)})²`,
      result: `−${formatEsNumber(result.columnFootprintTotalM2, 4)} m²`,
      note: 'Opcional activado',
    });
  }
  const altFloor =
    input.floorBasis === 'nominal' ? result.floorInternalExactM2 : result.floorNominalExactM2;
  const altLabel = input.floorBasis === 'nominal' ? 'Ø_int' : 'Ø_nom';
  const altR = input.floorBasis === 'nominal' ? result.rIntM : result.rNomM;
  step2Lines.push(
    {
      concept: `Referencia comparativa con ${altLabel}`,
      formula: `A_ref = π × (${altLabel}/2)²`,
      substitution: `π × (${formatEsNumber(altR, 3)})²`,
      result: `${formatEsNumber(altFloor, 2)} m²`,
      note: `Δ = ${formatEsNumber(altFloor - floorGrossExact, 2)} m² (solo informativo)`,
    },
    {
      concept: 'Área final de piso adoptada',
      formula: isVal ? 'redondeo(A_piso; 2 dec.)' : 'A_piso (exacto)',
      substitution: result.partidasMap.piso.enabled
        ? `Avance: ${formatEsNumber(result.partidasMap.piso.pctExecuted, 1)}% → ${formatEsNumber(result.partidasMap.piso.areaExecutedM2, 2)} m²`
        : 'Partida desactivada (no suma al total)',
      result: `${formatEsNumber(result.partidasMap.piso.areaFullM2, 2)} m²`,
      isTotal: true,
    }
  );
  steps.push({
    stepNumber: 2,
    title: 'Área del piso / fondo del tanque',
    normRef: 'API 650 §5.4–5.5 · API 653 §4.4',
    summary: `Corresponde a la superficie circular interior de las planchas del fondo y anillo anular (ancho mínimo normativo ≥ ${formatEsNumber(result.annularWidthMinM * 1000, 0)} mm; zona crítica a ${formatEsNumber(result.criticalZoneMm, 1)} mm / 3" de la pared).`,
    lines: step2Lines,
  });

  // STEP 3: Shell / Walls
  const step3Lines: CalculationMemoLine[] = [
    {
      concept: isPartialH ? 'Altura lavada considerada (parcial)' : 'Altura de envolvente lavada',
      formula: isPartialH ? 'H_lav ≤ H_total' : 'H_lav = H_total',
      substitution: isPartialH
        ? `${formatEsNumber(result.washedHeightM, 3)} m de ${formatEsNumber(result.shellHeightM, 3)} m`
        : `Lavado 100% de la altura cilíndrica`,
      result: `${formatEsNumber(result.washedHeightM, 3)} m`,
    },
    {
      concept: 'Área lateral interna (cálculo exacto)',
      formula: 'A_exact = P_int_exact × H_lav',
      substitution: `${formatEsNumber(result.perimeterIntExactM, 4)} × ${formatEsNumber(result.washedHeightM, 3)}`,
      result: `${formatEsNumber(result.partidasMap.paredes.areaExactM2, 3)} m²`,
    },
  ];
  if (isVal) {
    step3Lines.push({
      concept: 'Área lateral interna (criterio Valuación)',
      formula: 'A_val = P_int_usado × H_lav',
      substitution: `${formatEsNumber(result.perimeterIntUsedM, 2)} × ${formatEsNumber(result.washedHeightM, 3)}`,
      result: `${formatEsNumber(result.partidasMap.paredes.areaFullM2, 3)} m²`,
      note: `Δ = ${formatEsNumber(result.partidasMap.paredes.deltaVsExactM2, 3)} m² vs exacto`,
      isTotal: true,
    });
  } else {
    step3Lines.push({
      concept: 'Área final de paredes adoptada',
      formula: 'A_pared = π × Ø_int × H_lav',
      substitution: result.partidasMap.paredes.enabled
        ? `Avance: ${formatEsNumber(result.partidasMap.paredes.pctExecuted, 1)}% → ${formatEsNumber(result.partidasMap.paredes.areaExecutedM2, 3)} m²`
        : 'Partida desactivada',
      result: `${formatEsNumber(result.partidasMap.paredes.areaFullM2, 3)} m²`,
      isTotal: true,
    });
  }
  if (firstCourse) {
    step3Lines.push({
      concept: 'Área individual por virola completa',
      formula: 'A_v = P_int × h_v',
      substitution: `${formatEsNumber(result.perimeterIntUsedM, isVal ? 2 : 3)} × ${formatEsNumber(firstCourse.heightM, 3)}`,
      result: `${formatEsNumber(firstCourse.areaM2, 2)} m²/vir.`,
      note: `Comprobación: ${result.courses.length} × ${formatEsNumber(firstCourse.areaM2, 2)} = ${formatEsNumber(firstCourse.areaM2 * result.courses.length, 2)} m²`,
    });
  }
  steps.push({
    stepNumber: 3,
    title: 'Área de paredes / envolvente cilíndrica interna',
    normRef: 'API 650 §5.6 · API 653 §4.3',
    summary: `Al desenrollar la pared cilíndrica interior se obtiene un rectángulo de base igual al perímetro interno (${formatEsNumber(result.perimeterIntUsedM, isVal ? 2 : 3)} m) y altura igual a ${formatEsNumber(result.washedHeightM, 3)} m.`,
    lines: step3Lines,
  });

  // STEP 4: Columns / Support legs
  const step4Lines: CalculationMemoLine[] = [];
  if (result.activeColumnCount === 0) {
    step4Lines.push({
      concept: isFloating ? 'Patas de soporte de techo flotante' : 'Parales internos de techo',
      formula: 'A = N × π × d × H',
      substitution: 'N = 0 unidades configuradas',
      result: '0,00 m²',
      note: isFloating
        ? 'No aplica por defecto; si la valuación incluye patas (ej. 3" × 1,83 m en pos. mantto.), ingréselas en el panel izquierdo.'
        : 'Techo autosoportado sin columnas internas.',
      isTotal: true,
    });
  } else {
    step4Lines.push(
      {
        concept: 'Conversión de diámetro a metros (d)',
        formula: 'd = Ø_in × 0,0254 m/in',
        substitution: `${formatEsNumber(result.columnDiaInEffective, 3, true)} × 0,0254`,
        result: `${formatEsNumber(result.columnDiaM, 4)} m`,
        note:
          input.columnDiameterMode === 'nps_od'
            ? `Ø exterior real ASME B36.10M para NPS ${input.columnDiameterIn}"`
            : 'Diámetro geométrico exacto',
      },
      {
        concept: 'Perímetro exterior por unidad',
        formula: 'P_col = π × d',
        substitution: `${piStr} × ${formatEsNumber(result.columnDiaM, 4)}`,
        result: `${formatEsNumber(result.columnPerimeterM, 4)} m`,
      }
    );
    if (input.columnHeightMode === 'sloped' && !isFloating) {
      for (const ring of result.columnRings) {
        step4Lines.push({
          concept: `${ring.label} (${ring.count} und · r=${formatEsNumber(ring.radiusM, 2)} m)`,
          formula: 'n_i × P_col × H_i',
          substitution: `${ring.count} × ${formatEsNumber(result.columnPerimeterM, 4)} × ${formatEsNumber(ring.columnHeightM, 3)}`,
          result: `${formatEsNumber(ring.areaTotalM2, 2)} m²`,
          note: `${formatEsNumber(ring.areaEachM2, 2)} m²/und`,
        });
      }
    } else {
      step4Lines.push(
        {
          concept: 'Área lateral de 1 unidad',
          formula: 'A_1 = π × d × H_col',
          substitution: `${formatEsNumber(result.columnPerimeterM, 4)} × ${formatEsNumber(input.columnHeightM, 3)}`,
          result: `${formatEsNumber(result.columnAreaUniformEachM2, 4)} m²`,
          note: `≈ ${formatEsNumber(result.columnAreaUniformEachM2, 2)} m²/und`,
        },
        {
          concept: `Multiplicación por ${result.activeColumnCount} unidades`,
          formula: 'A_parales = N × A_1',
          substitution: `${result.activeColumnCount} × ${formatEsNumber(result.columnAreaUniformEachM2, 4)}`,
          result: `${formatEsNumber(result.partidasMap.parales.areaExactM2, 4)} m²`,
          note: `Distribución ref.: ${result.columnRingSummaryLabel}`,
        }
      );
    }
    step4Lines.push({
      concept: `Área final de ${result.activeColumnCount} ${colNoun}`,
      formula: isVal ? 'redondeo(A_parales; 2 dec.)' : 'A_parales (exacto)',
      substitution: result.partidasMap.parales.enabled
        ? `Avance: ${formatEsNumber(result.partidasMap.parales.pctExecuted, 1)}% → ${formatEsNumber(result.partidasMap.parales.areaExecutedM2, 2)} m²`
        : 'Partida desactivada',
      result: `${formatEsNumber(result.partidasMap.parales.areaFullM2, 2)} m²`,
      isTotal: true,
    });
  }
  steps.push({
    stepNumber: 4,
    title: isFloating
      ? 'Área lateral de patas de soporte (techo flotante)'
      : 'Área lateral externa de parales / columnas',
    normRef: isFloating ? 'API 650 Anexo C §C.3.10' : 'API 650 §5.10.4.5',
    summary:
      result.activeColumnCount > 0
        ? `Cada columna tubular aporta su superficie cilíndrica externa (se limpian por fuera dentro del tanque). La distribución en anillos (${result.columnRingSummaryLabel}) es referencial API 650 y editable.`
        : `No se contabilizan columnas internas en la configuración actual de este tanque.`,
    lines: step4Lines,
  });

  // STEP 5: Roof
  const step5Lines: CalculationMemoLine[] = [];
  if (isFloating) {
    const rDeck = Math.max(0, result.rIntM - result.pontoonWidthM);
    const areaDeck = Math.PI * rDeck * rDeck;
    const areaPontoon = Math.PI * (result.rIntM * result.rIntM - rDeck * rDeck);
    step5Lines.push(
      {
        concept: 'Radio de membrana central (R_deck)',
        formula: 'R_deck = R_int − w_pontón',
        substitution: `${formatEsNumber(result.rIntM, 3)} − ${formatEsNumber(result.pontoonWidthM, 2)}`,
        result: `${formatEsNumber(rDeck, 3)} m`,
      },
      {
        concept: 'Área de membrana central',
        formula: 'A_deck = π × R_deck²',
        substitution: `π × (${formatEsNumber(rDeck, 3)})²`,
        result: `${formatEsNumber(areaDeck, 2)} m²`,
      },
      {
        concept: 'Área de pontón anular',
        formula: 'A_pontón = π × (R_int² − R_deck²)',
        substitution: `π × (${formatEsNumber(result.rIntM, 3)}² − ${formatEsNumber(rDeck, 3)}²)`,
        result: `${formatEsNumber(areaPontoon, 2)} m²`,
      },
      {
        concept: 'Área total cara inferior techo flotante',
        formula: 'A_techo = π × R_int² = A_deck + A_pontón',
        substitution: `π × (${formatEsNumber(result.rIntM, 3)})²`,
        result: `${formatEsNumber(result.partidasMap.techo.areaFullM2, 2)} m²`,
        isTotal: true,
      }
    );
  } else {
    const rSq = result.rIntM * result.rIntM;
    const hSq = result.coneRiseM * result.coneRiseM;
    step5Lines.push(
      {
        concept: 'Flecha vertical del cono (h_c)',
        formula: 'h_c = R_int × pendiente',
        substitution: `${formatEsNumber(result.rIntM, 3)} × ${formatEsNumber(result.slopeRatio, 6)}`,
        result: `${formatEsNumber(result.coneRiseM, 4)} m`,
        note: `Pendiente ${result.slopeLabel}`,
      },
      {
        concept: 'Ángulo de inclinación (α)',
        formula: 'α = arctan(h_c / R_int)',
        substitution: `arctan(${formatEsNumber(result.coneRiseM, 4)} / ${formatEsNumber(result.rIntM, 3)})`,
        result: `${formatEsNumber(result.coneAngleDeg, 2)}°`,
      },
      {
        concept: 'Generatriz del cono exacta (g)',
        formula: 'g = √(R_int² + h_c²)',
        substitution: `√(${formatEsNumber(rSq, 3)} + ${formatEsNumber(hSq, 4)}) = √${formatEsNumber(rSq + hSq, 3)}`,
        result: `${formatEsNumber(result.generatrixExactM, 5)} m`,
      }
    );
    if (isVal) {
      step5Lines.push({
        concept: 'Generatriz adoptada (Valuación)',
        formula: 'redondeo(g; 3 dec.)',
        substitution: `redondeo(${formatEsNumber(result.generatrixExactM, 5)}; 3)`,
        result: `${formatEsNumber(result.generatrixUsedM, 3)} m`,
      });
    }
    step5Lines.push(
      {
        concept: 'Área lateral interna del cono',
        formula: 'A_techo = π × R_int × g',
        substitution: `${piStr} × ${formatEsNumber(result.rIntM, 3)} × ${formatEsNumber(result.generatrixUsedM, isVal ? 3 : 5)}`,
        result: `${formatEsNumber(result.partidasMap.techo.areaFullM2, 2)} m²`,
        note: isVal
          ? `Exacto sin redondear g: ${formatEsNumber(result.partidasMap.techo.areaExactM2, 2)} m²`
          : undefined,
        isTotal: true,
      },
      {
        concept: 'Ángulo de desarrollo plano del cono (θ)',
        formula: 'θ = 360° × (R_int / g)',
        substitution: `360° × (${formatEsNumber(result.rIntM, 3)} / ${formatEsNumber(result.generatrixExactM, 4)})`,
        result: `${formatEsNumber(result.coneSectorAngleDeg, 2)}°`,
        note: `Cuña de corte: ${formatEsNumber(result.coneNotchDeg, 2)}°`,
      }
    );
  }
  steps.push({
    stepNumber: 5,
    title: isFloating ? 'Área inferior del techo flotante' : 'Área interna del techo cónico',
    normRef: isFloating
      ? 'API 650 Anexo C'
      : input.roofType === 'conico_autosoportado'
        ? 'API 650 §5.10.5'
        : 'API 650 §5.10.4',
    summary: isFloating
      ? `Integra la membrana central de plancha y la corona de pontones periféricos en posición de mantenimiento.`
      : `Al ser una superficie inclinada, el área real se calcula con la generatriz (hipotenusa g) por el teorema de Pitágoras, ligeramente mayor al círculo plano del fondo.`,
    lines: step5Lines,
  });

  // STEP 6: Consolidation & reconciliation
  const sumPartsExpr = activePartidas
    .map((p) => formatEsNumber(p.areaFullM2, p.displayDecimals))
    .join(' + ');
  const step6Lines: CalculationMemoLine[] = [
    {
      concept: 'Subtotal 4 partidas principales activas',
      formula: 'Σ A_i (partidas activas)',
      substitution: sumPartsExpr || '0',
      result: `${formatEsNumber(result.coreTotalFullM2, 3)} m²`,
    },
  ];
  for (const extra of enabledExtras) {
    step6Lines.push({
      concept: `${extra.label} (opcional)`,
      formula: extra.id === 'estructura_techo' ? 'A_techo × % factor' : 'Manholes + boquillas + sumidero',
      substitution: extra.criterion,
      result: `+${formatEsNumber(extra.areaM2, 2)} m²`,
    });
  }
  step6Lines.push(
    {
      concept: 'ÁREA TOTAL LAVADA (100%)',
      formula: 'A_total = A_núcleo + A_opcionales',
      substitution: `${formatEsNumber(result.coreTotalFullM2, 3)} + ${formatEsNumber(result.optionalExtrasTotalM2, 2)}`,
      result: `${formatEsNumber(result.grandTotalFullM2, 3)} m²`,
      isTotal: true,
    },
    {
      concept: 'Área ejecutada valuable ponderada',
      formula: 'Σ (A_i × %_ejec_i)',
      substitution: `Avance ponderado global: ${formatEsNumber(result.weightedProgressPct, 1)}%`,
      result: `${formatEsNumber(result.grandTotalExecutedM2, 3)} m²`,
    },
    {
      concept: 'Conciliación Valuación vs Exacto continuo (π)',
      formula: 'Δ = A_adoptado − A_exacto',
      substitution: `${formatEsNumber(result.coreTotalFullM2, 3)} − ${formatEsNumber(result.coreTotalExactM2, 3)}`,
      result: `${result.coreDeltaVsExactM2 >= 0 ? '+' : ''}${formatEsNumber(result.coreDeltaVsExactM2, 3)} m²`,
      note: isVal ? 'Diferencia por redondeo intermedio de P_int y g' : 'Modo exacto activo (Δ = 0)',
    }
  );
  if (input.contractualPartida627M2 > 0) {
    step6Lines.push({
      concept: 'Comparación con partida GTEC 6.2.7',
      formula: '(A_total / A_ref) × 100',
      substitution: `(${formatEsNumber(result.grandTotalFullM2, 3)} / ${formatEsNumber(input.contractualPartida627M2, 0)}) × 100`,
      result: `${formatEsNumber(result.contractualCoveragePct, 1)}%`,
      note: `Saldo: ${formatEsNumber(input.contractualPartida627M2 - result.grandTotalFullM2, 2)} m²`,
    });
  }
  steps.push({
    stepNumber: 6,
    title: 'Consolidación de área total y conciliación de criterio',
    normRef: 'GTEC-IM-ET-2023-009 · Cap. 6.2.7',
    summary: `Sumatoria directa de las superficies internas habilitadas para valuación, ponderadas por su porcentaje de avance real.`,
    lines: step6Lines,
  });

  // STEP 7: Internal volumes & official Guatire reconciliation
  const step7Lines: CalculationMemoLine[] = [
    {
      concept: 'Volumen cilíndrico interno (V_cil)',
      formula: 'V_cil = π × R_int² × H',
      substitution: `π × (${formatEsNumber(result.rIntM, 3)})² × ${formatEsNumber(result.shellHeightM, 3)}`,
      result: `${formatEsNumber(result.shellVolumeM3, 2)} m³`,
    },
  ];
  if (!isFloating) {
    step7Lines.push({
      concept: 'Volumen del cono superior (V_cono)',
      formula: 'V_cono = (1/3) × π × R_int² × h_c',
      substitution: `(1/3) × π × (${formatEsNumber(result.rIntM, 3)})² × ${formatEsNumber(result.coneRiseM, 4)}`,
      result: `${formatEsNumber(result.coneVolumeM3, 2)} m³`,
    });
  }
  step7Lines.push(
    {
      concept: 'Volumen interno total (desgasificación)',
      formula: isFloating ? 'V_total = V_cil' : 'V_total = V_cil + V_cono',
      substitution: `${formatEsNumber(result.shellVolumeM3, 2)} + ${formatEsNumber(result.coneVolumeM3, 2)}`,
      result: `${formatEsNumber(result.totalInternalVolumeM3, 2)} m³`,
      note: `${formatEsNumber(result.totalInternalVolumeFt3, 0)} ft³`,
      isTotal: true,
    },
    {
      concept: 'Equivalente en barriles API estándar',
      formula: 'Bbl = V_total / 0,1589873',
      substitution: `${formatEsNumber(result.totalInternalVolumeM3, 2)} / 0,1589873`,
      result: `${formatEsNumber(result.totalInternalVolumeBbl, 2)} Bbl`,
      note: '1 Bbl API = 42 gal US = 158,987 L',
    }
  );
  if (result.officialCatalog) {
    step7Lines.push({
      concept: `Volumen oficial tabla Planta Guatire (${result.officialCatalog.displayCode})`,
      formula: 'V_of = π × R_nom² × H',
      substitution: `${formatEsNumber(result.officialCatalog.volumeM3, 2)} m³ · ${formatEsNumber(result.officialCatalog.volumeLiters, 0)} L`,
      result: `${formatEsNumber(result.officialCatalog.volumeBarrels, 2)} Bbl`,
      note: 'Planilla oficial usa Ø_nom cilíndrico y factor 158 L/Bbl',
    });
  }
  steps.push({
    stepNumber: 7,
    title: 'Volúmenes internos y conciliación Planta Guatire',
    normRef: 'API 2015 · Tabla Oficial Guatire',
    summary: `Calcula el volumen real de aire/vapores a desplazar en ventilación forzada y lo concilia con la capacidad nominal publicada en la tabla oficial de Planta Guatire.`,
    lines: step7Lines,
  });

  // STEP 8: Cleaning activities breakdown
  const step8Lines: CalculationMemoLine[] = [];
  if (input.enabledActivities.desgasificacion) {
    step8Lines.push(
      {
        concept: 'Caudal total de extracción (Q)',
        formula: 'Q = N_ext × CFM × 1,699',
        substitution: `${input.extractorCount} × ${formatEsNumber(input.extractorCfmEach, 0)} × 1,699`,
        result: `${formatEsNumber(result.totalExtractorM3h, 0)} m³/h`,
        note: `${formatEsNumber(result.totalExtractorCfm, 0)} CFM`,
      },
      {
        concept: 'Tiempo estimado de purga (6.2.2)',
        formula: 't = (V_total × renov.) / Q',
        substitution: `(${formatEsNumber(result.totalInternalVolumeM3, 1)} × ${input.totalAirChangesRequired}) / ${formatEsNumber(result.totalExtractorM3h, 0)}`,
        result: `${formatEsNumber(result.purgeHoursByCfm, 1)} h`,
        note: 'Confirmar 0% LEL y 19,5–23,5% O₂ antes de ingreso',
      }
    );
  }
  if (input.enabledActivities.extraccionLodos) {
    step8Lines.push({
      concept: 'Volumen de lodos / borras (6.2.4–6.2.5)',
      formula: 'V_lodo = A_piso × (e_cm / 100)',
      substitution: `${formatEsNumber(result.partidasMap.piso.areaFullM2, 2)} × (${formatEsNumber(input.sludgeThicknessCm, 1)} / 100)`,
      result: `${formatEsNumber(result.sludgeVolumeM3, 2)} m³`,
      note: `${formatEsNumber(result.sludgeVolumeBbl, 1)} Bbl · ~${result.vacuumTrips} viajes de ${input.vacuumCapacityM3} m³`,
    });
  }
  if (input.enabledActivities.transporteLodos) {
    step8Lines.push({
      concept: 'Transporte de lodos (6.2.5)',
      formula: 'T = V_lodo × Distancia',
      substitution: `${formatEsNumber(result.sludgeVolumeM3, 2)} × ${formatEsNumber(input.sludgeDistanceKm, 0)} km`,
      result: `${formatEsNumber(result.sludgeTransportM3Km, 0)} m³×km`,
    });
  }
  if (input.enabledActivities.disposicionLodos) {
    step8Lines.push({
      concept: 'Tratamiento y disposición final (6.2.6)',
      formula: 'Q_disp = V_lodo',
      substitution: `50% recepción / 50% cert. MINEC`,
      result: `${formatEsNumber(result.sludgeVolumeM3, 2)} m³`,
    });
  }
  if (input.enabledActivities.remocionFibra) {
    step8Lines.push({
      concept: 'Remoción de fibra en fondo (API RP 652)',
      formula: 'A_rem = A_piso × (% / 100)',
      substitution: `${formatEsNumber(result.partidasMap.piso.areaFullM2, 2)} × ${formatEsNumber(input.fiberRemovedPct, 1)}%`,
      result: `${formatEsNumber(result.fiberRemovedM2, 2)} m²`,
      note: `Remanente: ${formatEsNumber(result.fiberRemainingM2, 2)} m² · ~${result.estimatedBigBags} big-bags`,
    });
  }
  if (input.enabledActivities.lavadoSspcSp1) {
    step8Lines.push(
      {
        concept: 'Consumo estimado de agua (6.2.7)',
        formula: 'V_agua = A_ejec × tasa_agua',
        substitution: `${formatEsNumber(result.grandTotalExecutedM2, 3)} × ${formatEsNumber(input.waterLitersPerM2, 1)} L/m²`,
        result: `${formatEsNumber(result.waterLiters, 0)} L`,
      },
      {
        concept: 'Desengrasante biodegradable (6.2.7)',
        formula: 'V_des = A_ejec × tasa_des',
        substitution: `${formatEsNumber(result.grandTotalExecutedM2, 3)} × ${formatEsNumber(input.degreaserLitersPerM2, 3)} L/m²`,
        result: `${formatEsNumber(result.degreaserLiters, 1)} L`,
      }
    );
  }
  if (input.enabledActivities.sandblastingSp10) {
    const selectedSurfaces = result.partidas
      .filter((p) => input.sandblastingSurfaces[p.key])
      .map((p) => `${p.shortLabel} (${formatEsNumber(p.areaFullM2, 2)})`)
      .join(' + ');
    step8Lines.push({
      concept: 'Limpieza abrasiva SSPC-SP-10 (6.10)',
      formula: 'A_sb = Σ superficies marcadas',
      substitution: selectedSurfaces || 'Ninguna marcada',
      result: `${formatEsNumber(result.sandblastingAreaM2, 2)} m²`,
    });
  }
  if (step8Lines.length > 0) {
    steps.push({
      stepNumber: 8,
      title: 'Cálculo de actividades de limpieza interna e insumos',
      normRef: 'API 2015 / API 2016 / SSPC-SP-1 / GTEC 6.2',
      summary: `Desarrollo aritmético de los volúmenes de obra e insumos derivados directamente de las superficies y volúmenes calculados en los pasos anteriores.`,
      lines: step8Lines,
    });
  }

  return steps;
}

/**
 * Computes automatic baseline cleaning metrics for all 8 official tanks in Planta Guatire.
 */
export function computeGuatireFleetSummary(todayYmd?: string): GuatireFleetRow[] {
  return INSTITUTIONAL_META.tanques.map((id) => {
    const meta = TANK_INFO[id];
    const preset = createTankCleaningPreset(id, todayYmd);
    const res = computeTankCleaning(preset);
    return {
      id,
      displayCode: meta.displayCode,
      roofType: meta.roofType,
      fuelType: meta.fuelType,
      diameterM: meta.diameterM,
      radiusM: meta.radiusM,
      heightM: meta.heightM,
      officialVolumeM3: meta.volumeM3,
      officialVolumeLiters: meta.volumeLiters,
      officialVolumeBarrels: meta.volumeBarrels,
      shellThicknessMm: preset.shellThicknessMm,
      courseCount: preset.courseCount,
      columnCount: res.activeColumnCount,
      pisoM2: res.partidasMap.piso.areaFullM2,
      paredesM2: res.partidasMap.paredes.areaFullM2,
      paralesM2: res.partidasMap.parales.areaFullM2,
      techoM2: res.partidasMap.techo.areaFullM2,
      totalLavadoM2: res.grandTotalFullM2,
      internalVolumeM3: res.totalInternalVolumeM3,
      sludgeVolumeM3: res.sludgeVolumeM3,
      precisionMode: preset.precisionMode,
    };
  });
}

/**
 * Builds a complete plain-text step-by-step calculation report ready to paste into email or WhatsApp.
 */
export function buildDetailedMemoPlainText(
  input: TankCleaningInput,
  result: TankCleaningResult
): string {
  const memo = buildTankCalculationMemo(input, result);
  const out: string[] = [
    INSTITUTIONAL_META.empresa.toUpperCase(),
    `MEMORIA DE CÁLCULO DETALLADA — TANQUE ${input.tankCode}`,
    `${INSTITUTIONAL_META.planta} · Fecha: ${input.sheetDate}`,
    `Producto: ${input.fuelType} · Revisión: ${input.reviewers}`,
    `Ø_nom = ${formatEsNumber(result.dNomM, 3)} m · t = ${formatEsNumber(result.tMm, 1, true)} mm · H = ${formatEsNumber(result.shellHeightM, 3)} m · Total lavado = ${formatEsNumber(result.grandTotalFullM2, 3)} m²`,
    '',
  ];
  for (const step of memo) {
    out.push(`PASO ${step.stepNumber}. ${step.title.toUpperCase()} (${step.normRef})`);
    out.push(step.summary);
    for (const line of step.lines) {
      out.push(`  • ${line.concept}: ${line.formula} | ${line.substitution} = ${line.result}${line.note ? ` [${line.note}]` : ''}`);
    }
    out.push('');
  }
  return out.join('\n');
}
