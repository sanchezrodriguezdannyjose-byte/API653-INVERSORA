import { INSTITUTIONAL_META } from './activitiesData';
import {
  ALL_COMPUTOS_METRICOS_ITEMS,
  COMPUTOS_DOCUMENT_META,
  ComputoMetricItem,
} from './computosMetricosData';
import type {
  CommitmentStatus,
  DigitalSignatureRecord,
  MinutaAttendee,
} from './cierreT2307Data';

export const MINUTA_T2301_STORAGE_KEY = 'sgm_minuta_t2301_alcance_v1';
export const MINUTA_T2301_DOC_CODE = 'SGM-MIN-T2301-001';

export type MinutaScopeStatus =
  | 'Incluido'
  | 'Brecha Contractual'
  | 'Aclaratoria / Revisión'
  | 'Acción PDVSA';

export interface MinutaT2301ScopePoint {
  id: string;
  orden: number;
  capituloRef: string;
  area: string;
  alcanceRevisado: string;
  brechaObservacion: string;
  estado: MinutaScopeStatus;
  responsable: string;
}

export interface MinutaT2301Commitment {
  id: string;
  action: string;
  responsible: string;
  targetDate: string;
  status: CommitmentStatus;
}

export interface MinutaT2301EditorialRow {
  codigoTablaPdf: string;
  codigoAlcance: string;
  capitulo: string;
  descripcion: string;
  unidadCant: string;
  observacion: string;
}

export interface MinutaT2301State {
  documentCode: string;
  revision: string;
  dateYmd: string;
  issueDateYmd: string;
  location: string;
  tankCode: string;
  contractRef: string;
  subject: string;
  documentStatus: string;
  residentEngineer: string;
  operationsManager: string;
  pdvsaRepresentative: string;
  planningSiho: string;
  executiveSummary: string;
  formalRequestText: string;
  attendees: MinutaAttendee[];
  scopePoints: MinutaT2301ScopePoint[];
  commitments: MinutaT2301Commitment[];
  additionalNotes: string;
  signatures: {
    elaborado?: DigitalSignatureRecord;
    revisado?: DigitalSignatureRecord;
    pdvsa?: DigitalSignatureRecord;
  };
  updatedAtIso: string;
}

export const T2301_ASSET_INFO = {
  tankCode: 'T-23-01',
  specCode: `${COMPUTOS_DOCUMENT_META.codigoDocumento} ${COMPUTOS_DOCUMENT_META.revision}`,
  tipoTecho: COMPUTOS_DOCUMENT_META.tipoTecho,
  diametroM: COMPUTOS_DOCUMENT_META.diametroM,
  alturaM: COMPUTOS_DOCUMENT_META.alturaM,
  producto: COMPUTOS_DOCUMENT_META.producto,
  coordenadas: COMPUTOS_DOCUMENT_META.coordenadas,
  fechaEmisionSpec: COMPUTOS_DOCUMENT_META.fechaEmision,
} as const;

export function getT2301ComputoItemsByCodes(codes: string[]): ComputoMetricItem[] {
  const wanted = new Set(codes);
  return ALL_COMPUTOS_METRICOS_ITEMS.filter((item) => wanted.has(item.codigo));
}

export const T2301_PISO_ITEMS_610: ComputoMetricItem[] =
  ALL_COMPUTOS_METRICOS_ITEMS.filter((item) => item.capituloCodigo === '6.10');

export const T2301_KEY_DISCREPANCY_618_ROWS: MinutaT2301EditorialRow[] = [
  {
    codigoTablaPdf: '6.17.1 (duplicado)',
    codigoAlcance: '6.18.1',
    capitulo: 'Obras Eléctricas (6.18)',
    descripcion: 'Realizar empalme con soldaduras exotérmicas del cable de aterramiento al tanque.',
    unidadCant: '6 und',
    observacion: 'En tabla impresa pág. 11 repite 6.17.1; en Alcance (págs. 103–105) corresponde a 6.18.1.',
  },
  {
    codigoTablaPdf: '6.17.2 (duplicado)',
    codigoAlcance: '6.18.2',
    capitulo: 'Obras Eléctricas (6.18)',
    descripcion: 'Desmontaje del sistema de instrumentación de medición de alto y bajo nivel.',
    unidadCant: '1 act',
    observacion: 'En tabla impresa pág. 11 repite 6.17.2; debe corregirse a 6.18.2 para evitar conflicto con espuma.',
  },
  {
    codigoTablaPdf: '6.17.3 (duplicado)',
    codigoAlcance: '6.18.3',
    capitulo: 'Obras Eléctricas (6.18)',
    descripcion: 'Instalación y adecuación del sistema de instrumentación de alto y bajo nivel.',
    unidadCant: '1 act',
    observacion: 'En tabla impresa pág. 11 repite 6.17.3; en Alcance corresponde a 6.18.3.',
  },
  {
    codigoTablaPdf: '6.17.4 (sin par en 6.17)',
    codigoAlcance: '6.18.4',
    capitulo: 'Obras Eléctricas (6.18)',
    descripcion: 'Sistema eléctrico y alumbrado del tanque.',
    unidadCant: '1 act',
    observacion: 'En tabla impresa pág. 11 figura como 6.17.4; en Alcance corresponde a 6.18.4.',
  },
  {
    codigoTablaPdf: '6.18 / 6.18.1 (desplazado)',
    codigoAlcance: '6.19.1',
    capitulo: 'Obras Civiles (6.19)',
    descripcion: 'Suministro y colocación de sellador entre las juntas del plato anular y la berma.',
    unidadCant: '106 m',
    observacion: 'En tabla impresa pág. 11 figura como 6.18.1; en Índice pág. 14 y Alcance pág. 106 es 6.19.1.',
  },
];

export const T2301_TECHNICAL_REFERENCE_ITEMS: ComputoMetricItem[] = [
  ...getT2301ComputoItemsByCodes([
    '6.2.7',
    '6.8.1',
    '6.8.2',
    '6.8.3',
    '6.8.4',
    '6.9.1',
    '6.9.2',
    '6.9.3',
    '6.9.4',
    '6.9.5',
    '6.10.8',
    '6.11.1',
    '6.11.2',
    '6.11.3',
    '6.11.4',
    '6.11.5',
    '6.11.6',
    '6.11.7',
    '6.12.1',
    '6.12.2',
    '6.12.3',
    '6.12.4',
    '6.12.5',
    '6.13.1',
    '6.13.2',
    '6.13.3',
    '6.14.1',
    '6.14.2',
    '6.14.3',
    '6.15.1',
    '6.15.2',
    '6.15.3',
    '6.16.1',
    '6.16.2',
    '6.16.3',
    '6.17.1',
    '6.17.2',
    '6.17.3',
  ]),
];

function getLocalTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createInitialMinutaT2301State(todayYmd?: string): MinutaT2301State {
  const dateYmd = todayYmd || getLocalTodayYmd();

  return {
    documentCode: MINUTA_T2301_DOC_CODE,
    revision: '00',
    dateYmd,
    issueDateYmd: dateYmd,
    location: INSTITUTIONAL_META.planta,
    tankCode: 'T-23-01',
    contractRef: `Contrato N° 4600141942 · ${COMPUTOS_DOCUMENT_META.codigoDocumento} ${COMPUTOS_DOCUMENT_META.revision}`,
    subject:
      'Revisión Técnica de Cómputos Métricos, Brechas de Alcance, Pruebas NDT/Espuma (6.17.1), Numeración Múltiple 6.18 y Solicitud a Gerencia Técnica — Tanque T-23-01',
    documentStatus: 'Emitida para Revisión y Pronunciamiento',
    residentEngineer: 'Ing. Danny Sánchez',
    operationsManager: 'Ing. Samuel Gill',
    pdvsaRepresentative: 'Ing. Gustavo Fajardo',
    planningSiho: 'Ing. Yrania Blanco / Coord. SIHO-A',
    executiveSummary:
      'En reunión técnica de revisión del alcance contractual del Tanque T-23-01 (techo cónico, Ø 33,53 m × H 14,63 m, servicio Diésel) frente a los cómputos métricos GTEC-IM-ET-2023-009 Rev. 4, se identificaron brechas críticas que requieren aclaratoria o adendum antes de ejecutar las etapas de inspección, reparación y pruebas: ausencia contractual de ambulancia y caja de vacío (Vacuum Box); inclusión expresa de la partida 6.10.8 (20 m) en Piso y omisión de partidas de limpieza/lavado específico, ultrasonido (UT) y caja de vacío en piso y techo externo (6.11); incorporación del lavado de techo lado interno (6.12); articulación de la partida 6.2.7 (4.050 m²) dentro del cuerpo lado interno (6.8); inspección de soldaduras en escalera espiral (6.13) y baranda perimetral (6.14); aclaratoria de numeración de tuberías asociadas / contraincendios / espuma (6.15 y ref. 6.16); presentación del diseño esquematizado para la prueba de espuma Ø 4" (6.17.1); revisión de las múltiples numeraciones 6.18 / 6.17.x en la tabla impresa; y solicitud formal al Ing. Gustavo Fajardo (PDVSA) para requerir a la Gerencia Técnica evaluación y pronunciamiento normativo sobre el arreglo interno del sistema de espuma contra incendios del T-23-01.',
    formalRequestText:
      'Se solicita formalmente al Ing. Gustavo Fajardo (PDVSA) gestionar ante la Gerencia Técnica la evaluación de ingeniería y el pronunciamiento escrito sobre el arreglo interno del sistema de espuma contra incendios del Tanque T-23-01, determinando expresamente si dicha configuración cumple o no con las normas aplicables (NFPA 11, API 650, API 653, PDVSA IR-S-04 / GTEC). Dicho pronunciamiento deberá definir si procede adecuación, modificación o reemplazo, así como su partida de cobertura contractual y relación con la partida 6.17.1 (arreglo de prueba Ø 4") y 6.17.2 (adecuación del sistema de formación de espuma).',
    attendees: [
      {
        id: 'att-pdvsa',
        name: 'Ing. Gustavo Fajardo',
        role: 'Inspector / Representante PDVSA',
        organization: 'PDVSA — Planta de Distribución Guatire',
        attendance: 'Presencial',
      },
      {
        id: 'att-residente',
        name: 'Ing. Danny Sánchez',
        role: 'Ingeniero Residente',
        organization: INSTITUTIONAL_META.empresa,
        attendance: 'Presencial',
      },
      {
        id: 'att-operaciones',
        name: 'Ing. Samuel Gill',
        role: 'Gerencia de Operaciones',
        organization: INSTITUTIONAL_META.empresa,
        attendance: 'Presencial',
      },
      {
        id: 'att-planif',
        name: 'Ing. Yrania Blanco',
        role: 'Planificación y Control',
        organization: INSTITUTIONAL_META.empresa,
        attendance: 'Presencial',
      },
    ],
    scopePoints: [
      {
        id: 'pt-01',
        orden: 1,
        capituloRef: 'Contrato / SIHO',
        area: 'Ambulancia y Caja de Vacío',
        alcanceRevisado:
          'Verificación integral de la estructura de partidas contractuales aplicables al Tanque T-23-01.',
        brechaObservacion:
          'En el contrato vigente NO existe partida de ambulancia en sitio ni partida de caja de vacío (Vacuum Box). Se deja constancia para definición presupuestaria/contractual.',
        estado: 'Brecha Contractual',
        responsable: 'PDVSA / Gerencia Operaciones',
      },
      {
        id: 'pt-02',
        orden: 2,
        capituloRef: '6.10 · 6.10.8',
        area: 'Piso del Tanque (Visualización y Alcance)',
        alcanceRevisado:
          'Revisar el capítulo completo 6.10 (6.10.1 a 6.10.11). Incluir expresamente la partida 6.10.8: "Reparación de los cordones de soldaduras en las planchas del piso del tanque" (20 m).',
        brechaObservacion:
          'Según los cómputos métricos del piso faltan partidas explícitas de: limpieza, lavado específico de piso, pruebas de ultrasonido (UT) y caja de vacío (Vacuum Box).',
        estado: 'Brecha Contractual',
        responsable: 'Ing. Danny Sánchez / Ing. Gustavo Fajardo',
      },
      {
        id: 'pt-03',
        orden: 3,
        capituloRef: 'NDT · UT',
        area: 'Pruebas de Ultrasonido (UT)',
        alcanceRevisado:
          'Incluir ensayos de medición de espesores por ultrasonido (UT) conforme a API 653 / ASME Sec. V en piso, techo externo y zonas críticas del T-23-01.',
        brechaObservacion:
          'El cómputo 6.10 contempla LFET/MFL (6.10.1) y partículas magnéticas piso-pared (6.10.9), pero no refleja partidas independientes de ultrasonido (UT).',
        estado: 'Brecha Contractual',
        responsable: 'QA/QC · PDVSA',
      },
      {
        id: 'pt-04',
        orden: 4,
        capituloRef: '6.11',
        area: 'Techo Lado Externo',
        alcanceRevisado:
          'Partidas 6.11.1 a 6.11.7 (planchas A/SA-36 300 kg, soldadura 15 m, granallado 900 m², epoxi 900 m², poliuretano 900 m² y venteos Ø10"/Ø12").',
        brechaObservacion:
          'Faltan partidas de caja de vacío (Vacuum Box) y ultrasonido (UT) en techo externo. Se deja nota además de la errata editorial en 6.11.3 (tabla: 900 m² vs. texto alcance: "m³").',
        estado: 'Brecha Contractual',
        responsable: 'PDVSA / Planificación',
      },
      {
        id: 'pt-05',
        orden: 5,
        capituloRef: '6.12',
        area: 'Techo Lado Interno',
        alcanceRevisado:
          'Partidas 6.12.1 a 6.12.5 (remoción/reposición vigas IPN 350 kg, soldadura 20 m, granallado y epoxi 100% sólidos 2.600 m²).',
        brechaObservacion:
          'Incluir lavado de techo lado interno dentro de la secuencia de preparación previa a granallado/recubrimiento (conciliar con cobertura de partida 6.2.7).',
        estado: 'Incluido',
        responsable: 'Ing. Danny Sánchez',
      },
      {
        id: 'pt-06',
        orden: 6,
        capituloRef: '6.8 · 6.2.7',
        area: 'Cuerpo Lado Interno',
        alcanceRevisado:
          'Partidas 6.8.1 a 6.8.4 (picaduras 2 m², soldadura 10 m, granallado 1.550 m², epoxi 100% sólidos 1.550 m²). Incorporar el alcance del apartado 6.2.7.',
        brechaObservacion:
          'La partida 6.2.7 (4.050 m²: limpieza con agua y desengrasante SSPC-SP-1 a las paredes internas) articula piso, paredes y techo interno; precisar medición para evitar solapamientos o vacíos.',
        estado: 'Incluido',
        responsable: 'Ing. Danny Sánchez / QA-QC',
      },
      {
        id: 'pt-07',
        orden: 7,
        capituloRef: '6.9',
        area: 'Cuerpo Lado Externo',
        alcanceRevisado:
          'Partidas 6.9.1 a 6.9.5: reparación de soldaduras (5 m), limpieza abrasiva (1.550 m²), fondo epóxico (1.550 m²), poliuretano gris RAL 7001 (1.550 m²) e identificación normativa del tanque (1 act).',
        brechaObservacion:
          'Alcance completo en tabla Rev. 4; verificar liberación visual y DFT Sistema 9B (10 mils total).',
        estado: 'Incluido',
        responsable: 'Ing. Danny Sánchez',
      },
      {
        id: 'pt-08',
        orden: 8,
        capituloRef: '6.13',
        area: 'Escalera Espiral',
        alcanceRevisado:
          'Partidas 6.13.1 a 6.13.3 (granallado, fondo epóxico y poliuretano — 60 m²). Incluir inspección a nivel de soldadura.',
        brechaObservacion:
          'El cómputo solo refleja pintura; incorporar inspección técnica de soldaduras en peldaños, vigas de apoyo, ménsulas y plataforma de medición antes del recubrimiento.',
        estado: 'Aclaratoria / Revisión',
        responsable: 'QA/QC · Ing. Danny Sánchez',
      },
      {
        id: 'pt-09',
        orden: 9,
        capituloRef: '6.14',
        area: 'Baranda Perimetral',
        alcanceRevisado:
          'Partidas 6.14.1 a 6.14.3 (granallado, fondo epóxico y poliuretano amarillo RAL 1003 — 15 m²). Incluir inspección.',
        brechaObservacion:
          'Ejecutar inspección estructural y visual de postes, soldaduras de fijación, rodapiés y anclajes antes de aplicar esquema de pintura.',
        estado: 'Aclaratoria / Revisión',
        responsable: 'QA/QC · Ing. Danny Sánchez',
      },
      {
        id: 'pt-10',
        orden: 10,
        capituloRef: '6.15 / ref. 6.16',
        area: 'Tuberías Asociadas, Contraincendios y Espuma',
        alcanceRevisado:
          'Revisión de tuberías asociadas al tanque, líneas contraincendios y tuberías de espuma referidas en la reunión bajo apartado 6.16.',
        brechaObservacion:
          'Aclaratoria editorial Rev. 4: las tuberías de entrada, salida, espuma, drenaje y soportes (125 m²) figuran en 6.15 (6.15.1–6.15.3); el capítulo 6.16 corresponde a Plataforma de Maniobra de Válvulas (35 m²). Confirmar inclusión completa de líneas contraincendios.',
        estado: 'Aclaratoria / Revisión',
        responsable: 'Planificación / PDVSA',
      },
      {
        id: 'pt-11',
        orden: 11,
        capituloRef: '6.17.1',
        area: 'Arreglo para Prueba de Espuma Ø 4" y Diseño Esquemático',
        alcanceRevisado:
          'Partida 6.17.1: Fabricación, soldadura e instalación de arreglo para prueba del sistema de espuma contra incendio Ø 4" (1 act). Se adjunta diseño esquematizado conceptual en esta minuta.',
        brechaObservacion:
          'Esquema referencial incluido en esta minuta (spool bridado Ø 4", válvula de corte, manómetro PI, descarga/prueba y cámara de espuma). Requiere validación final de ingeniería PDVSA antes de fabricación.',
        estado: 'Aclaratoria / Revisión',
        responsable: 'Ing. Gustavo Fajardo / Gerencia Técnica',
      },
      {
        id: 'pt-12',
        orden: 12,
        capituloRef: '6.18 / 6.17.x',
        area: 'Revisión de Múltiples Numeraciones 6.18',
        alcanceRevisado:
          'Auditoría de códigos duplicados y desplazados entre la tabla impresa de cómputos métricos (pág. 11) y el índice/alcance de la especificación Rev. 4.',
        brechaObservacion:
          'En pág. 11 se repiten 6.17.1–6.17.4 bajo Obras Eléctricas (realmente 6.18.1–6.18.4) y se numera Obras Civiles como 6.18 / 6.18.1 (realmente 6.19.1). Rectificar antes de emisión de valuaciones.',
        estado: 'Aclaratoria / Revisión',
        responsable: 'Planificación / PDVSA',
      },
      {
        id: 'pt-13',
        orden: 13,
        capituloRef: '6.17 · NFPA 11',
        area: 'Solicitud Formal a Ing. Gustavo Fajardo → Gerencia Técnica',
        alcanceRevisado:
          'Evaluación y pronunciamiento normativo sobre el arreglo interno del sistema de espuma contra incendios del Tanque T-23-01.',
        brechaObservacion:
          'Pendiente respuesta oficial de Gerencia Técnica confirmando si el arreglo interno actual está o no en norma y cuál es el alcance/adecuación requerida.',
        estado: 'Acción PDVSA',
        responsable: 'Ing. Gustavo Fajardo (PDVSA)',
      },
    ],
    commitments: [
      {
        id: 'cmp-01',
        action:
          'Elevar solicitud formal ante la Gerencia Técnica para evaluación y pronunciamiento escrito sobre el cumplimiento normativo del arreglo interno del sistema de espuma contra incendios del Tanque T-23-01.',
        responsible: 'Ing. Gustavo Fajardo (PDVSA)',
        targetDate: '',
        status: 'Pendiente',
      },
      {
        id: 'cmp-02',
        action:
          'Definir cobertura contractual o adendum para ambulancia en sitio, caja de vacío (Vacuum Box) y pruebas de ultrasonido (UT) en piso y techo externo (6.10 y 6.11), además del lavado de techo lado interno (6.12).',
        responsible: 'PDVSA / Gerencia Operaciones',
        targetDate: '',
        status: 'Pendiente',
      },
      {
        id: 'cmp-03',
        action:
          'Ratificar formalmente la inclusión de la partida 6.10.8 (20 m) en Piso, el desglose de limpieza 6.2.7 (4.050 m²) en Cuerpo Interno (6.8) / Techo Interno (6.12) y la inspección de soldaduras en 6.13 y 6.14.',
        responsible: 'Ing. Gustavo Fajardo / Ing. Danny Sánchez',
        targetDate: '',
        status: 'En seguimiento',
      },
      {
        id: 'cmp-04',
        action:
          'Validar el diseño esquematizado del arreglo de prueba de espuma Ø 4" (partida 6.17.1) para autorizar fabricación, soldadura e instalación.',
        responsible: 'Gerencia Técnica / Ing. Gustavo Fajardo',
        targetDate: '',
        status: 'Pendiente',
      },
      {
        id: 'cmp-05',
        action:
          'Emitir fe de erratas / tabla corregida de códigos múltiples 6.18 vs. 6.17.1–6.17.4, Obras Civiles 6.19.1, tuberías 6.15 vs. plataforma 6.16 y unidad m²/m³ en 6.11.3.',
        responsible: 'Planificación / PDVSA',
        targetDate: '',
        status: 'Pendiente',
      },
    ],
    additionalNotes:
      'Nota de trazabilidad técnica: todas las descripciones, unidades y cantidades de referencia provienen directamente de la Especificación Técnica GTEC-IM-ET-2023-009 Rev. 4 (07/02/2025) cargada en el sistema. El diagrama esquemático de la partida 6.17.1 se presenta con carácter conceptual referencial hasta su aprobación definitiva por la Gerencia Técnica de PDVSA.',
    signatures: {},
    updatedAtIso: new Date().toISOString(),
  };
}

export function loadMinutaT2301State(todayYmd?: string): MinutaT2301State {
  const fallback = createInitialMinutaT2301State(todayYmd);
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(MINUTA_T2301_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<MinutaT2301State>;
    return {
      ...fallback,
      ...parsed,
      attendees: Array.isArray(parsed.attendees) ? parsed.attendees : fallback.attendees,
      scopePoints: Array.isArray(parsed.scopePoints) ? parsed.scopePoints : fallback.scopePoints,
      commitments: Array.isArray(parsed.commitments) ? parsed.commitments : fallback.commitments,
      signatures: parsed.signatures ?? {},
    };
  } catch {
    return fallback;
  }
}

export function saveMinutaT2301State(state: MinutaT2301State): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MINUTA_T2301_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}
