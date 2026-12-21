import { suggestTechnicalSummaryForGtecPartida } from '../data/gtecCorrectiveIntegration';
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
  return suggestTechnicalSummaryForGtecPartida(codigo, descripcion, lugar);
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
