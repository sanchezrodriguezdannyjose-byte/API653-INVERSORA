import {
  ALL_COMPUTOS_METRICOS_ITEMS,
  COMPUTOS_DOCUMENT_META,
  COMPUTOS_METRICOS_CHAPTERS,
  ComputoMetricItem,
} from './computosMetricosData';
import {
  PARTIDA_EETT_MAP,
  PartidaEettDetail,
} from './t2301EettValuacionesData';
import { emitLivePartidasUpdated } from '../utils/livePartidasCatalog';

export type EettPhaseId =
  | 'fase_1'
  | 'fase_2'
  | 'fase_3'
  | 'fase_4'
  | 'fase_5'
  | 'fase_6'
  | 'fase_7';

export type EettPriority = 'Alta' | 'Media' | 'Baja';

export type EettCalcCategory =
  | 'Geometría de Tanque'
  | 'Transporte / Disposición'
  | 'Recubrimiento / Preparación'
  | 'Peso de Acero'
  | 'END / Soldadura'
  | 'Conteo Directo (Planos)'
  | 'Actividad Global (act)';

export interface EettPhaseMeta {
  id: EettPhaseId;
  shortLabel: string;
  label: string;
  order: number;
}

export const EETT_PHASES: EettPhaseMeta[] = [
  { id: 'fase_1', shortLabel: 'Fase 1', label: 'Fase 1: Preliminares y Movilización', order: 1 },
  { id: 'fase_2', shortLabel: 'Fase 2', label: 'Fase 2: Inertización y Limpieza Interna', order: 2 },
  { id: 'fase_3', shortLabel: 'Fase 3', label: 'Fase 3: Suministros y Válvulas', order: 3 },
  { id: 'fase_4', shortLabel: 'Fase 4', label: 'Fase 4: Metalmecánica y Soldadura', order: 4 },
  { id: 'fase_5', shortLabel: 'Fase 5', label: 'Fase 5: END e Inspección API 653', order: 5 },
  { id: 'fase_6', shortLabel: 'Fase 6', label: 'Fase 6: Preparación y Pintura', order: 6 },
  { id: 'fase_7', shortLabel: 'Fase 7', label: 'Fase 7: SCI, Eléctricas, Civil y Cierre', order: 7 },
];

export const EETT_PHASE_MAP: Record<EettPhaseId, EettPhaseMeta> = Object.fromEntries(
  EETT_PHASES.map((p) => [p.id, p])
) as Record<EettPhaseId, EettPhaseMeta>;

export interface EettTankParams {
  diametroM: number;
  alturaM: number;
  pendienteTechoRatio: number; // rise / run (e.g. 0.0625 = 1:16 typical API 650 cone roof)
  alturaFibraParedM: number; // height of internal fiberglass lining on lower shell (6.10.2)
  espesorPisoMm: number; // A/SA-36 floor plate thickness (6.10.4-6.10.6)
  espesorTechoMm: number; // A/SA-36 roof plate thickness (6.11.1)
  densidadAceroKgM3: number; // 7850 kg/m³
  volumenLodoM3: number; // 310 m³ (6.2.5 / 6.2.6)
  distanciaLodoKm: number; // 400 km (6.2.5)
  diasCuadrillaLodo: number; // 30 días (6.2.4)
  areaEscaleraM2: number; // 60 m² (6.13)
  areaBarandaM2: number; // 15 m² (6.14)
  areaTuberiasM2: number; // 125 m² (6.15)
  areaPlataformaValvM2: number; // 35 m² (6.16)
  areaTechoIntFactor: number; // factor sobre proyección para techo interno + estructura (p.ej. 1.0 = solo lámina)
  factorDesperdicioPct: number; // optional % waste/contingency for planning scenarios
}

export const DEFAULT_TANK_PARAMS_TK2301: EettTankParams = {
  diametroM: COMPUTOS_DOCUMENT_META.diametroM, // 33.53 m
  alturaM: COMPUTOS_DOCUMENT_META.alturaM, // 14.63 m
  pendienteTechoRatio: 0.0625, // 1:16 API 650
  alturaFibraParedM: 2.0, // 2.0 m skirt on lower inner shell
  espesorPisoMm: 6.35, // 1/4" A/SA-36
  espesorTechoMm: 4.76, // 3/16" A/SA-36
  densidadAceroKgM3: 7850,
  volumenLodoM3: 310,
  distanciaLodoKm: 400,
  diasCuadrillaLodo: 30,
  areaEscaleraM2: 60,
  areaBarandaM2: 15,
  areaTuberiasM2: 125,
  areaPlataformaValvM2: 35,
  areaTechoIntFactor: 1.0, // Base geométrica lámina pura (sin estructura)
  factorDesperdicioPct: 0,
};

export interface EettTankGeometryResult {
  radioM: number;
  perimetroM: number;
  alturaConoM: number;
  generatrizTechoM: number;
  areaPisoM2: number;
  areaCuerpoM2: number;
  areaTechoExtM2: number;
  areaTechoIntGeomM2: number;
  areaFibraParedM2: number;
  areaFibraTotalM2: number;
  areaInternaTotalGeomM2: number;
  areaPinturaExtTotalM2: number;
  volumenNominalM3: number;
  volumenNominalBbl: number;
  transporteLodoM3Km: number;
  pesoM2PisoKg: number;
  pesoM2TechoKg: number;
  areaEquiv500kgPisoM2: number;
  areaEquiv300kgTechoM2: number;
}

export function computeTankGeometry(params: EettTankParams): EettTankGeometryResult {
  const D = Math.max(0.1, Number(params.diametroM) || 0);
  const H = Math.max(0.1, Number(params.alturaM) || 0);
  const R = D / 2;
  const slope = Math.max(0, Number(params.pendienteTechoRatio) || 0);
  const hFibra = Math.max(0, Number(params.alturaFibraParedM) || 0);
  const tPisoM = Math.max(0.5, Number(params.espesorPisoMm) || 6.35) / 1000;
  const tTechoM = Math.max(0.5, Number(params.espesorTechoMm) || 4.76) / 1000;
  const rho = Math.max(1000, Number(params.densidadAceroKgM3) || 7850);
  const waste = 1 + Math.max(0, Number(params.factorDesperdicioPct) || 0) / 100;

  const perimetroM = Math.PI * D;
  const alturaConoM = R * slope;
  const generatrizTechoM = Math.sqrt(R * R + alturaConoM * alturaConoM);
  const areaPisoM2 = Math.PI * R * R * waste;
  const areaCuerpoM2 = perimetroM * H * waste;
  const areaTechoExtM2 = Math.PI * R * generatrizTechoM * waste;
  const areaTechoIntGeomM2 =
    areaTechoExtM2 * Math.max(0.5, Number(params.areaTechoIntFactor) || 1);
  const areaFibraParedM2 = perimetroM * hFibra * waste;
  const areaFibraTotalM2 = areaPisoM2 + areaFibraParedM2;
  const areaInternaTotalGeomM2 = areaPisoM2 + areaCuerpoM2 + areaTechoIntGeomM2;
  const areaPinturaExtTotalM2 =
    areaCuerpoM2 +
    areaTechoExtM2 +
    Math.max(0, params.areaEscaleraM2 || 0) +
    Math.max(0, params.areaBarandaM2 || 0) +
    Math.max(0, params.areaTuberiasM2 || 0) +
    Math.max(0, params.areaPlataformaValvM2 || 0);
  const volumenNominalM3 = Math.PI * R * R * H;
  const volumenNominalBbl = volumenNominalM3 * 6.28981;
  const transporteLodoM3Km =
    Math.max(0, params.volumenLodoM3 || 0) * Math.max(0, params.distanciaLodoKm || 0);
  const pesoM2PisoKg = tPisoM * rho;
  const pesoM2TechoKg = tTechoM * rho;
  const areaEquiv500kgPisoM2 = pesoM2PisoKg > 0 ? 500 / pesoM2PisoKg : 0;
  const areaEquiv300kgTechoM2 = pesoM2TechoKg > 0 ? 300 / pesoM2TechoKg : 0;

  return {
    radioM: R,
    perimetroM,
    alturaConoM,
    generatrizTechoM,
    areaPisoM2,
    areaCuerpoM2,
    areaTechoExtM2,
    areaTechoIntGeomM2,
    areaFibraParedM2,
    areaFibraTotalM2,
    areaInternaTotalGeomM2,
    areaPinturaExtTotalM2,
    volumenNominalM3,
    volumenNominalBbl,
    transporteLodoM3Km,
    pesoM2PisoKg,
    pesoM2TechoKg,
    areaEquiv500kgPisoM2,
    areaEquiv300kgTechoM2,
  };
}

export interface PartidaCalcBreakdown {
  codigo: string;
  categoriaCalculo: EettCalcCategory;
  esParametrica: boolean;
  formulaSimbolica: string;
  sustitucionNumerica: string;
  cantidadCalculada: number;
  cantidadContrato: number;
  diferencia: number;
  porcentajeDiferencia: number; // fraction: e.g. 0.05 = +5%
  criterioIngenieria: string;
  referenciaPdf: string;
  excelFormulaHint: string; // human-readable Excel equivalent
}

function fmtEs(n: number, decimals = 2): string {
  return n.toLocaleString('es-VE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function buildBreakdown(
  item: ComputoMetricItem,
  geom: EettTankGeometryResult,
  params: EettTankParams
): PartidaCalcBreakdown {
  const c = item.codigo;
  const ch = item.capituloCodigo;
  const detail: PartidaEettDetail | undefined = PARTIDA_EETT_MAP[c];
  const refPdf = detail?.paginaAlcanceRef || `Secc. ${ch}`;
  const D = params.diametroM;
  const H = params.alturaM;
  const R = geom.radioM;
  const wasteNote =
    params.factorDesperdicioPct > 0 ? ` × (1 + ${fmtEs(params.factorDesperdicioPct, 1)}%)` : '';

  let categoriaCalculo: EettCalcCategory = 'Conteo Directo (Planos)';
  let esParametrica = false;
  let formulaSimbolica = 'Q = Conteo según planos / EETT';
  let sustitucionNumerica = `Q = ${fmtEs(item.cantidad, 2)} ${item.unidad}`;
  let cantidadCalculada = item.cantidad;
  let criterioIngenieria =
    item.formaPagoNota || detail?.medicion || 'Cantidad contractual definida por cómputo directo.';
  let excelFormulaHint = `${item.cantidad}`;

  // 6.1 Movilización / Desmovilización / Instalaciones
  if (ch === '6.1') {
    categoriaCalculo = 'Actividad Global (act)';
    formulaSimbolica = 'Q = 1 act (suma global)';
    sustitucionNumerica = '1 actividad contractual completada y aprobada';
    criterioIngenieria =
      c === '6.1.3'
        ? '2 tráileres de 16 m² equipados + baños portátiles + resguardo (70% instalación / 30% retiro).'
        : 'Partida global (lump sum) verificada mediante acta de campo PDVSA.';
    excelFormulaHint = '1';
  }
  // 6.2 Inertización y Limpieza Interna
  else if (c === '6.2.1' || c === '6.2.2' || c === '6.2.3') {
    categoriaCalculo = 'Actividad Global (act)';
    formulaSimbolica = 'Q = 1 act (suma global)';
    sustitucionNumerica = '1 actividad certificada por Operaciones / SI-HO / Laboratorio';
    criterioIngenieria =
      c === '6.2.2'
        ? 'Ventilación forzada y monitoreo continuo (LEL 0%, O₂ 20,9%, H₂S, CO).'
        : 'Actividad única certificada contra protocolo y resultados.';
    excelFormulaHint = '1';
  } else if (c === '6.2.4') {
    categoriaCalculo = 'Transporte / Disposición';
    esParametrica = true;
    formulaSimbolica = 'Q = Días efectivos de cuadrilla (8 trabajadores × 8 h/día)';
    cantidadCalculada = params.diasCuadrillaLodo;
    sustitucionNumerica = `Q = ${fmtEs(params.diasCuadrillaLodo, 0)} días (${fmtEs(params.diasCuadrillaLodo * 8 * 8, 0)} HH totales)`;
    criterioIngenieria = 'Jornada estándar de 8 trabajadores/día durante extracción de sedimentos.';
    excelFormulaHint = `=Params_DiasLodo`;
  } else if (c === '6.2.5') {
    categoriaCalculo = 'Transporte / Disposición';
    esParametrica = true;
    formulaSimbolica = 'Q = V_lodo × d_transporte';
    cantidadCalculada = geom.transporteLodoM3Km;
    sustitucionNumerica = `${fmtEs(params.volumenLodoM3, 0)} m³ × ${fmtEs(params.distanciaLodoKm, 0)} km = ${fmtEs(geom.transporteLodoM3Km, 0)} m³×km`;
    criterioIngenieria =
      'Momento de transporte de desechos peligrosos en camiones de vacío RACDA (tope 400 km).';
    excelFormulaHint = '=V_lodo*Dist_km';
  } else if (c === '6.2.6') {
    categoriaCalculo = 'Transporte / Disposición';
    esParametrica = true;
    formulaSimbolica = 'Q = V_lodo (m³ tratados y dispuestos)';
    cantidadCalculada = params.volumenLodoM3;
    sustitucionNumerica = `V_lodo = ${fmtEs(params.volumenLodoM3, 0)} m³ (equiv. ~${fmtEs((params.volumenLodoM3 / geom.areaPisoM2) * 100, 1)} cm altura promedio en fondo)`;
    criterioIngenieria = '50% al iniciar tratamiento / 50% contra certificado final MINEC.';
    excelFormulaHint = '=V_lodo';
  } else if (c === '6.2.7') {
    categoriaCalculo = 'Recubrimiento / Preparación';
    esParametrica = true;
    formulaSimbolica = 'A_int = A_piso + A_cuerpo + A_techo_int';
    cantidadCalculada = Number(geom.areaInternaTotalGeomM2.toFixed(2));
    sustitucionNumerica = `${fmtEs(geom.areaPisoM2)} + ${fmtEs(geom.areaCuerpoM2)} + ${fmtEs(geom.areaTechoIntGeomM2)}${wasteNote} = ${fmtEs(cantidadCalculada)} m²`;
    criterioIngenieria =
      'Lavado desengrasante SSPC-SP-1. Nota: la suma geométrica de superficies lisas (sin correas/vigas) es ~3.309 m²; el contrato contempla 4.050 m² (holgura ~22% por estructura interna/perfiles).';
    excelFormulaHint = '=A_piso+A_cuerpo+A_techo_int';
  }
  // 6.3 - 6.7 Suministros y Válvulas
  else if (ch === '6.3' || ch === '6.4' || ch === '6.5' || ch === '6.6' || ch === '6.7') {
    categoriaCalculo = 'Conteo Directo (Planos)';
    formulaSimbolica = 'Q = N° de unidades en diagrama P&ID / lista de bridas y válvulas';
    sustitucionNumerica = `N = ${fmtEs(item.cantidad, 0)} ${item.unidad}`;
    if (c === '6.5.3') {
      criterioIngenieria =
        'ALERTA EETT (disc-653): Cómputos indica 4 und. en mantenimiento (6.5.3) vs 1 und. en desmontaje (6.4.3) y montaje (6.7.3). Conciliar con conteo físico en campo.';
    } else if (ch === '6.3') {
      criterioIngenieria =
        'Juntas bridadas/espárragos/aislamiento catódico ASME B16.5/B16.20 verificados contra boquillas existentes del TK 23-01.';
    } else {
      criterioIngenieria =
        'Conteo físico unitario de válvulas / disco de ruptura verificado en campo e inventario P&ID.';
    }
    excelFormulaHint = `${item.cantidad}`;
  }
  // 6.8 Cuerpo Lado Interno
  else if (c === '6.8.1' || c === '6.8.2') {
    categoriaCalculo = 'END / Soldadura';
    formulaSimbolica =
      c === '6.8.1' ? 'Q = Estimación de picaduras (m²) en láminas' : 'Q = Longitud estimada (m) de cordones a reparar';
    sustitucionNumerica = `Estimación contractual = ${fmtEs(item.cantidad, 2)} ${item.unidad} (sujeta a mapeo UT/visual)`;
    criterioIngenieria =
      'Cantidad provisional sujeta a levantamiento real en campo post-limpieza abrasiva.';
    excelFormulaHint = `${item.cantidad}`;
  } else if (c === '6.8.3' || c === '6.8.4') {
    categoriaCalculo = 'Recubrimiento / Preparación';
    esParametrica = true;
    formulaSimbolica = 'A_cuerpo = π × D × H';
    cantidadCalculada = Number(geom.areaCuerpoM2.toFixed(2));
    sustitucionNumerica = `π × ${fmtEs(D)} m × ${fmtEs(H)} m${wasteNote} = ${fmtEs(cantidadCalculada)} m²`;
    criterioIngenieria =
      c === '6.8.3'
        ? 'Área cilíndrica interna del cuerpo (contrato redondea 1.541,09 → 1.550 m², +0,58%). Blasting SSPC-SP10.'
        : 'Sistema 14B interno: Epoxi 100% sólidos (8+8 = 16 mils DFT). Contrato 1.550 m² vs 1.541,09 m² geométricos.';
    excelFormulaHint = '=PI()*D*H';
  }
  // 6.9 Cuerpo Lado Externo
  else if (c === '6.9.1') {
    categoriaCalculo = 'END / Soldadura';
    formulaSimbolica = 'Q = Longitud estimada (m) de cordones externos a reparar';
    sustitucionNumerica = `Estimación contractual = ${fmtEs(item.cantidad, 2)} m`;
    criterioIngenieria = 'Cantidad provisional sujeta a inspección visual y END en sitio.';
    excelFormulaHint = `${item.cantidad}`;
  } else if (c === '6.9.2' || c === '6.9.3' || c === '6.9.4') {
    categoriaCalculo = 'Recubrimiento / Preparación';
    esParametrica = true;
    formulaSimbolica = 'A_cuerpo = π × D × H';
    cantidadCalculada = Number(geom.areaCuerpoM2.toFixed(2));
    sustitucionNumerica = `π × ${fmtEs(D)} m × ${fmtEs(H)} m${wasteNote} = ${fmtEs(cantidadCalculada)} m²`;
    criterioIngenieria =
      c === '6.9.2'
        ? 'Área cilíndrica externa (1.541,09 m² ≈ 1.550 m² contrato). Preparación abrasiva SSPC-SP10.'
        : c === '6.9.3'
          ? 'Sistema 9B externo: Fondo epóxico alto espesor (4+4 = 8 mils DFT).'
          : 'Sistema 9B externo: Acabado poliuretano Gris RAL 7001 (2 mils DFT; total sistema 10 mils).';
    excelFormulaHint = '=PI()*D*H';
  } else if (c === '6.9.5') {
    categoriaCalculo = 'Actividad Global (act)';
    formulaSimbolica = 'Q = 1 act (rotulación y señalización normativa)';
    sustitucionNumerica = 'Identificación de tanque, drenajes, flechas, capacidades y logo';
    criterioIngenieria = 'Se paga como actividad única aprobada visualmente por PDVSA.';
    excelFormulaHint = '1';
  }
  // 6.10 Piso
  else if (c === '6.10.1' || c === '6.10.10' || c === '6.10.11') {
    categoriaCalculo = c === '6.10.1' ? 'END / Soldadura' : 'Recubrimiento / Preparación';
    esParametrica = true;
    formulaSimbolica = 'A_piso = π × (D / 2)²';
    cantidadCalculada = Number(geom.areaPisoM2.toFixed(2));
    sustitucionNumerica = `π × (${fmtEs(R, 3)} m)²${wasteNote} = ${fmtEs(cantidadCalculada)} m²`;
    criterioIngenieria =
      c === '6.10.1'
        ? 'Barrido magnético LFET/MFL al 100% del fondo (883,00 m² ≈ 900 m² contrato, +1,9%).'
        : c === '6.10.10'
          ? 'Limpieza abrasiva arena sílice SSPC-SP5/NACE 1 (883,00 m² ≈ 900 m² contrato).'
          : 'Sistema 14B epoxi 100% sólidos (16 mils DFT) + prueba Holiday Detector al 100%.';
    excelFormulaHint = '=PI()*(D/2)^2';
  } else if (c === '6.10.2') {
    categoriaCalculo = 'Geometría de Tanque';
    esParametrica = true;
    formulaSimbolica = 'A_fibra = π × (D/2)² + (π × D × h_fibra)';
    cantidadCalculada = Number(geom.areaFibraTotalM2.toFixed(2));
    sustitucionNumerica = `${fmtEs(geom.areaPisoM2)} m² + (${fmtEs(geom.perimetroM)} m × ${fmtEs(params.alturaFibraParedM)} m)${wasteNote} = ${fmtEs(cantidadCalculada)} m²`;
    criterioIngenieria =
      'Remoción de fibra de vidrio en piso completo + zócalo perimetral de pared interna (altura editable h_fibra = 2,0 m → ~1.093,68 m² vs 1.100 m² contrato).';
    excelFormulaHint = '=PI()*(D/2)^2 + PI()*D*h_fibra';
  } else if (c === '6.10.3') {
    categoriaCalculo = 'Transporte / Disposición';
    formulaSimbolica = 'V_fibra = A_fibra × e_fibra × f_esponjamiento';
    sustitucionNumerica = `Aprox. 1.100 m² × 0,004 m × 1,8 esponj. ≈ 7,92 m³ → 8 m³ contrato`;
    cantidadCalculada = item.cantidad;
    criterioIngenieria =
      'Incineración controlada de fibra de vidrio removida (volumen estimado en campo con guías RACDA/MINEC).';
    excelFormulaHint = '8';
  } else if (c === '6.10.4' || c === '6.10.5' || c === '6.10.6') {
    categoriaCalculo = 'Peso de Acero';
    esParametrica = true;
    formulaSimbolica = 'm = A_equiv × (e_piso / 1000) × ρ_acero';
    const areaRef = Number(geom.areaEquiv500kgPisoM2.toFixed(2));
    cantidadCalculada = Number((areaRef * (params.espesorPisoMm / 1000) * params.densidadAceroKgM3).toFixed(2));
    sustitucionNumerica = `Base 500 kg ≈ ${fmtEs(areaRef)} m² de lámina A/SA-36 de ${fmtEs(params.espesorPisoMm)} mm × ${fmtEs(params.densidadAceroKgM3, 0)} kg/m³ (${fmtEs(geom.pesoM2PisoKg)} kg/m²)`;
    criterioIngenieria =
      'Peso estimado para reemplazo parcial de láminas de fondo según espesor e_piso (1/4" = 6,35 mm ≈ 49,85 kg/m²). Liquidar contra pesaje real en sitio.';
    excelFormulaHint = '=A_lamina*(e_piso/1000)*7850';
  } else if (c === '6.10.7' || c === '6.10.8') {
    categoriaCalculo = 'END / Soldadura';
    formulaSimbolica =
      c === '6.10.7' ? 'Q = Estimación picaduras en fondo (m²)' : 'Q = Longitud cordones a reparar en fondo (m)';
    sustitucionNumerica = `Provisional contractual = ${fmtEs(item.cantidad, 2)} ${item.unidad}`;
    criterioIngenieria = 'Sujeto a inspección post-LFET/MFL y mapeo de láminas.';
    excelFormulaHint = `${item.cantidad}`;
  } else if (c === '6.10.9') {
    categoriaCalculo = 'END / Soldadura';
    esParametrica = true;
    formulaSimbolica = 'P = π × D';
    cantidadCalculada = Number(geom.perimetroM.toFixed(2));
    sustitucionNumerica = `π × ${fmtEs(D)} m = ${fmtEs(cantidadCalculada)} m`;
    criterioIngenieria =
      'Partículas magnéticas (MT) al 100% en soldadura de unión piso–pared (105,34 m ≈ 106 m contrato, +0,6%).';
    excelFormulaHint = '=PI()*D';
  }
  // 6.11 Techo Lado Externo
  else if (c === '6.11.1') {
    categoriaCalculo = 'Peso de Acero';
    esParametrica = true;
    formulaSimbolica = 'm = A_equiv × (e_techo / 1000) × ρ_acero';
    const areaRef = Number(geom.areaEquiv300kgTechoM2.toFixed(2));
    cantidadCalculada = Number((areaRef * (params.espesorTechoMm / 1000) * params.densidadAceroKgM3).toFixed(2));
    sustitucionNumerica = `Base 300 kg ≈ ${fmtEs(areaRef)} m² de lámina techo A/SA-36 de ${fmtEs(params.espesorTechoMm)} mm × ${fmtEs(params.densidadAceroKgM3, 0)} kg/m³ (${fmtEs(geom.pesoM2TechoKg)} kg/m²)`;
    criterioIngenieria =
      'Peso provisional de láminas de techo (3/16" = 4,76 mm ≈ 37,37 kg/m²). Liquidar por kg real instalado.';
    excelFormulaHint = '=A_lamina*(e_techo/1000)*7850';
  } else if (c === '6.11.2') {
    categoriaCalculo = 'END / Soldadura';
    formulaSimbolica = 'Q = Longitud cordones a reparar en techo (m)';
    sustitucionNumerica = `Provisional contractual = ${fmtEs(item.cantidad, 2)} m`;
    criterioIngenieria = 'Sujeto a inspección visual y caja de vacío.';
    excelFormulaHint = `${item.cantidad}`;
  } else if (c === '6.11.3' || c === '6.11.4' || c === '6.11.5') {
    categoriaCalculo = 'Recubrimiento / Preparación';
    esParametrica = true;
    formulaSimbolica = 'A_techo = π × R × √(R² + (R×pend)²) ';
    cantidadCalculada = Number(geom.areaTechoExtM2.toFixed(2));
    sustitucionNumerica = `π × ${fmtEs(R, 3)} × √(${fmtEs(R, 3)}² + ${fmtEs(geom.alturaConoM, 3)}²)${wasteNote} = ${fmtEs(cantidadCalculada)} m²`;
    criterioIngenieria =
      c === '6.11.3'
        ? 'ALERTA EETT (disc-6113): Texto pág. 63 imprime "m³" pero la unidad correcta es m² (884,73 m² ≈ 900 m² contrato).'
        : 'Sistema 9B externo en cono de techo (884,73 m² con pendiente 1:16 ≈ 900 m² contrato, +1,7%).';
    excelFormulaHint = '=PI()*(D/2)*SQRT((D/2)^2+((D/2)*pend)^2)';
  } else if (c === '6.11.6' || c === '6.11.7') {
    categoriaCalculo = 'Conteo Directo (Planos)';
    formulaSimbolica = 'Q = N° de venteos en techo';
    sustitucionNumerica = `2 und (Ø 10" y Ø 12")`;
    criterioIngenieria = 'Conteo directo según planos de techo API 2000.';
    excelFormulaHint = '2';
  }
  // 6.12 Techo Lado Interno
  else if (c === '6.12.1' || c === '6.12.2') {
    categoriaCalculo = 'Peso de Acero';
    formulaSimbolica = 'm = Σ(L_viga × peso_lineal_IPN)';
    sustitucionNumerica = `Provisional contractual = ${fmtEs(item.cantidad, 0)} kg de vigas soporte IPN`;
    criterioIngenieria =
      'Peso estimado de perfiles estructurales IPN afectados por corrosión (reemplazar según inspección UT/visual).';
    excelFormulaHint = `${item.cantidad}`;
  } else if (c === '6.12.3') {
    categoriaCalculo = 'END / Soldadura';
    formulaSimbolica = 'Q = Longitud cordones a reparar en techo interno (m)';
    sustitucionNumerica = `Provisional contractual = ${fmtEs(item.cantidad, 2)} m`;
    criterioIngenieria = 'Sujeto a inspección interior post-limpieza.';
    excelFormulaHint = `${item.cantidad}`;
  } else if (c === '6.12.4' || c === '6.12.5') {
    categoriaCalculo = 'Recubrimiento / Preparación';
    esParametrica = true;
    formulaSimbolica = 'A_techo_int = A_cono × f_estructura';
    cantidadCalculada = Number(geom.areaTechoIntGeomM2.toFixed(2));
    sustitucionNumerica = `${fmtEs(geom.areaTechoExtM2)} m² × ${fmtEs(params.areaTechoIntFactor, 2)} = ${fmtEs(cantidadCalculada)} m² (Contrato: 2.600 m²)`;
    criterioIngenieria =
      'DISCREPANCIA CLAVE A VERIFICAR: la lámina cónica lisa mide ~884,73 m², mientras el contrato indica 2.600 m² (factor ~2,94×). Suele incluir vigas, correas, ángulos y columnas internas; verificar desglose geométrico exacto de estructura antes de valuar.';
    excelFormulaHint = '=PI()*(D/2)*SQRT((D/2)^2+((D/2)*pend)^2)*f_est';
  }
  // 6.13 Escalera
  else if (ch === '6.13') {
    categoriaCalculo = 'Recubrimiento / Preparación';
    esParametrica = true;
    formulaSimbolica = 'A_escalera = Área desarrollada (peldaños + zancas + plataforma)';
    cantidadCalculada = Number(params.areaEscaleraM2.toFixed(2));
    sustitucionNumerica = `A_escalera = ${fmtEs(cantidadCalculada)} m² (editable en parámetros)`;
    criterioIngenieria = 'Sistema 9B externo sobre escalera espiral y plataforma de medición.';
    excelFormulaHint = '=Params_AreaEscalera';
  }
  // 6.14 Baranda
  else if (ch === '6.14') {
    categoriaCalculo = 'Recubrimiento / Preparación';
    esParametrica = true;
    formulaSimbolica = 'A_baranda = Σ(π × d_tubo × L_baranda)';
    cantidadCalculada = Number(params.areaBarandaM2.toFixed(2));
    sustitucionNumerica = `A_baranda = ${fmtEs(cantidadCalculada)} m² (Amarillo RAL 1003 en 6.14.3)`;
    criterioIngenieria = 'Área desarrollada de pasamanos, tubos intermedios y postes perimetrales.';
    excelFormulaHint = '=Params_AreaBaranda';
  }
  // 6.15 Tuberías
  else if (ch === '6.15') {
    categoriaCalculo = 'Recubrimiento / Preparación';
    esParametrica = true;
    formulaSimbolica = 'A_tub = Σ(π × OD_m × L_m)';
    cantidadCalculada = Number(params.areaTuberiasM2.toFixed(2));
    sustitucionNumerica = `A_tuberías = ${fmtEs(cantidadCalculada)} m² (entrada, salida, espuma, drenajes)`;
    criterioIngenieria = 'Superficie cilíndrica externa total de tramos de tubería asociados al tanque.';
    excelFormulaHint = '=Params_AreaTuberias';
  }
  // 6.16 Plataforma de Maniobra
  else if (ch === '6.16') {
    categoriaCalculo = 'Recubrimiento / Preparación';
    esParametrica = true;
    formulaSimbolica = 'A_plat = Área estructura + rejillas + pasamanos';
    cantidadCalculada = Number(params.areaPlataformaValvM2.toFixed(2));
    sustitucionNumerica = `A_plataforma = ${fmtEs(cantidadCalculada)} m²`;
    criterioIngenieria = 'Sistema 9B externo en plataforma metálica de cruce y maniobra de válvulas.';
    excelFormulaHint = '=Params_AreaPlataforma';
  }
  // 6.17 SCI
  else if (ch === '6.17') {
    categoriaCalculo = 'Actividad Global (act)';
    formulaSimbolica = 'Q = 1 act (adecuación / mantenimiento SCI espuma)';
    sustitucionNumerica = '1 actividad global NFPA 11 verificada con prueba funcional';
    criterioIngenieria = 'Incorporado en Rev. 4 de GTEC-IM-ET-2023-009 (Sistema Contra Incendio).';
    excelFormulaHint = '1';
  }
  // 6.18 Obras Eléctricas
  else if (ch === '6.18') {
    categoriaCalculo = c === '6.18.1' ? 'Conteo Directo (Planos)' : 'Actividad Global (act)';
    formulaSimbolica = c === '6.18.1' ? 'Q = N° de puntos de aterramiento' : 'Q = 1 act';
    sustitucionNumerica =
      c === '6.18.1' ? '6 empalmes con soldadura exotérmica (PDVSA 90619.1.091)' : '1 actividad global verificada';
    criterioIngenieria =
      c === '6.18.1'
        ? 'Conteo según perímetro y norma PDVSA 90619.1.091 / API 2003.'
        : 'Instrumentación de nivel y alumbrado conforme a NFPA 70.';
    excelFormulaHint = `${item.cantidad}`;
  }
  // 6.19 Obras Civiles (Sellador berma / plato anular)
  else if (c === '6.19.1') {
    categoriaCalculo = 'Geometría de Tanque';
    esParametrica = true;
    formulaSimbolica = 'P = π × D';
    cantidadCalculada = Number(geom.perimetroM.toFixed(2));
    sustitucionNumerica = `π × ${fmtEs(D)} m = ${fmtEs(cantidadCalculada)} m`;
    criterioIngenieria =
      'Longitud perimetral de junta plato anular–berma (105,34 m ≈ 106 m contrato, +0,6%). Sellador elastomérico ASTM C920.';
    excelFormulaHint = '=PI()*D';
  }
  // 6.20 Tablas de Capacidad
  else if (c === '6.20.1') {
    categoriaCalculo = 'Actividad Global (act)';
    formulaSimbolica = 'Q = 1 act (aforo / recertificación API 2550 / ISO 7507)';
    sustitucionNumerica = `Vol. nominal ref.: ${fmtEs(geom.volumenNominalM3, 1)} m³ (~${fmtEs(geom.volumenNominalBbl, 0)} bbl)`;
    criterioIngenieria = 'Recertificación de tablas de capacidad / aforo por ente acreditado.';
    excelFormulaHint = '1';
  }

  const diferencia = Number((cantidadCalculada - item.cantidad).toFixed(2));
  const porcentajeDiferencia =
    item.cantidad > 0 ? (cantidadCalculada - item.cantidad) / item.cantidad : 0;

  return {
    codigo: c,
    categoriaCalculo,
    esParametrica,
    formulaSimbolica,
    sustitucionNumerica,
    cantidadCalculada,
    cantidadContrato: item.cantidad,
    diferencia,
    porcentajeDiferencia,
    criterioIngenieria,
    referenciaPdf: refPdf,
    excelFormulaHint,
  };
}

export function getDefaultPhaseForChapter(chapterCode: string): EettPhaseId {
  switch (chapterCode) {
    case '6.1':
      return 'fase_1';
    case '6.2':
      return 'fase_2';
    case '6.3':
    case '6.4':
    case '6.5':
    case '6.6':
    case '6.7':
      return 'fase_3';
    case '6.8':
    case '6.9':
    case '6.10':
    case '6.11':
    case '6.12':
      return 'fase_4';
    case '6.13':
    case '6.14':
    case '6.15':
    case '6.16':
      return 'fase_6';
    case '6.17':
    case '6.18':
    case '6.19':
    case '6.20':
      return 'fase_7';
    default:
      return 'fase_4';
  }
}

export function getDefaultPhaseForPartida(item: ComputoMetricItem): EettPhaseId {
  const c = item.codigo;
  if (c === '6.10.1' || c === '6.10.9') return 'fase_5';
  if (
    c === '6.8.3' ||
    c === '6.8.4' ||
    c === '6.9.2' ||
    c === '6.9.3' ||
    c === '6.9.4' ||
    c === '6.9.5' ||
    c === '6.10.10' ||
    c === '6.10.11' ||
    c === '6.11.3' ||
    c === '6.11.4' ||
    c === '6.11.5' ||
    c === '6.12.4' ||
    c === '6.12.5'
  ) {
    return 'fase_6';
  }
  return getDefaultPhaseForChapter(item.capituloCodigo);
}

export function getDefaultPriorityForPartida(item: ComputoMetricItem): EettPriority {
  const c = item.codigo;
  if (
    c === '6.2.1' ||
    c === '6.2.2' ||
    c === '6.2.5' ||
    c === '6.2.6' ||
    c === '6.5.3' ||
    c === '6.10.1' ||
    c === '6.10.9' ||
    c === '6.11.3' ||
    c === '6.12.4' ||
    c === '6.12.5' ||
    c === '6.17.1' ||
    c === '6.17.2' ||
    c === '6.17.3'
  ) {
    return 'Alta';
  }
  if (
    item.capituloCodigo === '6.13' ||
    item.capituloCodigo === '6.14' ||
    item.capituloCodigo === '6.16' ||
    c === '6.9.5'
  ) {
    return 'Baja';
  }
  return 'Media';
}

export interface PartidaOrgOverride {
  orden: number;
  fase: EettPhaseId;
  prioridad: EettPriority;
  incluida: boolean;
  cantidadOrganizada?: number; // undefined = usa cantidadContrato
  unidadCustom?: string;
  alcanceCustom?: string;
  notaCustom?: string;
}

export type NewPartidaAdmissibility = 'dentro_alcance' | 'condicional_sec8' | 'evaluar_gg';

export interface AddedNewPartidaEntry {
  id: string;
  sourceType: 'eett_catalog' | 'manual';
  sourceProposedId?: string;
  capituloCodigo: string;
  codigo: string; // auto-assigned chronologically right after the last base item of the chapter
  refEvaluacion: string;
  admissibility: NewPartidaAdmissibility;
  descripcion: string;
  alcanceCompleto: string;
  unidad: string;
  cantidad: number;
  eettRef: string;
  api653Ref: string;
  medicion: string;
  formaPago: string;
  soportesExigidos: string[];
  normasAplicables: string[];
  justificacionTecnica: string;
  formulaBase?: string;
  createdAtIso: string;
}

export interface EettVolumetriaStore {
  version: 1;
  updatedAtIso: string;
  tankParams: EettTankParams;
  overrides: Record<string, PartidaOrgOverride>;
  addedNewPartidas: AddedNewPartidaEntry[];
}

const STORAGE_KEY = 'sgm_api653_eett_volumetria_v1';

const BASE_CHAPTER_MAX_INDEX: Record<string, number> = (() => {
  const map: Record<string, number> = {};
  ALL_COMPUTOS_METRICOS_ITEMS.forEach((item) => {
    const parts = item.codigo.split('.');
    const lastNum = Number(parts[parts.length - 1]);
    if (Number.isFinite(lastNum)) {
      map[item.capituloCodigo] = Math.max(map[item.capituloCodigo] ?? 0, lastNum);
    }
  });
  return map;
})();

export function getNextChronologicalCodeForChapter(
  capituloCodigo: string,
  addedList: AddedNewPartidaEntry[]
): string {
  const baseMax = BASE_CHAPTER_MAX_INDEX[capituloCodigo] ?? 0;
  const addedInChapter = addedList.filter((a) => a.capituloCodigo === capituloCodigo).length;
  return `${capituloCodigo}.${baseMax + addedInChapter + 1}`;
}

export function renumberAddedPartidasChronologically(
  addedList: AddedNewPartidaEntry[],
  prevOverrides: Record<string, PartidaOrgOverride>
): {
  addedNewPartidas: AddedNewPartidaEntry[];
  overrides: Record<string, PartidaOrgOverride>;
} {
  const sorted = [...addedList].sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
  const counters: Record<string, number> = { ...BASE_CHAPTER_MAX_INDEX };
  const nextOverrides: Record<string, PartidaOrgOverride> = { ...prevOverrides };
  const renumbered: AddedNewPartidaEntry[] = [];

  for (const entry of sorted) {
    const ch = entry.capituloCodigo;
    const nextIdx = (counters[ch] ?? 0) + 1;
    counters[ch] = nextIdx;
    const newCode = `${ch}.${nextIdx}`;
    const oldCode = entry.codigo;
    if (oldCode !== newCode && nextOverrides[oldCode]) {
      const migrated = { ...nextOverrides[oldCode] };
      if (migrated.orden === computeChronologicalOrderValue(oldCode, ch)) {
        migrated.orden = computeChronologicalOrderValue(newCode, ch);
      }
      nextOverrides[newCode] = migrated;
      delete nextOverrides[oldCode];
    }
    renumbered.push({ ...entry, codigo: newCode });
  }

  return { addedNewPartidas: renumbered, overrides: nextOverrides };
}

export function computeChronologicalOrderValue(
  itemCode: string,
  capituloCodigo: string
): number {
  const chParts = capituloCodigo.split('.').map(Number);
  const chMajor = Number.isFinite(chParts[0]) ? chParts[0] : 99;
  const chMinor = Number.isFinite(chParts[1]) ? chParts[1] : 99;
  const parts = itemCode.split('.').map(Number);
  const sub = Number.isFinite(parts[parts.length - 1]) ? parts[parts.length - 1] : 999;
  return chMajor * 100000 + chMinor * 1000 + sub;
}

export function buildDefaultVolumetriaStore(): EettVolumetriaStore {
  const overrides: Record<string, PartidaOrgOverride> = {};
  ALL_COMPUTOS_METRICOS_ITEMS.forEach((item) => {
    overrides[item.codigo] = {
      orden: computeChronologicalOrderValue(item.codigo, item.capituloCodigo),
      fase: getDefaultPhaseForPartida(item),
      prioridad: getDefaultPriorityForPartida(item),
      incluida: true,
    };
  });
  return {
    version: 1,
    updatedAtIso: new Date().toISOString(),
    tankParams: { ...DEFAULT_TANK_PARAMS_TK2301 },
    overrides,
    addedNewPartidas: [],
  };
}

export function loadEettVolumetriaStore(): EettVolumetriaStore {
  const fallback = buildDefaultVolumetriaStore();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<EettVolumetriaStore>;
    const mergedParams: EettTankParams = {
      ...DEFAULT_TANK_PARAMS_TK2301,
      ...(parsed.tankParams && typeof parsed.tankParams === 'object' ? parsed.tankParams : {}),
    };
    const addedRaw = Array.isArray(parsed.addedNewPartidas) ? parsed.addedNewPartidas : [];
    const addedCodes = new Set(addedRaw.map((a) => a.codigo));
    const mergedOverrides: Record<string, PartidaOrgOverride> = { ...fallback.overrides };
    if (parsed.overrides && typeof parsed.overrides === 'object') {
      Object.entries(parsed.overrides).forEach(([code, ov]) => {
        if (!ov || typeof ov !== 'object') return;
        if (mergedOverrides[code]) {
          mergedOverrides[code] = {
            ...mergedOverrides[code],
            ...ov,
          };
        } else if (addedCodes.has(code)) {
          mergedOverrides[code] = ov as PartidaOrgOverride;
        }
      });
    }
    const { addedNewPartidas, overrides } = renumberAddedPartidasChronologically(
      addedRaw,
      mergedOverrides
    );
    return {
      version: 1,
      updatedAtIso:
        typeof parsed.updatedAtIso === 'string' ? parsed.updatedAtIso : fallback.updatedAtIso,
      tankParams: mergedParams,
      overrides,
      addedNewPartidas,
    };
  } catch {
    return fallback;
  }
}

export function saveEettVolumetriaStore(store: EettVolumetriaStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...store, updatedAtIso: new Date().toISOString() })
    );
    emitLivePartidasUpdated();
  } catch {
    // Ignore storage quota errors
  }
}

export function buildNewPartidaCalcBreakdown(
  entry: AddedNewPartidaEntry,
  geom: EettTankGeometryResult,
  params: EettTankParams
): PartidaCalcBreakdown {
  let cantidadCalculada = entry.cantidad;
  let esParametrica = false;
  let categoriaCalculo: EettCalcCategory = 'Actividad Global (act)';
  let formulaSimbolica = entry.formulaBase?.trim() || `Q = ${fmtEs(entry.cantidad, entry.cantidad % 1 === 0 ? 0 : 2)} ${entry.unidad} (evaluación EETT)`;
  let sustitucionNumerica = `Evaluación EETT (${entry.refEvaluacion}): ${fmtEs(entry.cantidad, entry.cantidad % 1 === 0 ? 0 : 2)} ${entry.unidad}`;
  let excelFormulaHint = `${entry.cantidad}`;

  if (entry.sourceProposedId === 'pn-09') {
    esParametrica = true;
    categoriaCalculo = 'END / Soldadura';
    cantidadCalculada = Number(geom.areaPisoM2.toFixed(2));
    formulaSimbolica = 'A_holiday = π × (D / 2)² (100% piso sistema 14B)';
    sustitucionNumerica = `π × (${fmtEs(geom.radioM, 3)} m)² = ${fmtEs(cantidadCalculada)} m² (catálogo ref.: ${entry.cantidad} m²)`;
    excelFormulaHint = '=PI()*(D/2)^2';
  } else if (entry.sourceProposedId === 'pn-07') {
    esParametrica = true;
    categoriaCalculo = 'END / Soldadura';
    cantidadCalculada = Number(geom.perimetroM.toFixed(2));
    formulaSimbolica = 'P_caja_vacío = π × D (unión fondo–pared + costuras)';
    sustitucionNumerica = `π × ${fmtEs(params.diametroM)} m = ${fmtEs(cantidadCalculada)} m (catálogo ref.: ${entry.cantidad} m)`;
    excelFormulaHint = '=PI()*D';
  } else if (entry.sourceProposedId === 'pn-08') {
    esParametrica = true;
    categoriaCalculo = 'END / Soldadura';
    cantidadCalculada = Number((geom.perimetroM * 1.2).toFixed(2));
    formulaSimbolica = 'L_PT = π × D × 1,20 (pared–fondo + picaduras)';
    sustitucionNumerica = `${fmtEs(geom.perimetroM)} m × 1,20 = ${fmtEs(cantidadCalculada)} m`;
    excelFormulaHint = '=PI()*D*1.2';
  } else if (entry.unidad === 'kg') {
    categoriaCalculo = 'Peso de Acero';
  } else if (entry.unidad === 'm³' || entry.unidad === 'm³ x km') {
    categoriaCalculo = 'Transporte / Disposición';
  } else if (entry.unidad === 'und' || entry.unidad === 'placa' || entry.unidad === 'mes') {
    categoriaCalculo = 'Conteo Directo (Planos)';
  } else if (entry.unidad === 'm²') {
    categoriaCalculo = 'Recubrimiento / Preparación';
  }

  const diferencia = Number((cantidadCalculada - entry.cantidad).toFixed(2));
  const porcentajeDiferencia =
    entry.cantidad > 0 ? (cantidadCalculada - entry.cantidad) / entry.cantidad : 0;

  return {
    codigo: entry.codigo,
    categoriaCalculo,
    esParametrica,
    formulaSimbolica,
    sustitucionNumerica,
    cantidadCalculada,
    cantidadContrato: entry.cantidad,
    diferencia,
    porcentajeDiferencia,
    criterioIngenieria: entry.justificacionTecnica,
    referenciaPdf: `${entry.eettRef}${entry.api653Ref ? ` · ${entry.api653Ref}` : ''}`,
    excelFormulaHint,
  };
}

export interface EnrichedEettPartida {
  item: ComputoMetricItem;
  chapterTitle: string;
  eettDetail: PartidaEettDetail;
  calc: PartidaCalcBreakdown;
  org: PartidaOrgOverride;
  effectiveUnit: string;
  effectiveQty: number;
  effectiveAlcance: string;
  effectiveNote: string;
  diffOrgVsContract: number;
  pctOrgVsContract: number;
  hasSignificantVariance: boolean;
  isNewPartida: boolean;
  newPartidaId?: string;
  refEvaluacion?: string;
  admissibility?: NewPartidaAdmissibility;
  justificacionTecnica?: string;
}

export function buildEnrichedEettPartidas(
  store: EettVolumetriaStore
): {
  geometry: EettTankGeometryResult;
  partidas: EnrichedEettPartida[];
} {
  const geometry = computeTankGeometry(store.tankParams);
  const chapterTitleMap = new Map<string, string>(
    COMPUTOS_METRICOS_CHAPTERS.map((ch) => [ch.codigo, ch.titulo])
  );

  const basePartidas: EnrichedEettPartida[] = ALL_COMPUTOS_METRICOS_ITEMS.map((item) => {
    const eettDetail = PARTIDA_EETT_MAP[item.codigo] ?? {
      codigo: item.codigo,
      codigoDocumentoAlcance: item.codigo,
      paginaAlcanceRef: `Secc. ${item.capituloCodigo}`,
      alcanceCompleto: item.alcanceTecnico || item.descripcion,
      medicion: `Por ${item.unidad} ejecutada y aprobada.`,
      formaPago: item.formaPagoNota || `Por ${item.unidad} liquidada.`,
      hitosPago: [{ id: 'h100', label: '100% ejecutada', pct: 100 }],
      soportesExigidos: ['Cómputos métricos firmados', 'Informe fotográfico'],
      normasAplicables: ['GTEC-IM-ET-2023-009 Rev. 4'],
    };
    const calc = buildBreakdown(item, geometry, store.tankParams);
    const org: PartidaOrgOverride = store.overrides[item.codigo] ?? {
      orden: computeChronologicalOrderValue(item.codigo, item.capituloCodigo),
      fase: getDefaultPhaseForPartida(item),
      prioridad: getDefaultPriorityForPartida(item),
      incluida: true,
    };
    const effectiveUnit = org.unidadCustom?.trim() || item.unidad;
    const effectiveQty =
      typeof org.cantidadOrganizada === 'number' && Number.isFinite(org.cantidadOrganizada)
        ? org.cantidadOrganizada
        : item.cantidad;
    const effectiveAlcance = org.alcanceCustom?.trim() || eettDetail.alcanceCompleto;
    const effectiveNote = org.notaCustom?.trim() || '';
    const diffOrgVsContract = Number((effectiveQty - item.cantidad).toFixed(2));
    const pctOrgVsContract = item.cantidad > 0 ? (effectiveQty - item.cantidad) / item.cantidad : 0;
    const hasSignificantVariance =
      Math.abs(calc.porcentajeDiferencia) > 0.03 ||
      Math.abs(pctOrgVsContract) > 0.001 ||
      Boolean(eettDetail.alertaNota) ||
      item.codigo === '6.5.3' ||
      item.codigo === '6.11.3' ||
      item.codigo === '6.12.4' ||
      item.codigo === '6.12.5';

    return {
      item,
      chapterTitle: chapterTitleMap.get(item.capituloCodigo) || item.capituloCodigo,
      eettDetail,
      calc,
      org,
      effectiveUnit,
      effectiveQty,
      effectiveAlcance,
      effectiveNote,
      diffOrgVsContract,
      pctOrgVsContract,
      hasSignificantVariance,
      isNewPartida: false,
    };
  });

  const newPartidas: EnrichedEettPartida[] = (store.addedNewPartidas ?? []).map((entry) => {
    const pseudoItem: ComputoMetricItem = {
      codigo: entry.codigo,
      capituloCodigo: entry.capituloCodigo,
      descripcion: entry.descripcion,
      unidad: entry.unidad,
      cantidad: entry.cantidad,
      alcanceTecnico: entry.alcanceCompleto,
      formaPagoNota: entry.formaPago,
    };
    const eettDetail: PartidaEettDetail = {
      codigo: entry.codigo,
      codigoDocumentoAlcance: entry.refEvaluacion,
      paginaAlcanceRef: entry.eettRef,
      alcanceCompleto: entry.alcanceCompleto,
      medicion: entry.medicion,
      formaPago: entry.formaPago,
      hitosPago: [{ id: 'h100', label: '100% — Nueva partida evaluada y aprobada', pct: 100 }],
      soportesExigidos: entry.soportesExigidos,
      normasAplicables: entry.normasAplicables,
    };
    const calc = buildNewPartidaCalcBreakdown(entry, geometry, store.tankParams);
    const org: PartidaOrgOverride = store.overrides[entry.codigo] ?? {
      orden: computeChronologicalOrderValue(entry.codigo, entry.capituloCodigo),
      fase: getDefaultPhaseForChapter(entry.capituloCodigo),
      prioridad: entry.admissibility === 'dentro_alcance' ? 'Alta' : 'Media',
      incluida: true,
    };
    const effectiveUnit = org.unidadCustom?.trim() || entry.unidad;
    const effectiveQty =
      typeof org.cantidadOrganizada === 'number' && Number.isFinite(org.cantidadOrganizada)
        ? org.cantidadOrganizada
        : entry.cantidad;
    const effectiveAlcance = org.alcanceCustom?.trim() || entry.alcanceCompleto;
    const effectiveNote = org.notaCustom?.trim() || '';
    const diffOrgVsContract = Number((effectiveQty - entry.cantidad).toFixed(2));
    const pctOrgVsContract = entry.cantidad > 0 ? (effectiveQty - entry.cantidad) / entry.cantidad : 0;

    return {
      item: pseudoItem,
      chapterTitle: chapterTitleMap.get(entry.capituloCodigo) || entry.capituloCodigo,
      eettDetail,
      calc,
      org,
      effectiveUnit,
      effectiveQty,
      effectiveAlcance,
      effectiveNote,
      diffOrgVsContract,
      pctOrgVsContract,
      hasSignificantVariance: Math.abs(pctOrgVsContract) > 0.001,
      isNewPartida: true,
      newPartidaId: entry.id,
      refEvaluacion: entry.refEvaluacion,
      admissibility: entry.admissibility,
      justificacionTecnica: entry.justificacionTecnica,
    };
  });

  const partidas = [...basePartidas, ...newPartidas];
  return { geometry, partidas };
}
