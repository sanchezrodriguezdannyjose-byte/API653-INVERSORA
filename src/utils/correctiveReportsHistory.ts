import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  INSTITUTIONAL_META,
  normalizeAssetMediaUrl,
  withBaseUrl,
  withExternalMediaUrl,
} from '../data/activitiesData';
import {
  drawControlledDocHeader,
  formatControlledDateSlash,
  stampControlledDocPaginationAndFooter,
} from './controlledDocPdfHeader';
import { emitLocalStoreChanged } from './cloudSyncBus';

export const CORRECTIVE_REPORTS_STORAGE_KEY = 'sgm_api653_corrective_reports_history_v1';

export const OFFICIAL_CORRECTIVE_REPORT_PDF_PATH = withExternalMediaUrl(
  'assets/aistudio/Reporte_Diario_de_Mantenimiento_y_Movimiento_de_Lodos_-_Tanque_23-01_5944223e.pdf'
);

export const OFFICIAL_DAILY_ACTIVITIES_PDF_PATH = withExternalMediaUrl(
  'assets/aistudio/REPORTE_DIARIO_DE_ACTIVIDADES__c2ce25a9.pdf'
);

export const OFFICIAL_DAILY_ACTIVITIES_2026_12_10_PDF_PATH = withExternalMediaUrl(
  'assets/aistudio/REPORTE_DIARIO_ACTIVIDADES_10_12_2026__1__2287e739.pdf'
);

const imageDataUrlCache = new Map<string, string>();

function readBlobAsDataUrl(blob: Blob): Promise<string | null> {
  return new Promise<string | null>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

function loadImageElementAsDataUrl(src: string): Promise<string | null> {
  if (typeof Image === 'undefined' || typeof document === 'undefined') return Promise.resolve(null);
  return new Promise<string | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          resolve(null);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function resolveImageSourceToDataUrl(src: string): Promise<string | null> {
  if (!src) return null;
  const normalizedSrc = normalizeAssetMediaUrl(src);
  if (!normalizedSrc) return null;
  if (normalizedSrc.startsWith('data:')) {
    return normalizedSrc.startsWith('data:image/') ? normalizedSrc : null;
  }
  const cached = imageDataUrlCache.get(normalizedSrc);
  if (cached) return cached;

  const tryFetch = async (init?: RequestInit): Promise<string | null> => {
    try {
      const res = await fetch(normalizedSrc, init);
      if (!res.ok) return null;
      const blob = await res.blob();
      if (!blob.type.startsWith('image/')) return null;
      const dataUrl = await readBlobAsDataUrl(blob);
      return dataUrl && dataUrl.startsWith('data:image/') ? dataUrl : null;
    } catch {
      return null;
    }
  };

  let dataUrl =
    (await tryFetch({ credentials: 'same-origin' })) ??
    (await tryFetch({ cache: 'reload', credentials: 'same-origin' }));

  if (!dataUrl) {
    dataUrl = await loadImageElementAsDataUrl(normalizedSrc);
  }

  if (dataUrl && dataUrl.startsWith('data:image/')) {
    imageDataUrlCache.set(normalizedSrc, dataUrl);
    return dataUrl;
  }
  return null;
}

export interface CorrectiveActivityItem {
  item: string;
  activity: string;
  description: string;
  statusLabel: string;
  progressPct: number | null; // null for continuous operational systems like Ventilación Forzada
}

export interface ChronologicalDailyActivityRow {
  id: string;
  timeRange: string;
  frontEquipment: string;
  description: string;
  statusAdvance: string;
  statusTone?: 'ok' | 'progress' | 'alert';
}

export interface DailyKpiHighlightCard {
  value: string;
  title: string;
  subtitle: string;
  tone?: 'alert' | 'ok' | 'neutral';
}

export interface TechnicalInventoryRow {
  item: string;
  component: string;
  specification: string;
  conditionAction: string;
}

export interface TechnicalInventorySection {
  title: string;
  headers?: [string, string, string, string];
  rows: TechnicalInventoryRow[];
}

export interface SludgeMovementRow {
  concept: string;
  volumeM3: number;
  percentagePct: number;
  destination: string;
  kind: 'extracted' | 'disposed' | 'remaining' | 'other';
}

export interface CorrectiveFieldEvidence {
  front: string;
  observedActivity: string;
  sihoConditions: string;
  recordDateLabel: string;
  caption: string;
}

export interface CorrectivePhotoWitness {
  id: string;
  title: string;
  description: string;
  location: string;
  capturedAt: string;
  otCode?: string;
  dataUrl: string;
  width?: number;
  height?: number;
}

export interface CorrectiveMaintenanceReportRecord {
  id: string;
  code: string;
  revision: string;
  dateYmd: string;
  dateLabel: string;
  executionDateLong: string;
  asset: string;
  contractor: string;
  activityMain: string;
  technicalResidency: string;
  managementCoord: string;
  plannerCoord?: string;
  objective: string;
  // Official Daily Activity Report Format fields
  useOfficialDailyFormat?: boolean;
  reportTitle?: string;
  activeFrontsLabel?: string;
  installationArea?: string;
  planningSihoLabel?: string;
  weatherCondition?: string;
  keyProgressLabel?: string;
  keyProgressValue?: string;
  operationalSynthesis?: string;
  kpiHighlights?: DailyKpiHighlightCard[];
  chronologicalActivities?: ChronologicalDailyActivityRow[];
  environmentalContinuityNote?: string;
  technicalInventory?: TechnicalInventorySection;
  includeApprovalSignatures?: boolean;
  referencePdfPath?: string;
  // Legacy / Sludge fields
  activities: CorrectiveActivityItem[];
  sludgeMovements: SludgeMovementRow[];
  fieldEvidence: CorrectiveFieldEvidence;
  linkedOtCodes?: string[];
  photoWitnesses?: CorrectivePhotoWitness[];
  videoWitnesses?: CorrectiveVideoWitness[];
  pdfPath?: string;
  pdfFilename?: string;
  pdfDataUrl?: string;
  isOfficialSeed?: boolean;
  seedVersion?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CorrectiveVideoWitness {
  id: string;
  title: string;
  description: string;
  location: string;
  capturedAt: string;
  fileUrl: string;
}

const REPORT_2026_12_10_PHOTOS: CorrectivePhotoWitness[] = [
  { id: 'rep-20261210-f01', title: 'Logística y Seguridad Vial (T23-01)', location: 'Logística y Seguridad Vial (T23-01)', description: 'Personal con EPP completo verificando conos viales, barreras de seguridad y termos en camión de plataforma junto al tanque.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_01.jpg'), width: 214, height: 380 },
  { id: 'rep-20261210-f02', title: 'Remoción Mecánica Fibra de Vidrio (T23-01)', location: 'Remoción Mecánica Fibra de Vidrio (T23-01)', description: 'Detalle del picado y escarificación mecánica del revestimiento de fibra de vidrio en el fondo interno del Tanque T23-01.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_02.jpg'), width: 214, height: 380 },
  { id: 'rep-20261210-f03', title: 'Cuadrilla en Fondo Interno (T23-01)', location: 'Cuadrilla en Fondo Interno (T23-01)', description: 'Operarios con braga ignífuga, casco y mascarilla ejecutando remoción alrededor de columnas internas bajo iluminación artificial.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_03.jpg'), width: 214, height: 380 },
  { id: 'rep-20261210-f04', title: 'Avance de Escarificación en Piso (T23-01)', location: 'Avance de Escarificación en Piso (T23-01)', description: 'Vista del área de trabajo iluminada con reflectores y extracción forzada durante el picado continuo de fibra de vidrio.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_04.jpg'), width: 214, height: 380 },
  { id: 'rep-20261210-f05', title: 'Limpieza Perimetral y Recolección (T23-01)', location: 'Limpieza Perimetral y Recolección (T23-01)', description: 'Operarios recolectando residuos escarificados en tobos junto a la envolvente interna y tubería del Tanque T23-01.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_05.jpg'), width: 214, height: 380 },
  { id: 'rep-20261210-f06', title: 'Patio de Unidades (Flota Vacuum)', location: 'Patio de Unidades (Flota Vacuum)', description: 'Vista general de unidades cisterna vacuum roja/plata y batea naranja durante jornada de limpieza con personal en traje Tyvek.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_06.jpg'), width: 507, height: 380 },
  { id: 'rep-20261210-f07', title: 'Identificación Unidad Vacuum (RACDA)', location: 'Identificación Unidad Vacuum (RACDA)', description: 'Cisterna vacuum de Inversora La Experta B.G., C.A. (RIF J-410856882, RACDA N° 03-04-RTMDP-2025-12949) tras lavado a presión.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_07.jpg'), width: 520, height: 293 },
  { id: 'rep-20261210-f08', title: 'Batea Naranja Placa A94CT1D', location: 'Batea Naranja Placa A94CT1D', description: 'Vista trasera de unidad batea con registro RACDA N° 03-04-RTMDP-2025-12949, placas A94CT1D y señalización vial reglamentaria.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_08.jpg'), width: 507, height: 380 },
  { id: 'rep-20261210-f09', title: 'Interior de Tolva (Antes de Limpieza)', location: 'Interior de Tolva (Antes de Limpieza)', description: 'Inspección interna de la batea evidenciando acumulación de residuos sólidos y sedimentos adheridos previo al saneamiento.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_09.jpg'), width: 285, height: 380 },
  { id: 'rep-20261210-f10', title: 'Remoción Manual de Sedimentos en Tolva', location: 'Remoción Manual de Sedimentos en Tolva', description: 'Extracción y rascado manual con pala de residuos sólidos acumulados en el piso interno de la batea A94CT1D.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_10.jpg'), width: 285, height: 380 },
  { id: 'rep-20261210-f11', title: 'Lavado y Fregado Externo (Tyvek)', location: 'Lavado y Fregado Externo (Tyvek)', description: 'Operario equipado con traje Tyvek aplicando solución desengrasante y cepillado manual sobre paneles laterales de la batea.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_11.jpg'), width: 507, height: 380 },
  { id: 'rep-20261210-f12', title: 'Enjuague a Presión en Batea A94CT1D', location: 'Enjuague a Presión en Batea A94CT1D', description: 'Drenaje y enjuague externo de compuertas laterales, bastidor y tren de rodaje de la batea naranja.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_12.jpg'), width: 520, height: 293 },
  { id: 'rep-20261210-f13', title: 'Inspección Tren Trasero Batea A94CT1D', location: 'Inspección Tren Trasero Batea A94CT1D', description: 'Verificación de limpieza en ejes, neumáticos, guardabarros y mecanismo de cierre de compuerta trasera de la batea.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_13.jpg'), width: 507, height: 380 },
  { id: 'rep-20261210-f14', title: 'Señalización NFPA y RACDA en Batea', location: 'Señalización NFPA y RACDA en Batea', description: 'Verificación de rombo de seguridad NFPA (1-1-0-9) y marcaje RACDA tras culminar el lavado externo de la unidad.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_14.jpg'), width: 507, height: 380 },
  { id: 'rep-20261210-f15', title: 'Descontaminación Unidad Vacuum Negra', location: 'Descontaminación Unidad Vacuum Negra', description: 'Cuadrilla de tres operarios con trajes Tyvek y guantes químicos realizando limpieza en compuerta trasera y mangueras.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_15.jpg'), width: 507, height: 380 },
  { id: 'rep-20261210-f16', title: 'Lavado Superior Unidad Vacuum Negra', location: 'Lavado Superior Unidad Vacuum Negra', description: 'Operario con traje Tyvek inspeccionando y lavando válvulas superiores y conexiones de carga desde plataforma trasera.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_16.jpg'), width: 507, height: 380 },
  { id: 'rep-20261210-f17', title: 'Tanque T23-04 (Vista General Exterior)', location: 'Tanque T23-04 (Vista General Exterior)', description: 'Identificación exterior del Tanque T-23-04, escalera helicoidal de acceso, plataforma superior y boca de visita inferior.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_17.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f18', title: 'Línea Vertical y Unión Bridada (T23-04)', location: 'Línea Vertical y Unión Bridada (T23-04)', description: 'Tubería vertical naranja adosada a la envolvente del Tanque T23-04 con soporte, unión bridada y codos de 90° en la base.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_18.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f19', title: 'Cajetín y Línea Galvanizada Auxiliar', location: 'Cajetín y Línea Galvanizada Auxiliar', description: 'Cajetín metálico con oxidación interna, tubería galvanizada roscada con codo de 90° y acople hacia válvula bridada.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_19.jpg'), width: 520, height: 234 },
  { id: 'rep-20261210-f20', title: 'Válvula Compuerta OS&Y Auxiliar', location: 'Válvula Compuerta OS&Y Auxiliar', description: 'Válvula de compuerta vástago saliente (OS&Y) con volante metálico en línea galvanizada auxiliar; corrosión en vástago.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_20.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f21', title: 'Vista Superior Válvula OS&Y Roscada', location: 'Vista Superior Válvula OS&Y Roscada', description: 'Inspección superior de válvula de compuerta roscada evidenciando oxidación en bonete, pernos y volante de maniobra.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_21.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f22', title: 'Válvula Compuerta MAP ANACO con Cadena', location: 'Válvula Compuerta MAP ANACO con Cadena', description: 'Válvula de compuerta bridada marca MAP ANACO con operador de cadena; signos de oxidación en bonete y espárragos.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_22.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f23', title: 'Válvula de Bola Bridada en Boquilla', location: 'Válvula de Bola Bridada en Boquilla', description: 'Válvula esférica bridada con palanca acoplada a boquilla inferior del Tanque T23-04 con placa de refuerzo.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_23.jpg'), width: 520, height: 234 },
  { id: 'rep-20261210-f24', title: 'Marcaje Fundición Válvula ACV (DN 150)', location: 'Marcaje Fundición Válvula ACV (DN 150)', description: 'Detalle de cuerpo fundido indicando marca ACV, material acero al carbono WCB y diámetro nominal DN 150 (6").', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_24.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f25', title: 'Especificación Clase 150 WCB (Válvula Bola)', location: 'Especificación Clase 150 WCB (Válvula Bola)', description: 'Detalle lateral de fundición confirmando rating Clase 150 (ANSI 150#) y aleación WCB en válvula de boquilla.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_25.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f26', title: "Boquilla Drenaje 'AGUA TECHO' (T23-04)", location: "Boquilla Drenaje 'AGUA TECHO' (T23-04)", description: 'Válvula de bola bridada Clase 150 en descarga libre de drenaje de agua de techo hacia canaleta perimetral.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_26.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f27', title: 'Válvula Compuerta 20" y Bypass (Entrada)', location: 'Válvula Compuerta 20" y Bypass (Entrada)', description: 'Válvula principal bridada ACV VEN 20" Clase 150 WCB bajo plataforma metálica con circuito bypass galvanizado.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_27.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f28', title: 'Detalle Circuito Bypass y Válvulas OS&Y', location: 'Detalle Circuito Bypass y Válvulas OS&Y', description: 'Válvulas de compuerta auxiliares vástago saliente y uniones universales en línea de igualación de presiones.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_28.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f29', title: 'Línea de Entrada Principal (T23-04)', location: 'Línea de Entrada Principal (T23-04)', description: 'Vista frontal de acometida principal de entrada con válvula de compuerta OS&Y de gran diámetro y arreglos auxiliares.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_29.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f30', title: 'Línea de Salida Principal (T23-04)', location: 'Línea de Salida Principal (T23-04)', description: 'Vista general de línea de salida con válvula de compuerta bridada ACV VEN 14" Clase 150 y sistema de bypass.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_30.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f31', title: 'Identificación Fundición Válvula 20" (H69)', location: 'Identificación Fundición Válvula 20" (H69)', description: 'Detalle en relieve del cuerpo de válvula principal: diámetro 20", Clase 150, material WCB, fabricante ACV VEN, serie H69.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_31.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f32', title: 'Identificación Fundición Válvula 14" (F02)', location: 'Identificación Fundición Válvula 14" (F02)', description: 'Detalle de válvula de salida: diámetro 14", Clase 150, WCB, ACV VEN (F02) con desprendimiento de pintura y oxidación.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_32.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f33', title: 'Sistema de Puesta a Tierra Desconectado', location: 'Sistema de Puesta a Tierra Desconectado', description: 'Conductor de cobre de puesta a tierra desprendido de su punto de conexión en la envolvente inferior del tanque.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_33.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f34', title: 'Boca de Visita (Manhole N° 1 - T23-04)', location: 'Boca de Visita (Manhole N° 1 - T23-04)', description: 'Inspección de tapa ciega de boca de visita inferior con 24 espárragos y asas; oxidación localizada en tuercas.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_34.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f35', title: 'Boca de Visita (Manhole N° 2 - T23-04)', location: 'Boca de Visita (Manhole N° 2 - T23-04)', description: 'Inspección de segunda boca de visita inferior con placa de refuerzo; corrosión en espárragos superiores y pintura.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_35.jpg'), width: 171, height: 380 },
  { id: 'rep-20261210-f36', title: 'Detalle Lateral Brida y Empacadura Manhole', location: 'Detalle Lateral Brida y Empacadura Manhole', description: 'Verificación de luz entre caras de brida, estado de empacadura y corrosión en tuercas de cierre de boca de visita.', capturedAt: '10/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-10/foto_36.jpg'), width: 171, height: 380 },
];

const REPORT_2026_12_11_PHOTOS: CorrectivePhotoWitness[] = [
  { id: 'rep-20261211-f01', title: 'Charla Interna SIHO en Galpón (Post-Sismo 4.9)', location: 'Área de Galpón / SIHO', description: 'Formación matutina del personal operativo con bragas ignífugas y cascos dentro del galpón techado bajo piso húmedo por lluvias, recibiendo inducción sobre actuación ante movimientos sísmicos.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_01.jpg'), width: 570, height: 760 },
  { id: 'rep-20261211-f02', title: 'Conversatorio SIHO y Registro en Sitio', location: 'Área de Galpón / SIHO', description: 'Supervisor SIHO (Juan Álvarez) dirigiendo análisis de riesgos y medidas preventivas mientras el personal asienta sus firmas en los formatos diarios de seguridad.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_02.jpg'), width: 572, height: 760 },
  { id: 'rep-20261211-f03', title: 'Capacitación SIHO en Patio de Tanques (Bajo Toldo)', location: 'Patio de Tanques (Toldo SIHO)', description: 'Inducción grupal de seguridad y salud laboral en área operativa sobre protocolos ante sismos y trabajos en altura junto al talud del dique de contención.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_03.jpg'), width: 760, height: 570 },
  { id: 'rep-20261211-f04', title: 'Conversatorio Técnico: Trabajos en Altura', location: 'Patio de Tanques (Toldo SIHO)', description: 'Instrucción presencial sobre procedimientos seguros para trabajos en altura, uso de sistemas contra caídas y prevención de incidentes en planta.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_04.jpg'), width: 760, height: 570 },
  { id: 'rep-20261211-f05', title: 'Verificación de EPP para Trabajos en Altura', location: 'Patio Operativo / Galpón', description: 'Operario equipado con arnés de cuerpo completo, casco de seguridad, lentes, protección auditiva y respirador doble filtro previo al inicio de actividades.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_05.jpg'), width: 570, height: 760 },
  { id: 'rep-20261211-f06', title: 'Control Médico Preventivo y Evaluación Anexo C', location: 'Estación SIHO / Galpón', description: 'Monitoreo preventivo de tensión arterial con tensiómetro digital y recopilación de datos y firmas de campo para la Evaluación de Desempeño Anexo C.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_06.jpg'), width: 572, height: 760 },
  { id: 'rep-20261211-f07', title: 'Formalización de Planillas SIHO y Permisología', location: 'Estación SIHO / Galpón', description: 'Revisión y firma de formatos de control diario, verificación de credenciales y soporte documental de seguridad industrial.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_07.jpg'), width: 572, height: 760 },
  { id: 'rep-20261211-f08', title: 'Continuidad Remoción de Fibra (Tanque T23-01)', location: 'Interior Tanque T23-01', description: 'Operario con braga ignífuga y cintas reflectivas ejecutando desprendimiento y limpieza de revestimiento de fibra de vidrio en pared/piso interno del T23-01.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_08.jpg'), width: 428, height: 760 },
  { id: 'rep-20261211-f09', title: 'Barrido y Recolección Interna (Tanque T23-01)', location: 'Interior Tanque T23-01', description: 'Operario con casco, mascarilla y reflector en el fondo interno realizando barrido y acopio de residuos sueltos de fibra de vidrio durante ventana climática.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_09.jpg'), width: 428, height: 760 },
  { id: 'rep-20261211-f10', title: 'Condición Climática Lluviosa en Patio de Tanques', location: 'Vialidad y Diques de Tanques', description: 'Acumulación de agua de lluvia en vialidad interna frente a diques y tanques de planta, originando las pausas preventivas de seguridad (09:55 a. m. y 02:08 - 02:53 p. m.).', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_10.jpg'), width: 428, height: 760 },
  { id: 'rep-20261211-f11', title: 'Unidad Supervacuum — Ciclones y Cabina', location: 'Patio de Unidades', description: 'Vista lateral delantera de la unidad Supervacuum de Inversora La Experta B.G., C.A. (RIF J-410856882) tras jornada de limpieza en patio.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_11.jpg'), width: 640, height: 360 },
  { id: 'rep-20261211-f12', title: 'Compuerta Trasera y Rombo NFPA del Supervacuum', location: 'Patio de Unidades', description: 'Detalle posterior tras lavado completo de la parte trasera de la unidad Supervacuum, mostrando boquilla de descarga, cierres y rombo NFPA Clase 3 limpios.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_12.jpg'), width: 640, height: 360 },
  { id: 'rep-20261211-f13', title: 'Vista Lateral/Posterior Supervacuum (Placa A89ED9D)', location: 'Patio de Unidades', description: 'Panorámica del cuerpo cisterna, tuberías laterales, tren trasero y placa A89ED9D luego de culminar la descontaminación bajo lluvia recurrente.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_13.jpg'), width: 640, height: 360 },
  { id: 'rep-20261211-f14', title: 'Entrega de Reconocimiento al Trabajador del Mes', location: 'Patio de Tanques (Toldo SIHO)', description: 'Acto formal ante la cuadrilla de planta donde se hace entrega del certificado de reconocimiento como Trabajador del Mes al Sr. José Subero.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_14.jpg'), width: 760, height: 570 },
  { id: 'rep-20261211-f15', title: 'Trabajador del Mes: Sr. José Subero', location: 'Patio de Tanques (Toldo SIHO)', description: 'Registro oficial del Sr. José Subero portando su certificado «Trabajador del Mes — Inversora La Experta B.G., C.A.» en reconocimiento a su desempeño.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_15.jpg'), width: 572, height: 760 },
  { id: 'rep-20261211-f16', title: 'Camión Plataforma Dongfeng (Placa A91BH1R)', location: 'Patio de Unidades', description: 'Vista frontal de la unidad Dongfeng placa A91BH1R con rotulación corporativa (RIF J-410856882, RACDA N° 03-04-RTMDP-2025-12949) en área de lavado.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_16.jpg'), width: 570, height: 760 },
  { id: 'rep-20261211-f17', title: 'Lavado a Presión Cabina y Puerta (A91BH1R)', location: 'Patio de Unidades', description: 'Operario aplicando hidrolavadora sobre lateral izquierdo, guardabarro y puerta rotulada con registro RACDA del camión plataforma Dongfeng.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_17.jpg'), width: 570, height: 760 },
  { id: 'rep-20261211-f18', title: 'Limpieza Lateral de Plataforma con Hidrolavadora', location: 'Patio de Unidades', description: 'Cuadrilla ejecutando lavado a presión en bastidor lateral, barandas negras y zona inferior de la unidad Dongfeng placa A91BH1R.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_18.jpg'), width: 570, height: 760 },
  { id: 'rep-20261211-f19', title: 'Cepillado con Detergente en Piso de Plataforma', location: 'Patio de Unidades', description: 'Operario fregando con cepillo y solución desengrasante la lámina estriada y barandas internas de la plataforma del camión Dongfeng.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_19.jpg'), width: 570, height: 760 },
  { id: 'rep-20261211-f20', title: 'Lavado de Tanque de Combustible y Lateral (A91BH1R)', location: 'Patio de Unidades', description: 'Descontaminación y enjuague de costado derecho, tanque de combustible y defensas laterales con señalización reflectiva.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_20.jpg'), width: 570, height: 760 },
  { id: 'rep-20261211-f21', title: 'Limpieza Posterior y Tren Trasero (A91BH1R)', location: 'Patio de Unidades', description: 'Verificación de lavado en compuerta trasera, luces reglamentarias, guardabarro ORINOCO y neumáticos traseros del camión Dongfeng.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_21.jpg'), width: 570, height: 760 },
  { id: 'rep-20261211-f22', title: 'Acondicionamiento de Cabina y Tren Delantero', location: 'Patio de Unidades', description: 'Culminación de limpieza interior de cabina, estribos y rueda delantera derecha de la unidad Dongfeng plataforma A91BH1R.', capturedAt: '11/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-11/foto_22.jpg'), width: 570, height: 760 },
];

const REPORT_2026_12_14_PHOTOS: CorrectivePhotoWitness[] = [
  { id: 'rep-20261214-f01', title: 'Barrido y Recolección Interna (Tanque T23-01)', location: 'Interior Tanque T23-01', description: 'Cuadrilla de operarios con bragas ignífugas reflectivas, cascos, protección auditiva y mascarillas ejecutando barrido y acopio de fibra de vidrio escarificada en el piso interno del Tanque T23-01.', capturedAt: '14/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-14/foto_01.jpg'), width: 720, height: 1280 },
  { id: 'rep-20261214-f02', title: 'Escarificación Mecánica Alrededor de Columnas (T23-01)', location: 'Interior Tanque T23-01', description: 'Operarios con rotomartillos eléctricos ejecutando picado y desprendimiento de revestimiento de fibra de vidrio junto a columnas internas mientras se barre y recolecta el material residual.', capturedAt: '14/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-14/foto_02.jpg'), width: 720, height: 1280 },
  { id: 'rep-20261214-f03', title: 'Saneamiento de Fondo y Área Perimetral (T23-01)', location: 'Interior Tanque T23-01', description: 'Continuidad de limpieza y raspado mecánico sobre láminas del fondo del Tanque T23-01 bajo iluminación artificial y ventilación forzada continua.', capturedAt: '14/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-14/foto_03.jpg'), width: 720, height: 1280 },
  { id: 'rep-20261214-f04', title: 'Lavado Integral Superior en Unidad Cisterna Azul', location: 'Patio de Unidades (Cisterna Azul)', description: 'Dos operarios sobre la parte superior de la unidad cisterna azul realizando cepillado y lavado a presión con hidrolavadora bajo supervisión en patio, como parte del mantenimiento preventivo de flota.', capturedAt: '14/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-14/foto_04.jpg'), width: 640, height: 360 },
  { id: 'rep-20261214-f05', title: 'Cepillado de Escotillas y Enjuague de Cisterna Azul', location: 'Patio de Unidades (Cisterna Azul)', description: 'Limpieza manual con cepillo en bocas de carga y lomo del tanque azul asistida desde tierra con lanza a presión junto a la unidad Vacuum Mack placa A89ED9P.', capturedAt: '14/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-14/foto_05.jpg'), width: 640, height: 360 },
  { id: 'rep-20261214-f06', title: 'Mantenimiento Preventivo Simultáneo de Flota', location: 'Patio de Unidades', description: 'Operación coordinada de lavado integral entre la unidad cisterna azul y la unidad Vacuum Mack (placa A89ED9P): motor, chasis, tanque y accesos.', capturedAt: '14/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-14/foto_06.jpg'), width: 760, height: 570 },
  { id: 'rep-20261214-f07', title: 'Limpieza Interna Profunda de Cabina (Unidad Mack)', location: 'Patio de Unidades (Cabina Mack)', description: 'Lavado y desengrasado integral de la parte interna de la cabina de unidad Mack Canada Inc.: tablero de instrumentos, cubierta de motor, estribos y piso.', capturedAt: '14/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-14/foto_07.jpg'), width: 750, height: 1000 },
  { id: 'rep-20261214-f08', title: 'Lavado Exterior de Cabina Vacuum Mack (Placa A89ED9P)', location: 'Patio de Unidades (Mack A89ED9P)', description: 'Operario enjabonando y limpiando capó, parabrisas y puerta rotulada de Inversora La Experta B.G., C.A. (RIF J-410856882) de la unidad Vacuum placa A89ED9P.', capturedAt: '14/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-14/foto_08.jpg'), width: 750, height: 1000 },
  { id: 'rep-20261214-f09', title: 'Control Posterior Vacuum A89ED9P y Acopio en Big-Bags', location: 'Patio de Unidades / Ambiente', description: 'Vista posterior de unidad Vacuum negra placa A89ED9P con señalización UN Clase 3 y Big-Bags blancos con eslingas naranjas dispuestos con residuos sólidos acopiados.', capturedAt: '14/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-14/foto_09.jpg'), width: 750, height: 1000 },
  { id: 'rep-20261214-f10', title: 'Detalle de Big-Bags (Super-Sacos) de Sedimentos Recuperados', location: 'Patio de Unidades / Ambiente', description: 'Inspección cercana de múltiples Big-Bags llenos de sedimentos/residuos sólidos recuperados detrás de la unidad Vacuum placa A89ED9P para gestión ambiental.', capturedAt: '14/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-14/foto_10.jpg'), width: 750, height: 1000 },
];

const REPORT_2026_12_15_PHOTOS: CorrectivePhotoWitness[] = [
  { id: 'rep-20261215-f01', title: 'Frente de Remoción de Fibra T23-01 (04:08 p. m.)', location: 'Interior Tanque T23-01', description: 'Registro de avance vespertino (04:08 p. m.) en el fondo interno del Tanque T23-01 entre columnas metálicas bajo iluminación artificial (reflector). Se aprecia corte limpio entre la cuadrícula de fibra de vidrio remanente (primer plano inferior izquierdo) y las láminas despejadas, montículo de residuo al centro, dos tobos plásticos al fondo y herramienta eléctrica con cable a la izquierda.', capturedAt: '15/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-15/foto_01.jpg'), width: 607, height: 1080 },
  { id: 'rep-20261215-f02', title: 'Inspección y Acopio de Fibra en Fondo T23-01 (04:08 p. m.)', location: 'Interior Tanque T23-01', description: 'Registro vespertino (04:08 p. m.): operario equipado con braga ignífuga reflectiva y casco blanco inspeccionando el fondo metálico despejado junto a columnas de soporte internas. Se observa montículo de fibra de vidrio escarificada apilada para recolección y reflector al fondo izquierdo.', capturedAt: '15/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-15/foto_02.jpg'), width: 607, height: 1080 },
  { id: 'rep-20261215-f03', title: 'Diagrama Base de Progreso T23-01 (09:34 a. m.)', location: 'Control Gráfico de Obra (T23-01)', description: 'Esquema circular de medidas aproximadas remitido a las 09:34 a. m. (Ø = 33,528 m): laterales verdes «LISTO (COMPLETADO)», franja central de 14 m de ancho y borde sur naranja «EN PROCESO» de 3 m (42,0 m² nominales / ~35,0 m² netos descontando la curvatura del arco).', capturedAt: '15/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-15/foto_03.jpg'), width: 1080, height: 1428 },
  { id: 'rep-20261215-f04', title: 'Diagrama Actualizado — Avance de Hoy (05:52 p. m.)', location: 'Control Gráfico de Obra (T23-01)', description: 'Esquema circular de cierre remitido a las 05:52 p. m. como «Avance de hoy» del 15/12/2026 (medidas aproximadas, Ø = 33,528 m): franja central de 14 m dividida en 7,0 m + 7,0 m con bloque sur amarillo escalonado de 4,0 m (izquierda) y 3,0 m (derecha), escalón de 1,0 m (49,0 m² nominales / ~42,0 m² netos por arco; +7,0 m² vs. franja base de 3 m). Nota: el gráfico conserva la etiqueta interna «LISTO (14/12/2026)».', capturedAt: '15/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-15/foto_04.jpg'), width: 1080, height: 1423 },
  { id: 'rep-20261215-f05', title: 'Unidades Posicionadas en Patio — Vista Frontal (11:30 a. m.)', location: 'Patio de Unidades (Flota)', description: 'Reporte matutino de posicionamiento de flota (11:30 a. m.): vista frontal vertical de tres unidades limpias y alineadas sobre patio desmalezado bajo cielo parcialmente nublado (camión cisterna blanco/azul, chuto Dongfeng placa A45AW2R, chuto JAC K5 placa A75ER1P y remolque lateral naranja).', capturedAt: '15/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-15/foto_07.jpg'), width: 720, height: 1280 },
  { id: 'rep-20261215-f06', title: 'Detalle de Flota — A45AW2R y A75ER1P (11:30 a. m.)', location: 'Patio de Unidades (Flota)', description: 'Vista oblicua remitida a las 11:30 a. m.: camión cisterna blanco/azul al fondo, chuto Dongfeng blanco placa A45AW2R con puerta rotulada (Inversora La Experta B.G., C.A. · RIF J-410856882 · RACDA N° 03-04-RTMDP-2025-12949) y chuto JAC K5 blanco placa A75ER1P en primer plano.', capturedAt: '15/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-15/foto_06.jpg'), width: 720, height: 1280 },
  { id: 'rep-20261215-f07', title: 'Confirmación Vespertina de Flota en Patio (04:10 p. m.)', location: 'Patio de Unidades (Flota)', description: 'Vista frontal horizontal remitida a las 04:10 p. m. confirmando cómo quedaron posicionadas las unidades al cierre de la tarde: camión cisterna blanco/azul (izquierda), chuto Dongfeng blanco placa A45AW2R (centro) y chuto JAC K5 blanco placa A75ER1P (derecha), con remolque naranja lateral y unidades en segunda fila.', capturedAt: '15/12/2026', dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-15/foto_05.jpg'), width: 1000, height: 750 },
];

const REPORT_2026_12_16_PHOTOS: CorrectivePhotoWitness[] = [
  {
    id: 'rep-20261216-f01',
    title: 'Remoción de Fibra con Palas Anchas (T23-01)',
    location: 'Interior Tanque T23-01',
    description:
      'Operarios con rotomartillos y sistema de palas anchas ejecutando el desprendimiento del revestimiento de fibra de vidrio hasta el acero en el fondo interno del Tanque T23-01.',
    capturedAt: '16/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-16/foto_01.jpg'),
    width: 1080,
    height: 607,
  },
  {
    id: 'rep-20261216-f02',
    title: 'Avance de Escarificación entre Columnas (T23-01)',
    location: 'Interior Tanque T23-01',
    description:
      'Cuadrilla laborando bajo iluminación artificial entre columnas metálicas de soporte; se aprecia la franja despejada junto a la cuadrícula remanente de fibra de vidrio.',
    capturedAt: '16/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-16/foto_02.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261216-f03',
    title: 'Cuadrilla en Fondo Interno (T23-01)',
    location: 'Interior Tanque T23-01',
    description:
      'Cinco operarios equipados con bragas reflectivas y cascos de seguridad ejecutando remoción continua de fibra de vidrio entre columnas internas bajo reflectores.',
    capturedAt: '16/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-16/foto_03.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261216-f04',
    title: 'Monitoreo Atmosférico 4 Gases — UNI-T UT334E+',
    location: 'SIHO · Detector 4 Gases (T23-01)',
    description:
      'Verificación de atmósfera en espacio confinado con detector portátil 4 en 1 UNI-T UT334E+: EX 0% LEL, O2 20,9% VOL, H2S 0 PPM y CO 0 PPM, dentro de parámetros seguros.',
    capturedAt: '16/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-16/foto_04.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261216-f05',
    title: 'Acopio Exterior de Big-Bags de Fibra (T23-01)',
    location: 'Exterior Tanque T23-01',
    description:
      'Acopio ordenado de 9 Big-Bags llenos de fibra de vidrio removida junto a la boca de visita del Tanque T23-01, en zona señalizada como INFLAMABLE y con extintor portátil en sitio.',
    capturedAt: '16/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-16/foto_05.jpg'),
    width: 1600,
    height: 859,
  },
  {
    id: 'rep-20261216-f06',
    title: 'Escarificación en Paralelo con Rotomartillos (T23-01)',
    location: 'Interior Tanque T23-01',
    description:
      'Cuatro operarios alineados ejecutando escarificación paralela de fibra de vidrio con rotomartillos eléctricos bajo reflectores sobre las láminas del fondo del Tanque T23-01.',
    capturedAt: '16/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-16/foto_06.jpg'),
    width: 1080,
    height: 607,
  },
  {
    id: 'rep-20261216-f07',
    title: 'Vista General de Remoción y Barrido (T23-01)',
    location: 'Interior Tanque T23-01',
    description:
      'Panorámica interna con cinco a seis operarios escarificando, barriendo y recolectando fibra de vidrio entre columnas, evidenciando el avance sobre la cuadrícula remanente.',
    capturedAt: '16/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-16/foto_07.jpg'),
    width: 1080,
    height: 607,
  },
  {
    id: 'rep-20261216-f08',
    title: 'Diagrama de Avance de Remoción de Fibra (~80,0%)',
    location: 'Control Gráfico de Obra (T23-01)',
    description:
      'Avance aproximado del Tanque T23-01: ~80,0% acumulado (706,12 / 882,89 m²; 20,0% pendiente) y 9 Big-Bags llenos.',
    capturedAt: '16/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-16/foto_08.jpg'),
    width: 864,
    height: 1080,
  },
  {
    id: 'rep-20261216-f09',
    title: 'Ingreso a Taller — Generador CAT 12,5 kVA',
    location: 'Taller · Generador CAT 12,5 kVA',
    description:
      'Traslado en camión de estacas de la planta generadora diésel Caterpillar Pro CAT 12,5 kVA hacia el taller para diagnóstico técnico y mantenimiento correctivo.',
    capturedAt: '16/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-16/foto_09.jpg'),
    width: 1200,
    height: 1600,
  },
  {
    id: 'rep-20261216-f10',
    title: 'Diagnóstico y Desarme de Generador CAT 12,5 kVA',
    location: 'Taller · Generador CAT 12,5 kVA',
    description:
      'Inspección mecánica y desarme de la planta generadora diésel Caterpillar 12,5 kVA por personal técnico especialista para evaluación de fallas y ajuste.',
    capturedAt: '16/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-16/foto_10.jpg'),
    width: 900,
    height: 1600,
  },
  {
    id: 'rep-20261216-f11',
    title: 'Reemplazo de Filtro de Aire (CAT 12,5 kVA)',
    location: 'Taller · Generador CAT 12,5 kVA',
    description:
      'Comparativa entre el filtro de aire cilíndrico nuevo (izquierda) y el elemento saturado retirado (derecha), previo al encendido de prueba y ajustes del generador.',
    capturedAt: '16/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-16/foto_11.jpg'),
    width: 1200,
    height: 1600,
  },
  {
    id: 'rep-20261216-f12',
    title: 'Mantenimiento de Toma de Combustible (CAT 12,5 kVA)',
    location: 'Taller · Generador CAT 12,5 kVA',
    description:
      'Desarme de la llave de paso y toma de combustible evidenciando acumulación severa de sedimento y borra oscura, atendida mediante limpieza integral del circuito.',
    capturedAt: '16/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-16/foto_12.jpg'),
    width: 1200,
    height: 1600,
  },
  {
    id: 'rep-20261216-f13',
    title: 'Tamiz de Combustible Limpio — Equipo Operativo',
    location: 'Taller · Generador CAT 12,5 kVA',
    description:
      'Tamiz cilíndrico de malla metálica limpio sobre el tanque diésel previo al rearme final; tras las pruebas de funcionamiento, el generador quedó en condición operativa.',
    capturedAt: '16/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-16/foto_13.jpg'),
    width: 1200,
    height: 1600,
  },
  {
    id: 'rep-20261216-f14',
    title: 'Descarga de Andamios en Galpón Guatire',
    location: 'Galpón Guatire (Logística)',
    description:
      'Descarga de estructuras de andamios y escaleras metálicas desde camión de estacas en el Galpón Guatire, procedentes de Planta Guatire para su resguardo.',
    capturedAt: '16/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-16/foto_14.jpg'),
    width: 1200,
    height: 1600,
  },
  {
    id: 'rep-20261216-f15',
    title: 'Estiba de Andamios y Tablones en Galpón',
    location: 'Galpón Guatire (Resguardo)',
    description:
      'Material clasificado y estibado en galpón: 80 tubos cilíndricos largos (izquierda), 20 parales verticales (centro) y 40 tablones metálicos (derecha).',
    capturedAt: '16/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-16/foto_15.jpg'),
    width: 1599,
    height: 1200,
  },
  {
    id: 'rep-20261216-f16',
    title: 'Ruedas Giratorias y Equipos en Galpón',
    location: 'Galpón Guatire (Resguardo)',
    description:
      'Cuatro ruedas giratorias industriales con husillo apiladas junto a extractores/ventiladores eléctricos axiales resguardados en el Galpón Guatire.',
    capturedAt: '16/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-16/foto_16.jpg'),
    width: 1200,
    height: 1599,
  },
];

const REPORT_2026_12_17_PHOTOS: CorrectivePhotoWitness[] = [
  {
    id: 'rep-20261217-f01',
    title: 'Manhole N° 1 (42 esp.) — Empacadura CNA Nueva',
    location: 'Tanque T23-07 · Envolvente',
    description:
      'Montaje de la tapa del Manhole N° 1 (Ø 30"/36" · 42 espárragos) sobre brida limpia con empacadura verde de fibra comprimida sin asbesto (CNA) nueva.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_01.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261217-f02',
    title: 'Posicionamiento de Tapa Manhole N° 1',
    location: 'Tanque T23-07 · Envolvente',
    description:
      'Alineación de la tapa ciega del Manhole N° 1 con apoyo de palanca de madera previo a la inserción de la tornillería.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_02.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261217-f03',
    title: 'Instalación de 42 Espárragos — Manhole N° 1',
    location: 'Tanque T23-07 · Envolvente',
    description:
      'Colocación y roscado manual de espárragos y tuercas en el Manhole N° 1 previo al ajuste escalonado.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_03.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261217-f04',
    title: 'Drenaje de Fondo Ø 6" — Vista Inicial en Sumidero',
    location: 'Tanque T23-07 · Sumidero Interno',
    description:
      'Medición inicial de la tubería vertical de drenaje de fondo Ø 6" dentro del sumidero circular antes del ajuste de altura.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_04.jpg'),
    width: 432,
    height: 960,
  },
  {
    id: 'rep-20261217-f05',
    title: 'Lectura Inicial Cinta INGCO (~2-1/2" / 63,5 mm)',
    location: 'Tanque T23-07 · Sumidero Interno',
    description:
      'Detalle de la lectura inicial desde el fondo del sumidero hasta el borde inferior del tubo Ø 6", registrando ~2-1/2" (63,5 mm).',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_05.jpg'),
    width: 1280,
    height: 960,
  },
  {
    id: 'rep-20261217-f06',
    title: 'Control de Paralelismo en Brida Ø 6" (SWG)',
    location: 'Tanque T23-07 · Tubería Exterior',
    description:
      'Verificación de luz entre caras y centrado de empacadura espirometálica (anillo amarillo) mediante regla metálica.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_06.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261217-f07',
    title: 'Verificación de Concentricidad en Brida Ø 6"',
    location: 'Tanque T23-07 · Tubería Exterior',
    description:
      'Comprobación de alineación de diámetro exterior y tornillería en unión bridada Ø 6" Clase 150.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_07.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261217-f08',
    title: 'Retorqueo Válvula de Drenaje de Fondo Ø 6"',
    location: 'Tanque T23-07 · Boquilla Drenaje',
    description:
      'Aplicación de torque controlado en la válvula de bola bridada Ø 6" ubicada bajo la identificación "DRENAJE DE FONDO".',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_08.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261217-f09',
    title: 'Inspección y Ajuste Válvula Compuerta Ø 6"',
    location: 'Tanque T23-07 · Línea Exterior',
    description:
      'Revisión y ajuste de brida en válvula de compuerta Ø 6" Clase 150 (OS&Y) junto a la línea auxiliar.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_09.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261217-f10',
    title: 'Paralelismo en Brida Válvula 06A 14367',
    location: 'Tanque T23-07 · Línea Exterior',
    description:
      'Verificación de paralelismo con regla metálica en la unión bridada de la válvula Ø 6" con marcaje de borde 06A 14367.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_10.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261217-f11',
    title: 'Manhole N° 2 (Ø 24") Abierto Previo a Inspección',
    location: 'Tanque T23-07 · Envolvente',
    description:
      'Boca de visita N° 2 (Ø 24" · 22 espárragos) abierta y despejada para el recorrido de inspección conjunta con el Ing. Gustavo Fajardo.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_11.jpg'),
    width: 1080,
    height: 607,
  },
  {
    id: 'rep-20261217-f12',
    title: 'Trazado y Corte en Frío del Drenaje Ø 6"',
    location: 'Tanque T23-07 · Sumidero Interno',
    description:
      'Operario con cinta guía perimetral ejecutando el corte mecánico del tramo inferior de la tubería Ø 6" dentro del sumidero.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_12.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261217-f13',
    title: 'Anillo Metálico Retirado (~3-1/2" / 88,9 mm)',
    location: 'Tanque T23-07 · Sumidero Interno',
    description:
      'Segmento anular de tubería Ø 6" Sch 40 retirado en frío, sin soldadura, sobre el brocal del sumidero.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_13.jpg'),
    width: 810,
    height: 1440,
  },
  {
    id: 'rep-20261217-f14',
    title: 'Verificación Final Exacta: 6,00" (152,4 mm)',
    location: 'Tanque T23-07 · Sumidero Interno',
    description:
      'Confirmación con cinta métrica INGCO de la altura libre final de 6,00" (152,4 mm) desde el fondo del sumidero (h = 1·D).',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_14.jpg'),
    width: 810,
    height: 1440,
  },
  {
    id: 'rep-20261217-f15',
    title: 'Empacadura Verde CNA y Espárrago B7/2H',
    location: 'Tanque T23-07 · Manhole N° 2',
    description:
      'Detalle de asiento uniforme de la empacadura CNA nueva y proyección simétrica de hilos en espárrago B7/2H del Manhole N° 2.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_15.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261217-f16',
    title: 'Montaje y Alineación Final — Manhole N° 2',
    location: 'Tanque T23-07 · Manhole N° 2',
    description:
      'Colocación de la tapa del Manhole N° 2 (Ø 24" · 22 espárragos) tras la aprobación interna del drenaje de fondo.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_16.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261217-f17',
    title: 'Manhole N° 2 Cerrado y Numerado (1 al 22)',
    location: 'Tanque T23-07 · Manhole N° 2',
    description:
      'Tapa ensamblada con numeración secuencial cruzada del 1 al 22 para el apriete escalonado (30%, 60%, 100%) y ronda circular.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_17.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261217-int01',
    title: 'Inspección Interna — Perímetro bajo Techo Flotante',
    location: 'Tanque T23-07 · Interior (Pared–Fondo)',
    description:
      'Registro de inspección interna conjunta previa al cierre junto al Ing. Gustavo Fajardo: zona perimetral bajo el pontón del techo flotante limpia, seca y libre de lodos o residuos.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_18_interior_perimetro.jpg'),
    width: 360,
    height: 640,
  },
  {
    id: 'rep-20261217-int02',
    title: 'Inspección Interna — Fondo y Parches API 653',
    location: 'Tanque T23-07 · Interior (Fondo)',
    description:
      'Vista panorámica del piso del tanque con parches solapados de esquinas redondeadas y cordones de soldadura recubiertos con imprimante epóxico gris, limpios y secos.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_21_interior_parches_fondo.jpg'),
    width: 360,
    height: 640,
  },
  {
    id: 'rep-20261217-int03',
    title: 'Inspección Interna — Pata de Soporte y Placa de Desgaste',
    location: 'Tanque T23-07 · Interior (Techo Flotante)',
    description:
      'Apoyo de pata de soporte del techo flotante sobre placa de desgaste circular junto a parches de fondo pintados en imprimante gris, verificado previo al cierre.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_20_interior_pata_techo.jpg'),
    width: 360,
    height: 640,
  },
  {
    id: 'rep-20261217-int04',
    title: 'Inspección Interna — Sumidero y Codo de Drenaje Ø 6"',
    location: 'Tanque T23-07 · Interior (Sumidero)',
    description:
      'Vista del sumidero circular de drenaje de fondo con el codo interno Ø 6", línea interna soportada al fondo, parches de piso y patas del techo flotante en condición conforme.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_22_interior_sumidero_drenaje.jpg'),
    width: 360,
    height: 640,
  },
  {
    id: 'rep-20261217-int05',
    title: 'Inspección Interna — Vista Longitudinal hacia Manhole',
    location: 'Tanque T23-07 · Interior (Fondo / Boca de Visita)',
    description:
      'Panorámica final a lo largo del fondo limpio y seco hacia la boca de visita abierta, confirmando ausencia total de herramientas, trapos u objetos extraños antes del cierre.',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/foto_19_interior_fondo_manhole.jpg'),
    width: 360,
    height: 640,
  },
  {
    id: 'rep-20261217-f18',
    title: 'Plano Técnico — Espárrago Ø 3/4"-10 UNC × 4-1/2" (B7/2H)',
    location: 'Tanque T23-07 · Manhole N° 2 (Req. ILE-00308)',
    description:
      'Especificación técnica del conjunto espárrago ASTM A193 Gr. B7 y 2 tuercas hex. pesadas ASTM A194 Gr. 2H (llave 1-1/4" / 31,75 mm) para Manhole 2 (22 espárragos en campo · Proy. 4600141942 · Ítem 1 · Req. 6 pzas.). Torques ASME PCC-1: 247 / 279 / 329 lbf-pie (K = 0,15 / 0,17 / 0,20).',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/plano_esparrago_3_4_b7_mh2.jpg'),
    width: 1152,
    height: 864,
  },
  {
    id: 'rep-20261217-f19',
    title: 'Plano Técnico — Espárrago Ø 16 mm (≈ 5/8"-11 UNC) × 4-1/2"',
    location: 'Tanque T23-07 · Bridas / Manholes',
    description:
      'Especificación técnica del conjunto espárrago ASTM A193 Gr. B7 y 2 tuercas hex. pesadas ASTM A194 Gr. 2H (llave 1-1/16" / 27,0 mm) para bridas y manholes. Torques recomendados: 136 / 154 / 181 lbf-pie (K = 0,15 / 0,17 / 0,20).',
    capturedAt: '17/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/reporte-2026-12-17/plano_esparrago_16mm_5_8_b7.jpg'),
    width: 1152,
    height: 864,
  },
];

const REPORT_2026_12_18_PHOTOS: CorrectivePhotoWitness[] = [
  {
    id: 'rep-20261218-f01',
    title: 'Preparación de Big-Bags de Fibra (T23-01 · 07:55 a. m.)',
    location: 'Tanque T23-01 · Exterior',
    description:
      'Tres operarios con bragas grises reflectivas, cascos azules y respiradores preparando Big-Bags llenos de fibra de vidrio removida junto a la envolvente del Tanque T23-01 con apoyo de montacargas.',
    capturedAt: '18/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/IMG-20261218-WA0024_6e7d09c5.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261218-f02',
    title: 'Carga sobre Camión Plataforma A33AJOF (07:56 a. m.)',
    location: 'Tanque T23-01 · Logística de Retiro',
    description:
      'Dos operarios acomodando y verificando Big-Bags de fibra sobre el camión plataforma placa A33AJOF con el Tanque T23-01 al fondo.',
    capturedAt: '18/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/IMG-20261218-WA0033_a870972d.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261218-f03',
    title: 'Aseguramiento de Big-Bags para Traslado (08:01 a. m.)',
    location: 'Tanque T23-01 · Plataforma A33AJOF',
    description:
      'Operario equipado con casco, mascarilla y guantes asegurando los Big-Bags (blanco y marrón) sobre la plataforma previo a su retiro del área.',
    capturedAt: '18/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/IMG-20261218-WA0041_1b9380b2.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261218-f04',
    title: 'Maniobra Coordinada con Montacargas (08:06 a. m.)',
    location: 'Tanque T23-01 · Acopio Exterior',
    description:
      'Cuadrilla de cuatro operarios dirigiendo la aproximación del montacargas para el levante seguro de Big-Bag de fibra junto al dique y envolvente del T23-01.',
    capturedAt: '18/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/IMG-20261218-WA0047_3f416586.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261218-f05',
    title: 'Izaje y Estiba de Big-Bag en Plataforma (08:07 a. m.)',
    location: 'Tanque T23-01 · Zona de Carga',
    description:
      'Izaje controlado con montacargas amarillo para estibar los Big-Bags de fibra sobre el camión plataforma bajo señalización de operario en sitio.',
    capturedAt: '18/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/IMG-20261218-WA0050_1f6a6716.jpg'),
    width: 607,
    height: 1080,
  },
  {
    id: 'rep-20261218-f06',
    title: 'Diagrama de Avance de Remoción de Fibra — T23-01 (08:27 a. m.)',
    location: 'Control Gráfico de Obra · T23-01 (Corte 17/12/2026)',
    description:
      'Plano circular de avance aproximado (Ø = 33,528 m · 882,89 m²): ~83,5% removido (737,51 m²), 145,38 m² (16,5%) pendientes y 9 Big-Bags llenos retirados el 18/12/2026. Franja central 7,00 m (5 × 1,40 m): P1 0%, P2 0%, P3 95% (44,6 m²), P4 92% (43,0 m²), P5 0% (87,6 / 233,0 m² = 37,6%).',
    capturedAt: '18/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/IMG-20261218-WA0094_78535e01.jpg'),
    width: 964,
    height: 1197,
  },
  {
    id: 'rep-20261218-f07',
    title: 'Trincado de Planta Eléctrica Miller CAT #09 (08:46 a. m.)',
    location: 'Patio de Tanques · Salida a Galpón Guatire',
    description:
      'Dos operarios asegurando con cuerdas la planta eléctrica / soldadora Miller CAT #09 sobre camión plataforma para su traslado y resguardo en el Galpón Guatire.',
    capturedAt: '18/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/IMG-20261218-WA0096_9ef030a1.jpg'),
    width: 1600,
    height: 1200,
  },
  {
    id: 'rep-20261218-f08',
    title: 'Vista Posterior de Amarre — Miller CAT #09 (08:46 a. m.)',
    location: 'Patio de Tanques · Camión Plataforma',
    description:
      'Verificación simétrica de amarres bilaterales de la planta eléctrica / soldadora Miller CAT #09 previo a su salida hacia el Galpón Guatire.',
    capturedAt: '18/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/IMG-20261218-WA0097_ce3de4b7.jpg'),
    width: 1600,
    height: 1200,
  },
  {
    id: 'rep-20261218-f09',
    title: 'Hallazgo Menor: Palanca Faltante en Válvula Ø 6" (T23-07)',
    location: 'Tanque T23-07 · Drenaje de Fondo (12:32 p. m.)',
    description:
      'Inspección reportada por el Ing. Samuel Gill evidenciando ausencia de palanca de accionamiento en el vástago cuadrado de la válvula de bola bridada Ø 6" del Tanque T23-07. Pendiente reposición.',
    capturedAt: '18/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/IMG-20261218-WA0167_65544f55.jpg'),
    width: 1200,
    height: 1600,
  },
  {
    id: 'rep-20261218-f10',
    title: 'Generador CAT 12,5 kVA en Taller Técnico (02:38 p. m.)',
    location: 'Taller de Servicio Técnico Externo',
    description:
      'Generador diésel Caterpillar Pro CAT 12,5 kVA ingresado en taller de servicio técnico especializado para mantenimiento programado de resguardo.',
    capturedAt: '18/12/2026',
    dataUrl: withBaseUrl('assets/aistudio/IMG-20261218-WA0218_bba43688.jpg'),
    width: 607,
    height: 1080,
  },
];

export const SEED_CORRECTIVE_REPORTS: CorrectiveMaintenanceReportRecord[] = [
  {
    id: 'rep-diario-2026-12-18',
    code: 'REP-DIARIO-20261218',
    revision: '01',
    dateYmd: '2026-12-18',
    dateLabel: '18/12/2026',
    executionDateLong: '18 de diciembre de 2026',
    asset: 'Tanque T23-01 (Retiro Big-Bags), Galpón Guatire, Taller CAT y Tanque T23-07',
    contractor: 'Inversora La Experta B.G., C.A.',
    activityMain:
      'Retiro de 9 Big-Bags de Fibra (T23-01) · Resguardo Miller CAT #09 · Mantenimiento CAT 12,5 kVA · Seguimiento T23-07',
    technicalResidency: 'Ing. Danny Sánchez',
    managementCoord: 'Ing. Samuel Gill',
    plannerCoord: 'Ing. Yrania Blanco / Juan Álvarez',
    objective:
      'Ejecutar el retiro y carga de los nueve (9) Big-Bags llenos de fibra de vidrio removida del perímetro del Tanque T23-01, asegurar y trasladar la planta eléctrica / soldadora Miller CAT #09 hacia el Galpón Guatire para resguardo, ingresar el generador diésel Caterpillar 12,5 kVA a taller de servicio técnico para mantenimiento programado, registrar el seguimiento de unidad recuperada (sistema de enfriamiento), documentar el hallazgo menor de la palanca de válvula Ø 6" en el Tanque T23-07 y coordinar el rutograma Planta Guatire – Centro de Acondicionamiento Palmoriche para valuaciones.',
    useOfficialDailyFormat: true,
    reportTitle: 'REPORTE DIARIO DE ACTIVIDADES DE MANTENIMIENTO',
    activeFrontsLabel:
      'Tanque T23-01 (Retiro Big-Bags), Galpón Guatire (Miller CAT #09), Taller Técnico (CAT 12,5 kVA) y Tanque T23-07',
    installationArea: 'Planta de Distribución y Llenado Guatire, Galpón Guatire y Taller de Servicio Técnico',
    planningSihoLabel: 'Ing. Yrania Blanco / Juan Álvarez',
    weatherCondition: 'Despejado / Soleado; condiciones óptimas para izaje y traslado',
    keyProgressLabel: 'Avance Fibra T23-01:',
    keyProgressValue: '~83,5% (9 Big-Bags Retirados)',
    operationalSynthesis:
      'La jornada del viernes 18 de diciembre de 2026 inició con el mensaje preventivo de cierre de año emitido por la Coordinación SIHO (Juan Álvarez, 06:09 a. m.), reforzando el pacto por cero accidentes, orden y uso correcto del EPP, seguido del posicionamiento del personal en planta a las 07:49 a. m. En el frente exterior del Tanque T23-01 se ejecutó la preparación, izaje con montacargas y carga sobre camión plataforma (placa A33AJOF) de los nueve (9) Big-Bags llenos de fibra de vidrio removida (07:55 a 08:27 a. m.), quedando completamente despejada el área perimetral. Se adjunta el diagrama gráfico de control remitido a las 08:27 a. m. (corte de referencia 17/12/2026, aprox.), que ubica la remoción acumulada en ~83,5% (737,51 / 882,89 m² removidos; 145,38 m² pendientes; Franja Central P3 al 95% y P4 al 92%). Nota de control: dicha lámina refleja ~83,5% frente al estimado textual previo de ~86,9% reportado el 17/12/2026, por lo que queda sujeto a conciliación métrica final en el frente antes del próximo avance. Posteriormente (08:46 a. m.), se trincó con cuerdas y despachó hacia el Galpón Guatire la planta eléctrica / máquina de soldar Miller CAT #09 para su resguardo. A las 09:11 a. m. la Gerencia informó la conclusión de la revisión, desarme, reinstalación y purga del sistema de enfriamiento y calefacción de la unidad de transporte en seguimiento (sin fugas y con pruebas de ruta), instruyendo el registro fotográfico diario del nivel de refrigerante en frío (punto medio entre mínimo y máximo) antes del encendido. A las 09:30 a. m. se solicitó la elaboración urgente del rutograma Planta Guatire – Centro de Acondicionamiento Palmoriche (kilometraje entre ambos puntos) en coordinación con el Ing. Gustavo Fajardo para soportar valuaciones del T23-01. Al mediodía (12:32 p. m.), el Ing. Samuel Gill documentó un hallazgo menor en el Tanque T23-07: falta de la palanca de accionamiento en el vástago cuadrado de la válvula de bola bridada Ø 6" de drenaje de fondo (pendiente reposición). En la tarde (02:38 p. m.) se dejó el generador diésel Caterpillar Pro CAT 12,5 kVA en el taller de servicio técnico externo para mantenimiento programado. La jornada cerró con la convocatoria corporativa de fin de año y 0 incidentes reportados.',
    kpiHighlights: [
      {
        value: '9 / 9',
        title: 'Big-Bags Fibra Retirados (T23-01)',
        subtitle: 'Cargados con montacargas en plataforma A33AJOF',
        tone: 'ok',
      },
      {
        value: '~83,5%',
        title: 'Diagrama Remoción T23-01',
        subtitle: '737,51 / 882,89 m² · Corte ref. 17/12 (conciliar vs. 86,9%)',
        tone: 'neutral',
      },
      {
        value: '1 Obs.',
        title: 'Hallazgo Menor Tanque T23-07',
        subtitle: 'Falta palanca en válvula bola Ø 6" · Reposición pend.',
        tone: 'alert',
      },
    ],
    chronologicalActivities: [
      {
        id: 'chr-20261218-1',
        timeRange: '06:09 –\n07:49',
        frontEquipment: 'General / SIHO\nApertura y Seguridad',
        description:
          'Mensaje de prevención y cierre de año de la Coordinación SIHO (Juan Álvarez): renovación del pacto por cero accidentes, orden, EPP y autocuidado. Llegada y posicionamiento del equipo de trabajo en Planta Guatire (07:49 a. m.).',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261218-2',
        timeRange: '07:55 –\n08:27',
        frontEquipment: 'Tanque T23-01\nRetiro de 9 Big-Bags',
        description:
          'Preparación por cuadrilla con protección respiratoria, izaje coordinado con montacargas amarillo y estiba sobre camión plataforma (placa A33AJOF) de los 9 Big-Bags llenos de fibra de vidrio removida del Tanque T23-01. Respaldado con registro fotográfico y video de maniobra.',
        statusAdvance: '9 Big-Bags\nRetirados',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261218-3',
        timeRange: '08:27',
        frontEquipment: 'Tanque T23-01\nControl Gráfico',
        description:
          'Publicación del diagrama circular de avance (Ø = 33,528 m · corte ref. 17/12/2026): ~83,5% acumulado (737,51 / 882,89 m²; 145,38 m² pendientes; P3 95%, P4 92%). Se deja nota para conciliar contra el estimado previo de ~86,9% reportado el 17/12/2026.',
        statusAdvance: '~83,5% Aprox.\n(Conciliar)',
        statusTone: 'progress',
      },
      {
        id: 'chr-20261218-4',
        timeRange: '08:46',
        frontEquipment: 'Patio → Galpón\nMiller CAT #09',
        description:
          'Carga, trincado bilateral con cuerdas y salida hacia el Galpón Guatire de la planta eléctrica / soldadora Miller CAT #09 para su resguardo operativo.',
        statusAdvance: 'En Resguardo\nGalpón',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261218-5',
        timeRange: '09:11',
        frontEquipment: 'Flota / Logística\nSistema Enfriamiento',
        description:
          'Notificación técnica de entrega de unidad tras desarme, reinstalación y purga del sistema de enfriamiento/calefacción, sin fugas y con pruebas de ruta sin carga. Instrucción de control: tomar foto diaria del nivel de refrigerante en frío antes de encender.',
        statusAdvance: 'Entregada\n(Monitoreo)',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261218-6',
        timeRange: '09:30',
        frontEquipment: 'Ingeniería / Valuaciones\nRutograma T23-01',
        description:
          'Instrucción de Gerencia a Ing. Yrania Blanco e Ing. Danny Sánchez para elaborar el rutograma Planta Guatire – Centro de Acondicionamiento Palmoriche (kilometraje total) en conjunto con el Ing. Gustavo Fajardo, como soporte de valuaciones del T23-01.',
        statusAdvance: 'En Gestión\n(Urgente)',
        statusTone: 'progress',
      },
      {
        id: 'chr-20261218-7',
        timeRange: '12:32',
        frontEquipment: 'Tanque T23-07\nVálvula Drenaje Ø 6"',
        description:
          'Hallazgo menor reportado por el Ing. Samuel Gill: ausencia de la palanca de accionamiento en el vástago cuadrado de la válvula de bola bridada Ø 6" de drenaje de fondo del Tanque T23-07. Se incluye en pendientes menores de reposición.',
        statusAdvance: 'Pendiente\nReposición',
        statusTone: 'alert',
      },
      {
        id: 'chr-20261218-8',
        timeRange: '14:38',
        frontEquipment: 'Taller CAT 12,5 kVA /\nCierre de Jornada',
        description:
          'Entrega del generador diésel Caterpillar Pro CAT 12,5 kVA en el taller de servicio técnico externo para mantenimiento programado. Convocatoria corporativa de fin de año y cierre con 0 accidentes.',
        statusAdvance: 'En Taller /\n0 Incidentes',
        statusTone: 'ok',
      },
    ],
    environmentalContinuityNote:
      'El retiro de los 9 Big-Bags de fibra de vidrio del área exterior del Tanque T23-01 mejora el orden, limpieza y mitigación de riesgo ambiental/incendio alrededor de la boca de visita, manteniéndose los protocolos SIHO (protección respiratoria, señalización de izaje con montacargas y EPP completo) con 0 incidentes. La línea base de lodos permanece sin nuevos traslados (295 m³ dispuestos en Palmoriche de 300 m³ extraídos; 5 m³ pendientes). Quedan pendientes: conciliación métrica del saldo de fibra T23-01 (~83,5% en plano vs. ~86,9% en estimado previo), elaboración del rutograma Guatire–Palmoriche para valuaciones, reposición de la palanca de la válvula Ø 6" en T23-07, seguimiento fotográfico diario de refrigerante en frío y retorno del generador CAT 12,5 kVA desde taller.',
    technicalInventory: {
      title: 'RESUMEN OPERATIVO, EQUIPOS Y PENDIENTES — 18/12/2026',
      headers: ['Ítem', 'Frente / Equipo', 'Especificación / Referencia', 'Estado / Acción'],
      rows: [
        {
          item: 'D01',
          component: 'Retiro Big-Bags Fibra (T23-01)',
          specification: '9 unidades · Plataforma placa A33AJOF + montacargas',
          conditionAction: 'Cargados y retirados del área del T23-01 (07:55–08:27 a. m.).',
        },
        {
          item: 'D02',
          component: 'Avance Remoción Fibra (T23-01)',
          specification: 'Plano Ø 33,528 m · 737,51 / 882,89 m² (~83,5%)',
          conditionAction: 'P3 95% (44,6 m²), P4 92% (43,0 m²), P1/P2/P5 0%. Conciliar vs. ~86,9% previo.',
        },
        {
          item: 'D03',
          component: 'Planta Eléctrica / Soldadora Miller CAT #09',
          specification: 'Unidad azul identificada #09 CAT',
          conditionAction: 'Asegurada en plataforma y trasladada al Galpón Guatire para resguardo.',
        },
        {
          item: 'D04',
          component: 'Generador Diésel Caterpillar',
          specification: 'Caterpillar Pro CAT 12,5 kVA (cobre · AVR)',
          conditionAction: 'Dejado en taller de servicio técnico externo para mantenimiento programado.',
        },
        {
          item: 'D05',
          component: 'Válvula Bola Drenaje Fondo (T23-07)',
          specification: 'Ø 6" Cl. 150 · Vástago cuadrado',
          conditionAction: 'Hallazgo menor: falta palanca de accionamiento. Pendiente reposición.',
        },
        {
          item: 'D06',
          component: 'Unidad de Transporte (Enfriamiento)',
          specification: 'Sistema enfriamiento/calefacción purgado',
          conditionAction: 'Sin fugas; tomar foto diaria de refrigerante en frío (mitad máx./mín.).',
        },
        {
          item: 'D07',
          component: 'Rutograma Guatire – Palmoriche',
          specification: 'Kilometraje Planta ↔ Centro Acondicionamiento',
          conditionAction: 'Urgente para valuaciones T23-01 (Ing. Yrania / Danny / Gustavo Fajardo).',
        },
      ],
    },
    includeApprovalSignatures: true,
    activities: [
      {
        item: '01',
        activity: 'Mensaje Preventivo SIHO y Posicionamiento',
        description:
          'Reforzamiento de prevención de accidentes, orden, limpieza y uso de EPP en el cierre laboral del año; llegada a planta (07:49 a. m.).',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '02',
        activity: 'Retiro y Carga de 9 Big-Bags de Fibra (T23-01)',
        description:
          'Preparación con protección respiratoria, izaje con montacargas amarillo y estiba en camión plataforma placa A33AJOF.',
        statusLabel: '9 Big-Bags Retirados',
        progressPct: 100,
      },
      {
        item: '03',
        activity: 'Control Gráfico de Avance Fibra (T23-01)',
        description:
          'Plano circular (corte 17/12/2026): ~83,5% acumulado (737,51 / 882,89 m²; 145,38 m² pendientes). Conciliar con ~86,9% reportado el 17/12.',
        statusLabel: '~83,5% (A Conciliar)',
        progressPct: 84,
      },
      {
        item: '04',
        activity: 'Resguardo Planta Eléctrica / Soldadora Miller CAT #09',
        description:
          'Aseguramiento con cuerdas en plataforma y salida hacia el Galpón Guatire para resguardo.',
        statusLabel: 'Trasladado a Galpón',
        progressPct: 100,
      },
      {
        item: '05',
        activity: 'Seguimiento Unidad de Transporte (Enfriamiento)',
        description:
          'Unidad revisada y purgada sin fugas; se activa protocolo de foto diaria del nivel de refrigerante en frío.',
        statusLabel: 'En Monitoreo',
        progressPct: 100,
      },
      {
        item: '06',
        activity: 'Rutograma Planta Guatire – Palmoriche (Valuaciones)',
        description:
          'Elaboración solicitada para documentar kilómetros entre Planta Guatire y Centro de Acondicionamiento Palmoriche (soporte T23-01).',
        statusLabel: 'En Gestión (Urgente)',
        progressPct: 50,
      },
      {
        item: '07',
        activity: 'Inspección Menor Tanque T23-07 (Palanca Válvula Ø 6")',
        description:
          'Registro fotográfico evidenciando falta de palanca en válvula de bola bridada Ø 6" de drenaje de fondo.',
        statusLabel: 'Pendiente Reposición',
        progressPct: 0,
      },
      {
        item: '08',
        activity: 'Generador CAT 12,5 kVA en Taller Técnico',
        description:
          'Entrega del equipo en taller de servicio técnico externo para mantenimiento programado.',
        statusLabel: 'En Taller',
        progressPct: 60,
      },
    ],
    sludgeMovements: [],
    fieldEvidence: {
      front: 'Planta Guatire (T23-01 / T23-07), Galpón Guatire y Taller de Servicio Técnico',
      observedActivity:
        'Retiro y carga de 9 Big-Bags de fibra de vidrio del Tanque T23-01 con montacargas en plataforma A33AJOF (respaldado con video), diagrama gráfico de avance ~83,5% (corte 17/12/2026), traslado y resguardo de la planta eléctrica / soldadora Miller CAT #09 hacia Galpón Guatire, reporte de hallazgo menor (palanca faltante en válvula bola Ø 6" del T23-07) e ingreso del generador CAT 12,5 kVA en taller externo.',
      sihoConditions:
        'Uso obligatorio de respiradores, mascarillas, cascos, guantes y bragas reflectivas durante manipulación de fibra de vidrio e izaje con montacargas; 0 accidentes o incidentes.',
      recordDateLabel: '18/12/2026',
      caption: 'Reporte Diario Oficial — Retiro 9 Big-Bags T23-01, Miller CAT #09 y Seguimiento T23-07 (18/12/2026)',
    },
    photoWitnesses: REPORT_2026_12_18_PHOTOS,
    videoWitnesses: [
      {
        id: 'vid-20261218-01',
        title: 'Maniobra de Carga de Big-Bags con Montacargas — Tanque T23-01',
        location: 'Exterior Tanque T23-01 · Plataforma A33AJOF',
        capturedAt: '18/12/2026 · 08:02 a. m.',
        description:
          'Registro en video de la cuadrilla con protección respiratoria coordinando el montacargas para la carga de los Big-Bags llenos de fibra de vidrio hacia el camión plataforma.',
        fileUrl: withExternalMediaUrl('assets/aistudio/VID-20261218-WA0044_b47a9ffa.mp4'),
      },
    ],
    pdfFilename: 'REPORTE_DIARIO_ACTIVIDADES_18_12_2026_SGM.pdf',
    isOfficialSeed: true,
    seedVersion: 2,
    createdAt: '2026-12-18T18:30:00.000Z',
    updatedAt: '2026-12-18T18:30:00.000Z',
  },
  {
    id: 'rep-diario-2026-12-17',
    code: 'REP-DIARIO-20261217',
    revision: '01',
    dateYmd: '2026-12-17',
    dateLabel: '17/12/2026',
    executionDateLong: '17 de diciembre de 2026',
    asset: 'Tanque T23-07 (Cierre y Entrega) y Tanque T23-01 (Frente Activo)',
    contractor: 'Inversora La Experta B.G., C.A.',
    activityMain:
      'Cierre y Entrega Tanque T23-07 · Ajuste Drenaje de Fondo Ø 6" a 6" (152,4 mm) · Torqueo Manholes y Bridas',
    technicalResidency: 'Ing. Danny Sánchez',
    managementCoord: 'Ing. Samuel Gill',
    plannerCoord: 'Ing. Yrania Blanco / Juan Álvarez',
    objective:
      'Culminar la inspección conjunta, el ajuste normativo de altura del drenaje de fondo Ø 6", el cierre mecánico de bocas de visita y la documentación de entrega del Tanque T23-07 (minuta, checklist de 15 puntos, informe técnico y video reportaje HD), manteniendo activo en paralelo el frente de remoción de fibra de vidrio del Tanque T23-01 en el cierre de la jornada laboral anual.',
    useOfficialDailyFormat: true,
    reportTitle: 'REPORTE DIARIO DE ACTIVIDADES DE MANTENIMIENTO',
    activeFrontsLabel: 'Tanque T23-07 (Cierre y Entrega) y Tanque T23-01 (Remoción de Fibra)',
    installationArea: 'Planta de Distribución y Llenado Guatire — Patio de Tanques (T23-07 / T23-01)',
    planningSihoLabel: 'Ing. Yrania Blanco / Juan Álvarez',
    weatherCondition: 'Despejado / Soleado; condiciones favorables para cierre',
    keyProgressLabel: 'Estado Cierre T23-07:',
    keyProgressValue: 'Cerrado y Verificado (100%)',
    operationalSynthesis:
      'La jornada inició con la charla preventiva SIHO, la apertura de permisos de trabajo y la organización de los frentes operativos. En el Tanque T23-07 se ejecutó el cierre del Manhole N° 1 (Ø 30"/36" · 42 espárragos) con empacadura nueva CNA, así como la verificación de concentricidad y paralelismo de bridas exteriores Ø 6" con regla metálica y el retorqueo de la válvula de drenaje de fondo. Posteriormente se realizó el recorrido de inspección conjunta con el Ing. Gustavo Fajardo (PDVSA) y el Ing. John Miranda, determinándose que la tubería vertical interna del drenaje de fondo Ø 6" presentaba una altura inicial de ~2-1/2" (63,5 mm) desde el fondo del sumidero. Para cumplir el criterio h = 1·D, se ejecutó el corte en frío de un anillo excedente de ~3-1/2" (88,9 mm) sin aplicar soldadura, confirmándose con cinta métrica INGCO la altura final exacta de 6,00" (152,4 mm). Aprobado el interior, se cerró el Manhole N° 2 (Ø 24" · 22 espárragos) con empacadura verde CNA nueva, espárragos B7/2H centrados (Ø 3/4"-10 UNC × 4-1/2" · Req. ILE-00308 · Proy. 4600141942), numeración del 1 al 22 y apriete controlado según ASME PCC-1-2022 en tres fases cruzadas (30%, 60% y 100%) más una cuarta ronda circular correlativa al 100%. Se recogieron herramientas e insumos, culminando las actividades del T23-07 con 0 incidentes. En paralelo, el frente de remoción de fibra de vidrio del Tanque T23-01 llevó las líneas 2 y 3 al 95% (manteniendo la línea 4 al 60%), alcanzando ~86,9% de avance acumulado (766,97 / 882,89 m²; +6,9% vs. ~80,0% del 16/12/2026; 115,92 m² pendientes). Quedó pendiente definir una alternativa logística para el movimiento de la batea por ausencia del operador de grúa.',
    kpiHighlights: [
      {
        value: 'Cerrado',
        title: 'Tanque T23-07 (2 Manholes)',
        subtitle: 'MH-1 (42 esp.) y MH-2 (22 esp.) · 0 incidentes',
        tone: 'ok',
      },
      {
        value: '6,00"',
        title: 'Drenaje de Fondo Ø 6" (152,4 mm)',
        subtitle: 'Antes ~2-1/2" · h = 1·D · Cortina 4× A tubo',
        tone: 'ok',
      },
      {
        value: '14 / 15',
        title: 'Checklist de Entrega T23-07',
        subtitle: '14 conformes · 1 pendiente al llenado inicial',
        tone: 'neutral',
      },
    ],
    chronologicalActivities: [
      {
        id: 'chr-20261217-1',
        timeRange: 'Inicio',
        frontEquipment: 'General / SIHO\nApertura y Charla',
        description:
          'Charla preventiva diaria SIHO, apertura de permisos de trabajo, verificación de EPP y asignación de personal a los frentes T23-07 y T23-01.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261217-2',
        timeRange: 'Mañana',
        frontEquipment: 'Tanque T23-07\nManhole N° 1 (42 esp.)',
        description:
          'Instalación de empacadura nueva CNA verde, posicionamiento de tapa y colocación manual de los 42 espárragos y tuercas en el Manhole N° 1 (Ø 30"/36").',
        statusAdvance: 'Ensamblado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261217-3',
        timeRange: 'Mañana /\nTarde',
        frontEquipment: 'Tanque T23-07\nBridas y Válvulas Ø 6"',
        description:
          'Verificación de concentricidad y paralelismo de caras con regla metálica en bridas Ø 6" Clase 150 (anillo SWG centrado y válvula 06A 14367) y retorqueo controlado de la válvula de bola del drenaje de fondo.',
        statusAdvance: 'Verificado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261217-4',
        timeRange: 'Tarde',
        frontEquipment: 'Tanque T23-07\nInspección Conjunta',
        description:
          'Recorrido de inspección interna y externa junto al Ing. Gustavo Fajardo (PDVSA), Ing. Danny Sánchez e Ing. John Miranda previo al cierre del Manhole N° 2.',
        statusAdvance: 'Aprobado\ncon ajuste',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261217-5',
        timeRange: 'Tarde',
        frontEquipment: 'Tanque T23-07\nDrenaje de Fondo Ø 6"',
        description:
          'Ajuste de altura de la tubería interna vertical Ø 6" dentro del sumidero: lectura inicial ~2-1/2" (63,5 mm), corte mecánico en frío con cinta guía de un anillo de ~3-1/2" (88,9 mm) sin soldadura, retiro de residuos y verificación final exacta de 6,00" (152,4 mm · h = 1·D).',
        statusAdvance: '6,00" Exactos\n(152,4 mm)',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261217-6',
        timeRange: 'Tarde',
        frontEquipment: 'Tanque T23-07\nManhole N° 2 (22 esp.)',
        description:
          'Montaje de empacadura nueva CNA verde, centrado de 22 espárragos B7/2H (Ø 3/4"-10 UNC × 4-1/2"), numeración secuencial del 1 al 22 y apriete controlado en tres fases cruzadas (30%, 60% y 100% del torque nominal) más ronda circular correlativa final al 100%.',
        statusAdvance: 'Torqueado\n4 Rondas OK',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261217-7',
        timeRange: 'Jornada',
        frontEquipment: 'Tanque T23-01 /\nLogística Batea',
        description:
          'Continuidad operativa de remoción de fibra de vidrio en el Tanque T23-01: líneas 2 y 3 elevadas al 95% (línea 4 al 60%), logrando ~86,9% acumulado (766,97 / 882,89 m²; 115,92 m² pendientes). En logística externa quedó pendiente reprogramar el movimiento de la batea por inasistencia del operador de grúa.',
        statusAdvance: 'T23-01 ~86,9%\nGrúa Pend.',
        statusTone: 'progress',
      },
      {
        id: 'chr-20261217-8',
        timeRange: 'Cierre',
        frontEquipment: 'Tanque T23-07\nDossier y Orden',
        description:
          'Retiro de herramientas e insumos, orden y limpieza del área y preparación del dossier de entrega (minuta conjunta, checklist de 15 puntos, informe técnico del drenaje de fondo y video reportaje HD).',
        statusAdvance: 'Culminado\n(0 incidentes)',
        statusTone: 'ok',
      },
    ],
    environmentalContinuityNote:
      'Se cumplieron los protocolos SIHO durante el ingreso al sumidero, corte mecánico en frío y cierre mecánico del Tanque T23-07, cerrando la jornada con 0 accidentes. El recorte del drenaje de fondo no involucró soldadura ni alteración de la frontera de presión, preservando la prueba hidrostática previa. Queda pendiente la firma autógrafa de la minuta/checklist, la verificación de hermeticidad al llenado inicial y la evaluación de alternativa para la logística de la batea.',
    technicalInventory: {
      title: 'RESUMEN TÉCNICO DE CIERRE — TANQUE T23-07 (17/12/2026)',
      headers: ['Ítem', 'Componente / Frente', 'Especificación / Medida', 'Estado / Observación'],
      rows: [
        {
          item: 'C01',
          component: 'Drenaje de fondo interno',
          specification: 'Ø 6" NPS Sch 40 · h = 6,00" (152,4 mm)',
          conditionAction: 'Ajustado desde ~2-1/2" (anillo ~3-1/2" retirado en frío). Conforme (h = 1·D).',
        },
        {
          item: 'C02',
          component: 'Manhole N° 1 (envolvente)',
          specification: 'Ø 30"/36" · 42 espárragos · CNA nueva',
          conditionAction: 'Empacadura verde nueva instalada; tapa y tornillería montadas.',
        },
        {
          item: 'C03',
          component: 'Manhole N° 2 (envolvente)',
          specification: 'Ø 24" · 22 espárragos B7/2H · 3/4"-10 UNC × 4-1/2" · CNA',
          conditionAction: 'Numerado 1–22; torqueado 30/60/100% cruzado + Fase 4 circular. Plano anexo (Req. ILE-00308 · Proy. 4600141942).',
        },
        {
          item: 'C04',
          component: 'Válvula bola drenaje de fondo',
          specification: 'Ø 6" Cl. 150 · 8 espárragos',
          conditionAction: 'Brida retorqueada. Observación menor: reponer palanca en vástago cuadrado.',
        },
        {
          item: 'C05',
          component: 'Válvula compuerta exterior',
          specification: 'Ø 6" Cl. 150 (06A 14367) · SWG',
          conditionAction: 'Paralelismo y concentricidad verificados con regla metálica.',
        },
        {
          item: 'C06',
          component: 'Frente Tanque T23-01',
          specification: 'Fibra: ~86,9% (766,97 / 882,89 m²)',
          conditionAction: 'Líneas 2 y 3 al 95% (L4 al 60%); pendiente 115,92 m² (13,1%). 9 Big-Bags llenos.',
        },
        {
          item: 'C07',
          component: 'Logística de batea',
          specification: 'Requiere operador de grúa',
          conditionAction: 'Pendiente por ausencia de operador; se evalúa alternativa.',
        },
        {
          item: 'C08',
          component: 'Plano tornillería auxiliar',
          specification: 'Ø 16 mm (~5/8"-11 UNC) × 4-1/2" B7/2H',
          conditionAction: 'Anexado para bridas/manholes (llave 1-1/16" · ref. 136–181 lbf-pie).',
        },
      ],
    },
    includeApprovalSignatures: true,
    activities: [
      {
        item: '01',
        activity: 'Charla SIHO y Permisos de Trabajo',
        description: 'Charla preventiva diaria, apertura de permisos y verificación de EPP en ambos frentes.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '02',
        activity: 'Cierre Manhole N° 1 (Ø 30"/36" · 42 espárragos)',
        description: 'Instalación de empacadura nueva CNA verde, montaje de tapa y colocación de 42 espárragos.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '03',
        activity: 'Alineación de Bridas y Retorqueo de Válvulas Ø 6"',
        description: 'Control de paralelismo con regla metálica (SWG centrada, 06A 14367) y torqueo en válvula de drenaje de fondo.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '04',
        activity: 'Inspección Conjunta y Ajuste Drenaje de Fondo Ø 6"',
        description: 'Recorrido con el Ing. Gustavo Fajardo y corte en frío de ~2-1/2" a 6,00" (152,4 mm · h = 1·D), sin soldadura.',
        statusLabel: 'Conforme (6,00")',
        progressPct: 100,
      },
      {
        item: '05',
        activity: 'Cierre y Torqueo Manhole N° 2 (Ø 24" · 22 espárragos)',
        description: 'Empacadura nueva CNA verde, numeración 1–22 y apriete 30/60/100% cruzado más ronda circular correlativa (plano Ø 3/4"-10 UNC anexo).',
        statusLabel: 'Completado (4 rondas)',
        progressPct: 100,
      },
      {
        item: '06',
        activity: 'Remoción de Fibra T23-01 (~86,9%) y Logística Batea',
        description: 'Líneas 2 y 3 al 95% (766,97 / 882,89 m²; 115,92 m² pendientes); logística de batea pendiente por operador de grúa.',
        statusLabel: '~86,9% / Grúa Pend.',
        progressPct: 87,
      },
      {
        item: '07',
        activity: 'Dossier de Entrega y Cierre de Jornada',
        description: 'Retiro de herramientas, orden del área y emisión de minuta, checklist (15 puntos), informe técnico y video reportaje HD.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
    ],
    sludgeMovements: [],
    fieldEvidence: {
      front: 'Planta Guatire — Tanque T23-07 (Cierre y Entrega) y Tanque T23-01',
      observedActivity:
        'Inspección interna conjunta con el Ing. Gustavo Fajardo (5 registros fotográficos de fondo, parches API 653, patas de techo flotante, sumidero y boca de visita despejada), ajuste del drenaje de fondo Ø 6" de ~2-1/2" a 6,00" (152,4 mm), cierre de Manholes N° 1 (42 esp.) y N° 2 (22 esp.) con empacaduras CNA nuevas, apriete controlado en 3 fases cruzadas (30/60/100%) más pase circular, alineación de bridas Ø 6", planos técnicos de espárragos B7/2H (3/4" y 16 mm) y avance de remoción de fibra en T23-01 al ~86,9% (líneas 2 y 3 al 95%).',
      sihoConditions:
        'Charla preventiva diaria SIHO, permisos de trabajo vigentes, EPP completo, control seguro de acceso al sumidero y 0 incidentes durante la jornada.',
      recordDateLabel: '17/12/2026',
      caption: 'Reporte Diario Oficial — Cierre y Entrega Tanque T23-07 (17/12/2026)',
    },
    photoWitnesses: REPORT_2026_12_17_PHOTOS,
    pdfFilename: 'REPORTE_DIARIO_ACTIVIDADES_17_12_2026_SGM.pdf',
    isOfficialSeed: true,
    seedVersion: 3,
    createdAt: '2026-12-17T20:15:00.000Z',
    updatedAt: '2026-12-17T20:15:00.000Z',
  },
  {
    id: 'rep-diario-2026-12-16',
    code: 'REP-DIARIO-20261216',
    revision: '01',
    dateYmd: '2026-12-16',
    dateLabel: '16/12/2026',
    executionDateLong: '16 de diciembre de 2026',
    asset: 'Tanque T23-01, Generador CAT 12,5 kVA, Galpón Guatire y Flota (6 und.)',
    contractor: 'Inversora La Experta B.G., C.A.',
    activityMain:
      'Remoción de Fibra T23-01 (~80,0%) / Generador CAT 12,5 kVA Operativo / Traslado Galpón / Flota (6 und.)',
    technicalResidency: 'Ing. Danny Sánchez',
    managementCoord: 'Ing. Samuel Gill',
    plannerCoord: 'Ing. Yrania Blanco / Juan Álvarez',
    objective:
      'Durante la jornada del miércoles 16 de diciembre de 2026 se ejecutaron actividades simultáneas en cuatro frentes operativos: (1) continuidad de la remoción mecánica de fibra de vidrio en el fondo interno del Tanque T23-01 con rotomartillos y sistema de palas anchas hasta alcanzar un ~80,0% de avance aproximado acumulado (+3% respecto al 77% del 15/12/2026), con monitoreo atmosférico de 4 gases y 9 Big-Bags llenos acopiados; (2) diagnóstico y mantenimiento correctivo en taller de la planta generadora diésel Caterpillar 12,5 kVA, entregada en condición operativa; (3) traslado y resguardo inventariado de 12 renglones de andamios y materiales desde Planta Guatire hacia el Galpón Guatire; y (4) consolidación de los requerimientos de mantenimiento para seis (6) unidades de flota (43 ítems totales) junto con el cierre de su limpieza preventiva y resguardo en patio, además de la aprobación de cierre del Tanque T23-07 para el jueves 17/12/2026.',
    useOfficialDailyFormat: true,
    reportTitle: 'REPORTE DIARIO DE ACTIVIDADES DE MANTENIMIENTO',
    activeFrontsLabel:
      'Tanque T23-01 (Fondo Interno), Taller (CAT 12,5 kVA), Galpón Guatire, Patio de Unidades (6 und.) y T23-07',
    installationArea: 'Planta Guatire (T23-01 / T23-07), Taller Externo, Galpón Guatire y Patio de Unidades',
    planningSihoLabel: 'Ing. Yrania Blanco / Juan Álvarez',
    weatherCondition: 'Despejado / Soleado; condiciones favorables para obra',
    keyProgressLabel: 'Avance Fibra T23-01:',
    keyProgressValue: '~80,0% Ejecutado',
    operationalSynthesis:
      'La jornada del miércoles 16 de diciembre de 2026 se desarrolló bajo condiciones climáticas favorables, iniciando con la inducción preventiva SIHO sobre peligros en trabajos en espacios confinados, la apertura de permisos de trabajo, la verificación de EPP y el despliegue operativo. En el fondo interno del Tanque T23-01, una cuadrilla de cuatro a seis operarios con bragas reflectivas y cascos de seguridad dio continuidad a la remoción mecánica de fibra de vidrio y barrido entre columnas metálicas bajo iluminación artificial y ventilación forzada, obteniendo mejores resultados de rendimiento con el sistema de palas anchas en los rotomartillos. Se verificó atmósfera segura mediante detector portátil 4 gases UNI-T UT334E+ (EX 0% LEL, O2 20,9% VOL, H2S 0 PPM, CO 0 PPM) y se contabilizó un acopio exterior de 9 Big-Bags llenos de fibra removida junto a la boca de visita, en área señalizada como INFLAMABLE y con extintor portátil. El diagrama de avance registra ~80,0% acumulado (+3% vs. 15/12/2026): 706,12 / 882,89 m² removidos y 20,0% pendiente. En paralelo, se trasladó a taller la planta generadora diésel Caterpillar Pro CAT 12,5 kVA para diagnóstico y mantenimiento correctivo, ejecutándose el reemplazo del filtro de aire saturado por uno nuevo y la limpieza de la llave de combustible (con severa acumulación de sedimento) y del tamiz metálico del tanque diésel, quedando operativa tras las pruebas de funcionamiento. Asimismo, se completó el traslado, descarga y resguardo en el Galpón Guatire de 12 renglones de andamios y materiales procedentes de Planta Guatire (entre ellos 80 tubos cilíndricos largos, 20 parales verticales, 40 tablones metálicos y 4 ruedas giratorias), y se concluyó la limpieza preventiva y resguardo en patio de seis (6) unidades de flota (permanecerán resguardadas hasta enero por vacaciones colectivas), documentando sus 43 ítems de mantenimiento y reparación. Finalmente, quedó aprobado el cierre del Tanque T23-07 para el jueves 17/12/2026.',
    kpiHighlights: [
      {
        value: '~80,0%',
        title: 'Remoción Fibra de Vidrio (T23-01)',
        subtitle: '+3% vs. 77% (15/12) · 706,12 m² · 9 Big-Bags',
        tone: 'alert',
      },
      {
        value: 'Operativa',
        title: 'Generador CAT 12,5 kVA (Taller)',
        subtitle: 'Filtro de aire nuevo y limpieza de combustible',
        tone: 'ok',
      },
      {
        value: '6 Und. / 12 Reng.',
        title: 'Flota (43 ítems) y Galpón Guatire',
        subtitle: 'Requerimientos mantto. · Andamios resguardados',
        tone: 'neutral',
      },
    ],
    chronologicalActivities: [
      {
        id: 'chr-20261216-1',
        timeRange: 'Inicio',
        frontEquipment: 'General / SIHO\nApertura y Charla',
        description:
          'Inducción preventiva SIHO sobre peligros en trabajos en espacios confinados, apertura de permisos de trabajo, verificación de ventilación forzada, validación de EPP completo y posicionamiento del personal en frentes de obra.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261216-2',
        timeRange: 'Mañana /\nTarde',
        frontEquipment: 'Tanque T23-01\nFondo Interno',
        description:
          'Continuidad de la remoción mecánica de fibra de vidrio en el fondo interno del Tanque T23-01 por cuadrilla de cuatro a seis operarios entre columnas metálicas, bajo reflectores y ventilación forzada. La incorporación del sistema de palas anchas en los rotomartillos arrojó mejores resultados de desprendimiento, complementada con barrido y recolección de residuos.',
        statusAdvance: '~80,0% Ejecutado\n(Remoción de Fibra)',
        statusTone: 'alert',
      },
      {
        id: 'chr-20261216-3',
        timeRange: 'Jornada',
        frontEquipment: 'Tanque T23-01\n4 Gases y Big-Bags',
        description:
          'Monitoreo atmosférico en espacio confinado con detector portátil 4 en 1 UNI-T UT334E+, registrando EX 0% LEL, O2 20,9% VOL, H2S 0 PPM y CO 0 PPM. Verificación del acopio exterior de 9 Big-Bags llenos de fibra de vidrio removida junto a la boca de visita, área señalizada como INFLAMABLE y con extintor portátil.',
        statusAdvance: 'Atmósfera OK\n9 Big-Bags',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261216-4',
        timeRange: 'Mañana /\nMediodía',
        frontEquipment: 'Taller Externo\nCAT 12,5 kVA',
        description:
          'Traslado en camión de estacas, diagnóstico y mantenimiento correctivo de la planta generadora diésel Caterpillar Pro CAT 12,5 kVA: reemplazo de filtro de aire cilíndrico saturado por uno nuevo, limpieza de llave/toma de combustible (con acumulación severa de sedimento) y tamiz metálico del tanque diésel, pruebas de encendido y ajustes. Equipo entregado operativo.',
        statusAdvance: 'Operativa\n(Completado)',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261216-5',
        timeRange: 'Tarde',
        frontEquipment: 'Galpón Guatire\nTraslado Andamios',
        description:
          'Traslado desde Planta Guatire, descarga, clasificación y estiba en el Galpón Guatire de 12 renglones de andamios y herramientas (incluyendo 80 tubos cilíndricos largos, 20 parales verticales, 40 tablones metálicos y 4 ruedas giratorias), detallados en el inventario anexo.',
        statusAdvance: 'Completado\n(12 Renglones)',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261216-6',
        timeRange: 'Tarde',
        frontEquipment: 'Tanque T23-07\nProgramación',
        description:
          'Aprobación formal del cierre del Tanque T23-07, programado para su ejecución el jueves 17/12/2026.',
        statusAdvance: 'Aprobado\n(17/12/2026)',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261216-7',
        timeRange: 'Tarde',
        frontEquipment: 'Patio de Unidades\nFlota (6 Unidades)',
        description:
          'Consolidación de los requerimientos de mantenimiento y reparación para seis (6) unidades de flota (43 ítems totales, desglosados en el anexo): Super Vacuum A89ED9P (19), Camión Cisterna A38CU9M (10), Volqueta A94CT1D (4), Dongfeng Chuto A45AW2R (4), Chuto JAC A75ER1P (3) y Vacuum Cisterna A97BA5R (3). Culminada la limpieza preventiva y resguardo en patio hasta enero por vacaciones colectivas.',
        statusAdvance: '6 Unidades\n(43 Ítems)',
        statusTone: 'progress',
      },
      {
        id: 'chr-20261216-8',
        timeRange: 'Cierre',
        frontEquipment: 'Tanque T23-01\nControl y Cierre',
        description:
          'Diagrama de avance T23-01 actualizado: ~80,0% acumulado (706,12 / 882,89 m²; 20,0% pendiente) y 9 Big-Bags llenos. Cierre de jornada.',
        statusAdvance: '~80,0% Aprox.\n(+3% vs. 15/12)',
        statusTone: 'ok',
      },
    ],
    environmentalContinuityNote:
      'Se mantiene el cumplimiento de los protocolos SIHO (monitoreo 4 gases UNI-T UT334E+: EX 0% LEL, O2 20,9% VOL, H2S 0 PPM, CO 0 PPM; ventilación forzada, extintor portátil y señalización INFLAMABLE en el Tanque T23-01) y la línea base de control de lodos sin movimientos adicionales: 295 m³ dispuestos en Palmoriche de 300 m³ extraídos (5 m³ remanentes por disponer). En el exterior del T23-01 se contabilizan 9 Big-Bags llenos de fibra de vidrio removida. Las seis unidades de flota permanecen limpias y resguardadas en patio hasta enero por vacaciones colectivas. Para el jueves 17/12/2026 está aprobado el cierre del Tanque T23-07 y continúa la remoción del 20,0% pendiente (176,77 m²) en el T23-01.',
    technicalInventory: {
      title: 'INVENTARIO GALPÓN GUATIRE (12 RENGLONES) Y FLOTA (6 UND. · 43 ÍTEMS)',
      headers: [
        'Ítem',
        'Material / Unidad de Flota',
        'Cantidad / Identificación',
        'Observación / Requerimiento',
      ],
      rows: [
        {
          item: 'M01',
          component: 'Tubos cilíndricos largos',
          specification: '80 und.',
          conditionAction: 'Estibados.',
        },
        {
          item: 'M02',
          component: 'Parales verticales',
          specification: '20 und.',
          conditionAction: 'Acomodados.',
        },
        {
          item: 'M03',
          component: 'Ruedas giratorias industriales',
          specification: '04 und.',
          conditionAction: 'Con husillo; resguardadas.',
        },
        {
          item: 'M04',
          component: 'Tablones metálicos',
          specification: '40 und.',
          conditionAction: 'Estibados.',
        },
        {
          item: 'M05',
          component: 'Escaleras de metal rectas',
          specification: '03 und.',
          conditionAction: 'Resguardadas.',
        },
        {
          item: 'M06',
          component: 'Tornillos industriales',
          specification: '02 und.',
          conditionAction: 'Resguardados.',
        },
        {
          item: 'M07',
          component: 'Palas',
          specification: '03 und.',
          conditionAction: 'Resguardadas.',
        },
        {
          item: 'M08',
          component: 'Picos',
          specification: '02 und.',
          conditionAction: 'Resguardados.',
        },
        {
          item: 'M09',
          component: 'Ventilador eléctrico',
          specification: '01 und.',
          conditionAction: 'Resguardado.',
        },
        {
          item: 'M10',
          component: 'Abrazadera de andamio',
          specification: '01 und.',
          conditionAction: 'Resguardada.',
        },
        {
          item: 'M11',
          component: 'Manguera Venturi',
          specification: '01 rollo',
          conditionAction: 'Resguardada.',
        },
        {
          item: 'M12',
          component: 'Extensión eléctrica',
          specification: '01 rollo',
          conditionAction: 'Resguardada.',
        },
        {
          item: 'F01',
          component: 'Super Vacuum',
          specification: 'Placa: A89ED9P · 19 ítems',
          conditionAction:
            'Mecánica: aceite y filtros (aire, aceite, diésel); engrase del./tras.; niveles caja/transmisión; fugas bomba dirección y mangueras aire; manguera rota bomba inyección; tornillo base radiador; soldar escape.\nVacuum: fugas válvulas carga/descarga y tubería externa; instalar flotante (en sitio); ajustar/soldar grampas y tapa evaporador.\nEléctrico: luces delanteras; aterramiento.\nCarrocería: 2 tapas diésel; tornillos guardafangos tras. der.; limpiaparabrisas; alfombra cabina.',
        },
        {
          item: 'F02',
          component: 'Camión Cisterna',
          specification: 'Placa: A38CU9M · 10 ítems',
          conditionAction:
            'Mecánica: engrase del./crucetas; revisar caja/transmisión y pedalera freno.\nCisterna/Motobomba: tapa superior; soldar bandas tanque; escape y filtro aire motobomba.\nEléctrico/Cabina: relojes (temp., alt., presión aceite); switchera; luces del./tras.; limpiaparabrisas.',
        },
        {
          item: 'F03',
          component: 'Volqueta',
          specification: 'Placa: A94CT1D · 4 ítems',
          conditionAction:
            'Hidráulico: conexión gato trasero; completar aceite (mín. 10 L / 1 paila).\nGeneral: engrase completo; luces traseras.',
        },
        {
          item: 'F04',
          component: 'Dongfeng Chuto',
          specification: 'Placa: A45AW2R · 4 ítems',
          conditionAction:
            'Engrase total; mica tras. der.; retrovisor central; parabrisas (garantía).',
        },
        {
          item: 'F05',
          component: 'Chuto JAC',
          specification: 'Placa: A75ER1P · 3 ítems',
          conditionAction:
            'Engrase total; válvula módulo caja (sonido, reportada); tapa retrovisor der.',
        },
        {
          item: 'F06',
          component: 'Vacuum Cisterna',
          specification: 'Placa: A97BA5R · 3 ítems',
          conditionAction:
            'Completar 4 L aceite fluido BM (confirmar VM); engrase completo; revisar alternador.',
        },
      ],
    },
    includeApprovalSignatures: true,
    activities: [
      {
        item: '01',
        activity: 'Permisología, Ventilación Forzada e Inducción SIHO',
        description:
          'Inducción preventiva SIHO sobre peligros en trabajos en espacios confinados, apertura de permisos de trabajo, verificación de ventilación forzada y validación de EPP.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '02',
        activity: 'Remoción de Fibra de Vidrio — Tanque T23-01',
        description:
          'Escarificación mecánica continua con rotomartillos y sistema de palas anchas por cuadrilla de cuatro a seis operarios entre columnas bajo reflectores, con barrido y recolección. Avance consolidado: ~80,0% (706,12 / 882,89 m²; +3% vs. 15/12/2026).',
        statusLabel: '~80,0% Ejecutado (Remoción de Fibra)',
        progressPct: 80,
      },
      {
        item: '03',
        activity: 'Monitoreo Atmosférico 4 Gases y Acopio de Big-Bags',
        description:
          'Prueba con detector portátil UNI-T UT334E+ (EX 0% LEL, O2 20,9% VOL, H2S 0 PPM, CO 0 PPM) y acopio exterior de 9 Big-Bags llenos de fibra removida junto a la boca de visita.',
        statusLabel: 'Atmósfera OK · 9 Big-Bags',
        progressPct: 100,
      },
      {
        item: '04',
        activity: 'Mantenimiento Generador Diésel Caterpillar 12,5 kVA',
        description:
          'Traslado a taller, diagnóstico, reemplazo de filtro de aire saturado por elemento nuevo, limpieza de llave/toma de combustible y tamiz metálico del tanque diésel. Entregado operativo.',
        statusLabel: 'Operativa',
        progressPct: 100,
      },
      {
        item: '05',
        activity: 'Traslado y Resguardo de Andamios a Galpón Guatire',
        description:
          'Descarga, clasificación y estiba en Galpón Guatire de 12 renglones procedentes de Planta Guatire (80 tubos cilíndricos largos, 20 parales verticales, 40 tablones metálicos, 4 ruedas giratorias, escaleras y herramientas).',
        statusLabel: 'Completado (12 Renglones)',
        progressPct: 100,
      },
      {
        item: '06',
        activity: 'Aprobación de Cierre — Tanque T23-07',
        description:
          'Aprobación formal del cierre del Tanque T23-07 para su ejecución el jueves 17/12/2026.',
        statusLabel: 'Aprobado (17/12/2026)',
        progressPct: 100,
      },
      {
        item: '07',
        activity: 'Requerimientos de Mantenimiento de Flota (6 Unidades)',
        description:
          'Registro de 43 ítems de mantenimiento y reparación para A89ED9P (19), A38CU9M (10), A94CT1D (4), A45AW2R (4), A75ER1P (3) y A97BA5R (3), con limpieza preventiva concluida y resguardo en patio hasta enero.',
        statusLabel: '43 Ítems Registrados',
        progressPct: 100,
      },
      {
        item: '08',
        activity: 'Control Gráfico de Avance y Cierre de Jornada',
        description:
          'Diagrama de avance T23-01 actualizado: ~80,0% acumulado (706,12 / 882,89 m²; 20,0% pendiente) y cierre de jornada.',
        statusLabel: 'Completado (~80,0%)',
        progressPct: 100,
      },
    ],
    sludgeMovements: [],
    fieldEvidence: {
      front: 'Planta Guatire (T23-01 / T23-07), Taller (CAT 12,5 kVA), Galpón Guatire y Patio de Unidades',
      observedActivity:
        'Remoción de fibra de vidrio en T23-01 con palas anchas hasta ~80,0% acumulado (706,12 / 882,89 m²; 9 Big-Bags llenos), monitoreo 4 gases UNI-T UT334E+, mantenimiento y puesta operativa del generador Caterpillar 12,5 kVA, traslado y resguardo de 12 renglones de andamios y materiales al Galpón Guatire, aprobación de cierre del T23-07 para el 17/12/2026 y registro de 43 ítems de mantenimiento para 6 unidades de flota resguardadas hasta enero.',
      sihoConditions:
        'Inducción SIHO sobre peligros en espacios confinados, permisos de trabajo vigentes, monitoreo atmosférico 4 gases UNI-T UT334E+ (EX 0% LEL, O2 20,9% VOL, H2S 0 PPM, CO 0 PPM), ventilación forzada, iluminación con reflectores, EPP (bragas reflectivas y cascos de seguridad), señalización INFLAMABLE y extintor portátil en exterior del T23-01.',
      recordDateLabel: '16/12/2026',
      caption:
        'Reporte Diario Oficial — T23-01 (~80,0%), Generador CAT 12,5 kVA, Galpón Guatire y Flota (16/12/2026)',
    },
    photoWitnesses: REPORT_2026_12_16_PHOTOS,
    pdfFilename: 'REPORTE_DIARIO_ACTIVIDADES_16_12_2026_SGM.pdf',
    isOfficialSeed: true,
    seedVersion: 4,
    createdAt: '2026-12-16T22:30:00.000Z',
    updatedAt: '2026-12-17T09:18:00.000Z',
  },
  {
    id: 'rep-diario-2026-12-15',
    code: 'REP-DIARIO-20261215',
    revision: '01',
    dateYmd: '2026-12-15',
    dateLabel: '15/12/2026',
    executionDateLong: '15 de diciembre de 2026',
    asset: 'Tanque T23-01 y Patio de Unidades (Flota)',
    contractor: 'Inversora La Experta B.G., C.A.',
    activityMain: 'Remoción de Fibra T23-01 (77%) / Posicionamiento Flota (Cisterna, A45AW2R y A75ER1P)',
    technicalResidency: 'Ing. Danny Sánchez',
    managementCoord: 'Ing. Samuel Gill',
    plannerCoord: 'Ing. Yrania Blanco / Juan Álvarez',
    objective:
      'Durante la jornada del martes 15 de diciembre de 2026 se ejecutaron labores simultáneas en dos frentes operativos principales, iniciando con la charla diaria SIHO sobre «Seguridad y equipos de medición en espacio confinado» y el posicionamiento del personal a las 08:02 a. m.: (1) continuación progresiva de la remoción de fibra de vidrio en el fondo interno del Tanque T23-01 (Ø = 33,528 m), alcanzando un 77% de avance acumulado (+2% respecto al ~75% del 14/12/2026), respaldada con registros de campo y la comparativa de diagramas de medidas aproximadas (bloque sur escalonado de 49,0 m² nominales / ~42,0 m² netos por arco; +7,0 m² respecto a la franja base de 14 m × 3 m); y (2) posicionamiento y resguardo verificado en el Patio de Unidades de tres (3) unidades limpias y alineadas: camión cisterna blanco/azul, chuto Dongfeng blanco placa A45AW2R y chuto JAC K5 blanco placa A75ER1P.',
    useOfficialDailyFormat: true,
    reportTitle: 'REPORTE DIARIO DE ACTIVIDADES DE MANTENIMIENTO',
    activeFrontsLabel: 'Tanque T23-01 (Fondo Interno) y Patio de Unidades (Cisterna / Dongfeng A45AW2R / JAC K5 A75ER1P)',
    installationArea: 'Patio de Tanques (T23-01) y Patio de Unidades',
    planningSihoLabel: 'Ing. Yrania Blanco / Juan Álvarez',
    weatherCondition: 'Despejado / Parcialmente nublado; favorable para obra',
    keyProgressLabel: 'Avance Fibra T23-01:',
    keyProgressValue: '77% Ejecutado',
    operationalSynthesis:
      'La jornada del martes 15 de diciembre de 2026 se desarrolló bajo condiciones climáticas favorables en ambos frentes operativos. Previo al despliegue, se realizó la apertura de permisos de trabajo, la charla diaria SIHO con el tema «Seguridad y equipos de medición en espacio confinado», la verificación de atmósfera y ventilación forzada en el Tanque T23-01, reportándose el equipo en posición de trabajo a las 08:02 a. m. En el interior del Tanque T23-01 (cuadrilla base de 5 operarios) se ejecutó la continuación progresiva de la remoción de fibra de vidrio —respaldada con reportes de video a las 09:05 a. m. y 04:11 p. m., y fotografías a las 04:08 p. m.— alcanzando el 77% de avance acumulado (+2% frente al ~75% del lunes 14/12/2026). Las tomas internas evidencian corte limpio entre la cuadrícula remanente y las láminas de fondo despejadas entre columnas metálicas bajo iluminación artificial (reflector), herramienta eléctrica con cable, montículo de fibra escarificada apilada para recolección, dos tobos plásticos y operario equipado con braga ignífuga reflectiva y casco blanco. Para el control gráfico del fondo circular (Ø = 33,528 m; 882,89 m² totales), a las 09:34 a. m. se remitió el diagrama base (precisando a las 09:40 a. m. que son medidas aproximadas) con ambos laterales en «LISTO (COMPLETADO)», franja central de 14 m y banda sur de 3 m «EN PROCESO» (42,0 m² nominales / ~35,0 m² netos por arco); al cierre (05:52 p. m.) se envió el diagrama actualizado («Avance de hoy» del 15/12/2026, que conserva la etiqueta interna «LISTO (14/12/2026)») dividiendo la franja en 7,0 m × 4,0 m (izquierda) y 7,0 m × 3,0 m (derecha), con escalón de 1,0 m, para 49,0 m² nominales (~42,0 m² netos por arco; +7,0 m² adicionales). En paralelo, en el Patio de Unidades se confirmó el posicionamiento ordenado y resguardo de tres (3) unidades limpias sobre terreno desmalezado (reportes de Franklin / Logística a las 11:30 a. m. y 04:10 p. m.): camión cisterna blanco/azul (placa no legible en toma), chuto Dongfeng blanco placa A45AW2R (rotulado con RIF J-410856882 y RACDA N° 03-04-RTMDP-2025-12949) y chuto JAC K5 blanco placa A75ER1P, junto a un remolque lateral naranja.',
    kpiHighlights: [
      {
        value: '77%',
        title: 'Remoción Fibra de Vidrio (T23-01)',
        subtitle: 'Avance acumulado (+2% vs. ~75% del 14/12) · T23-01',
        tone: 'alert',
      },
      {
        value: '3 Unidades',
        title: 'Posicionamiento y Resguardo Flota',
        subtitle: 'Cisterna, Dongfeng A45AW2R y JAC K5 A75ER1P',
        tone: 'ok',
      },
      {
        value: '49,0 m²',
        title: 'Bloque Sur Aprox. (Franja 14 m)',
        subtitle: '7×4 m y 7×3 m (~42 m² netos) · +7,0 m² vs. base 3 m',
        tone: 'neutral',
      },
    ],
    chronologicalActivities: [
      {
        id: 'chr-20261215-1',
        timeRange: 'Previo a\n08:02 a. m.',
        frontEquipment: 'General / SIHO\nApertura y Charla',
        description:
          'Apertura de permisos de trabajo, charla diaria SIHO con el tema «Seguridad y equipos de medición en espacio confinado», verificación de atmósfera y ventilación forzada en Tanque T23-01 y validación de EPP completo. A las 08:02 a. m. el Ing. Danny Sánchez reporta al personal en posición de trabajo.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261215-2',
        timeRange: '09:05 a. m.\n04:11 p. m.',
        frontEquipment: 'Tanque T23-01\nFondo Interno',
        description:
          'Continuación progresiva de la remoción de fibra de vidrio en el fondo interno del Tanque T23-01 (reportes de video a las 09:05 a. m. y 04:11 p. m.; fotografías a las 04:08–04:09 p. m.). Entre columnas metálicas bajo iluminación artificial (reflector), se evidencia corte limpio entre la cuadrícula remanente y las láminas despejadas, montículo de fibra escarificada apilada para recolección, herramienta eléctrica con cable, dos tobos plásticos y operario con braga ignífuga reflectiva y casco blanco (cuadrilla base de 5 operarios).',
        statusAdvance: '77% Ejecutado\n(Remoción de Fibra)',
        statusTone: 'alert',
      },
      {
        id: 'chr-20261215-3',
        timeRange: '09:34 a. m.\n09:40 a. m.',
        frontEquipment: 'Tanque T23-01\nDiagrama Base',
        description:
          'Remisión del diagrama base de progreso del fondo circular del Tanque T23-01 (Ø = 33,528 m; 882,89 m² totales) por el Ing. Danny Sánchez (09:34 a. m.), aclarando a las 09:40 a. m. que corresponden a medidas aproximadas. Laterales «LISTO (COMPLETADO)», franja central de 14 m y banda sur naranja de 3 m «EN PROCESO» (42,0 m² nominales / ~35,0 m² netos por arco).',
        statusAdvance: 'Referencia\n(Aproximada)',
        statusTone: 'progress',
      },
      {
        id: 'chr-20261215-4',
        timeRange: '11:30 a. m.\n04:10 p. m.',
        frontEquipment: 'Patio de Unidades\nPosicionamiento Flota',
        description:
          'Reporte y confirmación vespertina de posicionamiento de flota en patio (Franklin / Logística: 11:30 a. m. «unidades posicionadas» y 04:10 p. m. confirmación final). Tres (3) unidades limpias y alineadas sobre patio desmalezado: camión cisterna blanco/azul (placa no legible en foto), chuto Dongfeng blanco placa A45AW2R (rotulación RIF J-410856882 · RACDA N° 03-04-RTMDP-2025-12949) y chuto JAC K5 blanco placa A75ER1P, con remolque naranja lateral y unidades en segunda fila.',
        statusAdvance: '3 Unidades\nPosicionadas',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261215-5',
        timeRange: '05:52 p. m.\n(Cierre)',
        frontEquipment: 'Tanque T23-01\nDiagrama y Cierre',
        description:
          'Emisión del diagrama actualizado de progreso por el Ing. Danny Sánchez («Avance de hoy» del 15/12/2026, medidas aproximadas) sobre la franja central de 14 m dividida en 7,0 m + 7,0 m: bloque sur escalonado de 4,0 m (izquierda) y 3,0 m (derecha), escalón de 1,0 m, totalizando 49,0 m² nominales (~42,0 m² netos por arco; +7,0 m² adicionales vs. base de 3 m). Nota gráfica: la imagen conserva la etiqueta interna «LISTO (14/12/2026)». Cierre formal de jornada y permisos de trabajo.',
        statusAdvance: 'Completado\n(+7,0 m² sur)',
        statusTone: 'ok',
      },
    ],
    environmentalContinuityNote:
      'Se mantiene estricto cumplimiento de los protocolos SIHO (charla diaria «Seguridad y equipos de medición en espacio confinado», monitoreo atmosférico y ventilación forzada continua) y de la línea base ambiental y de control de lodos del Tanque T23-01: 295 m³ dispuestos de 300 m³ extraídos (5 m³ remanentes por disponer), junto con el registro RACDA N° 03-04-RTMDP-2025-12949 visible en el chuto Dongfeng placa A45AW2R. La remoción de fibra de vidrio cierra la jornada en 77% de avance acumulado, manteniendo los residuos escarificados acopiados puntualmente en el fondo interno para su recolección y ensacado.',
    includeApprovalSignatures: true,
    activities: [
      {
        item: '01',
        activity: 'Permisología y Charla SIHO (Inicio 08:02 a. m.)',
        description:
          'Apertura de permisos de trabajo, charla diaria SIHO «Seguridad y equipos de medición en espacio confinado», verificación de atmósfera/ventilación forzada en T23-01 y posicionamiento del personal a las 08:02 a. m.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '02',
        activity: 'Remoción de Fibra de Vidrio — Tanque T23-01 (09:05 a. m. - 04:11 p. m.)',
        description:
          'Continuación progresiva de remoción de fibra entre columnas metálicas bajo iluminación artificial, corte limpio en zona despejada y acopio puntual de residuo con cuadrilla base de 5 operarios (77% acumulado; +2% vs. 14/12/2026).',
        statusLabel: '77% Ejecutado (Remoción de Fibra)',
        progressPct: 77,
      },
      {
        item: '03',
        activity: 'Control Gráfico de Progreso T23-01 (09:34 a. m. y 05:52 p. m.)',
        description:
          'Comparativa de diagramas con medidas aproximadas (Ø = 33,528 m): franja central de 14 m pasa del bloque sur base de 3 m (42,0 m² nom. / ~35,0 m² netos) al bloque escalonado de 7×4 m y 7×3 m (49,0 m² nom. / ~42,0 m² netos; +7,0 m² adicionales). Etiqueta interna del gráfico: «LISTO (14/12/2026)».',
        statusLabel: '49,0 m² nom. (+7,0 m²)',
        progressPct: 77,
      },
      {
        item: '04',
        activity: 'Patio de Unidades — Posicionamiento de Flota (11:30 a. m. y 04:10 p. m.)',
        description:
          'Verificación matutina y confirmación vespertina del resguardo y alineación de camión cisterna blanco/azul, chuto Dongfeng blanco placa A45AW2R (RIF J-410856882 · RACDA N° 03-04-RTMDP-2025-12949) y chuto JAC K5 blanco placa A75ER1P.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '05',
        activity: 'Cierre de Jornada y Reporte Gráfico (05:52 p. m.)',
        description:
          'Emisión del diagrama de avance de cierre («Avance de hoy» del 15/12/2026), resguardo de equipos/herramientas y cierre formal de permisos de trabajo.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
    ],
    sludgeMovements: [],
    fieldEvidence: {
      front: 'Patio de Tanques (T23-01) y Patio de Unidades (Flota)',
      observedActivity:
        'Charla SIHO («Seguridad y equipos de medición en espacio confinado»), continuación progresiva de remoción de fibra de vidrio en el fondo interno del Tanque T23-01 hasta 77% acumulado (respaldada con diagramas de medidas aproximadas: bloque sur escalonado de 49,0 m² nominales / +7,0 m²) y posicionamiento/resguardo de tres unidades de flota limpias y alineadas (cisterna blanco/azul, Dongfeng A45AW2R y JAC K5 A75ER1P).',
      sihoConditions:
        'Permisos de trabajo vigentes, charla SIHO «Seguridad y equipos de medición en espacio confinado», monitoreo atmosférico y ventilación forzada en T23-01, iluminación artificial con reflector, uso de EPP (braga ignífuga reflectiva y casco blanco) y rotulación RACDA N° 03-04-RTMDP-2025-12949 visible en Dongfeng A45AW2R.',
      recordDateLabel: '15/12/2026',
      caption: 'Reporte Diario Oficial — Tanque T23-01 (77%) y Posicionamiento de Flota (Cisterna / A45AW2R / A75ER1P) (15/12/2026)',
    },
    photoWitnesses: REPORT_2026_12_15_PHOTOS,
    pdfFilename: 'REPORTE_DIARIO_ACTIVIDADES_15_12_2026_SGM.pdf',
    isOfficialSeed: true,
    seedVersion: 2,
    createdAt: '2026-12-15T22:15:00.000Z',
    updatedAt: '2026-12-15T22:22:00.000Z',
  },
  {
    id: 'rep-diario-2026-12-14',
    code: 'REP-DIARIO-20261214',
    revision: '01',
    dateYmd: '2026-12-14',
    dateLabel: '14/12/2026',
    executionDateLong: '14 de diciembre de 2026',
    asset: 'Tanque T23-01 y Patio de Unidades (Flota)',
    contractor: 'Inversora La Experta B.G., C.A.',
    activityMain: 'Continuidad T23-01 (Fibra y Saneamiento) / Mantenimiento Preventivo Flota (Cisterna y Mack A89ED9P)',
    technicalResidency: 'Ing. Danny Sánchez',
    managementCoord: 'Ing. Samuel Gill',
    plannerCoord: 'Ing. Yrania Blanco / Juan Álvarez',
    objective:
      'Durante la jornada del lunes 14 de diciembre de 2026 se ejecutaron labores simultáneas en dos frentes operativos principales: (1) continuidad de la remoción mecánica de fibra de vidrio con rotomartillos eléctricos, barrido y saneamiento en el fondo interno del Tanque T23-01 con cuadrilla de 5 operarios bajo ventilación forzada e iluminación artificial, alcanzando un avance aproximado de 75% acumulado; y (2) jornada de mantenimiento preventivo y limpieza total de unidades de flota en patio (motor, chasis, interior profundo de cabina, exterior de cabina y cuerpo cisterna) sobre el camión cisterna azul y la unidad Vacuum Mack placa A89ED9P, junto con el control ambiental y verificación de Big-Bags (super-sacos) de residuos sólidos acopiados detrás de la unidad A89ED9P.',
    useOfficialDailyFormat: true,
    reportTitle: 'REPORTE DIARIO DE ACTIVIDADES DE MANTENIMIENTO',
    activeFrontsLabel: 'Tanque T23-01 (Fondo Interno) y Patio de Unidades (Cisterna Azul / Mack Vacuum A89ED9P)',
    installationArea: 'Patio de Tanques (T23-01) y Patio de Unidades',
    planningSihoLabel: 'Ing. Yrania Blanco / Juan Álvarez',
    weatherCondition: 'Despejado / Parcialmente nublado; favorable para obra',
    keyProgressLabel: 'Avance Fibra T23-01:',
    keyProgressValue: '~75% Ejecutado',
    operationalSynthesis:
      'La jornada del lunes 14 de diciembre de 2026 se desarrolló bajo condiciones climáticas favorables en ambos frentes operativos. En el Tanque T23-01 (alcance de Mantenimiento Preventivo: Limpieza e Inspección), una cuadrilla de cinco (5) operarios equipados con bragas ignífugas reflectivas, cascos, mascarillas y protección auditiva dio continuidad al picado y escarificación mecánica del revestimiento de fibra de vidrio en el fondo interno y perímetro de columnas de soporte mediante rotomartillos eléctricos, ejecutando simultáneamente el barrido y recolección de los residuos desprendidos sobre las láminas de piso bajo iluminación artificial y ventilación forzada continua, alcanzando un avance aproximado de 75% en la remoción (manteniendo la línea base de control de lodos de 295 m³ dispuestos de 300 m³ extraídos, 5 m³ remanentes). De forma paralela en el Patio de Unidades, se ejecutó la jornada de mantenimiento preventivo y limpieza total de las unidades operativas: lavado a presión con hidrolavadora y cepillado superior de escotillas/cuerpo de la unidad cisterna azul; limpieza profunda del interior de cabina (tablero, consola de motor y piso en unidad Mack Canada Inc.), motor, chasis y lavado externo con detergente de la unidad Vacuum Mack placa A89ED9P; y control físico de los Big-Bags (super-sacos con eslingas naranjas) llenos de residuos sólidos/sedimentos dispuestos detrás de la unidad Vacuum A89ED9P (con señalización UN Clase 3) para su gestión ambiental.',
    kpiHighlights: [
      {
        value: '~75%',
        title: 'Remoción Fibra de Vidrio (T23-01)',
        subtitle: 'Avance aproximado · 5 operarios (rotomartillo y barrido)',
        tone: 'alert',
      },
      {
        value: '2 Unidades',
        title: 'Mantenimiento Preventivo Flota',
        subtitle: 'Limpieza total (motor, chasis, cabina): Cisterna y A89ED9P',
        tone: 'ok',
      },
      {
        value: '295 m³ / 300 m³',
        title: 'Control Lodos y Big-Bags',
        subtitle: 'Super-sacos acopiados en Vacuum A89ED9P · 5 m³ disp.',
        tone: 'neutral',
      },
    ],
    chronologicalActivities: [
      {
        id: 'chr-20261214-1',
        timeRange: '07:30 a. m.\n08:00 a. m.',
        frontEquipment: 'General / SIHO\nApertura y Charla',
        description:
          'Apertura de permisos de trabajo, verificación de atmósfera confinada y ventilación forzada en Tanque T23-01, charla diaria SIHO sobre trabajo en espacios confinados, uso seguro de herramientas eléctricas e hidrolavadora a presión, y validación de EPP completo.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261214-2',
        timeRange: '08:15 a. m.\n11:45 a. m.',
        frontEquipment: 'Tanque T23-01\nFondo Interno',
        description:
          'Continuidad de escarificación mecánica de fibra de vidrio con rotomartillos eléctricos en base de columnas de soporte, combinada con barrido manual y recolección de residuos sueltos sobre el piso metálico del Tanque T23-01 por cuadrilla de 5 operarios con iluminación artificial y extracción forzada (~75% de avance aproximado).',
        statusAdvance: '~75% Ejecutado\n(Remoción de Fibra)',
        statusTone: 'alert',
      },
      {
        id: 'chr-20261214-3',
        timeRange: '09:30 a. m.\n11:30 a. m.',
        frontEquipment: 'Patio de Unidades\nCisterna Azul',
        description:
          'Mantenimiento preventivo de flota: limpieza integral de la unidad camión cisterna azul con dos operarios sobre la parte superior realizando cepillado de escotillas/lomo y lavado a presión con hidrolavadora en tanque, chasis y tren de rodaje bajo supervisión en patio.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261214-4',
        timeRange: '11:30 a. m.\n02:15 p. m.',
        frontEquipment: 'Patio de Unidades\nMack Vacuum A89ED9P',
        description:
          'Limpieza total preventiva en unidad Vacuum Mack (placa A89ED9P): desengrasado y lavado profundo de la parte interna de la cabina (tablero, consola central de motor y piso en unidad Mack Canada Inc.), limpieza de motor/chasis y enjabonado/lavado exterior de capó, parabrisas y puertas rotuladas (RIF J-410856882).',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261214-5',
        timeRange: '02:30 p. m.\n03:45 p. m.',
        frontEquipment: 'Patio de Unidades\nControl Big-Bags (A89ED9P)',
        description:
          'Verificación y control de estiba de los Big-Bags (super-sacos blancos con eslingas naranjas) llenos de residuos sólidos/sedimentos recuperados dispuestos detrás de la unidad Vacuum placa A89ED9P (con rombo reglamentario UN Clase 3), asegurando contención ordenada para traslado y disposición ambiental.',
        statusAdvance: 'Acopio\nVerificado',
        statusTone: 'progress',
      },
      {
        id: 'chr-20261214-6',
        timeRange: '03:45 p. m.\n04:15 p. m.',
        frontEquipment: 'General / Cierre\nSIHO y Logística',
        description:
          'Orden y limpieza final en frente del Tanque T23-01 y Patio de Unidades, resguardo de rotomartillos e hidrolavadora y cierre formal de permisos de trabajo de la jornada.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
    ],
    environmentalContinuityNote:
      'Se mantiene estricto cumplimiento de los protocolos SIHO y RACDA en el manejo de residuos sólidos contenidos en Big-Bags (super-sacos acopiados detrás de unidad Vacuum placa A89ED9P) y en la ventilación forzada continua durante la remoción de fibra de vidrio en el Tanque T23-01 (~75% de avance aproximado acumulado; balance de lodos T23-01: 295 m³ enviados de 300 m³ extraídos, 5 m³ por disponer). Con el mantenimiento preventivo integral de motor, chasis, cabinas y cuerpos cisternas se garantiza la disponibilidad operativa y presentación reglamentaria de las unidades de flota.',
    includeApprovalSignatures: true,
    activities: [
      {
        item: '01',
        activity: 'Permisología, Ventilación Forzada y Charla SIHO (07:30 a. m.)',
        description:
          'Apertura de permisos de trabajo, monitoreo atmosférico en T23-01, charla SIHO diaria y verificación de EPP del personal.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '02',
        activity: 'Remoción de Fibra y Barrido de Fondo Tanque T23-01 (08:15 - 11:45 a. m.)',
        description:
          'Picado mecánico con rotomartillos alrededor de columnas internas y barrido/recolección de residuos sobre piso del T23-01 con cuadrilla de 5 operarios (~75% de avance aproximado).',
        statusLabel: '~75% Ejecutado',
        progressPct: 75,
      },
      {
        item: '03',
        activity: 'Patio de Unidades — Lavado Integral Cisterna Azul (09:30 - 11:30 a. m.)',
        description:
          'Cepillado superior en escotillas y lavado a presión con hidrolavadora en tanque, chasis y tren de rodaje bajo supervisión.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '04',
        activity: 'Patio de Unidades — Limpieza Total Mack Vacuum A89ED9P (11:30 a. m. - 02:15 p. m.)',
        description:
          'Desengrasado y lavado profundo interno de cabina (tablero, consola y piso), motor, chasis y exterior completo de la unidad Vacuum A89ED9P.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '05',
        activity: 'Control Ambiental de Big-Bags y Cierre de Jornada (02:30 - 04:15 p. m.)',
        description:
          'Inspección de Big-Bags con residuos sólidos detrás de unidad A89ED9P (UN Clase 3), resguardo de equipos y cierre formal de permisos.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
    ],
    sludgeMovements: [],
    fieldEvidence: {
      front: 'Patio de Tanques (T23-01) y Patio de Unidades (Flota)',
      observedActivity:
        'Continuidad de remoción mecánica de fibra de vidrio (~75% de avance aproximado) y barrido en fondo del Tanque T23-01; lavado preventivo total (motor, chasis, interior y exterior de cabina) de Cisterna Azul y Vacuum Mack placa A89ED9P; y control de Big-Bags acopiados.',
      sihoConditions:
        'Permisos de trabajo vigentes, ventilación forzada e iluminación artificial en T23-01, uso completo de EPP (bragas ignífugas reflectivas, cascos, mascarillas y protección auditiva) y señalización UN Clase 3 en unidad A89ED9P.',
      recordDateLabel: '14/12/2026',
      caption: 'Reporte Diario Oficial — Tanque T23-01 y Mantenimiento Flota (Cisterna / Mack A89ED9P) (14/12/2026)',
    },
    photoWitnesses: REPORT_2026_12_14_PHOTOS,
    pdfFilename: 'REPORTE_DIARIO_ACTIVIDADES_14_12_2026_SGM.pdf',
    isOfficialSeed: true,
    seedVersion: 5,
    createdAt: '2026-12-14T17:30:00.000Z',
    updatedAt: '2026-12-14T19:15:00.000Z',
  },
  {
    id: 'rep-diario-2026-12-11',
    code: 'REP-DIARIO-20261211',
    revision: '01',
    dateYmd: '2026-12-11',
    dateLabel: '11/12/2026',
    executionDateLong: '11 de diciembre de 2026',
    asset: 'Tanque T23-01, Patio de Unidades y Gestión SIHO',
    contractor: 'Inversora La Experta B.G., C.A.',
    activityMain: 'Continuidad T23-01 / Lavado Supervacuum y Dongfeng A91BH1R / Capacitación SIHO',
    technicalResidency: 'Ing. Danny Sánchez',
    managementCoord: 'Ing. Samuel Gill',
    plannerCoord: 'Ing. Yrania Blanco / Juan Álvarez',
    objective:
      'Durante la jornada del viernes 11 de diciembre de 2026, condicionada por lluvias intermitentes y precipitaciones fuertes en horas de la tarde, se ejecutaron actividades preventivas y de gestión SIHO en planta y patio de unidades: charla de inducción sobre movimientos sísmicos (post-sismo 4.9 del 10/12), conversatorio y capacitación de trabajos en altura, recopilación de datos para la Evaluación de Desempeño Anexo C, entrega de reconocimiento al Trabajador del Mes (Sr. José Subero), continuidad operativa en el frente del Tanque T23-01 entre pausas por lluvia, lavado integral de la parte trasera del Supervacuum y limpieza de la unidad camión plataforma Dongfeng placa A91BH1R.',
    useOfficialDailyFormat: true,
    reportTitle: 'REPORTE DIARIO DE ACTIVIDADES DE MANTENIMIENTO',
    activeFrontsLabel: 'Tanque T23-01, Patio de Unidades (Flota) y Gestión SIHO',
    installationArea: 'Patio de Tanques (T23-01) y Patio de Unidades',
    planningSihoLabel: 'Ing. Yrania Blanco / Juan Álvarez',
    weatherCondition: 'Lluvioso intermitente (pausa 09:55 a. m. y lluvia fuerte 02:08 - 02:53 p. m.)',
    keyProgressLabel: 'Frentes / Capacitación:',
    keyProgressValue: 'Limp. Flota + Inducción SIHO',
    operationalSynthesis:
      'La jornada del viernes 11 de diciembre de 2026 estuvo marcada por condiciones meteorológicas adversas de lluvia recurrente en el área de planta. Desde las 07:00 a. m. se realizó la coordinación pre-jornada y se confirmó la operatividad segura tras el sismo de magnitud 4.9 registrado el 10/12/2026 (5:25 p. m.), impartiendo a las 07:29 a. m. la charla de capacitación SIHO sobre actuación ante movimientos sísmicos/telúricos y el conversatorio técnico de Trabajos en Altura, además de continuar el levantamiento de evidencias de campo para la Evaluación de Desempeño Anexo C. En el frente del Tanque T23-01 (alcance de Mantenimiento Preventivo: Limpieza e Inspección), el Ing. Danny Sánchez lideró la apertura matutina, debiendo aplicar pausas preventivas de seguridad por precipitaciones a las 09:55 a. m. y entre las 02:08 y 02:53 p. m. (manteniendo la línea base acumulada de 73,5 % de remoción de fibra, 8 1/4 Big-Bags llenos, ~18 Big-Bags disponibles en galpón y control de lodos de 295 m³ enviados de 300 m³ extraídos). En el Patio de Unidades, pese a la lluvia, se completó el lavado integral de toda la parte trasera de la unidad Supervacuum (02:51 p. m.) y se ejecutó la limpieza del camión plataforma Dongfeng placa A91BH1R (04:58 p. m.).',
    kpiHighlights: [
      {
        value: '2 Unidades',
        title: 'Descontaminación Flota (Patio)',
        subtitle: 'Parte trasera Supervacuum y plataforma Dongfeng A91BH1R',
        tone: 'ok',
      },
      {
        value: 'SIHO + Anexo C',
        title: 'Sismo 4.9 / Altura / Reconocimiento',
        subtitle: 'Charlas preventivas y Trabajador del Mes: José Subero',
        tone: 'ok',
      },
      {
        value: '295 m³ / 300 m³',
        title: 'Control de Lodos y Fibra (T23-01)',
        subtitle: 'Base 73,5 % fibra (8 1/4 Big-Bags) · 5 m³ por disponer',
        tone: 'neutral',
      },
    ],
    chronologicalActivities: [
      {
        id: 'chr-20261211-1',
        timeRange: '07:00 a. m.',
        frontEquipment: 'General / Gerencia\ny Coordinación SIHO',
        description:
          'Coordinación pre-jornada entre Gerencia (Ing. Samuel Gill), Residencia (Ing. Danny Sánchez), SIHO (Juan Álvarez) y Logística (Sr. Franklin). Verificación de condiciones seguras tras sismo de 4.9 del 10/12/2026 y alerta preventiva por pronóstico lluvioso en planta.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261211-2',
        timeRange: '07:29 a. m.',
        frontEquipment: 'General / SIHO\nCapacitación y Anexo C',
        description:
          'Ejecución de charla de capacitación e inducción SIHO sobre «Movimiento Sísmico / Movimientos Telúricos: cómo debemos actuar», conversatorio y capacitación sobre «Trabajos en Altura» con respaldo audiovisual, y recopilación de datos en campo para la Evaluación de Desempeño Anexo C.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261211-3',
        timeRange: '07:38 a. m.',
        frontEquipment: 'Tanque T23-01\nFrente de Obra',
        description:
          'Inicio y desarrollo matutino de labores en el frente del Tanque T23-01 bajo alcance de Mantenimiento Preventivo (Limpieza e Inspección) con supervisión en sitio del Ing. Danny Sánchez y registro audiovisual de campo.',
        statusAdvance: 'En Ejecución\n(Base 73,5 %)',
        statusTone: 'progress',
      },
      {
        id: 'chr-20261211-4',
        timeRange: '09:55 a. m.\n11:32 a. m.',
        frontEquipment: 'Tanque T23-01\nControl Climático',
        description:
          'Pausa operativa preventiva por precipitaciones sobre el patio de tanques, resguardando equipos eléctricos y personal bajo protocolo SIHO hasta mejorar la condición climática.',
        statusAdvance: 'Pausa Preventiva\npor Lluvia',
        statusTone: 'alert',
      },
      {
        id: 'chr-20261211-5',
        timeRange: '10:20 a. m.\n10:43 a. m.',
        frontEquipment: 'Patio de Unidades\nAcondicionamiento Flota',
        description:
          'Desarrollo de jornada continua de limpieza, lavado y descontaminación de unidades asignadas en el Patio de Unidades por cuadrilla operativa (Sr. Franklin).',
        statusAdvance: 'En Proceso',
        statusTone: 'progress',
      },
      {
        id: 'chr-20261211-6',
        timeRange: '11:33 a. m.',
        frontEquipment: 'Tanque T23-01\nVentana Operativa',
        description:
          'Reanudación de actividades en el frente del Tanque T23-01 aprovechando ventana de cese temporal de lluvia, dando continuidad a las labores preventivas programadas con soporte en sitio.',
        statusAdvance: 'Reanudado',
        statusTone: 'progress',
      },
      {
        id: 'chr-20261211-7',
        timeRange: '02:08 p. m.\n02:53 p. m.',
        frontEquipment: 'Patio de Unidades\nSupervacuum y T23-01',
        description:
          'A pesar de lluvias fuertes y recurrentes en planta (02:08 p. m. y 02:53 p. m.) que motivaron nueva restricción en frentes abiertos del T23-01, la cuadrilla de Patio de Unidades culminó exitosamente el lavado completo de toda la parte trasera de la unidad Supervacuum (02:51 p. m.).',
        statusAdvance: 'Supervacuum\nLavado / Lluvia',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261211-9',
        timeRange: '04:58 p. m.',
        frontEquipment: 'Patio de Unidades\nDongfeng A91BH1R',
        description:
          'Ejecución de limpieza y lavado integral de la unidad camión plataforma Dongfeng, placa A91BH1R, en el Patio de Unidades al cierre de la jornada vespertina.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
    ],
    environmentalContinuityNote:
      'Jornada condicionada por precipitaciones intermitentes y lluvia fuerte vespertina en planta; se priorizó el resguardo preventivo del personal en espacios expuestos del Tanque T23-01 (manteniendo la línea base de 73,5 % en remoción de fibra, 8 1/4 Big-Bags llenos, ~18 Big-Bags en existencia en galpón y balance de lodos de 295 m³ enviados / 300 m³ extraídos, 5 m³ por disponer). Se reforzó la cultura preventiva mediante las charlas de Movimiento Sísmico y Trabajos en Altura, la recopilación de soportes para Evaluación de Desempeño Anexo C, el reconocimiento al Trabajador del Mes (Sr. José Subero) y la limpieza ejecutada en las unidades Supervacuum y plataforma Dongfeng placa A91BH1R.',
    includeApprovalSignatures: true,
    activities: [
      {
        item: '01',
        activity: 'Coordinación Pre-Jornada y Alerta Climática (07:00 a. m.)',
        description:
          'Verificación de operatividad segura tras sismo de 4.9 del 10/12/2026 y medidas preventivas por jornada lluviosa en planta.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '02',
        activity: 'Capacitaciones SIHO: Movimiento Sísmico y Trabajos en Altura (07:29 a. m.)',
        description:
          'Inducción ante movimientos sísmicos/telúricos, conversatorio de Trabajos en Altura y recopilación de datos para Evaluación de Desempeño Anexo C.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '03',
        activity: 'Continuidad Frente Tanque T23-01 con Pausas por Lluvia (07:38 a. m. - 02:53 p. m.)',
        description:
          'Ejecución de labores preventivas en ventana climática (07:38 a. m. y 11:33 a. m.) con pausas de seguridad por precipitaciones (09:55 a. m. y 02:08-02:53 p. m.); línea base 73,5 % fibra y 8 1/4 Big-Bags.',
        statusLabel: 'Condicionado por Lluvia',
        progressPct: 73.5,
      },
      {
        item: '04',
        activity: 'Patio de Unidades — Lavado Trasero Supervacuum (10:20 a. m. - 02:51 p. m.)',
        description:
          'Acondicionamiento en patio y culminación del lavado integral de toda la parte trasera de la unidad Supervacuum pese a lluvias recurrentes.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '05',
        activity: 'Patio de Unidades — Limpieza Dongfeng Plataforma A91BH1R (04:58 p. m.)',
        description:
          'Ejecución de lavado y acondicionamiento de la unidad camión plataforma Dongfeng, placa A91BH1R, al cierre de jornada.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
    ],
    sludgeMovements: [],
    fieldEvidence: {
      front: 'Patio de Tanques (T23-01), Patio de Unidades y Área SIHO',
      observedActivity:
        'Charlas SIHO (Movimiento Sísmico y Trabajos en Altura), Evaluación Anexo C, reconocimiento al Trabajador del Mes (Sr. José Subero), continuidad T23-01 entre pausas por lluvia, lavado trasero del Supervacuum y limpieza de camión Dongfeng placa A91BH1R.',
      sihoConditions:
        'Protocolos post-sismo 4.9 activos, pausas preventivas de seguridad por lluvias intensas (09:55 a. m. y 02:08 - 02:53 p. m.), capacitación en Trabajos en Altura y registro Anexo C.',
      recordDateLabel: '11/12/2026',
      caption: 'Reporte Diario Oficial — T23-01, Patio de Unidades (Supervacuum / Dongfeng A91BH1R) y SIHO (11/12/2026)',
    },
    photoWitnesses: REPORT_2026_12_11_PHOTOS,
    pdfFilename: 'REPORTE_DIARIO_ACTIVIDADES_11_12_2026_SGM.pdf',
    isOfficialSeed: true,
    seedVersion: 4,
    createdAt: '2026-12-11T17:30:00.000Z',
    updatedAt: '2026-12-11T18:40:00.000Z',
  },
  {
    id: 'rep-diario-2026-12-10',
    code: 'REP-DIARIO-20261210',
    revision: '01',
    dateYmd: '2026-12-10',
    dateLabel: '10/12/2026',
    executionDateLong: '10 de diciembre de 2026',
    asset: 'Tanque T23-01, Tanque T23-04 y Patio de Unidades',
    contractor: 'Inversora La Experta B.G., C.A.',
    activityMain: 'Remoción Fibra T23-01 / Inventario Válvulas T23-04 / Descontaminación Flota',
    technicalResidency: 'Ing. Danny Sánchez',
    managementCoord: 'Ing. Samuel Gill',
    plannerCoord: 'Ing. Yrania Blanco / Juan Álvarez',
    objective:
      'Durante la jornada del jueves 10 de diciembre de 2026 se ejecutaron labores técnicas y operativas en tres frentes principales: remoción mecánica de fibra de vidrio en el Tanque T23-01 (73,5 % de avance acumulado; 8 1/4 Big-Bags llenos + material apilado), levantamiento e inventario físico técnico al 100% de válvulas, manholes y puesta a tierra del Tanque T23-04 dentro del alcance inicial de Mantenimiento Preventivo (Limpieza e Inspección), y limpieza y descontaminación externa con trajes Tyvek de batea A94CT1D y flota vacuum en el Patio de Unidades.',
    useOfficialDailyFormat: true,
    reportTitle: 'REPORTE DIARIO DE ACTIVIDADES DE MANTENIMIENTO',
    activeFrontsLabel: 'Tanque T23-01, Tanque T23-04 (Mant. Preventivo: Limpieza e Inspección) y Patio de Unidades',
    installationArea: 'Patio de Tanques (T23-01 / T23-04) y Patio Unidades',
    planningSihoLabel: 'Ing. Yrania Blanco / Juan Álvarez',
    weatherCondition: 'Parcialmente nublado; favorable para obra',
    keyProgressLabel: 'Avance Fibra T23-01:',
    keyProgressValue: '73,5 % Ejecutado',
    operationalSynthesis:
      'Durante la jornada del jueves 10 de diciembre de 2026 se inició a las 07:30 a. m. con la charla interna de seguridad (SIHO) y de 08:00 a. m. a 08:36 a. m. con la charla de seguridad PDVSA, ejecutando posteriormente labores hasta las 04:00 p. m. en tres frentes principales: (1) En el Tanque T23-01 se dio continuidad al picado, escarificación mecánica y recolección en tobos del revestimiento de fibra de vidrio en el fondo interno bajo ventilación forzada, iluminación artificial y EPP completo, alcanzando un 73,5 % de avance acumulado con 8 1/4 Big-Bags llenos más material apilado para el día de hoy (disponiendo en existencia en el galpón de aproximadamente 18 Big-Bags para la colecta de fibra de vidrio del T23-01; control de lodos: 295 m³ enviados / 300 m³ extraídos y 5 m³ por disponer); (2) En el Tanque T23-04, cuyo alcance inicial corresponde a Mantenimiento Preventivo (Limpieza e Inspección), se efectuó el levantamiento e inventario físico detallado de válvulas principales (ACV VEN 20" y 14" Clase 150 WCB con bypass, MAP ANACO con cadena, válvulas de bola Clase 150 WCB DN 150 y válvulas OS&Y auxiliares), bocas de visita y puesta a tierra desconectada como línea base previa a su limpieza e inspección; y (3) En el Patio de Unidades se realizó la limpieza interna con pala y lavado/descontaminación externa con detergente y agua a presión de la batea naranja (Placa A94CT1D / RACDA 03-04-RTMDP-2025-12949) y unidades vacuum por personal con trajes Tyvek.',
    kpiHighlights: [
      {
        value: '73,5 %',
        title: 'Remoción Fibra de Vidrio (T23-01)',
        subtitle: '8 1/4 Big-Bags llenos + material apilado | ~18 Big-Bags disp. en galpón',
        tone: 'alert',
      },
      {
        value: '100% Inventario',
        title: 'T23-04 (Prev.: Limp. e Insp.) y Flota',
        subtitle: 'Válvulas (20", 14", 6"), manholes y descontaminación flota',
        tone: 'ok',
      },
      {
        value: '295 m³ / 300 m³',
        title: 'Control de Lodos (T23-01)',
        subtitle: '295 m³ enviados; 5 m³ por disponer',
        tone: 'neutral',
      },
    ],
    chronologicalActivities: [
      {
        id: 'chr-20261210-1',
        timeRange: '07:30 a. m.\n07:55 a. m.',
        frontEquipment: 'General / SIHO\nCharla Interna',
        description:
          'Charla interna de seguridad (SIHO), apertura de permisos de trabajo, revisión de análisis de riesgos en sitio y verificación de equipos de protección personal (EPP) previo al inicio de jornada.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261210-2',
        timeRange: '08:00 a. m.\n08:36 a. m.',
        frontEquipment: 'General / SIHO\nCharla PDVSA y Logística',
        description:
          'Participación en charla de seguridad industrial dictada por PDVSA (08:00 a. m. a 08:36 a. m.) y traslado logístico de conos viales, barreras plásticas de seguridad y termos de hidratación en camión de plataforma hacia el área de tanques.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261210-3',
        timeRange: '08:45 a. m.\n11:30 a. m.',
        frontEquipment: 'Tanque T23-01\nFondo Interno',
        description:
          'Continuación del picado y escarificación mecánica del revestimiento de fibra de vidrio en piso interno y perímetro de columnas de soporte mediante rotomartillos eléctricos, con iluminación artificial, extracción/ventilación forzada, recolección en tobos y uso completo de EPP.',
        statusAdvance: '73,5 % Ejecutado',
        statusTone: 'alert',
      },
      {
        id: 'chr-20261210-4',
        timeRange: '11:30 a. m.\n01:15 p. m.',
        frontEquipment: 'Tanque T23-04\nInventario Válvulas\nPrincipales',
        description:
          'Inspección técnica y registro fotográfico de válvulas de compuerta vástago saliente (OS&Y) bridadas en líneas de entrada y salida: válvulas marca ACV VEN en acero fundido WCB, Clase 150, diámetros nominales 20" (H69) y 14" (F02) equipadas con sistema de bypass de tubería galvanizada y válvulas auxiliares; más válvula bridada MAP ANACO accionada por cadena.',
        statusAdvance: 'Inventariado\n(100%)',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261210-5',
        timeRange: '01:15 p. m.\n02:15 p. m.',
        frontEquipment: 'Tanque T23-04\nBoquillas, Manholes\ny Aterramiento',
        description:
          'Levantamiento de válvulas de bola bridadas marca ACV (WCB, Clase 150, DN 150 / 6") con palanca en boquilla inferior y descarga de drenaje (\'AGUA TECHO\'); inspección de dos (2) bocas de visita (manholes) circulares de 24 espárragos con corrosión superficial en pernería/juntas y verificación de conductor de puesta a tierra desconectado en la base del tanque (alcance inicial: Mantenimiento Preventivo — Limpieza e Inspección).',
        statusAdvance: 'Alcance Preventivo\n(Limp. e Insp.)',
        statusTone: 'progress',
      },
      {
        id: 'chr-20261210-6',
        timeRange: '02:15 p. m.\n03:05 p. m.',
        frontEquipment: 'Patio de Unidades\nBatea A94CT1D',
        description:
          'Remoción manual con pala de residuos sólidos y sedimentos acumulados en el interior de la tolva de la batea naranja (Placa A94CT1D / RACDA N° 03-04-RTMDP-2025-12949), seguido de fregado con cepillo, detergente desengrasante y enjuague externo por personal equipado con traje Tyvek.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261210-7',
        timeRange: '03:05 p. m.\n03:45 p. m.',
        frontEquipment: 'Patio de Unidades\nFlota Vacuum',
        description:
          'Lavado externo a presión y descontaminación de unidades cisterna vacuum (unidad roja/plata con RACDA N° 03-04-RTMDP-2025-12949 y unidad vacuum negra), incluyendo limpieza de compuertas traseras, mangueras y accesorios por cuadrilla con protección química Tyvek.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261210-8',
        timeRange: '03:45 p. m.\n04:00 p. m.',
        frontEquipment: 'Tanque T23-01\nAcopio y Ambiente',
        description:
          'Contabilización al cierre de jornada de 8 1/4 Big-Bags llenos de fibra de vidrio más material apilado para el día de hoy en el Tanque T23-01; verificación de existencia en el galpón con aproximadamente 18 Big-Bags disponibles para la colecta de fibra de vidrio del T23-01 y cierre formal de permisos de trabajo.',
        statusAdvance: '8 1/4 Big-Bags\n+ Apilado',
        statusTone: 'progress',
      },
    ],
    technicalInventory: {
      title: 'RESUMEN DE INVENTARIO TÉCNICO — TANQUE T23-04 (MANT. PREVENTIVO: LIMPIEZA E INSPECCIÓN)',
      rows: [
        {
          item: '1',
          component: 'Válvula Compuerta Bridada (Línea Principal Entrada)',
          specification: 'ACV VEN (H69) | 20" | Clase 150 | Acero WCB',
          conditionAction:
            'Vástago saliente (OS&Y) con volante manual y circuito bypass galvanizado. Pintura desgastada y corrosión superficial en pernería.',
        },
        {
          item: '2',
          component: 'Válvula Compuerta Bridada (Línea Principal Salida)',
          specification: 'ACV VEN (F02) | 14" | Clase 150 | Acero WCB',
          conditionAction:
            'Vástago saliente (OS&Y) con volante manual y circuito bypass. Desprendimiento localizado de recubrimiento y oxidación en cuerpo.',
        },
        {
          item: '3',
          component: 'Válvula Compuerta Bridada con Operador de Cadena',
          specification: 'MAP ANACO | Bridada Clase 150',
          conditionAction:
            'Operador de cadena instalado en volante; puntos de corrosión en bonete, espárragos y tuercas de unión bridada.',
        },
        {
          item: '4',
          component: 'Válvulas de Bola Bridadas (Drenaje / Agua Techo)',
          specification: 'ACV | DN 150 (6") | Clase 150 | Acero WCB',
          conditionAction:
            "Accionamiento por palanca manual; una acoplada en boquilla inferior y otra en descarga libre 'AGUA TECHO'. Requieren servicio y pintura.",
        },
        {
          item: '5',
          component: 'Válvulas Auxiliares en Bypass y Cajetín',
          specification: 'Compuerta OS&Y Roscadas (1/2" - 2")',
          conditionAction:
            'Corrosión avanzada en vástagos roscados, volantes y prensaestopas; cajetín metálico con oxidación interna.',
        },
        {
          item: '6',
          component: 'Bocas de Visita (Manholes) y Puesta a Tierra',
          specification: '2 Manholes Circulares (24 espárragos c/u) + Cable Cu',
          conditionAction:
            'Espárragos y tuercas con oxidación; cable de puesta a tierra desprendido de su conector en la envolvente inferior del tanque.',
        },
      ],
    },
    environmentalContinuityNote:
      'Se dispone en existencia en el galpón aproximadamente 18 Big-Bags disponibles para la colecta de la fibra de vidrio del T23-01, contabilizándose 8 1/4 Big-Bags llenos + material apilado para el día de hoy (73,5 % de avance acumulado en remoción; control de lodos T23-01: 295 m³ enviados / 300 m³ extraídos, 5 m³ por disponer). Se mantiene estricto cumplimiento de los protocolos SIHO y RACDA en el lavado de unidades de transporte de desechos y en la remoción confinada de fibra de vidrio. Con base en el inventario físico levantado en el Tanque T23-04 (cuyo alcance inicial corresponde a Mantenimiento Preventivo: Limpieza e Inspección), se planifica la limpieza, inspección técnica, servicio preventivo de válvulas/pernería, retoque de recubrimiento y normalización del sistema de puesta a tierra.',
    includeApprovalSignatures: true,
    activities: [
      {
        item: '01',
        activity: 'Charla Interna SIHO y Permisología (07:30 a. m.)',
        description:
          'Charla interna de seguridad (SIHO), apertura de permisos de trabajo y verificación de EPP previo al inicio de jornada.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '02',
        activity: 'Charla de Seguridad PDVSA y Logística (08:00 - 08:36 a. m.)',
        description:
          'Participación en charla de seguridad dictada por PDVSA (08:00 a 08:36 a. m.) y traslado de conos viales, barreras plásticas y termos al área de tanques.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '03',
        activity: 'Remoción Fibra de Vidrio Tanque T23-01 (08:45 - 11:30 a. m.)',
        description:
          'Picado y escarificación mecánica de fibra de vidrio en piso y columnas bajo ventilación forzada, reflectores y EPP (8 1/4 Big-Bags llenos + material apilado; ~18 Big-Bags disp. en galpón).',
        statusLabel: '73,5 % Ejecutado',
        progressPct: 73.5,
      },
      {
        item: '04',
        activity: 'Tanque T23-04 — Inventario Válvulas Principales (11:30 a. m. - 01:15 p. m.)',
        description:
          'Levantamiento de válvulas ACV VEN 20" (H69) y 14" (F02) Clase 150 WCB con bypass y válvula MAP ANACO con cadena.',
        statusLabel: 'Inventariado (100%)',
        progressPct: 100,
      },
      {
        item: '05',
        activity: 'Tanque T23-04 — Boquillas, Manholes y Aterramiento (01:15 - 02:15 p. m.)',
        description:
          'Levantamiento de válvulas de bola ACV DN 150 (6"), 2 manholes de 24 espárragos y verificación de puesta a tierra dentro del alcance preventivo (Limpieza e Inspección).',
        statusLabel: 'Alcance Preventivo (Limp. e Insp.)',
        progressPct: 100,
      },
      {
        item: '06',
        activity: 'Patio de Unidades — Batea A94CT1D (02:15 - 03:05 p. m.)',
        description:
          'Remoción manual de residuos en tolva, fregado con detergente desengrasante y enjuague externo con traje Tyvek.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '07',
        activity: 'Patio de Unidades — Flota Vacuum (03:05 - 03:45 p. m.)',
        description:
          'Lavado externo a presión y descontaminación de unidades cisterna vacuum roja/plata y negra con protección Tyvek.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '08',
        activity: 'Acopio Big-Bags T23-01 y Cierre de Jornada (03:45 - 04:00 p. m.)',
        description:
          'Registro de 8 1/4 Big-Bags llenos + material apilado, verificación de ~18 Big-Bags disponibles en galpón para colecta de fibra de vidrio del T23-01 y cierre de permisos.',
        statusLabel: '8 1/4 Big-Bags + Apilado',
        progressPct: 100,
      },
    ],
    sludgeMovements: [],
    fieldEvidence: {
      front: 'Patio de Tanques (T23-01 / T23-04) y Patio Unidades',
      observedActivity:
        'Remoción mecánica continua de fibra de vidrio en Tanque T23-01 (73,5 %; 8 1/4 Big-Bags llenos + material apilado; ~18 Big-Bags en galpón), inventario técnico en Tanque T23-04 (Mant. Preventivo: Limpieza e Inspección) y descontaminación de batea A94CT1D y flota vacuum.',
      sihoConditions:
        'Charla interna SIHO (07:30 a. m.), charla PDVSA (08:00-08:36 a. m.), permisos vigentes hasta las 04:00 p. m., protocolo RACDA N° 03-04-RTMDP-2025-12949, ventilación forzada y trajes Tyvek.',
      recordDateLabel: '10/12/2026',
      caption: 'Reporte Diario Oficial — T23-01, T23-04 (Mant. Preventivo: Limpieza e Inspección) y Patio de Unidades (10/12/2026)',
    },
    photoWitnesses: REPORT_2026_12_10_PHOTOS,
    referencePdfPath: OFFICIAL_DAILY_ACTIVITIES_2026_12_10_PDF_PATH,
    pdfFilename: 'REPORTE_DIARIO_ACTIVIDADES_10_12_2026_SGM.pdf',
    isOfficialSeed: true,
    seedVersion: 3,
    createdAt: '2026-12-10T18:00:00.000Z',
    updatedAt: '2026-12-10T22:40:00.000Z',
  },
  {
    id: 'rep-diario-2026-12-09',
    code: 'REP-DIARIO-20261209',
    revision: '01',
    dateYmd: '2026-12-09',
    dateLabel: '09/12/2026',
    executionDateLong: '09 de diciembre de 2026',
    asset: 'Tanque T23-01 y Tanque T23-07',
    contractor: 'Inversora La Experta B.G., C.A.',
    activityMain: 'Remoción Fibra T23-01 / Válvula Check Sumidero T23-07',
    technicalResidency: 'Ing. Danny Sánchez',
    managementCoord: 'Ing. Samuel Gill',
    plannerCoord: INSTITUTIONAL_META.planificador,
    objective:
      'Durante la jornada del miércoles 09 de diciembre de 2026 se ejecutaron labores simultáneas en dos frentes principales: drenaje, secado y montaje de válvula check bridada en el sumidero del Tanque T23-07, y remoción mecánica de fibra de vidrio en piso interno del Tanque T23-01 (73% de avance acumulado).',
    useOfficialDailyFormat: true,
    reportTitle: 'REPORTE DIARIO DE ACTIVIDADES DE MANTENIMIENTO',
    activeFrontsLabel: 'Tanque T23-01 y Tanque T23-07',
    installationArea: 'Patio de Tanques (T23-01 / T23-07)',
    planningSihoLabel: 'Ing. Yrania Blanco / Juan Álvarez',
    weatherCondition: 'Lluvia matutina; despejado tarde',
    keyProgressLabel: 'Avance Fibra T23-01:',
    keyProgressValue: '73% Ejecutado',
    operationalSynthesis:
      'Durante la jornada del miércoles 09 de diciembre de 2026 se ejecutaron labores simultáneas en dos frentes principales. En el Tanque T23-07 se realizó el drenaje y secado del agua acumulada por lluvias matutinas alrededor del sumidero para acondicionar la superficie previa a pintura, seguido del montaje, alineación y apriete cruzado de la válvula check bridada verificando su sentido de flujo. En el Tanque T23-01 continuó la remoción mecánica de fibra de vidrio en piso interno, alcanzando un 73% de avance acumulado y contabilizando 8 Big-Bags llenos en exterior para disposición ambiental.',
    kpiHighlights: [
      {
        value: '73%',
        title: 'Remoción Fibra de Vidrio (T23-01)',
        subtitle: '8 Big-Bags llenos + material apilado',
        tone: 'alert',
      },
      {
        value: '100% Montaje',
        title: 'Válvula Check Sumidero (T23-07)',
        subtitle: 'Alineación, sentido de flujo y torque',
        tone: 'neutral',
      },
      {
        value: '295 m³ / 300 m³',
        title: 'Control de Lodos (T23-01)',
        subtitle: '295 m³ enviados; 5 m³ por disponer',
        tone: 'neutral',
      },
    ],
    chronologicalActivities: [
      {
        id: 'chr-20261209-1',
        timeRange: '07:40 a. m.',
        frontEquipment: 'General / SIHO',
        description:
          'Apertura de permisos de trabajo y charla diaria de Seguridad y Salud Laboral enfocada en prevención de accidentes en obra y condiciones seguras de trabajo.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261209-2',
        timeRange: '09:56 a. m.\n10:05 a. m.',
        frontEquipment: 'Tanque T23-07\nÁrea Drenaje',
        description:
          'Limpieza y drenaje de agua acumulada proveniente de la lluvia matutina en las áreas operativas del tanque.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261209-3',
        timeRange: '10:14 a. m.',
        frontEquipment: 'Tanque T23-07\nSumidero',
        description:
          'Limpieza previa y acondicionamiento mecánico de la válvula del sumidero del Tanque T23-07.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261209-4',
        timeRange: '10:32 a. m.',
        frontEquipment: 'Tanque T23-07\nSumidero',
        description:
          'Extracción de agua residual y secado superficial en el área cercana al sumidero para preparar el sustrato previo a la aplicación de esquema de pintura (condicionado por ausencia de sol matutino).',
        statusAdvance: 'En proceso /\nSecado',
        statusTone: 'progress',
      },
      {
        id: 'chr-20261209-5',
        timeRange: '11:18 a. m.\n11:19 a. m.',
        frontEquipment: 'Tanque T23-01\nFondo Interno',
        description:
          'Continuación de los trabajos de picado y remoción mecánica de revestimiento de fibra de vidrio en el fondo interno del Tanque T23-01 bajo ventilación forzada y uso de EPP.',
        statusAdvance: '73% Ejecutado',
        statusTone: 'alert',
      },
      {
        id: 'chr-20261209-6',
        timeRange: '11:31 a. m.\n11:32 a. m.',
        frontEquipment: 'Tanque T23-07\nVálvula Check',
        description:
          'Preparación, descenso y montaje de válvula check bridada en el sumidero, verificando alineación de caras de brida, empacadura y sentido correcto de la flecha de flujo.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261209-7',
        timeRange: '11:43 a. m.\n11:49 a. m.',
        frontEquipment: 'Tanque T23-07\nVálvula Check',
        description:
          'Ajuste mecánico y ejecución de secuencia de apriete cruzado (torque) en los espárragos y tuercas de la unión bridada de la válvula check.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261209-8',
        timeRange: '02:31 p. m.\n02:48 p. m.',
        frontEquipment: 'Patio de Unidades\nLogística',
        description:
          'Resguardo, verificación y posicionamiento final de las unidades vacuum en patio asignado, más inspección general de cierre de frentes en planta.',
        statusAdvance: 'Completado',
        statusTone: 'ok',
      },
      {
        id: 'chr-20261209-9',
        timeRange: '03:55 p. m.\n04:07 p. m.',
        frontEquipment: 'Tanque T23-01\nAmbiente',
        description:
          'Contabilización de 8 Big-Bags llenos de fibra de vidrio en exterior más material apilado por trasegar en sacas. Coordinación con Ing. Keli (Ambiente) para clasificación (peligrosos/no peligrosos) y entrega de documentación vía Sr. Franklin.',
        statusAdvance: '8 Big-Bags\nAcopiados',
        statusTone: 'progress',
      },
    ],
    environmentalContinuityNote:
      'Se mantiene el acopio ordenado de los 8 Big-Bags de fibra de vidrio y el trasegado del material apilado restante, gestionando con Ambiente (Ing. Keli) su clasificación y traslado al centro de acopio temporal autorizado por PDVSA. Para la jornada siguiente se prevé iniciar actividades más temprano, sujeto a condiciones climáticas favorables y previa ejecución de la charla diaria de seguridad SIHO.',
    activities: [
      {
        item: '01',
        activity: 'Permisología y Charla SIHO (07:40 a. m.)',
        description:
          'Apertura de permisos de trabajo y charla diaria de Seguridad y Salud Laboral enfocada en prevención de accidentes.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '02',
        activity: 'Drenaje y Secado Sumidero T23-07',
        description:
          'Limpieza, drenaje de lluvia matutina y acondicionamiento de superficie alrededor del sumidero del Tanque T23-07.',
        statusLabel: 'En proceso / Secado',
        progressPct: 85,
      },
      {
        item: '03',
        activity: 'Remoción Fibra de Vidrio T23-01',
        description:
          'Picado y remoción mecánica de revestimiento de fibra de vidrio en fondo interno bajo ventilación forzada y EPP (8 Big-Bags llenos).',
        statusLabel: '73% Ejecutado',
        progressPct: 73,
      },
      {
        item: '04',
        activity: 'Montaje y Torque Válvula Check T23-07',
        description:
          'Descenso, alineación, verificación de flujo y secuencia de apriete cruzado de unión bridada de válvula check.',
        statusLabel: 'Completado',
        progressPct: 100,
      },
      {
        item: '05',
        activity: 'Control Ambiental y Logística Cierre',
        description:
          'Resguardo de unidades vacuum y coordinación ambiental de 8 Big-Bags de fibra de vidrio con Ing. Keli.',
        statusLabel: '8 Big-Bags Acopiados',
        progressPct: 90,
      },
    ],
    sludgeMovements: [],
    fieldEvidence: {
      front: 'Patio de Tanques (T23-01 / T23-07)',
      observedActivity:
        'Remoción mecánica de fibra de vidrio en piso del Tanque T23-01 (73%) y montaje con apriete cruzado de válvula check bridada en sumidero del Tanque T23-07.',
      sihoConditions:
        'Apertura de permisos de trabajo, charla diaria SIHO, ventilación forzada en espacio confinado y uso completo de EPP.',
      recordDateLabel: '09/12/2026',
      caption: 'Reporte Diario Oficial — Tanque T23-01 y Tanque T23-07 (09/12/2026)',
    },
    referencePdfPath: OFFICIAL_DAILY_ACTIVITIES_PDF_PATH,
    pdfFilename: 'REPORTE_DIARIO_DE_ACTIVIDADES_09_12_2026.pdf',
    isOfficialSeed: true,
    createdAt: '2026-12-09T17:30:00.000Z',
    updatedAt: '2026-12-09T17:30:00.000Z',
  },
  {
    id: 'rep-tk2301-030-rev02',
    code: 'REP-TK2301-030',
    revision: '02',
    dateYmd: '2026-11-30',
    dateLabel: '30/11/2026',
    executionDateLong: '30 de noviembre de 2026',
    asset: 'Tanque 23-01',
    contractor: 'Inversora La Experta B.G',
    activityMain: 'Mantenimiento Preventivo / Saneamiento (Limpieza e Inspección)',
    technicalResidency: 'Ing. Danny José Sánchez Rodríguez',
    managementCoord: 'Ing. Samuel Gill',
    plannerCoord: INSTITUTIONAL_META.planificador,
    objective:
      'Consolidar las actividades de seguridad industrial (SIHO-A), avance de saneamiento y balance volumétrico de movimiento de lodos del Tanque 23-01.',
    activities: [
      {
        item: '01',
        activity: 'Permisología de Trabajo',
        description:
          'Se realizó la apertura y el cierre formal de los permisos de trabajo correspondientes a la jornada operativa en el Tanque 23-01.',
        statusLabel: 'Completado (100%)',
        progressPct: 100,
      },
      {
        item: '02',
        activity: 'Charla de Seguridad SIHO-A',
        description:
          'Se impartió charla diaria de seguridad al personal en sitio enfocada en la prevención de golpes de calor e hidratación en espacios confinados.',
        statusLabel: 'Completado (100%)',
        progressPct: 100,
      },
      {
        item: '03',
        activity: 'Ventilación Forzada',
        description:
          'Se mantiene la operación continua del sistema de ventilación forzada en el interior del Tanque 23-01 para garantizar condiciones atmosféricas seguras.',
        statusLabel: 'En Ejecución Continua',
        progressPct: null,
      },
      {
        item: '04',
        activity: 'Remoción de Fibra de Vidrio',
        description:
          'Se continúa con los trabajos de remoción y extracción mecánica/manual de recubrimiento de fibra de vidrio en el Tanque 23-01.',
        statusLabel: '70% Ejecutado (30% Pendiente)',
        progressPct: 70,
      },
    ],
    sludgeMovements: [
      {
        concept: 'Total de lodos extraídos del Tanque 23-01 y drenados a la fosa',
        volumeM3: 300.0,
        percentagePct: 100.0,
        destination: 'Fosa de Contención (Total Extraído)',
        kind: 'extracted',
      },
      {
        concept: 'Total de lodos enviados a disposición final',
        volumeM3: 295.0,
        percentagePct: 98.33,
        destination: 'Palmoriche (Evacuado)',
        kind: 'disposed',
      },
      {
        concept: 'Total de lodos remanentes por transportar a disposición final',
        volumeM3: 5.0,
        percentagePct: 1.67,
        destination: 'En Fosa (Pendiente de Traslado)',
        kind: 'remaining',
      },
    ],
    fieldEvidence: {
      front: 'Interior del Tanque 23-01.',
      observedActivity:
        'Personal ejecutando labores de remoción y recolección manual/mecánica de fibra de vidrio en el fondo del tanque (avance acumulado: 70%).',
      sihoConditions:
        'Operación ejecutada bajo permiso de trabajo vigente, ventilación forzada activa y uso de indumentaria con cintas reflectivas y EPP requerido.',
      recordDateLabel: '30/11/2026',
      caption: 'Registro de campo — Tanque 23-01 (30/11/2026)',
    },
    pdfPath: OFFICIAL_CORRECTIVE_REPORT_PDF_PATH,
    pdfFilename: 'Reporte_Diario_de_Mantenimiento_y_Movimiento_de_Lodos_-_Tanque_23-01.pdf',
    isOfficialSeed: true,
    createdAt: '2026-11-30T18:00:00.000Z',
    updatedAt: '2026-11-30T18:00:00.000Z',
  },
];

let cachedSeedPhotoUrlMap: Map<string, string> | null = null;

export function getSeedPhotoDataUrl(photoId: string | undefined | null): string | null {
  if (!photoId) return null;
  if (!cachedSeedPhotoUrlMap) {
    cachedSeedPhotoUrlMap = new Map<string, string>();
    for (const seed of SEED_CORRECTIVE_REPORTS) {
      for (const w of seed.photoWitnesses ?? []) {
        if (w.id && w.dataUrl) {
          cachedSeedPhotoUrlMap.set(w.id, normalizeAssetMediaUrl(w.dataUrl));
        }
      }
    }
  }
  return cachedSeedPhotoUrlMap.get(photoId) ?? null;
}

function normalizeWitnessList(
  list: CorrectivePhotoWitness[] | undefined,
  seedPhotosById?: Map<string, CorrectivePhotoWitness>
): CorrectivePhotoWitness[] {
  if (!Array.isArray(list)) return [];
  return list.map((w) => {
    const seedPhoto = seedPhotosById?.get(w.id);
    const normalized = normalizeAssetMediaUrl(w.dataUrl);
    const seedFallback = seedPhoto?.dataUrl ? normalizeAssetMediaUrl(seedPhoto.dataUrl) : '';
    const resolvedDataUrl = normalized || seedFallback;
    if (resolvedDataUrl === w.dataUrl) return w;
    return {
      ...w,
      dataUrl: resolvedDataUrl,
    };
  });
}

function ensureOfficialSeeds(
  records: CorrectiveMaintenanceReportRecord[]
): CorrectiveMaintenanceReportRecord[] {
  const byId = new Map<string, CorrectiveMaintenanceReportRecord>();
  records.forEach((rec) => {
    if (rec && typeof rec.id === 'string') {
      byId.set(rec.id, {
        ...rec,
        photoWitnesses: normalizeWitnessList(rec.photoWitnesses),
      });
    }
  });
  SEED_CORRECTIVE_REPORTS.forEach((seed) => {
    const seedPhotos = seed.photoWitnesses ?? [];
    const seedPhotosById = new Map<string, CorrectivePhotoWitness>(
      seedPhotos.map((w) => [w.id, w])
    );
    if (!byId.has(seed.id)) {
      byId.set(seed.id, seed);
    } else {
      const existing = byId.get(seed.id)!;
      const shouldUpgradeSeed =
        seed.seedVersion !== undefined && (existing.seedVersion ?? 1) < seed.seedVersion;
      if (shouldUpgradeSeed) {
        const customPhotos = normalizeWitnessList(
          (existing.photoWitnesses ?? []).filter((w) => !seedPhotosById.has(w.id)),
          seedPhotosById
        );
        byId.set(seed.id, {
          ...seed,
          photoWitnesses: [...seedPhotos, ...customPhotos],
          isOfficialSeed: true,
        });
      } else {
        const mergedPhotos =
          existing.photoWitnesses && existing.photoWitnesses.length > 0
            ? normalizeWitnessList(existing.photoWitnesses, seedPhotosById)
            : seedPhotos;
        byId.set(seed.id, {
          ...seed,
          ...existing,
          pdfPath: existing.pdfPath || seed.pdfPath,
          referencePdfPath: existing.referencePdfPath || seed.referencePdfPath,
          pdfFilename: existing.pdfFilename || seed.pdfFilename,
          technicalInventory: existing.technicalInventory || seed.technicalInventory,
          includeApprovalSignatures:
            existing.includeApprovalSignatures ?? seed.includeApprovalSignatures,
          photoWitnesses: mergedPhotos,
          isOfficialSeed: true,
        });
      }
    }
  });
  return Array.from(byId.values()).sort((a, b) =>
    b.dateYmd.localeCompare(a.dateYmd) || b.createdAt.localeCompare(a.createdAt)
  );
}

export function loadCorrectiveReportsHistory(): CorrectiveMaintenanceReportRecord[] {
  try {
    const raw = window.localStorage.getItem(CORRECTIVE_REPORTS_STORAGE_KEY);
    if (!raw) {
      const seeded = ensureOfficialSeeds([]);
      saveCorrectiveReportsHistory(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return ensureOfficialSeeds([]);
    }
    return ensureOfficialSeeds(parsed as CorrectiveMaintenanceReportRecord[]);
  } catch {
    return ensureOfficialSeeds([]);
  }
}

export function saveCorrectiveReportsHistory(
  records: CorrectiveMaintenanceReportRecord[]
): void {
  try {
    const normalized = ensureOfficialSeeds(records);
    window.localStorage.setItem(CORRECTIVE_REPORTS_STORAGE_KEY, JSON.stringify(normalized));
    emitLocalStoreChanged('corrective_reports');
  } catch {
    // Ignore localStorage quota failures cleanly
  }
}

export function resetCorrectiveReportsToOfficialSeed(): CorrectiveMaintenanceReportRecord[] {
  const seeded = ensureOfficialSeeds([]);
  saveCorrectiveReportsHistory(seeded);
  return seeded;
}

export function formatYmdToSlashDate(ymd: string): string {
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatYmdToSpanishLong(ymd: string): string {
  const months = [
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
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return ymd;
  const [y, m, d] = parts;
  const monthName = months[m - 1] ?? String(m);
  const dd = String(d).padStart(2, '0');
  return `${dd} de ${monthName} de ${y}`;
}

export function formatYmdToSpanishWithWeekday(ymd: string): string {
  const weekdays = [
    'Domingo',
    'Lunes',
    'Martes',
    'Miércoles',
    'Jueves',
    'Viernes',
    'Sábado',
  ];
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return ymd;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  const weekday = weekdays[dt.getDay()] ?? '';
  const longDate = formatYmdToSpanishLong(ymd);
  return weekday ? `${weekday}, ${longDate}` : longDate;
}

export function formatM3(val: number): string {
  return `${val.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} m³`;
}

export function formatPctVe(val: number): string {
  return `${val.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} %`;
}

export function getResolvedChronologicalRows(
  report: CorrectiveMaintenanceReportRecord
): ChronologicalDailyActivityRow[] {
  if (report.chronologicalActivities && report.chronologicalActivities.length > 0) {
    return report.chronologicalActivities;
  }
  return report.activities.map((a, idx) => ({
    id: `fallback-${idx}`,
    timeRange: `Ítem ${a.item}`,
    frontEquipment: report.asset,
    description: `${a.activity}: ${a.description}`,
    statusAdvance: a.statusLabel,
    statusTone:
      a.progressPct === 100
        ? 'ok'
        : a.progressPct !== null && a.progressPct < 80
          ? 'alert'
          : 'progress',
  }));
}

export function getResolvedKpiHighlights(
  report: CorrectiveMaintenanceReportRecord
): DailyKpiHighlightCard[] {
  if (report.kpiHighlights && report.kpiHighlights.length > 0) {
    return report.kpiHighlights.slice(0, 3);
  }
  const ext = report.sludgeMovements.find((s) => s.kind === 'extracted')?.volumeM3 ?? 0;
  const disp = report.sludgeMovements.find((s) => s.kind === 'disposed')?.volumeM3 ?? 0;
  const rem = report.sludgeMovements.find((s) => s.kind === 'remaining')?.volumeM3 ?? 0;
  const mainAct = report.activities[report.activities.length - 1];
  return [
    {
      value: mainAct?.progressPct !== null && mainAct?.progressPct !== undefined
        ? `${mainAct.progressPct}%`
        : `${report.activities.length} Act.`,
      title: mainAct?.activity || report.activityMain,
      subtitle: mainAct?.statusLabel || 'Seguimiento operativo en frente',
      tone: mainAct?.progressPct !== null && (mainAct?.progressPct ?? 100) < 100 ? 'alert' : 'ok',
    },
    {
      value: `${report.activities.length} Reg.`,
      title: `Actividades Ejecutadas (${report.asset})`,
      subtitle: report.technicalResidency,
      tone: 'neutral',
    },
    {
      value: ext > 0 ? `${disp} m³ / ${ext} m³` : 'SIHO-A OK',
      title: ext > 0 ? `Control de Lodos (${report.asset})` : 'Seguridad y Continuidad',
      subtitle: ext > 0 ? `${disp} m³ enviados; ${rem} m³ por disponer` : 'Permisología y control diario',
      tone: 'neutral',
    },
  ];
}

export async function generateCorrectiveReportPdfBlob(
  report: CorrectiveMaintenanceReportRecord
): Promise<Blob> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const usableW = pageWidth - marginX * 2;

  const activeFronts = report.activeFrontsLabel || report.asset;
  const weekdayLongDate = formatYmdToSpanishWithWeekday(report.dateYmd);
  const companyFull = (report.contractor || 'INVERSORA LA EXPERTA B.G., C.A.').toUpperCase();
  const headerBannerTitle = report.reportTitle || 'REPORTE DIARIO DE ACTIVIDADES DE MANTENIMIENTO';

  // Official 3-column controlled document header box
  const headerGeom = drawControlledDocHeader(doc, {
    title: headerBannerTitle,
    subtitle: `Frentes Activos: ${activeFronts}  |  Fecha: ${weekdayLongDate}`,
    documentCode: report.code,
    revision: report.revision || '01',
    issueDateLabel: formatControlledDateSlash(report.dateYmd),
    companyName: companyFull,
    marginX,
    headerY: 12,
    minHeaderH: 24,
    contentGap: 8,
  });

  let cursorY = headerGeom.contentTopY;

  // Section 1: 1. DATOS GENERALES Y RESUMEN EJECUTIVO
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('1. DATOS GENERALES Y RESUMEN EJECUTIVO', marginX, cursorY);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(marginX, cursorY + 1.8, pageWidth - marginX, cursorY + 1.8);

  const installArea = report.installationArea || report.fieldEvidence.front || report.asset;
  const planningSiho = report.planningSihoLabel || report.plannerCoord || INSTITUTIONAL_META.planificador;
  const weather = report.weatherCondition || 'Operación diurna en sitio';
  const keyProgLabel = report.keyProgressLabel || 'Actividad Principal:';
  const keyProgValue = report.keyProgressValue || report.activityMain;

  autoTable(doc, {
    startY: cursorY + 4,
    margin: { left: marginX, right: marginX },
    body: [
      ['Empresa Ejecutora:', report.contractor, 'Fecha de Jornada:', report.executionDateLong],
      ['Instalación / Área:', installArea, 'Ing. Residente:', report.technicalResidency],
      ['Gerencia Operaciones:', report.managementCoord, 'Planificación / SIHO:', planningSiho],
      ['Condición Climática:', weather, keyProgLabel, keyProgValue],
    ],
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.2,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 36, fillColor: [241, 245, 249], textColor: [15, 23, 42] },
      1: { cellWidth: 55 },
      2: { fontStyle: 'bold', cellWidth: 37, fillColor: [241, 245, 249], textColor: [15, 23, 42] },
      3: { cellWidth: 'auto' },
    },
  });

  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;

  // Síntesis Operativa
  const synthesisText = report.operationalSynthesis || report.objective;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  const synLines = doc.splitTextToSize(`Síntesis Operativa: ${synthesisText}`, usableW) as string[];
  synLines.forEach((line, idx) => {
    if (idx === 0 && line.startsWith('Síntesis Operativa:')) {
      const prefix = 'Síntesis Operativa: ';
      const rest = line.slice(prefix.length);
      doc.setFont('helvetica', 'bold');
      doc.text(prefix, marginX, cursorY);
      const prefixW = doc.getTextWidth(prefix);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(30, 41, 59);
      doc.text(rest, marginX + prefixW, cursorY);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(30, 41, 59);
      doc.text(line, marginX, cursorY);
    }
    cursorY += 4.1;
  });

  cursorY += 2.5;

  // 3-Column KPI Highlight Strip (dynamic height to prevent multiline clipping)
  const kpiCards = getResolvedKpiHighlights(report);
  const kpiW = usableW / 3;
  const kpiMeta = kpiCards.map((card) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    const titleLines = doc.splitTextToSize(card.title, kpiW - 5) as string[];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    const subLines = doc.splitTextToSize(card.subtitle, kpiW - 5) as string[];
    return { card, titleLines, subLines };
  });
  const maxTitleLines = Math.max(1, ...kpiMeta.map((m) => m.titleLines.length));
  const maxSubLines = Math.max(1, ...kpiMeta.map((m) => m.subLines.length));
  const titleStartOff = 12.2;
  const subStartOff = titleStartOff + maxTitleLines * 3.4 + 0.8;
  const kpiH = Math.max(21, subStartOff + maxSubLines * 3.1 + 2.4);

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);

  for (let i = 0; i < 3; i += 1) {
    const meta = kpiMeta[i];
    const cx = marginX + i * kpiW;
    doc.setFillColor(248, 250, 252);
    doc.rect(cx, cursorY, kpiW, kpiH, 'FD');
    if (!meta) continue;
    const { card, titleLines, subLines } = meta;

    const centerX = cx + kpiW / 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    if (card.tone === 'alert') {
      doc.setTextColor(185, 28, 28);
    } else if (card.tone === 'ok') {
      doc.setTextColor(4, 120, 87);
    } else {
      doc.setTextColor(15, 23, 42);
    }
    doc.text(card.value, centerX, cursorY + 7.2, { align: 'center', maxWidth: kpiW - 4 });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(30, 41, 59);
    doc.text(titleLines, centerX, cursorY + titleStartOff, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(subLines, centerX, cursorY + subStartOff, { align: 'center' });
  }

  cursorY += kpiH + 8;

  // Section 2: 2. DESGLOSE CRONOLÓGICO DE ACTIVIDADES Y AVANCES
  if (cursorY > pageHeight - 48) {
    doc.addPage();
    cursorY = 18;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('2. DESGLOSE CRONOLÓGICO DE ACTIVIDADES Y AVANCES', marginX, cursorY);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(marginX, cursorY + 1.8, pageWidth - marginX, cursorY + 1.8);

  const chronoRows = getResolvedChronologicalRows(report);

  autoTable(doc, {
    startY: cursorY + 4,
    margin: { left: marginX, right: marginX },
    head: [['Hora', 'Frente / Equipo', 'Descripción de la Actividad Ejecutada', 'Status / Avance']],
    body: chronoRows.map((row) => [
      row.timeRange,
      row.frontEquipment,
      row.description,
      row.statusAdvance,
    ]),
    theme: 'grid',
    headStyles: {
      fillColor: [30, 30, 30],
      textColor: 255,
      fontSize: 8.3,
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
    },
    styles: {
      fontSize: 8.1,
      cellPadding: 2.4,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 25, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 31, halign: 'center' },
      2: { cellWidth: 'auto', halign: 'left' },
      3: { cellWidth: 31, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'head' && data.column.index === 2) {
        data.cell.styles.halign = 'left';
      }
      if (data.section === 'body' && data.column.index === 3) {
        const rowItem = chronoRows[data.row.index];
        if (rowItem?.statusTone === 'alert') {
          data.cell.styles.textColor = [185, 28, 28];
        } else if (rowItem?.statusTone === 'progress') {
          data.cell.styles.textColor = [15, 23, 42];
        } else if (rowItem?.statusTone === 'ok') {
          data.cell.styles.textColor = [15, 23, 42];
        }
      }
    },
  });

  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;

  // Nota de Control Ambiental y Continuidad Operativa (Yellow-Amber Box)
  const envNote =
    report.environmentalContinuityNote ||
    `Condiciones SIHO-A y continuidad operativa: ${report.fieldEvidence.sihoConditions}`;
  if (envNote.trim()) {
    const noteFullText = `Nota de Control Ambiental y Continuidad Operativa: ${envNote.trim()}`;
    const noteLines = doc.splitTextToSize(noteFullText, usableW - 7) as string[];
    const boxH = Math.max(14, noteLines.length * 4.1 + 5.5);
    if (cursorY + boxH > pageHeight - 20) {
      doc.addPage();
      cursorY = 18;
    }
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(0.4);
    doc.rect(marginX, cursorY, usableW, boxH, 'FD');

    let noteY = cursorY + 5;
    noteLines.forEach((line, idx) => {
      if (idx === 0 && line.startsWith('Nota de Control Ambiental y Continuidad Operativa:')) {
        const lead = 'Nota de Control Ambiental y Continuidad Operativa: ';
        const rest = line.slice(lead.length);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.3);
        doc.setTextColor(146, 64, 14);
        doc.text(lead, marginX + 3.5, noteY);
        const leadW = doc.getTextWidth(lead);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(69, 26, 3);
        doc.text(rest, marginX + 3.5 + leadW, noteY);
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.3);
        doc.setTextColor(69, 26, 3);
        doc.text(line, marginX + 3.5, noteY);
      }
      noteY += 4.1;
    });
    cursorY += boxH + 7;
  }

  // Optional Technical Inventory Section (e.g., Tanque T23-04 Valve / Manhole / Grounding Lifting)
  if (report.technicalInventory && report.technicalInventory.rows.length > 0) {
    if (cursorY > pageHeight - 58) {
      doc.addPage();
      cursorY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(report.technicalInventory.title, marginX, cursorY);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(marginX, cursorY + 1.8, pageWidth - marginX, cursorY + 1.8);

    autoTable(doc, {
      startY: cursorY + 4,
      margin: { left: marginX, right: marginX },
      head: [
        report.technicalInventory.headers ?? [
          'N°',
          'Componente / Accesorio',
          'Especificación Identificada',
          'Condición Física y Acción Requerida',
        ],
      ],
      body: report.technicalInventory.rows.map((r) => [
        r.item,
        r.component,
        r.specification,
        r.conditionAction,
      ]),
      theme: 'grid',
      headStyles: {
        fillColor: [15, 55, 95],
        textColor: 255,
        fontSize: 8.2,
        fontStyle: 'bold',
        valign: 'middle',
      },
      styles: {
        fontSize: 7.9,
        cellPadding: 2.3,
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.25,
        valign: 'middle',
      },
      columnStyles: {
        0: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 44, fontStyle: 'bold' },
        2: { cellWidth: 44 },
        3: { cellWidth: 'auto' },
      },
    });

    cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  }

  // Section 3: 3. REGISTRO FOTOGRÁFICO DE ACTIVIDADES
  if (cursorY > pageHeight - 85) {
    doc.addPage();
    cursorY = 18;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('3. REGISTRO FOTOGRÁFICO DE ACTIVIDADES', marginX, cursorY);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(marginX, cursorY + 1.8, pageWidth - marginX, cursorY + 1.8);
  cursorY += 5;

  const rawWitnesses = report.photoWitnesses ?? [];
  const resolvedDataUrls = await Promise.all(
    rawWitnesses.map((w) => resolveImageSourceToDataUrl(w.dataUrl))
  );
  const witnesses = rawWitnesses.map((w, idx) => ({
    ...w,
    dataUrl: resolvedDataUrls[idx] ?? w.dataUrl,
  }));
  const colW = usableW / 2;
  const rowCardH = 74;

  const drawCorporateStampCell = (x: number, y: number, w: number, h: number) => {
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(255, 255, 255);
    doc.rect(x, y, w, h, 'FD');
    const cx = x + w / 2;
    const cy = y + h / 2 - 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(companyFull, cx, cy, { align: 'center' });
    doc.text(INSTITUTIONAL_META.rif, cx, cy + 4.8, { align: 'center' });
    doc.text(report.executionDateLong, cx, cy + 9.6, { align: 'center' });
  };

  if (witnesses.length === 0) {
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(248, 250, 252);
    doc.rect(marginX, cursorY, colW, 38, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.3);
    doc.setTextColor(30, 41, 59);
    doc.text('Frente Observado:', marginX + 4, cursorY + 7);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.9);
    doc.setTextColor(71, 85, 105);
    doc.text(
      doc.splitTextToSize(
        `${report.fieldEvidence.front} — ${report.fieldEvidence.observedActivity}`,
        colW - 8
      ).slice(0, 4) as string[],
      marginX + 4,
      cursorY + 12.5
    );
    drawCorporateStampCell(marginX + colW, cursorY, colW, 38);
    cursorY += 44;
  } else {
    for (let i = 0; i < witnesses.length; i += 2) {
      if (cursorY + rowCardH > pageHeight - 18) {
        doc.addPage();
        cursorY = 18;
      }

      for (let c = 0; c < 2; c += 1) {
        const w = witnesses[i + c];
        const cx = marginX + c * colW;
        if (!w) {
          drawCorporateStampCell(cx, cursorY, colW, rowCardH);
          continue;
        }

        doc.setDrawColor(203, 213, 225);
        doc.setFillColor(255, 255, 255);
        doc.rect(cx, cursorY, colW, rowCardH, 'FD');

        try {
          if (w.dataUrl.startsWith('data:image/')) {
            const imgFormat = w.dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
            const boxW = colW - 6;
            const boxH = 48;
            const srcW = w.width && w.width > 0 ? w.width : 4;
            const srcH = w.height && w.height > 0 ? w.height : 3;
            const ratio = Math.min(boxW / srcW, boxH / srcH);
            const drawW = srcW * ratio;
            const drawH = srcH * ratio;
            const imgX = cx + (colW - drawW) / 2;
            const imgY = cursorY + 3 + (boxH - drawH) / 2;
            doc.addImage(w.dataUrl, imgFormat, imgX, imgY, drawW, drawH, undefined, 'FAST');
          }
        } catch {
          // Ignore invalid image data URLs gracefully
        }

        const photoNum = i + c + 1;
        const labelLocation = w.location || w.title || report.asset;
        const timePart = w.capturedAt ? ` (${w.capturedAt})` : '';
        const headingText = `Foto ${photoNum} — ${labelLocation}${timePart}`;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.1);
        doc.setTextColor(15, 23, 42);
        doc.text(doc.splitTextToSize(headingText, colW - 6).slice(0, 1) as string[], cx + 3, cursorY + 56.5);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(71, 85, 105);
        doc.text(
          doc.splitTextToSize(w.description || 'Registro de actividad en campo.', colW - 6).slice(0, 3) as string[],
          cx + 3,
          cursorY + 61
        );
      }
      cursorY += rowCardH;
    }
    cursorY += 6;
  }

  // Optional Section 4: Movimiento de Lodos (only when the report contains non-zero sludge rows)
  const hasSludgeData = report.sludgeMovements.some((s) => s.volumeM3 > 0);
  if (hasSludgeData) {
    if (cursorY > pageHeight - 55) {
      doc.addPage();
      cursorY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text('4. BALANCE VOLUMÉTRICO DE MOVIMIENTO DE LODOS', marginX, cursorY);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(marginX, cursorY + 1.8, pageWidth - marginX, cursorY + 1.8);

    autoTable(doc, {
      startY: cursorY + 4,
      margin: { left: marginX, right: marginX },
      head: [['Concepto de Movimiento de Lodos', 'Volumen (m³)', 'Porcentaje', 'Destino / Ubicación Actual']],
      body: report.sludgeMovements.map((s) => [
        s.concept,
        formatM3(s.volumeM3),
        formatPctVe(s.percentagePct),
        s.destination,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.2, fontStyle: 'bold' },
      styles: { fontSize: 8, cellPadding: 2.2, textColor: [30, 41, 59] },
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { cellWidth: 28, halign: 'right' },
        2: { cellWidth: 24, halign: 'right' },
        3: { cellWidth: 48 },
      },
    });
    cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  }

  if (report.includeApprovalSignatures) {
    if (cursorY > pageHeight - 40) {
      doc.addPage();
      cursorY = 20;
    }
    const planningSignatory =
      report.planningSihoLabel || report.plannerCoord || INSTITUTIONAL_META.planificador;
    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      body: [
        [
          `Elaborado por:\n\n\n___________________________\n${report.technicalResidency}\nIngeniero Residente en Planta\n${report.contractor}`,
          `Revisado por (Planificación / SIHO):\n\n\n___________________________\n${planningSignatory}\nPlanificación y Seguridad Industrial\n${report.contractor}`,
          `Aprobado por:\n\n\n___________________________\n${report.managementCoord}\nGerente de Operaciones\n${report.contractor}`,
        ],
      ],
      theme: 'grid',
      styles: {
        fontSize: 7.8,
        cellPadding: 3,
        halign: 'center',
        valign: 'middle',
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.25,
      },
    });
  }

  stampControlledDocPaginationAndFooter(doc, {
    geom: headerGeom,
    documentCode: report.code,
    revision: report.revision || '01',
    dateLabel: report.executionDateLong,
    companyName: companyFull,
    pageNumbersWithHeader: [1],
    footerLineOffset: 14,
    footerTextOffset: 9.5,
    fontSize: 7.2,
  });

  return doc.output('blob');
}

