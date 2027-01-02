import {
  MmProgramCode,
  MmSystemCode,
  resolveMm001Binding,
} from './mmMantApi001Catalog';

export type TankId =
  | 'T-23-01'
  | 'T-23-02'
  | 'T-23-03'
  | 'T-23-04'
  | 'T-23-05'
  | 'T-23-06'
  | 'T-23-07'
  | 'T-23-08';

export type TankRoofKind = 'Cónico' | 'Flotante';
export type TankFuelKind = 'Diésel' | 'Gasolina' | 'Recuperación';

export interface TankTechMetadata {
  id: TankId;
  displayCode: string;
  label: string;
  planta: string;
  roofType: TankRoofKind;
  fuelType: TankFuelKind;
  diameterM: number;
  radiusM: number;
  heightM: number;
  volumeM3: number;
  volumeLiters: number;
  volumeBarrels: number;
  ventanaInicio: string;
  ventanaFin: string;
  desfaseDias: number;
  ordenCount: number;
  hhTotal: number;
}

export type PhaseId =
  | 'FASE_I'
  | 'FASE_II'
  | 'FASE_III'
  | 'FASE_IV'
  | 'FASE_V'
  | 'FASE_VI'
  | 'RUTINAS';

export type Modality = 'Preventivo' | 'Predictivo';
export type Priority = 'Crítica' | 'Alta' | 'Media';

export function normalizeModality(raw?: string | null): Modality {
  return raw === 'Predictivo' ? 'Predictivo' : 'Preventivo';
}

export interface PhaseGroupMeta {
  id: PhaseId;
  edt: string;
  roman: string;
  title: string;
  shortTitle: string;
  norma: string;
  daysPerTank: number;
  predecessors: string;
  cuadrillaBase: string;
  hhPerTankEdt: number;
  isRoutine?: boolean;
}

export interface ActivityArchetype {
  code: string; // 'P01'..'P24', 'RUT-M01', 'RUT-SCI01', 'RUT-INS01', 'RUT-STAA', 'RUT-HID01', 'CBM-*'
  edt: string; // '1.1'..'6.3' or routine EDT link
  phaseId: PhaseId;
  phaseLabel: string; // e.g. 'FASE I (1.1)'
  name: string;
  shortName: string;
  norma: string;
  formatoNormativo: string;
  formatoDescripcion: string;
  bannerTipo: string; // 'PARADA MAYOR FAST-TRACKING' | 'RUTINA EN SERVICIO'
  modality: Modality;
  priority: Priority;
  days: number;
  predecessors: string;
  hh: number;
  headcount: number;
  turno: string;
  permitType: string; // 'Trabajo en Frío' | 'Espacio Confinado' | 'Trabajo en Altura' | 'Trabajo en Caliente'
  permitCodeSuffix: string; // 'EDT11', ..., 'RUT-M01', ...
  cuadrilla: string;
  t2303StartOffsetDays: number; // relative to 2026-11-10 (Day 1 = offset 0). Ignored if fixedDates set.
  fixedDate?: string; // for routines/CBM on all 3 tanks (e.g. '2027-02-03')
  fixedDayNum?: number; // 86..93
  mmProgramCodes?: MmProgramCode[];
  mmSopSection?: string;
  mmSopId?: string;
  mmFrequencyCode?: string;
  mmSystemGroup?: MmSystemCode;
  equipos: string;
  herramientas: string;
  instrumentos: string;
  materiales: string;
  limitesSiaho: string;
  eppEspecializado: string;
  nivel4RoleTitle: string;
  nivel4Steps: string[];
  criterioQaQc: string;
}

export interface WorkOrder {
  otCode: string; // e.g. 'OT-23-01-P01', 'OT-23-02-RUT-M01'
  tank: TankId;
  archetypeCode: string;
  edt: string;
  phaseId: PhaseId;
  phaseLabel: string;
  name: string;
  norma: string;
  formatoNormativo: string;
  modality: Modality;
  priority: Priority;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  startDay: number;
  endDay: number;
  days: number;
  hh: number;
  headcount: number;
  turno: string;
  permitType: string;
  permisoSiaho: string; // e.g. 'PT-23-01-EDT11'
  cuadrilla: string;
  mmProgramCodes?: MmProgramCode[];
  mmSopSection?: string;
  mmSopId?: string;
  mmFrequencyCode?: string;
  mmSystemGroup?: MmSystemCode;
}

export interface LevelProcedureBlock {
  levelNum: string;
  levelTitle: string;
  roleTitle: string;
  scopeNote: string;
  steps: string[];
  epp: string;
}

export interface ConsolidatedHHRow {
  especialidad: string;
  hhDirectas: number;
  hhPermObra: number;
  totalHh: number;
  notas: string;
}

export interface PhaseTechSpec {
  fase: string;
  edtRange: string;
  procedimientos: string[];
  materiales: string[];
  equipos: string;
  herramientas: string;
  instrumentos: string;
}

export function withBaseUrl(relativePath: string): string {
  const rawBase =
    (typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
    '/';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${normalizedBase}${relativePath.replace(/^\/+/, '')}`;
}

export function normalizeAssetMediaUrl(rawUrl: string | undefined | null): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    /^https?:\/\//i.test(trimmed)
  ) {
    return trimmed;
  }
  const normalizedSlashes = trimmed.replace(/\\/g, '/');
  const marker = 'assets/aistudio/';
  const idx = normalizedSlashes.indexOf(marker);
  if (idx !== -1) {
    return withBaseUrl(normalizedSlashes.slice(idx));
  }
  return trimmed;
}

export function withExternalMediaUrl(relativePath: string): string {
  const cleanPath = relativePath.replace(/^\/+/, '');
  const rawExternalBase =
    (typeof import.meta !== 'undefined' &&
      (
        import.meta as unknown as {
          env?: { VITE_EXTERNAL_MEDIA_BASE_URL?: string };
        }
      ).env?.VITE_EXTERNAL_MEDIA_BASE_URL) ||
    '';
  const externalBase = rawExternalBase.trim().replace(/\/+$/, '');
  if (!externalBase) {
    return withBaseUrl(cleanPath);
  }
  if (/firebasestorage\.googleapis\.com\/v0\/b\/[^/]+\/o$/i.test(externalBase)) {
    return `${externalBase}/${encodeURIComponent(cleanPath)}?alt=media`;
  }
  return `${externalBase}/${cleanPath}`;
}

export const PLANT_GUATIRE_NAME =
  'Planta de Distribución y Llenado Guatire, Estado Miranda';

export const DEFAULT_TANK_ID: TankId = 'T-23-01';

export const INSTITUTIONAL_META = {
  empresa: 'Inversora La Experta B.G., C.A.',
  rif: 'RIF J-410856882',
  officialLogoPath: withBaseUrl('assets/aistudio/official_logo_hd.png'),
  sistema: 'SGM API 653 — Sistema de Gestión de Mantenimiento Mayor',
  planta: PLANT_GUATIRE_NAME,
  documentoMaster: 'DOC-SGM-653-20261117',
  selloCodigo: 'DOC-SGM-653-2026 · REV-01',
  residente: 'Ing. Sánchez Danny',
  planificador: 'Ing. Yrania Blanco',
  tanques: [
    'T-23-01',
    'T-23-02',
    'T-23-03',
    'T-23-04',
    'T-23-05',
    'T-23-06',
    'T-23-07',
    'T-23-08',
  ] as TankId[],
  inicioCampana: '2026-11-10',
  emision: '2026-11-17',
  normativaRectora: 'API 653 · API 650 · ASME Sec. V, VIII y IX',
  normasAuxiliares:
    'API 510/570 · API 2000 · API RP 575/2003/2350 · API 2015/2016 · OSHA 1910.147 · ISA-5.1 · IEC 61511 · SSPC-NACE SP0169 · NFPA 11/15/25/30/70B/326/780 · ISO 18434-1 · ISO 10816-3',
  totalOrdenes: 256,
  distribucionModalidad: '192 / 64',
  distribucionDetalle: 'Preventivo (Limpieza e Inspección) / Predictivo',
  totalHhCampana: 21632,
  jornada: 'Jornada 8h–11h · Fast-Tracking cada 14 días (8 Tanques Guatire)',
  rutaCriticaBaseDias: 55,
  totalCampanaDias: 163,
  hhDirectasTanqueBase: 2624,
  hhPermObraTanqueBase: 912,
  hhTotalTanqueBase: 3536,
  hhProyeccionCampanaEdt: 28288,
  pdfOrdenesPath: withExternalMediaUrl(
    'assets/aistudio/Ordenes_Programadas_Normativas_T2303_T2208_T2209_2026-11-10__1__d0f143c1.pdf'
  ),
  pdfEdtPath: withExternalMediaUrl(
    'assets/aistudio/EDT_Cronograma_Especificaciones_Tanques_API653_beb550c3.pdf'
  ),
  pdfManualMaestroPath: withExternalMediaUrl(
    'assets/aistudio/Manual_Maestro_de_Mantenimiento_Preventivo_y_Predictivo__Sector_Petrolero__86cc6c3e.pdf'
  ),
  pdfComputosMetricosPath: withExternalMediaUrl(
    'assets/aistudio/EETT_TKO1_GTR_1__8b6327ce.pdf'
  ),
  pdfMedidasTanquesPath: withExternalMediaUrl(
    'assets/aistudio/MEDIDAS_TANQUES_ac42261e.pdf'
  ),
  pdfPtsHidrostaticaT2307Path: withExternalMediaUrl(
    'assets/aistudio/Copia_de_PTS_Prueba_Hidrostatica_Tanque_T23-07_7ed543b7.pdf'
  ),
  imgOrganigramaPath: withBaseUrl('assets/aistudio/IMG_20261205_123110_765_21c3fcf9.jpg'),
};

export function normalizeTankId(raw?: string | null): TankId {
  if (!raw) return DEFAULT_TANK_ID;
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '-');
  if ((INSTITUTIONAL_META.tanques as string[]).includes(cleaned)) {
    return cleaned as TankId;
  }
  if (cleaned === 'T-2303' || cleaned === '2303' || cleaned === '23-03') {
    return 'T-23-03';
  }
  const withoutPrefix = cleaned.replace(/^T-?/, '');
  const matched = INSTITUTIONAL_META.tanques.find(
    (t) => t.replace('T-', '') === withoutPrefix
  );
  return matched ?? DEFAULT_TANK_ID;
}

export const TANK_INFO: Record<TankId, TankTechMetadata> = {
  'T-23-01': {
    id: 'T-23-01',
    displayCode: 'T 23-01',
    label: 'Tanque T 23-01 (Diésel · Cónico · Frente 1)',
    planta: PLANT_GUATIRE_NAME,
    roofType: 'Cónico',
    fuelType: 'Diésel',
    diameterM: 33.528,
    radiusM: 16.764,
    heightM: 14.643,
    volumeM3: 12928.14621,
    volumeLiters: 12928146.21,
    volumeBarrels: 81823.71017,
    ventanaInicio: '2026-11-10',
    ventanaFin: '2026-12-25',
    desfaseDias: 0,
    ordenCount: 32,
    hhTotal: 2704,
  },
  'T-23-02': {
    id: 'T-23-02',
    displayCode: 'T 23-02',
    label: 'Tanque T 23-02 (Diésel · Cónico · Frente 2 · +14d)',
    planta: PLANT_GUATIRE_NAME,
    roofType: 'Cónico',
    fuelType: 'Diésel',
    diameterM: 39.624,
    radiusM: 19.812,
    heightM: 14.643,
    volumeM3: 18056.66702,
    volumeLiters: 18056667.02,
    volumeBarrels: 114282.7026,
    ventanaInicio: '2026-11-24',
    ventanaFin: '2027-01-08',
    desfaseDias: 14,
    ordenCount: 32,
    hhTotal: 2704,
  },
  'T-23-03': {
    id: 'T-23-03',
    displayCode: 'T 23-03',
    label: 'Tanque T 23-03 (Gasolina · Flotante · Frente 3 · +28d)',
    planta: PLANT_GUATIRE_NAME,
    roofType: 'Flotante',
    fuelType: 'Gasolina',
    diameterM: 42.672,
    radiusM: 21.336,
    heightM: 14.643,
    volumeM3: 20941.45997,
    volumeLiters: 20941459.97,
    volumeBarrels: 132540.8859,
    ventanaInicio: '2026-12-08',
    ventanaFin: '2027-01-22',
    desfaseDias: 28,
    ordenCount: 32,
    hhTotal: 2704,
  },
  'T-23-04': {
    id: 'T-23-04',
    displayCode: 'T 23-04',
    label: 'Tanque T 23-04 (Gasolina · Flotante · Frente 4 · +42d)',
    planta: PLANT_GUATIRE_NAME,
    roofType: 'Flotante',
    fuelType: 'Gasolina',
    diameterM: 36.576,
    radiusM: 18.288,
    heightM: 14.656,
    volumeM3: 15399.22167,
    volumeLiters: 15399221.67,
    volumeBarrels: 97463.4283,
    ventanaInicio: '2026-12-22',
    ventanaFin: '2027-02-05',
    desfaseDias: 42,
    ordenCount: 32,
    hhTotal: 2704,
  },
  'T-23-05': {
    id: 'T-23-05',
    displayCode: 'T 23-05',
    label: 'Tanque T 23-05 (Gasolina · Flotante · Frente 5 · +56d)',
    planta: PLANT_GUATIRE_NAME,
    roofType: 'Flotante',
    fuelType: 'Gasolina',
    diameterM: 36.576,
    radiusM: 18.288,
    heightM: 14.643,
    volumeM3: 15385.56243,
    volumeLiters: 15385562.43,
    volumeBarrels: 97376.97739,
    ventanaInicio: '2027-01-05',
    ventanaFin: '2027-02-19',
    desfaseDias: 56,
    ordenCount: 32,
    hhTotal: 2704,
  },
  'T-23-06': {
    id: 'T-23-06',
    displayCode: 'T 23-06',
    label: 'Tanque T 23-06 (Gasolina · Flotante · Frente 6 · +70d)',
    planta: PLANT_GUATIRE_NAME,
    roofType: 'Flotante',
    fuelType: 'Gasolina',
    diameterM: 36.576,
    radiusM: 18.288,
    heightM: 14.618,
    volumeM3: 15359.29465,
    volumeLiters: 15359294.65,
    volumeBarrels: 97210.72563,
    ventanaInicio: '2027-01-19',
    ventanaFin: '2027-03-05',
    desfaseDias: 70,
    ordenCount: 32,
    hhTotal: 2704,
  },
  'T-23-07': {
    id: 'T-23-07',
    displayCode: 'T 23-07',
    label: 'Tanque T 23-07 (Gasolina · Flotante · Frente 7 · +84d)',
    planta: PLANT_GUATIRE_NAME,
    roofType: 'Flotante',
    fuelType: 'Gasolina',
    diameterM: 27.432,
    radiusM: 13.716,
    heightM: 14.656,
    volumeM3: 8662.06219,
    volumeLiters: 8662062.19,
    volumeBarrels: 54823.17842,
    ventanaInicio: '2027-02-02',
    ventanaFin: '2027-03-19',
    desfaseDias: 84,
    ordenCount: 32,
    hhTotal: 2704,
  },
  'T-23-08': {
    id: 'T-23-08',
    displayCode: 'T 23-08',
    label: 'Tanque T 23-08 (Recuperación · Cónico · Frente 8 · +98d)',
    planta: PLANT_GUATIRE_NAME,
    roofType: 'Cónico',
    fuelType: 'Recuperación',
    diameterM: 7.62,
    radiusM: 3.81,
    heightM: 7.315,
    volumeM3: 333.5916489,
    volumeLiters: 333591.6489,
    volumeBarrels: 2111.33955,
    ventanaInicio: '2027-02-16',
    ventanaFin: '2027-04-02',
    desfaseDias: 98,
    ordenCount: 32,
    hhTotal: 2704,
  },
};

export const PHASE_GROUPS: PhaseGroupMeta[] = [
  {
    id: 'FASE_I',
    edt: '1.0',
    roman: 'FASE I',
    title: 'PREPARACIÓN, SANEAMIENTO Y DESGASIFICACIÓN',
    shortTitle: 'Preparación y Saneamiento',
    norma: 'API 2015 / API 2016',
    daysPerTank: 12,
    predecessors: '—',
    cuadrillaBase: 'Sup. Limpieza, Técnicos Saneamiento, Sup. SIAHO',
    hhPerTankEdt: 464,
  },
  {
    id: 'FASE_II',
    edt: '2.0',
    roman: 'FASE II',
    title: 'INSPECCIÓN TÉCNICA Y EVALUACIÓN DE INTEGRIDAD',
    shortTitle: 'Inspección y NDT API 653',
    norma: 'API 653 / ASME Sec. V',
    daysPerTank: 7,
    predecessors: '1.5',
    cuadrillaBase: 'Inspectores QA/QC Nivel II/III NDT + Asistentes',
    hhPerTankEdt: 208,
  },
  {
    id: 'FASE_III',
    edt: '3.0',
    roman: 'FASE III',
    title: 'REHABILITACIÓN MECÁNICA Y ESTRUCTURAL',
    shortTitle: 'Rehabilitación Mecánica',
    norma: 'API 653 / ASME Sec. IX',
    daysPerTank: 15,
    predecessors: '2.4, 2.5',
    cuadrillaBase: 'Sup. Mecánico, Soldadores 6G, Fabricadores',
    hhPerTankEdt: 1040,
  },
  {
    id: 'FASE_IV',
    edt: '4.0',
    roman: 'FASE IV',
    title: 'MANTENIMIENTO DE SISTEMAS CRÍTICOS',
    shortTitle: 'Sistemas Críticos y SCI',
    norma: 'API 650 Anexo H / NFPA',
    daysPerTank: 6,
    predecessors: '3.3',
    cuadrillaBase: 'Técnicos Sistemas Críticos, Tuberos, Ayudantes',
    hhPerTankEdt: 256,
  },
  {
    id: 'FASE_V',
    edt: '5.0',
    roman: 'FASE V',
    title: 'PROTECCIÓN ANTICORROSIVA (SAND BLASTING Y PINTURA)',
    shortTitle: 'Sand Blasting y Pintura',
    norma: 'SSPC / NACE / API 652',
    daysPerTank: 12,
    predecessors: '3.2, 4.1',
    cuadrillaBase: 'Sup. Sand Blasting, Arenadores, Pintores, QA/QC',
    hhPerTankEdt: 512,
  },
  {
    id: 'FASE_VI',
    edt: '6.0',
    roman: 'FASE VI',
    title: 'PRUEBAS FINALES, CIERRE Y ENTREGA',
    shortTitle: 'Pruebas Finales y Entrega',
    norma: 'API 653 Sec. 12 y 13',
    daysPerTank: 5,
    predecessors: '4.2, 4.3, 5.4',
    cuadrillaBase: 'Ing. Residente, Inspector QA/QC, Sup. Mecánico',
    hhPerTankEdt: 144,
  },
  {
    id: 'RUTINAS',
    edt: 'CBM',
    roman: 'RUTINAS Y CBM',
    title: 'RUTINAS EN SERVICIO Y CONTROL PREDICTIVO (MM-MANT-API-001)',
    shortTitle: 'Rutinas MM-001 y CBM',
    norma: 'API 653 Sec. 6 · API RP 2350 · NFPA 11/25 · ISO 10816-3 · NACE SP0169',
    daysPerTank: 8,
    predecessors: '6.3',
    cuadrillaBase: 'Inspectores API 653, Instrumentistas ATG/PLC, Técnicos SCI/STAA, Analistas CBM',
    hhPerTankEdt: 112,
    isRoutine: true,
  },
];

const BASE_ACTIVITY_ARCHETYPES: ActivityArchetype[] = [
  // ================= FASE I =================
  {
    code: 'P01',
    edt: '1.1',
    phaseId: 'FASE_I',
    phaseLabel: 'FASE I (1.1)',
    name: 'Aislamiento de proceso (Bloqueo, etiquetado e instalación de bridas ciegas)',
    shortName: 'Aislamiento de proceso LOTO y bridas ciegas',
    norma: 'OSHA 1910.147 / API 2015',
    formatoNormativo: 'FMT-SGM-LOTO-1910',
    formatoDescripcion:
      'Formato Normativo de Bloqueo LOTO y Cegado Positivo (OSHA 1910.147 / API 2015)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Crítica',
    days: 2,
    predecessors: '—',
    hh: 80,
    headcount: 5,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Trabajo en Frío',
    permitCodeSuffix: 'EDT11',
    cuadrilla: '1 Sup. Mecánico + 2 Tuberos + 2 Ayudantes',
    t2303StartOffsetDays: 0, // 2026-11-10..11-11 (Día 1-2)
    equipos:
      'Camión de vacío o unidad de recolección de drenaje cerrado, Andamios certificados para acceso a boquillas elevadas',
    herramientas:
      'Llaves de golpe antichispa (bronce-berilio), Separadores hidráulicos de bridas, Torquímetros manuales e hidráulicos calibrados, Pinzas porta-candados múltiples (hasps) y etiquetas LOTO',
    instrumentos:
      'Explosímetro multigas calibrado (O₂, LEL, H₂S, CO), Manómetro patrón para verificar presión cero (0 PSI) en purgas, Multímetro / detector de ausencia de tensión CAT IV',
    materiales:
      'Bridas ciegas (raquetas) ASTM A516 Gr.70 con mango identificador visible, Empacaduras espirometálicas SS316/grafito y grafitadas, Espárragos ASTM A193 B7 con tuercas A194 2H, Lubricante antiadherente (anti-seize) libre de cobre/níquel según servicio, Bandejas de contención secundaria y paños absorbentes oleofílicos',
    limitesSiaho:
      'LEL = 0% en entorno inmediato de brida antes de desatornillar; H₂S < 10 ppm.',
    eppEspecializado:
      'Guantes de nitrilo largo resistentes a hidrocarburos; Careta facial transparente sobre casco contra salpicaduras; Delantal impermeable químico durante apertura inicial de bridas',
    nivel4RoleTitle: '1 Sup. Mecánico + 2 Tuberos + 2 Ayudantes',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Identificar en P&ID y diagrama unifilar todas las válvulas de succión, descarga, drenajes, recirculación, espuma e interruptores de mezcladores/bombas.',
      'Despresurizar, drenar a sistema cerrado y aplicar candados/tarjetas LOTO personales en actuadores, válvulas y seccionadores CCM.',
      'Aflojar en cruz los espárragos de las bridas lado tanque manteniendo cuña separadora antichispa.',
      'Insertar bridas ciegas (raquetas) certificadas ASME 150#/300# con empacaduras espirometálicas nuevas y espárragos ASTM A193 B7 lubricados.',
      'Aplicar torque cruzado controlado y registrar en Matriz de Cegado Positivo firmada por Operaciones y SIAHO.',
    ],
    criterioQaQc:
      'Torque cruzado verificado, 100% bridas ciegas registradas y energía cero certificada.',
  },
  {
    code: 'P02',
    edt: '1.2',
    phaseId: 'FASE_I',
    phaseLabel: 'FASE I (1.2)',
    name: 'Trasiego de afluentes remanentes hacia tanques operativos',
    shortName: 'Trasiego de afluentes remanentes',
    norma: 'API 2015',
    formatoNormativo: 'FMT-SGM-SIAHO-2015',
    formatoDescripcion:
      'Formato Normativo de Saneamiento, Ventilación y Espacio Confinado (API 2015 / API 2016)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Alta',
    days: 3,
    predecessors: '1.1',
    hh: 120,
    headcount: 5,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Trabajo en Frío',
    permitCodeSuffix: 'EDT12',
    cuadrilla: '1 Sup. Limpieza + 2 Operadores Bomba + 2 Ayudantes',
    t2303StartOffsetDays: 2, // 2026-11-12..11-14 (Día 3-5)
    equipos:
      'Bombas neumáticas de doble diafragma (AODD) certificadas Zona 0/1, Bombas centrífugas antiexplosión Ex d con arrestallamas, Compresor de aire de servicio con trampa de agua',
    herramientas:
      'Llaves de tubo antiexplosión y llaves camlock, Picas y cables de puesta a tierra con pinzas de bronce, Mangueras antiestáticas de succión/descarga de 3" y 4"',
    instrumentos:
      'Telurómetro / comprobador de continuidad de puesta a tierra, Manómetro de descarga 0–150 PSI y caudalímetro portátil, Explosímetro multigas en zona de venteo y bomba',
    materiales:
      'Juntas camlock de Viton y abrazaderas de seguridad anti-latigazo (whip checks), Diques portátiles de contención secundaria bajo bombas y acoples, Absorbentes oleofílicos granulados y en mantas',
    limitesSiaho:
      'LEL = 0% en periferia de bombas; control estricto de vapores en descarga.',
    eppEspecializado:
      'Guantes de nitrilo largo; Respirador media cara con cartuchos para vapores orgánicos (OV); Traje impermeable tipo PVC en caso de acople/desacople húmedo',
    nivel4RoleTitle: '1 Sup. Limpieza + 2 Operadores Bomba + 2 Ayudantes',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Aterrizar eléctricamente bombas de trasiego, mangueras antiestáticas y tanque receptor verificando continuidad (< 10 Ohm).',
      'Conectar manguera certificada con acoples camlock asegurados desde boquilla de drenaje bajo hasta múltiple de trasiego.',
      'Iniciar bombeo controlado monitoreando presión de descarga, temperatura y ausencia de cavitación.',
      'Aplicar inyección controlada de agua de lavado o diluyente aprobado para movilizar fracción pesada hacia el sumidero.',
      'Cerrar válvulas al detectar pérdida de succión por aire y confirmar volumen transferido con Operaciones.',
    ],
    criterioQaQc:
      'Atmósfera certificada estable: O₂ 19.5–23.5%, LEL 0%, H₂S < 10 ppm, CO < 25 ppm; fondo libre de borra.',
  },
  {
    code: 'P03',
    edt: '1.3',
    phaseId: 'FASE_I',
    phaseLabel: 'FASE I (1.3)',
    name: 'Apertura de manholes y ventilación forzada (desgasificación)',
    shortName: 'Apertura de manholes y ventilación forzada',
    norma: 'API 2015 / API 2016',
    formatoNormativo: 'FMT-SGM-SIAHO-2015',
    formatoDescripcion:
      'Formato Normativo de Saneamiento, Ventilación y Espacio Confinado (API 2015 / API 2016)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Crítica',
    days: 2,
    predecessors: '1.2',
    hh: 80,
    headcount: 5,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Espacio Confinado',
    permitCodeSuffix: 'EDT13',
    cuadrilla: '1 Sup. Limpieza + 2 Técnicos + 2 Ayudantes',
    t2303StartOffsetDays: 5, // 2026-11-15..11-16 (Día 6-7)
    equipos:
      'Extractores neumáticos Venturi certificados con puesta a tierra, Sopladores axiales antiexplosión con ductos flexibles antiestáticos, Pescante / diferencial de cadena de 1 Ton para tapas de manhole',
    herramientas:
      'Llaves antichispa de bronce-berilio, Sondas de muestreo telescópicas de 3 metros, Barreras de señalización y candados de restricción de entrada',
    instrumentos:
      'Explosímetro multigas con bomba de muestreo motorizada, Anemómetro para verificar renovaciones de aire por hora (≥ 10 ACH), Tubos colorimétricos / sensor PID para benceno (TLV < 0.5 ppm)',
    materiales:
      'Cinta de peligro "ESPACIO CONFINADO — NO ENTRAR", Empacaduras provisionales o protectores de borde de manhole, Cables de aterramiento para extractores',
    limitesSiaho:
      'Objetivo para habilitar ingreso: O₂ 19.5–23.5%, LEL = 0%, H₂S < 10 ppm, CO < 25 ppm.',
    eppEspecializado:
      'Equipo de respiración autónomo (SCBA) en espera o respirador Full-Face OV/AG durante apertura inicial; Arnés cuerpo completo si se interviene en manholes de techo (> 1.80 m); Guantes de nitrilo y protección auditiva doble cerca de extractores Venturi',
    nivel4RoleTitle: '1 Sup. Limpieza + 2 Técnicos + 2 Ayudantes',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Aflojar pernos de tapas de manholes de pared (sector inferior opuesto al viento) y manholes de techo utilizando herramientas antichispa.',
      'Retirar tapas con pescante/grúa pequeña y asegurar área perimetral contra acceso no autorizado.',
      'Instalar extractores neumáticos tipo Venturi en manholes de techo (extracción) e ingresos de aire limpio en manholes de pared (efecto chimenea).',
      'Realizar barrido continuo de aire durante 24–48 horas midiendo concentración de LEL, O₂ y H₂S cada 2 horas desde el exterior mediante sonda telescópica.',
      'Mantener encendido continuo de ventilación forzada durante toda la permanencia de personal en obra.',
    ],
    criterioQaQc:
      'Atmósfera certificada estable: O₂ 19.5–23.5%, LEL 0%, H₂S < 10 ppm, CO < 25 ppm; fondo libre de borra.',
  },
  {
    code: 'P04',
    edt: '1.4',
    phaseId: 'FASE_I',
    phaseLabel: 'FASE I (1.4)',
    name: 'Limpieza interna profunda, extracción de borra y gestión aguas aceitosas',
    shortName: 'Limpieza interna profunda y extracción de borra',
    norma: 'API 2016',
    formatoNormativo: 'FMT-SGM-SIAHO-2015',
    formatoDescripcion:
      'Formato Normativo de Saneamiento, Ventilación y Espacio Confinado (API 2015 / API 2016)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Alta',
    days: 4,
    predecessors: '1.3',
    hh: 160,
    headcount: 5,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Espacio Confinado',
    permitCodeSuffix: 'EDT14',
    cuadrilla: '1 Sup. Limpieza + 4 Operadores Limpieza',
    t2303StartOffsetDays: 7, // 2026-11-17..11-20 (Día 8-11)
    equipos:
      'Hidrolavadora industrial diésel/eléctrica (3,000–5,000 PSI), Bombas neumáticas doble diafragma y camión Vacuum certificado, Luminarias portátiles antiexplosión Ex 24V con transformador exterior',
    herramientas:
      'Lanzas de hidrojetting con boquillas rotativas y válvula de hombre muerto, Palas, escobas y haraganes antichispa (bronce-berilio / polímero), Mangueras de alta presión certificadas con fundas de protección (whip socks)',
    instrumentos:
      'Detector multigas portátil personal (uno por frente interno) con alarma sonora/luminosa, Manómetro de presión en bomba de hidrojetting',
    materiales:
      'Desengrasante industrial biodegradable base agua, Tambores metálicos/plásticos de 55 gal con tapa hermética para lodos, Bolsas de alta resistencia, absorbentes oleofílicos y mantas de contención',
    limitesSiaho:
      'O₂ 19.5–23.5% · LEL = 0% (evacuación automática si LEL ≥ 1%) · H₂S < 10 ppm.',
    eppEspecializado:
      'Traje impermeable completo Tyvek / PVC sellado en muñecas y tobillos; Botas de goma caña alta con puntera de acero y protección metatarsal (para operador de lanza); Respirador Full-Face con cartuchos OV/AG o suministro de aire línea D según nivel de vapores; Guantes de nitrilo largo de alta resistencia química',
    nivel4RoleTitle: '1 Sup. Limpieza + 4 Operadores Limpieza',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Confirmar permiso de Espacio Confinado activo, vigía exterior registrado y líneas de iluminación Ex 12V/24V instaladas.',
      'Reblandecer y empujar la borra pesada hacia el sumidero usando palas antichispa y rastrillos de goma, succionando con bomba AODD/camión vacío.',
      'Ejecutar lavado por hidrojetting a 3,500–5,000 PSI en láminas de piso, cordones de soldadura, patas de techo y primeros 2 m de pared.',
      'Aplicar desengrasante biodegradable y realizar enjuague final con agua a baja presión y aspirado completo de agua residual.',
      'Segregar, envasar y pesar todos los lodos petrolizados y aguas aceitosas para trazabilidad ambiental hasta planta de tratamiento.',
    ],
    criterioQaQc:
      'Atmósfera certificada estable: O₂ 19.5–23.5%, LEL 0%, H₂S < 10 ppm, CO < 25 ppm; fondo libre de borra.',
  },
  {
    code: 'P05',
    edt: '1.5',
    phaseId: 'FASE_I',
    phaseLabel: 'FASE I (1.5)',
    name: 'Medición de gases (LEL, H₂S, O₂, CO) y certificación espacio confinado',
    shortName: 'Medición de gases y certificación espacio confinado',
    norma: 'API 2015 / NFPA 326',
    formatoNormativo: 'FMT-SGM-SIAHO-2015',
    formatoDescripcion:
      'Formato Normativo de Saneamiento, Ventilación y Espacio Confinado (API 2015 / API 2016)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Crítica',
    days: 1,
    predecessors: '1.4',
    hh: 24,
    headcount: 3,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Espacio Confinado',
    permitCodeSuffix: 'EDT15',
    cuadrilla: '1 Sup. SIAHO + 2 Técnicos Rescate/Gases',
    t2303StartOffsetDays: 11, // 2026-11-21 (Día 12)
    equipos:
      'Trípode de rescate con malacate y línea retráctil de 3 vías, 2 equipos SCBA de 30–45 min en estación de rescate exterior',
    herramientas:
      'Sondas rígidas y mangueras de aspiración Tygon, Radios intrínsecamente seguros (IS) canal dedicado SIAHO-Rescate',
    instrumentos:
      'Explosímetros multigas 4/5 sensores con bomba integrada (O₂, LEL, H₂S, CO, PID), Cilindro de gas patrón de calibración y regulador de flujo',
    materiales:
      'Tarjetas de autorización verde/roja para manholes, Formatos físicos de registro atmosférico horario y control de ingreso',
    limitesSiaho:
      'O₂: 19.5–23.5% | LEL: 0% | H₂S: < 10 ppm | CO: < 25 ppm.',
    eppEspecializado:
      'Arnés de rescate cuerpo completo con argolla dorsal y hombros; Equipo SCBA disponible para equipo de rescate SIAHO; Detector personal portátil de gases en zona de respiración',
    nivel4RoleTitle: '1 Sup. SIAHO + 2 Técnicos Rescate/Gases',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Realizar bump-test (prueba de respuesta con gas patrón) y verificar fecha de calibración vigente de los explosímetros.',
      'Apagar brevemente ventilación forzada 15 minutos antes de la prueba estática para evaluar emanación residual de incrustaciones o grietas.',
      'Medir O₂, LEL, H₂S y CO en tres niveles (superior, medio e inferior) y en el interior de pontones y sumidero.',
      'Reactivar ventilación forzada y emitir Certificado de Espacio Confinado (y pre-certificado de Trabajo en Caliente si LEL = 0%).',
      'Documentar lecturas horarias en bitácora SIAHO visible en el acceso principal del tanque.',
    ],
    criterioQaQc:
      'Atmósfera certificada estable: O₂ 19.5–23.5%, LEL 0%, H₂S < 10 ppm, CO < 25 ppm; fondo libre de borra.',
  },

  // ================= FASE II =================
  {
    code: 'P06',
    edt: '2.1',
    phaseId: 'FASE_II',
    phaseLabel: 'FASE II (2.1)',
    name: 'Inspección visual detallada (asentamientos, deformaciones, soldaduras)',
    shortName: 'Inspección visual detallada API 653',
    norma: 'API 653 Sec. 4 y 6',
    formatoNormativo: 'FMT-SGM-NDT-653',
    formatoDescripcion:
      'Formato Normativo de Inspección Técnica y Ensayos No Destructivos (API 653 / ASME Sec. V)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Alta',
    days: 2,
    predecessors: '1.5',
    hh: 32,
    headcount: 2,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Trabajo en Altura',
    permitCodeSuffix: 'EDT21',
    cuadrilla: '1 Inspector API 653 + 1 Asistente Técnico',
    t2303StartOffsetDays: 12, // 2026-11-22..11-23 (Día 13-14)
    equipos:
      'Banco móvil de calibración de válvulas P-V (en mantenimiento semestral)',
    herramientas:
      'Llaves combinadas y cepillos suaves no abrasivos para arrestallamas, Linterna intrínsecamente segura y espejo de inspección telescópico',
    instrumentos:
      'Explosímetro multigas personal (obligatorio en techo), Binoculares de inspección y galga simple de separación de sellos, Cámara fotográfica Ex',
    materiales:
      'Empacaduras de viton/neopreno para tapas de válvulas P-V, Solvente dieléctrico / limpiador para celdas de arrestallamas, Grasa lubricante para bisagras y vástagos expuestos',
    limitesSiaho:
      'LEL = 0%, H₂S < 10 ppm en zona de venteo de válvulas P-V.',
    eppEspecializado:
      'Detector personal de 4 gases en solapa; Arnés cuerpo completo si se desciende a cubierta inferior del techo flotante (> 1.80 m)',
    nivel4RoleTitle: '1 Inspector API 653 + 1 Asistente Técnico',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Recorrer el anillo de cimentación, dique de contención y base del tanque buscando fisuras, socavación, humedad o fugas bajo el anillo anular.',
      'Inspeccionar estado de escaleras, plataformas, válvulas de bloqueo, puesta a tierra y pintura externa buscando ampollamiento o delaminación.',
      'Verificar desde plataforma de techo el libre movimiento de platos y guías de válvulas P-V y limpiar mallas/celdas de arrestallamas.',
      'Confirmar operatividad del drenaje de agua pluvial del techo flotante y verificar brechas visibles de sellos primarios/secundarios.',
      'Registrar hallazgos en formato mensual API 653 Anexo C para programación preventiva (Limpieza e Inspección).',
    ],
    criterioQaQc:
      'Equipos calibrados con bloque patrón certificado; mapeo 100% MFL/UT/MT/PT y cálculo de tasa de corrosión RCA emitido.',
  },
  {
    code: 'P07',
    edt: '2.2',
    phaseId: 'FASE_II',
    phaseLabel: 'FASE II (2.2)',
    name: 'Escaneo magnético de láminas de piso (MFL)',
    shortName: 'Escaneo magnético de piso (MFL)',
    norma: 'API 653 / ASME Sec. V',
    formatoNormativo: 'FMT-SGM-NDT-653',
    formatoDescripcion:
      'Formato Normativo de Inspección Técnica y Ensayos No Destructivos (API 653 / ASME Sec. V)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Predictivo',
    priority: 'Crítica',
    days: 2,
    predecessors: '2.1',
    hh: 64,
    headcount: 4,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Espacio Confinado',
    permitCodeSuffix: 'EDT22',
    cuadrilla: '2 Inspectores NDT + 2 Ayudantes',
    t2303StartOffsetDays: 14, // 2026-11-24..11-25 (Día 15-16)
    equipos:
      'Escáner MFL (Magnetic Flux Leakage) de piso con batería Ex y carro de borde, Placa patrón de calibración certificada del mismo espesor nominal',
    herramientas:
      'Escobas suaves, trapos y tiza calderera para demarcación sobre chapa',
    instrumentos:
      'Detector ultrasónico de fallas A-Scan/B-Scan con transductor dual, Galgas mecánicas pit-gauge para profundidad de picaduras superiores',
    materiales:
      'Gel acoplante ultrasónico hidrosoluble, Cinta métrica de replanteo y marcadores permanentes de alto contraste',
    limitesSiaho: 'LEL = 0%, O₂ 19.5–23.5%, H₂S < 10 ppm.',
    eppEspecializado:
      'Guantes resistentes a impacto/atrapamiento; Rodilleras industriales y gafas claras antiempañantes',
    nivel4RoleTitle: '2 Inspectores NDT + 2 Ayudantes',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Dividir el plano del fondo en cuadrículas y calibrar el escáner MFL con placa patrón con defectos artificiales (20%, 40%, 60%, 80% pérdida).',
      'Ejecutar barrido traslapado al 100% en todas las láminas de piso (y escáner manual de borde en franjas adyacentes a pared).',
      'Corroborar toda indicación ≥ 30% de pérdida mediante Ultrasonido A-Scan/B-Scan discriminando entre corrosión superior (top-side) e inferior (soil-side).',
      'Calcular el Espesor Remanente Mínimo (MRT) proyectado por tasa de corrosión (Cr = (t_inicial - t_actual)/años) según API 653 Sec. 4.4.',
    ],
    criterioQaQc:
      'Equipos calibrados con bloque patrón certificado; mapeo 100% MFL/UT/MT/PT y cálculo de tasa de corrosión RCA emitido.',
  },
  {
    code: 'P08',
    edt: '2.3',
    phaseId: 'FASE_II',
    phaseLabel: 'FASE II (2.3)',
    name: 'Medición de espesores por ultrasonido (UT) en envolvente y techo',
    shortName: 'Medición de espesores UT en envolvente y techo',
    norma: 'API 653 / ASME Sec. V',
    formatoNormativo: 'FMT-SGM-NDT-653',
    formatoDescripcion:
      'Formato Normativo de Inspección Técnica y Ensayos No Destructivos (API 653 / ASME Sec. V)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Predictivo',
    priority: 'Alta',
    days: 2,
    predecessors: '2.1',
    hh: 48,
    headcount: 3,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Trabajo en Altura',
    permitCodeSuffix: 'EDT23',
    cuadrilla: '2 Inspectores NDT + 1 Ayudante',
    t2303StartOffsetDays: 14, // 2026-11-24..11-25 (Día 15-16)
    equipos:
      'Escalera telescópica certificada / robot crawler magnético o acceso por escalera de tanque',
    herramientas:
      'Rascadores de pintura puntual y cepillo de alambre suave',
    instrumentos:
      'Medidor ultrasónico digital A-Scan con función Through-Coat (eco-eco), Bloque patrón escalonado de acero al carbono certificado',
    materiales:
      'Gel acoplante ultrasónico de alta viscosidad (para superficies verticales), Retoque de pintura puntual en zonas raspadas (en servicio)',
    limitesSiaho: 'LEL = 0% en proximidad a bocas de techo o manholes.',
    eppEspecializado:
      'Arnés cuerpo completo con doble eslinga; Guantes táctiles de nitrilo para manejo de transductor',
    nivel4RoleTitle: '2 Inspectores NDT + 1 Ayudante',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Definir estaciones CML (Condition Monitoring Locations) en los 4 cuadrantes cardinales desde la virola #1 hasta el anillo de coronamiento, boquillas y pontones.',
      'Calibrar el medidor UT con bloque escalonado ASTM A36 (calibración en dos puntos) y limpiar el punto de contacto.',
      'Tomar lecturas en modo A-Scan / eco-a-eco (cuando hay pintura adherida) registrando mínimo 5 mediciones por estación.',
      'Calcular t_min por virola según API 653 Sec. 4.3.3 y actualizar curva predictiva de vida remanente para definir próximo intervalo.',
    ],
    criterioQaQc:
      'Equipos calibrados con bloque patrón certificado; mapeo 100% MFL/UT/MT/PT y cálculo de tasa de corrosión RCA emitido.',
  },
  {
    code: 'P09',
    edt: '2.4',
    phaseId: 'FASE_II',
    phaseLabel: 'FASE II (2.4)',
    name: 'Pruebas de Partículas Magnéticas (MT) y Tintes Penetrantes (PT)',
    shortName: 'Ensayos MT y PT en soldaduras críticas',
    norma: 'ASME Sec. V Art. 6 y 7',
    formatoNormativo: 'FMT-SGM-NDT-653',
    formatoDescripcion:
      'Formato Normativo de Inspección Técnica y Ensayos No Destructivos (API 653 / ASME Sec. V)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Predictivo',
    priority: 'Crítica',
    days: 2,
    predecessors: '2.2, 2.3',
    hh: 48,
    headcount: 3,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Espacio Confinado',
    permitCodeSuffix: 'EDT24',
    cuadrilla: '2 Inspectores NDT + 1 Ayudante',
    t2303StartOffsetDays: 16, // 2026-11-26..11-27 (Día 17-18)
    equipos:
      'Yugos electromagnéticos AC/DC articulados con pesa patrón de verificación, Lámparas de luz negra UV-A (si se emplea método fluorescente)',
    herramientas:
      'Cepillos circulares de acero, trapos sin pelusa y regletas de medición',
    instrumentos:
      'Radiómetro UV-A / Luxómetro digital (≥ 1,000 lux en inspección visible), Termómetro de superficie (rango válido PT: 10–52 °C)',
    materiales:
      'Aerosol de contraste blanco, partículas magnéticas negras/fluorescentes, Kit PT certificado (Limpiador, Penetrante, Revelador bajo contenido haluros/azufre)',
    limitesSiaho: 'LEL = 0% · O₂ 19.5–23.5%.',
    eppEspecializado:
      'Respirador media cara con cartuchos para vapores orgánicos (durante aerosol PT); Guantes de nitrilo y gafas protectoras UV-A (si método fluorescente)',
    nivel4RoleTitle: '2 Inspectores NDT + 1 Ayudante',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Limpiar la soldadura interna y externa de unión pared-fondo y cuellos de boquillas mediante cepillado mecánico hasta acero limpio.',
      'Para MT: verificar fuerza de levantamiento del yugo electromagnético (4.5 kg en AC), aplicar contraste blanco, magnetizar en dos direcciones perpendiculares y rociar partículas.',
      'Para PT (superficies no ferromagnéticas o geometría compleja): limpiar, aplicar penetrante rojo/fluorescente (dwell time 10–15 min), remover exceso y aplicar revelador.',
      'Evaluar indicaciones bajo criterios de aceptación ASME Sec. VIII Div. 1 / API 653 y emitir reporte fotográfico de hallazgos.',
    ],
    criterioQaQc:
      'Equipos calibrados con bloque patrón certificado; mapeo 100% MFL/UT/MT/PT y cálculo de tasa de corrosión RCA emitido.',
  },
  {
    code: 'P10',
    edt: '2.5',
    phaseId: 'FASE_II',
    phaseLabel: 'FASE II (2.5)',
    name: 'Prueba de estanqueidad neumática en pontones de techo flotante',
    shortName: 'Prueba neumática en pontones de techo flotante',
    norma: 'API 650 Anexo C / API 653',
    formatoNormativo: 'FMT-SGM-NDT-653',
    formatoDescripcion:
      'Formato Normativo de Inspección Técnica y Ensayos No Destructivos (API 653 / ASME Sec. V)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Predictivo',
    priority: 'Alta',
    days: 1,
    predecessors: '2.1',
    hh: 16,
    headcount: 2,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Trabajo en Frío',
    permitCodeSuffix: 'EDT25',
    cuadrilla: '1 Inspector QA/QC + 1 Técnico',
    t2303StartOffsetDays: 14, // 2026-11-24 (Día 15)
    equipos:
      'Compresor portátil con regulador de baja presión y válvula de seguridad',
    herramientas:
      'Tapas roscadas/bridadas de prueba con manómetro y acople rápido, Brochas aplicadoras de jabonadura',
    instrumentos:
      'Manómetro patrón rango 0–15 PSI (resolución 0.1 PSI), Explosímetro multigas',
    materiales:
      'Solución jabonosa de alta sensibilidad, Empacaduras nuevas para tapas de inspección de pontón al finalizar',
    limitesSiaho:
      'LEL = 0% dentro y fuera del pontón antes de inyectar aire.',
    eppEspecializado:
      'Goggles de seguridad y guantes de vaqueta; Arnés si se verifica borde externo de pontón en altura',
    nivel4RoleTitle: '1 Inspector QA/QC + 1 Técnico',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Medir gases internos de cada compartimiento de pontón mediante sonda antes de presurizar.',
      'Instalar tapa de prueba con válvula reguladora, válvula de alivio calibrada a 3.5 PSI y manómetro de baja presión.',
      'Inyectar aire limpio y seco gradualmente hasta alcanzar 2.0–3.0 PSI (nunca exceder diseño del pontón).',
      'Aplicar solución jabonosa en todas las soldaduras del pontón y mantener presión estable por 15 minutos registrando cualquier caída.',
    ],
    criterioQaQc:
      'Equipos calibrados con bloque patrón certificado; mapeo 100% MFL/UT/MT/PT y cálculo de tasa de corrosión RCA emitido.',
  },

  // ================= FASE III =================
  {
    code: 'P11',
    edt: '3.1',
    phaseId: 'FASE_III',
    phaseLabel: 'FASE III (3.1)',
    name: 'Replanteo, corte y reemplazo de láminas corroídas en piso',
    shortName: 'Reemplazo de láminas corroídas en piso',
    norma: 'API 653 Sec. 9.10',
    formatoNormativo: 'FMT-SGM-SOL-653IX',
    formatoDescripcion:
      'Formato Normativo de Rehabilitación Estructural y Soldeo Calificado (API 653 Sec. 9 / ASME Sec. IX)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Crítica',
    days: 6,
    predecessors: '2.4',
    hh: 480,
    headcount: 10,
    turno: 'Extendido (07:00-19:00)',
    permitType: 'Trabajo en Caliente',
    permitCodeSuffix: 'EDT31',
    cuadrilla: '1 Sup. Mec. + 3 Fabricadores + 3 Soldadores + 3 Ayud.',
    t2303StartOffsetDays: 18, // 2026-11-28..12-03 (Día 19-24)
    equipos:
      'Máquinas de soldar multiproceso 400A con porta-electrodos aislados, Equipos de corte por plasma y oxicorte con válvulas anti-retroceso, Hornos portátiles mantenedores de electrodos bajo hidrógeno (120–150 °C), Camión grúa / carrito pórtico para izaje de láminas hacia manhole o puerta de limpieza',
    herramientas:
      'Esmeriles angulares 4½" y 7", piquetas y cepillos de acero al carbono, Perros hidráulicos, cuñas de armado, prensas C y niveles láser/burbuja, Punzón de marcaje y reglas metálicas de trazado',
    instrumentos:
      'Pinza amperimétrica para verificar amperaje del WPS, Pirómetro láser para temperatura de precalentamiento e interpase, Galgas de soldadura Bridge Cam y Hi-Lo',
    materiales:
      'Láminas de acero ASTM A36 / A283 Gr. C con certificado de calidad 3.1, Electrodos revestidos AWS E6010 (1/8") y E7018 (1/8", 5/32"), Discos de corte, desbaste, láminas flap y grata circular, Oxígeno, acetileno/propano, arena lavada seca para relleno de base',
    limitesSiaho:
      'LEL = 0% estricto · O₂ 19.5–23.5% · extracción activa de humos metálicos.',
    eppEspecializado:
      'Careta de soldar fotosensible adaptable a casco (tono 10–12); Peto, mangas, capucha y polainas de carnaza ignífuga; Guantes largos de soldador y respirador media cara con filtros P100 para humos metálicos',
    nivel4RoleTitle: '1 Sup. Mec. + 3 Fabricadores + 3 Soldadores + 3 Ayud.',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Demarcar en sitio las placas condenadas según plano MFL cumpliendo distancias mínimas entre soldaduras exigidas por API 653 Sec. 9.10.',
      'Cortar con plasma/oxicorte manteniendo margen de seguridad respecto a las vigas/anillo y retirar las láminas deterioradas.',
      'Saneamiento, nivelación y compactación del colchón arenoso impregnado bajo la placa retirada (aplicando arena limpia/asfalto según diseño).',
      'Presentar láminas nuevas ASTM A36 / A283 Gr. C (1/4" o 5/16"), alinear traslapes o juntas a tope con banda de respaldo y puntear.',
      'Soldar en secuencia alternada (paso peregrino) con E6010/E7018 bajo WPS calificado controlando temperatura entre pases, esmerilar y liberar por VT/PT y Vacuum Box.',
    ],
    criterioQaQc:
      'Soldadores 6G/estructurales calificados, WPS/PQR vigente, control visual VT 100% sin socavación/poros, MT/PT pase raíz aprobado.',
  },
  {
    code: 'P12',
    edt: '3.2',
    phaseId: 'FASE_III',
    phaseLabel: 'FASE III (3.2)',
    name: 'Instalación de parches de refuerzo (lap patches) y soldadura esp.',
    shortName: 'Parches de refuerzo (lap patches) en piso',
    norma: 'API 653 / ASME Sec. IX',
    formatoNormativo: 'FMT-SGM-SOL-653IX',
    formatoDescripcion:
      'Formato Normativo de Rehabilitación Estructural y Soldeo Calificado (API 653 Sec. 9 / ASME Sec. IX)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Alta',
    days: 5,
    predecessors: '3.1',
    hh: 320,
    headcount: 8,
    turno: 'Extendido (07:00-19:00)',
    permitType: 'Trabajo en Caliente',
    permitCodeSuffix: 'EDT32',
    cuadrilla: '2 Fabricadores + 4 Soldadores 6G + 2 Ayudantes',
    t2303StartOffsetDays: 24, // 2026-12-04..12-08 (Día 25-29)
    equipos:
      'Máquinas de soldar SMAW 400A y hornos porta-electrodos, Extractores portátiles de humos de soldadura',
    herramientas:
      'Esmeriles angulares 4½" y 7", Perros de armado, gatos hidráulicos de 10 Ton y martillos de escoria',
    instrumentos:
      'Calibrador de filete de soldadura (Fillet Weld Gauge), Medidor UT para confirmar espesor sano en borde donde apoya el parche',
    materiales:
      'Platinas/láminas pre-cortadas ASTM A36 (1/4" / 5/16") con esquinas redondeadas R ≥ 2", Electrodos AWS E7018 de 1/8" y 5/32" bajo hidrógeno, Discos de desbaste y cepillos copa de alambre',
    limitesSiaho: 'LEL = 0% · O₂ 19.5–23.5%.',
    eppEspecializado:
      'Careta fotosensible + gafas claras debajo para esmerilado; Peto, mangas y polainas de carnaza + guantes de soldador; Respirador P100 para humos metálicos',
    nivel4RoleTitle: '2 Fabricadores + 4 Soldadores 6G + 2 Ayudantes',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Preparar el contorno de cada parche con dimensiones mínimas (≥ 6" x 6" o 12" en zona crítica) y radios de esquina mínimos de 2" (50 mm).',
      'Desbastar la superficie receptora del piso hasta metal brillante en la franja perimetral donde asentará el filete de soldadura.',
      'Asegurar contacto íntimo sin luz entre parche y lámina base usando gatos/perros hidráulicos y soldar en dos pases continuos todo el perímetro.',
      'Verificar tamaño de pierna de filete y ausencia de socavación o poros superficiales con MT/PT (asistencia QA/QC) y Vacuum Box.',
    ],
    criterioQaQc:
      'Soldadores 6G/estructurales calificados, WPS/PQR vigente, control visual VT 100% sin socavación/poros, MT/PT pase raíz aprobado.',
  },
  {
    code: 'P13',
    edt: '3.3',
    phaseId: 'FASE_III',
    phaseLabel: 'FASE III (3.3)',
    name: 'Rehabilitación de pared, pontones y soportes de techo flotante',
    shortName: 'Rehabilitación pared, pontones y techo flotante',
    norma: 'API 653 Sec. 9.2 - 9.11',
    formatoNormativo: 'FMT-SGM-SOL-653IX',
    formatoDescripcion:
      'Formato Normativo de Rehabilitación Estructural y Soldeo Calificado (API 653 Sec. 9 / ASME Sec. IX)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Crítica',
    days: 4,
    predecessors: '2.5',
    hh: 192,
    headcount: 6,
    turno: 'Extendido (07:00-19:00)',
    permitType: 'Trabajo en Caliente',
    permitCodeSuffix: 'EDT33',
    cuadrilla: '2 Fabricadores + 2 Soldadores + 2 Ayudantes',
    t2303StartOffsetDays: 15, // 2026-11-25..11-28 (Día 16-19)
    equipos:
      'Andamios multidireccionales certificados y diferenciales de cadena, Máquinas de soldar multiproceso GTAW/SMAW y equipo de oxicorte',
    herramientas:
      'Esmeriles, biseladoras portátiles, prensas de alineación fuerte (strongbacks), Torquímetros y llaves de golpe',
    instrumentos:
      'Nivel óptico / láser rotativo para horizontalidad del techo flotante, Manómetro 0–15 PSI para re-prueba neumática de pontón, Equipo Radiográfico (RT) o Ultrasonido Angular (PAUT) para insertos en pared',
    materiales:
      'Placas de acero ASTM A516 Gr. 70 / A36 roladas al radio del tanque, Tubería Schedule 80 para patas soporte y pasadores de acero inoxidable, Electrodos E7018 / aporte ER70S-2 y gases argón/oxígeno/acetileno',
    limitesSiaho:
      'LEL = 0% dentro de tanque y dentro de cada compartimiento de pontón intervenido.',
    eppEspecializado:
      'Equipo completo de soldador (careta, peto, mangas, guantes, respirador P100); Arnés cuerpo completo con doble eslinga ignífuga (Kevlar/Nomex) para trabajos en andamio',
    nivel4RoleTitle: '2 Fabricadores + 2 Soldadores + 2 Ayudantes',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Asegurar puntales temporales/andamios cuando se intervenga en patas de soporte y nivelar elevación del techo en posición alta/baja.',
      'Para insertos en pared, cortar ventana con esquinas redondeadas (R ≥ 6") y biselar a 30–35° según WPS API 653.',
      'Reemplazar láminas superiores o soldaduras fisuradas en pontones verificando posteriormente con prueba neumática a 2–3 PSI sin burbujas.',
      'Reemplazar pines de bloqueo, camisas o zapatas de patas soporte dañadas y engrasar correderas.',
    ],
    criterioQaQc:
      'Soldadores 6G/estructurales calificados, WPS/PQR vigente, control visual VT 100% sin socavación/poros, MT/PT pase raíz aprobado.',
  },
  {
    code: 'P14',
    edt: '3.4',
    phaseId: 'FASE_III',
    phaseLabel: 'FASE III (3.4)',
    name: 'Mantenimiento de boquillas, escaleras helicoidales y plataformas',
    shortName: 'Mantenimiento de boquillas, escaleras y plataformas',
    norma: 'API 653 Sec. 9.9 / API 650',
    formatoNormativo: 'FMT-SGM-SOL-653IX',
    formatoDescripcion:
      'Formato Normativo de Rehabilitación Estructural y Soldeo Calificado (API 653 Sec. 9 / ASME Sec. IX)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Media',
    days: 3,
    predecessors: '3.3',
    hh: 48,
    headcount: 2,
    turno: 'Extendido (07:00-19:00)',
    permitType: 'Trabajo en Altura',
    permitCodeSuffix: 'EDT34',
    cuadrilla: '1 Fabricador + 1 Soldador',
    t2303StartOffsetDays: 19, // 2026-11-29..12-01 (Día 20-22)
    equipos:
      'Camión cesta / andamio certificado exterior, Máquina de soldar 300/400A y oxicorte',
    herramientas: 'Escuadras, niveles, prensas C, esmeriles y llave de torque',
    instrumentos:
      'Manómetro 0–30 PSI para prueba neumática de placa de refuerzo (repad), Kit MT/PT y galga de filete',
    materiales:
      'Rejilla grating galvanizada antideslizante, ángulos y tubería ASTM A53 para barandas, Bridas ASME B16.5 Weld Neck y placas repad con agujero testigo, Electrodos E6010 / E7018',
    limitesSiaho:
      'LEL = 0% en envolvente exterior e interior de boquilla intervenida.',
    eppEspecializado:
      'Arnés ignífugo con doble eslinga y absorbedor de impacto; Careta de soldar + peto/guantes de cuero',
    nivel4RoleTitle: '1 Fabricador + 1 Soldador',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Desmontar peldaños grating deformados, tramos de pasamanos corroídos y rodapiés en escalera helicoidal y plataforma superior.',
      'Fabricar e instalar nuevos tramos con perfiles ASTM A36 verificando continuidad de soldadura y altura reglamentaria de baranda (1.07 m).',
      'En boquillas con cara de brida picada, cortar y soldar cuello/brida Weld Neck nueva con placa de refuerzo (repad) y orificio testigo 1/4" NPT.',
      'Ejecutar prueba neumática de repad (15 PSI con jabonadura) y ensayo MT/PT en soldadura cuello-pared.',
    ],
    criterioQaQc:
      'Soldadores 6G/estructurales calificados, WPS/PQR vigente, control visual VT 100% sin socavación/poros, MT/PT pase raíz aprobado.',
  },

  // ================= FASE IV =================
  {
    code: 'P15',
    edt: '4.1',
    phaseId: 'FASE_IV',
    phaseLabel: 'FASE IV (4.1)',
    name: 'Desmontaje y sustitución de sellos primarios y secundarios de techo',
    shortName: 'Sustitución de sellos primarios y secundarios',
    norma: 'API 650 Anexo H / API 653',
    formatoNormativo: 'FMT-SGM-MEC-650H',
    formatoDescripcion:
      'Formato Normativo de Sellos de Techo Flotante y Drenaje Articulado (API 650 Anexo H)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Alta',
    days: 3,
    predecessors: '3.3',
    hh: 96,
    headcount: 4,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Trabajo en Altura',
    permitCodeSuffix: 'EDT41',
    cuadrilla: '2 Técnicos Sistemas Críticos + 2 Ayudantes',
    t2303StartOffsetDays: 19, // 2026-11-29..12-01 (Día 20-22)
    equipos:
      'Andamios perimetrales o plataforma de trabajo sobre cubierta, Líneas de vida horizontales certificadas en borde de techo',
    herramientas:
      'Llaves combinadas y de trinquete milimétricas/pulgadas, Remachadoras industriales neumáticas/manuales, Cizallas manuales para corte de lámina y cuchillas retráctiles, Galgas calibradas API (1/8", 1/2", 1-1/2") para verificación de luz de sello',
    instrumentos:
      'Explosímetro multigas en zona del sello anular, Flexómetro calibrado y galgas pasa/no-pasa de brecha de sello',
    materiales:
      'Kit de sello primario de zapata mecánica y membrana de Viton/Poliuretano, Sello secundario elastomérico de alta resistencia UV/hidrocarburos, Tornillería, tuercas autofrenantes y flejes en acero inoxidable AISI 304/316, Sellador elastomérico resistente a hidrocarburos en juntas de empalme',
    limitesSiaho:
      'LEL = 0% en espacio del borde anular antes y durante montaje.',
    eppEspecializado:
      'Arnés cuerpo completo (4 argollas) con doble eslinga y absorbedor de impacto; Guantes anticorte nivel 4 para manipulación de zapatas y flejes metálicos',
    nivel4RoleTitle: '2 Técnicos Sistemas Críticos + 2 Ayudantes',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Asegurar nivel estable del techo flotante sobre patas o andamios certificados y verificar ausencia de vapores en espacio anular.',
      'Desmontar flejes de acero inoxidable, sello secundario tipo limpiador (wiper) y zapata metálica del sello primario.',
      'Limpiar la pista de deslizamiento de la pared interna del tanque eliminando óxido suelto y residuos de crudo seco.',
      'Instalar nuevo sello primario mecánico (zapatas galvanizadas/inox + cortina de Viton/Uretano) verificando presión uniforme contra pared.',
      'Montar sello secundario con traslapes sellados y realizar prueba de galga (1/8" y 1/2") al 100% de la circunferencia.',
    ],
    criterioQaQc:
      'Galga 1/8" sin luz excesiva en todo el perímetro del sello.',
  },
  {
    code: 'P16',
    edt: '4.2',
    phaseId: 'FASE_IV',
    phaseLabel: 'FASE IV (4.2)',
    name: 'Reparación y prueba hidrostática de drenaje articulado de techo',
    shortName: 'Reparación y prueba de drenaje articulado',
    norma: 'API 650 Anexo H',
    formatoNormativo: 'FMT-SGM-MEC-650H',
    formatoDescripcion:
      'Formato Normativo de Sellos de Techo Flotante y Drenaje Articulado (API 650 Anexo H)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Alta',
    days: 2,
    predecessors: '3.3',
    hh: 64,
    headcount: 4,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Espacio Confinado',
    permitCodeSuffix: 'EDT42',
    cuadrilla: '2 Tuberos + 2 Ayudantes',
    t2303StartOffsetDays: 19, // 2026-11-29..11-30 (Día 20-21)
    equipos:
      'Bomba manual/eléctrica de prueba hidrostática, Diferencial de cadena y caballetes de tubería',
    herramientas:
      'Llaves Stillson, llaves de cadena, cortatubos, extractores de rodamientos',
    instrumentos:
      'Manómetro calibrado 0–100 PSI con certificado vigente, Calibrador Vernier para pistas de sellos',
    materiales:
      'Kits de sellos Viton y esferas/rodamientos de acero inoxidable para swivel joints, Tubería 4" Sch 40/80 ASTM A106 Gr. B y codos de radio largo, Grasa grafitada resistente a hidrocarburos',
    limitesSiaho: 'LEL = 0% · O₂ 19.5–23.5%.',
    eppEspecializado:
      'Guantes mecánicos reforzados contra atrapamiento; Careta facial de seguridad durante presurización hidrostática',
    nivel4RoleTitle: '2 Tuberos + 2 Ayudantes',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Desconectar el drenaje articulado desde el sumidero de techo hasta la boquilla de salida en pared y retirar el conjunto.',
      'Desarmar las juntas giratorias (swivel joints), inspeccionar pistas de bolas/rodamientos y reemplazar tramos de tubería 4" corroídos.',
      'Instalar sellos nuevos de Viton, rodamientos lubricados y reensamblar verificando giro suave sin rozamiento en todo el recorrido vertical del techo.',
      'Ejecutar prueba hidrostática a 50 PSI durante 60 minutos confirmando caída de presión cero antes de reconectar.',
    ],
    criterioQaQc:
      'Prueba hidrostática a 50 PSI x 60 min sin caída de presión ni fugas.',
  },
  {
    code: 'P17',
    edt: '4.3',
    phaseId: 'FASE_IV',
    phaseLabel: 'FASE IV (4.3)',
    name: 'Mantenimiento de cámaras de espuma y anillos Sistema Contra Incendio',
    shortName: 'Cámaras de espuma y anillos Contra Incendio',
    norma: 'NFPA 11 / NFPA 15 / NFPA 25',
    formatoNormativo: 'FMT-SGM-SCI-NFPA',
    formatoDescripcion:
      'Formato Normativo de Mantenimiento y Pruebas Sistema Contra Incendio (NFPA 11 / 15 / 25)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Crítica',
    days: 3,
    predecessors: '3.4',
    hh: 96,
    headcount: 4,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Trabajo en Altura',
    permitCodeSuffix: 'EDT43',
    cuadrilla: '2 Técnicos SCI + 2 Ayudantes',
    t2303StartOffsetDays: 22, // 2026-12-02..12-04 (Día 23-25)
    equipos:
      'Andamio multidireccional certificado adosado a borde superior de pared, Bomba de prueba hidrostática y manómetros patrón',
    herramientas:
      'Llaves Stillson, llaves combinadas y extractores de boquillas, Cepillos de bronce y agujas calibradas de limpieza de orificios',
    instrumentos:
      'Manómetros calibrados 0–300 PSI en múltiple de prueba y cámara, Calibrador Vernier para verificar diámetro de placas de orificio',
    materiales:
      'Discos de ruptura de vidrio borosilicato calibrados, Empacaduras de neopreno/grafito para cámaras de espuma y bridas SCI, Boquillas aspersoras de bronce de repuesto y cinta PTFE / sellador roscas',
    limitesSiaho:
      'LEL = 0% en coronamiento de tanque; permiso de altura vigente.',
    eppEspecializado:
      'Arnés cuerpo completo con doble eslinga y absorbedor de impacto; Careta facial contra proyecciones de agua/óxido durante destape y prueba de flujo',
    nivel4RoleTitle: '2 Técnicos SCI + 2 Ayudantes',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Aislar válvulas de diluvio/alimentación del tanque y desmontar tapas de inspección de cámaras de espuma y deflectores.',
      'Retirar placas de orificio, filtros tipo canasta y discos de ruptura de vidrio fracturados o envejecidos; limpiar incrustaciones.',
      'Desmontar y destapar todas las boquillas aspersoras del anillo de enfriamiento superior verificando ángulo de cobertura hacia la pared.',
      'Instalar nuevos discos de ruptura calibrados (15–25 PSI), empacaduras y cerrar cámaras con torque uniforme.',
      'Ejecutar prueba hidrostática y prueba de flujo con agua limpia (previo al cierre o con deflector protegido) verificando presión residual.',
    ],
    criterioQaQc:
      'Discos de ruptura nuevos, boquillas despejadas y prueba de flujo/presión SCI conforme.',
  },

  // ================= FASE V =================
  {
    code: 'P18',
    edt: '5.1',
    phaseId: 'FASE_V',
    phaseLabel: 'FASE V (5.1)',
    name: 'Limpieza abrasiva (Sand Blasting) interna y externa',
    shortName: 'Limpieza abrasiva (Sand Blasting) SSPC-SP10',
    norma: 'SSPC-SP10 / NACE No. 2',
    formatoNormativo: 'FMT-SGM-REC-SSPC',
    formatoDescripcion:
      'Formato Normativo de Granallado SSPC-SP10 y Control de Revestimiento (SSPC-PA2 / NACE SP0188)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Alta',
    days: 5,
    predecessors: '3.2',
    hh: 240,
    headcount: 6,
    turno: 'Extendido (07:00-19:00)',
    permitType: 'Espacio Confinado',
    permitCodeSuffix: 'EDT51',
    cuadrilla: '1 Sup. + 3 Arenadores + 2 Tolberos/Ayudantes',
    t2303StartOffsetDays: 29, // 2026-12-09..12-13 (Día 30-34)
    equipos:
      'Compresores diésel 375–750 CFM con post-enfriador y separador ciclónico, Tolvas presurizadas de granallado (600 lbs) y aspiradoras industriales HEPA/neumáticas, Deshumidificador industrial para control de humedad dentro del tanque',
    herramientas:
      'Boquillas Venturi de carburo de tungsteno (#6 / #7), Mangueras de granallado antiestáticas con acoples externos y seguro, Válvula de hombre muerto neumática en porta-boquilla',
    instrumentos:
      'Sicrómetro giratorio / termohigrómetro digital (HR y punto de rocío), Termómetro de contacto / IR para temperatura de chapa, Cinta Testex (Extra Coarse) + micrómetro de resorte y comparador visual Keane-Tator / ISO 8503',
    materiales:
      'Abrasivo mineral angular libre de sílice (escoria de cobre/carbón o granate 20/40 mesh), Desengrasante SSPC-SP1 y papel secante blanco (ASTM D4285), Lonas de contención de polvo y sacos Big-Bag para disposición de abrasivo usado',
    limitesSiaho:
      'Aire respirable en escafandra: CO < 10 ppm, O₂ 20.5–21.5%. Interior tanque: LEL = 0%.',
    eppEspecializado:
      'Escafandra certificada de chorro abrasivo con suministro de aire respirable Grado D y regulador de temperatura; Traje de lona/cuero grueso para arenador y delantal frontal reforzado; Guantes de cuero largo de alta resistencia a la abrasión y protección auditiva doble (tapón + copa)',
    nivel4RoleTitle: '1 Sup. + 3 Arenadores + 2 Tolberos/Ayudantes',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Verificar ausencia total de grasas/aceites (SSPC-SP1) y confirmar punto de rocío (mínimo +3 °C sobre temperatura de chapa y HR < 85%).',
      'Instalar compresores con post-enfriadores, trampas de humedad/aceite (prueba de papel secante ASTM D4285) y deshumidificadores internos.',
      'Ejecutar granallado con abrasivo angular libre de sílice a 95–100 PSI en boquilla logrando grado SSPC-SP10 y perfil de anclaje 2.5–3.5 mils.',
      'Aspirar industrialmente y sopletear con aire seco libre de aceite toda la granalla gastada y polvo residual (EDT 5.2).',
      'Aplicar imprimante inmediatamente antes de que ocurra oxidación súbita (flash rust), dentro de la ventana máxima de 4 horas.',
    ],
    criterioQaQc:
      'Grado SSPC-SP10 metal casi blanco, perfil Testex 2.5–3.5 mils, DFT epóxico 12–16 mils (SSPC-PA2) y Holiday Test 100% aprobado.',
  },
  {
    code: 'P19',
    edt: '5.2',
    phaseId: 'FASE_V',
    phaseLabel: 'FASE V (5.2)',
    name: 'Control de perfil de anclaje y limpieza de polvo residual',
    shortName: 'Control de perfil de anclaje Testex y limpieza',
    norma: 'ASTM D4417 / SSPC-PA2',
    formatoNormativo: 'FMT-SGM-REC-SSPC',
    formatoDescripcion:
      'Formato Normativo de Granallado SSPC-SP10 y Control de Revestimiento (SSPC-PA2 / NACE SP0188)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Alta',
    days: 1,
    predecessors: '5.1',
    hh: 24,
    headcount: 3,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Espacio Confinado',
    permitCodeSuffix: 'EDT52',
    cuadrilla: '1 Inspector QA/QC + 2 Ayudantes',
    t2303StartOffsetDays: 34, // 2026-12-14 (Día 35)
    equipos:
      'Compresores diésel 375–750 CFM con post-enfriador y separador ciclónico, Tolvas presurizadas de granallado (600 lbs) y aspiradoras industriales HEPA/neumáticas, Deshumidificador industrial para control de humedad dentro del tanque',
    herramientas:
      'Boquillas Venturi de carburo de tungsteno (#6 / #7), Mangueras de granallado antiestáticas con acoples externos y seguro, Válvula de hombre muerto neumática en porta-boquilla',
    instrumentos:
      'Sicrómetro giratorio / termohigrómetro digital (HR y punto de rocío), Termómetro de contacto / IR para temperatura de chapa, Cinta Testex (Extra Coarse) + micrómetro de resorte y comparador visual Keane-Tator / ISO 8503',
    materiales:
      'Abrasivo mineral angular libre de sílice (escoria de cobre/carbón o granate 20/40 mesh), Desengrasante SSPC-SP1 y papel secante blanco (ASTM D4285), Lonas de contención de polvo y sacos Big-Bag para disposición de abrasivo usado',
    limitesSiaho:
      'Aire respirable en escafandra: CO < 10 ppm, O₂ 20.5–21.5%. Interior tanque: LEL = 0%.',
    eppEspecializado:
      'Escafandra certificada de chorro abrasivo con suministro de aire respirable Grado D y regulador de temperatura; Traje de lona/cuero grueso para arenador y delantal frontal reforzado; Guantes de cuero largo de alta resistencia a la abrasión y protección auditiva doble (tapón + copa)',
    nivel4RoleTitle: '1 Inspector QA/QC + 2 Ayudantes',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Verificar ausencia total de grasas/aceites (SSPC-SP1) y confirmar punto de rocío (mínimo +3 °C sobre temperatura de chapa y HR < 85%).',
      'Instalar compresores con post-enfriadores, trampas de humedad/aceite (prueba de papel secante ASTM D4285) y deshumidificadores internos.',
      'Ejecutar granallado con abrasivo angular libre de sílice a 95–100 PSI en boquilla logrando grado SSPC-SP10 y perfil de anclaje 2.5–3.5 mils.',
      'Aspirar industrialmente y sopletear con aire seco libre de aceite toda la granalla gastada y polvo residual (EDT 5.2).',
      'Aplicar imprimante inmediatamente antes de que ocurra oxidación súbita (flash rust), dentro de la ventana máxima de 4 horas.',
    ],
    criterioQaQc:
      'Grado SSPC-SP10 metal casi blanco, perfil Testex 2.5–3.5 mils, DFT epóxico 12–16 mils (SSPC-PA2) y Holiday Test 100% aprobado.',
  },
  {
    code: 'P20',
    edt: '5.3',
    phaseId: 'FASE_V',
    phaseLabel: 'FASE V (5.3)',
    name: 'Aplicación de revestimiento epóxico y poliuretano (3 capas)',
    shortName: 'Revestimiento epóxico y poliuretano (3 capas)',
    norma: 'API RP 652 / SSPC-PA1',
    formatoNormativo: 'FMT-SGM-REC-SSPC',
    formatoDescripcion:
      'Formato Normativo de Granallado SSPC-SP10 y Control de Revestimiento (SSPC-PA2 / NACE SP0188)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Alta',
    days: 5,
    predecessors: '5.2',
    hh: 200,
    headcount: 5,
    turno: 'Extendido (07:00-19:00)',
    permitType: 'Espacio Confinado',
    permitCodeSuffix: 'EDT53',
    cuadrilla: '1 Sup. + 3 Pintores Airless + 1 Ayudante',
    t2303StartOffsetDays: 35, // 2026-12-15..12-19 (Día 36-40)
    equipos:
      'Equipos de pintura Airless neumáticos relación 45:1 y 60:1, Extractores de aire antiexplosión de gran caudal para evacuación de solventes, Andamios / man-lift certificado para aplicación en envolvente externa',
    herramientas:
      'Pistolas Airless con boquillas reversibles (0.017" – 0.021") y filtros, Mezcladores neumáticos de paleta helicoidal, Brochas industriales de cerda natural para stripe coat',
    instrumentos:
      'Peines calibrados de película húmeda (WFT), Medidor magnético/digital de espesor seco PosiTector 6000 (DFT), Detector Holiday de esponja húmeda (67.5V) o alto voltaje calibrado, Sicrómetro para punto de rocío y humedad relativa',
    materiales:
      'Imprimante epóxico rico en zinc / epóxico fenólico altos sólidos, Capa intermedia epóxica poliamida de altos sólidos, Esmalte de poliuretano alifático blanco/gris industrial con logo normativo, Solvente adelgazador/limpieza especificado por fabricante y trapos sin pelusa',
    limitesSiaho:
      'LEL = 0% (evacuar si > 1%); O₂ 19.5–23.5%; control de compuestos orgánicos volátiles (VOC).',
    eppEspecializado:
      'Respirador Full-Face con cartuchos para vapores orgánicos + prefiltros N95/P100 (o línea de aire en espacio confinado); Traje desechable Tyvek con capucha sellado; Guantes de nitrilo resistente a solventes aromáticos/epóxicos',
    nivel4RoleTitle: '1 Sup. + 3 Pintores Airless + 1 Ayudante',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Agitar mecánicamente componente A y mezclar con endurecedor B en relación exacta respetando tiempo de inducción y pot-life.',
      'Ejecutar refuerzo manual con brocha (stripe coat) en todos los cordones de soldadura, aristas, boquillas y patas antes de cada rociado.',
      'Aplicar capa imprimante epóxica rica en zinc/fenólica con equipo Airless (45:1 / 60:1) midiendo espesor en película húmeda (WFT) en cada pase.',
      'Respetar ventana de repintado entre capa intermedia epóxica de altos sólidos y acabado final (interno fenólico 12–16 mils DFT; externo poliuretano 6–8 mils).',
      'Ejecutar inspección final DFT según SSPC-PA2 y prueba dieléctrica de porosidad Holiday al 100% del fondo (EDT 5.4) antes de curado total.',
    ],
    criterioQaQc:
      'Grado SSPC-SP10 metal casi blanco, perfil Testex 2.5–3.5 mils, DFT epóxico 12–16 mils (SSPC-PA2) y Holiday Test 100% aprobado.',
  },
  {
    code: 'P21',
    edt: '5.4',
    phaseId: 'FASE_V',
    phaseLabel: 'FASE V (5.4)',
    name: 'Medición espesores secos (DFT) y prueba continuidad (Holiday)',
    shortName: 'Medición espesores DFT y prueba Holiday',
    norma: 'SSPC-PA2 / NACE SP0188',
    formatoNormativo: 'FMT-SGM-REC-SSPC',
    formatoDescripcion:
      'Formato Normativo de Granallado SSPC-SP10 y Control de Revestimiento (SSPC-PA2 / NACE SP0188)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Alta',
    days: 1,
    predecessors: '5.3',
    hh: 16,
    headcount: 2,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Espacio Confinado',
    permitCodeSuffix: 'EDT54',
    cuadrilla: '1 Inspector QA/QC + 1 Ayudante',
    t2303StartOffsetDays: 40, // 2026-12-20 (Día 41)
    equipos:
      'Compresores diésel 375–750 CFM con post-enfriador y separador ciclónico, Tolvas presurizadas de granallado (600 lbs) y aspiradoras industriales HEPA/neumáticas, Deshumidificador industrial para control de humedad dentro del tanque',
    herramientas:
      'Boquillas Venturi de carburo de tungsteno (#6 / #7), Mangueras de granallado antiestáticas con acoples externos y seguro, Válvula de hombre muerto neumática en porta-boquilla',
    instrumentos:
      'Sicrómetro giratorio / termohigrómetro digital (HR y punto de rocío), Termómetro de contacto / IR para temperatura de chapa, Cinta Testex (Extra Coarse) + micrómetro de resorte y comparador visual Keane-Tator / ISO 8503',
    materiales:
      'Abrasivo mineral angular libre de sílice (escoria de cobre/carbón o granate 20/40 mesh), Desengrasante SSPC-SP1 y papel secante blanco (ASTM D4285), Lonas de contención de polvo y sacos Big-Bag para disposición de abrasivo usado',
    limitesSiaho:
      'Aire respirable en escafandra: CO < 10 ppm, O₂ 20.5–21.5%. Interior tanque: LEL = 0%.',
    eppEspecializado:
      'Escafandra certificada de chorro abrasivo con suministro de aire respirable Grado D y regulador de temperatura; Traje de lona/cuero grueso para arenador y delantal frontal reforzado; Guantes de cuero largo de alta resistencia a la abrasión y protección auditiva doble (tapón + copa)',
    nivel4RoleTitle: '1 Inspector QA/QC + 1 Ayudante',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Verificar ausencia total de grasas/aceites (SSPC-SP1) y confirmar punto de rocío (mínimo +3 °C sobre temperatura de chapa y HR < 85%).',
      'Instalar compresores con post-enfriadores, trampas de humedad/aceite (prueba de papel secante ASTM D4285) y deshumidificadores internos.',
      'Ejecutar granallado con abrasivo angular libre de sílice a 95–100 PSI en boquilla logrando grado SSPC-SP10 y perfil de anclaje 2.5–3.5 mils.',
      'Aspirar industrialmente y sopletear con aire seco libre de aceite toda la granalla gastada y polvo residual (EDT 5.2).',
      'Aplicar imprimante inmediatamente antes de que ocurra oxidación súbita (flash rust), dentro de la ventana máxima de 4 horas.',
    ],
    criterioQaQc:
      'Grado SSPC-SP10 metal casi blanco, perfil Testex 2.5–3.5 mils, DFT epóxico 12–16 mils (SSPC-PA2) y Holiday Test 100% aprobado.',
  },

  // ================= FASE VI =================
  {
    code: 'P22',
    edt: '6.1',
    phaseId: 'FASE_VI',
    phaseLabel: 'FASE VI (6.1)',
    name: 'Pruebas de caja de vacío (Vacuum Box) en soldaduras nuevas',
    shortName: 'Pruebas de caja de vacío (Vacuum Box)',
    norma: 'API 650 Sec. 7.3.3 / API 653',
    formatoNormativo: 'FMT-SGM-ENT-653',
    formatoDescripcion:
      'Formato Normativo de Pruebas Finales Vacuum Box, Normalización y Entrega (API 653 Sec. 12 y 13)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Crítica',
    days: 2,
    predecessors: '5.4',
    hh: 48,
    headcount: 3,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Espacio Confinado',
    permitCodeSuffix: 'EDT61',
    cuadrilla: '1 Inspector NDT + 2 Ayudantes',
    t2303StartOffsetDays: 41, // 2026-12-21..12-22 (Día 42-43)
    equipos:
      'Bombas de vacío eléctricas (Ex) o neumáticas Venturi, Cajas de vacío rectas y de esquina (90° para unión pared-fondo) con sello de neopreno, Lámparas portátiles de inspección LED (≥ 1,000 lux)',
    herramientas:
      'Brochas anchas y pulverizadores de solución jabonosa, Marcadores industriales de pintura blanca/amarilla',
    instrumentos:
      'Vacuómetro calibrado (0–30 inHg / 0–15 PSI) instalado directamente en la caja, Luxómetro para verificar iluminación en superficie de inspección',
    materiales:
      'Solución jabonosa comercial formadora de burbujas libre de haluros/azufre, Repuestos de empaque de caucho esponjoso para borde de caja de vacío, Trapos absorbentes para remoción final de solución',
    limitesSiaho: 'O₂ 19.5–23.5% · LEL = 0% · H₂S < 10 ppm.',
    eppEspecializado:
      'Lentes claros herméticos (goggles) contra salpicadura de solución jabonosa; Rodilleras ergonómicas industriales y guantes de nitrilo',
    nivel4RoleTitle: '1 Inspector NDT + 2 Ayudantes',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Limpiar cuidadosamente la longitud total de los cordones de soldadura a inspeccionar asegurando ausencia de polvo o escoria.',
      'Aplicar película uniforme de solución jabonosa de alta tensión superficial en franjas traslapadas de 750 mm.',
      'Colocar caja de vacío (recta o de esquina) sobre el cordón asegurando sello esponjoso y abrir válvula de vacío hasta alcanzar 5 a 8 PSI (10–16 inHg) de depresión.',
      'Mantener el vacío durante mínimo 5 a 10 segundos observando a través del visor acrílico con iluminación ≥ 1,000 lux en busca de formación de burbujas.',
      'Marcar cualquier poro detectado para reparación inmediata bajo WPS, re-inspeccionar al 100% y documentar acta firmada por QA/QC.',
    ],
    criterioQaQc:
      'Caja de vacío 5–8 PSI sin burbujas en 100% soldaduras nuevas, conteo FME cero, retiro total de raquetas y Dossier As-Built firmado.',
  },
  {
    code: 'P23',
    edt: '6.2',
    phaseId: 'FASE_VI',
    phaseLabel: 'FASE VI (6.2)',
    name: 'Cierre de manholes, retiro de bridas ciegas y normalización',
    shortName: 'Cierre de manholes y normalización',
    norma: 'API 653 / API 2015',
    formatoNormativo: 'FMT-SGM-ENT-653',
    formatoDescripcion:
      'Formato Normativo de Pruebas Finales Vacuum Box, Normalización y Entrega (API 653 Sec. 12 y 13)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Crítica',
    days: 2,
    predecessors: '6.1',
    hh: 80,
    headcount: 5,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Trabajo en Frío',
    permitCodeSuffix: 'EDT62',
    cuadrilla: '1 Sup. Mecánico + 2 Tuberos + 2 Ayudantes',
    t2303StartOffsetDays: 43, // 2026-12-23..12-24 (Día 44-45)
    equipos:
      'Grúa/pescante menor para cierre seguro de tapas de manhole, Estación de documentación e impresión de dossier técnico',
    herramientas:
      'Torquímetros calibrados y llaves de impacto, Llaves combinadas y pinceles para anti-seize',
    instrumentos:
      'Llave dinamométrica certificada, Cámara fotográfica intrínsecamente segura para registro final',
    materiales:
      'Empacaduras nuevas para manholes (24" / 36") y bridas de proceso, Espárragos y tuercas de repuesto ASTM A193 B7 / A194 2H, Lubricante anti-seize, etiquetas de torque y carpetas/dossier técnico',
    limitesSiaho:
      'Atmósfera externa verificada LEL = 0% durante apertura de líneas para retiro de raquetas.',
    eppEspecializado:
      'Guantes de nitrilo/vaqueta para manipuleo de empacaduras y grasa grafitada; Arnés de seguridad al cerrar manholes de techo',
    nivel4RoleTitle: '1 Sup. Mecánico + 2 Tuberos + 2 Ayudantes',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Realizar inspección final de limpieza (FME — Foreign Material Exclusion) verificando ausencia total de trapos, herramientas, andamios o escoria en el interior.',
      'Cerrar tapas de manholes de pared y techo con empacaduras nuevas, espárragos lubricados y torque cruzado según tabla ASME PCC-1.',
      'Ejecutar retiro escalonado de bridas ciegas (raquetas) siguiendo el Listado Maestro de Cegado hasta quedar 0 raquetas instaladas.',
      'Retirar bloqueos LOTO en coordinación formal con Operaciones y preparar tanque para prueba hidrostática o puesta en servicio controlada.',
      'Compilar Dossier Final As-Built (planos actualizados, certificados de materiales, WPS/PQR, reportes MFL/UT/MT/PT/DFT/Holiday/Vacuum Box) y firmar Acta de Entrega.',
    ],
    criterioQaQc:
      'Caja de vacío 5–8 PSI sin burbujas en 100% soldaduras nuevas, conteo FME cero, retiro total de raquetas y Dossier As-Built firmado.',
  },
  {
    code: 'P24',
    edt: '6.3',
    phaseId: 'FASE_VI',
    phaseLabel: 'FASE VI (6.3)',
    name: 'Compilación de dossier de calidad (As-Built / NDT) y entrega',
    shortName: 'Dossier de calidad As-Built / NDT y entrega',
    norma: 'API 653 Sec. 13',
    formatoNormativo: 'FMT-SGM-ENT-653',
    formatoDescripcion:
      'Formato Normativo de Pruebas Finales Vacuum Box, Normalización y Entrega (API 653 Sec. 12 y 13)',
    bannerTipo: 'PARADA MAYOR FAST-TRACKING',
    modality: 'Preventivo',
    priority: 'Crítica',
    days: 1,
    predecessors: '6.2',
    hh: 16,
    headcount: 4,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Trabajo en Frío',
    permitCodeSuffix: 'EDT63',
    cuadrilla: 'Ing. Residente + Inspector QA/QC',
    t2303StartOffsetDays: 45, // 2026-12-25 (Día 46)
    equipos:
      'Grúa/pescante menor para cierre seguro de tapas de manhole, Estación de documentación e impresión de dossier técnico',
    herramientas:
      'Torquímetros calibrados y llaves de impacto, Llaves combinadas y pinceles para anti-seize',
    instrumentos:
      'Llave dinamométrica certificada, Cámara fotográfica intrínsecamente segura para registro final',
    materiales:
      'Empacaduras nuevas para manholes (24" / 36") y bridas de proceso, Espárragos y tuercas de repuesto ASTM A193 B7 / A194 2H, Lubricante anti-seize, etiquetas de torque y carpetas/dossier técnico',
    limitesSiaho:
      'Atmósfera externa verificada LEL = 0% durante apertura de líneas para retiro de raquetas.',
    eppEspecializado:
      'Guantes de nitrilo/vaqueta para manipuleo de empacaduras y grasa grafitada; Arnés de seguridad al cerrar manholes de techo',
    nivel4RoleTitle: 'Ing. Residente + Inspector QA/QC',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Realizar inspección final de limpieza (FME — Foreign Material Exclusion) verificando ausencia total de trapos, herramientas, andamios o escoria en el interior.',
      'Cerrar tapas de manholes de pared y techo con empacaduras nuevas, espárragos lubricados y torque cruzado según tabla ASME PCC-1.',
      'Ejecutar retiro escalonado de bridas ciegas (raquetas) siguiendo el Listado Maestro de Cegado hasta quedar 0 raquetas instaladas.',
      'Retirar bloqueos LOTO en coordinación formal con Operaciones y preparar tanque para prueba hidrostática o puesta en servicio controlada.',
      'Compilar Dossier Final As-Built (planos actualizados, certificados de materiales, WPS/PQR, reportes MFL/UT/MT/PT/DFT/Holiday/Vacuum Box) y firmar Acta de Entrega.',
    ],
    criterioQaQc:
      'Caja de vacío 5–8 PSI sin burbujas en 100% soldaduras nuevas, conteo FME cero, retiro total de raquetas y Dossier As-Built firmado.',
  },

  // ================= RUTINAS EN SERVICIO Y CBM =================
  {
    code: 'RUT-M01',
    edt: '2.1',
    phaseId: 'RUTINAS',
    phaseLabel: 'FASE II (2.1)',
    name: 'Rutina Preventiva En Servicio: Inspección Externa Mensual y Válvulas P-V',
    shortName: 'Inspección Externa Mensual y Válvulas P-V',
    norma: 'API 653 Sec. 6.3.1 · API 2000 · NFPA 30',
    formatoNormativo: 'FMT-SGM-API653-C1',
    formatoDescripcion:
      'Formato Normativo de Inspección Externa Mensual En Servicio (API 653 Sec. 6.3.1 / Anexo C)',
    bannerTipo: 'RUTINA EN SERVICIO',
    modality: 'Preventivo',
    priority: 'Alta',
    days: 1,
    predecessors: '6.3',
    hh: 16,
    headcount: 2,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Trabajo en Altura',
    permitCodeSuffix: 'RUT-M01',
    cuadrilla: '1 Inspector API 653 / Operador + 1 Técnico Mecánico',
    t2303StartOffsetDays: 155,
    fixedDate: '2027-04-14',
    fixedDayNum: 156,
    equipos:
      'Banco móvil de calibración de válvulas P-V (en mantenimiento semestral)',
    herramientas:
      'Llaves combinadas y cepillos suaves no abrasivos para arrestallamas, Linterna intrínsecamente segura y espejo de inspección telescópico',
    instrumentos:
      'Explosímetro multigas personal (obligatorio en techo), Binoculares de inspección y galga simple de separación de sellos, Cámara fotográfica Ex',
    materiales:
      'Empacaduras de viton/neopreno para tapas de válvulas P-V, Solvente dieléctrico / limpiador para celdas de arrestallamas, Grasa lubricante para bisagras y vástagos expuestos',
    limitesSiaho:
      'LEL = 0%, H₂S < 10 ppm en zona de venteo de válvulas P-V.',
    eppEspecializado:
      'Detector personal de 4 gases en solapa; Arnés cuerpo completo si se desciende a cubierta inferior del techo flotante (> 1.80 m)',
    nivel4RoleTitle: '1 Inspector API 653 / Operador + 1 Técnico Mecánico',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Recorrer el anillo de cimentación, dique de contención y base del tanque buscando fisuras, socavación, humedad o fugas bajo el anillo anular.',
      'Inspeccionar estado de escaleras, plataformas, válvulas de bloqueo, puesta a tierra y pintura externa buscando ampollamiento o delaminación.',
      'Verificar desde plataforma de techo el libre movimiento de platos y guías de válvulas P-V y limpiar mallas/celdas de arrestallamas.',
      'Confirmar operatividad del drenaje de agua pluvial del techo flotante y verificar brechas visibles de sellos primarios/secundarios.',
      'Registrar hallazgos en formato mensual API 653 Anexo C para programación preventiva (Limpieza e Inspección).',
    ],
    criterioQaQc:
      'Lista de chequeo API 653 Anexo C completa, válvulas P-V operando sin trabamiento y dique libre de hidrocarburo.',
  },
  {
    code: 'CBM-IRT',
    edt: '2.1',
    phaseId: 'RUTINAS',
    phaseLabel: 'FASE II (2.1)',
    name: 'Termografía Infrarroja (IRT) Predictiva de Lodos y Sistemas Eléctricos',
    shortName: 'Termografía Infrarroja (IRT) Lodos y CCM',
    norma: 'ISO 18434-1 · NFPA 70B · NETA MTS',
    formatoNormativo: 'FMT-SGM-IRT-18434',
    formatoDescripcion:
      'Formato Normativo de Inspección Termográfica Predictiva en Tanques y CCM (ISO 18434-1 / NETA MTS)',
    bannerTipo: 'RUTINA EN SERVICIO',
    modality: 'Predictivo',
    priority: 'Media',
    days: 1,
    predecessors: '6.3',
    hh: 8,
    headcount: 2,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Trabajo en Frío',
    permitCodeSuffix: 'CBM-IRT',
    cuadrilla: '1 Termógrafo Nivel I/II + 1 Electricista',
    t2303StartOffsetDays: 158,
    fixedDate: '2027-04-17',
    fixedDayNum: 159,
    equipos:
      'Cámara termográfica infrarroja certificada (resolución ≥ 320×240 px, Ex para campo)',
    herramientas:
      'Pinza amperimétrica para registrar carga real durante el termograma',
    instrumentos:
      'Cámara Termográfica IR calibrada y termohigrómetro ambiental',
    materiales:
      'Etiquetas de emisividad conocida y registro digital de termogramas',
    limitesSiaho: 'LEL = 0% en entorno de dique y cuarto eléctrico.',
    eppEspecializado:
      'Traje Arc-Flash categoría 2 (mínimo 8 cal/cm²) con careta anti-arco y guantes dieléctricos frente a tableros CCM abiertos',
    nivel4RoleTitle: '1 Termógrafo Nivel I/II + 1 Electricista',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Realizar barrido termográfico del primer anillo externo del tanque al amanecer o atardecer (evitando radiación solar directa) para mapear interfaz térmica crudo/borra.',
      'Abrir cubiertas con visor o puertas de tableros CCM de bombas de trasiego/SCI con al menos 40% de carga operativa.',
      'Capturar termogramas comparativos de contactores, interruptores, bornes de motores y cajas de paso registrando ΔT entre fases.',
      'Clasificar anomalías según severidad NETA (ΔT > 15 °C crítico) y generar orden preventiva programada.',
    ],
    criterioQaQc:
      'Termogramas calibrados con ΔT < 10 °C en tableros CCM y perfil térmico de interfaz de borra documentado.',
  },
  {
    code: 'CBM-VIB',
    edt: '4.3',
    phaseId: 'RUTINAS',
    phaseLabel: 'FASE IV (4.3)',
    name: 'Análisis Predictivo de Vibraciones, Alineación Láser y Ultrasonido en Bombas',
    shortName: 'Vibraciones, Alineación Láser y Ultrasonido',
    norma: 'ISO 10816-3 / ISO 20816 · API 610 · NFPA 25',
    formatoNormativo: 'FMT-SGM-VIB-10816',
    formatoDescripcion:
      'Formato Normativo de Análisis de Vibraciones en Bombas de Trasiego y SCI (ISO 10816-3 / NFPA 25)',
    bannerTipo: 'RUTINA EN SERVICIO',
    modality: 'Predictivo',
    priority: 'Alta',
    days: 1,
    predecessors: '6.3',
    hh: 12,
    headcount: 2,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Trabajo en Frío',
    permitCodeSuffix: 'CBM-VIB',
    cuadrilla: '1 Analista Vibraciones Nivel II + 1 Mecánico Equipos Rotativos',
    t2303StartOffsetDays: 160,
    fixedDate: '2027-04-19',
    fixedDayNum: 161,
    equipos: 'Alineador láser de ejes (en caso de corrección)',
    herramientas:
      'Engrasadora manual calibrada con contador de emboladas, Juegos de lainas calibradas inox para corrección de alineación',
    instrumentos:
      'Colector/Analizador de vibraciones FFT triaxial con acelerómetro Ex, Detector de ultrasonido acústico aerotransportado/contacto y tacómetro óptico',
    materiales:
      'Grasa compleja de litio EP-2 especificada por fabricante de rodamientos',
    limitesSiaho:
      'LEL = 0% alrededor de sellos mecánicos de bombas de crudo.',
    eppEspecializado:
      'Doble protección auditiva junto a bombas diésel SCI; Ropa ajustada sin elementos sueltos por cercanía a partes rotativas',
    nivel4RoleTitle:
      '1 Analista Vibraciones Nivel II + 1 Mecánico Equipos Rotativos',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Limpiar bases magnéticas y medir vibración global (mm/s RMS) y espectro FFT en ejes H, V y Axial en rodamientos lado acople y libre de motor y bomba.',
      'Evaluar ultrasonido acústico en cajas de rodamientos (dBµV) para detectar falta de lubricación o micro-picado temprano.',
      'Si se superan límites Zona B/C de ISO 10816, ejecutar alineación láser de ejes y balanceo en sitio o reemplazo programado de rodamientos.',
      'Actualizar tendencia espectral histórica por equipo.',
    ],
    criterioQaQc:
      'Velocidad RMS dentro de Zona A/B ISO 10816-3 (< 4.5 mm/s) y espectro libre de picos de falla de rodamiento.',
  },
  {
    code: 'CBM-PC',
    edt: '1.1',
    phaseId: 'RUTINAS',
    phaseLabel: 'FASE I (1.1)',
    name: 'Control Predictivo de Protección Catódica (Cu/CuSO₄) y Puesta a Tierra',
    shortName: 'Protección Catódica (Cu/CuSO₄) y Puesta a Tierra',
    norma: 'NACE SP0169 · API RP 651 · NFPA 780',
    formatoNormativo: 'FMT-SGM-CP-0169',
    formatoDescripcion:
      'Formato Normativo de Protección Catódica y Puesta a Tierra (NACE SP0169 / API RP 651)',
    bannerTipo: 'RUTINA EN SERVICIO',
    modality: 'Predictivo',
    priority: 'Alta',
    days: 1,
    predecessors: '6.3',
    hh: 16,
    headcount: 2,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Trabajo en Frío',
    permitCodeSuffix: 'CBM-PC',
    cuadrilla: '1 Especialista Corrosión/Eléctrico + 1 Ayudante',
    t2303StartOffsetDays: 162,
    fixedDate: '2027-04-21',
    fixedDayNum: 163,
    equipos:
      'Equipo de protección catódica / rectificador existente en subestación',
    herramientas:
      'Picas de tierra auxiliares, carrete de cable de prueba y cepillo metálico',
    instrumentos:
      'Multímetro de alta impedancia (≥ 10 MΩ) + Electrodo de referencia Cu/CuSO₄ calibrado, Telurómetro digital de 3/4 polos (o pinza de tierra tipo Clamp)',
    materiales:
      'Solución saturada de sulfato de cobre y agua destilada para humectación de suelo, Terminales estañados y grasa conductiva antioxidante para bornes',
    limitesSiaho: 'LEL = 0% en entorno del dique.',
    eppEspecializado:
      'Guantes dieléctricos Clase 00 para verificación de bornes en rectificador',
    nivel4RoleTitle: '1 Especialista Corrosión/Eléctrico + 1 Ayudante',
    nivel4Steps: [
      'Participar en charla ART pre-jornada, verificar bloqueo LOTO/permiso vigente y recibir el frente habilitado.',
      'Medir voltaje DC, corriente de salida y estado de ánodos en cajas de conexión y transformadores-rectificadores.',
      'Colocar electrodo de referencia portátil Cu/CuSO₄ saturado en suelo húmedo alrededor del anillo perimetral (mín. 8 puntos por tanque) midiendo potencial ON y OFF.',
      'Desconectar temporalmente puente de prueba de malla de puesta a tierra y medir resistencia en Ohmios mediante método de caída de potencial (3 polos).',
      'Ajustar corriente del rectificador o programar reemplazo de ánodos de sacrificio/dispersores si potencial < -850 mV.',
    ],
    criterioQaQc:
      'Potencial estructura-suelo entre -850 mV y -1200 mV vs Cu/CuSO₄ y resistencia de puesta a tierra < 5 Ohm.',
  },
  {
    code: 'RUT-SCI01',
    edt: '4.3',
    phaseId: 'RUTINAS',
    phaseLabel: 'FASE IV (4.3 · SCI-01)',
    name: 'Rutina SCI-01 (SOP 3.6): Motobomba Diésel, Cámaras de Espuma AFFF y Pitot',
    shortName: 'Motobomba Diésel SCI, Espuma AFFF y Pitot',
    norma: 'NFPA 11 / NFPA 15 / NFPA 25 · MM-MANT-API-001 Sec. 3.6',
    formatoNormativo: 'FMT-SGM-SCI-NFPA',
    formatoDescripcion:
      'Formato Normativo de Pruebas Periódicas Sistema Contra Incendio y AFFF (NFPA 11/15/25)',
    bannerTipo: 'RUTINA EN SERVICIO',
    modality: 'Preventivo',
    priority: 'Crítica',
    days: 1,
    predecessors: '6.3',
    hh: 16,
    headcount: 2,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Trabajo en Altura',
    permitCodeSuffix: 'RUT-SCI01',
    cuadrilla: '1 Técnico SCI Certificado + 1 Mecánico Diésel',
    t2303StartOffsetDays: 156,
    fixedDate: '2027-04-15',
    fixedDayNum: 157,
    equipos:
      'Motobomba diésel principal SCI y bomba Jockey, banco de baterías redundantes y tablero automático NFPA 20',
    herramientas:
      'Llaves combinadas antichispa, cepillos de bronce, limpiador de boquillas de aspersión y candados de supervisión de válvulas',
    instrumentos:
      'Tubo Pitot calibrado con manómetro 0–300 PSI, Refractómetro óptico para concentración AFFF (3%), Densímetro/multímetro para bancos de baterías',
    materiales:
      'Concentrado espumógeno AFFF 3% certificado de reposición, discos de ruptura frangibles de vidrio borosilicato (15–25 PSI) y aceite/filtros motor diésel',
    limitesSiaho:
      'LEL = 0% en coronamiento de tanque; prohibido bloquear simultáneamente bomba eléctrica y diésel SCI.',
    eppEspecializado:
      'Arnés cuerpo completo con doble eslinga en cámaras de espuma elevadas; doble protección auditiva en sala de motobomba SCI',
    nivel4RoleTitle: '1 Técnico SCI Certificado + 1 Mecánico Diésel',
    nivel4Steps: [
      'Notificar a Centro de Control SCADA / SCI, verificar charla ART y permiso de trabajo vigente.',
      'Arrancar semanalmente la motobomba diésel SCI durante ≥ 30 minutos verificando presión de aceite, temperatura de refrigerante y cargador automático de baterías.',
      'Inspeccionar estado abierto/sellado de válvulas de diluvio, cámaras de espuma y reemplazar vidrios frangibles fisurados o con humedad.',
      'Tomar muestra de solución agua-espuma y medir concentración en refractómetro (criterio 3.0% ±0.3%).',
      'Verificar boquillas del anillo de enfriamiento y registrar curva de caudal/presión mediante tubo Pitot.',
    ],
    criterioQaQc:
      'Motobomba operativa ≥ 30 min sin alarmas, vidrios frangibles intactos, AFFF 3% conforme y presión residual NFPA 25 aprobada.',
  },
  {
    code: 'RUT-INS01',
    edt: '6.2',
    phaseId: 'RUTINAS',
    phaseLabel: 'FASE VI (6.2 · INS-01)',
    name: 'Rutina INS-01 (SOP 3.5): Contraste Radar ATG vs Aforo Manual y Proof Test LAHH',
    shortName: 'Contraste Radar ATG (±3 mm) y Proof Test LAHH',
    norma: 'API RP 2350 · API RP 2003 · IEC 61511 · MM-MANT-API-001 Sec. 3.5',
    formatoNormativo: 'FMT-SGM-INS-2350',
    formatoDescripcion:
      'Formato Normativo de Metrología de Nivel ATG y Prueba Funcional de Lazo LAHH (API RP 2350 / IEC 61511)',
    bannerTipo: 'RUTINA EN SERVICIO',
    modality: 'Preventivo',
    priority: 'Crítica',
    days: 1,
    predecessors: '6.3',
    hh: 16,
    headcount: 2,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Trabajo en Altura',
    permitCodeSuffix: 'RUT-INS01',
    cuadrilla: '1 Instrumentista Senior + 1 Aforador / Operador',
    t2303StartOffsetDays: 157,
    fixedDate: '2027-04-16',
    fixedDayNum: 158,
    equipos:
      'Radar servo/guiado ATG en boquilla de techo y transmisor independiente LAHH SIL-2 conectado a válvulas motorizadas (MOV)',
    herramientas:
      'Cinta de aforo de acero inoxidable con plomada de bronce antichispa y cable de aterramiento al borde de boca de aforo',
    instrumentos:
      'Comunicador HART intrínsecamente seguro, multímetro patrón de lazo 4–20 mA, pasta detectadora de agua e hidrocarburo y termómetro de inmersión',
    materiales:
      'Pasta detectora de interfaz agua-crudo, trapos de algodón 100% (prohibido sintéticos por estática API RP 2003) y sello de boca de aforo',
    limitesSiaho:
      'API RP 2003 estricto: esperar ≥ 30 min de reposo tras detener bombeo; prohibido con tormenta o vientos > 40 km/h; LEL = 0%, H₂S < 1 ppm.',
    eppEspecializado:
      'Arnés cuerpo completo en plataforma de boca de aforo; guantes de algodón/nitrilo antiestáticos y detector personal de 4 gases',
    nivel4RoleTitle: '1 Instrumentista Senior + 1 Aforador / Operador',
    nivel4Steps: [
      'Confirmar reposo estático del tanque ≥ 30 minutos (API RP 2003), ausencia de tormenta eléctrica y permiso de altura vigente.',
      'Aterrar carrete de cinta metálica al tanque, medir nivel manual de crudo y corte de agua en fondo con pasta detectora.',
      'Comparar lectura manual contra radar ATG en sala de control/SCADA verificando desviación máxima ≤ ±3 mm (ajustar offset HART si supera).',
      'Ejecutar Proof Test funcional del interruptor independiente LAHH simulando condición de alto-alto nivel y confirmar alarma en HMI SCADA y enclavamiento de cierre MOV.',
      'Registrar protocolo metrológico ISO 9001 Cláusula 7.1.5 y normalizar selector LAHH en servicio.',
    ],
    criterioQaQc:
      'Desviación Radar ATG vs aforo manual ≤ ±3 mm y tiempo de respuesta de disparo LAHH + cierre MOV verificado conforme API RP 2350.',
  },
  {
    code: 'RUT-STAA',
    edt: '1.4',
    phaseId: 'RUTINAS',
    phaseLabel: 'FASE I (1.4 · MEC-04 / INS-02)',
    name: 'Rutina STAA (SOP 3.3 / 3.5): Separadores API/CPI/DAF y Lazos Oil-in-Water',
    shortName: 'Separadores STAA (API/CPI/DAF) y Oil-in-Water',
    norma: 'API 421 · ISA-5.1 · MM-MANT-API-001 Sec. 3.3 & 3.5',
    formatoNormativo: 'FMT-SGM-STAA-421',
    formatoDescripcion:
      'Formato Normativo de Mantenimiento de Sistema de Tratamiento de Aguas Aceitosas (STAA) e Instrumentación',
    bannerTipo: 'RUTINA EN SERVICIO',
    modality: 'Preventivo',
    priority: 'Alta',
    days: 1,
    predecessors: '6.3',
    hh: 16,
    headcount: 2,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Espacio Confinado',
    permitCodeSuffix: 'RUT-STAA',
    cuadrilla: '1 Mecánico Servicios Auxiliares + 1 Instrumentista PLC/STAA',
    t2303StartOffsetDays: 159,
    fixedDate: '2027-04-18',
    fixedDayNum: 160,
    equipos:
      'Separadores API/CPI con paquetes coalescentes, unidad de flotación DAF, bombas dosificadoras y PLC de control STAA',
    herramientas:
      'Lanza de lavado a baja presión, raspadores no metálicos para skimmers, llaves combinadas y cable de respaldo PLC',
    instrumentos:
      'Analizador portátil de turbidez/hidrocarburo en agua (Oil-in-Water), pH-metro calibrado con buffers 4/7/10, comunicador HART y explosímetro multigas',
    materiales:
      'Soluciones buffer patrón pH 4.0/7.0/10.0, reactivos de limpieza óptica de celda Oil-in-Water, empaques de bombas dosificadoras y coagulante/floculante',
    limitesSiaho:
      'LEL = 0%, H₂S < 1 ppm en canales abiertos API/CPI; lavado ocular de emergencia verificado.',
    eppEspecializado:
      'Traje impermeable PVC, careta facial química, guantes largos de nitrilo y respirador con cartuchos OV/H₂S',
    nivel4RoleTitle: '1 Mecánico Servicios Auxiliares + 1 Instrumentista PLC/STAA',
    nivel4Steps: [
      'Verificar permiso de trabajo, charla ART y monitoreo de H₂S (< 1 ppm) y LEL (0%) alrededor de fosas API/CPI.',
      'Extraer y lavar paquetes de placas coalescentes CPI, verificar giro uniforme de desnatadores (skimmers) y destapar boquillas de microburbujas DAF.',
      'Calibrar sensores de pH/ORP con soluciones buffer 4/7/10 y limpiar celda óptica del analizador continuo Oil-in-Water confirmando descarga < 15 ppm.',
      'Verificar respuesta de lazos PID de nivel de interfase agua-aceite y ajustar bombas dosificadoras de desemulsificante.',
      'Ejecutar respaldo (backup) del programa PLC SCADA STAA y verificar estado de comunicación Modbus/Ethernet.',
    ],
    criterioQaQc:
      'Efluente STAA con Oil-in-Water < 15 ppm, pH 6.0–9.0, placas CPI limpias y respaldo PLC archivado.',
  },
  {
    code: 'RUT-HID01',
    edt: '1.1',
    phaseId: 'RUTINAS',
    phaseLabel: 'FASE I (1.1 · HID-01 / MPD-01)',
    name: 'Rutina HID-01 (SOP 3.6): Aire Instrumentos, Aceite HPU y Ultrasonido de Fugas',
    shortName: 'Aire Instrumentos, HPU (ISO 4406) y Ultrasonido',
    norma: 'ISO 8573-1 · ISO 4406 · MM-MANT-API-001 Sec. 3.4 & 3.6',
    formatoNormativo: 'FMT-SGM-HID-4406',
    formatoDescripcion:
      'Formato Normativo de Aire de Instrumentos, Centrales Hidráulicas HPU y Ultrasonido Aerotransportado',
    bannerTipo: 'RUTINA EN SERVICIO',
    modality: 'Predictivo',
    priority: 'Alta',
    days: 1,
    predecessors: '6.3',
    hh: 12,
    headcount: 2,
    turno: 'Diurno (07:00-15:00)',
    permitType: 'Trabajo en Frío',
    permitCodeSuffix: 'RUT-HID01',
    cuadrilla: '1 Especialista Hidráulico/Neumático + 1 Analista Ultrasonido',
    t2303StartOffsetDays: 161,
    fixedDate: '2027-04-20',
    fixedDayNum: 162,
    equipos:
      'Compresores de aire de instrumentos con secador regenerativo desecante y Centrales Hidráulicas HPU de válvulas MOV/actuadores',
    herramientas:
      'Llaves de filtro de alta presión, bomba manual de muestreo de aceite y etiquetas de identificación de fugas',
    instrumentos:
      'Higrómetro portátil de punto de rocío (-60 a +20 °C), detector de ultrasonido aerotransportado heterodino (40 kHz) y manómetro diferencial',
    materiales:
      'Filtros coalescentes 0.01 µm, alúmina/desecante activado, frascos limpios estériles ISO 4406 y aceite hidráulico ISO VG 46 de reposición',
    limitesSiaho:
      'Despresurizar circuitos a 0 bar antes de cambiar filtros; contención secundaria bajo HPU y LEL = 0%.',
    eppEspecializado:
      'Goggles herméticos contra chorro hidráulico de alta presión, guantes impermeables de nitrilo y protección auditiva en cuarto de compresores',
    nivel4RoleTitle: '1 Especialista Hidráulico/Neumático + 1 Analista Ultrasonido',
    nivel4Steps: [
      'Ejecutar charla ART, verificar permiso en frío y revisar manómetros y niveles visuales en colector de aire y HPU.',
      'Purgar acumuladores y drenar condensados en línea de aire de instrumentos verificando presión estable 6.0–7.0 bar y punto de rocío ≤ -40 °C.',
      'Inspeccionar caída de presión (ΔP) en filtros HPU (criterio < 2.5 bar) y extraer muestra representativa de aceite ISO VG 46 para conteo de partículas ISO 4406 (18/16/13) y humedad.',
      'Realizar barrido con detector de ultrasonido aerotransportado en bridas, válvulas MOV, líneas neumáticas y sellos buscando fugas (umbral ≤ +6 dB sobre línea base).',
      'Etiquetar fugas detectadas para corrección programada y registrar parámetros en bitácora MM-MANT-API-001.',
    ],
    criterioQaQc:
      'Aire 6.0–7.0 bar (rocío ≤ -40 °C), HPU ΔP < 2.5 bar con limpieza ISO 4406 18/16/13 y cero fugas críticas > +6 dB.',
  },
];

export const ACTIVITY_ARCHETYPES: ActivityArchetype[] = BASE_ACTIVITY_ARCHETYPES.map((arch) => {
  const mm = resolveMm001Binding(arch.code, {
    phaseId: arch.phaseId,
    modality: arch.modality,
    name: arch.name,
  });
  return {
    ...arch,
    mmProgramCodes: mm.mmProgramCodes,
    mmSopSection: mm.mmSopSection,
    mmSopId: mm.mmSopId,
    mmFrequencyCode: mm.mmFrequencyCode,
    mmSystemGroup: mm.mmSystemGroup,
  };
});

// Date arithmetic helper in UTC to avoid TZ shifts
const BASE_CAMPAIGN_UTC = Date.UTC(2026, 10, 10); // Month 10 = Nov -> 2026-11-10

function addDaysToBase(daysOffset: number): string {
  const dt = new Date(BASE_CAMPAIGN_UTC + daysOffset * 86400000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const TANKS_ORDER: TankId[] = INSTITUTIONAL_META.tanques;
const ROUTINE_TANK_ORDER: TankId[] = INSTITUTIONAL_META.tanques;

export const WORK_ORDERS: WorkOrder[] = (() => {
  const list: WorkOrder[] = [];

  for (const arch of ACTIVITY_ARCHETYPES) {
    const tankSeq = arch.fixedDate ? ROUTINE_TANK_ORDER : TANKS_ORDER;
    for (const tank of tankSeq) {
      const tankNum = tank.replace('T-', ''); // '23-01'..'23-08'
      const otCode = `OT-${tankNum}-${arch.code}`;
      const permisoSiaho = `PT-${tankNum}-${arch.permitCodeSuffix}`;

      let startDate: string;
      let endDate: string;
      let startDay: number;
      let endDay: number;

      if (arch.fixedDate && arch.fixedDayNum !== undefined) {
        startDate = arch.fixedDate;
        endDate = arch.fixedDate;
        startDay = arch.fixedDayNum;
        endDay = arch.fixedDayNum;
      } else {
        const tankShift = TANK_INFO[tank].desfaseDias;
        const startOffset = arch.t2303StartOffsetDays + tankShift;
        const endOffset = startOffset + arch.days - 1;
        startDate = addDaysToBase(startOffset);
        endDate = addDaysToBase(endOffset);
        startDay = startOffset + 1;
        endDay = endOffset + 1;
      }

      list.push({
        otCode,
        tank,
        archetypeCode: arch.code,
        edt: arch.edt,
        phaseId: arch.phaseId,
        phaseLabel: arch.phaseLabel,
        name: arch.name,
        norma: arch.norma,
        formatoNormativo: arch.formatoNormativo,
        modality: arch.modality,
        priority: arch.priority,
        startDate,
        endDate,
        startDay,
        endDay,
        days: arch.days,
        hh: arch.hh,
        headcount: arch.headcount,
        turno: arch.turno,
        permitType: arch.permitType,
        permisoSiaho,
        cuadrilla: arch.cuadrilla,
        mmProgramCodes: arch.mmProgramCodes,
        mmSopSection: arch.mmSopSection,
        mmSopId: arch.mmSopId,
        mmFrequencyCode: arch.mmFrequencyCode,
        mmSystemGroup: arch.mmSystemGroup,
      });
    }
  }

  // Sort chronologically exactly matching PDF 1 master table
  list.sort((a, b) => {
    if (a.startDate !== b.startDate) return a.startDate.localeCompare(b.startDate);
    if (a.tank !== b.tank) {
      if (a.phaseId === 'RUTINAS') {
        return ROUTINE_TANK_ORDER.indexOf(a.tank) - ROUTINE_TANK_ORDER.indexOf(b.tank);
      }
      return TANKS_ORDER.indexOf(a.tank) - TANKS_ORDER.indexOf(b.tank);
    }
    return a.archetypeCode.localeCompare(b.archetypeCode);
  });

  return list;
})();

const SPANISH_MONTH_ABBR = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

function parseYmdUtcMs(ymd: string): number {
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return BASE_CAMPAIGN_UTC;
  }
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

export function addDaysToYmd(baseYmd: string, offsetDays: number): string {
  const dt = new Date(parseYmdUtcMs(baseYmd) + offsetDays * 86400000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDaysYmd(fromYmd: string, toYmd: string): number {
  return Math.round((parseYmdUtcMs(toYmd) - parseYmdUtcMs(fromYmd)) / 86400000);
}

export function getCampaignEndDate(programStartDate: string = INSTITUTIONAL_META.inicioCampana): string {
  return addDaysToYmd(programStartDate, INSTITUTIONAL_META.totalCampanaDias - 1);
}

export function getTankWindowsForStart(
  programStartDate: string = INSTITUTIONAL_META.inicioCampana
): typeof TANK_INFO {
  const result = {} as Record<TankId, TankTechMetadata>;
  INSTITUTIONAL_META.tanques.forEach((tankId) => {
    const base = TANK_INFO[tankId];
    result[tankId] = {
      ...base,
      ventanaInicio: addDaysToYmd(programStartDate, base.desfaseDias),
      ventanaFin: addDaysToYmd(programStartDate, base.desfaseDias + 45),
    };
  });
  return result;
}

export function buildGanttMilestones(
  programStartDate: string = INSTITUTIONAL_META.inicioCampana
): { day: number; label: string }[] {
  const formatDayShort = (dayNum: number) => {
    const dt = new Date(parseYmdUtcMs(programStartDate) + (dayNum - 1) * 86400000);
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    const mon = SPANISH_MONTH_ABBR[dt.getUTCMonth()] ?? '';
    return `${dd} ${mon}`;
  };

  return [
    { day: 1, label: `D1 · ${formatDayShort(1)} (T 23-01)` },
    { day: 29, label: `D29 · ${formatDayShort(29)} (T 23-03)` },
    { day: 57, label: `D57 · ${formatDayShort(57)} (T 23-05)` },
    { day: 85, label: `D85 · ${formatDayShort(85)} (T 23-07)` },
    { day: 99, label: `D99 · ${formatDayShort(99)} (T 23-08)` },
    { day: 144, label: `D144 · ${formatDayShort(144)} (Cierre PM)` },
    {
      day: 156,
      label: `D156–163 · ${SPANISH_MONTH_ABBR[new Date(parseYmdUtcMs(programStartDate) + 155 * 86400000).getUTCMonth()]} CBM`,
    },
  ];
}

export function buildCampaignWorkOrders(
  programStartDate: string = INSTITUTIONAL_META.inicioCampana
): WorkOrder[] {
  if (programStartDate === INSTITUTIONAL_META.inicioCampana) {
    return WORK_ORDERS;
  }

  return WORK_ORDERS.map((wo) => ({
    ...wo,
    startDate: addDaysToYmd(programStartDate, wo.startDay - 1),
    endDate: addDaysToYmd(programStartDate, wo.endDay - 1),
  }));
}

export function buildLevelsForArchetype(arch: ActivityArchetype): LevelProcedureBlock[] {
  return [
    {
      levelNum: 'Nivel I · Dirección Técnica',
      levelTitle: 'Ingeniero Residente (Ing. Sánchez Danny)',
      roleTitle: 'Ing. Sánchez Danny',
      scopeNote: `Aprobación de secuencia bajo ${arch.norma} y formato ${arch.formatoNormativo}.`,
      steps: [
        'Autorizar el inicio de la orden dentro de la ruta crítica Fast-Tracking verificando precedencias cumplidas.',
        'Validar disponibilidad de planos As-Built/WPS/equipos calibrados antes de liberar el frente.',
        `Auditar el cumplimiento diario de HH y firmar el cierre técnico en el formato ${arch.formatoNormativo}.`,
      ],
      epp: 'EPP Básico Obligatorio (Casco Tipo I Clase E, lentes, braga ignífuga FRC, botas dieléctricas).',
    },
    {
      levelNum: 'Nivel II · Seguridad SIAHO',
      levelTitle: 'Supervisor SIAHO y Control Atmosférico',
      roleTitle: 'Supervisor SIAHO',
      scopeNote: `Emisión de permiso "${arch.permitType}", ART en sitio y control API 2015.`,
      steps: [
        `Inspeccionar el área y emitir Permiso de "${arch.permitType}" junto al Análisis de Riesgos en el Trabajo (ART) con toda la cuadrilla.`,
        `Ejecutar prueba inicial y monitoreo periódico multigas verificando ${arch.limitesSiaho}`,
        'Verificar vigencia de tarjeta de andamios/equipos Ex, asignación de Vigía Exterior y dotación de EPP completo previo al ingreso.',
      ],
      epp: 'EPP Básico + Detector multigas calibrado, radio IS y equipo de rescate SCBA en estación.',
    },
    {
      levelNum: 'Nivel III · Control de Calidad',
      levelTitle: 'Inspector QA/QC (API 653 / NDT Nivel II-III)',
      roleTitle: 'Inspector QA/QC',
      scopeNote: `Testificación y liberación normativa (${arch.criterioQaQc})`,
      steps: [
        'Verificar certificados de calibración vigentes de instrumentos de medición y trazabilidad de materiales/consumibles.',
        `Inspeccionar puntos de espera y testigo (Hold/Witness Points) durante la ejecución de: ${arch.name}.`,
        `Documentar mediciones, aprobar bajo criterio "${arch.criterioQaQc}" y archivar registros en el Dossier API 653.`,
      ],
      epp: 'EPP Básico + EPP específico de inspección en tanque/altura (goggles, arnés, detector gases).',
    },
    {
      levelNum: 'Nivel IV · Supervisión y Técnicos',
      levelTitle: `Supervisor de Área y Especialistas (${arch.nivel4RoleTitle})`,
      roleTitle: 'Supervisor de Frente',
      scopeNote: `Ejecución técnica directa conforme a ${arch.norma}.`,
      steps: arch.nivel4Steps,
      epp: `EPP Básico + ${arch.eppEspecializado.replace(/;\s*/g, ' · ')}`,
    },
    {
      levelNum: 'Nivel V · Apoyo y Logística',
      levelTitle: 'Ayudantes Técnicos y Vigías de Campo',
      roleTitle: 'Apoyo y Vigías',
      scopeNote: 'Control de acceso, orden/limpieza FME, contención ambiental y soporte operativo.',
      steps: [
        'Acordonar el área con cinta de seguridad, instalar bandejas de contención secundaria y extintores en posición.',
        'Suministrar herramientas antichispa/equipos certificados, tender mangueras/cables de tierra y mantener libre la ruta de evacuación.',
        'Cuando actúe como Vigía Exterior: llevar bitácora estricta de entrada/salida en manhole sin abandonar el puesto ni realizar otra labor simultánea.',
        'Ejecutar segregación de desechos, conteo final de herramientas (FME) y limpieza integral al finalizar el turno.',
      ],
      epp: 'EPP Básico + guantes mecánicos reforzados/nitrilo y chaleco o identificación de Vigía.',
    },
  ];
}

export const CONSOLIDATED_HH_ROWS: ConsolidatedHHRow[] = [
  {
    especialidad: 'Ingeniero Residente (Ing. Sánchez Danny)',
    hhDirectas: 8,
    hhPermObra: 432,
    totalHh: 440,
    notas: 'Dirección permanente en obra (55 días x 8h/día). Control EDT y API 653.',
  },
  {
    especialidad: 'Supervisor SIAHO / Control Atmosférico',
    hhDirectas: 8,
    hhPermObra: 432,
    totalHh: 440,
    notas: 'Permisología diaria, monitoreo continuo LEL/O₂/H₂S y rescate.',
  },
  {
    especialidad: 'Inspectores QA/QC (API 653 / Nivel II-III NDT)',
    hhDirectas: 208,
    hhPermObra: 48,
    totalHh: 256,
    notas: 'MFL, UT, MT, PT, DFT, Holiday, Vacuum Box y dossier final.',
  },
  {
    especialidad: 'Supervisores de Área (Mecánico / Limpieza / Pintura)',
    hhDirectas: 320,
    hhPermObra: 0,
    totalHh: 320,
    notas: 'Asignados por frente de trabajo según cronograma de fase.',
  },
  {
    especialidad: 'Soldadores Calificados (6G / Estructural ASME IX)',
    hhDirectas: 536,
    hhPermObra: 0,
    totalHh: 536,
    notas: 'Reemplazo de piso, parches de refuerzo, pared y pontones.',
  },
  {
    especialidad: 'Fabricadores / Tuberos / Caldereros',
    hhDirectas: 528,
    hhPermObra: 0,
    totalHh: 528,
    notas: 'Aislamiento, armado de láminas, boquillas y drenajes articulados.',
  },
  {
    especialidad: 'Arenadores y Pintores Industriales',
    hhDirectas: 360,
    hhPermObra: 0,
    totalHh: 360,
    notas: 'Granallado SSPC-SP10 y esquemas epóxicos / poliuretano.',
  },
  {
    especialidad: 'Operadores de Limpieza y Técnicos Sistemas Críticos',
    hhDirectas: 288,
    hhPermObra: 0,
    totalHh: 288,
    notas: 'Extracción de borra, sellos de techo flotante y redes SCI.',
  },
  {
    especialidad: 'Ayudantes Técnicos y Logística de Campo',
    hhDirectas: 368,
    hhPermObra: 0,
    totalHh: 368,
    notas: 'Soporte transversal en maniobras, tolvas, andamios y limpieza.',
  },
];

export const PHASE_TECH_SPECS: PhaseTechSpec[] = [
  {
    fase: 'FASE I · Preparación, Saneamiento y Desgasificación',
    edtRange: 'EDT 1.1 - 1.5',
    procedimientos: [
      'Ejecución de procedimiento LOTO (Bloqueo y Etiquetado) e instalación de bridas ciegas certificadas en todas las boquillas.',
      'Bombeo continuo del remanente de crudo hacia línea de trasiego.',
      'Apertura secuencial de manholes de pared y techo; montaje de extractores neumáticos.',
      'Remoción de lodos (borra) mediante hidrojetting y bombas neumáticas; envío de emulsiones a planta de tratamiento de aguas aceitosas.',
      'Monitoreo continuo atmosférico para certificar 0% LEL y 20.9% O₂.',
    ],
    materiales: [
      'Bridas ciegas (raquetas) con mango identificador.',
      'Empacaduras espirometálicas / grafitadas nuevas.',
      'Espárragos y tuercas ASTM A193 B7 / A194 2H.',
      'Desengrasantes biodegradables y absorbentes oleofílicos.',
      'Tambores / contenedores para lodos petrolizados y bolsas de alta resistencia.',
    ],
    equipos:
      'Bombas neumáticas de doble diafragma, bombas centrífugas antiexplosión, hidrolavadoras industriales (3,000-5,000 PSI), extractores/sopladores neumáticos Venturi.',
    herramientas:
      'Llaves de golpe, torquímetros hidráulicos/manuales, palas antichispa (bronce-berilio), mangueras antiestáticas.',
    instrumentos:
      'Explosímetros multigas calibrados (LEL, O₂, H₂S, CO), termohigrómetros.',
  },
  {
    fase: 'FASE II · Inspección Técnica y Evaluación (API 653)',
    edtRange: 'EDT 2.1 - 2.5',
    procedimientos: [
      'Levantamiento topográfico de asentamientos de anillo y verticalidad de pared.',
      'Inspección visual interna/externa de corrosión localizada, picaduras (pitting) y estado de soldaduras.',
      'Barrido al 100% de láminas de piso mediante escáner magnético (MFL) y verificación puntual con ultrasonido.',
      'Mapeo de espesores por ultrasonido en todas las virolas de pared, techo y boquillas.',
      'Ensayos de MT/PT en uniones críticas (pared-fondo, boquillas) y prueba neumática (2-3 PSI) en pontones.',
    ],
    materiales: [
      'Gel acoplante ultrasónico.',
      'Partículas magnéticas fluorescentes / visibles y contraste blanco.',
      'Kit de tintes penetrantes (limpiador, penetrante, revelador).',
      'Solución jabonosa formadora de burbujas para pontones.',
      'Marcadores industriales de pintura permanente y tiza calderera.',
    ],
    equipos:
      'Escáner magnético de piso (MFL), yugos electromagnéticos AC/DC, lámparas de luz negra UV, compresor portátil.',
    herramientas:
      'Cepillos de alambre, esmeriles para limpieza superficial, niveles ópticos/láser.',
    instrumentos:
      'Medidor de espesores por ultrasonido (A-Scan/B-Scan), galgas de soldadura (Bridge Cam, Hi-Lo), manómetros calibrados (0-15 PSI).',
  },
  {
    fase: 'FASE III · Rehabilitación Mecánica y Estructural',
    edtRange: 'EDT 3.1 - 3.4',
    procedimientos: [
      'Trazado y corte con oxicorte/plasma de láminas de piso condenadas o preparación de superficie para parches traslapados (lap patches) según API 653 Sec. 9.10.',
      'Armado, punteado y soldadura bajo procedimientos calificados (WPS/PQR) con electrodos de bajo hidrógeno.',
      'Inserción de láminas en pared, reparación de fugas en pontones y calibración de patas de soporte de techo flotante.',
      'Reparación estructural de escaleras, barandas y cambio de boquillas deterioradas.',
    ],
    materiales: [
      'Láminas de acero estructural ASTM A36 / A283 Gr. C (espesores 1/4", 5/16", 3/8").',
      'Electrodos revestidos AWS E6010 (pase raíz) y E7018 (relleno y acabado).',
      'Discos de corte, desbaste y grata circular.',
      'Gases industriales (oxígeno, acetileno, argón).',
      'Perfiles estructurales (ángulos, vigas, rejillas grating).',
    ],
    equipos:
      'Máquinas de soldar multiproceso (SMAW/FCAW/GTAW) 400A, equipos de oxicorte y corte por plasma, hornos portátiles mantenedores de electrodos, camiones grúa / señoritas.',
    herramientas:
      'Esmeriles angulares de 4½" y 7", prensas C, perros hidráulicos, gatos hidráulicos, niveles de burbuja.',
    instrumentos:
      'Pinzas amperimétricas, pirómetros láser (control de precalentamiento y temperatura entre pases).',
  },
  {
    fase: 'FASE IV · Mantenimiento de Sistemas Críticos',
    edtRange: 'EDT 4.1 - 4.3',
    procedimientos: [
      'Retiro de sellos primarios/secundarios degradados, limpieza de zapata metálica y montaje de sellos elastoméricos nuevos verificando compresión contra la pared.',
      'Desmontaje de juntas giratorias (swivel joints) del drenaje articulado, reemplazo de sellos/tuberías y prueba hidrostática.',
      'Desarme y limpieza de cámaras de espuma, reemplazo de sellos de vidrio/ruptura, limpieza de boquillas del anillo de enfriamiento y prueba de flujo SCI.',
    ],
    materiales: [
      'Sellos primarios tipo zapata mecánica y secundarios de Viton/Poliuretano.',
      'Tornillería y flejes de acero inoxidable 304/316.',
      'Tuberías ASTM A106 Gr. B, codos y juntas giratorias.',
      'Discos de ruptura de vidrio para cámaras de espuma, empacaduras y grasa grafitada.',
    ],
    equipos:
      'Bomba de prueba hidrostática, andamios multidireccionales certificados, diferenciales de cadena.',
    herramientas:
      'Llaves de tubo (Stillson), llaves combinadas, cortatubos, tarrajas, remachadoras industriales.',
    instrumentos:
      'Manómetros certificados con rango de prueba (0-300 PSI), calibradores Vernier, flexómetros.',
  },
  {
    fase: 'FASE V · Protección Anticorrosiva (Sand Blasting y Pintura)',
    edtRange: 'EDT 5.1 - 5.4',
    procedimientos: [
      'Preparación de superficie interna (piso y primer anillo) y externa mediante chorro abrasivo a metal casi blanco (SSPC-SP10) con perfil de anclaje de 2.5 a 3.5 mils.',
      'Aspirado industrial y soplado con aire seco libre de aceite.',
      'Aplicación mediante equipo Airless de imprimante epóxico rico en zinc/fenólico, capa intermedia y acabado de poliuretano alifático.',
      'Verificación de espesores de película seca (DFT) y detección de porosidad (Holiday) en el piso.',
    ],
    materiales: [
      'Abrasivo mineral (escoria de cobre/carbón o granalla angular libre de sílice).',
      'Imprimante epóxico tolerante / fenólico de altos sólidos.',
      'Esmalte de poliuretano alifático de alta resistencia UV.',
      'Solventes industriales (Thinner epóxico / poliuretano) y trapos de algodón.',
    ],
    equipos:
      'Compresores diésel de alto caudal (375-750 CFM), post-enfriadores y trampas de humedad, tolvas de granallado, equipos de pintura Airless (relación 45:1 / 60:1), deshumidificadores.',
    herramientas:
      'Boquillas Venturi de carburo de tungsteno, mezcladores neumáticos de pintura.',
    instrumentos:
      'Medidor de espesores secos (PosiTector), galgas de película húmeda, cinta Testex (perfil de anclaje), detector de porosidad (Holiday Detector de esponja húmeda), sicrómetro (punto de rocío).',
  },
  {
    fase: 'FASE VI · Pruebas Finales, Cierre y Entrega',
    edtRange: 'EDT 6.1 - 6.3',
    procedimientos: [
      'Aplicación de solución jabonosa y prueba al 100% de soldaduras de piso con caja de vacío (mínimo 5-8 PSI de depresión).',
      'Instalación de tapas de manholes con empacaduras nuevas, retiro formal de bridas ciegas (raquetas) y cierre de permisos.',
      'Compilación de planos As-Built, certificados de materiales, registros NDT y acta de entrega mecánica.',
    ],
    materiales: [
      'Solución jabonosa de alta viscosidad.',
      'Empacaduras nuevas para manholes (24" / 36") y bridas de proceso.',
      'Lubricante antiadherente (anti-seize) para espárragos.',
      'Papelería técnica, carpetas de dossier y etiquetas de identificación.',
    ],
    equipos:
      'Bombas de vacío eléctricas/neumáticas, cajas de vacío (rectangulares y de esquina) con visor acrílico.',
    herramientas: 'Torquímetros calibrados, llaves de impacto.',
    instrumentos:
      'Vacuómetro calibrado (0-30 inHg), cámara fotográfica intrínsecamente segura para registro.',
  },
  {
    fase: 'RUTINAS Y CBM · Programa Sistemático En Servicio (MM-MANT-API-001)',
    edtRange: 'Días 156 - 163 · S/M/T/SM/A',
    procedimientos: [
      'Inspección externa mensual API 653 Anexo C, sellos de techo flotante, válvulas P-V y arrestallamas (SOP 3.1).',
      'Arranque semanal motobomba diésel SCI (30 min), refractometría AFFF 3%, vidrios frangibles y caudal Pitot (SOP 3.6 · RUT-SCI01).',
      'Contraste Radar ATG vs aforo manual (±3 mm tras 30 min reposo API RP 2003) y Proof Test LAHH + cierre MOV (SOP 3.5 · RUT-INS01).',
      'Limpieza separadores API/CPI/DAF (STAA), calibración Oil-in-Water (<15 ppm), aire instrumentos (-40 °C) y HPU ISO 4406 (SOP 3.3/3.6 · RUT-STAA / RUT-HID01).',
      'Termografía IRT (ISO 18434-1), vibraciones FFT/láser (ISO 10816-3) y protección catódica Cu/CuSO₄ (-850 mV / < 5 Ohm).',
    ],
    materiales: [
      'Concentrado AFFF 3% y discos de ruptura borosilicato para cámaras de espuma SCI.',
      'Soluciones buffer pH 4/7/10, pasta detectora agua-crudo y aceite hidráulico ISO VG 46.',
      'Filtros coalescentes 0.01 µm, desecante aire instrumentos, grasa EP-2 y solución Cu/CuSO₄.',
    ],
    equipos:
      'Motobomba diésel SCI, separadores CPI/DAF STAA, compresor aire instrumentos, HPU MOV y rectificadores de protección catódica.',
    herramientas:
      'Cinta de aforo antichispa aterrada, tubo Pitot, engrasadora calibrada, alineador láser y llaves antichispa.',
    instrumentos:
      'Cámara termográfica IR, analizador FFT triaxial, detector ultrasonido 40 kHz, higrómetro punto de rocío, refractómetro AFFF, comunicador HART y telurómetro.',
  },
];

export const SIAHO_PROTOCOLS = {
  protocoloCritico:
    'Ninguna actividad preventiva o predictiva iniciará sin Permiso de Trabajo (Frío / Caliente / Espacio Confinado / Altura) firmado por Operaciones, Ing. Residente y Supervisor SIAHO, acompañado de Análisis de Riesgos en el Trabajo (ART) divulgado al personal ejecutor, prueba atmosférica calibrada y aplicación estricta de barreras LOTO y control de electricidad estática (MM-MANT-API-001 Sec. 5).',
  medidasPreventivas: [
    {
      titulo: 'Bloqueo y Etiquetado (LOTO — OSHA 1910.147)',
      detalle:
        'Aislamiento mecánico positivo (bridas ciegas certificadas) y eléctrico (interruptores abiertos en CCM con candado individual, tarjeta personal y prueba de arranque cero) antes de intervenir bombas, agitadores, válvulas motorizadas (MOV) o ingresar a tanques.',
    },
    {
      titulo: 'Atmósferas Peligrosas y Espacios Confinados (API 2015)',
      detalle:
        'Monitoreo continuo calibrado de gases exigiendo O₂ entre 19.5% y 23.5%, LEL = 0%, H₂S < 1 ppm y CO < 25 ppm. Uso obligatorio de equipo de aire autocontenido (SCBA) durante fases iniciales de apertura de manholes y limpieza de borras, registro de entrada/salida y presencia permanente de Vigía Exterior.',
    },
    {
      titulo: 'Control de Electricidad Estática (API RP 2003)',
      detalle:
        'Prohibido realizar aforos manuales, muestreos o trabajos sobre techo flotante durante tormentas eléctricas, vientos > 40 km/h o dentro de los 30 minutos posteriores a la detención del bombeo de llenado. Toda herramienta metálica utilizada en áreas Clase I Div. 1 debe ser certificada antichispa (bronce-berilio/latón).',
    },
    {
      titulo: 'Trabajos en Caliente (Soldadura/Corte — ASME/NFPA)',
      detalle:
        'Barrido de gases previo (LEL = 0%), mantas ignífugas para contener chispas, extintores PQS de 20 lbs en cada frente y puesta a tierra de máquinas de soldar y casco del tanque (< 5 Ohmios).',
    },
    {
      titulo: 'Trabajos en Altura y Control Ambiental',
      detalle:
        'Andamios multidireccionales certificados con tarjeta verde y líneas de vida (> 1.80 m). Contención secundaria bajo bombas, HPU y compresores; segregación trazable de borras petrolizadas, aguas aceitosas (STAA) y abrasivo gastado.',
    },
  ],
  eppBasico: [
    {
      zona: 'Cabeza',
      detalle:
        'Casco de seguridad dieléctrico tipo I clase E con barbuquejo de 3 puntos.',
    },
    {
      zona: 'Ojos y Rostro',
      detalle:
        'Lentes de seguridad con protección lateral (claros para interior de tanque, oscuros para exterior) con tratamiento antiempañante.',
    },
    {
      zona: 'Cuerpo',
      detalle:
        'Braga / overol ignífugo (resistente al fuego - FRC) con cintas reflectivas de alta visibilidad.',
    },
    {
      zona: 'Manos',
      detalle:
        'Guantes de carnaza o vaqueta reforzada para maniobras mecánicas generales.',
    },
    {
      zona: 'Pies',
      detalle:
        'Botas de seguridad con puntera de acero/composite, suela dieléctrica y antideslizante resistente a hidrocarburos.',
    },
    {
      zona: 'Auditiva',
      detalle: 'Tapones auditivos de inserción o tipo copa (NRR ≥ 25 dB).',
    },
  ],
  eppEspecializado: [
    {
      actividad: 'Limpieza Interna y Saneamiento',
      detalle:
        'Traje impermeable desechable (Tyvek / PVC), botas de goma caña alta con puntera de acero, guantes de nitrilo largo, respirador cara completa (Full-Face) con cartuchos para vapores orgánicos y gases ácidos.',
    },
    {
      actividad: 'Soldadura y Oxicorte',
      detalle:
        'Careta de soldar fotosensible adaptable a casco, peto, mangas y polainas de carnaza, guantes largos de soldador y respirador media cara con filtros P100 para humos metálicos.',
    },
    {
      actividad: 'Sand Blasting',
      detalle:
        'Escafandra con suministro de aire respirable filtrado (grado D) y regulador de flujo, traje de lona/cuero grueso y guantes de alta resistencia a la abrasión.',
    },
    {
      actividad: 'Pintura Airless',
      detalle:
        'Respirador Full-Face con cartuchos para vapores orgánicos + prefiltros N95 y traje Tyvek con capucha.',
    },
    {
      actividad: 'Trabajo en Altura',
      detalle:
        'Arnés de cuerpo completo (4 argollas) con doble eslinga y absorbedor de impacto.',
    },
  ],
};
