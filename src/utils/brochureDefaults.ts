import { INSTITUTIONAL_META } from '../data/activitiesData';
import { emitLocalStoreChanged } from './cloudSyncBus';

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

export type BrochureFontFamilyId =
  | 'jakarta_sans'
  | 'editorial_serif'
  | 'tecnica_mono';

export type BrochureLayoutDensity = 'simple' | 'detallado';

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

const BROCHURE_PROFILE_KEY = 'sgm_api653_brochure_profile_v1';
const BROCHURE_TEXT_OVERRIDES_KEY = 'sgm_api653_brochure_text_overrides_v1';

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
