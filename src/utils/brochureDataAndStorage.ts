import imgSaneamientoFosas from '../assets/images/brochure_saneamiento_fosas_1796555489137.jpg';
import imgVacuumCrudo from '../assets/images/brochure_vacuum_crudo_1796555488631.jpg';
import imgSandblastingTanque from '../assets/images/brochure_sandblasting_tanque_1796555488398.jpg';
import imgSoldaduraPiso from '../assets/images/brochure_soldadura_piso_1796555488720.jpg';
import imgAlquilerEquipos from '../assets/images/brochure_alquiler_equipos_1796555488575.jpg';
import imgInstrumentacionTelemetria from '../assets/images/brochure_instrumentacion_telemetria_1796555488417.jpg';
import { INSTITUTIONAL_META } from '../data/activitiesData';
import { emitLocalStoreChanged } from './cloudSyncBus';

export type BrochureActivityId =
  | 'saneamiento_fosas'
  | 'vacuum_crudo'
  | 'alquiler_equipos'
  | 'sandblasting'
  | 'soldadura_piso'
  | 'instrumentacion_telemetria';

export interface BrochureActivitySection {
  id: BrochureActivityId;
  orderNumber: string;
  categoryLabel: string;
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
  normativeTags: string;
  defaultImageUrl: string;
  isTechAlliance?: boolean;
}

export interface BrochureCustomPhotoEntry {
  slotId: string;
  dataUrl: string;
  fileName: string;
  updatedAt: string;
}

export interface BrochureCorporateContactRow {
  id: string;
  label: string;
  value: string;
}

export type BrochureStylePaletteId =
  | 'azul_petrolero'
  | 'turquesa_industrial'
  | 'esmeralda_ambiental'
  | 'pizarra_ejecutivo'
  | 'indigo_telemetria';

export interface BrochureStylePalette {
  id: BrochureStylePaletteId;
  name: string;
  subtitle: string;
  swatchHex: [string, string, string]; // [Primary, Accent, Soft Surface]
  // PDF RGB tuples
  primaryRgb: [number, number, number];
  primaryDarkRgb: [number, number, number];
  accentRgb: [number, number, number];
  accentDarkRgb: [number, number, number];
  softBgRgb: [number, number, number];
  softBorderRgb: [number, number, number];
  accentSoftBgRgb: [number, number, number];
  accentSoftBorderRgb: [number, number, number];
  // Word (.docx) 6-char Hex (no #)
  primaryHex: string;
  primaryDarkHex: string;
  accentHex: string;
  accentDarkHex: string;
  softBgHex: string;
  accentSoftBgHex: string;
  // Tailwind static classes (light, high-contrast palette)
  tw: {
    topBarPrimary: string;
    topBarAccent: string;
    headingText: string;
    headingStrongText: string;
    accentText: string;
    accentBadgeText: string;
    softSurface: string;
    softBorder: string;
    accentSurface: string;
    accentBorder: string;
    tableHeaderBg: string;
    buttonPrimaryBg: string;
    buttonPrimaryHover: string;
    bulletMarker: string;
    iconText: string;
    dotActive: string;
    trifoldCoverBg: string;
    trifoldContactBg: string;
    dividerAccent: string;
  };
}

export const BROCHURE_STYLE_PALETTES: BrochureStylePalette[] = [
  {
    id: 'azul_petrolero',
    name: 'Azul Corporativo & Ámbar',
    subtitle: 'Institucional petrolero clásico sobre fondo blanco',
    swatchHex: ['#1E40AF', '#D97706', '#EFF6FF'],
    primaryRgb: [30, 64, 175],
    primaryDarkRgb: [30, 58, 138],
    accentRgb: [217, 119, 6],
    accentDarkRgb: [180, 83, 9],
    softBgRgb: [239, 246, 255],
    softBorderRgb: [191, 219, 254],
    accentSoftBgRgb: [255, 251, 235],
    accentSoftBorderRgb: [252, 211, 77],
    primaryHex: '1E40AF',
    primaryDarkHex: '1E3A8A',
    accentHex: 'D97706',
    accentDarkHex: 'B45309',
    softBgHex: 'EFF6FF',
    accentSoftBgHex: 'FFFBEB',
    tw: {
      topBarPrimary: 'bg-blue-800',
      topBarAccent: 'bg-amber-600',
      headingText: 'text-blue-900',
      headingStrongText: 'text-blue-950',
      accentText: 'text-amber-700',
      accentBadgeText: 'text-amber-800',
      softSurface: 'bg-blue-50/70',
      softBorder: 'border-blue-200',
      accentSurface: 'bg-amber-50/80',
      accentBorder: 'border-amber-300',
      tableHeaderBg: 'bg-blue-800',
      buttonPrimaryBg: 'bg-blue-800',
      buttonPrimaryHover: 'hover:bg-blue-700',
      bulletMarker: 'marker:text-amber-600',
      iconText: 'text-blue-700',
      dotActive: 'bg-blue-700',
      trifoldCoverBg: 'bg-blue-50/80',
      trifoldContactBg: 'bg-slate-100/90',
      dividerAccent: 'border-amber-500',
    },
  },
  {
    id: 'turquesa_industrial',
    name: 'Cian Marino & Dorado',
    subtitle: 'Luminoso de ingeniería y telemetría de campo',
    swatchHex: ['#0369A1', '#CA8A04', '#F0F9FF'],
    primaryRgb: [3, 105, 161],
    primaryDarkRgb: [12, 74, 110],
    accentRgb: [202, 138, 4],
    accentDarkRgb: [161, 98, 7],
    softBgRgb: [240, 249, 255],
    softBorderRgb: [186, 230, 253],
    accentSoftBgRgb: [254, 252, 232],
    accentSoftBorderRgb: [253, 224, 71],
    primaryHex: '0369A1',
    primaryDarkHex: '0C4A6E',
    accentHex: 'CA8A04',
    accentDarkHex: 'A16207',
    softBgHex: 'F0F9FF',
    accentSoftBgHex: 'FEFCE8',
    tw: {
      topBarPrimary: 'bg-sky-700',
      topBarAccent: 'bg-yellow-600',
      headingText: 'text-sky-900',
      headingStrongText: 'text-sky-950',
      accentText: 'text-yellow-700',
      accentBadgeText: 'text-yellow-800',
      softSurface: 'bg-sky-50/75',
      softBorder: 'border-sky-200',
      accentSurface: 'bg-yellow-50/80',
      accentBorder: 'border-yellow-300',
      tableHeaderBg: 'bg-sky-700',
      buttonPrimaryBg: 'bg-sky-700',
      buttonPrimaryHover: 'hover:bg-sky-600',
      bulletMarker: 'marker:text-yellow-600',
      iconText: 'text-sky-700',
      dotActive: 'bg-sky-700',
      trifoldCoverBg: 'bg-sky-50/80',
      trifoldContactBg: 'bg-slate-100/90',
      dividerAccent: 'border-yellow-500',
    },
  },
  {
    id: 'esmeralda_ambiental',
    name: 'Esmeralda Ambiental & Cobre',
    subtitle: 'Énfasis en saneamiento ambiental, fosas y SIAHO',
    swatchHex: ['#047857', '#B45309', '#ECFDF5'],
    primaryRgb: [4, 120, 87],
    primaryDarkRgb: [6, 95, 70],
    accentRgb: [217, 119, 6],
    accentDarkRgb: [180, 83, 9],
    softBgRgb: [236, 253, 245],
    softBorderRgb: [167, 243, 208],
    accentSoftBgRgb: [255, 251, 235],
    accentSoftBorderRgb: [252, 211, 77],
    primaryHex: '047857',
    primaryDarkHex: '065F46',
    accentHex: 'D97706',
    accentDarkHex: 'B45309',
    softBgHex: 'ECFDF5',
    accentSoftBgHex: 'FFFBEB',
    tw: {
      topBarPrimary: 'bg-emerald-700',
      topBarAccent: 'bg-amber-600',
      headingText: 'text-emerald-900',
      headingStrongText: 'text-emerald-950',
      accentText: 'text-amber-700',
      accentBadgeText: 'text-amber-800',
      softSurface: 'bg-emerald-50/75',
      softBorder: 'border-emerald-200',
      accentSurface: 'bg-amber-50/80',
      accentBorder: 'border-amber-300',
      tableHeaderBg: 'bg-emerald-700',
      buttonPrimaryBg: 'bg-emerald-700',
      buttonPrimaryHover: 'hover:bg-emerald-600',
      bulletMarker: 'marker:text-amber-600',
      iconText: 'text-emerald-700',
      dotActive: 'bg-emerald-700',
      trifoldCoverBg: 'bg-emerald-50/80',
      trifoldContactBg: 'bg-stone-100/90',
      dividerAccent: 'border-amber-500',
    },
  },
  {
    id: 'pizarra_ejecutivo',
    name: 'Acero Claro & Terracota',
    subtitle: 'Sobriedad ejecutiva de alta lectura y contraste limpio',
    swatchHex: ['#334155', '#C2410C', '#F8FAFC'],
    primaryRgb: [51, 65, 85],
    primaryDarkRgb: [30, 41, 59],
    accentRgb: [194, 65, 12],
    accentDarkRgb: [154, 52, 18],
    softBgRgb: [241, 245, 249],
    softBorderRgb: [203, 213, 225],
    accentSoftBgRgb: [255, 247, 237],
    accentSoftBorderRgb: [253, 186, 116],
    primaryHex: '334155',
    primaryDarkHex: '1E293B',
    accentHex: 'C2410C',
    accentDarkHex: '9A3412',
    softBgHex: 'F1F5F9',
    accentSoftBgHex: 'FFF7ED',
    tw: {
      topBarPrimary: 'bg-slate-700',
      topBarAccent: 'bg-orange-600',
      headingText: 'text-slate-800',
      headingStrongText: 'text-slate-900',
      accentText: 'text-orange-700',
      accentBadgeText: 'text-orange-800',
      softSurface: 'bg-slate-100/80',
      softBorder: 'border-slate-300',
      accentSurface: 'bg-orange-50/80',
      accentBorder: 'border-orange-300',
      tableHeaderBg: 'bg-slate-700',
      buttonPrimaryBg: 'bg-slate-700',
      buttonPrimaryHover: 'hover:bg-slate-600',
      bulletMarker: 'marker:text-orange-600',
      iconText: 'text-slate-700',
      dotActive: 'bg-slate-700',
      trifoldCoverBg: 'bg-slate-100',
      trifoldContactBg: 'bg-stone-100/80',
      dividerAccent: 'border-orange-500',
    },
  },
  {
    id: 'indigo_telemetria',
    name: 'Índigo Claro & Turquesa',
    subtitle: 'Enfoque tecnológico en automatización, SCADA y telemetría',
    swatchHex: ['#4338CA', '#0284C7', '#EEF2FF'],
    primaryRgb: [67, 56, 202],
    primaryDarkRgb: [49, 46, 129],
    accentRgb: [2, 132, 199],
    accentDarkRgb: [3, 105, 161],
    softBgRgb: [238, 242, 255],
    softBorderRgb: [199, 210, 254],
    accentSoftBgRgb: [240, 249, 255],
    accentSoftBorderRgb: [125, 211, 252],
    primaryHex: '4338CA',
    primaryDarkHex: '312E81',
    accentHex: '0284C7',
    accentDarkHex: '0369A1',
    softBgHex: 'EEF2FF',
    accentSoftBgHex: 'F0F9FF',
    tw: {
      topBarPrimary: 'bg-indigo-700',
      topBarAccent: 'bg-sky-500',
      headingText: 'text-indigo-900',
      headingStrongText: 'text-indigo-950',
      accentText: 'text-sky-700',
      accentBadgeText: 'text-sky-800',
      softSurface: 'bg-indigo-50/75',
      softBorder: 'border-indigo-200',
      accentSurface: 'bg-sky-50/80',
      accentBorder: 'border-sky-300',
      tableHeaderBg: 'bg-indigo-700',
      buttonPrimaryBg: 'bg-indigo-700',
      buttonPrimaryHover: 'hover:bg-indigo-600',
      bulletMarker: 'marker:text-sky-600',
      iconText: 'text-indigo-700',
      dotActive: 'bg-indigo-700',
      trifoldCoverBg: 'bg-indigo-50/80',
      trifoldContactBg: 'bg-slate-100/90',
      dividerAccent: 'border-sky-500',
    },
  },
];

export function getBrochurePalette(
  paletteId?: BrochureStylePaletteId
): BrochureStylePalette {
  return (
    BROCHURE_STYLE_PALETTES.find((p) => p.id === paletteId) ??
    BROCHURE_STYLE_PALETTES[0]
  );
}

export type BrochureFontFamilyId =
  | 'jakarta_sans'
  | 'editorial_serif'
  | 'tecnica_mono';

export type BrochureLayoutDensity = 'simple' | 'detallado';

export interface BrochureFontConfig {
  id: BrochureFontFamilyId;
  name: string;
  subtitle: string;
  twClass: 'font-sans' | 'font-serif' | 'font-mono';
  pdfFont: 'helvetica' | 'times' | 'courier';
  docxFont: 'Calibri' | 'Georgia' | 'Consolas';
}

export const BROCHURE_FONT_OPTIONS: BrochureFontConfig[] = [
  {
    id: 'jakarta_sans',
    name: 'Sans-Serif · Corporativa',
    subtitle: 'Plus Jakarta Sans · Lectura ejecutiva limpia',
    twClass: 'font-sans',
    pdfFont: 'helvetica',
    docxFont: 'Calibri',
  },
  {
    id: 'editorial_serif',
    name: 'Serif · Editorial Clásica',
    subtitle: 'Georgia / Times · Tono formal de dossier',
    twClass: 'font-serif',
    pdfFont: 'times',
    docxFont: 'Georgia',
  },
  {
    id: 'tecnica_mono',
    name: 'Monospace · Ingeniería',
    subtitle: 'IBM Plex Mono · Precisión técnica API 653',
    twClass: 'font-mono',
    pdfFont: 'courier',
    docxFont: 'Consolas',
  },
];

export function getBrochureFontConfig(
  fontId?: BrochureFontFamilyId
): BrochureFontConfig {
  return (
    BROCHURE_FONT_OPTIONS.find((f) => f.id === fontId) ??
    BROCHURE_FONT_OPTIONS[0]
  );
}

export interface BrochureProfileConfig {
  stylePaletteId?: BrochureStylePaletteId;
  fontFamilyId?: BrochureFontFamilyId;
  layoutDensity?: BrochureLayoutDensity;
  companyName: string;
  rif: string;
  tagline: string;
  heroTitle: string;
  heroSummary: string;
  coverCaption: string;
  missionText: string;
  visionText: string;
  valuesText: string;
  siahoPolicyText: string;
  allyCompanyName: string;
  allyFocusHeadline: string;
  allySummary: string;
  contactAddress: string;
  contactEmail: string;
  contactPhone: string;
  directorSignatureName: string;
  directorSignatureRole: string;
  commercialContactIntro: string;
  commercialContactRows: BrochureCorporateContactRow[];
}

export interface BrochureTextOverrideMap {
  [activityId: string]: {
    categoryLabel?: string;
    title?: string;
    subtitle?: string;
    description?: string;
    highlights?: string[];
    normativeTags?: string;
  };
}

export const DEFAULT_COMMERCIAL_CONTACT_ROWS: BrochureCorporateContactRow[] = [
  {
    id: 'razon_social',
    label: 'RAZÓN SOCIAL',
    value: 'Inversora La Experta B.G., C.A.',
  },
  {
    id: 'rif',
    label: 'REGISTRO FISCAL (RIF)',
    value: 'J-41085688-2',
  },
  {
    id: 'actividad_principal',
    label: 'ACTIVIDAD PRINCIPAL',
    value:
      'Construcción, Reparación e Inspección de Tanques (API 653 / API 650), Tendido de Tuberías y Mantenimiento Industrial',
  },
  {
    id: 'contacto_directo',
    label: 'CONTACTO DIRECTO',
    value: 'Ing. Samuel Gill',
  },
  {
    id: 'telefono_whatsapp',
    label: 'TELÉFONO / WHATSAPP',
    value: '0424-9088793',
  },
];

export const DEFAULT_BROCHURE_PROFILE: BrochureProfileConfig = {
  stylePaletteId: 'azul_petrolero',
  fontFamilyId: 'jakarta_sans',
  layoutDensity: 'detallado',
  companyName: INSTITUTIONAL_META.empresa,
  rif: INSTITUTIONAL_META.rif,
  tagline: 'Ingeniería Petrolera · Saneamiento Ambiental · Mantenimiento Mayor API 653',
  heroTitle:
    'Soluciones Integrales para Infraestructura de Almacenamiento de Hidrocarburos, Saneamiento y Telemetría Industrial',
  heroSummary:
    'Ejecutamos proyectos de alta exigencia técnica en plantas de distribución, refinerías y patios de tanques bajo estándares API 653, SSPC/NACE, ASME IX e ISO 9001, integrando equipamiento pesado propio y tecnología de instrumentación remota con aliados especializados.',
  coverCaption:
    'Ejecución integral de saneamiento ambiental, acarreo en vacuum, sandblasting, soldadura de piso API 653, alquiler de equipos y telemetría SCADA.',
  missionText:
    'Proveer soluciones integrales en saneamiento ambiental, limpieza de fosas, acarreo de crudo en vacuum, alquiler de equipos, sandblasting, soldadura de piso API 653 y telemetría industrial, garantizando seguridad operacional y continuidad productiva.',
  visionText:
    'Consolidarnos como aliado estratégico líder en servicios petroleros, ambientales e instrumentación remota, reconocidos por nuestra capacidad operativa propia, rigor técnico y cero incidentes.',
  valuesText:
    'Seguridad Industrial Primero · Rigor Normativo (API / ASME / SSPC / RACDA) · Solvencia Operativa · Innovación Tecnológica con Empresa Aliada.',
  siahoPolicyText:
    'Ejecutamos cada proyecto bajo estrictos controles QA/QC y normativa SIHO-A / RACDA, garantizando trazabilidad de procedimientos (WPS/PQR/WPQ), monitoreo de atmósferas peligrosas (O2 / LEL / H2S), gestión ambiental de lodos y respaldo instrumental certificado.',
  allyCompanyName: 'Alianza Estratégica Tecnológica · Partner de Automatización & SCADA',
  allyFocusHeadline: 'Instrumentación Industrial, Lazo de Control y Telemetría Remota 24/7',
  allySummary:
    'En colaboración directa con nuestra empresa aliada de tecnología industrial, integramos soluciones llave en mano de instrumentación de campo, medición radar/servo de nivel, transmisión inalámbrica LoRaWAN / LTE y telemetría SCADA en tiempo real para tanques, fosas y estaciones de bombeo.',
  contactAddress:
    'Planta de Distribución y Llenado Guatire, Estado Miranda · Operaciones a Nivel Nacional, Venezuela',
  contactEmail: 's.gill@saempresarialca.com',
  contactPhone: '0424-9088793 · Atención Técnica 24/7',
  directorSignatureName: INSTITUTIONAL_META.residente,
  directorSignatureRole: `Ingeniero Residente · Planificación: ${INSTITUTIONAL_META.planificador}`,
  commercialContactIntro:
    'Estamos a su entera disposición para coordinar visitas técnicas de levantamiento en planta, evaluar sus requerimientos de mantenimiento o participar en procesos de licitación y procura:',
  commercialContactRows: DEFAULT_COMMERCIAL_CONTACT_ROWS,
};

export const BROCHURE_DEFAULT_ACTIVITIES: BrochureActivitySection[] = [
  {
    id: 'saneamiento_fosas',
    orderNumber: '01',
    categoryLabel: 'Gestión Ambiental & Remediación',
    title: 'Saneamiento Ambiental y Limpieza de Fosas',
    subtitle: 'Extracción de lodos petrolizados, desgasificación y restauración de áreas',
    description:
      'Ejecutamos el saneamiento integral de fosas de ripios, separadores API, lagunas de contención y suelos impactados con hidrocarburos. Aplicamos succión controlada, separación de fases, biorremediación y disposición certificada cumpliendo estrictamente la normativa SIHO-A y ambiental vigente.',
    highlights: [
      'Succión mecánica e hidro-lavado de alta presión en fosas y cubetos',
      'Desgasificación continua y monitoreo atmosférico certificado (O₂ / LEL / H₂S)',
      'Recuperación de crudo útil, estabilización de borras y restauración ambiental',
    ],
    normativeTags: 'Normativa Ambiental · SIHO-A · API 2015',
    defaultImageUrl: imgSaneamientoFosas,
  },
  {
    id: 'vacuum_crudo',
    orderNumber: '02',
    categoryLabel: 'Logística & Transporte Especializado',
    title: 'Acarreo de Crudo y Efluentes en Camiones Vacuum',
    subtitle: 'Flota cisterna de alto vacío para recuperación, trasiego y disposición',
    description:
      'Disponemos de unidades Vacuum de alta capacidad diseñadas para la succión, transporte seguro y descarga controlada de crudo pesado, aguas aceitosas, borras fluidizadas y residuos industriales entre tanques, fosas y centros de tratamiento.',
    highlights: [
      'Bombas de vacío de alto caudal con mangueras antiestáticas certificadas',
      'Trazabilidad volumétrica completa en carga, ruta y punto de descarga',
      'Operadores habilitados en manejo defensivo y protocolos de emergencia RACDA',
    ],
    normativeTags: 'RACDA · Transporte Seguro · Control Volumétrico',
    defaultImageUrl: imgVacuumCrudo,
  },
  {
    id: 'alquiler_equipos',
    orderNumber: '03',
    categoryLabel: 'Flota Propia & Maquinaria',
    title: 'Alquiler de Equipos y Maquinaria Industrial',
    subtitle: 'Disponibilidad inmediata con mantenimiento preventivo y certificación',
    description:
      'Suministramos en modalidad de alquiler equipos industriales certificados para paradas de planta, obras mecánicas y mantenimiento de terminales, respaldados por soporte técnico en sitio y hojas de vida actualizadas.',
    highlights: [
      'Compresores rotativos de aire de alto CFM, tolvas de chorro y secadores',
      'Máquinas de soldar multiproceso, generadores eléctricos y torres de iluminación',
      'Grúas telescópicas, brazos articulados, andamios certificados y extractores neumáticos',
    ],
    normativeTags: 'Disponibilidad Inmediata · Certificación Mecánica',
    defaultImageUrl: imgAlquilerEquipos,
  },
  {
    id: 'sandblasting',
    orderNumber: '04',
    categoryLabel: 'Protección Anticorrosiva',
    title: 'Sandblasting y Recubrimientos Industriales',
    subtitle: 'Limpieza abrasiva a metal casi blanco (SSPC-SP10 / Sa 2.5) y pintura',
    description:
      'Realizamos preparación superficial interna y externa de envolventes, techos cónicos/flotantes, pisos y tuberías mediante chorro abrasivo controlado, garantizando perfil de anclaje óptimo para sistemas epóxicos y poliuretanos de alta resistencia química.',
    highlights: [
      'Granallado y sandblasting industrial bajo grados SSPC-SP10 / NACE No. 2',
      'Control instrumental de punto de rocío, rugosidad (mils) y espesor de película seca (DFT)',
      'Prueba de continuidad dieléctrica (Holiday Test) de alto voltaje en revestimientos',
    ],
    normativeTags: 'SSPC-SP10 · ISO 8501 Sa 2.5 · NACE SP0188',
    defaultImageUrl: imgSandblastingTanque,
  },
  {
    id: 'soldadura_piso',
    orderNumber: '05',
    categoryLabel: 'Integridad Estructural API 653',
    title: 'Soldadura de Piso, Envolvente y Reparación API 653',
    subtitle: 'Sustitución de láminas de fondo, parches, anillos y ensayos NDT',
    description:
      'Ejecutamos reparaciones mayores en tanques de almacenamiento atmosférico mediante soldadores calificados ASME IX: reemplazo de láminas de piso y anillo anular, sellado de filetes traslapados, boquillas y pruebas de estanqueidad con caja de vacío e hidrostática.',
    highlights: [
      'Soldadura certificada SMAW / FCAW / GMAW en piso, boquillas y envolvente',
      'Ensayos no destructivos: caja de vacío (Vacuum Box), tintes penetrantes y ultrasonido',
      'Pruebas hidrostáticas PTS completas con monitoreo de asentamiento perimetral',
    ],
    normativeTags: 'API 653 · API 650 · ASME Sección IX',
    defaultImageUrl: imgSoldaduraPiso,
  },
  {
    id: 'instrumentacion_telemetria',
    orderNumber: '06',
    categoryLabel: 'Alianza Tecnológica Estratégica',
    title: 'Instrumentación Industrial y Telemetría Remota',
    subtitle: 'Sensórica inteligente, lazos 4-20 mA / HART y supervisión SCADA con empresa aliada',
    description:
      'En alianza tecnológica con nuestro partner especializado en automatización, integramos instrumentación de campo y telemetría inalámbrica de grado industrial para el monitoreo continuo de nivel, presión, temperatura, atmósferas LEL y curvas de prueba hidrostática en tiempo real.',
    highlights: [
      'Transmisores de nivel por radar guiado, presión diferencial y sensores RTD multipunto',
      'Gateways inalámbricos LoRaWAN / LTE y tableros RTU/PLC con protocolos Modbus & HART',
      'Plataforma de telemetría remota con alertas tempranas de sobrellenado, fugas y calibración',
    ],
    normativeTags: 'ISA-5.1 · HART / Modbus RTU · Telemetría SCADA',
    defaultImageUrl: imgInstrumentacionTelemetria,
    isTechAlliance: true,
  },
];

const BROCHURE_PROFILE_KEY = 'sgm_api653_brochure_profile_v1';
const BROCHURE_TEXT_OVERRIDES_KEY = 'sgm_api653_brochure_text_overrides_v1';
const BROCHURE_PHOTOS_LS_FALLBACK_KEY = 'sgm_api653_brochure_photos_fallback_v1';

const BROCHURE_IDB_NAME = 'sgm_api653_brochure_media_db_v1';
const BROCHURE_IDB_STORE = 'brochure_photos';

export function loadBrochureProfile(): BrochureProfileConfig {
  if (typeof window === 'undefined') return DEFAULT_BROCHURE_PROFILE;
  try {
    const raw = window.localStorage.getItem(BROCHURE_PROFILE_KEY);
    if (!raw) return DEFAULT_BROCHURE_PROFILE;
    const parsed = JSON.parse(raw) as Partial<BrochureProfileConfig>;
    const migratedEmail =
      !parsed.contactEmail ||
      parsed.contactEmail === 'operaciones@inversoralaexperta.com'
        ? 's.gill@saempresarialca.com'
        : parsed.contactEmail;
    return {
      ...DEFAULT_BROCHURE_PROFILE,
      ...parsed,
      stylePaletteId: parsed.stylePaletteId ?? DEFAULT_BROCHURE_PROFILE.stylePaletteId,
      fontFamilyId: parsed.fontFamilyId ?? DEFAULT_BROCHURE_PROFILE.fontFamilyId,
      layoutDensity: parsed.layoutDensity ?? DEFAULT_BROCHURE_PROFILE.layoutDensity,
      contactEmail: migratedEmail,
      coverCaption:
        typeof parsed.coverCaption === 'string' && parsed.coverCaption.trim().length > 0
          ? parsed.coverCaption
          : DEFAULT_BROCHURE_PROFILE.coverCaption,
      missionText:
        typeof parsed.missionText === 'string' && parsed.missionText.trim().length > 0
          ? parsed.missionText
          : DEFAULT_BROCHURE_PROFILE.missionText,
      visionText:
        typeof parsed.visionText === 'string' && parsed.visionText.trim().length > 0
          ? parsed.visionText
          : DEFAULT_BROCHURE_PROFILE.visionText,
      valuesText:
        typeof parsed.valuesText === 'string' && parsed.valuesText.trim().length > 0
          ? parsed.valuesText
          : DEFAULT_BROCHURE_PROFILE.valuesText,
      siahoPolicyText:
        typeof parsed.siahoPolicyText === 'string' && parsed.siahoPolicyText.trim().length > 0
          ? parsed.siahoPolicyText
          : DEFAULT_BROCHURE_PROFILE.siahoPolicyText,
      commercialContactIntro:
        typeof parsed.commercialContactIntro === 'string' &&
        parsed.commercialContactIntro.trim().length > 0
          ? parsed.commercialContactIntro
          : DEFAULT_BROCHURE_PROFILE.commercialContactIntro,
      commercialContactRows:
        Array.isArray(parsed.commercialContactRows) &&
        parsed.commercialContactRows.length > 0
          ? parsed.commercialContactRows.map((row, idx) => ({
              id: row.id || `row_${idx}`,
              label: row.label ?? '',
              value: row.value ?? '',
            }))
          : DEFAULT_COMMERCIAL_CONTACT_ROWS,
    };
  } catch {
    return DEFAULT_BROCHURE_PROFILE;
  }
}

export function saveBrochureProfile(profile: BrochureProfileConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BROCHURE_PROFILE_KEY, JSON.stringify(profile));
    emitLocalStoreChanged('brochure_config');
  } catch {
    // Ignore storage quota errors
  }
}

export function loadBrochureTextOverrides(): BrochureTextOverrideMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(BROCHURE_TEXT_OVERRIDES_KEY);
    if (!raw) return {};
    return (JSON.parse(raw) as BrochureTextOverrideMap) ?? {};
  } catch {
    return {};
  }
}

export function saveBrochureTextOverrides(map: BrochureTextOverrideMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BROCHURE_TEXT_OVERRIDES_KEY, JSON.stringify(map));
    emitLocalStoreChanged('brochure_config');
  } catch {
    // Ignore
  }
}

function openBrochureDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const req = window.indexedDB.open(BROCHURE_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BROCHURE_IDB_STORE)) {
        db.createObjectStore(BROCHURE_IDB_STORE, { keyPath: 'slotId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Error abriendo IndexedDB'));
  });
}

export async function loadAllBrochureCustomPhotos(): Promise<
  Record<string, BrochureCustomPhotoEntry>
> {
  try {
    const db = await openBrochureDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(BROCHURE_IDB_STORE, 'readonly');
      const store = tx.objectStore(BROCHURE_IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const result: Record<string, BrochureCustomPhotoEntry> = {};
        const items = (req.result ?? []) as BrochureCustomPhotoEntry[];
        items.forEach((item) => {
          if (item?.slotId && item?.dataUrl) {
            result[item.slotId] = item;
          }
        });
        db.close();
        resolve(result);
      };
      req.onerror = () => {
        db.close();
        resolve({});
      };
    });
  } catch {
    try {
      const raw = window.localStorage.getItem(BROCHURE_PHOTOS_LS_FALLBACK_KEY);
      if (!raw) return {};
      return (JSON.parse(raw) as Record<string, BrochureCustomPhotoEntry>) ?? {};
    } catch {
      return {};
    }
  }
}

export async function saveBrochureCustomPhoto(
  entry: BrochureCustomPhotoEntry
): Promise<void> {
  try {
    const db = await openBrochureDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BROCHURE_IDB_STORE, 'readwrite');
      const store = tx.objectStore(BROCHURE_IDB_STORE);
      const req = store.put(entry);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    try {
      const currRaw = window.localStorage.getItem(BROCHURE_PHOTOS_LS_FALLBACK_KEY);
      const curr = currRaw
        ? (JSON.parse(currRaw) as Record<string, BrochureCustomPhotoEntry>)
        : {};
      curr[entry.slotId] = entry;
      window.localStorage.setItem(BROCHURE_PHOTOS_LS_FALLBACK_KEY, JSON.stringify(curr));
    } catch {
      // Ignore quota errors
    }
  }
}

export async function deleteBrochureCustomPhoto(slotId: string): Promise<void> {
  try {
    const db = await openBrochureDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(BROCHURE_IDB_STORE, 'readwrite');
      const store = tx.objectStore(BROCHURE_IDB_STORE);
      store.delete(slotId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Fallback cleanup below
  }
  try {
    const currRaw = window.localStorage.getItem(BROCHURE_PHOTOS_LS_FALLBACK_KEY);
    if (currRaw) {
      const curr = JSON.parse(currRaw) as Record<string, BrochureCustomPhotoEntry>;
      delete curr[slotId];
      window.localStorage.setItem(BROCHURE_PHOTOS_LS_FALLBACK_KEY, JSON.stringify(curr));
    }
  } catch {
    // Ignore
  }
}

/**
 * Compresses & auto-scales a user-selected device image to safe document bounds
 * (1200x900 single / 800x600 dual) so images keep crisp print quality without exceeding margins.
 */
export function compressUploadedPhotoFile(
  file: File,
  isSecondarySlot = false
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('Archivo de imagen vacío.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxW = isSecondarySlot ? 800 : 1200;
        const maxH = isSecondarySlot ? 600 : 900;
        const ratio = Math.min(1, maxW / img.width, maxH / img.height);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.onerror = () => reject(new Error('Formato de imagen no compatible en este navegador.'));
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export interface BrochureCropAreaNorm {
  x: number; // 0..1
  y: number; // 0..1
  width: number; // 0..1
  height: number; // 0..1
}

export type BrochureResolutionTier = 'print_high' | 'carta_balanced';

/**
 * Crops an image using normalized coordinates (0..1) and automatically optimizes
 * output pixel resolution so print PDF/Word exports stay crisp within Carta/Tríptico margins.
 */
export function cropAndFitBrochureImageDataUrl(params: {
  sourceUrl: string;
  crop: BrochureCropAreaNorm;
  isDualSlot?: boolean;
  resolutionTier?: BrochureResolutionTier;
}): Promise<{ dataUrl: string; width: number; height: number }> {
  const {
    sourceUrl,
    crop,
    isDualSlot = false,
    resolutionTier = 'print_high',
  } = params;
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const natW = Math.max(1, img.naturalWidth || img.width);
      const natH = Math.max(1, img.naturalHeight || img.height);

      const sx = Math.max(0, Math.min(natW - 1, Math.round(crop.x * natW)));
      const sy = Math.max(0, Math.min(natH - 1, Math.round(crop.y * natH)));
      const sw = Math.max(10, Math.min(natW - sx, Math.round(crop.width * natW)));
      const sh = Math.max(10, Math.min(natH - sy, Math.round(crop.height * natH)));

      const maxOutW = isDualSlot
        ? resolutionTier === 'print_high'
          ? 960
          : 760
        : resolutionTier === 'print_high'
          ? 1400
          : 1100;
      const maxOutH = isDualSlot
        ? resolutionTier === 'print_high'
          ? 720
          : 570
        : resolutionTier === 'print_high'
          ? 1050
          : 825;
      const minOutW = isDualSlot ? 520 : 720;

      // Auto-scale resolution: downscale oversized photos to fit margins cleanly,
      // and avoid upscaling tiny images beyond 1.5x to preserve crispness.
      let scale = Math.min(1, maxOutW / sw, maxOutH / sh);
      if (sw < minOutW) {
        scale = Math.min(1.5, minOutW / sw, maxOutH / sh);
      }

      const outW = Math.max(10, Math.round(sw * scale));
      const outH = Math.max(10, Math.round(sh * scale));

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('No se pudo inicializar el lienzo de recorte.'));
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
      const quality = resolutionTier === 'print_high' ? 0.92 : 0.86;
      resolve({
        dataUrl: canvas.toDataURL('image/jpeg', quality),
        width: outW,
        height: outH,
      });
    };
    img.onerror = () =>
      reject(new Error('No se pudo cargar la imagen para recortar.'));
    img.src = sourceUrl;
  });
}

export async function loadImageForExport(url: string): Promise<{
  jpegDataUrl: string;
  pngBytes: Uint8Array;
  width: number;
  height: number;
} | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const maxW = 1400;
      const ratio = Math.min(1, maxW / Math.max(1, img.naturalWidth || img.width));
      const w = Math.max(20, Math.round((img.naturalWidth || img.width) * ratio));
      const h = Math.max(20, Math.round((img.naturalHeight || img.height) * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.9);
      const pngDataUrl = canvas.toDataURL('image/png');
      const b64 = pngDataUrl.split(',')[1] ?? '';
      const binStr = window.atob(b64);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i += 1) {
        bytes[i] = binStr.charCodeAt(i);
      }
      resolve({ jpegDataUrl, pngBytes: bytes, width: w, height: h });
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
