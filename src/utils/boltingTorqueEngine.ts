import {
  BOLT_MATERIAL_MAP,
  BOLT_SIZE_MAP,
  BoltMaterialSpec,
  BoltSizeSpec,
  FLANGE_ASSEMBLY_MAP,
  FlangeAssemblySpec,
  GASKET_MAP,
  GasketSpec,
  LUBRICANT_MAP,
  LubricantSpec,
  PatternShape,
  getMaterialYieldPsi,
} from '../data/boltingTorqueData';
import { TankId } from '../data/activitiesData';

export type TorqueUnit = 'ft-lb' | 'N-m' | 'kgf-m';
export type StressMode = 'auto_pcc1' | 'yield_pct' | 'target_psi';
export type SequenceMode = 'crisscross' | 'circular' | 'disassembly';

export type InsertAddonType = 'none' | 'wafer_custom' | 'spectacle_blind' | 'spacer_ring';

export interface TorqueCalculationInput {
  assemblyId: string;
  boltSizeId: string;
  boltCount: number;
  materialId: string;
  gasketId: string;
  lubricantId: string;
  useCustomK: boolean;
  customK: number;
  stressMode: StressMode;
  manualYieldPct: number;
  manualTargetPsi: number;
  includeHardenedWashers: boolean;
  insertAddon: InsertAddonType;
  customInsertThicknessIn: number;
  customFlangeThicknessIn: number | null;
}

export interface TorqueValues {
  ftLb: number;
  nM: number;
  kgfM: number;
}

export interface TorqueRoundResult {
  round: number;
  label: string;
  pct: number;
  pattern: string;
  torque: TorqueValues;
}

export interface TorqueAlert {
  level: 'info' | 'warning' | 'danger';
  title: string;
  detail: string;
}

export interface StudLengthResult {
  minRequiredIn: number;
  recommendedIn: number;
  recommendedLabel: string;
  recommendedMm: number;
  washerAllowanceIn: number;
  insertAllowanceIn: number;
  extraGasketCount: number;
  formulaText: string;
}

export interface TorqueCalculationResult {
  assembly: FlangeAssemblySpec;
  bolt: BoltSizeSpec;
  material: BoltMaterialSpec;
  gasket: GasketSpec;
  lubricant: LubricantSpec;
  effectiveK: number;
  boltCount: number;
  materialYieldPsi: number;
  /** ASME PCC-1 App. O computed bounds (psi in bolt) */
  sbMinBoltPsi: number;
  sbMaxBoltPsi: number;
  sbGasketMinPsi: number;
  sbGasketOptPsi: number;
  sbGasketMaxPsi: number;
  sbFlangeMaxPsi: number;
  /** Selected / active bolt stress (psi) */
  selectedBoltStressPsi: number;
  selectedYieldPct: number;
  governingFactor: string;
  /** Resulting clamp force & gasket stress */
  preloadPerBoltLbf: number;
  preloadPerBoltKn: number;
  totalClampLoadLbf: number;
  totalClampLoadKn: number;
  gasketAreaIn2: number;
  resultingGasketStressPsi: number;
  resultingGasketStressMpa: number;
  gasketUtilizationPct: number;
  /** Target final torque */
  finalTorque: TorqueValues;
  torqueRangeLow: TorqueValues;
  torqueRangeHigh: TorqueValues;
  rounds: TorqueRoundResult[];
  studLength: StudLengthResult;
  alerts: TorqueAlert[];
}

export interface BoltPoint {
  /** Physical 1-based position (1 = first hole clockwise past 12 o'clock) */
  position: number;
  /** Step number in the active sequence (1 = tighten/loosen first) */
  step: number;
  /** Normalized coordinates inside SVG viewBox (center = 0,0, radius = 1) */
  x: number;
  y: number;
  /** Angle in degrees clockwise from 12 o'clock (0–360) */
  angleDeg: number;
  clockLabel: string;
}

export interface SavedTorqueLogRecord {
  id: string;
  createdAtIso: string;
  dateYmd: string;
  tankId: TankId;
  equipmentTag: string;
  otCode: string;
  assemblyId: string;
  assemblyName: string;
  boltSummary: string;
  wrenchAfLabel: string;
  materialCode: string;
  gasketName: string;
  lubricantShort: string;
  kFactor: number;
  finalTorqueFtLb: number;
  finalTorqueNm: number;
  finalTorqueKgfM: number;
  selectedYieldPct: number;
  governingFactor: string;
  studLengthLabel: string;
  wrenchSerial: string;
  wrenchCalDue: string;
  technician: string;
  inspector: string;
  retorqueStatus: 'Pendiente retorque' | 'Retorqueado 24 h' | 'No requiere retorque';
  notes: string;
  inputSnapshot: TorqueCalculationInput;
}

export const TORQUE_LOGS_STORAGE_KEY = 'sgm_api653_bolting_torque_logs_v1';

const FT_LB_TO_NM = 1.35581795;
const NM_TO_KGFM = 1 / 9.80665;
const LBF_TO_KN = 0.0044482216;
const PSI_TO_MPA = 0.006894757;

export function toTorqueValues(ftLb: number): TorqueValues {
  const safe = Math.max(0, Number.isFinite(ftLb) ? ftLb : 0);
  const nM = safe * FT_LB_TO_NM;
  return {
    ftLb: safe,
    nM,
    kgfM: nM * NM_TO_KGFM,
  };
}

export function formatTorqueNum(val: number, decimals = 0): string {
  if (!Number.isFinite(val)) return '0';
  return new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

export function formatTorqueByUnit(tv: TorqueValues, unit: TorqueUnit): string {
  if (unit === 'N-m') {
    const dec = tv.nM < 20 ? 1 : 0;
    return `${formatTorqueNum(tv.nM, dec)} N·m`;
  }
  if (unit === 'kgf-m') {
    const dec = tv.kgfM < 15 ? 1 : 1;
    return `${formatTorqueNum(tv.kgfM, dec)} kgf·m`;
  }
  const dec = tv.ftLb < 20 ? 1 : 0;
  return `${formatTorqueNum(tv.ftLb, dec)} ft·lb`;
}

export function formatQuarterInchLabel(inches: number): string {
  const rounded = Math.ceil(inches * 4 - 1e-6) / 4;
  const whole = Math.floor(rounded);
  const rem = Math.round((rounded - whole) * 4);
  if (rem === 0) return `${whole}"`;
  if (rem === 2) return whole > 0 ? `${whole}-1/2"` : '1/2"';
  return whole > 0 ? `${whole}-${rem}/4"` : `${rem}/4"`;
}

export function createDefaultTorqueInput(assemblyId = 'mh_shell_24_api650'): TorqueCalculationInput {
  const asm = FLANGE_ASSEMBLY_MAP[assemblyId] ?? FLANGE_ASSEMBLY_MAP['mh_shell_24_api650'];
  const mat = BOLT_MATERIAL_MAP[asm.defaultMaterialId] ?? BOLT_MATERIAL_MAP['A193-B7'];
  const lub = LUBRICANT_MAP[asm.defaultLubricantId] ?? LUBRICANT_MAP['nickel_antiseize'];
  return {
    assemblyId: asm.id,
    boltSizeId: asm.boltSizeId,
    boltCount: asm.boltCount,
    materialId: asm.defaultMaterialId,
    gasketId: asm.defaultGasketId,
    lubricantId: asm.defaultLubricantId,
    useCustomK: false,
    customK: lub.kFactor,
    stressMode: 'auto_pcc1',
    manualYieldPct: mat.defaultTargetYieldPct,
    manualTargetPsi: Math.round((mat.yieldPsiBase * mat.defaultTargetYieldPct) / 100),
    includeHardenedWashers: false,
    insertAddon: 'none',
    customInsertThicknessIn: 0.5,
    customFlangeThicknessIn: null,
  };
}

export function computeGasketAreaIn2(
  assembly: FlangeAssemblySpec,
  gasket: GasketSpec,
  bolt: BoltSizeSpec,
  boltCount: number
): number {
  if (gasket.id === 'metal_none' || assembly.facing === 'METAL') return 0;
  if (typeof assembly.gasketAreaOverrideIn2 === 'number' && assembly.gasketAreaOverrideIn2 > 0) {
    return assembly.gasketAreaOverrideIn2;
  }
  let gId = assembly.gasketIdIn;
  let gOd = assembly.gasketOdIn;

  // For full-face gaskets on circular assemblies where gasketOd wasn't already expanded
  if (assembly.facing === 'FF' && gOd < assembly.flangeOdIn * 0.96) {
    gOd = assembly.flangeOdIn;
  }

  // For spiral wound on ASME B16.5/B16.47, use ASME B16.20 nominal winding radial width
  // (the metallic/graphite winding sits narrower than the full raised face OD).
  if (gasket.family === 'Espirometálica' && assembly.facing === 'RF') {
    const radialSpan = Math.max(0.2, (gOd - gId) / 2);
    const sz = assembly.nominalSizeOrder;
    let b1620Width = 0.75;
    if (sz <= 0.75) b1620Width = 0.25;
    else if (sz <= 1.25) b1620Width = 0.31;
    else if (sz <= 2) b1620Width = 0.34;
    else if (sz <= 3) b1620Width = 0.375;
    else if (sz <= 4) b1620Width = 0.44;
    else if (sz <= 6) b1620Width = 0.53;
    else if (sz <= 10) b1620Width = 0.59;
    else if (sz <= 14) b1620Width = 0.66;
    else if (sz <= 20) b1620Width = 0.75;
    else b1620Width = 0.94;
    gOd = gId + Math.min(radialSpan, b1620Width) * 2;
  }

  // For RTJ, narrow pitch-ring seating contact band (~1/8" to 3/16" effective width)
  if (gasket.family === 'Metálica') {
    const pitchDia = (gId + gOd) / 2;
    return Math.PI * pitchDia * 0.16;
  }

  let area = (Math.PI / 4) * Math.max(0.1, gOd * gOd - gId * gId);

  // Subtract bolt holes if gasket spans past the bolt circle (full-face)
  if (gOd > assembly.boltCircleIn) {
    const holeArea = boltCount * (Math.PI / 4) * Math.pow(bolt.stdHoleIn, 2);
    area = Math.max(0.5, area - holeArea);
  }
  return area;
}

function defaultSpectacleBlindThicknessIn(order: number, ratingClass: string): number {
  const is300 = ratingClass.includes('300');
  const is600 = ratingClass.includes('600');
  if (is600) {
    if (order <= 2) return 0.375;
    if (order <= 6) return 0.75;
    if (order <= 12) return 1.25;
    return 1.875;
  }
  if (is300) {
    if (order <= 2) return 0.25;
    if (order <= 6) return 0.5;
    if (order <= 12) return 0.875;
    return 1.375;
  }
  if (order <= 2) return 0.25;
  if (order <= 6) return 0.375;
  if (order <= 10) return 0.5;
  if (order <= 16) return 0.75;
  return 1.0;
}

export function computeStudLength(
  assembly: FlangeAssemblySpec,
  bolt: BoltSizeSpec,
  gasket: GasketSpec,
  input: TorqueCalculationInput
): StudLengthResult {
  const tf = input.customFlangeThicknessIn ?? assembly.flangeThicknessIn;
  const washerAllowanceIn = input.includeHardenedWashers
    ? (assembly.isLug ? 1 : 2) * bolt.washerThicknessIn
    : 0;

  let insertAllowanceIn = 0;
  let extraGasketCount = 0;
  if (input.insertAddon === 'spectacle_blind') {
    insertAllowanceIn = defaultSpectacleBlindThicknessIn(
      assembly.nominalSizeOrder,
      assembly.ratingClass
    );
    extraGasketCount = 1;
  } else if (input.insertAddon === 'wafer_custom' || input.insertAddon === 'spacer_ring') {
    insertAllowanceIn = Math.max(0, Number.isFinite(input.customInsertThicknessIn) ? input.customInsertThicknessIn : 0);
    extraGasketCount = 1;
  }

  // If no custom override and no addons, use the exact ASME/API standard length
  const isUnmodified =
    input.customFlangeThicknessIn === null &&
    input.boltSizeId === assembly.boltSizeId &&
    !input.includeHardenedWashers &&
    input.insertAddon === 'none';

  if (isUnmodified) {
    const rec = assembly.stdStudLengthIn;
    return {
      minRequiredIn: Number((rec - 0.12).toFixed(2)),
      recommendedIn: rec,
      recommendedLabel: assembly.stdStudLengthLabel,
      recommendedMm: Math.round(rec * 25.4),
      washerAllowanceIn: 0,
      insertAllowanceIn: assembly.insertFaceToFaceIn ?? 0,
      extraGasketCount: assembly.isWafer ? 1 : 0,
      formulaText: assembly.isLug
        ? `Longitud roscada por cara (Lug): t_f (${tf.toFixed(2)}") + t_g + rosca en oreja ≈ ${assembly.stdStudLengthLabel}`
        : `Longitud estándar normativa (1er hilo a 1er hilo, sin puntas): ${assembly.stdStudLengthLabel}`,
    };
  }

  if (assembly.category === 'anclaje') {
    const rec = assembly.stdStudLengthIn;
    return {
      minRequiredIn: rec,
      recommendedIn: rec,
      recommendedLabel: `${rec}" (embebido ref.)`,
      recommendedMm: Math.round(rec * 25.4),
      washerAllowanceIn,
      insertAllowanceIn: 0,
      extraGasketCount: 0,
      formulaText: `Según plano de fundación del tanque (API 650 §5.12); proyección libre ≥ 2 tuercas + placa silla.`,
    };
  }

  const baseInsert = assembly.insertFaceToFaceIn ?? 0;
  const totalGaskets = (assembly.isWafer ? 2 : 1) + extraGasketCount;
  const gasketStack = totalGaskets * gasket.thicknessIn;

  let minRequiredIn: number;
  if (assembly.isLug) {
    minRequiredIn = tf + gasketStack + washerAllowanceIn + insertAllowanceIn + bolt.diameterIn * 1.1;
  } else {
    // ASME B16.5 Appendix C style: 2*tf + 2*h_nut + gaskets + washers + inserts + flatness/tol (0.25*D)
    const tol = Math.max(0.18, bolt.diameterIn * 0.25);
    minRequiredIn = 2 * tf + 2 * bolt.heavyHexNutHeightIn + gasketStack + washerAllowanceIn + baseInsert + insertAllowanceIn + tol;
  }

  const recommendedIn = Math.ceil(minRequiredIn * 4 - 1e-6) / 4;
  return {
    minRequiredIn: Number(minRequiredIn.toFixed(2)),
    recommendedIn,
    recommendedLabel: formatQuarterInchLabel(recommendedIn),
    recommendedMm: Math.round(recommendedIn * 25.4),
    washerAllowanceIn,
    insertAllowanceIn: baseInsert + insertAllowanceIn,
    extraGasketCount,
    formulaText: assembly.isLug
      ? `t_f (${tf.toFixed(2)}") + ${totalGaskets}×t_g (${gasketStack.toFixed(2)}") + arand. (${washerAllowanceIn.toFixed(2)}") + enganche (${(bolt.diameterIn * 1.1).toFixed(2)}")`
      : `2×t_f (${(2 * tf).toFixed(2)}") + 2×h_tuerca (${(2 * bolt.heavyHexNutHeightIn).toFixed(2)}") + ${totalGaskets}×t_g (${gasketStack.toFixed(2)}")${washerAllowanceIn > 0 ? ` + 2×F436 (${washerAllowanceIn.toFixed(2)}")` : ''}${baseInsert + insertAllowanceIn > 0 ? ` + inserto (${(baseInsert + insertAllowanceIn).toFixed(2)}")` : ''} + tol.`,
  };
}

/**
 * Core torque calculation engine following ASME PCC-1-2022 Appendix O + Short-Form T = K·D·F/12.
 */
export function computeBoltTorque(input: TorqueCalculationInput): TorqueCalculationResult {
  const assembly =
    FLANGE_ASSEMBLY_MAP[input.assemblyId] ?? FLANGE_ASSEMBLY_MAP['mh_shell_24_api650'];
  const bolt = BOLT_SIZE_MAP[input.boltSizeId] ?? BOLT_SIZE_MAP[assembly.boltSizeId];
  const material = BOLT_MATERIAL_MAP[input.materialId] ?? BOLT_MATERIAL_MAP[assembly.defaultMaterialId];
  const gasket = GASKET_MAP[input.gasketId] ?? GASKET_MAP[assembly.defaultGasketId];
  const lubricant = LUBRICANT_MAP[input.lubricantId] ?? LUBRICANT_MAP[assembly.defaultLubricantId];

  const boltCount = Math.max(4, Math.min(80, Math.round(Number(input.boltCount) || assembly.boltCount)));
  const effectiveK = input.useCustomK
    ? Math.max(0.08, Math.min(0.4, Number(input.customK) || lubricant.kFactor))
    : lubricant.kFactor;

  const materialYieldPsi = getMaterialYieldPsi(material.id, bolt.diameterIn);
  const totalBoltAreaIn2 = boltCount * bolt.tensileAreaIn2;
  const gasketAreaIn2 = computeGasketAreaIn2(assembly, gasket, bolt, boltCount);

  // ASME PCC-1 Appendix O bolt stress limits
  const minYieldRatio =
    gasket.family === 'Espirometálica' || gasket.family === 'Metálica' ? 0.3 : 0.2;
  const sbMinBoltPsi = Math.round(materialYieldPsi * minYieldRatio);
  const sbMaxBoltPsi = Math.round((materialYieldPsi * material.maxPermissibleYieldPct) / 100);
  const sbDefaultBoltPsi = Math.round((materialYieldPsi * material.defaultTargetYieldPct) / 100);
  const sbFlangeMaxPsi = assembly.flangeMaxBoltStressPsi;

  let sbGasketMinPsi = 0;
  let sbGasketOptPsi = sbDefaultBoltPsi;
  let sbGasketMaxPsi = Number.POSITIVE_INFINITY;

  if (gasketAreaIn2 > 0) {
    sbGasketMinPsi = (gasket.sgMinSeatingPsi * gasketAreaIn2) / totalBoltAreaIn2;
    sbGasketOptPsi = (gasket.sgOptPsi * gasketAreaIn2) / totalBoltAreaIn2;
    sbGasketMaxPsi = (gasket.sgMaxCrushPsi * gasketAreaIn2) / totalBoltAreaIn2;
  }

  let selectedBoltStressPsi = sbDefaultBoltPsi;
  let governingFactor = `Esfuerzo nominal del material (${material.defaultTargetYieldPct}% Sy)`;

  if (input.stressMode === 'yield_pct') {
    const pct = Math.max(10, Math.min(75, Number(input.manualYieldPct) || material.defaultTargetYieldPct));
    selectedBoltStressPsi = (materialYieldPsi * pct) / 100;
    governingFactor = `Modo manual: ${pct.toFixed(0)}% de fluencia (Sy = ${formatTorqueNum(materialYieldPsi)} psi)`;
  } else if (input.stressMode === 'target_psi') {
    selectedBoltStressPsi = Math.max(3000, Math.min(materialYieldPsi * 0.8, Number(input.manualTargetPsi) || sbDefaultBoltPsi));
    governingFactor = `Modo manual: esfuerzo objetivo ${formatTorqueNum(selectedBoltStressPsi)} psi`;
  } else {
    // Auto ASME PCC-1 Appendix O
    if (gasketAreaIn2 === 0 || assembly.category === 'anclaje') {
      selectedBoltStressPsi = Math.min(sbDefaultBoltPsi, sbFlangeMaxPsi);
      governingFactor =
        assembly.category === 'anclaje'
          ? 'Ajuste firme estructural API 650 §5.12 (snug-tight + contratuerca)'
          : `Esfuerzo nominal ${material.defaultTargetYieldPct}% Sy (contacto metálico)`;
    } else {
      // Pick the smallest upper cap among material default/max, flange rigidity, and gasket crush
      const upperCap = Math.min(sbMaxBoltPsi, sbFlangeMaxPsi, sbGasketMaxPsi);
      const preferred = Math.min(sbDefaultBoltPsi, sbGasketOptPsi);

      // Ensure at least gasket seating min if possible without crushing or exceeding upperCap
      let candidate = Math.max(preferred, sbGasketMinPsi);
      candidate = Math.min(candidate, upperCap);

      // Guard against ultra-tiny unreliable bolt stress only if gasket allows it
      if (candidate < sbMinBoltPsi && sbGasketMaxPsi >= sbMinBoltPsi) {
        candidate = Math.min(sbMinBoltPsi, upperCap);
      }

      selectedBoltStressPsi = Math.max(2500, candidate);

      if (Math.abs(selectedBoltStressPsi - sbGasketMaxPsi) < 10) {
        governingFactor = `Limitado por aplastamiento de empacadura (${gasket.shortName})`;
      } else if (Math.abs(selectedBoltStressPsi - sbGasketOptPsi) < 10 || selectedBoltStressPsi < sbDefaultBoltPsi * 0.98) {
        if (Math.abs(selectedBoltStressPsi - sbFlangeMaxPsi) < 10) {
          governingFactor = `Limitado por rigidez de brida / tapa (${assembly.ratingClass})`;
        } else if (Math.abs(selectedBoltStressPsi - sbGasketMinPsi) < 10 && sbGasketMinPsi > preferred) {
          governingFactor = `Limitado por sellado mínimo de empacadura (Sg min)`;
        } else if (Math.abs(selectedBoltStressPsi - sbMaxBoltPsi) < 10) {
          governingFactor = `Limitado por fluencia máxima admisible del perno (${material.maxPermissibleYieldPct}% Sy)`;
        } else {
          governingFactor = `Equilibrio óptimo de sellado de empacadura (${formatTorqueNum(gasket.sgOptPsi)} psi)`;
        }
      } else if (Math.abs(selectedBoltStressPsi - sbFlangeMaxPsi) < 10) {
        governingFactor = `Limitado por rigidez de brida / tapa (${assembly.ratingClass})`;
      } else {
        governingFactor = `Objetivo estándar ASME PCC-1 (${material.defaultTargetYieldPct}% Sy)`;
      }
    }
  }

  const selectedYieldPct = (selectedBoltStressPsi / materialYieldPsi) * 100;
  const preloadPerBoltLbf = selectedBoltStressPsi * bolt.tensileAreaIn2;
  const preloadPerBoltKn = preloadPerBoltLbf * LBF_TO_KN;
  const totalClampLoadLbf = preloadPerBoltLbf * boltCount;
  const totalClampLoadKn = totalClampLoadLbf * LBF_TO_KN;

  const resultingGasketStressPsi = gasketAreaIn2 > 0 ? totalClampLoadLbf / gasketAreaIn2 : 0;
  const resultingGasketStressMpa = resultingGasketStressPsi * PSI_TO_MPA;
  const gasketUtilizationPct =
    gasketAreaIn2 > 0 && gasket.sgMaxCrushPsi < 500000
      ? (resultingGasketStressPsi / gasket.sgMaxCrushPsi) * 100
      : 0;

  // Short-form torque equation: T (ft-lb) = K * D (in) * F (lbf) / 12
  const finalFtLb = (effectiveK * bolt.diameterIn * preloadPerBoltLbf) / 12;
  const finalTorque = toTorqueValues(finalFtLb);
  const scatter = input.useCustomK ? 0.15 : lubricant.scatterPct / 100;
  const torqueRangeLow = toTorqueValues(finalFtLb * (1 - scatter * 0.5));
  const torqueRangeHigh = toTorqueValues(finalFtLb * (1 + scatter * 0.5));

  const snugFtLb =
    bolt.diameterIn <= 0.625 ? Math.min(20, finalFtLb * 0.15) : finalFtLb * 0.15;

  const rounds: TorqueRoundResult[] = [
    {
      round: 0,
      label: 'Ronda 0 · Asentamiento',
      pct: 15,
      pattern: 'Cruzado (manual)',
      torque: toTorqueValues(snugFtLb),
    },
    {
      round: 1,
      label: 'Ronda 1 · 30%',
      pct: 30,
      pattern: 'Estrella / Cruzado',
      torque: toTorqueValues(finalFtLb * 0.3),
    },
    {
      round: 2,
      label: 'Ronda 2 · 60%',
      pct: 60,
      pattern: 'Estrella / Cruzado',
      torque: toTorqueValues(finalFtLb * 0.6),
    },
    {
      round: 3,
      label: 'Ronda 3 · 100%',
      pct: 100,
      pattern: 'Estrella / Cruzado',
      torque: finalTorque,
    },
    {
      round: 4,
      label: 'Ronda 4 · 100% Circular',
      pct: 100,
      pattern: 'Rotacional (1+ vuelta)',
      torque: finalTorque,
    },
  ];

  // Engineering safety alerts
  const alerts: TorqueAlert[] = [];

  if (selectedYieldPct > material.maxPermissibleYieldPct) {
    alerts.push({
      level: 'danger',
      title: 'Riesgo de fluencia permanente del espárrago',
      detail: `El esfuerzo seleccionado (${selectedYieldPct.toFixed(1)}% Sy) supera el máximo admisible de ${material.maxPermissibleYieldPct}% Sy para ${material.code}. Reduzca el torque o aumente el grado del material.`,
    });
  }

  if (gasketAreaIn2 > 0 && resultingGasketStressPsi > gasket.sgMaxCrushPsi * 1.02) {
    alerts.push({
      level: 'danger',
      title: 'Aplastamiento / extrusión de empacadura',
      detail: `El esfuerzo en la empacadura (${formatTorqueNum(resultingGasketStressPsi)} psi) excede el límite máximo de ${formatTorqueNum(gasket.sgMaxCrushPsi)} psi para ${gasket.shortName}. Use modo automático ASME PCC-1 o reduzca el torque.`,
    });
  } else if (gasketAreaIn2 > 0 && resultingGasketStressPsi < gasket.sgMinSeatingPsi * 0.95) {
    alerts.push({
      level: 'warning',
      title: 'Carga por debajo del sellado mínimo de la empacadura',
      detail: `Se alcanzan ${formatTorqueNum(resultingGasketStressPsi)} psi frente a ${formatTorqueNum(gasket.sgMinSeatingPsi)} psi mínimos para ${gasket.shortName}. Considere cambiar a una empacadura de menor carga (ej. CNA, grafito o Kammprofile) o a espárragos B7.`,
    });
  }

  if (selectedBoltStressPsi > sbFlangeMaxPsi * 1.05) {
    alerts.push({
      level: 'warning',
      title: 'Riesgo de deformación o rotación de brida / tapa',
      detail: `El esfuerzo en perno (${formatTorqueNum(selectedBoltStressPsi)} psi) supera el límite recomendado de ${formatTorqueNum(sbFlangeMaxPsi)} psi para ${assembly.name}.`,
    });
  }

  if (!gasket.compatibleFacings.includes(assembly.facing) && assembly.facing !== 'METAL') {
    alerts.push({
      level: 'warning',
      title: `Compatibilidad de cara (${assembly.facing}) y empacadura`,
      detail: `${gasket.shortName} está diseñada para caras ${gasket.compatibleFacings.join('/')}, mientras que ${assembly.name} es cara ${assembly.facing}. Verifique el tipo de junta.`,
    });
  }

  if (lubricant.id === 'dry_corroded' || lubricant.id === 'dry_clean') {
    alerts.push({
      level: 'warning',
      title: 'Falta de lubricación controlada',
      detail: `${lubricant.name} produce alta dispersión (±${lubricant.scatterPct}%). API 653 / ASME PCC-1 recomiendan limpiar o reemplazar y aplicar anti-seize de níquel (K=0.15) o pasta MoS₂ (K=0.13) en roscas y cara de apoyo de la tuerca.`,
    });
  }

  if (material.gallingRisk === 'Alto' && (lubricant.id === 'dry_clean' || lubricant.id === 'dry_corroded' || lubricant.id === 'machine_oil')) {
    alerts.push({
      level: 'danger',
      title: 'Alto riesgo de gripado (galling) en acero inoxidable',
      detail: `${material.code} requiere obligatoriamente anti-seize de níquel o pasta MoS₂/PTFE y velocidad de apriete lenta.`,
    });
  }

  if (gasket.id === 'bunan_neoprene' && (assembly.category === 'manhole_cuerpo' || assembly.category === 'manhole_techo' || assembly.category === 'techo_accesorio')) {
    alerts.push({
      level: 'info',
      title: 'Compatibilidad de elastómero con combustible',
      detail: 'En tanques de gasolina (T-23-03/04) use Viton® (FKM) en lugar de neopreno. En manholes de cuerpo con carga hidrostática alta (14,6 m) se prefiere CNA 1/8" o grafito flexible.',
    });
  }

  const studLength = computeStudLength(assembly, bolt, gasket, input);

  return {
    assembly,
    bolt,
    material,
    gasket,
    lubricant,
    effectiveK,
    boltCount,
    materialYieldPsi,
    sbMinBoltPsi,
    sbMaxBoltPsi,
    sbGasketMinPsi,
    sbGasketOptPsi,
    sbGasketMaxPsi,
    sbFlangeMaxPsi,
    selectedBoltStressPsi,
    selectedYieldPct,
    governingFactor,
    preloadPerBoltLbf,
    preloadPerBoltKn,
    totalClampLoadLbf,
    totalClampLoadKn,
    gasketAreaIn2,
    resultingGasketStressPsi,
    resultingGasketStressMpa,
    gasketUtilizationPct,
    finalTorque,
    torqueRangeLow,
    torqueRangeHigh,
    rounds,
    studLength,
    alerts,
  };
}

function degToClock(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  const totalMinutes = Math.round((norm / 360) * 12 * 60) % (12 * 60);
  let hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  if (hour === 0) hour = 12;
  return `${hour}:${String(minute).padStart(2, '0')}`;
}

/**
 * Generates an ASME PCC-1-2022 Appendix F legacy/crisscross tightening order
 * (mapping stepIndex -> physical 0-based position).
 * Works cleanly for every even N >= 4 (including 4, 8, 12, 16, 20, 22, 24, 28, 32, 36, 40, 42, 44, 48, 52).
 */
export function buildCrisscrossOrder(n: number): number[] {
  if (n <= 4) {
    return [0, 2, 1, 3].slice(0, n);
  }
  if (n % 2 !== 0) {
    // Fallback for odd user override
    const out: number[] = [];
    const used = new Set<number>();
    const stride = Math.max(2, Math.floor(n / 2));
    let cur = 0;
    while (out.length < n) {
      while (used.has(cur)) cur = (cur + 1) % n;
      used.add(cur);
      out.push(cur);
      cur = (cur + stride) % n;
    }
    return out;
  }

  const half = n / 2;
  // Choose a step across the first semicircle using a bit-reversal / van der Corput ordering
  // so every consecutive opposite pair bisects the largest remaining angular gap.
  const semiIndices: number[] = [0];
  const usedSemi = new Set<number>([0]);

  while (semiIndices.length < half) {
    let bestIdx = -1;
    let bestMinDist = -1;
    for (let cand = 0; cand < half; cand++) {
      if (usedSemi.has(cand)) continue;
      // Circular distance on the full circle including already placed bolts and their opposites
      let minDist = Infinity;
      for (const s of semiIndices) {
        const d1 = Math.abs(cand - s);
        const d2 = Math.abs(cand - (s + half));
        const d3 = n - d2;
        const d = Math.min(d1, n - d1, d2, d3);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestMinDist + 1e-6) {
        bestMinDist = minDist;
        bestIdx = cand;
      }
    }
    if (bestIdx === -1) break;
    usedSemi.add(bestIdx);
    semiIndices.push(bestIdx);
  }

  const order: number[] = [];
  for (const s of semiIndices) {
    order.push(s);
    order.push((s + half) % n);
  }
  return order;
}

/**
 * Computes physical bolt coordinates and active sequence step numbers.
 * Circular flanges straddle the vertical centerline (API 650 §5.7.5 / ASME B16.5).
 */
export function generateBoltSequence(
  boltCount: number,
  shape: PatternShape,
  mode: SequenceMode,
  rectAspect = 1.35
): BoltPoint[] {
  const n = Math.max(4, Math.round(boltCount));
  const coords: Array<{ x: number; y: number; angleDeg: number }> = [];

  if (shape === 'rectangular') {
    const hw = Math.min(1.08, Math.max(0.75, 0.82 * Math.sqrt(rectAspect)));
    const hh = 0.82 / Math.sqrt(rectAspect);
    const perimeter = 4 * (hw + hh);
    for (let i = 0; i < n; i++) {
      // Start at top-center and walk clockwise
      const dist = ((i + 0.5) / n) * perimeter;
      let x = 0;
      let y = -hh;
      if (dist <= hw) {
        x = dist;
        y = -hh;
      } else if (dist <= hw + 2 * hh) {
        x = hw;
        y = -hh + (dist - hw);
      } else if (dist <= 3 * hw + 2 * hh) {
        x = hw - (dist - hw - 2 * hh);
        y = hh;
      } else if (dist <= 3 * hw + 4 * hh) {
        x = -hw;
        y = hh - (dist - 3 * hw - 2 * hh);
      } else {
        x = -hw + (dist - 3 * hw - 4 * hh);
        y = -hh;
      }
      const angleDeg = (((Math.atan2(x, -y) * 180) / Math.PI) + 360) % 360;
      coords.push({ x, y, angleDeg });
    }
  } else {
    const stepAngle = 360 / n;
    for (let i = 0; i < n; i++) {
      // Straddle vertical centerline: first bolt sits half a pitch clockwise from 12 o'clock
      const angleDeg = (i + 0.5) * stepAngle;
      const rad = ((angleDeg - 90) * Math.PI) / 180;
      coords.push({
        x: Math.cos(rad),
        y: Math.sin(rad),
        angleDeg,
      });
    }
  }

  let order: number[];
  if (mode === 'circular') {
    order = Array.from({ length: n }, (_, i) => i);
  } else if (mode === 'disassembly') {
    // Safe unbolting: loosen farthest from operator (top / 12 o'clock) FIRST,
    // working alternately down toward operator (bottom / 6 o'clock) LAST.
    order = Array.from({ length: n }, (_, i) => i).sort((a, b) => {
      if (Math.abs(coords[a].y - coords[b].y) > 0.001) {
        return coords[a].y - coords[b].y;
      }
      return Math.abs(coords[a].x) - Math.abs(coords[b].x);
    });
  } else {
    order = buildCrisscrossOrder(n);
  }

  const posToStep = new Map<number, number>();
  order.forEach((posIdx, stepIdx) => {
    posToStep.set(posIdx, stepIdx + 1);
  });

  return coords.map((c, idx) => ({
    position: idx + 1,
    step: posToStep.get(idx) ?? idx + 1,
    x: c.x,
    y: c.y,
    angleDeg: c.angleDeg,
    clockLabel: degToClock(c.angleDeg),
  }));
}

export function loadSavedTorqueLogs(): SavedTorqueLogRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TORQUE_LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as SavedTorqueLogRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveTorqueLogs(records: SavedTorqueLogRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TORQUE_LOGS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Storage quota or private mode
  }
}

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  if (/[",\n\r;]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildBoltingCatalogCsv(
  assemblies: FlangeAssemblySpec[],
  override?: { materialId?: string; lubricantId?: string; gasketId?: string }
): string {
  const headers = [
    'Codigo',
    'Elemento',
    'Subtipo',
    'Tamano',
    'DN',
    'Clase / Rating',
    'Cara',
    'Norma',
    'Ref. API 653',
    'Cant. Pernos',
    'Diam. Perno',
    'Rosca',
    'Llave (in)',
    'Llave (mm)',
    'Long. Est. Esparrago',
    'OD Brida (in)',
    'Circ. Pernos BC (in)',
    'Material Ref.',
    'Empacadura Ref.',
    'Factor K',
    'Ronda 1 30% (ft-lb)',
    'Ronda 2 60% (ft-lb)',
    'Torque Final 100% (ft-lb)',
    'Torque Final 100% (N-m)',
    'Torque Final 100% (kgf-m)',
    '% Fluencia Sy',
    'Criterio Gobernante',
  ];

  const rows = assemblies.map((asm) => {
    const baseInput = createDefaultTorqueInput(asm.id);
    if (override?.materialId) baseInput.materialId = override.materialId;
    if (override?.lubricantId) baseInput.lubricantId = override.lubricantId;
    if (override?.gasketId) baseInput.gasketId = override.gasketId;
    const res = computeBoltTorque(baseInput);
    return [
      asm.code,
      asm.name,
      asm.subType,
      asm.nominalSize,
      asm.dnLabel,
      asm.ratingClass,
      asm.facing,
      asm.standardRef,
      asm.api653Ref,
      res.boltCount,
      res.bolt.label,
      `${res.bolt.tpi} ${res.bolt.threadSeries}`,
      res.bolt.heavyHexNutAfLabel,
      res.bolt.heavyHexNutAfMm,
      res.studLength.recommendedLabel,
      asm.flangeOdIn,
      asm.boltCircleIn,
      res.material.code,
      res.gasket.shortName,
      res.effectiveK.toFixed(2),
      Math.round(res.rounds[1].torque.ftLb),
      Math.round(res.rounds[2].torque.ftLb),
      Math.round(res.finalTorque.ftLb),
      Math.round(res.finalTorque.nM),
      res.finalTorque.kgfM.toFixed(1),
      res.selectedYieldPct.toFixed(1),
      res.governingFactor,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}
