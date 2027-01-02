import { withBaseUrl, withExternalMediaUrl } from './activitiesData';

export type ChecklistStatus = 'Conforme' | 'Pendiente' | 'No conforme' | 'No aplica';
export type CommitmentStatus = 'Cumplido' | 'En seguimiento' | 'Pendiente';

export interface DigitalSignatureRecord {
  dataUrl: string;
  width: number;
  height: number;
  signedAt: string;
  inkColor: string;
}

export interface MinutaAttendee {
  id: string;
  name: string;
  role: string;
  organization: string;
  attendance: 'Presencial' | 'Remoto / Coordinación';
  signature?: DigitalSignatureRecord;
}

export interface MinutaCommitment {
  id: string;
  code: string;
  description: string;
  responsible: string;
  dueDate: string;
  status: CommitmentStatus;
}

export interface MinutaNarrativeSection {
  id: string;
  title: string;
  body: string;
}

export interface MinutaSignatureSlot {
  id: string;
  label: string;
  name: string;
  role: string;
  organization: string;
  signature?: DigitalSignatureRecord;
}

export interface MinutaData {
  documentCode: string;
  revision: string;
  dateYmd: string;
  issueDateYmd: string;
  documentStatus: string;
  processArea: string;
  location: string;
  subject: string;
  tankCode: string;
  contractRef: string;
  residentEngineer: string;
  operationsManager: string;
  planningSiho: string;
  executiveSummary: string;
  attendees: MinutaAttendee[];
  agenda: string[];
  sections: MinutaNarrativeSection[];
  commitments: MinutaCommitment[];
  generalRemarks: string;
  signatures: MinutaSignatureSlot[];
  conformitySignature?: MinutaSignatureSlot;
}

export type ChecklistCategory =
  | 'Seguridad y Permisos'
  | 'Interior y Drenaje'
  | 'Cierre y Torqueo'
  | 'Válvulas y Bridas'
  | 'Orden y Documentación';

export interface DeliveryChecklistItem {
  id: string;
  code: string;
  category: ChecklistCategory;
  item: string;
  standardRef: string;
  criteria: string;
  measurement: string;
  status: ChecklistStatus;
  notes: string;
}

export interface NormativeCallout {
  id: string;
  standard: string;
  clause: string;
  scope: string;
  application: string;
}

export interface DrainPhotoEvidence {
  id: string;
  code: string;
  stage:
    | 'Antes'
    | 'Ejecución'
    | 'Verificación'
    | 'Inspección Interna'
    | 'Bridas y Válvulas'
    | 'Manholes'
    | 'Planos Técnicos';
  title: string;
  caption: string;
  imageUrl: string;
  width: number;
  height: number;
}

export interface DrainReportData {
  documentCode: string;
  revision: string;
  dateYmd: string;
  pipeNominalIn: number;
  pipeOdMm: number;
  pipeIdMm: number;
  pipeWallMm: number;
  pipeMaterial: string;
  beforeIn: number;
  afterIn: number;
  beforeReadingNote: string;
  afterReadingNote: string;
  executiveSummary: string;
  executionSteps: string[];
  considerations: string[];
  conclusions: string;
  inspectorName: string;
  executorName: string;
  residentName: string;
  managerName: string;
}

export interface HydraulicComparisonMetrics {
  pipeNominalIn: number;
  pipeNominalMm: number;
  pipeAreaIn2: number;
  pipeAreaCm2: number;
  beforeIn: number;
  beforeMm: number;
  afterIn: number;
  afterMm: number;
  cutIn: number;
  cutMm: number;
  minEqualAreaIn: number;
  minEqualAreaMm: number;
  curtainBeforeIn2: number;
  curtainBeforeCm2: number;
  curtainAfterIn2: number;
  curtainAfterCm2: number;
  hdBefore: number;
  hdAfter: number;
  areaRatioBefore: number;
  areaRatioAfter: number;
  velFactorBefore: number;
  velFactorAfter: number;
  areaGainPct: number;
}

export interface VideoChapter {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  startSec: number;
  endSec: number;
  narrationEs: string;
  keyTags: string[];
  sourceRef: string;
}

export interface OriginalFieldClip {
  id: string;
  code: string;
  title: string;
  phase: string;
  originalWaRef: string;
  durationSec: number;
  fileUrl: string;
  posterUrl: string;
  downloadName: string;
  description: string;
}

export type ChecklistPhotoGroup =
  | 'valvulas'
  | 'sellos'
  | 'igualacion_potencial'
  | 'puesta_a_tierra'
  | 'manholes';

export interface ChecklistFieldPhoto {
  id: string;
  group: ChecklistPhotoGroup;
  code: string;
  stage: string;
  title: string;
  caption: string;
  imageUrl: string;
  width: number;
  height: number;
  dateLabel: string;
}

export interface ChecklistUploadedPhoto {
  id: string;
  group: ChecklistPhotoGroup;
  code: string;
  title: string;
  caption: string;
  dataUrl: string;
  width: number;
  height: number;
  capturedAt: string;
}

export interface ChecklistPhotoGroupMeta {
  key: ChecklistPhotoGroup;
  number: string;
  codePrefix: string;
  title: string;
  shortTitle: string;
  checklistRef: string;
  description: string;
  pendingNote: string;
  extraPendingNote?: string;
}

export interface ChecklistApi653Item {
  id: string;
  activity: string;
  api653Clause: string;
  complementaryRef: string;
  evidenceCodes: string;
  justification: string;
  operationalNote: string;
}

export interface CierreT2307State {
  version: number;
  updatedAt: string;
  minuta: MinutaData;
  checklist: DeliveryChecklistItem[];
  drainReport: DrainReportData;
  checklistPhotos?: ChecklistUploadedPhoto[];
}

export const CIERRE_T2307_STORAGE_KEY = 'sgm_api653_cierre_t2307_v1';
export const CIERRE_T2307_SCHEMA_VERSION = 6;

export const T2307_CONFORMITY_DECLARATION =
  'Por medio de la presente firma se deja constancia de la conformidad con la inspección, verificación de campo, registro fotográfico y entrega técnica correspondiente al Tanque T-23-07, conforme a las normas API Std 653 / API Std 650 / ASME PCC-1 y especificaciones del contrato.';

export const CONFORMITY_SIGNATURE_ID = 'sig-conformity';

export function createDefaultConformitySignature(): MinutaSignatureSlot {
  return {
    id: CONFORMITY_SIGNATURE_ID,
    label: 'Firma de Conformidad:',
    name: 'Ing. Gustavo Fajardo',
    role: 'Inspector / Representante Técnico',
    organization: 'PDVSA — Planta Guatire',
  };
}

export function formatSignatureTimestamp(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function normalizeSignerName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export const REPORTAJE_VIDEO_META = {
  fileUrl: withExternalMediaUrl('assets/aistudio/cierre-t2307/reportaje_cierre_t2307_2026-12-17.mp4'),
  posterUrl: withBaseUrl('assets/aistudio/cierre-t2307/reportaje_poster.jpg'),
  downloadName: 'Reportaje_Cierre_T23-07_2026-12-17.mp4',
  resolution: '1280 × 720 (HD 720p)',
  codec: 'H.264 / AAC Estéreo',
  durationSec: 108.65,
  chaptersCount: 7,
  sizeLabel: '4,6 MB',
};

export const T2307_ASSET_SUMMARY = {
  tankCode: 'T-23-07',
  shortCode: 'T23-07',
  plant: 'Planta de Distribución y Llenado Guatire, Estado Miranda',
  product: 'Gasolina',
  roofType: 'Techo Flotante',
  diameterM: '27,432 m',
  heightM: '14,656 m',
  capacity: '8.662 m³ (54.823 bbl)',
  closureDateLabel: '17/12/2026',
  closureDateLong: 'jueves 17 de diciembre de 2026',
  contractor: 'Inversora La Experta B.G., C.A.',
  rif: 'J-410856882',
  client: 'PDVSA — Planta de Distribución Guatire',
};

export const NORMATIVE_CALLOUTS: NormativeCallout[] = [
  {
    id: 'norm-api650',
    standard: 'API Std 650',
    clause: '§5.8.7 · Figs. 5.16–5.18 · Tabla 5.16b',
    scope: 'Sumideros de drenaje de agua y boquillas internas',
    application:
      'Regula la geometría de sumideros de drenaje de fondo (water drawoff sumps), codos de succión y holguras de instalación. Bajo criterio hidráulico de ingeniería (h = 1·D) acordado en inspección conjunta, el extremo de la tubería Ø 6" se posicionó a 6,00" (152,4 mm) del fondo del sumidero.',
  },
  {
    id: 'norm-api653',
    standard: 'API Std 653',
    clause: '§9.1, §10.4, §12.2 y §12.3',
    scope: 'Inspección, reparación, alteración y retorno a servicio',
    application:
      'Establece la inspección visual previa al cierre y los requisitos de verificación. El recorte se ejecutó en frío sobre un extremo interno no sometido a presión, sin soldaduras sobre la envolvente ni el fondo, preservando la integridad de la prueba hidrostática previa.',
  },
  {
    id: 'norm-b313',
    standard: 'ASME B31.3',
    clause: '§304, §328, §335 y §341',
    scope: 'Tuberías de proceso, ensamblaje bridado e inspección visual',
    application:
      'Define el acabado limpio del corte en extremo de tubería (esmerilado de rebabas y borde libre de aristas vivas), alineación de bridas (concentricidad y paralelismo de caras) y verificación visual (VT) previa al cierre del sistema.',
  },
  {
    id: 'norm-pcc1',
    standard: 'ASME PCC-1-2022',
    clause: '§10, §11 y Apéndice E / F',
    scope: 'Ensamblaje de uniones bridadas atornilladas',
    application:
      'Aplica al cierre de ambos manholes de cuerpo y al retorqueo de bridas Ø 6": empacaduras nuevas CNA, paralelismo de caras con regla metálica, numeración de espárragos y apriete cruzado escalonado (30%, 60%, 100%) más ronda circular correlativa al 100%.',
  },
  {
    id: 'norm-api2015',
    standard: 'API Std 2015 / RP 2016',
    clause: 'Entrada segura y limpieza de tanques',
    scope: 'Espacios confinados, permisos y control atmosférico',
    application:
      'Respalda la charla preventiva SIHO, apertura y cierre de permisos de trabajo, monitoreo atmosférico seguro antes del ingreso al sumidero, uso de EPP completo y control de chispas durante el corte mecánico del tramo excedente.',
  },
];

export const CIERRE_PHOTO_GALLERY: DrainPhotoEvidence[] = [
  {
    id: 'ph-04',
    code: 'FIG-01',
    stage: 'Antes',
    title: 'Vista general del drenaje en sumidero (antes)',
    caption:
      'Tubería vertical Ø 6" dentro del sumidero circular del T-23-07 con cinta métrica posicionada desde el fondo previo al ajuste.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_04.jpg'),
    width: 432,
    height: 960,
  },
  {
    id: 'ph-05',
    code: 'FIG-02',
    stage: 'Antes',
    title: 'Lectura inicial: ~2-1/2" (63,5 mm)',
    caption:
      'Detalle de la cinta métrica INGCO mostrando el borde inferior de la tubería a ~2-1/2" (63,5 mm; lectura ~6,4 cm) del fondo del sumidero, por debajo de la holgura h = 1·D.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_05.jpg'),
    width: 1280,
    height: 960,
  },
  {
    id: 'ph-12',
    code: 'FIG-03',
    stage: 'Ejecución',
    title: 'Trazado y corte del tramo inferior en sumidero',
    caption:
      'Técnico con cinta guía perimetral sobre el extremo inferior de la tubería Ø 6" preparando el corte mecánico recto dentro del sumidero circular.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_12.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'ph-13',
    code: 'FIG-04',
    stage: 'Ejecución',
    title: 'Anillo metálico retirado (~3-1/2" / 88,9 mm)',
    caption:
      'Segmento anular de tubería de acero al carbono Ø 6" Sch 40 retirado en frío y depositado sobre el brocal del sumidero tras el corte.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_13.jpg'),
    width: 810,
    height: 1440,
  },
  {
    id: 'ph-14',
    code: 'FIG-05',
    stage: 'Verificación',
    title: 'Verificación final exacta: 6,00" (152,4 mm)',
    caption:
      'Cinta métrica INGCO en posición vertical confirmando exactamente 6" (152,4 mm) desde el fondo del sumidero hasta el extremo cortado (h = 1·D).',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_14.jpg'),
    width: 810,
    height: 1440,
  },
  {
    id: 'ph-08',
    code: 'FIG-06',
    stage: 'Bridas y Válvulas',
    title: 'Retorqueo en válvula de drenaje de fondo Ø 6"',
    caption:
      'Personal aplicando torque controlado sobre la válvula esférica bridada Ø 6" en la boquilla identificada como "DRENAJE DE FONDO".',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_08.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'ph-07',
    code: 'FIG-07',
    stage: 'Bridas y Válvulas',
    title: 'Control de paralelismo y alineación de brida Ø 6"',
    caption:
      'Verificación de concentricidad con regla metálica y anillo centrador amarillo de empacadura espirometálica (SWG) en línea exterior.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_07.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'ph-10',
    code: 'FIG-08',
    stage: 'Bridas y Válvulas',
    title: 'Alineación en brida válvula compuerta Ø 6" (06A 14367)',
    caption:
      'Regla metálica sobre la unión bridada de la válvula de compuerta Ø 6" Clase 150 confirmando paralelismo uniforme de caras.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_10.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'ph-01',
    code: 'FIG-09',
    stage: 'Manholes',
    title: 'Manhole N° 1 (42 esp.) — Empacadura CNA nueva',
    caption:
      'Montaje de la tapa del Manhole N° 1 (Ø 30"/36" · 42 espárragos) con empacadura verde de fibra comprimida sin asbesto (CNA) instalada.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_01.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'ph-03',
    code: 'FIG-10',
    stage: 'Manholes',
    title: 'Manhole N° 1 — Instalación de 42 espárragos',
    caption:
      'Enroscado manual de espárragos y tuercas en el Manhole N° 1 previo a la secuencia de torqueo escalonado.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_03.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'ph-11',
    code: 'FIG-11',
    stage: 'Manholes',
    title: 'Manhole N° 2 (Ø 24") abierto previo a inspección',
    caption:
      'Boca de visita N° 2 (Ø 24" · 22 espárragos) abierta y despejada para el recorrido de inspección conjunta con el Ing. Gustavo Fajardo.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_11.jpg'),
    width: 1080,
    height: 607,
  },
  {
    id: 'ph-15',
    code: 'FIG-12',
    stage: 'Manholes',
    title: 'Manhole N° 2 — Empacadura verde CNA y espárrago B7/2H',
    caption:
      'Detalle de asiento uniforme de la empacadura nueva CNA y proyección simétrica de hilos en espárrago ASTM A193 B7 / A194 2H.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_15.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'ph-17',
    code: 'FIG-13',
    stage: 'Manholes',
    title: 'Manhole N° 2 — Cerrado y numerado (1 al 22)',
    caption:
      'Tapa del Manhole N° 2 ensamblada con numeración secuencial cruzada del 1 al 22 lista para el apriete en tres fases y ronda circular.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_17.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'ph-18',
    code: 'FIG-14',
    stage: 'Planos Técnicos',
    title: 'Plano técnico — Espárrago Ø 3/4"-10 UNC × 4-1/2" (B7/2H)',
    caption:
      'Especificación del conjunto espárrago ASTM A193 Gr. B7 y 2 tuercas hex. pesadas ASTM A194 Gr. 2H (llave 1-1/4" / 31,75 mm) para Manhole 2 (22 espárragos en campo). Requisición ILE-00308 · Ítem 1 · Proyecto 4600141942. Torques ASME PCC-1 (75% fluencia): 247 lbf-pie (K=0,15), 279 lbf-pie (K=0,17) y 329 lbf-pie (K=0,20).',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/plano_esparrago_3_4_b7_mh2.jpg'),
    width: 1152,
    height: 864,
  },
  {
    id: 'ph-19',
    code: 'FIG-15',
    stage: 'Planos Técnicos',
    title: 'Plano técnico — Espárrago Ø 16 mm (≈ 5/8"-11 UNC) × 4-1/2"',
    caption:
      'Especificación del conjunto espárrago ASTM A193 Gr. B7 y 2 tuercas hex. pesadas ASTM A194 Gr. 2H (llave 1-1/16" / 27,0 mm) para bridas y manholes (ref. válvulas 2"–4" Cl. 150). Torques recomendados: 136 lbf-pie (K=0,15), 154 lbf-pie (K=0,17) y 181 lbf-pie (K=0,20).',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/plano_esparrago_16mm_5_8_b7.jpg'),
    width: 1152,
    height: 864,
  },
  {
    id: 'ph-20',
    code: 'FIG-16',
    stage: 'Inspección Interna',
    title: 'Perímetro interno bajo techo flotante (unión pared–fondo)',
    caption:
      'Inspección interna conjunta previa al cierre junto al Ing. Gustavo Fajardo: zona perimetral bajo el pontón del techo flotante limpia, seca y libre de lodos o residuos.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_18_interior_perimetro.jpg'),
    width: 360,
    height: 640,
  },
  {
    id: 'ph-21',
    code: 'FIG-17',
    stage: 'Inspección Interna',
    title: 'Fondo interno reparado con parches API 653 protegidos',
    caption:
      'Vista panorámica del piso del Tanque T-23-07 mostrando los parches solapados de esquinas redondeadas y cordones de soldadura recubiertos con imprimante epóxico gris, completamente limpios y secos.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_21_interior_parches_fondo.jpg'),
    width: 360,
    height: 640,
  },
  {
    id: 'ph-22',
    code: 'FIG-18',
    stage: 'Inspección Interna',
    title: 'Pata de soporte de techo flotante y placa de desgaste',
    caption:
      'Detalle de apoyo de pata de soporte del techo flotante sobre su placa de desgaste circular junto a parches de fondo pintados en imprimante gris; área despejada y verificada antes del cierre.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_20_interior_pata_techo.jpg'),
    width: 360,
    height: 640,
  },
  {
    id: 'ph-23',
    code: 'FIG-19',
    stage: 'Inspección Interna',
    title: 'Vista del sumidero circular y codo de drenaje Ø 6"',
    caption:
      'Recorrido interno hacia el sumidero de drenaje de fondo mostrando el codo y tubería interna Ø 6", línea interna soportada al fondo, parches de piso y patas del techo flotante en condición conforme.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_22_interior_sumidero_drenaje.jpg'),
    width: 360,
    height: 640,
  },
  {
    id: 'ph-24',
    code: 'FIG-20',
    stage: 'Inspección Interna',
    title: 'Panorámica longitudinal hacia boca de visita abierta',
    caption:
      'Barrido visual final a lo largo del fondo limpio y seco hacia la tubería interna inclinada y la boca de visita abierta al fondo, confirmando ausencia total de herramientas, trapos u objetos extraños previo al cierre.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_19_interior_fondo_manhole.jpg'),
    width: 360,
    height: 640,
  },
];

export const CIERRE_STUD_SPEC_DRAWINGS: DrainPhotoEvidence[] = CIERRE_PHOTO_GALLERY.filter(
  (p) => p.stage === 'Planos Técnicos'
);

export const CIERRE_INTERIOR_CLOSURE_PHOTOS: DrainPhotoEvidence[] = CIERRE_PHOTO_GALLERY.filter(
  (p) => p.stage === 'Inspección Interna'
);

export const CHECKLIST_PHOTO_GROUPS: ChecklistPhotoGroupMeta[] = [
  {
    key: 'valvulas',
    number: '3.1',
    codePrefix: 'VAL',
    title: 'Válvulas',
    shortTitle: 'Válvulas',
    checklistRef: 'CHK-12 / CHK-13',
    description:
      'Inspección visual de estado físico, alineación de bridas y retorqueo en válvulas de compuerta y bola del Tanque T-23-07.',
    pendingNote:
      'Pendiente de adjuntar registro fotográfico adicional de válvulas del Tanque T-23-07.',
  },
  {
    key: 'sellos',
    number: '3.2',
    codePrefix: 'SEL',
    title: 'Sellos y Empacaduras',
    shortTitle: 'Sellos / Empacaduras',
    checklistRef: 'CHK-08 / CHK-09 / CHK-12 / API 653 §4.2',
    description:
      'Verificación de empacaduras nuevas CNA en manholes, anillo centrador espirometálico (SWG) en bridas Ø 6" y conjunto de sello perimetral del techo flotante (zapata metálica primaria, brazos pantográficos y sello secundario elastomérico con pletinas).',
    pendingNote:
      'Pendiente de adjuntar registro fotográfico de sellos del Tanque T-23-07.',
  },
  {
    key: 'igualacion_potencial',
    number: '3.3',
    codePrefix: 'POT',
    title: 'Sistema de Igualación de Potencial',
    shortTitle: 'Igualación de potencial',
    checklistRef: 'API 653 Anexo C / API RP 545 / NFPA 780',
    description:
      'Verificación visual del cable flexible equipotencial (bonding) a lo largo de la escalera móvil y continuidad eléctrica entre la plataforma superior de la envolvente y el techo flotante.',
    pendingNote:
      'Pendiente de adjuntar evidencia fotográfica de campo del Tanque T-23-07.',
    extraPendingNote:
      'Registro complementario sugerido: fotografía de detalle de shunts perimetrales en el sello y lectura de continuidad eléctrica (ohmios) antes del llenado.',
  },
  {
    key: 'puesta_a_tierra',
    number: '3.4',
    codePrefix: 'TIE',
    title: 'Sistema de Puesta a Tierra',
    shortTitle: 'Puesta a tierra',
    checklistRef: 'API 653 Anexo C / API RP 2003 / COVENIN 200',
    description:
      'Revisión y ajuste de terminales/orejetas apernadas de descarga a tierra en la estructura de la escalera móvil y techo flotante.',
    pendingNote:
      'Pendiente de adjuntar evidencia fotográfica de campo del Tanque T-23-07.',
    extraPendingNote:
      'Registro complementario pendiente: fotografía de jabalinas/malla externa en base de envolvente y protocolo de medición de resistencia de puesta a tierra.',
  },
  {
    key: 'manholes',
    number: '3.5',
    codePrefix: 'MH',
    title: 'Manholes',
    shortTitle: 'Manholes',
    checklistRef: 'CHK-08 / CHK-09 / CHK-10 / CHK-11',
    description:
      'Apertura, inspección, montaje de empacadura CNA, instalación de espárragos, alineación de tapa y cierre numerado en Manholes N° 1 (42 esp.) y N° 2 (22 esp.).',
    pendingNote:
      'Pendiente de adjuntar registro fotográfico adicional de manholes del Tanque T-23-07.',
  },
];

export const CHECKLIST_VERIFIED_PHOTOS: ChecklistFieldPhoto[] = [
  // 3.1 VÁLVULAS (6 fotos reales verificadas de T-23-07)
  {
    id: 'chk-val-01',
    group: 'valvulas',
    code: 'VAL-01',
    stage: 'Válvulas',
    title: 'Válvula compuerta MCT 20" Cl. 150 WCB',
    caption:
      'Inspección visual de válvula de compuerta MCT Ø 20" Clase 150 en cuerpo de acero fundido WCB del Tanque T-23-07 (16/12/2026).',
    imageUrl: withBaseUrl('assets/aistudio/IMG_20261216_155138_737_14cc355e.jpg'),
    width: 432,
    height: 960,
    dateLabel: '16/12/2026',
  },
  {
    id: 'chk-val-02',
    group: 'valvulas',
    code: 'VAL-02',
    stage: 'Válvulas',
    title: 'Válvula compuerta CNV 14" Cl. 150 (sin volante)',
    caption:
      'Válvula de compuerta CNV Ø 14" Clase 150 con operador de engranajes; se registra observación de volante faltante para seguimiento.',
    imageUrl: withBaseUrl('assets/aistudio/t2307_cnv_150_still.jpg'),
    width: 540,
    height: 960,
    dateLabel: '16/12/2026',
  },
  {
    id: 'chk-val-03',
    group: 'valvulas',
    code: 'VAL-03',
    stage: 'Válvulas',
    title: 'Válvula de bola drenaje de fondo Ø 6" (retorqueo)',
    caption:
      'Aplicación de torque controlado sobre bridas de válvula esférica Ø 6" identificada como drenaje de fondo (17/12/2026).',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_08.jpg'),
    width: 540,
    height: 960,
    dateLabel: '17/12/2026',
  },
  {
    id: 'chk-val-04',
    group: 'valvulas',
    code: 'VAL-04',
    stage: 'Válvulas',
    title: 'Válvula compuerta MCT Ø 6" Cl. 150 OS&Y',
    caption:
      'Ajuste y verificación de apriete en válvula de compuerta MCT Ø 6" Clase 150 tipo vástago ascendente (OS&Y) del Tanque T-23-07.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_09.jpg'),
    width: 540,
    height: 960,
    dateLabel: '17/12/2026',
  },
  {
    id: 'chk-val-05',
    group: 'valvulas',
    code: 'VAL-05',
    stage: 'Válvulas',
    title: 'Brida válvula compuerta Ø 6" (06A 14367 PDVSA)',
    caption:
      'Control de paralelismo y alineación de caras con regla metálica en brida de válvula de compuerta Ø 6" Clase 150 (06A 14367 PDVSA).',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_10.jpg'),
    width: 540,
    height: 960,
    dateLabel: '17/12/2026',
  },
  {
    id: 'chk-val-06',
    group: 'valvulas',
    code: 'VAL-06',
    stage: 'Válvulas',
    title: 'Válvula de bola 4" Cl. 150 (drenaje, salida abierta)',
    caption:
      'Inspección visual de válvula esférica de drenaje Ø 4" Clase 150 con salida abierta previa a verificación de cierre y hermeticidad.',
    imageUrl: withBaseUrl('assets/aistudio/IMG_20261216_155002_523_d55cea6b.jpg'),
    width: 960,
    height: 432,
    dateLabel: '16/12/2026',
  },

  // 3.2 SELLOS Y EMPACADURAS (3 fotos reales verificadas de bridas/manholes T-23-07)
  {
    id: 'chk-sel-01',
    group: 'sellos',
    code: 'SEL-01',
    stage: 'Sellos y Empacaduras',
    title: 'Sello espirometálico SWG (anillo amarillo) Ø 6"',
    caption:
      'Verificación de concentricidad con regla metálica y anillo centrador amarillo de empacadura espirometálica (SWG) en brida Ø 6".',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_06.jpg'),
    width: 540,
    height: 960,
    dateLabel: '17/12/2026',
  },
  {
    id: 'chk-sel-02',
    group: 'sellos',
    code: 'SEL-02',
    stage: 'Sellos y Empacaduras',
    title: 'Empacadura nueva CNA verde en Manhole N° 1',
    caption:
      'Asiento de empacadura nueva verde de fibra comprimida sin asbesto (CNA) en el perímetro de sellado del Manhole N° 1.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_01.jpg'),
    width: 540,
    height: 960,
    dateLabel: '17/12/2026',
  },
  {
    id: 'chk-sel-03',
    group: 'sellos',
    code: 'SEL-03',
    stage: 'Sellos y Empacaduras',
    title: 'Empacadura CNA verde y proyección B7/2H en MH-2',
    caption:
      'Detalle de empacadura nueva CNA centrada y proyección simétrica de espárrago ASTM A193 B7 / A194 2H en Manhole N° 2.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_15.jpg'),
    width: 540,
    height: 960,
    dateLabel: '17/12/2026',
  },
  {
    id: 'chk-sel-04',
    group: 'sellos',
    code: 'SEL-04',
    stage: 'Sellos y Empacaduras',
    title: 'Sello primario techo flotante — zapata y soportes pantográficos',
    caption:
      'Inspección interna del espacio anular (rim space) del techo flotante mostrando la zapata metálica del sello primario, brazos/soportes pantográficos, membrana perimetral y fijaciones apernadas al borde del techo.',
    imageUrl: withBaseUrl('assets/aistudio/IMG-20261218-WA0115_26a8d5ca.jpg'),
    width: 899,
    height: 1599,
    dateLabel: '18/12/2026',
  },
  {
    id: 'chk-sel-05',
    group: 'sellos',
    code: 'SEL-05',
    stage: 'Sellos y Empacaduras',
    title: 'Sello primario — zapata metálica y clips empernados',
    caption:
      'Vista cercana del espacio anular con la lámina zapata del sello primario apoyada contra la envolvente pintada, láminas de empuje y canales/clips de sujeción con tuercas en la pestaña del techo flotante.',
    imageUrl: withBaseUrl('assets/aistudio/IMG-20261218-WA0114_daa9dd9b.jpg'),
    width: 899,
    height: 1599,
    dateLabel: '18/12/2026',
  },
  {
    id: 'chk-sel-06',
    group: 'sellos',
    code: 'SEL-06',
    stage: 'Sellos y Empacaduras',
    title: 'Sello secundario elastomérico y pletinas perimetrales',
    caption:
      'Inspección exterior del sello secundario tipo limpiador (wiper) en elastómero negro sujeto con pletinas galvanizadas apernadas sobre láminas protectoras metálicas perimetrales.',
    imageUrl: withBaseUrl('assets/aistudio/WA_1797603486531_68c9c33e.jpeg'),
    width: 1280,
    height: 526,
    dateLabel: '18/12/2026',
  },

  // 3.3 SISTEMA DE IGUALACIÓN DE POTENCIAL (1 foto real verificada de T-23-07)
  {
    id: 'chk-pot-01',
    group: 'igualacion_potencial',
    code: 'POT-01',
    stage: 'Sistema de Igualación de Potencial',
    title: 'Cable equipotencial en escalera móvil y techo flotante',
    caption:
      'Vista general de la escalera móvil de acceso al techo flotante con personal en inspección y cable flexible continuo de igualación de potencial (bonding) tendido desde la plataforma superior hacia el techo flotante; se observa además el sello secundario perimetral.',
    imageUrl: withBaseUrl('assets/aistudio/IMG-20261218-WA0116_92309f2c.jpg'),
    width: 1200,
    height: 1600,
    dateLabel: '18/12/2026',
  },

  // 3.4 SISTEMA DE PUESTA A TIERRA (1 foto real verificada de T-23-07)
  {
    id: 'chk-tie-01',
    group: 'puesta_a_tierra',
    code: 'TIE-01',
    stage: 'Sistema de Puesta a Tierra',
    title: 'Ajuste de terminal de puesta a tierra en soporte soldado',
    caption:
      'Técnico verificando y apretando la conexión apernada del terminal/orejeta del conductor flexible de descarga a tierra (perno y arandela) sobre la pestaña metálica soldada en la estructura de la escalera móvil / techo flotante.',
    imageUrl: withBaseUrl('assets/aistudio/IMG-20261218-WA0117_9a116f6f.jpg'),
    width: 899,
    height: 1599,
    dateLabel: '18/12/2026',
  },

  // 3.5 MANHOLES (6 fotos reales verificadas de T-23-07)
  {
    id: 'chk-mh-01',
    group: 'manholes',
    code: 'MH-01',
    stage: 'Manholes',
    title: 'Manhole N° 1 abierto (42 perforaciones)',
    caption:
      'Estado previo del Manhole N° 1 de cuerpo circular abierto con 42 perforaciones limpias para montaje de empacadura y tapa (16/12/2026).',
    imageUrl: withBaseUrl('assets/aistudio/IMG_20261216_155451_885_d2cc622b.jpg'),
    width: 432,
    height: 960,
    dateLabel: '16/12/2026',
  },
  {
    id: 'chk-mh-02',
    group: 'manholes',
    code: 'MH-02',
    stage: 'Manholes',
    title: 'Manhole N° 1 — Montaje de empacadura CNA',
    caption:
      'Presentación de tapa del Manhole N° 1 (42 espárragos) con empacadura nueva verde CNA colocada en la cara de sellado.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_01.jpg'),
    width: 540,
    height: 960,
    dateLabel: '17/12/2026',
  },
  {
    id: 'chk-mh-03',
    group: 'manholes',
    code: 'MH-03',
    stage: 'Manholes',
    title: 'Manhole N° 1 — 42 espárragos instalados',
    caption:
      'Enroscado de los 42 espárragos y tuercas en el Manhole N° 1 previo a la secuencia de apriete escalonado.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_03.jpg'),
    width: 540,
    height: 960,
    dateLabel: '17/12/2026',
  },
  {
    id: 'chk-mh-04',
    group: 'manholes',
    code: 'MH-04',
    stage: 'Manholes',
    title: 'Manhole N° 2 (Ø 24") abierto previo a inspección',
    caption:
      'Boca de visita N° 2 (Ø 24" · 22 espárragos) abierta y despejada para el recorrido conjunto con el Ing. Gustavo Fajardo.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_11.jpg'),
    width: 960,
    height: 540,
    dateLabel: '17/12/2026',
  },
  {
    id: 'chk-mh-05',
    group: 'manholes',
    code: 'MH-05',
    stage: 'Manholes',
    title: 'Manhole N° 2 — Montaje y alineación de tapa',
    caption:
      'Posicionamiento y centrado de la tapa del Manhole N° 2 con cuadrilla mecánica de Inversora La Experta B.G., C.A.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_16.jpg'),
    width: 540,
    height: 960,
    dateLabel: '17/12/2026',
  },
  {
    id: 'chk-mh-06',
    group: 'manholes',
    code: 'MH-06',
    stage: 'Manholes',
    title: 'Manhole N° 2 — Cerrado y numerado (1 al 22)',
    caption:
      'Tapa del Manhole N° 2 ensamblada con numeración secuencial cruzada del 1 al 22 para las cuatro rondas de torqueo ASME PCC-1.',
    imageUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_17.jpg'),
    width: 540,
    height: 960,
    dateLabel: '17/12/2026',
  },
];

export function checklistUploadedToFieldPhoto(
  ph: ChecklistUploadedPhoto
): ChecklistFieldPhoto {
  const groupMeta = CHECKLIST_PHOTO_GROUPS.find((g) => g.key === ph.group);
  return {
    id: ph.id,
    group: ph.group,
    code: ph.code,
    stage: groupMeta?.title ?? 'Revisión de Campo',
    title: ph.title,
    caption: ph.caption,
    imageUrl: ph.dataUrl,
    width: ph.width,
    height: ph.height,
    dateLabel: ph.capturedAt,
  };
}

export const CHECKLIST_API653_FOUNDATION: ChecklistApi653Item[] = [
  {
    id: 'api653-valvulas',
    activity: 'Válvulas y boquillas bridadas',
    api653Clause: 'API 653 §4.3, §6.3, §9.11 y Anexo C',
    complementaryRef: 'ASME B16.5 / ASME PCC-1-2022',
    evidenceCodes: 'VAL-01 a VAL-06',
    justification:
      'API Std 653 exige evaluar visualmente la condición externa, estanqueidad, alineación y operatividad de las boquillas, bridas y válvulas asociadas antes del retorno a servicio, verificando que no existan fugas, desalineaciones ni deterioro que comprometan la frontera de presión del tanque.',
    operationalNote:
      'Las observaciones menores identificadas (palanca faltante en válvula de bola Ø 6" y volante en válvula compuerta CNV Ø 14") quedan registradas para seguimiento operativo y no comprometen la integridad estructural de la envolvente.',
  },
  {
    id: 'api653-sellos',
    activity: 'Empacaduras de cierre y sellos perimetrales del techo flotante',
    api653Clause: 'API 653 §4.2, §6.3, §9.13 y Anexo C (C.1.1 / C.2)',
    complementaryRef: 'API Std 650 Apéndice C / ASME PCC-1',
    evidenceCodes: 'SEL-01 a SEL-06',
    justification:
      'Para tanques de techo flotante externo en servicio de gasolina, API Std 653 establece la inspección del sistema de sellado perimetral (espacio anular / rim space): zapata metálica del sello primario, brazos/soportes pantográficos, fijaciones apernadas al borde del techo y sello secundario elastomérico con láminas protectoras (weather shields). Su integridad es clave para controlar emisiones de vapores inflamables, evitar ingreso de agua de lluvia y mantener el libre desplazamiento del techo.',
    operationalNote:
      'Adicionalmente, en bridas y manholes se instalaron empacaduras nuevas CNA y se verificó el centrado de anillo espirometálico SWG antes del apriete escalonado.',
  },
  {
    id: 'api653-potencial',
    activity: 'Sistema de igualación de potencial (bonding / escalera móvil)',
    api653Clause: 'API 653 §4.2.3 y Anexo C (Inspección de accesorios de techo flotante)',
    complementaryRef: 'API RP 545 / NFPA 780',
    evidenceCodes: 'POT-01',
    justification:
      'Las listas de verificación de API Std 653 (Anexo C) requieren comprobar el estado físico y la continuidad de los puentes equipotenciales y cables flexibles (bonding) entre la envolvente, la escalera móvil (rolling ladder) y el techo flotante. Esto evita diferencias de potencial eléctrico durante descargas atmosféricas y maniobras de llenado, reduciendo el riesgo de chispas en el espacio anular donde pueden coexistir vapores de hidrocarburos.',
    operationalNote:
      'Se recomienda complementar el registro fotográfico con el detalle de los shunts perimetrales del sello y la verificación de continuidad eléctrica previa al llenado.',
  },
  {
    id: 'api653-tierra',
    activity: 'Sistema de puesta a tierra (terminales y descarga a masa)',
    api653Clause: 'API 653 Anexo C (Evaluación fuera de servicio)',
    complementaryRef: 'API RP 2003 / NFPA 70 / COVENIN 200',
    evidenceCodes: 'TIE-01',
    justification:
      'API Std 653 integra dentro de la evaluación previa al retorno a servicio la revisión de los dispositivos de puesta a tierra del tanque y sus accesorios móviles (orejetas soldadas, pernos, arandelas y conductores flexibles). Mantener las conexiones firmes y libres de aflojamiento asegura una trayectoria de baja impedancia para disipar cargas electrostáticas acumuladas durante el trasiego de gasolina.',
    operationalNote:
      'Dado que en TIE-01 se evidencia oxidación superficial leve en la pestaña soldada, se recomienda limpieza/protección localizada y adjuntar la fotografía de la jabalina externa junto con la medición de resistencia en ohmios.',
  },
  {
    id: 'api653-manholes',
    activity: 'Cierre mecánico de manholes e inspección interna final',
    api653Clause: 'API 653 §4.3, §9.1, §12.3 y §13',
    complementaryRef: 'ASME PCC-1-2022 / API 2015',
    evidenceCodes: 'MH-01 a MH-06 · FIG-16 a FIG-20',
    justification:
      'API Std 653 exige documentar la condición interna final (fondo limpio, parches protegidos, apoyos de techo y sumidero libre de objetos extraños) antes de clausurar las bocas de visita, así como controlar el reensamblaje mecánico de los manholes. La numeración cruzada (MH-2: 1 al 22), espárragos ASTM A193 B7 / A194 2H con proyección simétrica y el apriete en cuatro fases garantizan un sellado uniforme previo a la prueba de hermeticidad al llenado inicial (§12.3).',
    operationalNote:
      'Todo el registro fotográfico y documental pasa a conformar el expediente histórico de integridad del activo exigido por API Std 653 §13.',
  },
];

export const API653_CONCLUSION_SUMMARY =
  'Con base en los criterios aplicables de API Std 653 (§4.2, §4.3, §6.3, §9.1, §9.11, §9.13, §12.3, §13 y Anexo C), en concordancia con API Std 650, ASME PCC-1-2022, API RP 545 y API RP 2003, la verificación documentada en válvulas, empacaduras/sellos perimetrales del techo flotante, igualación de potencial en escalera móvil, conexión de puesta a tierra y cierre de manholes respalda técnicamente la condición segura de entrega mecánica del Tanque T-23-07. El retorno definitivo a servicio queda sujeto a la suscripción de firmas autógrafas, al seguimiento de observaciones menores en válvulas, a la verificación de continuidad/resistencia eléctrica (protocolo de ohmios y jabalina externa) y a la prueba de hermeticidad durante el llenado inicial (§12.3).';

export const VIDEO_CHAPTERS: VideoChapter[] = [
  {
    id: 'ch-01',
    number: 1,
    title: 'Apertura e Inspección Conjunta',
    subtitle: 'Presentación, permisos SIHO y bocas de visita listas',
    startSec: 0,
    endSec: 11.9,
    narrationEs:
      'Reportaje técnico de cierre y entrega del Tanque T-23-07 en la Planta de Distribución Guatire, correspondiente al 17 de diciembre de 2026. Tras la charla preventiva SIHO y la apertura de permisos, se prepararon las bocas de visita para la inspección conjunta.',
    keyTags: ['T-23-07', 'SIHO', '17/12/2026'],
    sourceRef: 'Portada · FIG-11 · FIG-09',
  },
  {
    id: 'ch-02',
    number: 2,
    title: 'Cierre Manhole N° 1 y Alineación de Bridas',
    subtitle: '42 espárragos, regla metálica y torqueo en drenaje Ø 6"',
    startSec: 11.9,
    endSec: 23.7,
    narrationEs:
      'Durante la jornada se ensambló el Manhole número uno de cuarenta y dos espárragos con empacadura nueva. En paralelo, se comprobó el paralelismo y concentricidad de las bridas de seis pulgadas con regla metálica y se retorqueó la válvula del drenaje de fondo.',
    keyTags: ['42 espárragos', 'Bridas Ø 6"', 'ASME PCC-1'],
    sourceRef: 'FIG-10 · FIG-07 · FIG-08 · FIG-06',
  },
  {
    id: 'ch-03',
    number: 3,
    title: 'Medición Inicial y Ajuste del Drenaje Ø 6"',
    subtitle: 'Lectura ~2-1/2" y corte en frío de anillo ~3-1/2"',
    startSec: 23.7,
    endSec: 35.6,
    narrationEs:
      'En el recorrido con el ingeniero Gustavo Fajardo y el ingeniero John Miranda se verificó la altura inicial del drenaje de fondo, cercana a dos pulgadas y media desde el sumidero. Se trazó la línea guía y se retiró en frío un anillo de tres pulgadas y media, sin aplicar soldadura.',
    keyTags: ['~2-1/2" → corte', 'Anillo ~3-1/2"', 'Sin soldadura'],
    sourceRef: 'FIG-01 · FIG-02 · FIG-03 · FIG-04',
  },
  {
    id: 'ch-04',
    number: 4,
    title: 'Verificación Final a 6" e Inspección Interna',
    subtitle: 'Cinta INGCO (152,4 mm), balance h = 1·D y recorrido interno (FIG-16 a FIG-20)',
    startSec: 35.6,
    endSec: 58.7,
    narrationEs:
      'La medición final confirmó exactamente seis pulgadas, equivalentes a ciento cincuenta y dos coma cuatro milímetros desde el fondo del sumidero. Esta relación igual a un diámetro cuadruplica el área de cortina respecto al tubo. A continuación, el recorrido de inspección interna conjunta con el ingeniero Gustavo Fajardo documentó el perímetro bajo el pontón, los parches API 653 protegidos, las patas del techo flotante, el sumidero de drenaje y el fondo limpio y seco hacia la boca de visita abierta.',
    keyTags: ['6,00" exactos', 'h = 1·D', 'FIG-16 a FIG-20'],
    sourceRef: 'FIG-05 · Cuadro hidráulico · FIG-16 a FIG-20',
  },
  {
    id: 'ch-05',
    number: 5,
    title: 'Empacadura Nueva y Tapa Manhole N° 2',
    subtitle: 'Empacadura CNA verde, espárragos B7/2H y numeración 1–22',
    startSec: 58.7,
    endSec: 70.6,
    narrationEs:
      'Aprobado el interior del tanque, se instaló la empacadura verde nueva sin asbesto en el Manhole número dos de veinticuatro pulgadas. Se centraron los veintidós espárragos B7 con tuercas dos H y se numeró la tapa del uno al veintidós para el apriete cruzado.',
    keyTags: ['Manhole Ø 24"', '22 espárragos', 'Numeración 1–22'],
    sourceRef: 'FIG-12 · FIG-14 · foto_16 · FIG-13',
  },
  {
    id: 'ch-06',
    number: 6,
    title: 'Apriete Controlado en 3 Fases (30 / 60 / 100%)',
    subtitle: 'Secuencia cruzada en estrella con torquímetro calibrado',
    startSec: 70.6,
    endSec: 92.4,
    narrationEs:
      'El apriete controlado del Manhole número dos se ejecutó en tres fases cruzadas: primero al treinta por ciento, luego al sesenta por ciento y finalmente al cien por ciento del torque nominal, empleando torquímetro calibrado y contrallave de respaldo.',
    keyTags: ['30% · 60% · 100%', 'Patrón cruzado', 'Clips HD'],
    sourceRef: 'CLIP-01 · CLIP-02 · CLIP-03',
  },
  {
    id: 'ch-07',
    number: 7,
    title: 'Reapriete Correlativo Circular y Cierre Final',
    subtitle: 'Ronda circular perimetral y entrega del Tanque T-23-07',
    startSec: 92.4,
    endSec: 108.65,
    narrationEs:
      'Para finalizar, se aplicó la cuarta ronda circular correlativa al cien por ciento del torque nominal, compensando la relajación elástica de la empacadura. El Tanque T-23-07 queda cerrado, verificado y listo para su entrega formal sin incidentes.',
    keyTags: ['Fase 4 circular', 'Cierre conforme', '0 accidentes'],
    sourceRef: 'CLIP-04 · Placa de cierre',
  },
];

export const ORIGINAL_FIELD_CLIPS: OriginalFieldClip[] = [
  {
    id: 'clip-01',
    code: 'CLIP-01',
    title: 'Fase 1 — 30% Torque Nominal (Cruzado)',
    phase: 'Fase 1 · 30%',
    originalWaRef: 'VID-20261217-WA0232 (HD)',
    durationSec: 7.09,
    fileUrl: withExternalMediaUrl('assets/aistudio/cierre-t2307/clip_01_fase1_30.mp4'),
    posterUrl: withBaseUrl('assets/aistudio/cierre-t2307/clip_01_poster.jpg'),
    downloadName: 'T23-07_Clip01_Fase1_30pct.mp4',
    description:
      'Primera ronda de apriete en patrón cruzado al 30% sobre los 22 espárragos numerados del Manhole N° 2 (Ø 24").',
  },
  {
    id: 'clip-02',
    code: 'CLIP-02',
    title: 'Fase 2 — 60% Torque Nominal (Cruzado)',
    phase: 'Fase 2 · 60%',
    originalWaRef: 'VID-20261217-WA0254 (HD · dup. WA0253 omitido)',
    durationSec: 14.08,
    fileUrl: withExternalMediaUrl('assets/aistudio/cierre-t2307/clip_02_fase2_60.mp4'),
    posterUrl: withBaseUrl('assets/aistudio/cierre-t2307/clip_02_poster.jpg'),
    downloadName: 'T23-07_Clip02_Fase2_60pct.mp4',
    description:
      'Segunda fase cruzada al 60% del torque nominal con torquímetro de disparo calibrado y verificación secuencial entre dos técnicos.',
  },
  {
    id: 'clip-03',
    code: 'CLIP-03',
    title: 'Fase 3 — 100% Torque Nominal (Cruzado)',
    phase: 'Fase 3 · 100%',
    originalWaRef: 'VID-20261217-WA0261 (HD · dup. WA0260 omitido)',
    durationSec: 6.21,
    fileUrl: withExternalMediaUrl('assets/aistudio/cierre-t2307/clip_03_fase3_100.mp4'),
    posterUrl: withBaseUrl('assets/aistudio/cierre-t2307/clip_03_poster.jpg'),
    downloadName: 'T23-07_Clip03_Fase3_100pct.mp4',
    description:
      'Tercera fase cruzada alcanzando el 100% del torque nominal con sujeción de contrallave sobre la tapa del Manhole N° 2.',
  },
  {
    id: 'clip-04',
    code: 'CLIP-04',
    title: 'Fase 4 — Reapriete Correlativo Circular (100%)',
    phase: 'Fase 4 · Circular',
    originalWaRef: 'VID-20261217-WA0265 (HD · dup. WA0264 omitido)',
    durationSec: 12.29,
    fileUrl: withExternalMediaUrl('assets/aistudio/cierre-t2307/clip_04_fase4_circular.mp4'),
    posterUrl: withBaseUrl('assets/aistudio/cierre-t2307/clip_04_poster.jpg'),
    downloadName: 'T23-07_Clip04_Fase4_Circular_100pct.mp4',
    description:
      'Ronda circular perimetral final al 100% del torque nominal confirmando disparo uniforme y cierre completo de la boca de visita.',
  },
];

export function computeHydraulicMetrics(
  pipeNominalIn: number,
  beforeIn: number,
  afterIn: number
): HydraulicComparisonMetrics {
  const safeD = Math.max(1, Number.isFinite(pipeNominalIn) ? pipeNominalIn : 6);
  const safeBefore = Math.max(0.1, Number.isFinite(beforeIn) ? beforeIn : 2.5);
  const safeAfter = Math.max(0.1, Number.isFinite(afterIn) ? afterIn : 6.0);
  const inToMm = 25.4;
  const in2ToCm2 = 6.4516;

  const pipeAreaIn2 = (Math.PI * safeD * safeD) / 4;
  const curtainBeforeIn2 = Math.PI * safeD * safeBefore;
  const curtainAfterIn2 = Math.PI * safeD * safeAfter;
  const areaRatioBefore = curtainBeforeIn2 / pipeAreaIn2;
  const areaRatioAfter = curtainAfterIn2 / pipeAreaIn2;
  const velFactorBefore = pipeAreaIn2 / curtainBeforeIn2;
  const velFactorAfter = pipeAreaIn2 / curtainAfterIn2;
  const cutIn = Math.max(0, safeAfter - safeBefore);
  const areaGainPct = ((curtainAfterIn2 - curtainBeforeIn2) / curtainBeforeIn2) * 100;

  return {
    pipeNominalIn: safeD,
    pipeNominalMm: safeD * inToMm,
    pipeAreaIn2,
    pipeAreaCm2: pipeAreaIn2 * in2ToCm2,
    beforeIn: safeBefore,
    beforeMm: safeBefore * inToMm,
    afterIn: safeAfter,
    afterMm: safeAfter * inToMm,
    cutIn,
    cutMm: cutIn * inToMm,
    minEqualAreaIn: safeD / 4,
    minEqualAreaMm: (safeD / 4) * inToMm,
    curtainBeforeIn2,
    curtainBeforeCm2: curtainBeforeIn2 * in2ToCm2,
    curtainAfterIn2,
    curtainAfterCm2: curtainAfterIn2 * in2ToCm2,
    hdBefore: safeBefore / safeD,
    hdAfter: safeAfter / safeD,
    areaRatioBefore,
    areaRatioAfter,
    velFactorBefore,
    velFactorAfter,
    areaGainPct,
  };
}

export function formatNumVe(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '0';
  return value.toFixed(decimals).replace('.', ',');
}

export function formatSecondsMmSs(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDateSlash(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return ymd;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

const SPANISH_WEEKDAYS = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
];

const SPANISH_MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

export function formatDateLongEs(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return ymd;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = SPANISH_MONTHS[monthIdx];
  if (!monthName) return formatDateSlash(ymd);
  return `${day} de ${monthName} de ${year}`;
}

export function formatDateLongEsWithWeekday(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return ymd;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = SPANISH_MONTHS[monthIdx];
  if (!monthName) return formatDateSlash(ymd);
  const weekday = SPANISH_WEEKDAYS[new Date(Date.UTC(year, monthIdx, day)).getUTCDay()] ?? '';
  return weekday ? `${weekday} ${day} de ${monthName} de ${year}` : `${day} de ${monthName} de ${year}`;
}

export function createInitialCierreT2307State(): CierreT2307State {
  return {
    version: CIERRE_T2307_SCHEMA_VERSION,
    updatedAt: '2026-12-17T20:15:00.000Z',
    minuta: {
      documentCode: 'MIN-SGM-653-T2307-20261217',
      revision: '01',
      dateYmd: '2026-12-17',
      issueDateYmd: '2026-12-17',
      documentStatus: 'Vigente',
      processArea: 'Mantenimiento Mayor de Tanques',
      location: 'Planta de Distribución y Llenado Guatire — Área Tanque T-23-07',
      subject: 'Inspección conjunta, ajuste de drenaje de fondo Ø 6", cierre mecánico y entrega del Tanque T-23-07',
      tankCode: 'T-23-07 (Gasolina · Techo Flotante · 8.662 m³ / 54.823 bbl)',
      contractRef: 'Proyecto 4600141942 (Tanques PD Guatire) · Req. ILE-00308 · API 653 / API 650',
      residentEngineer: 'Ing. Danny Sánchez',
      operationsManager: 'Ing. Samuel Gill',
      planningSiho: 'Ing. Yrania Blanco / Juan Álvarez',
      executiveSummary:
        'En inspección conjunta con PDVSA (Ing. Gustavo Fajardo) se verificó el interior del Tanque T-23-07 y se ejecutó el ajuste en frío de la tubería interna de drenaje de fondo Ø 6" de ~2-1/2" (63,5 mm) a 6,00" (152,4 mm), cumpliendo el criterio hidráulico h = 1·D sin trabajos de soldadura. Aprobada la condición interna, se completó el cierre mecánico de los Manholes N° 1 (42 espárragos) y N° 2 (22 espárragos B7/2H) con empacaduras nuevas CNA, verificación de bridas exteriores Ø 6" y apriete controlado en cuatro fases, culminando con 0 incidentes SIHO.',
      attendees: [
        {
          id: 'att-1',
          name: 'Ing. Gustavo Fajardo',
          role: 'Inspector / Representante Técnico',
          organization: 'PDVSA — Planta Guatire',
          attendance: 'Presencial',
        },
        {
          id: 'att-2',
          name: 'Ing. Danny Sánchez',
          role: 'Ingeniero Residente en Planta',
          organization: 'Inversora La Experta B.G., C.A.',
          attendance: 'Presencial',
        },
        {
          id: 'att-3',
          name: 'Ing. John Miranda',
          role: 'Ingeniero de Campo',
          organization: 'Inversora La Experta B.G., C.A.',
          attendance: 'Presencial',
        },
        {
          id: 'att-4',
          name: 'Ing. Samuel Gill',
          role: 'Gerencia / Dirección de Obra',
          organization: 'Inversora La Experta B.G., C.A.',
          attendance: 'Remoto / Coordinación',
        },
        {
          id: 'att-5',
          name: 'Ing. Yrania Blanco',
          role: 'Planificación y Control de Obra',
          organization: 'Inversora La Experta B.G., C.A.',
          attendance: 'Remoto / Coordinación',
        },
      ],
      agenda: [
        'Verificación de permisos de trabajo, charla preventiva SIHO y condiciones seguras en el área del Tanque T-23-07.',
        'Recorrido de inspección interna y externa junto al Ing. Gustavo Fajardo previo al cierre definitivo.',
        'Revisión de la altura reglamentaria del drenaje de fondo Ø 6" respecto al fondo del sumidero y ejecución del ajuste a 6" (152,4 mm).',
        'Alineación y paralelismo de bridas exteriores Ø 6" y verificación de torqueo en válvulas asociadas.',
        'Cierre mecánico de bocas de visita (Manhole N° 1 de 42 espárragos y Manhole N° 2 de 22 espárragos) con empacaduras nuevas CNA y secuencia de apriete escalonado.',
        'Revisión del Checklist de Entrega (15 puntos), acuerdos de cierre y entrega documental (informe técnico, minuta, reporte diario y video reportaje).',
      ],
      sections: [
        {
          id: 'sec-1',
          title: '1. Antecedentes y contexto',
          body: 'El 16/12/2026 quedó formalmente aprobado el cierre del Tanque T-23-07 para el jueves 17/12/2026. Como hitos previos relevantes, la línea de drenaje de fondo superó la prueba hidrostática programada y el 09/12/2026 se completó la limpieza, secado, pintura perimetral y montaje de la válvula de retención (check) en el sumidero con sentido de flujo verificado. La jornada se ejecutó con prioridad sobre la entrega ordenada del T-23-07, manteniendo activo en paralelo el frente de remoción de fibra de vidrio del Tanque T-23-01.',
        },
        {
          id: 'sec-2',
          title: '2. Inspección conjunta y ajuste del drenaje de fondo Ø 6"',
          body: 'Durante la inspección realizada junto al Ing. Gustavo Fajardo se revisó el estado integral del interior del Tanque T-23-07 —perímetro bajo el pontón del techo flotante, parches solapados API 653 con imprimante epóxico gris, patas de soporte sobre placas de desgaste, sumidero y limpieza general del fondo (FIG-16 a FIG-20)— así como la tubería vertical interna del drenaje de fondo (Ø 6" NPS) dentro del sumidero circular. La lectura inicial con cinta métrica registró aproximadamente 2-1/2" (63,5 mm) desde el fondo del sumidero hasta el extremo del tubo. Con el fin de cumplir el criterio normativo e hidráulico (h = 1·D, igual al calibre nominal de 6"), se acordó y ejecutó en conjunto con el Ing. John Miranda y la cuadrilla mecánica de Inversora La Experta B.G., C.A. el corte en frío de un anillo excedente de aproximadamente 3-1/2" (88,9 mm) mediante disco abrasivo y cinta guía perimetral, sin aplicar soldadura sobre ningún componente a presión. La verificación final confirmó exactamente 6,00" (152,4 mm) desde el fondo del sumidero hasta el extremo del tubo.',
        },
        {
          id: 'sec-3',
          title: '3. Cierre mecánico de manholes y verificación de bridas',
          body: 'Se ejecutó el cierre de ambas bocas de visita de la envolvente: Manhole N° 1 (Ø 30"/36" · 42 espárragos) y Manhole N° 2 (Ø 24" · 22 espárragos), instalando empacaduras nuevas de fibra comprimida sin asbesto (CNA) aptas para servicio de gasolina y espárragos centrados con proyección uniforme de hilos (Ø 3/4"-10 UNC × 4-1/2" ASTM A193 Gr. B7 / A194 Gr. 2H, plano FIG-14 · Req. ILE-00308). En las bridas exteriores Ø 6" (válvula esférica de drenaje de fondo y válvula de compuerta Clase 150) se verificó concentricidad y paralelismo de caras con regla metálica y se aplicó torque controlado. Para el Manhole N° 2 se realizó la numeración cruzada del 1 al 22 y el apriete en cuatro rondas según ASME PCC-1-2022: Fase 1 al 30% cruzado, Fase 2 al 60% cruzado, Fase 3 al 100% cruzado y Fase 4 circular correlativa al 100%, todas documentadas en video.',
        },
        {
          id: 'sec-4',
          title: '4. Cierre de jornada y condiciones finales',
          body: 'Se retiraron herramientas, restos del anillo cortado, insumos y consumibles del interior y perímetro del tanque, dejando el área limpia y ordenada. Las actividades concluyeron sin incidentes ni accidentes (0 eventos SIHO). Queda pendiente únicamente la suscripción física de las firmas de aprobación en la presente minuta y el checklist anexo, así como el seguimiento a los puntos operacionales menores registrados en los compromisos.',
        },
      ],
      commitments: [
        {
          id: 'com-1',
          code: 'AC-01',
          description:
            'Ajustar la tubería interna de drenaje de fondo Ø 6" a una altura libre de 6,00" (152,4 mm) desde el fondo del sumidero y retirar el anillo excedente.',
          responsible: 'Ing. John Miranda / Ing. Danny Sánchez',
          dueDate: '17/12/2026',
          status: 'Cumplido',
        },
        {
          id: 'com-2',
          code: 'AC-02',
          description:
            'Emitir el Informe Técnico formal del ajuste del drenaje de fondo con esquema comparativo, cálculo hidráulico (h = 1·D) y sustento normativo (API 650/653, ASME B31.3/PCC-1).',
          responsible: 'Ing. Danny Sánchez',
          dueDate: '17/12/2026',
          status: 'Cumplido',
        },
        {
          id: 'com-3',
          code: 'AC-03',
          description:
            'Completar el cierre de Manholes N° 1 y N° 2 con empacaduras nuevas CNA y secuencia de apriete 30% / 60% / 100% cruzado más ronda circular correlativa.',
          responsible: 'Ing. John Miranda / Cuadrilla Mecánica',
          dueDate: '17/12/2026',
          status: 'Cumplido',
        },
        {
          id: 'com-4',
          code: 'AC-04',
          description:
            'Entregar el Video Reportaje HD de la inspección, ajuste y cierre del Tanque T-23-07 junto con el reporte diario oficial del 17/12/2026.',
          responsible: 'Ing. Danny Sánchez',
          dueDate: '17/12/2026',
          status: 'Cumplido',
        },
        {
          id: 'com-5',
          code: 'AC-05',
          description:
            'Recabar firmas autógrafas de aprobación de la minuta y checklist de entrega, y programar verificación de retorqueo/hermeticidad durante el llenado inicial.',
          responsible: 'Ing. Gustavo Fajardo / Ing. Danny Sánchez',
          dueDate: 'Al llenado / reinicio',
          status: 'En seguimiento',
        },
        {
          id: 'com-6',
          code: 'AC-06',
          description:
            'Dar seguimiento a las observaciones mecánicas externas menores registradas en la hoja de tornillería (palanca de válvula de bola 6" y volante de válvula compuerta 14").',
          responsible: 'Mantenimiento PDVSA / Planificación',
          dueDate: 'Enero 2027',
          status: 'En seguimiento',
        },
      ],
      generalRemarks:
        'El recorte del drenaje de fondo se realizó exclusivamente sobre el extremo inferior libre de la tubería interna (zona no sometida a presión), sin trabajos de soldadura, manteniendo intacta la condición estructural de la envolvente y el fondo. La presente minuta se emite como cierre formal del ejercicio 2026 para el Tanque T-23-07.',
      signatures: [
        {
          id: 'sig-2',
          label: 'Elaborado por:',
          name: 'Ing. Danny Sánchez',
          role: 'Ingeniero Residente en Planta',
          organization: 'Inversora La Experta B.G., C.A.',
        },
        {
          id: 'sig-3',
          label: 'Revisado por:',
          name: 'Ing. John Miranda',
          role: 'Ingeniero de Campo',
          organization: 'Inversora La Experta B.G., C.A.',
        },
        {
          id: 'sig-4',
          label: 'Aprobado por:',
          name: 'Ing. Samuel Gill',
          role: 'Gerente de Operaciones',
          organization: 'Inversora La Experta B.G., C.A.',
        },
        {
          id: 'sig-1',
          label: 'Por PDVSA / Inspección:',
          name: 'Ing. Gustavo Fajardo',
          role: 'Inspector / Representante Técnico',
          organization: 'PDVSA — Planta Guatire',
        },
      ],
      conformitySignature: createDefaultConformitySignature(),
    },
    checklist: [
      {
        id: 'chk-01',
        code: 'CHK-01',
        category: 'Seguridad y Permisos',
        item: 'Charla preventiva SIHO y apertura de permisos de trabajo vigentes',
        standardRef: 'API 2015 / PDVSA SIHO',
        criteria: 'Permiso firmado y divulgación de riesgos al personal antes de iniciar',
        measurement: 'Completado (0 incidentes)',
        status: 'Conforme',
        notes: 'Charla diaria y permisos ejecutados previo al ingreso al frente T-23-07.',
      },
      {
        id: 'chk-02',
        code: 'CHK-02',
        category: 'Seguridad y Permisos',
        item: 'Verificación de EPP completo y control de entrada a espacio confinado',
        standardRef: 'API 2015 / RP 2016',
        criteria: 'Bragas ignífugas, casco, guantes, botas y monitoreo atmosférico seguro',
        measurement: 'Atmósfera segura · EPP 100%',
        status: 'Conforme',
        notes: 'Verificado durante el acceso al sumidero para inspección y ajuste.',
      },
      {
        id: 'chk-03',
        code: 'CHK-03',
        category: 'Interior y Drenaje',
        item: 'Limpieza interna final, ausencia de objetos extraños y herramientas',
        standardRef: 'API 653 §12.2 / RP 2016',
        criteria: 'Fondo, sumidero y piso limpios, secos y sin trapos, pernos o herramientas',
        measurement: 'Inspección visual OK',
        status: 'Conforme',
        notes: 'Confirmado previo al cierre del Manhole N° 2; fondo limpio, seco y conteo de herramientas completo (ver FIG-16 a FIG-20).',
      },
      {
        id: 'chk-04',
        code: 'CHK-04',
        category: 'Interior y Drenaje',
        item: 'Recorrido de inspección interna conjunta con representante PDVSA',
        standardRef: 'API 653 §6 / §12',
        criteria: 'Presencia de inspección PDVSA validando condiciones internas antes de cerrar',
        measurement: 'Ing. Gustavo Fajardo',
        status: 'Conforme',
        notes: 'Inspección realizada en sitio junto al Ing. Danny Sánchez y el Ing. John Miranda; documentada en FIG-16 a FIG-20.',
      },
      {
        id: 'chk-05',
        code: 'CHK-05',
        category: 'Interior y Drenaje',
        item: 'Altura final del drenaje de fondo Ø 6" desde el piso del sumidero',
        standardRef: 'API 650 §5.8.7 · h = 1·D',
        criteria: 'Holgura libre = 6,00" (152,4 mm) igual al diámetro nominal del tubo',
        measurement: '6,00" (152,4 mm) exactos',
        status: 'Conforme',
        notes: 'Ajustado desde ~2-1/2" (63,5 mm); anillo retirado ~3-1/2" (88,9 mm). Verificado con cinta INGCO.',
      },
      {
        id: 'chk-06',
        code: 'CHK-06',
        category: 'Interior y Drenaje',
        item: 'Acabado del borde cortado y retiro del segmento anular del sumidero',
        standardRef: 'ASME B31.3 §328 / §341',
        criteria: 'Corte recto sin soldadura, borde limpio sin rebabas críticas y anillo retirado',
        measurement: 'Anillo Ø 6" retirado',
        status: 'Conforme',
        notes: 'Corte mecánico en frío sobre tramo no presurizado; prueba hidrostática preservada.',
      },
      {
        id: 'chk-07',
        code: 'CHK-07',
        category: 'Interior y Drenaje',
        item: 'Válvula check interna del sumidero y sentido de flujo',
        standardRef: 'API 650 / API 653',
        criteria: 'Limpia, correctamente instalada con flecha de flujo en dirección de drenaje',
        measurement: 'Flecha verificada (09/12)',
        status: 'Conforme',
        notes: 'Montada y verificada el 09/12/2026 con área perimetral seca y pintada.',
      },
      {
        id: 'chk-08',
        code: 'CHK-08',
        category: 'Cierre y Torqueo',
        item: 'Manhole N° 1 (Ø 30"/36") — Empacadura nueva y montaje de tapa',
        standardRef: 'API 650 Tabla 5.5b · PCC-1',
        criteria: 'Empacadura nueva CNA apta para gasolina y 42 espárragos instalados',
        measurement: '42 espárragos · CNA nueva',
        status: 'Conforme',
        notes: 'Registrado en FIG-09 y FIG-10. Confirmar anotación de par en hoja de torqueo.',
      },
      {
        id: 'chk-09',
        code: 'CHK-09',
        category: 'Cierre y Torqueo',
        item: 'Manhole N° 2 (Ø 24") — Empacadura nueva CNA y centrado de espárragos',
        standardRef: 'API 650 Tabla 5.5b · PCC-1',
        criteria: 'Empacadura nueva CNA centrada y 22 espárragos B7/2H con proyección simétrica',
        measurement: '22 esp. B7/2H · 3/4"×4-1/2"',
        status: 'Conforme',
        notes: 'Proyección uniforme verificada en FIG-12. Plano técnico Ø 3/4"-10 UNC × 4-1/2" (FIG-14 · Req. ILE-00308 · Proy. 4600141942).',
      },
      {
        id: 'chk-10',
        code: 'CHK-10',
        category: 'Cierre y Torqueo',
        item: 'Numeración y apriete escalonado Manhole N° 2 (30 / 60 / 100%)',
        standardRef: 'ASME PCC-1-2022 §10',
        criteria: 'Espárragos numerados 1–22 y tres fases en patrón cruzado en estrella',
        measurement: '30% / 60% / 100% cruzado',
        status: 'Conforme',
        notes: 'Ejecutado con torquímetro calibrado y respaldado en CLIP-01, CLIP-02 y CLIP-03.',
      },
      {
        id: 'chk-11',
        code: 'CHK-11',
        category: 'Cierre y Torqueo',
        item: 'Ronda circular correlativa final (Fase 4) en Manhole N° 2',
        standardRef: 'ASME PCC-1-2022 §10.6',
        criteria: 'Pase perimetral al 100% del torque nominal sin rotación adicional de tuercas',
        measurement: 'Fase 4 circular al 100%',
        status: 'Conforme',
        notes: 'Disparos uniformes confirmados en CLIP-04.',
      },
      {
        id: 'chk-12',
        code: 'CHK-12',
        category: 'Válvulas y Bridas',
        item: 'Alineación y paralelismo de caras en bridas exteriores Ø 6"',
        standardRef: 'ASME PCC-1 Ap. E / B31.3',
        criteria: 'Concentricidad y paralelismo verificados con regla metálica; SWG centrada',
        measurement: 'Regla metálica OK',
        status: 'Conforme',
        notes: 'Verificado en válvula de drenaje de fondo y válvula compuerta 06A 14367.',
      },
      {
        id: 'chk-13',
        code: 'CHK-13',
        category: 'Válvulas y Bridas',
        item: 'Retorqueo de bridas en válvula de drenaje de fondo Ø 6"',
        standardRef: 'ASME B16.5 Cl. 150 / PCC-1',
        criteria: 'Apriete cruzado uniforme; observación de palanca registrada',
        measurement: 'Torque aplicado (8 esp.)',
        status: 'Conforme',
        notes: 'Pendiente de mantenimiento menor externo: reposición de palanca en vástago cuadrado.',
      },
      {
        id: 'chk-14',
        code: 'CHK-14',
        category: 'Orden y Documentación',
        item: 'Prueba de hermeticidad en juntas al llenado inicial y retorqueo 24 h',
        standardRef: 'API 653 §12.3 / PCC-1',
        criteria: 'Cero goteos o exudaciones en manholes y bridas bajo carga de producto',
        measurement: 'Programado al llenado',
        status: 'Pendiente',
        notes: 'A ejecutar durante la puesta en servicio / llenado operativo por PDVSA.',
      },
      {
        id: 'chk-15',
        code: 'CHK-15',
        category: 'Orden y Documentación',
        item: 'Orden y limpieza del área, cierre de permisos y entrega del dossier',
        standardRef: 'API 653 §13 / Control Documental',
        criteria: 'Área despejada; minuta, checklist, informe drenaje y video entregados',
        measurement: 'Área limpia · Dossier listo',
        status: 'Conforme',
        notes: 'Falta únicamente firma física de la minuta y el checklist en campo.',
      },
    ],
    drainReport: {
      documentCode: 'INF-SGM-653-DF-T2307-20261217',
      revision: '01',
      dateYmd: '2026-12-17',
      pipeNominalIn: 6,
      pipeOdMm: 168.28,
      pipeIdMm: 154.05,
      pipeWallMm: 7.11,
      pipeMaterial: 'Acero al carbono ASTM A106 Gr. B · Ø 6" NPS Sch 40',
      beforeIn: 2.5,
      afterIn: 6.0,
      beforeReadingNote:
        'Lectura inicial en cinta métrica INGCO: ~2-1/2" a 2-5/8" (~6,4 cm) desde el fondo del sumidero (valor referencial adoptado: 2,50" / 63,5 mm).',
      afterReadingNote:
        'Lectura final en cinta métrica INGCO en vertical: exactamente 6,00" (152,4 mm) desde el fondo del sumidero hasta el extremo inferior cortado.',
      executiveSummary:
        'Durante la inspección conjunta previa al cierre del Tanque T-23-07 el 17 de diciembre de 2026 en la Planta de Distribución Guatire, se verificó la altura libre entre el fondo del sumidero y el extremo inferior de la tubería interna de drenaje de fondo Ø 6" NPS. La medición inicial registró aproximadamente 2-1/2" (63,5 mm), valor reducido frente a la relación recomendada h = 1·D. Con autorización y verificación conjunta del Ing. Gustavo Fajardo (PDVSA), el Ing. Danny Sánchez y el Ing. John Miranda, se ejecutó el corte mecánico en frío de un anillo excedente de ~3-1/2" (88,9 mm), dejando la holgura final exacta en 6,00" (152,4 mm). La intervención no requirió soldadura sobre componentes a presión y elevó el área de captación perimetral (cortina) de 1,67 veces a 4,00 veces el área transversal del tubo.',
      executionSteps: [
        'Apertura de permisos de trabajo, charla preventiva SIHO y verificación de atmósfera segura y EPP completo para ingreso al sumidero.',
        'Medición inicial con cinta métrica metálica INGCO y registro fotográfico (FIG-01 y FIG-02), confirmando ~2-1/2" (63,5 mm) desde el fondo del sumidero.',
        'Definición conjunta de la cota objetivo h = 6,00" (152,4 mm), equivalente a 1·D (misma medida que el calibre nominal de 6" del tubo).',
        'Trazado circunferencial con cinta guía (masking tape) para asegurar perpendicularidad del corte (FIG-03).',
        'Corte mecánico en frío del extremo inferior con esmeril angular y disco de corte para acero, retirando un anillo cilíndrico de ~3-1/2" (88,9 mm) (FIG-04).',
        'Limpieza y repaso del borde cortado, retiro completo del anillo metálico y de cualquier residuo del fondo del sumidero.',
        'Verificación metrológica final con cinta métrica INGCO confirmando exactamente 6,00" (152,4 mm) (FIG-05) y aprobación para cierre del Manhole N° 2.',
      ],
      considerations: [
        'Sin afectación de frontera de presión: el corte se practicó exclusivamente en el extremo abierto del bajante interno dentro del sumidero; no se aplicó soldadura sobre la envolvente, la placa de fondo ni el cuello de la boquilla, por lo que la prueba hidrostática previa conserva plena validez.',
        'Transparencia normativa API 650: las figuras 5.16 a 5.18 y la tabla 5.16b de API Std 650 fijan la configuración geométrica general del sumidero y el codo de drenaje; la holgura específica de 1·D (6" para tubería Ø 6") responde al criterio hidráulico y de ingeniería de planta aprobado en la inspección conjunta.',
        'Efecto sobre la capa de sedimentos: elevar la boca de succión de 63,5 mm a 152,4 mm deja un volumen de decantación en el fondo del sumidero que evita el arrastre de óxidos, costras y lodos hacia la válvula check y la válvula de bola exterior, protegiendo sus asientos.',
        'Nivel mínimo de drenaje de agua: el agua libre acumulada por debajo de los 152,4 mm dentro del pozo del sumidero permanecerá confinada como colchón de decantación hasta la próxima limpieza interna programada.',
        'Nota dimensional Sch 40: usando el diámetro interno real de tubería Ø 6" Sch 40 (d_i = 6,065" / 154,05 mm), la relación de área de cortina resulta 3,96 × A_tubo (737,6 cm² vs. 186,4 cm²), prácticamente idéntica al valor nominal exacto de 4,00 × A_tubo (729,7 cm² vs. 182,4 cm²).',
      ],
      conclusions:
        'El ajuste de altura del drenaje de fondo Ø 6" del Tanque T-23-07 a 6,00" (152,4 mm) cumple satisfactoriamente el criterio hidráulico h = 1·D y las prácticas aplicables de API 650, API 653 y ASME B31.3. Se redujo la velocidad radial de entrada al 25% de la velocidad interna del tubo (un incremento de +140% en el área de captación respecto a la condición inicial), se preservó la integridad mecánica del tanque y se dejó completamente documentado el estado antes y después previo al cierre definitivo.',
      inspectorName: 'Ing. Gustavo Fajardo',
      executorName: 'Ing. John Miranda',
      residentName: 'Ing. Danny Sánchez',
      managerName: 'Ing. Samuel Gill',
    },
    checklistPhotos: [],
  };
}

function migrateMh2StudText(text: string): string {
  return text
    .replace(/28 espárragos/g, '22 espárragos')
    .replace(/28 esp\./g, '22 esp.')
    .replace(/1–28/g, '1–22')
    .replace(/1-28/g, '1-22')
    .replace(/1 al 28/g, '1 al 22')
    .replace(/veintiocho/g, 'veintidós');
}

function migrateLegacyCompanyName(text: string): string {
  return text
    .replace(
      new RegExp('Inversiones\\s+Miranda\\s+Fern[aá]ndez,?\\s*C\\.?A\\.?', 'gi'),
      'Inversora La Experta B.G., C.A.'
    )
    .replace(
      /con el equipo del Ing\. (?:John )?Miranda/g,
      'en conjunto con el Ing. John Miranda y la cuadrilla mecánica de Inversora La Experta B.G., C.A.'
    )
    .replace(/\bIng\.\s+Miranda\b/gi, 'Ing. John Miranda')
    .replace(/\bingeniero\s+Miranda\b/gi, 'ingeniero John Miranda');
}

function isMirandaEntry(id: string, name: string): boolean {
  return id === 'att-3' || id === 'sig-3' || /Ing\.\s*(?:John\s+)?Miranda/i.test(name);
}

function migrateMinutaToV3(rawMinuta: MinutaData, baseMinuta: MinutaData): MinutaData {
  const merged: MinutaData = {
    ...baseMinuta,
    ...rawMinuta,
    issueDateYmd: rawMinuta.issueDateYmd || rawMinuta.dateYmd || baseMinuta.issueDateYmd,
    documentStatus: rawMinuta.documentStatus || baseMinuta.documentStatus,
    processArea: rawMinuta.processArea || baseMinuta.processArea,
    residentEngineer: rawMinuta.residentEngineer || baseMinuta.residentEngineer,
    operationsManager: rawMinuta.operationsManager || baseMinuta.operationsManager,
    planningSiho: rawMinuta.planningSiho || baseMinuta.planningSiho,
    executiveSummary: rawMinuta.executiveSummary || baseMinuta.executiveSummary,
  };

  const attendees = Array.isArray(merged.attendees)
    ? merged.attendees.map((att) => {
        const isMiranda = isMirandaEntry(att.id, att.name);
        const nextName = isMiranda ? 'Ing. John Miranda' : migrateLegacyCompanyName(att.name);
        const nextOrg = isMiranda ? 'Inversora La Experta B.G., C.A.' : migrateLegacyCompanyName(att.organization);
        const nextRole =
          isMiranda && /Ingeniero\s+Ejecutor/i.test(att.role) ? 'Ingeniero de Campo' : migrateLegacyCompanyName(att.role);
        return { ...att, name: nextName, role: nextRole, organization: nextOrg };
      })
    : baseMinuta.attendees;

  let signatures = Array.isArray(merged.signatures)
    ? merged.signatures.map((sig) => {
        const isMiranda = isMirandaEntry(sig.id, sig.name);
        let nextLabel = migrateLegacyCompanyName(sig.label);
        if (nextLabel === 'Por Contratista / Residencia') nextLabel = 'Elaborado por:';
        else if (/^Por\s+Ejecuci[oó]n\s+Mec[aá]nica$/i.test(nextLabel)) nextLabel = 'Revisado por:';
        else if (nextLabel === 'Visto Bueno / Gerencia') nextLabel = 'Aprobado por:';
        else if (nextLabel === 'Por PDVSA / Inspección') nextLabel = 'Por PDVSA / Inspección:';

        const nextName = isMiranda ? 'Ing. John Miranda' : migrateLegacyCompanyName(sig.name);
        const nextOrg = isMiranda ? 'Inversora La Experta B.G., C.A.' : migrateLegacyCompanyName(sig.organization);
        const nextRole =
          isMiranda && /Ingeniero\s+Ejecutor/i.test(sig.role) ? 'Ingeniero de Campo' : migrateLegacyCompanyName(sig.role);
        return { ...sig, name: nextName, label: nextLabel, role: nextRole, organization: nextOrg };
      })
    : baseMinuta.signatures;

  // Reorder legacy 4-slot sequence [PDVSA, Residencia, Miranda, Gerencia] to [Elaborado, Revisado, Aprobado, PDVSA]
  if (
    signatures.length === 4 &&
    signatures[0]?.id === 'sig-1' &&
    signatures[1]?.id === 'sig-2' &&
    signatures[2]?.id === 'sig-3' &&
    signatures[3]?.id === 'sig-4'
  ) {
    signatures = [signatures[1], signatures[2], signatures[3], signatures[0]];
  }

  return {
    ...merged,
    subject: migrateLegacyCompanyName(merged.subject),
    location: migrateLegacyCompanyName(merged.location),
    contractRef: migrateLegacyCompanyName(merged.contractRef),
    executiveSummary: migrateLegacyCompanyName(merged.executiveSummary),
    generalRemarks: migrateLegacyCompanyName(merged.generalRemarks),
    attendees,
    agenda: Array.isArray(merged.agenda) ? merged.agenda.map(migrateLegacyCompanyName) : baseMinuta.agenda,
    sections: Array.isArray(merged.sections)
      ? merged.sections.map((sec) => ({
          ...sec,
          title: migrateLegacyCompanyName(sec.title),
          body: migrateLegacyCompanyName(sec.body),
        }))
      : baseMinuta.sections,
    commitments: Array.isArray(merged.commitments)
      ? merged.commitments.map((c) => ({
          ...c,
          description: migrateLegacyCompanyName(c.description),
          responsible: migrateLegacyCompanyName(c.responsible),
        }))
      : baseMinuta.commitments,
    signatures,
    conformitySignature: merged.conformitySignature
      ? {
          ...createDefaultConformitySignature(),
          ...merged.conformitySignature,
          id: CONFORMITY_SIGNATURE_ID,
          label: merged.conformitySignature.label || 'Firma de Conformidad:',
          organization: migrateLegacyCompanyName(merged.conformitySignature.organization),
        }
      : createDefaultConformitySignature(),
  };
}

export function loadCierreT2307State(): CierreT2307State {
  if (typeof window === 'undefined') {
    return createInitialCierreT2307State();
  }
  try {
    const raw = window.localStorage.getItem(CIERRE_T2307_STORAGE_KEY);
    if (!raw) return createInitialCierreT2307State();
    const parsed = JSON.parse(raw) as Partial<CierreT2307State>;
    const base = createInitialCierreT2307State();
    const validUploadedPhotos: ChecklistUploadedPhoto[] = Array.isArray(parsed.checklistPhotos)
      ? parsed.checklistPhotos.filter(
          (p): p is ChecklistUploadedPhoto =>
            Boolean(p) &&
            typeof p.id === 'string' &&
            typeof p.group === 'string' &&
            typeof p.dataUrl === 'string' &&
            p.dataUrl.startsWith('data:image/')
        )
      : [];

    if (
      parsed.version === 1 ||
      parsed.version === 2 ||
      parsed.version === 3 ||
      parsed.version === 4 ||
      parsed.version === 5
    ) {
      let workingMinuta: MinutaData = parsed.minuta ? { ...base.minuta, ...parsed.minuta } : base.minuta;
      let workingChecklist: DeliveryChecklistItem[] =
        Array.isArray(parsed.checklist) && parsed.checklist.length === base.checklist.length
          ? parsed.checklist
          : base.checklist;

      if (parsed.version === 1) {
        workingMinuta = {
          ...workingMinuta,
          contractRef:
            workingMinuta.contractRef === 'Mantenimiento Correctivo e Integral de Tanques — API 653 / API 650'
              ? base.minuta.contractRef
              : workingMinuta.contractRef,
          agenda: Array.isArray(workingMinuta.agenda)
            ? workingMinuta.agenda.map(migrateMh2StudText)
            : base.minuta.agenda,
          sections: Array.isArray(workingMinuta.sections)
            ? workingMinuta.sections.map((sec) => ({ ...sec, body: migrateMh2StudText(sec.body) }))
            : base.minuta.sections,
        };
        workingChecklist = workingChecklist.map((item) => {
          const baseItem = base.checklist.find((b) => b.id === item.id);
          return {
            ...item,
            criteria: migrateMh2StudText(item.criteria),
            measurement:
              item.id === 'chk-09' && item.measurement === '28 esp. B7/2H · ~4–5 hilos' && baseItem
                ? baseItem.measurement
                : migrateMh2StudText(item.measurement),
            notes:
              item.id === 'chk-09' &&
              item.notes === 'Proyección uniforme verificada en FIG-12; caras paralelas y limpias.' &&
              baseItem
                ? baseItem.notes
                : migrateMh2StudText(item.notes),
          };
        });
      }

      const migratedMinuta = migrateMinutaToV3(workingMinuta, base.minuta);
      const migratedChecklist = workingChecklist.map((item) => ({
        ...item,
        notes: migrateLegacyCompanyName(item.notes),
      }));
      const migratedDrain = parsed.drainReport
        ? {
            ...base.drainReport,
            ...parsed.drainReport,
            executiveSummary: migrateLegacyCompanyName(
              parsed.drainReport.executiveSummary ?? base.drainReport.executiveSummary
            ),
          }
        : base.drainReport;

      return {
        version: CIERRE_T2307_SCHEMA_VERSION,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : base.updatedAt,
        minuta: migratedMinuta,
        checklist: migratedChecklist,
        drainReport: migratedDrain,
        checklistPhotos: validUploadedPhotos,
      };
    }
    if (parsed.version !== CIERRE_T2307_SCHEMA_VERSION) {
      return base;
    }
    return {
      version: CIERRE_T2307_SCHEMA_VERSION,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : base.updatedAt,
      minuta: parsed.minuta
        ? migrateMinutaToV3(parsed.minuta, base.minuta)
        : base.minuta,
      checklist:
        Array.isArray(parsed.checklist) && parsed.checklist.length === base.checklist.length
          ? parsed.checklist.map((item) => ({
              ...item,
              notes: migrateLegacyCompanyName(item.notes),
            }))
          : base.checklist,
      drainReport: parsed.drainReport
        ? {
            ...base.drainReport,
            ...parsed.drainReport,
            executorName: migrateLegacyCompanyName(
              parsed.drainReport.executorName ?? base.drainReport.executorName
            ),
            executiveSummary: migrateLegacyCompanyName(
              parsed.drainReport.executiveSummary ?? base.drainReport.executiveSummary
            ),
          }
        : base.drainReport,
      checklistPhotos: validUploadedPhotos,
    };
  } catch {
    return createInitialCierreT2307State();
  }
}

export function saveCierreT2307State(state: CierreT2307State): boolean {
  if (typeof window === 'undefined') return true;
  try {
    window.localStorage.setItem(CIERRE_T2307_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    // Signal localStorage quota failure so the UI can warn gracefully
    return false;
  }
}
