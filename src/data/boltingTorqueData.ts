import { TankId } from './activitiesData';

export type BoltSystem = 'imperial' | 'metric';

export type AssemblyCategory =
  | 'manhole_cuerpo'
  | 'manhole_techo'
  | 'cleanout'
  | 'brida_b165'
  | 'brida_b1647'
  | 'techo_accesorio'
  | 'valvula'
  | 'anclaje';

export type FlangeFacing = 'RF' | 'FF' | 'RTJ' | 'METAL';

export type PatternShape = 'circular' | 'rectangular';

export type GoverningStandard =
  | 'API 650'
  | 'API 653 / API 650'
  | 'ASME B16.5'
  | 'ASME B16.47 A'
  | 'ASME B16.47 B'
  | 'API 600 / B16.5'
  | 'API 608 / B16.5'
  | 'API 609 / B16.5'
  | 'API 594 / B16.5'
  | 'API 623 / B16.5'
  | 'API 2000 / 650'
  | 'API 526 / B16.5';

export interface BoltSizeSpec {
  id: string;
  label: string;
  diameterIn: number;
  diameterMm: number;
  tpi: number;
  threadSeries: 'UNC' | '8-UN';
  /** ASME B1.1 tensile stress area (in²) */
  tensileAreaIn2: number;
  /** ASME B1.1 root area (in²) */
  rootAreaIn2: number;
  /** ASME B18.2.2 Heavy Hex Nut width across flats (in) */
  heavyHexNutAfIn: number;
  heavyHexNutAfLabel: string;
  heavyHexNutAfMm: number;
  /** Heavy hex nut nominal thickness (in) */
  heavyHexNutHeightIn: number;
  /** ASTM F436 hardened flat washer nominal thickness (in) */
  washerThicknessIn: number;
  /** Standard bolt hole clearance diameter (in) */
  stdHoleIn: number;
  stdHoleLabel: string;
}

export interface MetricBoltSizeSpec {
  id: string;
  label: string;
  diameterMm: number;
  pitchMm: number;
  tensileAreaMm2: number;
  wrenchAfMm: number;
  nutHeightMm: number;
  closestImperial: string;
}

export interface BoltMaterialSpec {
  id: string;
  code: string;
  shortName: string;
  standard: string;
  family: 'Aleado Cr-Mo' | 'Inoxidable Austenítico' | 'Acero al Carbono' | 'Anclaje Estructural';
  /** Minimum yield strength psi (use getMaterialYieldPsi for diameter-dependent grades) */
  yieldPsiBase: number;
  tensilePsiBase: number;
  matchingNut: string;
  matchingWasher: string;
  maxHardness: string;
  tempRangeC: string;
  defaultTargetYieldPct: number;
  maxPermissibleYieldPct: number;
  gallingRisk: 'Bajo' | 'Moderado' | 'Alto';
  apiScope: string;
  notes: string;
}

export interface LubricantSpec {
  id: string;
  name: string;
  shortName: string;
  kFactor: number;
  kMin: number;
  kMax: number;
  tempRangeC: string;
  scatterPct: number;
  recommended: boolean;
  notes: string;
}

export interface GasketSpec {
  id: string;
  name: string;
  shortName: string;
  family: 'Espirometálica' | 'Fibra No Asbesto' | 'PTFE' | 'Grafito' | 'Elastómero' | 'Metálica' | 'Sin Empacadura';
  standard: string;
  compatibleFacings: FlangeFacing[];
  thicknessIn: number;
  thicknessMm: number;
  /** ASME PCC-1 App. O minimum assembly seating stress (psi) */
  sgMinSeatingPsi: number;
  /** Target / optimum seating stress (psi) */
  sgOptPsi: number;
  /** Maximum permissible gasket crush stress (psi) */
  sgMaxCrushPsi: number;
  /** ASME VIII-1 gasket factors */
  mFactor: number;
  yFactorPsi: number;
  hydrocarbonOk: string;
  retorqueWindow: string;
  notes: string;
}

export interface FlangeAssemblySpec {
  id: string;
  code: string;
  category: AssemblyCategory;
  subType: string;
  name: string;
  nominalSize: string;
  nominalSizeOrder: number;
  dnLabel: string;
  ratingClass: string;
  facing: FlangeFacing;
  patternShape: PatternShape;
  standard: GoverningStandard;
  standardRef: string;
  api653Ref: string;
  flangeOdIn: number;
  boltCircleIn: number;
  /** Optional width × height for rectangular cleanout fittings (in) */
  rectWidthIn?: number;
  rectHeightIn?: number;
  /** Gasket contact inner/outer diameter (in) */
  gasketIdIn: number;
  gasketOdIn: number;
  /** Optional exact gasket area override (in²) for rectangular cleanout */
  gasketAreaOverrideIn2?: number;
  /** Single flange/cover nominal thickness (in) for stud length calc */
  flangeThicknessIn: number;
  boltCount: number;
  boltSizeId: string;
  /** Standard RF/FF stud bolt length first-thread to first-thread (in) */
  stdStudLengthIn: number;
  stdStudLengthLabel: string;
  /** Extra flange-to-flange insert length (in) e.g. wafer valve body */
  insertFaceToFaceIn?: number;
  /** Maximum allowable bolt stress for flange rigidity / low-pressure cover (psi) */
  flangeMaxBoltStressPsi: number;
  defaultMaterialId: string;
  defaultGasketId: string;
  defaultLubricantId: string;
  isWafer?: boolean;
  isLug?: boolean;
  isFieldVerified?: boolean;
  notes: string;
}

export interface GuatireBoltingPreset {
  id: string;
  tankId: TankId;
  tag: string;
  label: string;
  assemblyId: string;
  boltCountOverride?: number;
  materialId: string;
  gasketId: string;
  lubricantId: string;
  extraNote: string;
}

function calcTensileArea(d: number, tpi: number): number {
  return Number(((Math.PI / 4) * Math.pow(d - 0.9743 / tpi, 2)).toFixed(4));
}

function calcRootArea(d: number, tpi: number): number {
  return Number(((Math.PI / 4) * Math.pow(d - 1.3 / tpi, 2)).toFixed(4));
}

function makeBoltSize(
  id: string,
  label: string,
  d: number,
  tpi: number,
  threadSeries: 'UNC' | '8-UN',
  afIn: number,
  afLabel: string,
  nutH: number,
  washerT: number,
  holeIn: number,
  holeLabel: string
): BoltSizeSpec {
  return {
    id,
    label,
    diameterIn: d,
    diameterMm: Number((d * 25.4).toFixed(2)),
    tpi,
    threadSeries,
    tensileAreaIn2: calcTensileArea(d, tpi),
    rootAreaIn2: calcRootArea(d, tpi),
    heavyHexNutAfIn: afIn,
    heavyHexNutAfLabel: afLabel,
    heavyHexNutAfMm: Number((afIn * 25.4).toFixed(1)),
    heavyHexNutHeightIn: nutH,
    washerThicknessIn: washerT,
    stdHoleIn: holeIn,
    stdHoleLabel: holeLabel,
  };
}

/**
 * ASME B1.1 (UNC <= 1", 8-UN >= 1-1/8") + ASME B18.2.2 Heavy Hex Nuts + ASTM F436 Washers
 */
export const BOLT_SIZES_IMPERIAL: BoltSizeSpec[] = [
  makeBoltSize('3/8', '3/8"', 0.375, 16, 'UNC', 0.6875, '11/16"', 0.359, 0.065, 0.5, '1/2"'),
  makeBoltSize('1/2', '1/2"', 0.5, 13, 'UNC', 0.875, '7/8"', 0.484, 0.136, 0.625, '5/8"'),
  makeBoltSize('5/8', '5/8"', 0.625, 11, 'UNC', 1.0625, '1-1/16"', 0.609, 0.156, 0.75, '3/4"'),
  makeBoltSize('3/4', '3/4"', 0.75, 10, 'UNC', 1.25, '1-1/4"', 0.734, 0.156, 0.875, '7/8"'),
  makeBoltSize('7/8', '7/8"', 0.875, 9, 'UNC', 1.4375, '1-7/16"', 0.859, 0.156, 1.0, '1"'),
  makeBoltSize('1', '1"', 1.0, 8, 'UNC', 1.625, '1-5/8"', 0.984, 0.156, 1.125, '1-1/8"'),
  makeBoltSize('1-1/8', '1-1/8"', 1.125, 8, '8-UN', 1.8125, '1-13/16"', 1.109, 0.156, 1.25, '1-1/4"'),
  makeBoltSize('1-1/4', '1-1/4"', 1.25, 8, '8-UN', 2.0, '2"', 1.219, 0.156, 1.375, '1-3/8"'),
  makeBoltSize('1-3/8', '1-3/8"', 1.375, 8, '8-UN', 2.1875, '2-3/16"', 1.344, 0.156, 1.5, '1-1/2"'),
  makeBoltSize('1-1/2', '1-1/2"', 1.5, 8, '8-UN', 2.375, '2-3/8"', 1.469, 0.156, 1.625, '1-5/8"'),
  makeBoltSize('1-5/8', '1-5/8"', 1.625, 8, '8-UN', 2.5625, '2-9/16"', 1.594, 0.188, 1.75, '1-3/4"'),
  makeBoltSize('1-3/4', '1-3/4"', 1.75, 8, '8-UN', 2.75, '2-3/4"', 1.719, 0.188, 1.875, '1-7/8"'),
  makeBoltSize('1-7/8', '1-7/8"', 1.875, 8, '8-UN', 2.9375, '2-15/16"', 1.844, 0.219, 2.0, '2"'),
  makeBoltSize('2', '2"', 2.0, 8, '8-UN', 3.125, '3-1/8"', 1.969, 0.219, 2.125, '2-1/8"'),
  makeBoltSize('2-1/4', '2-1/4"', 2.25, 8, '8-UN', 3.5, '3-1/2"', 2.203, 0.25, 2.375, '2-3/8"'),
  makeBoltSize('2-1/2', '2-1/2"', 2.5, 8, '8-UN', 3.875, '3-7/8"', 2.453, 0.25, 2.625, '2-5/8"'),
];

export const BOLT_SIZE_MAP: Record<string, BoltSizeSpec> = Object.fromEntries(
  BOLT_SIZES_IMPERIAL.map((b) => [b.id, b])
);

/**
 * ISO 898-1 / ISO 4032 Metric coarse bolt reference (for European/auxiliary valves & instruments)
 */
export const BOLT_SIZES_METRIC: MetricBoltSizeSpec[] = [
  { id: 'M12', label: 'M12 × 1.75', diameterMm: 12, pitchMm: 1.75, tensileAreaMm2: 84.3, wrenchAfMm: 18, nutHeightMm: 10.8, closestImperial: '1/2" (12.7 mm)' },
  { id: 'M16', label: 'M16 × 2.0', diameterMm: 16, pitchMm: 2.0, tensileAreaMm2: 157, wrenchAfMm: 24, nutHeightMm: 14.8, closestImperial: '5/8" (15.9 mm)' },
  { id: 'M20', label: 'M20 × 2.5', diameterMm: 20, pitchMm: 2.5, tensileAreaMm2: 245, wrenchAfMm: 30, nutHeightMm: 18.0, closestImperial: '3/4" (19.1 mm)' },
  { id: 'M22', label: 'M22 × 2.5', diameterMm: 22, pitchMm: 2.5, tensileAreaMm2: 303, wrenchAfMm: 34, nutHeightMm: 19.4, closestImperial: '7/8" (22.2 mm)' },
  { id: 'M24', label: 'M24 × 3.0', diameterMm: 24, pitchMm: 3.0, tensileAreaMm2: 353, wrenchAfMm: 36, nutHeightMm: 21.5, closestImperial: '1" (25.4 mm)' },
  { id: 'M27', label: 'M27 × 3.0', diameterMm: 27, pitchMm: 3.0, tensileAreaMm2: 459, wrenchAfMm: 41, nutHeightMm: 23.8, closestImperial: '1-1/8" (28.6 mm)' },
  { id: 'M30', label: 'M30 × 3.5', diameterMm: 30, pitchMm: 3.5, tensileAreaMm2: 561, wrenchAfMm: 46, nutHeightMm: 25.6, closestImperial: '1-1/4" (31.8 mm)' },
  { id: 'M33', label: 'M33 × 3.5', diameterMm: 33, pitchMm: 3.5, tensileAreaMm2: 694, wrenchAfMm: 50, nutHeightMm: 28.7, closestImperial: '1-3/8" (34.9 mm)' },
  { id: 'M36', label: 'M36 × 4.0', diameterMm: 36, pitchMm: 4.0, tensileAreaMm2: 817, wrenchAfMm: 55, nutHeightMm: 31.0, closestImperial: '1-1/2" (38.1 mm)' },
];

export const BOLT_MATERIALS: BoltMaterialSpec[] = [
  {
    id: 'A193-B7',
    code: 'ASTM A193 Gr. B7',
    shortName: 'A193 B7 / 2H',
    standard: 'ASTM A193 / A194',
    family: 'Aleado Cr-Mo',
    yieldPsiBase: 105000,
    tensilePsiBase: 125000,
    matchingNut: 'ASTM A194 Gr. 2H (Hex. Pesada)',
    matchingWasher: 'ASTM F436 (Endurecida)',
    maxHardness: '321 HBW / 35 HRC',
    tempRangeC: '-40 a 538 °C',
    defaultTargetYieldPct: 50,
    maxPermissibleYieldPct: 70,
    gallingRisk: 'Bajo',
    apiScope: 'API 650 §4.9 · API 653 §9.7 · ASME B16.5/B16.47',
    notes: 'Estándar principal en planta de hidrocarburos para boquillas, bridas RF, válvulas y manholes de cuerpo.',
  },
  {
    id: 'A193-B7M',
    code: 'ASTM A193 Gr. B7M',
    shortName: 'A193 B7M / 2HM',
    standard: 'ASTM A193 / NACE MR0175',
    family: 'Aleado Cr-Mo',
    yieldPsiBase: 80000,
    tensilePsiBase: 100000,
    matchingNut: 'ASTM A194 Gr. 2HM',
    matchingWasher: 'ASTM F436 (≤ 22 HRC o recubierta)',
    maxHardness: '235 HBW / 22 HRC (100%)',
    tempRangeC: '-40 a 538 °C',
    defaultTargetYieldPct: 45,
    maxPermissibleYieldPct: 65,
    gallingRisk: 'Bajo',
    apiScope: 'Servicio amargo (H₂S) · API 650/653',
    notes: 'Obligatorio en presencia de H₂S húmedo. Nunca intercambiar con B7 sin verificar límite de dureza y fluencia.',
  },
  {
    id: 'A320-L7',
    code: 'ASTM A320 Gr. L7',
    shortName: 'A320 L7 / Gr. 4-7',
    standard: 'ASTM A320 / A194',
    family: 'Aleado Cr-Mo',
    yieldPsiBase: 105000,
    tensilePsiBase: 125000,
    matchingNut: 'ASTM A194 Gr. 7 o Gr. 4',
    matchingWasher: 'ASTM F436',
    maxHardness: '321 HBW / 35 HRC',
    tempRangeC: '-101 a 427 °C',
    defaultTargetYieldPct: 50,
    maxPermissibleYieldPct: 70,
    gallingRisk: 'Bajo',
    apiScope: 'Baja temperatura · Prueba Charpy V',
    notes: 'Equivalente en resistencia al B7 con ensayo de impacto Charpy para servicios de baja temperatura.',
  },
  {
    id: 'A193-B16',
    code: 'ASTM A193 Gr. B16',
    shortName: 'A193 B16 / Gr. 7',
    standard: 'ASTM A193 / A194',
    family: 'Aleado Cr-Mo',
    yieldPsiBase: 105000,
    tensilePsiBase: 125000,
    matchingNut: 'ASTM A194 Gr. 7 (o Gr. 4)',
    matchingWasher: 'ASTM F436',
    maxHardness: '321 HBW / 35 HRC',
    tempRangeC: '-29 a 593 °C',
    defaultTargetYieldPct: 45,
    maxPermissibleYieldPct: 65,
    gallingRisk: 'Bajo',
    apiScope: 'Alta temperatura / serpentines calefacción',
    notes: 'Acero Cr-Mo-V resistente a termofluencia (creep) en líneas calientes de vapor o crudo pesado.',
  },
  {
    id: 'A307-B',
    code: 'ASTM A307 Gr. B',
    shortName: 'A307 Gr. B / A563 A',
    standard: 'ASTM A307 / A563',
    family: 'Acero al Carbono',
    yieldPsiBase: 36000,
    tensilePsiBase: 60000,
    matchingNut: 'ASTM A563 Gr. A (Hex. Pesada)',
    matchingWasher: 'ASTM F844 / F436',
    maxHardness: '212 HBW',
    tempRangeC: '-29 a 204 °C',
    defaultTargetYieldPct: 40,
    maxPermissibleYieldPct: 55,
    gallingRisk: 'Bajo',
    apiScope: 'API 650 §4.9 (manholes techo, baja presión, FF)',
    notes: 'Estándar API 650 para pernería de baja resistencia, tapas de techo, bridas cara plana (FF) y hierro fundido.',
  },
  {
    id: 'A193-B8M-CL1',
    code: 'ASTM A193 Gr. B8M Cl. 1',
    shortName: 'A193 B8M Cl.1 (316)',
    standard: 'ASTM A193 / AISI 316',
    family: 'Inoxidable Austenítico',
    yieldPsiBase: 30000,
    tensilePsiBase: 75000,
    matchingNut: 'ASTM A194 Gr. 8M (o Gr. 8)',
    matchingWasher: 'SS 316 endurecida / plana',
    maxHardness: '223 HBW / 96 HRB',
    tempRangeC: '-196 a 815 °C',
    defaultTargetYieldPct: 45,
    maxPermissibleYieldPct: 60,
    gallingRisk: 'Alto',
    apiScope: 'Ambientes corrosivos / sellos techo flotante',
    notes: 'Fluencia muy baja (30 ksi). Aplicar siempre anti-seize de níquel y apretar lento para evitar gripado (galling).',
  },
  {
    id: 'A193-B8M-CL2',
    code: 'ASTM A193 Gr. B8M Cl. 2',
    shortName: 'A193 B8M Cl.2 (316)',
    standard: 'ASTM A193 / AISI 316',
    family: 'Inoxidable Austenítico',
    yieldPsiBase: 95000,
    tensilePsiBase: 110000,
    matchingNut: 'ASTM A194 Gr. 8M',
    matchingWasher: 'SS 316 endurecida / F436 recubierta',
    maxHardness: '321 HBW / 35 HRC',
    tempRangeC: '-196 a 538 °C',
    defaultTargetYieldPct: 45,
    maxPermissibleYieldPct: 60,
    gallingRisk: 'Alto',
    apiScope: 'Bridas inoxidables y corrosión marina/química',
    notes: 'Fluencia depende del diámetro: 95 ksi (≤3/4"), 80 ksi (7/8"–1"), 65 ksi (1-1/8"–1-1/4"), 50 ksi (≥1-3/8").',
  },
  {
    id: 'A193-B8-CL1',
    code: 'ASTM A193 Gr. B8 Cl. 1',
    shortName: 'A193 B8 Cl.1 (304)',
    standard: 'ASTM A193 / AISI 304',
    family: 'Inoxidable Austenítico',
    yieldPsiBase: 30000,
    tensilePsiBase: 75000,
    matchingNut: 'ASTM A194 Gr. 8',
    matchingWasher: 'SS 304 / 316',
    maxHardness: '223 HBW / 96 HRB',
    tempRangeC: '-196 a 815 °C',
    defaultTargetYieldPct: 45,
    maxPermissibleYieldPct: 60,
    gallingRisk: 'Alto',
    apiScope: 'Accesorios inoxidables / escotillas / instrumentos',
    notes: 'Menor resistencia a cloruros que el B8M. Usar lubricante anti-seize libre de azufre/cloruros.',
  },
  {
    id: 'A449-GR5',
    code: 'ASTM A449 / SAE Gr. 5',
    shortName: 'A449 / SAE Gr. 5',
    standard: 'ASTM A449 / SAE J429',
    family: 'Aleado Cr-Mo',
    yieldPsiBase: 92000,
    tensilePsiBase: 120000,
    matchingNut: 'ASTM A563 Gr. B / DH',
    matchingWasher: 'ASTM F436',
    maxHardness: '302 HBW / 32 HRC',
    tempRangeC: '-29 a 343 °C',
    defaultTargetYieldPct: 45,
    maxPermissibleYieldPct: 65,
    gallingRisk: 'Bajo',
    apiScope: 'Tornillería de cabeza hexagonal / tapas',
    notes: 'Usado en pernos de cabeza hexagonal estructurales y tapas de inspección cuando no se emplean espárragos B7.',
  },
  {
    id: 'F1554-36',
    code: 'ASTM F1554 Gr. 36',
    shortName: 'F1554 Gr. 36 (Anclaje)',
    standard: 'ASTM F1554 / API 650 §5.12',
    family: 'Anclaje Estructural',
    yieldPsiBase: 36000,
    tensilePsiBase: 58000,
    matchingNut: 'ASTM A563 Gr. A + contratuerca',
    matchingWasher: 'Placa silla / arandela pesada A36',
    maxHardness: 'N/A (soldable)',
    tempRangeC: '-29 a 204 °C',
    defaultTargetYieldPct: 25,
    maxPermissibleYieldPct: 40,
    gallingRisk: 'Bajo',
    apiScope: 'API 650 §5.12 / §5.12.5 (Ø mín. 1")',
    notes: 'En tanques API 650 los pernos de anclaje se llevan a ajuste firme (snug-tight) y se aseguran con contratuerca o punto de soldadura.',
  },
  {
    id: 'F1554-55',
    code: 'ASTM F1554 Gr. 55',
    shortName: 'F1554 Gr. 55 (Anclaje)',
    standard: 'ASTM F1554 / API 650 Anexo E',
    family: 'Anclaje Estructural',
    yieldPsiBase: 55000,
    tensilePsiBase: 75000,
    matchingNut: 'ASTM A563 Gr. A / DH + contratuerca',
    matchingWasher: 'Placa silla / arandela pesada',
    maxHardness: 'N/A',
    tempRangeC: '-29 a 204 °C',
    defaultTargetYieldPct: 25,
    maxPermissibleYieldPct: 40,
    gallingRisk: 'Bajo',
    apiScope: 'API 650 Anexo E (sísmico) / Anexo F',
    notes: 'Verificar longitud libre de estiramiento y holgura según diseño sísmico antes de asegurar contratuercas.',
  },
];

export const BOLT_MATERIAL_MAP: Record<string, BoltMaterialSpec> = Object.fromEntries(
  BOLT_MATERIALS.map((m) => [m.id, m])
);

/**
 * Diameter-dependent minimum yield strength (psi) per ASTM A193 / A449.
 */
export function getMaterialYieldPsi(materialId: string, diameterIn: number): number {
  const mat = BOLT_MATERIAL_MAP[materialId];
  if (!mat) return 105000;
  if (materialId === 'A193-B8M-CL2') {
    if (diameterIn <= 0.75) return 95000;
    if (diameterIn <= 1.0) return 80000;
    if (diameterIn <= 1.25) return 65000;
    return 50000;
  }
  if (materialId === 'A449-GR5') {
    if (diameterIn <= 1.0) return 92000;
    if (diameterIn <= 1.5) return 81000;
    return 58000;
  }
  return mat.yieldPsiBase;
}

export const LUBRICANTS: LubricantSpec[] = [
  {
    id: 'nickel_antiseize',
    name: 'Anti-Seize de Níquel (estándar refinería)',
    shortName: 'Anti-Seize Níquel (K=0.15)',
    kFactor: 0.15,
    kMin: 0.13,
    kMax: 0.17,
    tempRangeC: '-54 a 1315 °C',
    scatterPct: 18,
    recommended: true,
    notes: 'Recomendado por ASME PCC-1 y prácticas PDVSA/refinería en espárragos B7/2H y B8M/8M (roscas + cara de apoyo de tuerca).',
  },
  {
    id: 'mos2_paste',
    name: 'Pasta de Disulfuro de Molibdeno (MoS₂)',
    shortName: 'Pasta MoS₂ (K=0.13)',
    kFactor: 0.13,
    kMin: 0.11,
    kMax: 0.15,
    tempRangeC: '-40 a 400 °C',
    scatterPct: 15,
    recommended: true,
    notes: 'Fricción baja y muy repetible. Ideal para bridas Cl. 300/600 y apriete con llave hidráulica.',
  },
  {
    id: 'ptfe_xylan',
    name: 'Recubrimiento PTFE / Xylan® azul (lubricado)',
    shortName: 'PTFE / Xylan® (K=0.12)',
    kFactor: 0.12,
    kMin: 0.10,
    kMax: 0.14,
    tempRangeC: '-100 a 260 °C',
    scatterPct: 15,
    recommended: true,
    notes: 'Excelente protección anticorrosiva. No mezclar K de acero negro con espárragos Xylan® o se sobrecarga el perno.',
  },
  {
    id: 'copper_graphite',
    name: 'Anti-Seize de Cobre / Grafito en aceite',
    shortName: 'Grafito / Cobre (K=0.16)',
    kFactor: 0.16,
    kMin: 0.14,
    kMax: 0.18,
    tempRangeC: '-30 a 980 °C',
    scatterPct: 20,
    recommended: true,
    notes: 'Apto para acero al carbono/aleado B7. Evitar cobre en acero inoxidable austenítico si opera a alta temperatura.',
  },
  {
    id: 'machine_oil',
    name: 'Aceite mineral / de máquina (SAE 20–30)',
    shortName: 'Aceite ligero (K=0.17)',
    kFactor: 0.17,
    kMin: 0.15,
    kMax: 0.20,
    tempRangeC: '-10 a 150 °C',
    scatterPct: 22,
    recommended: false,
    notes: 'Lubricación básica aceptable en servicios fríos temporales; se lava con lluvia y no evita corrosión a largo plazo.',
  },
  {
    id: 'dry_clean',
    name: 'Seco limpio / acero negro nuevo (sin lubricar)',
    shortName: 'Seco limpio (K=0.20)',
    kFactor: 0.20,
    kMin: 0.18,
    kMax: 0.25,
    tempRangeC: 'Ambiente',
    scatterPct: 30,
    recommended: false,
    notes: 'Solo referencia. Alta dispersión (±30%) y riesgo de gripado; ASME PCC-1 exige lubricar siempre antes de torquear.',
  },
  {
    id: 'hdg_lubed',
    name: 'Galvanizado en caliente (HDG) lubricado',
    shortName: 'Galvanizado HDG (K=0.22)',
    kFactor: 0.22,
    kMin: 0.19,
    kMax: 0.25,
    tempRangeC: '-29 a 200 °C',
    scatterPct: 25,
    recommended: false,
    notes: 'Requiere tuerca sobrerroscada (overtapped) y lubricante; común en pernos de anclaje y manholes expuestos.',
  },
  {
    id: 'dry_corroded',
    name: 'Oxidado / seco sin limpiar (NO RECOMENDADO)',
    shortName: 'Oxidado seco (K=0.30)',
    kFactor: 0.30,
    kMin: 0.25,
    kMax: 0.38,
    tempRangeC: 'N/A',
    scatterPct: 40,
    recommended: false,
    notes: 'Solo diagnóstico. API 653 exige limpiar con cepillo o reemplazar espárragos corroídos y nunca torquear en seco.',
  },
];

export const LUBRICANT_MAP: Record<string, LubricantSpec> = Object.fromEntries(
  LUBRICANTS.map((l) => [l.id, l])
);

export const GASKET_TYPES: GasketSpec[] = [
  {
    id: 'swg_graphite',
    name: 'Espirometálica (SWG) 316L + Grafito (anillo ext. CS)',
    shortName: 'SWG 316L / Grafito',
    family: 'Espirometálica',
    standard: 'ASME B16.20',
    compatibleFacings: ['RF'],
    thicknessIn: 0.175,
    thicknessMm: 4.5,
    sgMinSeatingPsi: 10000,
    sgOptPsi: 20000,
    sgMaxCrushPsi: 35000,
    mFactor: 3.0,
    yFactorPsi: 10000,
    hydrocarbonOk: 'Excelente (gasolina, diésel, crudo, vapor)',
    retorqueWindow: 'Verificar a 4 h solo si hay relajación; no exceder anillo guía (3.2–3.4 mm)',
    notes: 'Empacadura estándar para boquillas y válvulas RF Cl. 150–600. El espesor comprimido ideal es 0.125"–0.135" (tope en anillo externo).',
  },
  {
    id: 'swg_ptfe',
    name: 'Espirometálica (SWG) 316L + PTFE (anillo int./ext.)',
    shortName: 'SWG 316L / PTFE',
    family: 'Espirometálica',
    standard: 'ASME B16.20',
    compatibleFacings: ['RF'],
    thicknessIn: 0.175,
    thicknessMm: 4.5,
    sgMinSeatingPsi: 10000,
    sgOptPsi: 18000,
    sgMaxCrushPsi: 30000,
    mFactor: 3.0,
    yFactorPsi: 10000,
    hydrocarbonOk: 'Excelente (hidrocarburos aromáticos y químicos)',
    retorqueWindow: 'Obligatorio verificar a 4–24 h por fluencia fría (creep) del PTFE',
    notes: 'El relleno PTFE exige anillo interno 316L (ASME B16.20) para evitar pandeo radial hacia el interior.',
  },
  {
    id: 'cna_125',
    name: 'Fibra Comprimida No Asbesto (CNA / Garlock® 3000) 1/8"',
    shortName: 'CNA (Klingerit/Garlock) 1/8"',
    family: 'Fibra No Asbesto',
    standard: 'ASME B16.21',
    compatibleFacings: ['RF', 'FF'],
    thicknessIn: 0.125,
    thicknessMm: 3.2,
    sgMinSeatingPsi: 1600,
    sgOptPsi: 4800,
    sgMaxCrushPsi: 10000,
    mFactor: 2.0,
    yFactorPsi: 1600,
    hydrocarbonOk: 'Muy buena (diésel, gasolina, aceites, agua)',
    retorqueWindow: 'Retorquear a 4–24 h (antes de entrada en servicio / tras estabilización)',
    notes: 'Estándar en manholes de cuerpo API 650, cleanout fittings y bridas Cl. 150 donde se toleran pequeñas irregularidades de cara.',
  },
  {
    id: 'cna_062',
    name: 'Fibra Comprimida No Asbesto (CNA) 1/16"',
    shortName: 'CNA 1/16" (1.6 mm)',
    family: 'Fibra No Asbesto',
    standard: 'ASME B16.21',
    compatibleFacings: ['RF', 'FF'],
    thicknessIn: 0.0625,
    thicknessMm: 1.6,
    sgMinSeatingPsi: 2800,
    sgOptPsi: 6000,
    sgMaxCrushPsi: 14000,
    mFactor: 2.75,
    yFactorPsi: 3700,
    hydrocarbonOk: 'Muy buena (diésel, gasolina, hidrocarburos)',
    retorqueWindow: 'Retorquear a 4–24 h (menor relajación que 1/8")',
    notes: 'Menor relajación de carga que 1/8". Requiere caras de brida planas y buen acabado superficial.',
  },
  {
    id: 'eptfe_125',
    name: 'PTFE Expandido / Modificado (ePTFE) 1/8"',
    shortName: 'PTFE Modificado 1/8"',
    family: 'PTFE',
    standard: 'ASME B16.21',
    compatibleFacings: ['RF', 'FF'],
    thicknessIn: 0.125,
    thicknessMm: 3.2,
    sgMinSeatingPsi: 2500,
    sgOptPsi: 5500,
    sgMaxCrushPsi: 14000,
    mFactor: 2.0,
    yFactorPsi: 2500,
    hydrocarbonOk: 'Excelente (universal, aditivos, gasolina, solventes)',
    retorqueWindow: 'Indispensable retorquear a 4–24 h por flujo frío del PTFE',
    notes: 'Excelente conformabilidad en tapas de manhole ligeramente picadas (API 653).',
  },
  {
    id: 'graphite_tanged',
    name: 'Grafito Flexible con inserto tangenciado SS 1/8"',
    shortName: 'Grafito Flexible 1/8"',
    family: 'Grafito',
    standard: 'ASME B16.21',
    compatibleFacings: ['RF', 'FF'],
    thicknessIn: 0.125,
    thicknessMm: 3.2,
    sgMinSeatingPsi: 2500,
    sgOptPsi: 6500,
    sgMaxCrushPsi: 18000,
    mFactor: 2.0,
    yFactorPsi: 2500,
    hydrocarbonOk: 'Excelente (crudo, diésel, gasolina, alta temp.)',
    retorqueWindow: 'Baja relajación; verificar 1 vuelta circular a 4–24 h si es 1/8"',
    notes: 'Gran estabilidad térmica y resistencia al fuego (fire-safe). Muy usada en manholes y válvulas de hidrocarburos.',
  },
  {
    id: 'bunan_neoprene',
    name: 'Nitrilo (Buna-N / NBR) o Neopreno 60–70 Shore A · 1/8"',
    shortName: 'Buna-N / Neopreno 1/8"',
    family: 'Elastómero',
    standard: 'ASME B16.21 / API 650',
    compatibleFacings: ['FF', 'RF'],
    thicknessIn: 0.125,
    thicknessMm: 3.2,
    sgMinSeatingPsi: 200,
    sgOptPsi: 800,
    sgMaxCrushPsi: 1800,
    mFactor: 0.5,
    yFactorPsi: 200,
    hydrocarbonOk: 'Buna-N: sí en diésel/crudo · Neopreno: solo agua/aire (NO gasolina)',
    retorqueWindow: 'Solo verificación suave si hay asentamiento; NO sobreapretar (se extruye)',
    notes: 'Alerta crítica: nunca usar 50% de fluencia del perno B7 o se cortará/extruirá la goma. Máx. compresión 25–30% del espesor.',
  },
  {
    id: 'viton_fkm',
    name: 'Fluoroelastómero Viton® (FKM 75 Shore A) 1/8"',
    shortName: 'Viton® (FKM) 1/8"',
    family: 'Elastómero',
    standard: 'ASME B16.21 / API 650',
    compatibleFacings: ['FF', 'RF'],
    thicknessIn: 0.125,
    thicknessMm: 3.2,
    sgMinSeatingPsi: 250,
    sgOptPsi: 950,
    sgMaxCrushPsi: 2200,
    mFactor: 0.75,
    yFactorPsi: 250,
    hydrocarbonOk: 'Excelente (gasolina, aromáticos, diésel, Jet A-1)',
    retorqueWindow: 'Verificación suave a 24 h sin superar el límite de extrusión (25–30%)',
    notes: 'Preferido sobre Buna-N en tanques de gasolina (como T-23-03/04), escotillas de aforo y sellos de techo flotante.',
  },
  {
    id: 'kammprofile',
    name: 'Kammprofile (dentada 316L + revestimiento grafito)',
    shortName: 'Kammprofile 316L / Grafito',
    family: 'Espirometálica',
    standard: 'ASME B16.20',
    compatibleFacings: ['RF'],
    thicknessIn: 0.156,
    thicknessMm: 4.0,
    sgMinSeatingPsi: 7500,
    sgOptPsi: 18000,
    sgMaxCrushPsi: 45000,
    mFactor: 2.0,
    yFactorPsi: 4000,
    hydrocarbonOk: 'Excelente (alta integridad, Cl. 150–600)',
    retorqueWindow: 'Mínima relajación; verificar solo en ronda circular inicial y tras prueba',
    notes: 'Sella con menor carga mínima que la SWG y soporta muy bien ciclos térmicos y bridas críticas.',
  },
  {
    id: 'rtj_metal',
    name: 'Anillo Metálico RTJ (Hierro suave / F304 / F316)',
    shortName: 'Anillo RTJ Metálico',
    family: 'Metálica',
    standard: 'ASME B16.20',
    compatibleFacings: ['RTJ'],
    thicknessIn: 0.25,
    thicknessMm: 6.4,
    sgMinSeatingPsi: 18000,
    sgOptPsi: 30000,
    sgMaxCrushPsi: 55000,
    mFactor: 5.5,
    yFactorPsi: 18000,
    hydrocarbonOk: 'Excelente (alta presión Cl. 600+)',
    retorqueWindow: 'No reutilizar jamás un anillo RTJ usado; verificar a 4 h solo si hay asentamiento',
    notes: 'El anillo debe tener dureza inferior a la ranura de la brida para fluir y sellar sin dañar la cara.',
  },
  {
    id: 'metal_none',
    name: 'Sin empacadura (Contacto metálico / Perno de anclaje)',
    shortName: 'Sin empacadura (Anclaje)',
    family: 'Sin Empacadura',
    standard: 'API 650 §5.12',
    compatibleFacings: ['METAL'],
    thicknessIn: 0,
    thicknessMm: 0,
    sgMinSeatingPsi: 0,
    sgOptPsi: 0,
    sgMaxCrushPsi: 999999,
    mFactor: 0,
    yFactorPsi: 0,
    hydrocarbonOk: 'N/A (unión estructural)',
    retorqueWindow: 'Verificar apriete tras llenado hidrostático (API 653 §12.3) y fijar contratuerca',
    notes: 'Para sillas de anclaje o bridas metálicas secas. Seguir el % de fluencia estructural indicado.',
  },
];

export const GASKET_MAP: Record<string, GasketSpec> = Object.fromEntries(
  GASKET_TYPES.map((g) => [g.id, g])
);

const NPS_TO_DN: Record<string, string> = {
  '1/2"': 'DN 15',
  '3/4"': 'DN 20',
  '1"': 'DN 25',
  '1-1/4"': 'DN 32',
  '1-1/2"': 'DN 40',
  '2"': 'DN 50',
  '2-1/2"': 'DN 65',
  '3"': 'DN 80',
  '3-1/2"': 'DN 90',
  '4"': 'DN 100',
  '5"': 'DN 125',
  '6"': 'DN 150',
  '8"': 'DN 200',
  '10"': 'DN 250',
  '12"': 'DN 300',
  '14"': 'DN 350',
  '16"': 'DN 400',
  '18"': 'DN 450',
  '20"': 'DN 500',
  '24"': 'DN 600',
  '26"': 'DN 650',
  '28"': 'DN 700',
  '30"': 'DN 750',
  '36"': 'DN 900',
  '42"': 'DN 1050',
  '48"': 'DN 1200',
};

interface B165Row {
  nps: string;
  order: number;
  od: number;
  bc: number;
  rf: number;
  gId: number;
  tf: number;
  bolts: number;
  boltId: string;
  len: number;
  lenLbl: string;
}

const B165_CL150_ROWS: B165Row[] = [
  { nps: '1/2"', order: 0.5, od: 3.5, bc: 2.38, rf: 1.38, gId: 0.84, tf: 0.44, bolts: 4, boltId: '1/2', len: 2.25, lenLbl: '2-1/4"' },
  { nps: '3/4"', order: 0.75, od: 3.88, bc: 2.75, rf: 1.69, gId: 1.06, tf: 0.5, bolts: 4, boltId: '1/2', len: 2.5, lenLbl: '2-1/2"' },
  { nps: '1"', order: 1, od: 4.25, bc: 3.12, rf: 2.0, gId: 1.31, tf: 0.56, bolts: 4, boltId: '1/2', len: 2.5, lenLbl: '2-1/2"' },
  { nps: '1-1/4"', order: 1.25, od: 4.62, bc: 3.5, rf: 2.5, gId: 1.66, tf: 0.62, bolts: 4, boltId: '1/2', len: 2.75, lenLbl: '2-3/4"' },
  { nps: '1-1/2"', order: 1.5, od: 5.0, bc: 3.88, rf: 2.88, gId: 1.91, tf: 0.69, bolts: 4, boltId: '1/2', len: 2.75, lenLbl: '2-3/4"' },
  { nps: '2"', order: 2, od: 6.0, bc: 4.75, rf: 3.62, gId: 2.75, tf: 0.75, bolts: 4, boltId: '5/8', len: 3.25, lenLbl: '3-1/4"' },
  { nps: '2-1/2"', order: 2.5, od: 7.0, bc: 5.5, rf: 4.12, gId: 3.25, tf: 0.88, bolts: 4, boltId: '5/8', len: 3.5, lenLbl: '3-1/2"' },
  { nps: '3"', order: 3, od: 7.5, bc: 6.0, rf: 5.0, gId: 4.0, tf: 0.94, bolts: 4, boltId: '5/8', len: 3.5, lenLbl: '3-1/2"' },
  { nps: '3-1/2"', order: 3.5, od: 8.5, bc: 7.0, rf: 5.5, gId: 4.5, tf: 0.94, bolts: 8, boltId: '5/8', len: 3.5, lenLbl: '3-1/2"' },
  { nps: '4"', order: 4, od: 9.0, bc: 7.5, rf: 6.19, gId: 5.0, tf: 0.94, bolts: 8, boltId: '5/8', len: 3.5, lenLbl: '3-1/2"' },
  { nps: '5"', order: 5, od: 10.0, bc: 8.5, rf: 7.31, gId: 6.12, tf: 0.94, bolts: 8, boltId: '3/4', len: 3.75, lenLbl: '3-3/4"' },
  { nps: '6"', order: 6, od: 11.0, bc: 9.5, rf: 8.5, gId: 7.19, tf: 1.0, bolts: 8, boltId: '3/4', len: 4.0, lenLbl: '4"' },
  { nps: '8"', order: 8, od: 13.5, bc: 11.75, rf: 10.62, gId: 9.19, tf: 1.12, bolts: 8, boltId: '3/4', len: 4.25, lenLbl: '4-1/4"' },
  { nps: '10"', order: 10, od: 16.0, bc: 14.25, rf: 12.75, gId: 11.31, tf: 1.19, bolts: 12, boltId: '7/8', len: 4.5, lenLbl: '4-1/2"' },
  { nps: '12"', order: 12, od: 19.0, bc: 17.0, rf: 15.0, gId: 13.38, tf: 1.25, bolts: 12, boltId: '7/8', len: 4.75, lenLbl: '4-3/4"' },
  { nps: '14"', order: 14, od: 21.0, bc: 18.75, rf: 16.25, gId: 14.62, tf: 1.38, bolts: 12, boltId: '1', len: 5.25, lenLbl: '5-1/4"' },
  { nps: '16"', order: 16, od: 23.5, bc: 21.25, rf: 18.5, gId: 16.62, tf: 1.44, bolts: 16, boltId: '1', len: 5.25, lenLbl: '5-1/4"' },
  { nps: '18"', order: 18, od: 25.0, bc: 22.75, rf: 21.0, gId: 18.69, tf: 1.56, bolts: 16, boltId: '1-1/8', len: 5.75, lenLbl: '5-3/4"' },
  { nps: '20"', order: 20, od: 27.5, bc: 25.0, rf: 23.0, gId: 20.69, tf: 1.69, bolts: 20, boltId: '1-1/8', len: 6.25, lenLbl: '6-1/4"' },
  { nps: '24"', order: 24, od: 32.0, bc: 29.5, rf: 27.25, gId: 24.75, tf: 1.88, bolts: 20, boltId: '1-1/4', len: 6.75, lenLbl: '6-3/4"' },
];

const B165_CL300_ROWS: B165Row[] = [
  { nps: '1/2"', order: 0.5, od: 3.75, bc: 2.62, rf: 1.38, gId: 0.84, tf: 0.56, bolts: 4, boltId: '1/2', len: 2.5, lenLbl: '2-1/2"' },
  { nps: '3/4"', order: 0.75, od: 4.62, bc: 3.25, rf: 1.69, gId: 1.06, tf: 0.62, bolts: 4, boltId: '5/8', len: 3.0, lenLbl: '3"' },
  { nps: '1"', order: 1, od: 4.88, bc: 3.5, rf: 2.0, gId: 1.31, tf: 0.69, bolts: 4, boltId: '5/8', len: 3.0, lenLbl: '3"' },
  { nps: '1-1/2"', order: 1.5, od: 6.12, bc: 4.5, rf: 2.88, gId: 1.91, tf: 0.81, bolts: 4, boltId: '3/4', len: 3.5, lenLbl: '3-1/2"' },
  { nps: '2"', order: 2, od: 6.5, bc: 5.0, rf: 3.62, gId: 2.75, tf: 0.88, bolts: 8, boltId: '5/8', len: 3.5, lenLbl: '3-1/2"' },
  { nps: '2-1/2"', order: 2.5, od: 7.5, bc: 5.88, rf: 4.12, gId: 3.25, tf: 1.0, bolts: 8, boltId: '3/4', len: 4.0, lenLbl: '4"' },
  { nps: '3"', order: 3, od: 8.25, bc: 6.62, rf: 5.0, gId: 4.0, tf: 1.12, bolts: 8, boltId: '3/4', len: 4.25, lenLbl: '4-1/4"' },
  { nps: '4"', order: 4, od: 10.0, bc: 7.88, rf: 6.19, gId: 5.0, tf: 1.25, bolts: 8, boltId: '3/4', len: 4.5, lenLbl: '4-1/2"' },
  { nps: '6"', order: 6, od: 12.5, bc: 10.62, rf: 8.5, gId: 7.19, tf: 1.44, bolts: 12, boltId: '3/4', len: 4.75, lenLbl: '4-3/4"' },
  { nps: '8"', order: 8, od: 15.0, bc: 13.0, rf: 10.62, gId: 9.19, tf: 1.62, bolts: 12, boltId: '7/8', len: 5.5, lenLbl: '5-1/2"' },
  { nps: '10"', order: 10, od: 17.5, bc: 15.25, rf: 12.75, gId: 11.31, tf: 1.88, bolts: 16, boltId: '1', len: 6.25, lenLbl: '6-1/4"' },
  { nps: '12"', order: 12, od: 20.5, bc: 17.75, rf: 15.0, gId: 13.38, tf: 2.0, bolts: 16, boltId: '1-1/8', len: 6.75, lenLbl: '6-3/4"' },
  { nps: '14"', order: 14, od: 23.0, bc: 20.25, rf: 16.25, gId: 14.62, tf: 2.12, bolts: 20, boltId: '1-1/8', len: 7.0, lenLbl: '7"' },
  { nps: '16"', order: 16, od: 25.5, bc: 22.5, rf: 18.5, gId: 16.62, tf: 2.25, bolts: 20, boltId: '1-1/4', len: 7.5, lenLbl: '7-1/2"' },
  { nps: '18"', order: 18, od: 28.0, bc: 24.75, rf: 21.0, gId: 18.69, tf: 2.38, bolts: 24, boltId: '1-1/4', len: 7.75, lenLbl: '7-3/4"' },
  { nps: '20"', order: 20, od: 30.5, bc: 27.0, rf: 23.0, gId: 20.69, tf: 2.5, bolts: 24, boltId: '1-1/4', len: 8.0, lenLbl: '8"' },
  { nps: '24"', order: 24, od: 36.0, bc: 32.0, rf: 27.25, gId: 24.75, tf: 2.75, bolts: 24, boltId: '1-1/2', len: 9.0, lenLbl: '9"' },
];

const B165_CL600_ROWS: B165Row[] = [
  { nps: '1/2"', order: 0.5, od: 3.75, bc: 2.62, rf: 1.38, gId: 0.84, tf: 0.81, bolts: 4, boltId: '1/2', len: 3.0, lenLbl: '3"' },
  { nps: '3/4"', order: 0.75, od: 4.62, bc: 3.25, rf: 1.69, gId: 1.06, tf: 0.88, bolts: 4, boltId: '5/8', len: 3.5, lenLbl: '3-1/2"' },
  { nps: '1"', order: 1, od: 4.88, bc: 3.5, rf: 2.0, gId: 1.31, tf: 0.94, bolts: 4, boltId: '5/8', len: 3.5, lenLbl: '3-1/2"' },
  { nps: '1-1/2"', order: 1.5, od: 6.12, bc: 4.5, rf: 2.88, gId: 1.91, tf: 1.13, bolts: 4, boltId: '3/4', len: 4.25, lenLbl: '4-1/4"' },
  { nps: '2"', order: 2, od: 6.5, bc: 5.0, rf: 3.62, gId: 2.75, tf: 1.25, bolts: 8, boltId: '5/8', len: 4.25, lenLbl: '4-1/4"' },
  { nps: '3"', order: 3, od: 8.25, bc: 6.62, rf: 5.0, gId: 4.0, tf: 1.5, bolts: 8, boltId: '3/4', len: 5.0, lenLbl: '5"' },
  { nps: '4"', order: 4, od: 10.75, bc: 8.5, rf: 6.19, gId: 5.0, tf: 1.75, bolts: 8, boltId: '7/8', len: 5.75, lenLbl: '5-3/4"' },
  { nps: '6"', order: 6, od: 14.0, bc: 11.5, rf: 8.5, gId: 7.19, tf: 2.13, bolts: 12, boltId: '1', len: 6.75, lenLbl: '6-3/4"' },
  { nps: '8"', order: 8, od: 16.5, bc: 13.75, rf: 10.62, gId: 9.19, tf: 2.44, bolts: 12, boltId: '1-1/8', len: 7.5, lenLbl: '7-1/2"' },
  { nps: '10"', order: 10, od: 20.0, bc: 17.0, rf: 12.75, gId: 11.31, tf: 2.75, bolts: 16, boltId: '1-1/4', len: 8.5, lenLbl: '8-1/2"' },
  { nps: '12"', order: 12, od: 22.0, bc: 19.25, rf: 15.0, gId: 13.38, tf: 2.88, bolts: 20, boltId: '1-1/4', len: 8.75, lenLbl: '8-3/4"' },
  { nps: '14"', order: 14, od: 23.75, bc: 20.75, rf: 16.25, gId: 14.62, tf: 3.0, bolts: 20, boltId: '1-3/8', len: 9.25, lenLbl: '9-1/4"' },
  { nps: '16"', order: 16, od: 27.0, bc: 23.75, rf: 18.5, gId: 16.62, tf: 3.25, bolts: 20, boltId: '1-1/2', len: 10.0, lenLbl: '10"' },
  { nps: '18"', order: 18, od: 29.25, bc: 25.75, rf: 21.0, gId: 18.69, tf: 3.5, bolts: 20, boltId: '1-5/8', len: 10.75, lenLbl: '10-3/4"' },
  { nps: '20"', order: 20, od: 32.0, bc: 28.5, rf: 23.0, gId: 20.69, tf: 3.75, bolts: 24, boltId: '1-5/8', len: 11.25, lenLbl: '11-1/4"' },
  { nps: '24"', order: 24, od: 37.0, bc: 33.0, rf: 27.25, gId: 24.75, tf: 4.25, bolts: 24, boltId: '1-7/8', len: 13.0, lenLbl: '13"' },
];

const B165_150_BY_NPS = Object.fromEntries(B165_CL150_ROWS.map((r) => [r.nps, r]));
const B165_300_BY_NPS = Object.fromEntries(B165_CL300_ROWS.map((r) => [r.nps, r]));

function formatQuarterInch(val: number): string {
  const rounded = Math.ceil(val * 4 - 1e-6) / 4;
  const whole = Math.floor(rounded);
  const rem = Math.round((rounded - whole) * 4);
  if (rem === 0) return `${whole}"`;
  if (rem === 2) return whole > 0 ? `${whole}-1/2"` : '1/2"';
  return whole > 0 ? `${whole}-${rem}/4"` : `${rem}/4"`;
}

function makeB165Flange(
  row: B165Row,
  cls: '150' | '300' | '600',
  apiNote: string
): FlangeAssemblySpec {
  const slug = row.nps.replace(/[^0-9a-z]/gi, '_');
  const maxStress = cls === '150' ? 52500 : cls === '300' ? 60000 : 65000;
  return {
    id: `b165_${cls}_${slug}`,
    code: `BR-165-${cls}-${row.nps.replace('"', '')}`,
    category: 'brida_b165',
    subType: `Brida WN / SO / Ciega Cl. ${cls}`,
    name: `Brida ${row.nps} Clase ${cls} RF (WN/SO/Ciega)`,
    nominalSize: row.nps,
    nominalSizeOrder: row.order,
    dnLabel: NPS_TO_DN[row.nps] ?? '',
    ratingClass: `Clase ${cls}`,
    facing: 'RF',
    patternShape: 'circular',
    standard: 'ASME B16.5',
    standardRef: `ASME B16.5 Cl. ${cls} · ${cls === '150' ? 'API 650 Tabla 5.8b' : 'Líneas proceso'}`,
    api653Ref: 'API 653 §9.7 / §9.8',
    flangeOdIn: row.od,
    boltCircleIn: row.bc,
    gasketIdIn: row.gId,
    gasketOdIn: row.rf,
    flangeThicknessIn: row.tf,
    boltCount: row.bolts,
    boltSizeId: row.boltId,
    stdStudLengthIn: row.len,
    stdStudLengthLabel: row.lenLbl,
    flangeMaxBoltStressPsi: maxStress,
    defaultMaterialId: 'A193-B7',
    defaultGasketId: 'swg_graphite',
    defaultLubricantId: cls === '150' ? 'nickel_antiseize' : 'mos2_paste',
    notes: apiNote,
  };
}

function makeValveSpec(params: {
  id: string;
  code: string;
  subType: string;
  name: string;
  nps: string;
  cls: '150' | '300';
  standard: GoverningStandard;
  standardRef: string;
  facing?: FlangeFacing;
  gasketId?: string;
  maxStress?: number;
  insertIn?: number;
  isWafer?: boolean;
  isLug?: boolean;
  isFieldVerified?: boolean;
  notes: string;
}): FlangeAssemblySpec {
  const base = params.cls === '150' ? B165_150_BY_NPS[params.nps] : B165_300_BY_NPS[params.nps];
  const insert = params.insertIn ?? 0;
  const studLen = params.isLug
    ? Math.ceil((base.tf + 0.175 + BOLT_SIZE_MAP[base.boltId].heavyHexNutHeightIn * 1.1) * 4) / 4
    : Math.ceil((base.len + insert + (insert > 0 ? 0.175 : 0)) * 4) / 4;
  return {
    id: params.id,
    code: params.code,
    category: 'valvula',
    subType: params.subType,
    name: params.name,
    nominalSize: params.nps,
    nominalSizeOrder: base.order,
    dnLabel: NPS_TO_DN[params.nps] ?? '',
    ratingClass: `Clase ${params.cls}`,
    facing: params.facing ?? 'RF',
    patternShape: 'circular',
    standard: params.standard,
    standardRef: params.standardRef,
    api653Ref: 'API 653 §6.4 / §9.7 / §12.3',
    flangeOdIn: base.od,
    boltCircleIn: base.bc,
    gasketIdIn: base.gId,
    gasketOdIn: params.facing === 'FF' ? base.od : base.rf,
    flangeThicknessIn: base.tf,
    boltCount: base.bolts,
    boltSizeId: base.boltId,
    stdStudLengthIn: studLen,
    stdStudLengthLabel: formatQuarterInch(studLen),
    insertFaceToFaceIn: insert > 0 ? insert : undefined,
    flangeMaxBoltStressPsi: params.maxStress ?? (params.cls === '150' ? 50000 : 58000),
    defaultMaterialId: 'A193-B7',
    defaultGasketId: params.gasketId ?? 'swg_graphite',
    defaultLubricantId: 'nickel_antiseize',
    isWafer: params.isWafer,
    isLug: params.isLug,
    isFieldVerified: params.isFieldVerified,
    notes: params.notes,
  };
}

const SHELL_MANHOLES: FlangeAssemblySpec[] = [
  {
    id: 'mh_shell_18_aux',
    code: 'MH-C-18',
    category: 'manhole_cuerpo',
    subType: 'Manhole Circular de Cuerpo (Auxiliar)',
    name: 'Manhole de Cuerpo 18" (20 espárragos)',
    nominalSize: '18"',
    nominalSizeOrder: 18,
    dnLabel: 'DN 450',
    ratingClass: 'API 650 Atm.',
    facing: 'RF',
    patternShape: 'circular',
    standard: 'API 653 / API 650',
    standardRef: 'API 650 diseño especial / existente',
    api653Ref: 'API 653 §9.7 / §12.3',
    flangeOdIn: 26.75,
    boltCircleIn: 24.25,
    gasketIdIn: 18.0,
    gasketOdIn: 23.25,
    flangeThicknessIn: 0.625,
    boltCount: 20,
    boltSizeId: '3/4',
    stdStudLengthIn: 3.5,
    stdStudLengthLabel: '3-1/2"',
    flangeMaxBoltStressPsi: 42000,
    defaultMaterialId: 'A193-B7',
    defaultGasketId: 'cna_125',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Tamaño legado en tanques existentes. Verificar en campo espesor de tapa y cuello antes de fijar longitud del espárrago.',
  },
  {
    id: 'mh_shell_20',
    code: 'MH-C-20',
    category: 'manhole_cuerpo',
    subType: 'Manhole Circular de Cuerpo',
    name: 'Manhole de Cuerpo 20" API 650 (28 espárragos)',
    nominalSize: '20"',
    nominalSizeOrder: 20,
    dnLabel: 'DN 500',
    ratingClass: 'API 650 Atm.',
    facing: 'RF',
    patternShape: 'circular',
    standard: 'API 650',
    standardRef: 'API 650 Fig. 5.7a · Tablas 5.3b y 5.5b',
    api653Ref: 'API 653 §9.7 / §12.3',
    flangeOdIn: 28.75,
    boltCircleIn: 26.25,
    gasketIdIn: 20.0,
    gasketOdIn: 25.25,
    flangeThicknessIn: 0.75,
    boltCount: 28,
    boltSizeId: '3/4',
    stdStudLengthIn: 3.75,
    stdStudLengthLabel: '3-3/4"',
    flangeMaxBoltStressPsi: 42000,
    defaultMaterialId: 'A193-B7',
    defaultGasketId: 'cna_125',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Agujeros Ø 7/8" a horcajadas del eje vertical. Espesor típico tapa/brida 5/8"–7/8" según altura de líquido H (para H=14.6 m ≈ 3/4").',
  },
  {
    id: 'mh_shell_24_api650',
    code: 'MH-C-24',
    category: 'manhole_cuerpo',
    subType: 'Manhole Circular de Cuerpo',
    name: 'Manhole de Cuerpo 24" API 650 (28 espárragos)',
    nominalSize: '24"',
    nominalSizeOrder: 24,
    dnLabel: 'DN 600',
    ratingClass: 'API 650 Atm.',
    facing: 'RF',
    patternShape: 'circular',
    standard: 'API 650',
    standardRef: 'API 650 Fig. 5.7a · Tablas 5.3b y 5.5b',
    api653Ref: 'API 653 §9.7 / §12.3',
    flangeOdIn: 32.75,
    boltCircleIn: 30.25,
    gasketIdIn: 24.0,
    gasketOdIn: 29.25,
    flangeThicknessIn: 0.875,
    boltCount: 28,
    boltSizeId: '3/4',
    stdStudLengthIn: 4.0,
    stdStudLengthLabel: '4"',
    flangeMaxBoltStressPsi: 42000,
    defaultMaterialId: 'A193-B7',
    defaultGasketId: 'cna_125',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Configuración estándar API 650. Para H=14.64 m (48 ft, Guatire) usar empacadura anillo CNA 1/8" o grafito; espesor tapa/brida ≈ 3/4"–7/8".',
  },
  {
    id: 'mh_shell_24_guatire_24b',
    code: 'MH-C-24-24B',
    category: 'manhole_cuerpo',
    subType: 'Manhole Circular de Cuerpo (Campo)',
    name: 'Manhole de Cuerpo 24" · 24 espárragos (Guatire)',
    nominalSize: '24"',
    nominalSizeOrder: 24.1,
    dnLabel: 'DN 600',
    ratingClass: 'API 650 / Exist.',
    facing: 'RF',
    patternShape: 'circular',
    standard: 'API 653 / API 650',
    standardRef: 'Levantamiento T-23-04 · API 653 as-built',
    api653Ref: 'API 653 §4.3 / §9.7',
    flangeOdIn: 32.75,
    boltCircleIn: 30.25,
    gasketIdIn: 24.0,
    gasketOdIn: 29.25,
    flangeThicknessIn: 0.875,
    boltCount: 24,
    boltSizeId: '3/4',
    stdStudLengthIn: 4.0,
    stdStudLengthLabel: '4"',
    flangeMaxBoltStressPsi: 42000,
    defaultMaterialId: 'A193-B7',
    defaultGasketId: 'cna_125',
    defaultLubricantId: 'nickel_antiseize',
    isFieldVerified: true,
    notes: 'Dos manholes circulares de 24 espárragos verificados en T-23-04 (reporte 10/12/2026). Confirmar en sitio si el Ø es 3/4" o 7/8" antes de torquear.',
  },
  {
    id: 'mh_shell_30',
    code: 'MH-C-30',
    category: 'manhole_cuerpo',
    subType: 'Manhole Circular de Cuerpo',
    name: 'Manhole de Cuerpo 30" API 650 (42 espárragos)',
    nominalSize: '30"',
    nominalSizeOrder: 30,
    dnLabel: 'DN 750',
    ratingClass: 'API 650 Atm.',
    facing: 'RF',
    patternShape: 'circular',
    standard: 'API 650',
    standardRef: 'API 650 Fig. 5.7a · Tablas 5.3b y 5.5b',
    api653Ref: 'API 653 §9.7 / §12.3',
    flangeOdIn: 38.75,
    boltCircleIn: 36.25,
    gasketIdIn: 30.0,
    gasketOdIn: 35.25,
    flangeThicknessIn: 1.0,
    boltCount: 42,
    boltSizeId: '3/4',
    stdStudLengthIn: 4.25,
    stdStudLengthLabel: '4-1/4"',
    flangeMaxBoltStressPsi: 42000,
    defaultMaterialId: 'A193-B7',
    defaultGasketId: 'cna_125',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Recomendado en tanques de gran volumen para ingreso con equipos de limpieza/ventilación. Usar pescante (davit) o bisagra.',
  },
  {
    id: 'mh_shell_36',
    code: 'MH-C-36',
    category: 'manhole_cuerpo',
    subType: 'Manhole Circular de Cuerpo',
    name: 'Manhole de Cuerpo 36" API 650 (42 espárragos)',
    nominalSize: '36"',
    nominalSizeOrder: 36,
    dnLabel: 'DN 900',
    ratingClass: 'API 650 Atm.',
    facing: 'RF',
    patternShape: 'circular',
    standard: 'API 650',
    standardRef: 'API 650 Fig. 5.7a · Tablas 5.3b y 5.5b',
    api653Ref: 'API 653 §9.7 / §12.3',
    flangeOdIn: 44.75,
    boltCircleIn: 42.25,
    gasketIdIn: 36.0,
    gasketOdIn: 41.25,
    flangeThicknessIn: 1.125,
    boltCount: 42,
    boltSizeId: '3/4',
    stdStudLengthIn: 4.5,
    stdStudLengthLabel: '4-1/2"',
    flangeMaxBoltStressPsi: 42000,
    defaultMaterialId: 'A193-B7',
    defaultGasketId: 'cna_125',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Gran diámetro: ejecutar mínimo 2 vueltas circulares al 100% (Ronda 4) para compensar relajación elástica entre los 42 pernos.',
  },
  {
    id: 'mh_shell_42',
    code: 'MH-C-42',
    category: 'manhole_cuerpo',
    subType: 'Manhole Circular Especial',
    name: 'Manhole de Cuerpo 42" Especial (48 espárragos)',
    nominalSize: '42"',
    nominalSizeOrder: 42,
    dnLabel: 'DN 1050',
    ratingClass: 'API 650 Especial',
    facing: 'RF',
    patternShape: 'circular',
    standard: 'API 653 / API 650',
    standardRef: 'API 650 diseño especial (> 36")',
    api653Ref: 'API 653 §9.7 / §12.3',
    flangeOdIn: 51.25,
    boltCircleIn: 48.5,
    gasketIdIn: 42.0,
    gasketOdIn: 47.25,
    flangeThicknessIn: 1.25,
    boltCount: 48,
    boltSizeId: '7/8',
    stdStudLengthIn: 5.0,
    stdStudLengthLabel: '5"',
    flangeMaxBoltStressPsi: 35000,
    defaultMaterialId: 'A193-B7',
    defaultGasketId: 'cna_125',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Cierre especial fuera de Tabla 5.5b. Verificar plano mecánico del tanque y planitud de brida antes del cierre.',
  },
];

const ROOF_MANHOLES: FlangeAssemblySpec[] = [
  {
    id: 'mh_roof_20',
    code: 'MH-T-20',
    category: 'manhole_techo',
    subType: 'Manhole de Techo',
    name: 'Manhole de Techo 20" API 650 (16 pernos)',
    nominalSize: '20"',
    nominalSizeOrder: 20,
    dnLabel: 'DN 500',
    ratingClass: 'API 650 Atm.',
    facing: 'FF',
    patternShape: 'circular',
    standard: 'API 650',
    standardRef: 'API 650 Fig. 5.16 · Tabla 5.13b',
    api653Ref: 'API 653 §6.4 / §9.11',
    flangeOdIn: 26.0,
    boltCircleIn: 23.5,
    gasketIdIn: 20.0,
    gasketOdIn: 26.0,
    flangeThicknessIn: 0.25,
    boltCount: 16,
    boltSizeId: '5/8',
    stdStudLengthIn: 2.25,
    stdStudLengthLabel: '2-1/4"',
    flangeMaxBoltStressPsi: 18000,
    defaultMaterialId: 'A307-B',
    defaultGasketId: 'bunan_neoprene',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Tapa delgada (1/4") con empacadura de cara completa (FF). No sobreapretar: alabea la tapa y extruye la goma.',
  },
  {
    id: 'mh_roof_24',
    code: 'MH-T-24',
    category: 'manhole_techo',
    subType: 'Manhole de Techo',
    name: 'Manhole de Techo 24" API 650 (20 pernos)',
    nominalSize: '24"',
    nominalSizeOrder: 24,
    dnLabel: 'DN 600',
    ratingClass: 'API 650 Atm.',
    facing: 'FF',
    patternShape: 'circular',
    standard: 'API 650',
    standardRef: 'API 650 Fig. 5.16 · Tabla 5.13b',
    api653Ref: 'API 653 §6.4 / §9.11',
    flangeOdIn: 30.0,
    boltCircleIn: 27.5,
    gasketIdIn: 24.0,
    gasketOdIn: 30.0,
    flangeThicknessIn: 0.25,
    boltCount: 20,
    boltSizeId: '5/8',
    stdStudLengthIn: 2.25,
    stdStudLengthLabel: '2-1/4"',
    flangeMaxBoltStressPsi: 18000,
    defaultMaterialId: 'A307-B',
    defaultGasketId: 'bunan_neoprene',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Usar empacadura FF de Viton® en tanques de gasolina o Buna-N en diésel. Presión de diseño atmosférica / baja presión.',
  },
  {
    id: 'mh_roof_24_float',
    code: 'MH-TF-24',
    category: 'manhole_techo',
    subType: 'Manhole Techo Flotante',
    name: 'Manhole Techo Flotante 24" (Anexo C · 20 pernos)',
    nominalSize: '24"',
    nominalSizeOrder: 24.2,
    dnLabel: 'DN 600',
    ratingClass: 'API 650 Anexo C',
    facing: 'FF',
    patternShape: 'circular',
    standard: 'API 650',
    standardRef: 'API 650 Anexo C §C.3.11 · Tabla 5.13b',
    api653Ref: 'API 653 §6.4 / §9.12',
    flangeOdIn: 30.0,
    boltCircleIn: 27.5,
    gasketIdIn: 24.0,
    gasketOdIn: 30.0,
    flangeThicknessIn: 0.25,
    boltCount: 20,
    boltSizeId: '5/8',
    stdStudLengthIn: 2.25,
    stdStudLengthLabel: '2-1/4"',
    flangeMaxBoltStressPsi: 18000,
    defaultMaterialId: 'A193-B8M-CL1',
    defaultGasketId: 'viton_fkm',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Debe sellar hermeticamente al vapor de gasolina (usar Viton® FF y pernería A307 o SS 316 según especificación).',
  },
];

const CLEANOUT_FITTINGS: FlangeAssemblySpec[] = [
  {
    id: 'co_8x16',
    code: 'CO-8x16',
    category: 'cleanout',
    subType: 'Boca de Limpieza a Ras (Cleanout)',
    name: 'Cleanout Fitting 8" × 16" (22 pernos)',
    nominalSize: '8"×16"',
    nominalSizeOrder: 12,
    dnLabel: '200×400 mm',
    ratingClass: 'API 650 §5.7.7',
    facing: 'RF',
    patternShape: 'rectangular',
    standard: 'API 650',
    standardRef: 'API 650 Fig. 5.12 · Tablas 5.9b y 5.10b',
    api653Ref: 'API 653 §9.7 / §12.3',
    flangeOdIn: 23.0,
    boltCircleIn: 20.5,
    rectWidthIn: 16,
    rectHeightIn: 8,
    gasketIdIn: 8,
    gasketOdIn: 13,
    gasketAreaOverrideIn2: 118,
    flangeThicknessIn: 0.75,
    boltCount: 22,
    boltSizeId: '3/4',
    stdStudLengthIn: 3.75,
    stdStudLengthLabel: '3-3/4"',
    flangeMaxBoltStressPsi: 35000,
    defaultMaterialId: 'A193-B7',
    defaultGasketId: 'cna_125',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Apriete rectangular desde el centro de cada lado hacia las esquinas, alternando arriba/abajo e izquierda/derecha.',
  },
  {
    id: 'co_24x24',
    code: 'CO-24x24',
    category: 'cleanout',
    subType: 'Boca de Limpieza a Ras (Cleanout)',
    name: 'Cleanout Fitting 24" × 24" (36 pernos)',
    nominalSize: '24"×24"',
    nominalSizeOrder: 24,
    dnLabel: '600×600 mm',
    ratingClass: 'API 650 §5.7.7',
    facing: 'RF',
    patternShape: 'rectangular',
    standard: 'API 650',
    standardRef: 'API 650 Fig. 5.12 · Tablas 5.9b y 5.10b',
    api653Ref: 'API 653 §9.7 / §12.3',
    flangeOdIn: 32.0,
    boltCircleIn: 29.0,
    rectWidthIn: 24,
    rectHeightIn: 24,
    gasketIdIn: 24,
    gasketOdIn: 29,
    gasketAreaOverrideIn2: 240,
    flangeThicknessIn: 1.0,
    boltCount: 36,
    boltSizeId: '3/4',
    stdStudLengthIn: 4.25,
    stdStudLengthLabel: '4-1/4"',
    flangeMaxBoltStressPsi: 38000,
    defaultMaterialId: 'A193-B7',
    defaultGasketId: 'cna_125',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Verificar estado del marco soldado a ras de fondo y planitud inferior donde suele acumularse corrosión por agua.',
  },
  {
    id: 'co_36x48',
    code: 'CO-36x48',
    category: 'cleanout',
    subType: 'Boca de Limpieza a Ras (Cleanout)',
    name: 'Cleanout Fitting 36" × 48" (48 pernos)',
    nominalSize: '36"×48"',
    nominalSizeOrder: 42,
    dnLabel: '900×1200 mm',
    ratingClass: 'API 650 §5.7.7',
    facing: 'RF',
    patternShape: 'rectangular',
    standard: 'API 650',
    standardRef: 'API 650 Fig. 5.12 · Tablas 5.9b y 5.10b',
    api653Ref: 'API 653 §9.7 / §12.3',
    flangeOdIn: 56.0,
    boltCircleIn: 52.5,
    rectWidthIn: 48,
    rectHeightIn: 36,
    gasketIdIn: 36,
    gasketOdIn: 42,
    gasketAreaOverrideIn2: 460,
    flangeThicknessIn: 1.375,
    boltCount: 48,
    boltSizeId: '1',
    stdStudLengthIn: 5.5,
    stdStudLengthLabel: '5-1/2"',
    flangeMaxBoltStressPsi: 42000,
    defaultMaterialId: 'A193-B7',
    defaultGasketId: 'cna_125',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Requiere equipo de izaje para tapa pesada. Confirmar conteo exacto (48 o 50/52 según edición/altura H) y ajustar en calculadora si varía.',
  },
  {
    id: 'co_48x48',
    code: 'CO-48x48',
    category: 'cleanout',
    subType: 'Boca de Limpieza a Ras (Cleanout)',
    name: 'Cleanout Fitting 48" × 48" (52 pernos)',
    nominalSize: '48"×48"',
    nominalSizeOrder: 48,
    dnLabel: '1200×1200 mm',
    ratingClass: 'API 650 §5.7.7',
    facing: 'RF',
    patternShape: 'rectangular',
    standard: 'API 650',
    standardRef: 'API 650 Fig. 5.12 · Tablas 5.9b y 5.10b',
    api653Ref: 'API 653 §9.7 / §12.3',
    flangeOdIn: 58.0,
    boltCircleIn: 54.0,
    rectWidthIn: 48,
    rectHeightIn: 48,
    gasketIdIn: 48,
    gasketOdIn: 54,
    gasketAreaOverrideIn2: 530,
    flangeThicknessIn: 1.625,
    boltCount: 52,
    boltSizeId: '1',
    stdStudLengthIn: 6.0,
    stdStudLengthLabel: '6"',
    flangeMaxBoltStressPsi: 42000,
    defaultMaterialId: 'A193-B7',
    defaultGasketId: 'cna_125',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Alta carga hidrostática en base del tanque. Ejecutar cierre en 4 rondas cruzadas + 2 vueltas circulares + retorqueo previo a llenado.',
  },
];

const B1647_A_CL150: FlangeAssemblySpec[] = [
  { nps: '26"', order: 26, od: 34.25, bc: 31.75, rf: 29.5, gId: 26.5, tf: 2.69, bolts: 24, boltId: '1-1/4', len: 8.75, lenLbl: '8-3/4"' },
  { nps: '28"', order: 28, od: 36.5, bc: 34.0, rf: 31.5, gId: 28.5, tf: 2.81, bolts: 28, boltId: '1-1/4', len: 9.0, lenLbl: '9"' },
  { nps: '30"', order: 30, od: 38.75, bc: 36.0, rf: 33.75, gId: 30.5, tf: 2.94, bolts: 28, boltId: '1-1/4', len: 9.25, lenLbl: '9-1/4"' },
  { nps: '36"', order: 36, od: 46.0, bc: 42.75, rf: 40.25, gId: 36.5, tf: 3.56, bolts: 32, boltId: '1-1/2', len: 11.0, lenLbl: '11"' },
  { nps: '42"', order: 42, od: 53.0, bc: 49.5, rf: 47.0, gId: 42.5, tf: 3.81, bolts: 36, boltId: '1-1/2', len: 11.5, lenLbl: '11-1/2"' },
  { nps: '48"', order: 48, od: 59.5, bc: 56.0, rf: 53.5, gId: 48.5, tf: 4.25, bolts: 44, boltId: '1-1/2', len: 12.5, lenLbl: '12-1/2"' },
].map((r) => ({
  id: `b1647a_150_${r.order}`,
  code: `BR-47A-150-${r.order}`,
  category: 'brida_b1647' as const,
  subType: 'ASME B16.47 Serie A (MSS SP-44)',
  name: `Brida Gran Ø ${r.nps} Serie A Cl. 150 RF`,
  nominalSize: r.nps,
  nominalSizeOrder: r.order,
  dnLabel: NPS_TO_DN[r.nps] ?? '',
  ratingClass: 'Clase 150',
  facing: 'RF' as const,
  patternShape: 'circular' as const,
  standard: 'ASME B16.47 A' as const,
  standardRef: 'ASME B16.47 Serie A Cl. 150 · API 650 Tabla 5.8b',
  api653Ref: 'API 653 §9.7 / §12.3',
  flangeOdIn: r.od,
  boltCircleIn: r.bc,
  gasketIdIn: r.gId,
  gasketOdIn: r.rf,
  flangeThicknessIn: r.tf,
  boltCount: r.bolts,
  boltSizeId: r.boltId,
  stdStudLengthIn: r.len,
  stdStudLengthLabel: r.lenLbl,
  flangeMaxBoltStressPsi: 52500,
  defaultMaterialId: 'A193-B7',
  defaultGasketId: 'swg_graphite',
  defaultLubricantId: 'mos2_paste',
  notes: 'Boquillas grandes de succión/descarga (patrón compatible con ASME B16.1 Cl. 125). Más rígida y con menos espárragos que la Serie B.',
}));

const B1647_B_CL150: FlangeAssemblySpec[] = [
  { nps: '26"', order: 26, od: 30.94, bc: 29.31, rf: 28.0, gId: 26.5, tf: 1.63, bolts: 36, boltId: '3/4', len: 5.5, lenLbl: '5-1/2"' },
  { nps: '28"', order: 28, od: 32.94, bc: 31.31, rf: 30.0, gId: 28.5, tf: 1.75, bolts: 40, boltId: '3/4', len: 5.75, lenLbl: '5-3/4"' },
  { nps: '30"', order: 30, od: 34.94, bc: 33.31, rf: 32.0, gId: 30.5, tf: 1.75, bolts: 44, boltId: '3/4', len: 5.75, lenLbl: '5-3/4"' },
  { nps: '36"', order: 36, od: 41.62, bc: 39.75, rf: 38.25, gId: 36.5, tf: 2.06, bolts: 44, boltId: '7/8', len: 6.75, lenLbl: '6-3/4"' },
  { nps: '42"', order: 42, od: 48.25, bc: 46.12, rf: 44.5, gId: 42.5, tf: 2.31, bolts: 48, boltId: '1', len: 7.5, lenLbl: '7-1/2"' },
  { nps: '48"', order: 48, od: 54.81, bc: 52.31, rf: 50.5, gId: 48.5, tf: 2.56, bolts: 44, boltId: '1-1/8', len: 8.25, lenLbl: '8-1/4"' },
].map((r) => ({
  id: `b1647b_150_${r.order}`,
  code: `BR-47B-150-${r.order}`,
  category: 'brida_b1647' as const,
  subType: 'ASME B16.47 Serie B (API 605)',
  name: `Brida Gran Ø ${r.nps} Serie B Cl. 150 RF`,
  nominalSize: r.nps,
  nominalSizeOrder: r.order,
  dnLabel: NPS_TO_DN[r.nps] ?? '',
  ratingClass: 'Clase 150',
  facing: 'RF' as const,
  patternShape: 'circular' as const,
  standard: 'ASME B16.47 B' as const,
  standardRef: 'ASME B16.47 Serie B (API 605) · API 650 §5.7.6',
  api653Ref: 'API 653 §9.7 / §12.3',
  flangeOdIn: r.od,
  boltCircleIn: r.bc,
  gasketIdIn: r.gId,
  gasketOdIn: r.rf,
  flangeThicknessIn: r.tf,
  boltCount: r.bolts,
  boltSizeId: r.boltId,
  stdStudLengthIn: r.len,
  stdStudLengthLabel: r.lenLbl,
  flangeMaxBoltStressPsi: 42000,
  defaultMaterialId: 'A193-B7',
  defaultGasketId: 'swg_graphite',
  defaultLubricantId: 'nickel_antiseize',
  notes: 'Compacta (API 605): más pernos de menor diámetro y ala más esbelta. No intercambiable con Serie A; controlar rotación de brida.',
}));

const ROOF_ACCESSORIES: FlangeAssemblySpec[] = [
  ...['2"', '3"', '4"', '6"', '8"', '10"', '12"'].map((nps) => {
    const r = B165_150_BY_NPS[nps];
    return {
      id: `rf_noz_${r.order}`,
      code: `BT-650-${r.order}`,
      category: 'techo_accesorio' as const,
      subType: 'Boquilla Bridada de Techo',
      name: `Boquilla de Techo ${nps} API 650 FF`,
      nominalSize: nps,
      nominalSizeOrder: r.order,
      dnLabel: NPS_TO_DN[nps] ?? '',
      ratingClass: 'API 650 Atm.',
      facing: 'FF' as const,
      patternShape: 'circular' as const,
      standard: 'API 650' as const,
      standardRef: 'API 650 Fig. 5.19 · Tabla 5.16b',
      api653Ref: 'API 653 §6.4 / §9.11',
      flangeOdIn: r.od,
      boltCircleIn: r.bc,
      gasketIdIn: r.order,
      gasketOdIn: r.od,
      flangeThicknessIn: 0.5,
      boltCount: r.bolts,
      boltSizeId: r.boltId,
      stdStudLengthIn: Math.ceil((2 * 0.5 + 0.125 + 2 * BOLT_SIZE_MAP[r.boltId].heavyHexNutHeightIn + 0.2) * 4) / 4,
      stdStudLengthLabel: formatQuarterInch(2 * 0.5 + 0.125 + 2 * BOLT_SIZE_MAP[r.boltId].heavyHexNutHeightIn + 0.2),
      flangeMaxBoltStressPsi: 20000,
      defaultMaterialId: 'A307-B',
      defaultGasketId: 'bunan_neoprene',
      defaultLubricantId: 'nickel_antiseize',
      notes: 'Perforación ASME B16.5 Cl. 150 pero brida delgada y cara plana (FF) con empacadura de elastómero o CNA. No aplicar torque de tubería Cl. 150.',
    };
  }),
  {
    id: 'acc_gauge_hatch_8',
    code: 'EA-8',
    category: 'techo_accesorio',
    subType: 'Escotilla de Aforo (Gauge Hatch)',
    name: 'Escotilla de Aforo 8" (base aluminio/CS)',
    nominalSize: '8"',
    nominalSizeOrder: 8.1,
    dnLabel: 'DN 200',
    ratingClass: 'API 2000 / Atm.',
    facing: 'FF',
    patternShape: 'circular',
    standard: 'API 2000 / 650',
    standardRef: 'API 650 §5.8.5 · API 2000',
    api653Ref: 'API 653 §6.4.2',
    flangeOdIn: 13.5,
    boltCircleIn: 11.75,
    gasketIdIn: 8.2,
    gasketOdIn: 13.5,
    flangeThicknessIn: 0.5,
    boltCount: 8,
    boltSizeId: '3/4',
    stdStudLengthIn: 3.0,
    stdStudLengthLabel: '3"',
    flangeMaxBoltStressPsi: 14000,
    defaultMaterialId: 'A307-B',
    defaultGasketId: 'viton_fkm',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Si la base es de aluminio fundido, usar arandelas planas anchas y empacadura Viton®/Buna-N FF; nunca superar torque indicado o se fisura la oreja.',
  },
  {
    id: 'acc_emerg_vent_20',
    code: 'VE-20',
    category: 'techo_accesorio',
    subType: 'Venteo de Emergencia API 2000',
    name: 'Tapa Venteo de Emergencia 20" (16 pernos)',
    nominalSize: '20"',
    nominalSizeOrder: 20.1,
    dnLabel: 'DN 500',
    ratingClass: 'API 2000 / Atm.',
    facing: 'FF',
    patternShape: 'circular',
    standard: 'API 2000 / 650',
    standardRef: 'API 2000 · API 650 Tabla 5.13b',
    api653Ref: 'API 653 §6.4.2',
    flangeOdIn: 26.0,
    boltCircleIn: 23.5,
    gasketIdIn: 20.0,
    gasketOdIn: 26.0,
    flangeThicknessIn: 0.375,
    boltCount: 16,
    boltSizeId: '5/8',
    stdStudLengthIn: 2.5,
    stdStudLengthLabel: '2-1/2"',
    flangeMaxBoltStressPsi: 15000,
    defaultMaterialId: 'A307-B',
    defaultGasketId: 'viton_fkm',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Apriete suave únicamente en la brida base fija (no bloquear guías ni tornillos calibrados de la tapa abatible de alivio).',
  },
  {
    id: 'acc_pontoon_cover',
    code: 'TP-TF-20',
    category: 'techo_accesorio',
    subType: 'Tapa de Pontón (Techo Flotante)',
    name: 'Tapa Inspección Pontón Ø 20" (12 pernos)',
    nominalSize: '20"',
    nominalSizeOrder: 20.2,
    dnLabel: 'DN 500',
    ratingClass: 'API 650 Anexo C',
    facing: 'FF',
    patternShape: 'circular',
    standard: 'API 650',
    standardRef: 'API 650 Anexo C §C.3.5',
    api653Ref: 'API 653 §6.4.2.5',
    flangeOdIn: 24.0,
    boltCircleIn: 22.0,
    gasketIdIn: 19.5,
    gasketOdIn: 24.0,
    gasketAreaOverrideIn2: 64,
    flangeThicknessIn: 0.188,
    boltCount: 12,
    boltSizeId: '1/2',
    stdStudLengthIn: 1.75,
    stdStudLengthLabel: '1-3/4"',
    flangeMaxBoltStressPsi: 14000,
    defaultMaterialId: 'A193-B8M-CL1',
    defaultGasketId: 'viton_fkm',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Tapa liviana para inspección de estanqueidad de pontones. Evitar ingreso de agua de lluvia sin deformar el reborde.',
  },
  {
    id: 'acc_rim_seal_38',
    code: 'SP-TF-3/8',
    category: 'techo_accesorio',
    subType: 'Sello Perimetral Techo Flotante',
    name: 'Abrazadera Sello Secundario 3/8" SS 316',
    nominalSize: '3/8"',
    nominalSizeOrder: 0.375,
    dnLabel: 'M10 equiv.',
    ratingClass: 'API 650 Anexo C',
    facing: 'FF',
    patternShape: 'circular',
    standard: 'API 650',
    standardRef: 'API 650 Anexo C §C.3.13 / API 545',
    api653Ref: 'API 653 §9.12',
    flangeOdIn: 2.0,
    boltCircleIn: 1.5,
    gasketIdIn: 0.5,
    gasketOdIn: 1.8,
    gasketAreaOverrideIn2: 18,
    flangeThicknessIn: 0.188,
    boltCount: 8,
    boltSizeId: '3/8',
    stdStudLengthIn: 1.5,
    stdStudLengthLabel: '1-1/2"',
    flangeMaxBoltStressPsi: 12000,
    defaultMaterialId: 'A193-B8M-CL1',
    defaultGasketId: 'viton_fkm',
    defaultLubricantId: 'nickel_antiseize',
    notes: 'Torque por tramo de barra compresora (8 pernos típicos por segmento). Aplicar anti-seize de níquel obligatorio en SS 316.',
  },
];

const VALVES: FlangeAssemblySpec[] = [
  // Gate OS&Y Class 150
  ...['2"', '3"', '4"', '6"', '8"', '10"', '12"', '14"', '16"', '18"', '20"', '24"'].map((nps) =>
    makeValveSpec({
      id: `vlv_gate_150_${nps.replace(/[^0-9]/g, '')}`,
      code: `VC-150-${nps.replace('"', '')}`,
      subType: 'Válvula de Compuerta OS&Y (API 600)',
      name: `Válvula Compuerta ${nps} Cl. 150 RF`,
      nps,
      cls: '150',
      standard: 'API 600 / B16.5',
      standardRef: 'API 600 · ASME B16.5 Cl. 150',
      isFieldVerified: nps === '20"' || nps === '14"',
      notes:
        nps === '20"'
          ? 'Brida de entrada/salida (ej. ACV VEN 20" H69 en T-23-04). Cantidad de espárragos indicada es POR CADA CARA BRIDADA.'
          : nps === '14"'
            ? 'Brida de línea principal (ej. ACV VEN 14" F02 en T-23-04). Cantidad indicada es POR CADA CARA BRIDADA.'
            : 'Cantidad de espárragos indicada corresponde a una (1) cara bridada. Verificar alineación antes de apretar para no inducir flexión en el cuerpo.',
    })
  ),
  // Gate Class 300
  ...['4"', '6"', '8"', '10"', '12"'].map((nps) =>
    makeValveSpec({
      id: `vlv_gate_300_${nps.replace(/[^0-9]/g, '')}`,
      code: `VC-300-${nps.replace('"', '')}`,
      subType: 'Válvula de Compuerta OS&Y (API 600)',
      name: `Válvula Compuerta ${nps} Cl. 300 RF`,
      nps,
      cls: '300',
      standard: 'API 600 / B16.5',
      standardRef: 'API 600 · ASME B16.5 Cl. 300',
      notes: 'Cabezal / múltiple de mayor presión. Cantidad indicada por cada cara bridada. Usar SWG 316L/grafito.',
    })
  ),
  // Ball Valve Class 150
  ...['2"', '3"', '4"', '6"', '8"', '10"', '12"'].map((nps) =>
    makeValveSpec({
      id: `vlv_ball_150_${nps.replace(/[^0-9]/g, '')}`,
      code: `VB-150-${nps.replace('"', '')}`,
      subType: 'Válvula de Bola Bridada (API 608 / 6D)',
      name: `Válvula de Bola ${nps} Cl. 150 RF`,
      nps,
      cls: '150',
      standard: 'API 608 / B16.5',
      standardRef: 'API 608 / 6D · ASME B16.5 Cl. 150',
      isFieldVerified: nps === '6"',
      notes:
        nps === '6"'
          ? 'Drenaje / boquilla inferior (ej. ACV DN 150 / 6" en T-23-04). Mantener la válvula abierta durante el montaje para proteger asientos.'
          : 'Por cada cara bridada. Abrir completamente la bola al torquear las bridas de tubería; no confundir con pernos del cuerpo partido.',
    })
  ),
  // Globe Valve Class 150
  ...['2"', '3"', '4"', '6"', '8"'].map((nps) =>
    makeValveSpec({
      id: `vlv_globe_150_${nps.replace(/[^0-9]/g, '')}`,
      code: `VG-150-${nps.replace('"', '')}`,
      subType: 'Válvula Globo Bridada (API 623)',
      name: `Válvula Globo ${nps} Cl. 150 RF`,
      nps,
      cls: '150',
      standard: 'API 623 / B16.5',
      standardRef: 'API 623 · ASME B16.5 Cl. 150',
      notes: 'Verificar flecha de sentido de flujo en el cuerpo antes de ejecutar el torque final. Cantidad por cara bridada.',
    })
  ),
  // Swing Check Class 150
  ...['2"', '3"', '4"', '6"', '8"', '10"', '12"', '16"'].map((nps) =>
    makeValveSpec({
      id: `vlv_check_swing_150_${nps.replace(/[^0-9]/g, '')}`,
      code: `VCH-150-${nps.replace('"', '')}`,
      subType: 'Válvula Check Columpio (BS 1868)',
      name: `Válvula Check Columpio ${nps} Cl. 150 RF`,
      nps,
      cls: '150',
      standard: 'API 594 / B16.5',
      standardRef: 'BS 1868 / API 594 · ASME B16.5 Cl. 150',
      isFieldVerified: nps === '6"' || nps === '4"',
      notes: 'Confirmar libre apertura de la clapeta y sentido de flujo (ej. sumidero T-23-07). Cantidad por cara bridada.',
    })
  ),
  // Wafer Dual-Plate Check API 594 Class 150 (with standard face-to-face)
  ...[
    { nps: '3"', w: 2.88 },
    { nps: '4"', w: 2.88 },
    { nps: '6"', w: 3.88 },
    { nps: '8"', w: 5.0 },
    { nps: '10"', w: 5.75 },
    { nps: '12"', w: 7.12 },
  ].map(({ nps, w }) =>
    makeValveSpec({
      id: `vlv_check_wafer_150_${nps.replace(/[^0-9]/g, '')}`,
      code: `VCHW-150-${nps.replace('"', '')}`,
      subType: 'Válvula Check Wafer (API 594)',
      name: `Válvula Check Wafer ${nps} Cl. 150 (F-F ${w}")`,
      nps,
      cls: '150',
      standard: 'API 594 / B16.5',
      standardRef: 'API 594 · ASME B16.5 Cl. 150',
      insertIn: w,
      isWafer: true,
      notes: `Espárrago pasante largo: incluye ancho del cuerpo wafer (${w}") + 2 empacaduras. Centrar la válvula antes de la Ronda 1 (30%).`,
    })
  ),
  // Butterfly Wafer API 609 Cat. A/B Class 150
  ...[
    { nps: '4"', w: 2.06 },
    { nps: '6"', w: 2.19 },
    { nps: '8"', w: 2.38 },
    { nps: '10"', w: 2.69 },
    { nps: '12"', w: 3.06 },
    { nps: '16"', w: 4.0 },
  ].map(({ nps, w }) =>
    makeValveSpec({
      id: `vlv_bfly_wafer_150_${nps.replace(/[^0-9]/g, '')}`,
      code: `VMW-150-${nps.replace('"', '')}`,
      subType: 'Válvula Mariposa Wafer (API 609)',
      name: `Válvula Mariposa Wafer ${nps} Cl. 150 (F-F ${w}")`,
      nps,
      cls: '150',
      standard: 'API 609 / B16.5',
      standardRef: 'API 609 · ASME B16.5 Cl. 150',
      facing: 'FF',
      gasketId: 'bunan_neoprene',
      maxStress: 28000,
      insertIn: w,
      isWafer: true,
      notes: `Si el cuerpo tiene revestimiento elastomérico integral (resilient-seated), NO colocar empacaduras adicionales; abrir disco ~10° al insertar y verificar giro libre tras apretar.`,
    })
  ),
  // Butterfly Lug API 609 Class 150
  ...['4"', '6"', '8"', '10"', '12"'].map((nps) =>
    makeValveSpec({
      id: `vlv_bfly_lug_150_${nps.replace(/[^0-9]/g, '')}`,
      code: `VML-150-${nps.replace('"', '')}`,
      subType: 'Válvula Mariposa Lug (API 609)',
      name: `Válvula Mariposa Lug ${nps} Cl. 150 (roscada)`,
      nps,
      cls: '150',
      standard: 'API 609 / B16.5',
      standardRef: 'API 609 · ASME B16.5 Cl. 150',
      facing: 'FF',
      gasketId: 'bunan_neoprene',
      maxStress: 28000,
      isLug: true,
      notes: 'Usa tornillos hexagonales o espárragos cortos independientes por cada cara (roscados en las orejas). Verificar que no hagan tope en el fondo del agujero ciego.',
    })
  ),
  // PV Breather Valves API 2000
  ...['4"', '6"', '8"', '10"', '12"'].map((nps) =>
    makeValveSpec({
      id: `vlv_pv_2000_${nps.replace(/[^0-9]/g, '')}`,
      code: `VPV-2000-${nps.replace('"', '')}`,
      subType: 'Válvula Presión y Vacío (API 2000)',
      name: `Válvula P/V (Breather) ${nps} Cl. 150 FF`,
      nps,
      cls: '150',
      standard: 'API 2000 / 650',
      standardRef: 'API 2000 · API 650 §5.8.5',
      facing: 'FF',
      gasketId: 'viton_fkm',
      maxStress: 16000,
      notes: 'Frecuentemente fabricada en aluminio fundido o acero al carbono sobre boquilla de techo FF. Usar arandelas planas y torque moderado para no fracturar la brida.',
    })
  ),
  // PSV Safety Relief Valves API 526 (Inlet Cl. 150 / 300)
  ...[
    { nps: '2"', cls: '150' as const, label: '2"×3" Entrada Cl. 150' },
    { nps: '3"', cls: '150' as const, label: '3"×4" Entrada Cl. 150' },
    { nps: '4"', cls: '300' as const, label: '4"×6" Entrada Cl. 300' },
  ].map((p) =>
    makeValveSpec({
      id: `vlv_psv_${p.cls}_${p.nps.replace(/[^0-9]/g, '')}`,
      code: `PSV-${p.cls}-${p.nps.replace('"', '')}`,
      subType: 'Válvula de Seguridad PSV (API 526)',
      name: `Válvula Seguridad PSV ${p.label} RF`,
      nps: p.nps,
      cls: p.cls,
      standard: 'API 526 / B16.5',
      standardRef: 'API 526 · ASME B16.5',
      notes: 'Brida de entrada (la salida suele ser un tamaño mayor y Cl. 150). Montar estrictamente vertical y sin esfuerzos de tubería.',
    })
  ),
];

const ANCHOR_BOLTS: FlangeAssemblySpec[] = [
  { id: '1', lbl: '1"', dn: 'M24–M27', len: 18 },
  { id: '1-1/8', lbl: '1-1/8"', dn: 'M27–M30', len: 20 },
  { id: '1-1/4', lbl: '1-1/4"', dn: 'M30–M33', len: 24 },
  { id: '1-1/2', lbl: '1-1/2"', dn: 'M36–M39', len: 28 },
  { id: '1-3/4', lbl: '1-3/4"', dn: 'M42–M45', len: 32 },
  { id: '2', lbl: '2"', dn: 'M48–M52', len: 36 },
].map((a) => ({
  id: `anc_${a.id.replace(/[^0-9a-z]/gi, '_')}`,
  code: `PA-650-${a.id}`,
  category: 'anclaje' as const,
  subType: 'Perno de Anclaje (Silla perimetral)',
  name: `Perno de Anclaje ${a.lbl} API 650 §5.12`,
  nominalSize: a.lbl,
  nominalSizeOrder: BOLT_SIZE_MAP[a.id].diameterIn,
  dnLabel: a.dn,
  ratingClass: 'API 650 §5.12',
  facing: 'METAL' as const,
  patternShape: 'circular' as const,
  standard: 'API 650' as const,
  standardRef: 'API 650 §5.12.5 (Ø mín. 1") y Anexo E',
  api653Ref: 'API 653 §4.5 / §10.5',
  flangeOdIn: 120,
  boltCircleIn: 112,
  gasketIdIn: 0,
  gasketOdIn: 0,
  gasketAreaOverrideIn2: 0,
  flangeThicknessIn: 1.5,
  boltCount: 24,
  boltSizeId: a.id,
  stdStudLengthIn: a.len,
  stdStudLengthLabel: `${a.len}" (ref. embebido)`,
  flangeMaxBoltStressPsi: 20000,
  defaultMaterialId: 'F1554-36',
  defaultGasketId: 'metal_none',
  defaultLubricantId: 'hdg_lubed',
  notes: 'API 650 §5.12.9: no requieren pretensado alto de brida; llevar a ajuste firme uniforme (snug-tight) y bloquear con contratuerca o punto de soldadura.',
}));

export const FLANGE_ASSEMBLIES: FlangeAssemblySpec[] = [
  ...SHELL_MANHOLES,
  ...ROOF_MANHOLES,
  ...CLEANOUT_FITTINGS,
  ...B165_CL150_ROWS.map((r) =>
    makeB165Flange(
      r,
      '150',
      'Compatible con boquillas de cuerpo API 650 Tabla 5.8b (NPS 2"–24"). Para empacadura blanda CNA/elastómero, cambiar el tipo de empacadura para evitar aplastamiento.'
    )
  ),
  ...B165_CL300_ROWS.map((r) =>
    makeB165Flange(
      r,
      '300',
      'Servicio de mayor presión / cabezales de bombeo. Utilizar espárragos A193 B7 con tuercas A194 2H y empacadura SWG 316L/grafito.'
    )
  ),
  ...B165_CL600_ROWS.map((r) =>
    makeB165Flange(
      r,
      '600',
      'Incluye resalte RF de 1/4" en longitud estándar del espárrago. Recomendado torquímetro hidráulico calibrado y 4 rondas cruzadas + 2 circulares.'
    )
  ),
  ...B1647_A_CL150,
  ...B1647_B_CL150,
  ...ROOF_ACCESSORIES,
  ...VALVES,
  ...ANCHOR_BOLTS,
];

export const FLANGE_ASSEMBLY_MAP: Record<string, FlangeAssemblySpec> = Object.fromEntries(
  FLANGE_ASSEMBLIES.map((a) => [a.id, a])
);

export const CATEGORY_LABELS: Record<AssemblyCategory | 'all', string> = {
  all: 'Todos',
  manhole_cuerpo: 'Manholes Cuerpo',
  manhole_techo: 'Manholes Techo',
  cleanout: 'Cleanout',
  brida_b165: 'Bridas B16.5',
  brida_b1647: 'Gran Ø B16.47',
  techo_accesorio: 'Techo y Acc.',
  valvula: 'Válvulas',
  anclaje: 'Anclaje',
};

/**
 * Quick presets mapped directly to real equipment in Planta de Distribución Guatire.
 */
export const GUATIRE_FIELD_PRESETS: GuatireBoltingPreset[] = [
  {
    id: 'gt_t2301_mh24',
    tankId: 'T-23-01',
    tag: 'MH-24-N / S',
    label: 'Manhole cuerpo 24" (H=14,64 m · Diésel)',
    assemblyId: 'mh_shell_24_api650',
    materialId: 'A193-B7',
    gasketId: 'cna_125',
    lubricantId: 'nickel_antiseize',
    extraNote: 'Tanque Diésel cónico (Ø 33,53 m). Verificar empacadura nueva CNA 1/8" o grafito antes de prueba hidrostática.',
  },
  {
    id: 'gt_t2304_mh24',
    tankId: 'T-23-04',
    tag: 'MH-01 / MH-02',
    label: 'Manhole circular 24" · 24 espárragos (campo)',
    assemblyId: 'mh_shell_24_guatire_24b',
    boltCountOverride: 24,
    materialId: 'A193-B7',
    gasketId: 'cna_125',
    lubricantId: 'nickel_antiseize',
    extraNote: 'Levantamiento 10/12/2026: reemplazar pernería con corrosión superficial antes del cierre.',
  },
  {
    id: 'gt_t2304_v20',
    tankId: 'T-23-04',
    tag: 'H69 · ACV VEN',
    label: 'Válvula compuerta 20" Cl. 150 WCB',
    assemblyId: 'vlv_gate_150_20',
    materialId: 'A193-B7',
    gasketId: 'swg_graphite',
    lubricantId: 'nickel_antiseize',
    extraNote: 'Línea principal entrada/salida. 20 espárragos 1-1/8" por cara (40 por válvula completa).',
  },
  {
    id: 'gt_t2304_v14',
    tankId: 'T-23-04',
    tag: 'F02 · ACV VEN',
    label: 'Válvula compuerta 14" Cl. 150 WCB',
    assemblyId: 'vlv_gate_150_14',
    materialId: 'A193-B7',
    gasketId: 'swg_graphite',
    lubricantId: 'nickel_antiseize',
    extraNote: 'Línea con bypass auxiliar. 12 espárragos 1" por cara.',
  },
  {
    id: 'gt_t2304_v6',
    tankId: 'T-23-04',
    tag: 'DN150 · ACV',
    label: 'Válvula de bola 6" Cl. 150 (Drenaje)',
    assemblyId: 'vlv_ball_150_6',
    materialId: 'A193-B7',
    gasketId: 'swg_graphite',
    lubricantId: 'nickel_antiseize',
    extraNote: 'Boquilla inferior / descarga agua techo. 8 espárragos 3/4" por cara.',
  },
  {
    id: 'gt_t2307_chk',
    tankId: 'T-23-07',
    tag: 'CHK-SUM-01',
    label: 'Válvula check bridada 6" (Sumidero)',
    assemblyId: 'vlv_check_swing_150_6',
    materialId: 'A193-B7',
    gasketId: 'cna_125',
    lubricantId: 'nickel_antiseize',
    extraNote: 'Verificada en reporte 09/12/2026. Confirmar sentido de flujo y libre giro de clapeta.',
  },
  {
    id: 'gt_t2303_mht',
    tankId: 'T-23-03',
    tag: 'MH-TF-01',
    label: 'Manhole techo flotante 24" (Gasolina)',
    assemblyId: 'mh_roof_24_float',
    materialId: 'A193-B8M-CL1',
    gasketId: 'viton_fkm',
    lubricantId: 'nickel_antiseize',
    extraNote: 'Gasolina: usar Viton® FF y anti-seize de níquel obligatorio en espárragos SS 316.',
  },
  {
    id: 'gt_t2303_pv',
    tankId: 'T-23-02',
    tag: 'PV-01 · 8"',
    label: 'Válvula P/V (Breather) 8" en techo',
    assemblyId: 'vlv_pv_2000_8',
    materialId: 'A307-B',
    gasketId: 'viton_fkm',
    lubricantId: 'nickel_antiseize',
    extraNote: 'Base aluminio/brida FF: usar arandelas planas y torque controlado sin deformar orejas.',
  },
];

export interface RetorqueStage {
  round: number;
  label: string;
  pct: number;
  pattern: string;
  action: string;
  verification: string;
}

export const TIGHTENING_STAGES: RetorqueStage[] = [
  {
    round: 0,
    label: 'Ronda 0 · Asentamiento (Snug)',
    pct: 15,
    pattern: 'Estrella / Cruzado',
    action: 'Apretar a mano hasta asentar y dar un toque inicial de 10–20% (máx. 15–20 ft·lb en pernos ≤ 5/8").',
    verification: 'Medir luz entre caras de brida en 4 puntos (90°) con calibrador de láminas; diferencia máx. 1,5 mm (1/16").',
  },
  {
    round: 1,
    label: 'Ronda 1 · 30%',
    pct: 30,
    pattern: 'Estrella / Cruzado (ASME PCC-1)',
    action: 'Aplicar 30% del torque objetivo final siguiendo la numeración 1 → 2 → 3 → … → N.',
    verification: 'Comprobar que la empacadura comprime de forma paralela y que no haya rotación excesiva ni desplazamiento.',
  },
  {
    round: 2,
    label: 'Ronda 2 · 60%',
    pct: 60,
    pattern: 'Estrella / Cruzado (ASME PCC-1)',
    action: 'Aplicar 60% del torque objetivo final siguiendo la misma secuencia en estrella.',
    verification: 'Verificar paralelismo de caras nuevamente (diferencia ≤ 0,8 mm / 1/32" en bridas B16.5).',
  },
  {
    round: 3,
    label: 'Ronda 3 · 100%',
    pct: 100,
    pattern: 'Estrella / Cruzado (ASME PCC-1)',
    action: 'Aplicar 100% del torque objetivo final en secuencia cruzada hasta el disparo limpio del torquímetro.',
    verification: 'Marcar cada tuerca y espárrago con marcador industrial (línea testigo) al completar la ronda.',
  },
  {
    round: 4,
    label: 'Ronda 4 · 100% Circular',
    pct: 100,
    pattern: 'Rotacional (1 vuelta horaria o más)',
    action: 'Recorrer todos los pernos uno a uno en sentido horario al 100% del torque objetivo.',
    verification: 'Repetir vueltas circulares completas hasta que ninguna tuerca gire (elimina pérdida por interacción elástica / crosstalk).',
  },
];

export interface AlignmentToleranceRow {
  check: string;
  reference: string;
  limit: string;
  fieldAction: string;
}

export const PCC1_ALIGNMENT_TOLERANCES: AlignmentToleranceRow[] = [
  {
    check: 'Desalineación axial (separación paralela)',
    reference: 'ASME PCC-1 App. E · Tabla E-1',
    limit: '≤ 1/16" (1,6 mm) de diferencia entre caras (≤ 1/8" con empacadura blanda antes de apretar)',
    fieldAction: 'Nunca usar los espárragos para halar y juntar una tubería desalineada; corregir soportes o ajuste mecánico.',
  },
  {
    check: 'Paralelismo (apertura en cuña)',
    reference: 'ASME PCC-1 App. E',
    limit: '≤ 1/32" (0,8 mm) entre puntos opuestos (180°) del diámetro de la empacadura',
    fieldAction: 'Verificar con calibrador de láminas en las 4 posiciones (12h, 3h, 6h, 9h) antes y durante el apriete.',
  },
  {
    check: 'Desalineación lateral (ejes radiales)',
    reference: 'ASME PCC-1 App. E',
    limit: '≤ 1/8" (3,2 mm); todos los espárragos deben entrar a mano sin golpear',
    fieldAction: 'Si un espárrago se atora o entra inclinado, realinear la válvula/tubería; prohibido golpear con mandarria.',
  },
  {
    check: 'Desfase rotacional de agujeros',
    reference: 'ASME PCC-1 App. E / API 650 §5.7.5',
    limit: '≤ 1/8" (3,2 mm); los agujeros deben quedar a horcajadas del eje vertical',
    fieldAction: 'Usar pines de alineación (spud wrenches) antes de insertar los espárragos definitivos.',
  },
  {
    check: 'Planitud de cara / daño radial',
    reference: 'ASME PCC-1 App. D / API 653 §6.4',
    limit: 'Cero rayaduras o picaduras radiales que crucen > 50% del ancho de la empacadura',
    fieldAction: 'Limpiar solo con cepillo de alambre (evitar esmeril). Si el daño es profundo, maquinar o usar empacadura conforme (ePTFE/grafito).',
  },
  {
    check: 'Proyección de rosca fuera de la tuerca',
    reference: 'ASME B16.5 / ASME PCC-1 §9.2',
    limit: 'Mínimo a ras (sin roscas vacías); recomendado 2 a 3 hilos sobresaliendo por lado (1/4"–3/8")',
    fieldAction: 'Reemplazar cualquier espárrago corto donde la tuerca no enganche el 100% de sus hilos.',
  },
];

export interface TorqueToolAccuracyRow {
  tool: string;
  accuracy: string;
  bestUse: string;
  calibrationNote: string;
}

export const TORQUE_TOOL_ACCURACY: TorqueToolAccuracyRow[] = [
  {
    tool: 'Llave torquímetro manual (click / dial)',
    accuracy: '± 3% a ± 4%',
    bestUse: 'Pernos 3/8" a 1-1/8" (manholes, boquillas hasta 16" Cl. 150, válvulas pequeñas/medianas).',
    calibrationNote: 'Usar entre el 20% y 100% de su escala. Certificado vigente ≤ 12 meses o 5.000 ciclos; descargar el resorte al mínimo al guardar.',
  },
  {
    tool: 'Multiplicador de torque manual',
    accuracy: '± 5% a ± 10%',
    bestUse: 'Pernos 1" a 1-1/2" donde el espacio impide usar palanca larga.',
    calibrationNote: 'Siempre aplicar la relación real verificada (no solo nominal) y apoyar el brazo de reacción sobre un punto sólido.',
  },
  {
    tool: 'Llave torquímetro hidráulica (cuadrante / cassette)',
    accuracy: '± 3%',
    bestUse: 'Pernos ≥ 1-1/4", bridas Cl. 300/600, B16.47 (26"–48"), cleanout 36×48 / 48×48.',
    calibrationNote: 'Verificar tabla presión (PSI/bar) vs. torque del fabricante de la herramienta y manómetro calibrado. Revisar dedos/puntos de pellizco.',
  },
  {
    tool: 'Tensionador hidráulico de espárragos',
    accuracy: '± 5% a ± 10%',
    bestUse: 'Pernos grandes ≥ 1-1/2" críticos donde se requiere eliminar torsión y fricción.',
    calibrationNote: 'Requiere longitud extra de espárrago (~1×D libre). Aplicar factor de transferencia de carga (load transfer loss) al bajar presión.',
  },
  {
    tool: 'Llave de impacto neumática/eléctrica (NO calibrada)',
    accuracy: '± 25% a ± 50%',
    bestUse: 'SOLO desmontaje (aflojado) con permiso en frío; PROHIBIDA para torque final.',
    calibrationNote: 'Nunca usar pistola de impacto para apretar bridas, manholes ni válvulas (genera aplastamiento, fugas y rotura).',
  },
];
