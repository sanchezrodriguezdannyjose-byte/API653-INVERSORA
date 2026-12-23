import { suggestTechnicalSummaryForGtecPartida } from '../data/gtecCorrectiveIntegration';
import type { DigitalSignatureRecord } from '../data/cierreT2307Data';
import { OFFICIAL_LOGO_PNG_BASE64 } from './officialLogoBase64';

export interface PartidaCatalogItem {
  codigo: string;
  descripcion: string;
}

export interface UploadedPhotoSlot {
  dataUrl: string;
  mimeType: 'image/png' | 'image/jpeg';
  width: number;
  height: number;
  fileName: string;
}

export interface TestigoValuacionFormState {
  fechaDocumento: string;
  syncFechaConHasta: boolean;
  valuacionNumero: string;
  contratoNumero: string;
  periodoDesde: string;
  periodoHasta: string;
  contratista: string;
  rifContratista: string;
  cliente: string;
  rifCliente: string;
  solicitadoPor: string;
  representanteContratista: string;
  servicio: string;
  lugarActividad: string;
  partidaCodigo: string;
  partidaDescripcion: string;
  editarDescripcionManual: boolean;
  resumenActividad: string;
  fechaEntrega: string;
  fechaInspeccion: string;
  orientacionDocx: 'landscape' | 'portrait';
}

export const LUGAR_PRESETS: string[] = [
  'TANQUE 23-01',
  'TANQUE 23-02',
  'TANQUE 23-03',
  'TANQUE 23-04',
  'TANQUE 23-05',
  'TANQUE 23-06',
  'TANQUE 23-07',
  'TANQUE 23-08',
];

export const PARTIDAS_CATALOGO_PDVSA: PartidaCatalogItem[] = [
  {
    codigo: '6.1',
    descripcion: 'MOVILIZACION Y DESMOVILIZACION E INSTALACIONES PROVISIONALES',
  },
  {
    codigo: '6.1.1',
    descripcion: 'COMPRENDE LA INSTALACIÓN DE EQUIPOS',
  },
  {
    codigo: '6.1.2',
    descripcion: 'COMPRENDE LA DESMOVILIZACIÓN DE EQUIPOS.',
  },
  {
    codigo: '6.1.3',
    descripcion: 'INSTALACIONES PROVISIONALES',
  },
  {
    codigo: '6.2',
    descripcion: 'DESGASIFICACION Y LIMPIEZA INTERNA.',
  },
  {
    codigo: '6.2.1',
    descripcion: 'AISLAMIENTO',
  },
  {
    codigo: '6.2.2',
    descripcion: 'DESGASIFICACIÓN',
  },
  {
    codigo: '6.2.3',
    descripcion:
      'CAPTACIÓN PARA ANÁLISIS DE MUESTRA PARA ANÁLISIS FISICOQUÍMICO DE SEDIMENTOS',
  },
  {
    codigo: '6.2.4',
    descripcion:
      'EXTRACCIÓN Y TRANSPORTE DE LÍQUIDOS CONTAMINADO CON HIDROCARBUROS EN CAMIONES DE VACÍO FUERA DE PLANTA',
  },
  {
    codigo: '6.2.5',
    descripcion: 'SUMINISTRO DE CUADRILLA PARA LA RECOLECCIÓN DE SEDIMENTO',
  },
  {
    codigo: '6.2.6',
    descripcion:
      'TRATAMIENTO Y DISPOSICIÓN FINAL DE LODOS CONTAMINADOS EN CENTRO DE MANEJO DE DESECHOS PELIGROSOS',
  },
  {
    codigo: '6.2.7',
    descripcion:
      'EXTRACCIÓN Y TRANSPORTE DE DESECHOS SÓLIDOS PELIGROSOS HACIA EL CENTRO DE MANEJO Y DISPOSICIÓN FINAL',
  },
  {
    codigo: '6.2.8',
    descripcion: 'INCINERACIÓN DE DESECHOS SÓLIDOS PELIGROSOS.',
  },
  {
    codigo: '6.3',
    descripcion: 'DESMONTAJE DE VÁLVULAS',
  },
  {
    codigo: '6.3.1',
    descripcion: 'DESMONTAJE DE VÁLVULA DE COMPUERTA DE NPT 1", 800 # ,SW',
  },
  {
    codigo: '6.3.2',
    descripcion:
      'DESMONTAJE DE VÁLVULA DE ALIVIO DE NPT 1", PUNTO DE DISPARO 250 PSIG ,SW ENTRADA Y SALIDA DE PRODUCTO',
  },
  {
    codigo: '6.3.3',
    descripcion:
      'DESMONTAJE DE VÁLVULA DE COMPUERTA DE NPS 2",RF, 150 #, ASTM A216 WCB, DE INSTRUMENTACIÓN',
  },
  {
    codigo: '6.3.4',
    descripcion:
      'DESMONTAJE DE VÁLVULA DE BOLA DE NPS 4 ",RF, 150 #, ASTM A216 WCB, DE DRENAJE DE AGUA DE LLUVIAS',
  },
  {
    codigo: '6.3.5',
    descripcion:
      'DESMONTAJE DE VÁLVULA DE RETENCIÓN DE NPS 4 "RF 150 # ,ASTM A216 WCB DE DRENAJE DE AGUA DE LLUVIAS',
  },
  {
    codigo: '6.3.6',
    descripcion:
      'DESMONTAJE DE VÁLVULA DE COMPUERTA NPS 6" RF 150 # , ASTM A216 WCB, PARA DRENAJE DE FONDO',
  },
  {
    codigo: '6.3.7',
    descripcion:
      'DESMONTAJE DE VÁLVULA DE BOLA DE NPS 6", RF, 150 #,ASTM A216 WCB PARA DRENAJE DE FONDO',
  },
  {
    codigo: '6.3.8',
    descripcion:
      'DESMONTAJE DE VÁLVULA DE COMPUERTA NPS 14" RF 150 #, ASTM A216 WCB, PARA ENTRADA DE PRODUCTO.',
  },
  {
    codigo: '6.3.9',
    descripcion:
      'DESMONTAJE DE VÁLVULA DE COMPUERTA DE NPS 20", RF ,150 # , ASTM A216 WCB PARA SALIDA DE PRODUCTO.',
  },
  {
    codigo: '6.4',
    descripcion: 'MANTENIMIENTO DE VÁLVULAS',
  },
  {
    codigo: '6.4.1',
    descripcion:
      'VÁLVULA DE ALIVIO DE NPT 1", PUNTO DE DISPARO 250 PSIG ,SW, ENTRADA Y SALIDA DE PRODUCTO',
  },
  {
    codigo: '6.4.2',
    descripcion:
      'VÁLVULA DE COMPUERTA DE NPS 2",RF, 150 #, ASTM A216 WCB, DE INSTRUMENTACIÓN',
  },
  {
    codigo: '6.4.3',
    descripcion:
      'VÁLVULA DE BOLA DE NPS 4 ", RF, 150# ,ASTM A216 WCB PARA DRENAJE DE AGUA',
  },
  {
    codigo: '6.4.4',
    descripcion:
      'VÁLVULA DE COMPUERTA NPS 6" RF 150 # ASTM A216 WCB PARA DRENAJE DE FONDO',
  },
  {
    codigo: '6.4.5',
    descripcion:
      'VÁLVULA DE BOLA NPS 6" RF 150 # ASTM A216 WCB PARA DRENAJE DE FONDO.',
  },
  {
    codigo: '6.4.6',
    descripcion:
      'VÁLVULA DE COMPUERTA NPS 14", RF, 150# ,ASTM A216 WCB PARA ENTRADA DE PRODUCTO.',
  },
  {
    codigo: '6.4.7',
    descripcion:
      'VÁLVULA DE COMPUERTA DE NPS 20" ,RF, 150 #, ASTM A216 WCB PARA SALIDA DE PRODUCTO.',
  },
  {
    codigo: '6.5',
    descripcion: 'SUMINISTROS VALVULA, BRIDADAS Y ACCESORIOS',
  },
  {
    codigo: '6.5.1',
    descripcion: 'SUMINISTRO DE BRIDAS CIEGAS DE NPS 14", 150 #, RF , ASTM A-105',
  },
  {
    codigo: '6.5.2',
    descripcion: 'SUMINISTRO DE BRIDAS CIEGAS DE NPS 20", 150 #, RF, ASTM A-105',
  },
  {
    codigo: '6.5.3',
    descripcion:
      'SUMINISTRO DE BRIDAS DE CUELLO SOLDADO PARA DRENAJE DE AGUA DE LLUVIAS DE Ø 4" RF CLASE #150',
  },
  {
    codigo: '6.5.4',
    descripcion: 'SUMINISTRO DE VÁLVULA DE COMPUERTA DE NPT 1", 800 # ,SW',
  },
  {
    codigo: '6.5.5',
    descripcion:
      'SUMINISTRO DE VÁLVULA DE RETENCIÓN DE NPS 4 ",RF, 150 #, ASTM 216 WCB DE DRENAJE DE AGUA DE LLUVIAS',
  },
  {
    codigo: '6.6',
    descripcion: 'INSTALACIÓN DE VÁLVULAS, BRIDAS Y ACCESORIOS',
  },
  {
    codigo: '6.6.1',
    descripcion: 'BRIDAS CIEGAS DE NPS 14", 150 #, RF, ASTM A-105',
  },
  {
    codigo: '6.6.2',
    descripcion: 'BRIDAS CIEGAS DE NPS 20", 150 #, RF, ASTM A-105',
  },
  {
    codigo: '6.6.3',
    descripcion:
      'BRIDAS DE CUELLO SOLDADO PARA DRENAJE DE AGUA DE LLUVIAS DE NPS 4", RF, CLASE#150',
  },
  {
    codigo: '6.6.4',
    descripcion: 'VÁLVULA DE COMPUERTA DE NPT 1", 800 #, SW',
  },
  {
    codigo: '6.6.5',
    descripcion:
      'VÁLVULA DE RETENCIÓN DE NPS 4 ",RF, 150 #, ASTM 216 WCB DE DRENAJE DE AGUA DE LLUVIAS',
  },
  {
    codigo: '6.6.6',
    descripcion:
      'VÁLVULA DE ALIVIO DE NPT 1", PUNTO DE DISPARO 250 PSIG ,SW ENTRADA Y SALIDA DE PRODUCTO',
  },
  {
    codigo: '6.6.7',
    descripcion:
      'VÁLVULA DE COMPUERTA DE NPS 2",RF, 150 #, ASTM A216 WCB, DE INSTRUMENTACIÓN',
  },
  {
    codigo: '6.10.1',
    descripcion: 'FABRICACIÓN Y MONTAJE DE SOPORTES METÁLICOS',
  },
  {
    codigo: '6.10.2',
    descripcion: 'LIMPIEZA MECÁNICA Y APLICACIÓN DE FONDO ANTICORROSIVO',
  },
  {
    codigo: '6.10.3',
    descripcion: 'APLICACIÓN DE PINTURA DE ACABADO',
  },
  {
    codigo: '6.10.5',
    descripcion: 'PRUEBA HIDROSTÁTICA / ESTANQUEIDAD',
  },
];

export const PARTIDA_BY_CODE: Record<string, string> =
  PARTIDAS_CATALOGO_PDVSA.reduce<Record<string, string>>((acc, item) => {
    acc[item.codigo] = item.descripcion;
    return acc;
  }, {});

export const TESTIGO_LOGO_CONTRATISTA_KEY = 'sgm_testigo_logo_contratista_v1';
export const TESTIGO_LOGO_PDVSA_KEY = 'sgm_testigo_logo_pdvsa_v1';
export const TESTIGO_LOGO_CONTRATISTA_SCALE_KEY = 'sgm_testigo_logo_contratista_scale_v1';
export const TESTIGO_LOGO_PDVSA_SCALE_KEY = 'sgm_testigo_logo_pdvsa_scale_v1';

export const TESTIGO_LOGO_SCALE_MIN = 50;
export const TESTIGO_LOGO_SCALE_MAX = 200;

export function clampLogoScale(raw: number | string | null | undefined): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return 100;
  return Math.max(TESTIGO_LOGO_SCALE_MIN, Math.min(TESTIGO_LOGO_SCALE_MAX, Math.round(num)));
}

export const DEFAULT_CONTRATISTA_LOGO_DATA_URL = `data:image/png;base64,${OFFICIAL_LOGO_PNG_BASE64}`;

export function createInitialTestigoFormState(): TestigoValuacionFormState {
  const defaultHasta = '2026-11-30';
  return {
    fechaDocumento: defaultHasta,
    syncFechaConHasta: true,
    valuacionNumero: '17',
    contratoNumero: '4600141942',
    periodoDesde: '2026-11-16',
    periodoHasta: defaultHasta,
    contratista: 'INVERSORA LA EXPERTA BG, C.A',
    rifContratista: 'J-410856882',
    cliente: 'PDVSA PETRÓLEO, S.A.',
    rifCliente: 'J-00123072-6',
    solicitadoPor: 'GUSTAVO FAJARDO.',
    representanteContratista: 'SAMUEL GILL.',
    servicio:
      'LIMPIEZA E INSPECCIÓN INTERNA Y EXTERNA DE LOS TANQUES 23-01, 23-02, 23-03, 23-04, 23-05, 23-06, 23-07 Y 23-08 EN PLANTA DE DISTRIBUCION GUATIRE',
    lugarActividad: 'TANQUE 23-07',
    partidaCodigo: '6.2.4',
    partidaDescripcion: PARTIDA_BY_CODE['6.2.4'] ?? '',
    editarDescripcionManual: false,
    resumenActividad:
      'Se realizó la extracción y transporte de líquidos contaminados con hidrocarburos en TANQUE 23-07 mediante camión de vacío, con disposición final certificada.',
    fechaEntrega: '',
    fechaInspeccion: '',
    orientacionDocx: 'portrait',
  };
}

export function formatDateDdMmYyyy(ymd: string): string {
  if (!ymd) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return ymd.toUpperCase();
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function formatDateDdMmYy(ymd: string): string {
  if (!ymd) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return ymd.toUpperCase();
  return `${m[3]}/${m[2]}/${m[1].slice(2)}`;
}

export function suggestTechnicalSummaryForPartida(
  codigo: string,
  descripcion: string,
  lugar: string
): string {
  return buildConciseFieldsForPartida(codigo, descripcion, lugar).resumenActividad;
}

const CONCISE_SERVICIO_BY_CHAPTER: Record<string, string> = {
  '6.1': 'MOVILIZACIÓN, DESMOVILIZACIÓN E INSTALACIONES PROVISIONALES',
  '6.2': 'INERTIZACIÓN, DESGASIFICACIÓN Y LIMPIEZA INTERNA',
  '6.3': 'SUMINISTRO E INSTALACIÓN DE ACCESORIOS Y JUNTAS BRIDADAS',
  '6.4': 'DESMONTAJE DE VÁLVULAS Y ACCESORIOS',
  '6.5': 'MANTENIMIENTO DE VÁLVULAS Y ACCESORIOS',
  '6.6': 'SUMINISTRO E INSTALACIÓN DE DISCO DE RUPTURA',
  '6.7': 'REINSTALACIÓN DE VÁLVULAS Y ACCESORIOS',
  '6.8': 'INSPECCIÓN, REPARACIÓN Y PINTURA INTERNA DE CUERPO',
  '6.9': 'INSPECCIÓN, REPARACIÓN Y PINTURA EXTERNA DE CUERPO',
  '6.10': 'INSPECCIÓN, REPARACIÓN Y RECUBRIMIENTO DE PISO',
  '6.11': 'REPARACIÓN, PINTURA Y VENTEOS DE TECHO EXTERNO',
  '6.12': 'REPARACIÓN Y RECUBRIMIENTO DE TECHO INTERNO',
  '6.13': 'MANTENIMIENTO Y PINTURA DE ESCALERA Y PLATAFORMA',
  '6.14': 'MANTENIMIENTO Y PINTURA DE BARANDA PERIMETRAL',
  '6.15': 'MANTENIMIENTO Y PINTURA DE TUBERÍAS ASOCIADAS',
  '6.16': 'MANTENIMIENTO DE PLATAFORMA DE MANIOBRA DE VÁLVULAS',
  '6.17': 'MANTENIMIENTO Y ADECUACIÓN DE SISTEMA CONTRA INCENDIOS',
  '6.18': 'OBRAS ELÉCTRICAS, ATERRAMIENTO Y ALUMBRADO',
  '6.19': 'OBRAS CIVILES Y SELLADO PERIMETRAL',
  '6.20': 'RECERTIFICACIÓN DE TABLAS DE CAPACIDAD',
};

const CONCISE_ACTION_BY_CHAPTER: Record<string, string> = {
  '6.1': 'Se ejecutaron labores de movilización/facilidades provisionales',
  '6.2': 'Se efectuaron actividades de saneamiento, desgasificación o limpieza interna',
  '6.3': 'Se realizó el suministro e instalación con torque controlado',
  '6.4': 'Se ejecutó el desmontaje, etiquetado y resguardo',
  '6.5': 'Se efectuó el mantenimiento mayor y prueba de estanqueidad',
  '6.6': 'Se instaló y verificó el dispositivo de alivio/ruptura',
  '6.7': 'Se realizó la reinstalación, alineación y apriete controlado',
  '6.8': 'Se ejecutó preparación superficial, reparación y recubrimiento interno (Sist. 14B)',
  '6.9': 'Se ejecutó preparación superficial, reparación y pintura externa (Sist. 9B)',
  '6.10': 'Se realizó inspección, intervención y/o revestimiento de piso',
  '6.11': 'Se ejecutaron trabajos de reparación, pintura o venteos en techo externo',
  '6.12': 'Se realizó intervención estructural y/o recubrimiento de techo interno',
  '6.13': 'Se ejecutó mantenimiento y pintura de escalera y plataforma (Sist. 9B)',
  '6.14': 'Se ejecutó mantenimiento y pintura de baranda perimetral (RAL 1003)',
  '6.15': 'Se ejecutó mantenimiento, pintura e identificación de tuberías asociadas',
  '6.16': 'Se ejecutó mantenimiento y pintura de plataforma de válvulas (Sist. 9B)',
  '6.17': 'Se ejecutó mantenimiento/adecuación del sistema contra incendios (RAL 3001)',
  '6.18': 'Se ejecutaron trabajos eléctricos, aterramiento y/o alumbrado perimetral',
  '6.19': 'Se ejecutó el sellado elástico perimetral entre plato anular y berma',
  '6.20': 'Se ejecutaron mediciones para recertificación de tablas de capacidad (API 2550)',
};

export interface ConcisePartidaFields {
  servicio: string;
  partidaDescripcion: string;
  resumenActividad: string;
}

function truncateClean(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim().replace(/[.;,:\s]+$/, '');
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

export function buildConciseFieldsForPartida(
  codigo: string,
  rawDescripcion: string,
  lugar?: string
): ConcisePartidaFields {
  const cleanCode = codigo.trim();
  const parts = cleanCode.split('.');
  const chapterKey = parts.length >= 2 ? `${parts[0]}.${parts[1]}` : cleanCode;
  const area = (lugar?.trim() || 'TANQUE 23-01').toUpperCase();

  // Remove trailing "(123 und.)" catalog suffix if present
  const strippedDesc = rawDescripcion
    .replace(/\s*\(\s*[\d.,]+\s+[^)]+\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.$/, '');

  const partidaDescripcion = truncateClean(
    (strippedDesc || `PARTIDA ${cleanCode}`).toUpperCase(),
    160
  );

  const chapterServicio = CONCISE_SERVICIO_BY_CHAPTER[chapterKey];
  const servicio = chapterServicio
    ? `${chapterServicio} EN ${area}, PD GUATIRE`
    : `MANTENIMIENTO DE ${area}, PD GUATIRE`;

  const descLowerShort = truncateClean(strippedDesc || `partida ${cleanCode}`, 105).toLowerCase();
  const actionLead = CONCISE_ACTION_BY_CHAPTER[chapterKey];
  const resumenActividad = actionLead
    ? `${actionLead} en ${area} (${cleanCode}: ${descLowerShort}), bajo permiso SI-HO vigente y verificación técnica.`
    : suggestTechnicalSummaryForGtecPartida(cleanCode, strippedDesc, area);

  return {
    servicio,
    partidaDescripcion,
    resumenActividad,
  };
}

export function buildDefaultPdvsaLogoSvgString(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 90" width="320" height="90">
    <g transform="translate(8,8)">
      <polygon points="37,0 74,37 37,74 0,37" fill="#dc2626"/>
      <polygon points="37,10 64,37 37,64 10,37" fill="none" stroke="#ffffff" stroke-width="4.5"/>
      <polyline points="20,25 37,42 54,25" fill="none" stroke="#ffffff" stroke-width="5" stroke-linejoin="miter"/>
      <polyline points="20,40 37,57 54,40" fill="none" stroke="#ffffff" stroke-width="5" stroke-linejoin="miter"/>
    </g>
    <text x="98" y="61" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="48" letter-spacing="1.5" fill="#dc2626">PDVSA</text>
  </svg>`;
}

export function buildTestigoDocxFilename(
  partidaCodigo: string,
  lugar: string,
  valuacionNumero: string
): string {
  const cleanPartida = (partidaCodigo || 'SN')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '');
  const cleanLugar = (lugar || 'TANQUE')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_')
    .replace(/[^A-Z0-9_-]/g, '');
  const cleanVal = (valuacionNumero || '0')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9_-]/g, '');
  return `Testigo_Partida_${cleanPartida}_${cleanLugar}_Val${cleanVal}.docx`;
}

export function buildTestigoPdfFilename(
  partidaCodigo: string,
  lugar: string,
  valuacionNumero: string
): string {
  return buildTestigoDocxFilename(partidaCodigo, lugar, valuacionNumero).replace(/\.docx$/i, '.pdf');
}

export async function normalizeImageFileToSlot(
  file: File,
  maxDimension = 1280
): Promise<UploadedPhotoSlot> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const naturalW = img.naturalWidth || 800;
        const naturalH = img.naturalHeight || 600;
        const scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
        const outW = Math.max(1, Math.round(naturalW * scale));
        const outH = Math.max(1, Math.round(naturalH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            dataUrl: rawUrl,
            mimeType: file.type === 'image/png' ? 'image/png' : 'image/jpeg',
            width: naturalW,
            height: naturalH,
            fileName: file.name,
          });
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, outW, outH);
        ctx.drawImage(img, 0, 0, outW, outH);
        const isPng = file.type === 'image/png';
        const mimeType: 'image/png' | 'image/jpeg' = isPng
          ? 'image/png'
          : 'image/jpeg';
        const dataUrl = canvas.toDataURL(mimeType, 0.9);
        resolve({
          dataUrl,
          mimeType,
          width: outW,
          height: outH,
          fileName: file.name,
        });
      };
      img.onerror = () => reject(new Error('Formato de imagen no válido.'));
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function rasterizeImageUrlToPngBytes(
  srcUrl: string,
  targetWidth = 360,
  targetHeight = 140
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const natW = img.naturalWidth || targetWidth;
      const natH = img.naturalHeight || targetHeight;
      const canvas = document.createElement('canvas');
      canvas.width = natW;
      canvas.height = natH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, 0, 0, natW, natH);
      const pngDataUrl = canvas.toDataURL('image/png');
      const bytes = dataUrlToUint8Array(pngDataUrl);
      resolve({ bytes, width: natW, height: natH });
    };
    img.onerror = () => resolve(null);
    img.src = srcUrl;
  });
}

export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export interface TestigoPagePhotos {
  antes: UploadedPhotoSlot | null;
  durante: UploadedPhotoSlot | null;
  despues: UploadedPhotoSlot | null;
}

export interface TestigoPageSignatures {
  contratista?: DigitalSignatureRecord;
  pdvsa?: DigitalSignatureRecord;
}

export interface TestigoSheetPage {
  id: string;
  form: TestigoValuacionFormState;
  photos: TestigoPagePhotos;
  signatures: TestigoPageSignatures;
}

export function generateTestigoPageId(): string {
  return `tpage_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createInitialTestigoPage(): TestigoSheetPage {
  return {
    id: generateTestigoPageId(),
    form: createInitialTestigoFormState(),
    photos: { antes: null, durante: null, despues: null },
    signatures: {},
  };
}

/**
 * Creates a fresh identical follow-up sheet inheriting fixed header/contract/client metadata
 * while resetting activity-specific fields (partida, resumen, photos, signatures).
 */
export function createFollowUpTestigoPage(
  source: TestigoValuacionFormState
): TestigoSheetPage {
  return {
    id: generateTestigoPageId(),
    form: {
      ...source,
      partidaCodigo: '',
      partidaDescripcion: '',
      resumenActividad: '',
      editarDescripcionManual: false,
    },
    photos: { antes: null, durante: null, despues: null },
    signatures: {},
  };
}

/**
 * A Testigo Fotográfico sheet is considered "filled/completed" once all 3 photos
 * (ANTES, DURANTE, DESPUÉS) are uploaded and the key fields (partida & resumen) are filled.
 */
export function isTestigoPageComplete(page: TestigoSheetPage): boolean {
  const hasAllPhotos = Boolean(
    page.photos.antes && page.photos.durante && page.photos.despues
  );
  const hasPartida = page.form.partidaCodigo.trim().length > 0;
  const hasResumen = page.form.resumenActividad.trim().length > 0;
  const hasLugar = page.form.lugarActividad.trim().length > 0;
  return hasAllPhotos && hasPartida && hasResumen && hasLugar;
}

export function countTestigoPagePhotos(page: TestigoSheetPage): number {
  return [page.photos.antes, page.photos.durante, page.photos.despues].filter(Boolean)
    .length;
}

export function buildTestigoMultiPageFilename(
  pagesCount: number,
  valuacionNumero: string,
  ext: 'docx' | 'pdf',
  singlePartida?: string,
  singleLugar?: string
): string {
  if (pagesCount <= 1) {
    const base = buildTestigoDocxFilename(
      singlePartida || 'SN',
      singleLugar || 'TANQUE',
      valuacionNumero
    );
    return ext === 'pdf' ? base.replace(/\.docx$/i, '.pdf') : base;
  }
  const cleanVal = (valuacionNumero || '0')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9_-]/g, '');
  return `Testigos_Val${cleanVal}_${pagesCount}Paginas.${ext}`;
}

const TESTIGOS_PAGES_DB_NAME = 'sgm_testigos_pages_db';
const TESTIGOS_PAGES_STORE = 'pages_bundle';
const TESTIGOS_PAGES_KEY = 'current_dossier_v1';

function openTestigosPagesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(TESTIGOS_PAGES_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TESTIGOS_PAGES_STORE)) {
        db.createObjectStore(TESTIGOS_PAGES_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Open IDB failed'));
  });
}

export async function saveTestigoPagesToDb(pages: TestigoSheetPage[]): Promise<void> {
  try {
    const db = await openTestigosPagesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TESTIGOS_PAGES_STORE, 'readwrite');
      const store = tx.objectStore(TESTIGOS_PAGES_STORE);
      const req = store.put(pages, TESTIGOS_PAGES_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore storage quota or private-mode restrictions safely
  }
}

export async function loadTestigoPagesFromDb(): Promise<TestigoSheetPage[] | null> {
  try {
    const db = await openTestigosPagesDb();
    return await new Promise<TestigoSheetPage[] | null>((resolve) => {
      const tx = db.transaction(TESTIGOS_PAGES_STORE, 'readonly');
      const store = tx.objectStore(TESTIGOS_PAGES_STORE);
      const req = store.get(TESTIGOS_PAGES_KEY);
      req.onsuccess = () => {
        const res = req.result;
        if (Array.isArray(res) && res.length > 0) {
          resolve(res as TestigoSheetPage[]);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

