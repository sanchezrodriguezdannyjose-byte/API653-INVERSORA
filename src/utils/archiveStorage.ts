import { emitLocalStoreChanged } from './cloudSyncBus';

export type ArchiveCategory =
  | 'registros'
  | 'normativa_api'
  | 'sistema_sgm'
  | 'personalizado';

export type FileCategory =
  | 'document'
  | 'word'
  | 'spreadsheet'
  | 'office'
  | 'project'
  | 'blueprint'
  | 'image'
  | 'video'
  | 'data'
  | 'other';

export type ArchiveSourceType = 'user_upload' | 'camera_capture' | 'system_sync';

export interface ArchiveFolderRecord {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  category: ArchiveCategory;
  parentId: string;
  color: string;
  iconKey: string;
  sortOrder: number;
  isSystemFolder: boolean;
  systemKey: string;
  createdAtIso: string;
  updatedAtIso: string;
  syncedToCloud: boolean;
}

export interface ArchiveFileRecord {
  id: string;
  ownerId: string;
  folderId: string;
  name: string;
  extension: string;
  mimeType: string;
  fileCategory: FileCategory;
  sizeBytes: number;
  chunkCount: number;
  tankTag: string;
  otCode: string;
  notes: string;
  sourceType: ArchiveSourceType;
  uploadedByEmail: string;
  createdAtIso: string;
  updatedAtIso: string;
  syncedToCloud: boolean;
}

export type ArchiveMovementAction =
  | 'file_upload'
  | 'file_move'
  | 'file_rename'
  | 'file_edit'
  | 'file_delete'
  | 'folder_create'
  | 'folder_rename'
  | 'folder_delete'
  | 'folders_restore'
  | 'device_persist'
  | 'backup_import';

export interface ArchiveMovementRecord {
  id: string;
  timestampIso: string;
  action: ArchiveMovementAction;
  title: string;
  detail: string;
}

export interface DeviceStorageStatus {
  confirmed: boolean;
  confirmedAtIso: string | null;
  persistentSupported: boolean;
  persistentGranted: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
  lastSavedIso: string | null;
}

export const MAX_ARCHIVE_FILE_BYTES = 100 * 1024 * 1024; // 100 MB per file stored locally in IndexedDB

const FOLDERS_LOCAL_KEY = 'sgm_api653_archive_folders_v1';
const FILES_LOCAL_KEY = 'sgm_api653_archive_files_v1';
const DELETED_FOLDERS_KEY = 'sgm_api653_archive_deleted_folders_v1';
const DEVICE_PREFS_KEY = 'sgm_api653_device_save_prefs_v1';
const MOVEMENTS_LOCAL_KEY = 'sgm_api653_archive_movements_v1';

const ARCHIVE_IDB_NAME = 'sgm_api653_archive_blobs_db';
const ARCHIVE_IDB_VERSION = 2;
const ARCHIVE_BLOB_STORE = 'file_blobs';
const ARCHIVE_META_STORE = 'archive_meta';
const ARCHIVE_MOVEMENTS_STORE = 'movement_log';

export interface DefaultSystemFolderSeed {
  id: string;
  name: string;
  description: string;
  category: ArchiveCategory;
  parentId: string;
  color: string;
  iconKey: string;
  sortOrder: number;
  systemKey: string;
}

export const DEFAULT_SYSTEM_FOLDERS: DefaultSystemFolderSeed[] = [
  {
    id: 'normativa_api_653',
    name: 'normativa_api',
    description:
      'Estándar API 653 / API 650, ASME Sec. V/VIII/IX, Manual Maestro MM-MANT-API-001 y Formatos FMT-SGM',
    category: 'normativa_api',
    parentId: 'root',
    color: 'sky',
    iconKey: 'book',
    sortOrder: 1,
    systemKey: 'normativa_api',
  },
  {
    id: '01_diseno_construccion',
    name: '01_diseno_construccion',
    description: 'Planos, materiales, placas de identificación y hojas de datos de tanques',
    category: 'registros',
    parentId: 'root',
    color: 'blue',
    iconKey: 'settings',
    sortOrder: 10,
    systemKey: '01_diseno_construccion',
  },
  {
    id: '02_inspeccion_interna',
    name: '02_inspeccion_interna',
    description: 'Evaluación de fondo, techo flotante, boquillas y zonas internas',
    category: 'registros',
    parentId: 'root',
    color: 'amber',
    iconKey: 'sun',
    sortOrder: 20,
    systemKey: '02_inspeccion_interna',
  },
  {
    id: '03_inspeccion_externa',
    name: '03_inspeccion_externa',
    description: 'Inspección visual y envolvente exterior, sellos, escaleras y dique',
    category: 'registros',
    parentId: 'root',
    color: 'violet',
    iconKey: 'puzzle',
    sortOrder: 30,
    systemKey: '03_inspeccion_externa',
  },
  {
    id: '04_espesores_ut',
    name: '04_espesores_ut',
    description: 'Medición UT, barrido MFL, tasa de corrosión y cálculos t_min API 653',
    category: 'registros',
    parentId: 'root',
    color: 'rose',
    iconKey: 'gauge',
    sortOrder: 40,
    systemKey: '04_espesores_ut',
  },
  {
    id: '05_asentamientos',
    name: '05_asentamientos',
    description: 'Control topográfico de asentamientos Anexo B y verticalidad de envolvente',
    category: 'registros',
    parentId: 'root',
    color: 'emerald',
    iconKey: 'git',
    sortOrder: 50,
    systemKey: '05_asentamientos',
  },
  {
    id: '06_reparaciones',
    name: '06_reparaciones',
    description: 'Alteraciones, soldaduras ASME Sec. IX, parches rasantes y anillo anular',
    category: 'registros',
    parentId: 'root',
    color: 'teal',
    iconKey: 'wrench',
    sortOrder: 60,
    systemKey: '06_reparaciones',
  },
  {
    id: '07_prueba_hidro',
    name: '07_prueba_hidro',
    description: 'Pruebas hidrostáticas, ensayos de caja de vacío y hermeticidad final',
    category: 'registros',
    parentId: 'root',
    color: 'amber',
    iconKey: 'droplet',
    sortOrder: 70,
    systemKey: '07_prueba_hidro',
  },
  {
    id: '08_certificacion',
    name: '08_certificacion',
    description: 'Aptitud para el servicio (FFS), liberación QA/QC y dossier maestro',
    category: 'registros',
    parentId: 'root',
    color: 'lime',
    iconKey: 'check',
    sortOrder: 80,
    systemKey: '08_certificacion',
  },
  {
    id: '09_ordenes_trabajo_ot',
    name: '09_ordenes_trabajo_ot',
    description: 'Órdenes de Trabajo (OT T-23-01 a T-23-08 · Planta Guatire), EDT y fichas Niveles I–V',
    category: 'sistema_sgm',
    parentId: 'root',
    color: 'cyan',
    iconKey: 'clipboard',
    sortOrder: 90,
    systemKey: '09_ordenes_trabajo_ot',
  },
  {
    id: '10_reportes_qa_qc',
    name: '10_reportes_qa_qc',
    description: 'Informes PDF QA/QC generados automáticamente al cierre técnico de cada OT',
    category: 'sistema_sgm',
    parentId: 'root',
    color: 'indigo',
    iconKey: 'shield',
    sortOrder: 100,
    systemKey: '10_reportes_qa_qc',
  },
  {
    id: '11_evidencia_audiovisual',
    name: '11_evidencia_audiovisual',
    description: 'Fotografías capturadas en campo, testigos por OT y vídeos técnicos MP/MPd/MC',
    category: 'sistema_sgm',
    parentId: 'root',
    color: 'fuchsia',
    iconKey: 'camera',
    sortOrder: 110,
    systemKey: '11_evidencia_audiovisual',
  },
  {
    id: '12_siaho_permisos_epp',
    name: '12_siaho_permisos_epp',
    description: 'Permisos de trabajo SIAHO, inspecciones EPP, actos inseguros e incidentes',
    category: 'sistema_sgm',
    parentId: 'root',
    color: 'emerald',
    iconKey: 'hardhat',
    sortOrder: 120,
    systemKey: '12_siaho_permisos_epp',
  },
  {
    id: '13_procura_scada_kpi',
    name: '13_procura_scada_kpi',
    description: 'Reportes KPI mensuales, auditoría de seguimiento, consumibles y SCADA/PLC',
    category: 'sistema_sgm',
    parentId: 'root',
    color: 'orange',
    iconKey: 'chart',
    sortOrder: 130,
    systemKey: '13_procura_scada_kpi',
  },
];

export function sanitizeArchiveId(raw: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 96);
  return cleaned || `item_${Date.now()}`;
}

export function generateUniqueArchiveId(prefix: string): string {
  const safePrefix = sanitizeArchiveId(prefix).slice(0, 32);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${safePrefix}_${Date.now()}_${rand}`.slice(0, 120);
}

export interface SupportedFormatGroup {
  id: string;
  label: string;
  extensionsLabel: string;
  nativeAppLabel: string;
  extensions: string[];
}

export const SUPPORTED_ARCHIVE_FORMATS: SupportedFormatGroup[] = [
  {
    id: 'pdf',
    label: 'PDF',
    extensionsLabel: '.pdf',
    nativeAppLabel: 'Visor PDF / Adobe Acrobat',
    extensions: ['pdf'],
  },
  {
    id: 'images',
    label: 'Imágenes',
    extensionsLabel: '.jpg, .png, .webp, .heic, .tif, .svg',
    nativeAppLabel: 'Galería / Fotos del dispositivo',
    extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic', 'heif', 'tif', 'tiff', 'svg'],
  },
  {
    id: 'videos',
    label: 'Vídeos',
    extensionsLabel: '.mp4, .mov, .m4v, .webm, .avi, .mkv, .3gp',
    nativeAppLabel: 'Reproductor de vídeo nativo',
    extensions: ['mp4', 'mov', 'm4v', 'webm', 'avi', 'mkv', '3gp', 'wmv', 'mpeg', 'mpg'],
  },
  {
    id: 'word',
    label: 'Word',
    extensionsLabel: '.doc, .docx, .docm, .rtf, .odt',
    nativeAppLabel: 'Microsoft Word / Docs',
    extensions: ['doc', 'docx', 'docm', 'dotx', 'dotm', 'rtf', 'odt'],
  },
  {
    id: 'excel',
    label: 'Excel',
    extensionsLabel: '.xls, .xlsx, .xlsm, .xlsb, .csv, .ods',
    nativeAppLabel: 'Microsoft Excel / Hojas',
    extensions: ['xls', 'xlsx', 'xlsm', 'xlsb', 'xltx', 'csv', 'ods'],
  },
  {
    id: 'office',
    label: 'Microsoft Office',
    extensionsLabel: '.ppt, .pptx, .ppsx, .vsd, .vsdx, .pub, .one, .accdb',
    nativeAppLabel: 'Microsoft Office / PowerPoint / Visio',
    extensions: [
      'ppt',
      'pptx',
      'pptm',
      'ppsx',
      'potx',
      'odp',
      'vsd',
      'vsdx',
      'vsdm',
      'pub',
      'one',
      'accdb',
      'mdb',
    ],
  },
  {
    id: 'project',
    label: 'Microsoft Project',
    extensionsLabel: '.mpp, .mpx, .mpt, .xer, .xml',
    nativeAppLabel: 'Microsoft Project / Visor MPP',
    extensions: ['mpp', 'mpx', 'mpt', 'xer', 'xml'],
  },
  {
    id: 'autocad',
    label: 'AutoCAD',
    extensionsLabel: '.dwg, .dxf, .dwf, .dwfx, .dwt, .dws, .cad',
    nativeAppLabel: 'AutoCAD / AutoCAD Mobile / DWG FastView',
    extensions: ['dwg', 'dxf', 'dwf', 'dwfx', 'dwt', 'dws', 'cad', 'step', 'stp', 'iges'],
  },
];

const ALLOWED_EXTENSION_SET = new Set(
  SUPPORTED_ARCHIVE_FORMATS.flatMap((group) => group.extensions)
);

export const ARCHIVE_FILE_ACCEPT = [
  '.pdf',
  'application/pdf',
  'image/*',
  '.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.heif,.tif,.tiff,.svg',
  'video/*',
  '.mp4,.mov,.m4v,.webm,.avi,.mkv,.3gp,.wmv,.mpeg,.mpg',
  '.doc,.docx,.docm,.dotx,.dotm,.rtf,.odt',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls,.xlsx,.xlsm,.xlsb,.xltx,.csv,.ods',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt,.pptx,.pptm,.ppsx,.potx,.odp,.vsd,.vsdx,.vsdm,.pub,.one,.accdb,.mdb',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.visio',
  '.mpp,.mpx,.mpt,.xer,.xml',
  'application/vnd.ms-project',
  '.dwg,.dxf,.dwf,.dwfx,.dwt,.dws,.cad,.step,.stp,.iges',
  'image/vnd.dwg',
  'application/acad',
  'application/dxf',
].join(',');

const EXTENSION_MIME_MAP: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  heic: 'image/heic',
  heif: 'image/heif',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  webm: 'video/webm',
  avi: 'video/x-msvideo',
  mkv: 'video/x-matroska',
  '3gp': 'video/3gpp',
  wmv: 'video/x-ms-wmv',
  mpeg: 'video/mpeg',
  mpg: 'video/mpeg',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  docm: 'application/vnd.ms-word.document.macroEnabled.12',
  dotx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.template',
  dotm: 'application/vnd.ms-word.template.macroEnabled.12',
  rtf: 'application/rtf',
  odt: 'application/vnd.oasis.opendocument.text',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12',
  xlsb: 'application/vnd.ms-excel.sheet.binary.macroEnabled.12',
  xltx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.template',
  csv: 'text/csv',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  pptm: 'application/vnd.ms-powerpoint.presentation.macroEnabled.12',
  ppsx: 'application/vnd.openxmlformats-officedocument.presentationml.slideshow',
  potx: 'application/vnd.openxmlformats-officedocument.presentationml.template',
  odp: 'application/vnd.oasis.opendocument.presentation',
  vsd: 'application/vnd.visio',
  vsdx: 'application/vnd.ms-visio.drawing',
  vsdm: 'application/vnd.ms-visio.drawing.macroEnabled.12',
  pub: 'application/x-mspublisher',
  one: 'application/onenote',
  accdb: 'application/msaccess',
  mdb: 'application/x-msaccess',
  mpp: 'application/vnd.ms-project',
  mpx: 'application/x-project',
  mpt: 'application/vnd.ms-project',
  xer: 'application/octet-stream',
  xml: 'application/xml',
  dwg: 'image/vnd.dwg',
  dxf: 'application/dxf',
  dwf: 'model/vnd.dwf',
  dwfx: 'model/vnd.dwfx+xps',
  dwt: 'application/acad',
  dws: 'application/acad',
  cad: 'application/acad',
  step: 'application/step',
  stp: 'application/step',
  iges: 'model/iges',
};

export function inferFileExtension(fileName: string, mimeType: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx > 0 && idx < fileName.length - 1) {
    return fileName.slice(idx + 1).toUpperCase().slice(0, 20);
  }
  const mime = mimeType.toLowerCase();
  if (mime.includes('pdf')) return 'PDF';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'JPG';
  if (mime.includes('png')) return 'PNG';
  if (mime.includes('webp')) return 'WEBP';
  if (mime.includes('heic')) return 'HEIC';
  if (mime.includes('mp4')) return 'MP4';
  if (mime.includes('webm')) return 'WEBM';
  if (mime.includes('quicktime')) return 'MOV';
  if (mime.includes('wordprocessingml')) return 'DOCX';
  if (mime.includes('msword')) return 'DOC';
  if (mime.includes('spreadsheetml')) return 'XLSX';
  if (mime.includes('ms-excel')) return 'XLS';
  if (mime.includes('presentationml')) return 'PPTX';
  if (mime.includes('ms-powerpoint')) return 'PPT';
  if (mime.includes('ms-project')) return 'MPP';
  if (mime.includes('dwg') || mime.includes('acad')) return 'DWG';
  if (mime.includes('dxf')) return 'DXF';
  if (mime.includes('json')) return 'JSON';
  if (mime.includes('csv')) return 'CSV';
  return 'BIN';
}

export function resolveStandardMimeType(fileName: string, rawMimeType?: string): string {
  const ext = inferFileExtension(fileName, rawMimeType ?? '').toLowerCase();
  if (EXTENSION_MIME_MAP[ext]) {
    return EXTENSION_MIME_MAP[ext];
  }
  if (rawMimeType && rawMimeType.trim() && rawMimeType !== 'application/octet-stream') {
    return rawMimeType.trim();
  }
  return 'application/octet-stream';
}

export function isSupportedArchiveFile(fileName: string, mimeType: string): boolean {
  const ext = inferFileExtension(fileName, mimeType).toLowerCase();
  if (ALLOWED_EXTENSION_SET.has(ext)) return true;
  const mime = mimeType.toLowerCase();
  if (mime.startsWith('image/') || mime.startsWith('video/')) return true;
  if (
    mime === 'application/pdf' ||
    mime.includes('msword') ||
    mime.includes('wordprocessingml') ||
    mime.includes('ms-excel') ||
    mime.includes('spreadsheetml') ||
    mime.includes('ms-powerpoint') ||
    mime.includes('presentationml') ||
    mime.includes('visio') ||
    mime.includes('ms-project') ||
    mime.includes('autocad') ||
    mime.includes('dwg') ||
    mime.includes('dxf')
  ) {
    return true;
  }
  return false;
}

export function inferFileCategory(fileName: string, mimeType: string): FileCategory {
  const ext = inferFileExtension(fileName, mimeType).toLowerCase();
  const mime = mimeType.toLowerCase();
  if (['dwg', 'dxf', 'dwf', 'dwfx', 'dwt', 'dws', 'cad', 'step', 'stp', 'iges'].includes(ext)) {
    return 'blueprint';
  }
  if (['mpp', 'mpx', 'mpt', 'xer'].includes(ext) || mime.includes('ms-project')) {
    return 'project';
  }
  if (
    ['doc', 'docx', 'docm', 'dotx', 'dotm', 'rtf', 'odt'].includes(ext) ||
    mime.includes('msword') ||
    mime.includes('wordprocessingml')
  ) {
    return 'word';
  }
  if (
    ['xls', 'xlsx', 'xlsm', 'xlsb', 'xltx', 'csv', 'ods'].includes(ext) ||
    mime.includes('spreadsheet') ||
    mime.includes('excel')
  ) {
    return 'spreadsheet';
  }
  if (
    ['ppt', 'pptx', 'pptm', 'ppsx', 'potx', 'odp', 'vsd', 'vsdx', 'vsdm', 'pub', 'one', 'accdb', 'mdb'].includes(
      ext
    ) ||
    mime.includes('powerpoint') ||
    mime.includes('presentation') ||
    mime.includes('visio')
  ) {
    return 'office';
  }
  if (
    mime.startsWith('image/') ||
    ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic', 'heif', 'tif', 'tiff', 'svg'].includes(ext)
  ) {
    return 'image';
  }
  if (
    mime.startsWith('video/') ||
    ['mp4', 'webm', 'mov', 'avi', 'mkv', 'm4v', '3gp', 'wmv', 'mpeg', 'mpg'].includes(ext)
  ) {
    return 'video';
  }
  if (['json', 'yaml', 'yml'].includes(ext)) {
    return 'data';
  }
  if (['pdf', 'txt', 'md'].includes(ext) || mime.includes('pdf')) {
    return 'document';
  }
  if (ext === 'xml') {
    return 'project';
  }
  return 'other';
}

export interface NativeAppOption {
  id: string;
  label: string;
  platformHint: string;
  description: string;
  launchMode: 'share_or_download' | 'share_sheet' | 'new_tab_viewer';
  recommended?: boolean;
}

export interface DetectedFileAppProfile {
  extension: string;
  category: FileCategory;
  categoryLabel: string;
  apps: NativeAppOption[];
  defaultAppId: string;
}

const PREFERRED_NATIVE_APP_KEY = 'sgm_api653_preferred_native_app_v1';

export function loadPreferredNativeAppsByExt(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PREFERRED_NATIVE_APP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) {
        out[k.toUpperCase()] = v.trim();
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function savePreferredNativeAppForExt(
  extension: string,
  appId: string
): Record<string, string> {
  const cleanExt = extension.trim().toUpperCase();
  const current = loadPreferredNativeAppsByExt();
  if (!cleanExt || !appId.trim()) return current;
  const next = { ...current, [cleanExt]: appId.trim() };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PREFERRED_NATIVE_APP_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota restrictions
    }
  }
  return next;
}

export function getNativeAppOptionsForExtension(
  fileName: string,
  rawMimeType = ''
): DetectedFileAppProfile {
  const ext = inferFileExtension(fileName, rawMimeType).toUpperCase();
  const category = inferFileCategory(fileName, rawMimeType);
  const prefs = loadPreferredNativeAppsByExt();

  let categoryLabel = 'Archivo del dispositivo';
  let apps: NativeAppOption[];

  if (
    category === 'spreadsheet' ||
    ['XLS', 'XLSX', 'XLSM', 'XLSB', 'XLTX', 'CSV', 'ODS'].includes(ext)
  ) {
    categoryLabel = 'Hoja de cálculo';
    apps = [
      {
        id: 'ms_excel',
        label: 'Microsoft Excel',
        platformHint: 'Windows / macOS / Android / iOS',
        description: 'Abrir libro y fórmulas con Microsoft Excel instalado en el dispositivo.',
        launchMode: 'share_or_download',
        recommended: true,
      },
      {
        id: 'google_sheets',
        label: 'Google Sheets (Hojas de cálculo)',
        platformHint: 'Android / iOS / Web',
        description: 'Enviar o abrir la hoja de cálculo en Google Sheets.',
        launchMode: 'share_or_download',
      },
      {
        id: 'libreoffice_wps',
        label: 'LibreOffice Calc / WPS Office',
        platformHint: 'Escritorio / Móvil',
        description: 'Abrir con suite ofimática alternativa compatible (.xlsx/.csv/.ods).',
        launchMode: 'share_or_download',
      },
      {
        id: 'system_chooser',
        label: 'Selector nativo del dispositivo ("Abrir con...")',
        platformHint: 'Menú del sistema',
        description: 'Mostrar el selector nativo del sistema operativo para elegir otra app.',
        launchMode: 'share_sheet',
      },
    ];
  } else if (
    category === 'word' ||
    ['DOC', 'DOCX', 'DOCM', 'DOTX', 'DOTM', 'RTF', 'ODT'].includes(ext)
  ) {
    categoryLabel = 'Documento de texto / Word';
    apps = [
      {
        id: 'ms_word',
        label: 'Microsoft Word',
        platformHint: 'Windows / macOS / Android / iOS',
        description: 'Abrir documento con formato corporativo en Microsoft Word.',
        launchMode: 'share_or_download',
        recommended: true,
      },
      {
        id: 'google_docs',
        label: 'Google Docs (Documentos)',
        platformHint: 'Android / iOS / Web',
        description: 'Abrir o compartir el documento con Google Docs.',
        launchMode: 'share_or_download',
      },
      {
        id: 'pages_libreoffice',
        label: 'Apple Pages / LibreOffice Writer / WPS',
        platformHint: 'iOS / macOS / Linux / Móvil',
        description: 'Abrir con procesador de texto compatible instalado.',
        launchMode: 'share_or_download',
      },
      {
        id: 'system_chooser',
        label: 'Selector nativo del dispositivo ("Abrir con...")',
        platformHint: 'Menú del sistema',
        description: 'Mostrar el menú nativo del sistema para seleccionar aplicación.',
        launchMode: 'share_sheet',
      },
    ];
  } else if (ext === 'PDF') {
    categoryLabel = 'Documento PDF';
    apps = [
      {
        id: 'adobe_acrobat',
        label: 'Adobe Acrobat Reader',
        platformHint: 'Windows / macOS / Android / iOS',
        description: 'Abrir PDF con Adobe Acrobat Reader del dispositivo.',
        launchMode: 'share_or_download',
        recommended: true,
      },
      {
        id: 'browser_pdf_tab',
        label: 'Visor PDF del navegador (Nueva pestaña)',
        platformHint: 'Navegador actual',
        description: 'Abrir el PDF directamente en el visor nativo del navegador.',
        launchMode: 'new_tab_viewer',
      },
      {
        id: 'google_drive_pdf',
        label: 'Visor Drive PDF / Apple Archivos',
        platformHint: 'Android / iOS',
        description: 'Enviar el documento al visor PDF móvil de Drive o Archivos.',
        launchMode: 'share_or_download',
      },
      {
        id: 'system_chooser',
        label: 'Selector nativo del dispositivo ("Abrir con...")',
        platformHint: 'Menú del sistema',
        description: 'Mostrar el selector nativo del sistema para elegir visor PDF.',
        launchMode: 'share_sheet',
      },
    ];
  } else if (['VSD', 'VSDX', 'VSDM'].includes(ext)) {
    categoryLabel = 'Diagrama Microsoft Visio';
    apps = [
      {
        id: 'ms_visio',
        label: 'Microsoft Visio',
        platformHint: 'Windows / Microsoft 365',
        description: 'Abrir diagrama técnico con Microsoft Visio.',
        launchMode: 'share_or_download',
        recommended: true,
      },
      {
        id: 'drawio_viewer',
        label: 'draw.io / Visor de diagramas compatible',
        platformHint: 'Escritorio / Móvil',
        description: 'Abrir archivo .vsdx con visor compatible.',
        launchMode: 'share_or_download',
      },
      {
        id: 'system_chooser',
        label: 'Selector nativo del dispositivo ("Abrir con...")',
        platformHint: 'Menú del sistema',
        description: 'Elegir aplicación desde el menú nativo del equipo.',
        launchMode: 'share_sheet',
      },
    ];
  } else if (
    category === 'office' ||
    ['PPT', 'PPTX', 'PPTM', 'PPSX', 'POTX', 'ODP'].includes(ext)
  ) {
    categoryLabel = 'Presentación / Suite Office';
    apps = [
      {
        id: 'ms_powerpoint',
        label: 'Microsoft PowerPoint / Office',
        platformHint: 'Windows / macOS / Android / iOS',
        description: 'Abrir archivo con Microsoft PowerPoint o suite Office.',
        launchMode: 'share_or_download',
        recommended: true,
      },
      {
        id: 'google_slides',
        label: 'Google Slides (Presentaciones)',
        platformHint: 'Android / iOS / Web',
        description: 'Abrir presentación con Google Slides.',
        launchMode: 'share_or_download',
      },
      {
        id: 'keynote_impress',
        label: 'Apple Keynote / LibreOffice Impress',
        platformHint: 'iOS / macOS / Escritorio',
        description: 'Abrir con visor de presentaciones compatible.',
        launchMode: 'share_or_download',
      },
      {
        id: 'system_chooser',
        label: 'Selector nativo del dispositivo ("Abrir con...")',
        platformHint: 'Menú del sistema',
        description: 'Mostrar menú nativo de aplicaciones del dispositivo.',
        launchMode: 'share_sheet',
      },
    ];
  } else if (category === 'project') {
    categoryLabel = 'Cronograma de Proyecto';
    apps = [
      {
        id: 'ms_project',
        label: 'Microsoft Project',
        platformHint: 'Windows / Microsoft 365',
        description: 'Abrir cronograma (.mpp/.xml) con Microsoft Project.',
        launchMode: 'share_or_download',
        recommended: true,
      },
      {
        id: 'project_viewer',
        label: 'Project Plan 365 / GanttProject / Visor MPP',
        platformHint: 'Android / iOS / Escritorio',
        description: 'Abrir archivo de planificación con visor compatible.',
        launchMode: 'share_or_download',
      },
      {
        id: 'system_chooser',
        label: 'Selector nativo del dispositivo ("Abrir con...")',
        platformHint: 'Menú del sistema',
        description: 'Elegir otra aplicación desde el menú del sistema.',
        launchMode: 'share_sheet',
      },
    ];
  } else if (category === 'blueprint') {
    categoryLabel = 'Plano CAD / Ingeniería';
    apps = [
      {
        id: 'autocad',
        label: 'AutoCAD / AutoCAD Mobile',
        platformHint: 'Windows / macOS / Android / iOS',
        description: 'Abrir plano técnico (.dwg/.dxf) con Autodesk AutoCAD.',
        launchMode: 'share_or_download',
        recommended: true,
      },
      {
        id: 'dwg_fastview',
        label: 'DWG FastView / Autodesk Viewer',
        platformHint: 'Android / iOS / Escritorio',
        description: 'Visualizar y medir planos CAD con visor ligero móvil.',
        launchMode: 'share_or_download',
      },
      {
        id: 'librecad_bricscad',
        label: 'BricsCAD / LibreCAD / QCAD',
        platformHint: 'Escritorio',
        description: 'Abrir archivo CAD con software compatible.',
        launchMode: 'share_or_download',
      },
      {
        id: 'system_chooser',
        label: 'Selector nativo del dispositivo ("Abrir con...")',
        platformHint: 'Menú del sistema',
        description: 'Mostrar selector nativo del sistema operativo.',
        launchMode: 'share_sheet',
      },
    ];
  } else if (category === 'image') {
    categoryLabel = 'Imagen / Testigo Fotográfico';
    apps = [
      {
        id: 'device_gallery',
        label: 'Galería / Fotos del dispositivo',
        platformHint: 'Android / iOS / Windows / macOS',
        description: 'Abrir imagen en la aplicación nativa de Galería o Fotos.',
        launchMode: 'share_or_download',
        recommended: true,
      },
      {
        id: 'browser_image_tab',
        label: 'Visor de imagen en nueva pestaña',
        platformHint: 'Navegador actual',
        description: 'Abrir imagen en resolución completa en una nueva pestaña.',
        launchMode: 'new_tab_viewer',
      },
      {
        id: 'image_editor',
        label: 'Editor / Anotación de imágenes',
        platformHint: 'Dispositivo',
        description: 'Enviar imagen a editor o aplicación de marcado del equipo.',
        launchMode: 'share_sheet',
      },
    ];
  } else if (category === 'video') {
    categoryLabel = 'Vídeo de Inspección';
    apps = [
      {
        id: 'device_video_player',
        label: 'Reproductor de Vídeo del dispositivo',
        platformHint: 'Android / iOS / Windows / macOS',
        description: 'Reproducir con el reproductor multimedia predeterminado.',
        launchMode: 'share_or_download',
        recommended: true,
      },
      {
        id: 'vlc_player',
        label: 'VLC Media Player',
        platformHint: 'Móvil / Escritorio',
        description: 'Enviar o abrir vídeo para reproducción en VLC.',
        launchMode: 'share_or_download',
      },
      {
        id: 'system_chooser',
        label: 'Selector nativo del dispositivo ("Abrir con...")',
        platformHint: 'Menú del sistema',
        description: 'Elegir reproductor desde el menú nativo del equipo.',
        launchMode: 'share_sheet',
      },
    ];
  } else {
    categoryLabel = 'Texto / Datos Técnicos';
    apps = [
      {
        id: 'system_editor',
        label: 'Visor / Editor predeterminado del dispositivo',
        platformHint: 'Sistema operativo',
        description: 'Abrir archivo con la aplicación asociada a esta extensión.',
        launchMode: 'share_or_download',
        recommended: true,
      },
      {
        id: 'code_text_editor',
        label: 'Bloc de notas / VS Code / Editor de texto',
        platformHint: 'Escritorio / Móvil',
        description: 'Abrir archivo con editor de texto o datos estructurados.',
        launchMode: 'share_or_download',
      },
      {
        id: 'system_chooser',
        label: 'Selector nativo del dispositivo ("Abrir con...")',
        platformHint: 'Menú del sistema',
        description: 'Mostrar selector nativo del sistema operativo.',
        launchMode: 'share_sheet',
      },
    ];
  }

  const savedId = prefs[ext];
  const defaultAppId =
    savedId && apps.some((a) => a.id === savedId)
      ? savedId
      : apps.find((a) => a.recommended)?.id ?? apps[0].id;

  return {
    extension: ext,
    category,
    categoryLabel,
    apps,
    defaultAppId,
  };
}

export function getNativeAppHint(fileName: string, category: FileCategory): string {
  const ext = inferFileExtension(fileName, '').toUpperCase();
  if (ext === 'PDF') return 'Visor PDF / Adobe Acrobat / Vista previa';
  if (category === 'word') return 'Microsoft Word / Google Docs / Pages';
  if (category === 'spreadsheet') return 'Microsoft Excel / Google Sheets';
  if (category === 'office') return 'Microsoft Office (PowerPoint / Visio / Publisher)';
  if (category === 'project') return 'Microsoft Project / Visor MPP';
  if (category === 'blueprint') return 'AutoCAD / AutoCAD Mobile / DWG FastView';
  if (category === 'image') return 'Galería / Fotos del dispositivo';
  if (category === 'video') return 'Reproductor de vídeo del dispositivo';
  return 'Aplicación nativa asociada del dispositivo';
}

export async function openArchiveFileWithNativeApp(
  blob: Blob,
  fileName: string,
  rawMimeType?: string,
  options?: { selectedApp?: NativeAppOption }
): Promise<{
  method: 'share_sheet' | 'download_launch' | 'new_tab_viewer' | 'cancelled';
  selectedAppLabel: string;
}> {
  const mimeType = resolveStandardMimeType(fileName, rawMimeType || blob.type);
  const typedBlob = blob.type === mimeType ? blob : new Blob([blob], { type: mimeType });
  const selectedAppLabel =
    options?.selectedApp?.label ??
    getNativeAppHint(fileName, inferFileCategory(fileName, mimeType));

  if (options?.selectedApp?.launchMode === 'new_tab_viewer') {
    const url = URL.createObjectURL(typedBlob);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    return { method: 'new_tab_viewer', selectedAppLabel };
  }

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof File !== 'undefined'
  ) {
    try {
      const nativeFile = new File([typedBlob], fileName, {
        type: mimeType,
        lastModified: Date.now(),
      });
      const canShareFiles =
        typeof navigator.canShare === 'function' && navigator.canShare({ files: [nativeFile] });
      if (canShareFiles) {
        await navigator.share({
          files: [nativeFile],
          title: fileName,
          text: options?.selectedApp
            ? `Abrir "${fileName}" con ${options.selectedApp.label}`
            : undefined,
        });
        return { method: 'share_sheet', selectedAppLabel };
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { method: 'cancelled', selectedAppLabel };
      }
      // Fall through to typed download launch
    }
  }

  const url = URL.createObjectURL(typedBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { method: 'download_launch', selectedAppLabel };
}

export function formatArchiveBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// --- IndexedDB v2: Blobs + Dual-Mirrored Metadata + Movement Log ---
function openArchiveBlobDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB no disponible en este dispositivo.'));
      return;
    }
    const request = window.indexedDB.open(ARCHIVE_IDB_NAME, ARCHIVE_IDB_VERSION);
    request.onupgradeneeded = () => {
      const idb = request.result;
      if (!idb.objectStoreNames.contains(ARCHIVE_BLOB_STORE)) {
        idb.createObjectStore(ARCHIVE_BLOB_STORE, { keyPath: 'id' });
      }
      if (!idb.objectStoreNames.contains(ARCHIVE_META_STORE)) {
        idb.createObjectStore(ARCHIVE_META_STORE, { keyPath: 'key' });
      }
      if (!idb.objectStoreNames.contains(ARCHIVE_MOVEMENTS_STORE)) {
        idb.createObjectStore(ARCHIVE_MOVEMENTS_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('No se pudo abrir la base local del dispositivo.'));
  });
}

async function writeIdbMeta(key: string, value: unknown): Promise<void> {
  try {
    const idb = await openArchiveBlobDb();
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(ARCHIVE_META_STORE, 'readwrite');
      const store = tx.objectStore(ARCHIVE_META_STORE);
      store.put({ key, value, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Graceful fallback
  }
}

async function readIdbMeta<T>(key: string): Promise<T | null> {
  try {
    const idb = await openArchiveBlobDb();
    return await new Promise<T | null>((resolve) => {
      const tx = idb.transaction(ARCHIVE_META_STORE, 'readonly');
      const store = tx.objectStore(ARCHIVE_META_STORE);
      const req = store.get(key);
      req.onsuccess = () => {
        const res = req.result as { key: string; value?: T } | undefined;
        resolve(res?.value !== undefined ? res.value : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveLocalArchiveBlob(fileId: string, blob: Blob): Promise<void> {
  try {
    const idb = await openArchiveBlobDb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(ARCHIVE_BLOB_STORE, 'readwrite');
      const store = tx.objectStore(ARCHIVE_BLOB_STORE);
      const req = store.put({ id: fileId, blob, updatedAt: Date.now() });
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('Error guardando archivo en el dispositivo.'));
    });
    emitLocalStoreChanged('archive_blobs');
  } catch {
    // Graceful fallback if IndexedDB is restricted
  }
}

export async function loadLocalArchiveBlob(fileId: string): Promise<Blob | null> {
  try {
    const idb = await openArchiveBlobDb();
    return await new Promise<Blob | null>((resolve) => {
      const tx = idb.transaction(ARCHIVE_BLOB_STORE, 'readonly');
      const store = tx.objectStore(ARCHIVE_BLOB_STORE);
      const req = store.get(fileId);
      req.onsuccess = () => {
        const res = req.result as { id: string; blob?: Blob } | undefined;
        resolve(res?.blob instanceof Blob ? res.blob : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function loadAllLocalArchiveBlobs(): Promise<Array<{ id: string; blob: Blob }>> {
  try {
    const idb = await openArchiveBlobDb();
    return await new Promise<Array<{ id: string; blob: Blob }>>((resolve) => {
      const tx = idb.transaction(ARCHIVE_BLOB_STORE, 'readonly');
      const store = tx.objectStore(ARCHIVE_BLOB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as Array<{ id?: string; blob?: Blob }> | undefined) ?? [];
        resolve(
          rows.filter(
            (r): r is { id: string; blob: Blob } =>
              Boolean(r && typeof r.id === 'string' && r.blob instanceof Blob)
          )
        );
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function deleteLocalArchiveBlob(fileId: string): Promise<void> {
  try {
    const idb = await openArchiveBlobDb();
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(ARCHIVE_BLOB_STORE, 'readwrite');
      const store = tx.objectStore(ARCHIVE_BLOB_STORE);
      const req = store.delete(fileId);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
    emitLocalStoreChanged('archive_blobs');
  } catch {
    // Ignore IDB delete error
  }
}

export async function resolveFileBlob(file: ArchiveFileRecord): Promise<Blob | null> {
  return loadLocalArchiveBlob(file.id);
}

// --- LocalStorage + IndexedDB Dual Persistence ---
export function loadDeletedSystemFolderIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(DELETED_FOLDERS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((x): x is string => typeof x === 'string'));
    }
    return new Set();
  } catch {
    return new Set();
  }
}

export function saveDeletedSystemFolderIds(ids: Set<string>): void {
  const list = Array.from(ids);
  try {
    window.localStorage.setItem(DELETED_FOLDERS_KEY, JSON.stringify(list));
    emitLocalStoreChanged('workspace_config');
  } catch {
    // Ignore storage error
  }
  void writeIdbMeta('deleted_folders', list);
}

export function buildDefaultFolders(ownerId = 'dispositivo'): ArchiveFolderRecord[] {
  const nowIso = new Date().toISOString();
  return DEFAULT_SYSTEM_FOLDERS.map((seed) => ({
    id: seed.id,
    ownerId,
    name: seed.name,
    description: seed.description,
    category: seed.category,
    parentId: seed.parentId,
    color: seed.color,
    iconKey: seed.iconKey,
    sortOrder: seed.sortOrder,
    isSystemFolder: true,
    systemKey: seed.systemKey,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    syncedToCloud: true,
  }));
}

export function loadLocalArchiveFolders(): ArchiveFolderRecord[] {
  try {
    const raw = window.localStorage.getItem(FOLDERS_LOCAL_KEY);
    const deletedSet = loadDeletedSystemFolderIds();
    if (!raw) {
      const seeded = buildDefaultFolders('dispositivo').filter((f) => !deletedSet.has(f.id));
      saveLocalArchiveFolders(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return buildDefaultFolders('dispositivo');
    }
    const existingList = (parsed as ArchiveFolderRecord[]).filter(
      (f) => f && typeof f.id === 'string' && typeof f.name === 'string'
    );
    const existingIds = new Set(existingList.map((f) => f.id));
    const missingSeeds = buildDefaultFolders('dispositivo').filter(
      (seed) => !existingIds.has(seed.id) && !deletedSet.has(seed.id)
    );
    const merged = [...existingList, ...missingSeeds].sort((a, b) => a.sortOrder - b.sortOrder);
    if (missingSeeds.length > 0) {
      saveLocalArchiveFolders(merged);
    }
    return merged;
  } catch {
    return buildDefaultFolders('dispositivo');
  }
}

export function saveLocalArchiveFolders(folders: ArchiveFolderRecord[]): void {
  try {
    window.localStorage.setItem(FOLDERS_LOCAL_KEY, JSON.stringify(folders));
    emitLocalStoreChanged('archive_folders');
  } catch {
    // Ignore quota errors
  }
  void writeIdbMeta('folders', folders);
}

export function loadLocalArchiveFiles(): ArchiveFileRecord[] {
  try {
    const raw = window.localStorage.getItem(FILES_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as ArchiveFileRecord[]).filter(
      (f) => f && typeof f.id === 'string' && typeof f.folderId === 'string'
    );
  } catch {
    return [];
  }
}

export function saveLocalArchiveFiles(files: ArchiveFileRecord[]): void {
  try {
    window.localStorage.setItem(FILES_LOCAL_KEY, JSON.stringify(files));
    emitLocalStoreChanged('archive_files');
  } catch {
    // Ignore quota errors
  }
  void writeIdbMeta('files', files);
}

export function markSystemFolderDeletedLocally(folderId: string): void {
  const deleted = loadDeletedSystemFolderIds();
  deleted.add(folderId);
  saveDeletedSystemFolderIds(deleted);
}

export function restoreAllSystemFoldersLocally(): ArchiveFolderRecord[] {
  saveDeletedSystemFolderIds(new Set());
  const existing = loadLocalArchiveFolders();
  const existingIds = new Set(existing.map((f) => f.id));
  const missing = buildDefaultFolders('dispositivo').filter((s) => !existingIds.has(s.id));
  const merged = [...existing, ...missing].sort((a, b) => a.sortOrder - b.sortOrder);
  saveLocalArchiveFolders(merged);
  return merged;
}

// --- Movement Audit Log (Keeps Permanent Track of All File/Folder Changes) ---
export function loadArchiveMovements(): ArchiveMovementRecord[] {
  try {
    const raw = window.localStorage.getItem(MOVEMENTS_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as ArchiveMovementRecord[]).filter(
      (m) => m && typeof m.id === 'string' && typeof m.title === 'string'
    );
  } catch {
    return [];
  }
}

export function saveArchiveMovements(list: ArchiveMovementRecord[]): void {
  const trimmed = list.slice(0, 200);
  try {
    window.localStorage.setItem(MOVEMENTS_LOCAL_KEY, JSON.stringify(trimmed));
    emitLocalStoreChanged('archive_movements');
  } catch {
    // Ignore quota errors
  }
  void writeIdbMeta('movements', trimmed);
}

export function recordArchiveMovement(
  action: ArchiveMovementAction,
  title: string,
  detail: string
): ArchiveMovementRecord[] {
  const entry: ArchiveMovementRecord = {
    id: generateUniqueArchiveId('mov'),
    timestampIso: new Date().toISOString(),
    action,
    title,
    detail,
  };
  const next = [entry, ...loadArchiveMovements()].slice(0, 200);
  saveArchiveMovements(next);
  touchLastSavedTimestamp(entry.timestampIso);
  return next;
}

// --- Mobile Device Persistent Storage Preferences & Quota Inspection ---
interface StoredDevicePrefs {
  confirmed: boolean;
  confirmedAtIso: string | null;
  lastSavedIso: string | null;
}

function loadDevicePrefs(): StoredDevicePrefs {
  try {
    const raw = window.localStorage.getItem(DEVICE_PREFS_KEY);
    if (!raw) {
      return { confirmed: false, confirmedAtIso: null, lastSavedIso: null };
    }
    const parsed = JSON.parse(raw) as Partial<StoredDevicePrefs>;
    return {
      confirmed: Boolean(parsed.confirmed),
      confirmedAtIso: typeof parsed.confirmedAtIso === 'string' ? parsed.confirmedAtIso : null,
      lastSavedIso: typeof parsed.lastSavedIso === 'string' ? parsed.lastSavedIso : null,
    };
  } catch {
    return { confirmed: false, confirmedAtIso: null, lastSavedIso: null };
  }
}

function saveDevicePrefs(prefs: StoredDevicePrefs): void {
  try {
    window.localStorage.setItem(DEVICE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage error
  }
  void writeIdbMeta('device_prefs', prefs);
}

function touchLastSavedTimestamp(iso?: string): void {
  const prefs = loadDevicePrefs();
  const next: StoredDevicePrefs = {
    ...prefs,
    lastSavedIso: iso ?? new Date().toISOString(),
  };
  saveDevicePrefs(next);
}

export async function inspectDevicePersistence(): Promise<DeviceStorageStatus> {
  const prefs = loadDevicePrefs();
  const persistentSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.storage) &&
    typeof navigator.storage.persisted === 'function';

  let persistentGranted = false;
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;

  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      if (typeof navigator.storage.persisted === 'function') {
        persistentGranted = await navigator.storage.persisted();
      }
      if (typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        usageBytes = typeof est.usage === 'number' ? est.usage : null;
        quotaBytes = typeof est.quota === 'number' ? est.quota : null;
      }
    } catch {
      // Ignore storage estimate restriction
    }
  }

  return {
    confirmed: prefs.confirmed,
    confirmedAtIso: prefs.confirmedAtIso,
    persistentSupported,
    persistentGranted,
    usageBytes,
    quotaBytes,
    lastSavedIso: prefs.lastSavedIso,
  };
}

export async function requestPersistentDeviceStorage(
  folders: ArchiveFolderRecord[],
  files: ArchiveFileRecord[]
): Promise<DeviceStorageStatus> {
  let persistentGranted = false;
  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      if (typeof navigator.storage.persist === 'function') {
        persistentGranted = await navigator.storage.persist();
      } else if (typeof navigator.storage.persisted === 'function') {
        persistentGranted = await navigator.storage.persisted();
      }
    } catch {
      // Graceful fallback
    }
  }

  // Force dual-write of all folders, file metadata, and device preference to both localStorage & IndexedDB
  const nowIso = new Date().toISOString();
  saveLocalArchiveFolders(folders);
  saveLocalArchiveFiles(files);
  const existingPrefs = loadDevicePrefs();
  saveDevicePrefs({
    confirmed: true,
    confirmedAtIso: existingPrefs.confirmedAtIso ?? nowIso,
    lastSavedIso: nowIso,
  });

  await writeIdbMeta('folders', folders);
  await writeIdbMeta('files', files);
  recordArchiveMovement(
    'device_persist',
    'Guardado permanente activado en dispositivo móvil',
    `${folders.length} carpetas y ${files.length} archivos asegurados en memoria persistente.`
  );

  const inspected = await inspectDevicePersistence();
  return {
    ...inspected,
    confirmed: true,
    persistentGranted: inspected.persistentGranted || persistentGranted,
  };
}

export async function hydrateArchiveStateFromDeviceDb(): Promise<{
  folders: ArchiveFolderRecord[];
  files: ArchiveFileRecord[];
  movements: ArchiveMovementRecord[];
  deviceStatus: DeviceStorageStatus;
}> {
  const localFolders = loadLocalArchiveFolders();
  const localFiles = loadLocalArchiveFiles();
  const localMovements = loadArchiveMovements();

  const [idbFolders, idbFiles, idbMovements, idbPrefs] = await Promise.all([
    readIdbMeta<ArchiveFolderRecord[]>('folders'),
    readIdbMeta<ArchiveFileRecord[]>('files'),
    readIdbMeta<ArchiveMovementRecord[]>('movements'),
    readIdbMeta<StoredDevicePrefs>('device_prefs'),
  ]);

  let finalFolders = localFolders;
  if (Array.isArray(idbFolders) && idbFolders.length > 0) {
    const localRaw = window.localStorage.getItem(FOLDERS_LOCAL_KEY);
    if (!localRaw || idbFolders.length > localFolders.length) {
      finalFolders = idbFolders;
      try {
        window.localStorage.setItem(FOLDERS_LOCAL_KEY, JSON.stringify(finalFolders));
      } catch {
        // Ignore
      }
    }
  }

  let finalFiles = localFiles;
  if (Array.isArray(idbFiles) && idbFiles.length > 0) {
    const localRaw = window.localStorage.getItem(FILES_LOCAL_KEY);
    if (!localRaw || idbFiles.length > localFiles.length) {
      finalFiles = idbFiles;
      try {
        window.localStorage.setItem(FILES_LOCAL_KEY, JSON.stringify(finalFiles));
      } catch {
        // Ignore
      }
    }
  }

  let finalMovements = localMovements;
  if (Array.isArray(idbMovements) && idbMovements.length > localMovements.length) {
    finalMovements = idbMovements;
    try {
      window.localStorage.setItem(MOVEMENTS_LOCAL_KEY, JSON.stringify(finalMovements));
    } catch {
      // Ignore
    }
  }

  if (idbPrefs && idbPrefs.confirmed && !loadDevicePrefs().confirmed) {
    saveDevicePrefs(idbPrefs);
  }

  // Quietly request persistence if user already confirmed saving on this device
  const prefs = loadDevicePrefs();
  if (
    prefs.confirmed &&
    typeof navigator !== 'undefined' &&
    navigator.storage &&
    typeof navigator.storage.persist === 'function'
  ) {
    void navigator.storage.persist().catch(() => {});
  }

  const deviceStatus = await inspectDevicePersistence();
  return {
    folders: finalFolders,
    files: finalFiles,
    movements: finalMovements,
    deviceStatus,
  };
}

// --- Portable Backup & Real ZIP Export for Mobile Devices ---
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32Bytes(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipFromUint8Entries(entries: { path: string; data: Uint8Array }[]): Blob {
  const encoder = new TextEncoder();
  const parts: BlobPart[] = [];
  const centralEntries: Uint8Array[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.path);
    const crc = crc32Bytes(entry.data);
    const size = entry.data.length;

    const localHeader = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(localHeader);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // Stored (no compression)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    new Uint8Array(localHeader, 30).set(nameBytes);

    parts.push(localHeader);
    const dataCopy = new Uint8Array(entry.data.byteLength);
    dataCopy.set(entry.data);
    parts.push(dataCopy.buffer);

    const centralHeader = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(centralHeader);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(centralHeader, 46).set(nameBytes);

    centralEntries.push(new Uint8Array(centralHeader));
    offset += 30 + nameBytes.length + size;
  }

  let centralSize = 0;
  for (const ch of centralEntries) {
    const copy = new Uint8Array(ch.byteLength);
    copy.set(ch);
    parts.push(copy.buffer);
    centralSize += ch.length;
  }

  const endRecord = new ArrayBuffer(22);
  const ev = new DataView(endRecord);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);
  parts.push(endRecord);

  return new Blob(parts, { type: 'application/zip' });
}

export async function buildArchiveZipBlob(
  folders: ArchiveFolderRecord[],
  files: ArchiveFileRecord[]
): Promise<{ blob: Blob; includedCount: number }> {
  const folderNameMap = new Map(folders.map((f) => [f.id, sanitizeArchiveId(f.name)]));
  const entries: { path: string; data: Uint8Array }[] = [];
  const usedPaths = new Set<string>();

  for (const file of files) {
    const blob = await loadLocalArchiveBlob(file.id);
    if (!blob || blob.size <= 0) continue;
    const folderSeg = folderNameMap.get(file.folderId) || 'sin_carpeta';
    const cleanFileName = file.name.replace(/[\\/:*?"<>|]/g, '_');
    let zipPath = `SGM_API653/${folderSeg}/${cleanFileName}`;
    if (usedPaths.has(zipPath)) {
      zipPath = `SGM_API653/${folderSeg}/${file.id}_${cleanFileName}`;
    }
    usedPaths.add(zipPath);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    entries.push({ path: zipPath, data: bytes });
  }

  const csvEscape = (v: string | number) => {
    const s = String(v ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };
  const csvHeader = [
    'Carpeta',
    'Archivo',
    'Extension',
    'Tamano_Bytes',
    'Tanque',
    'OT',
    'Actualizado',
  ].join(',');
  const csvRows = files.map((f) =>
    [
      csvEscape(folderNameMap.get(f.folderId) || f.folderId),
      csvEscape(f.name),
      csvEscape(f.extension),
      csvEscape(f.sizeBytes),
      csvEscape(f.tankTag),
      csvEscape(f.otCode || ''),
      csvEscape(f.updatedAtIso),
    ].join(',')
  );
  const indexCsv = `\uFEFF${[csvHeader, ...csvRows].join('\r\n')}`;
  entries.push({
    path: 'SGM_API653/_indice_archivador.csv',
    data: new TextEncoder().encode(indexCsv),
  });

  return {
    blob: buildZipFromUint8Entries(entries),
    includedCount: Math.max(0, entries.length - 1),
  };
}

export interface PortableArchiveBackupBundle {
  format: 'sgm-api653-archive-backup-v1';
  exportedAtIso: string;
  folders: ArchiveFolderRecord[];
  files: ArchiveFileRecord[];
  blobsBase64: Record<string, string>;
}

export async function buildPortableArchiveBackupBlob(
  folders: ArchiveFolderRecord[],
  files: ArchiveFileRecord[]
): Promise<Blob> {
  const blobsBase64: Record<string, string> = {};
  for (const f of files) {
    const blob = await loadLocalArchiveBlob(f.id);
    if (blob && blob.size > 0) {
      blobsBase64[f.id] = arrayBufferToBase64(await blob.arrayBuffer());
    }
  }
  const bundle: PortableArchiveBackupBundle = {
    format: 'sgm-api653-archive-backup-v1',
    exportedAtIso: new Date().toISOString(),
    folders,
    files,
    blobsBase64,
  };
  return new Blob([JSON.stringify(bundle)], { type: 'application/json;charset=utf-8' });
}

export async function importPortableArchiveBackupFile(
  file: File
): Promise<{
  folders: ArchiveFolderRecord[];
  files: ArchiveFileRecord[];
  importedFilesCount: number;
  importedFoldersCount: number;
}> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<PortableArchiveBackupBundle>;
  if (
    !parsed ||
    parsed.format !== 'sgm-api653-archive-backup-v1' ||
    !Array.isArray(parsed.folders) ||
    !Array.isArray(parsed.files)
  ) {
    throw new Error('El archivo seleccionado no corresponde a un respaldo válido del Archivador SGM API 653.');
  }

  const currentFolders = loadLocalArchiveFolders();
  const folderMap = new Map(currentFolders.map((f) => [f.id, f]));
  let importedFoldersCount = 0;

  for (const f of parsed.folders) {
    if (!f || typeof f.id !== 'string' || typeof f.name !== 'string') continue;
    if (!folderMap.has(f.id)) importedFoldersCount += 1;
    folderMap.set(f.id, { ...f, syncedToCloud: true });
  }
  const mergedFolders = Array.from(folderMap.values()).sort((a, b) => a.sortOrder - b.sortOrder);

  const currentFiles = loadLocalArchiveFiles();
  const fileMap = new Map(currentFiles.map((f) => [f.id, f]));
  const blobsMap = parsed.blobsBase64 ?? {};
  let importedFilesCount = 0;

  for (const f of parsed.files) {
    if (!f || typeof f.id !== 'string' || typeof f.name !== 'string') continue;
    const b64 = blobsMap[f.id];
    if (typeof b64 === 'string' && b64.length > 0) {
      const bytes = base64ToUint8Array(b64);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy.buffer], {
        type: f.mimeType || 'application/octet-stream',
      });
      await saveLocalArchiveBlob(f.id, blob);
    }
    if (!fileMap.has(f.id)) importedFilesCount += 1;
    fileMap.set(f.id, { ...f, syncedToCloud: true });
  }

  const mergedFiles = Array.from(fileMap.values()).sort((a, b) =>
    b.updatedAtIso.localeCompare(a.updatedAtIso)
  );

  saveLocalArchiveFolders(mergedFolders);
  saveLocalArchiveFiles(mergedFiles);
  recordArchiveMovement(
    'backup_import',
    'Respaldo restaurado en el dispositivo',
    `${importedFoldersCount} carpetas nuevas y ${importedFilesCount} archivos importados.`
  );

  return {
    folders: mergedFolders,
    files: mergedFiles,
    importedFilesCount,
    importedFoldersCount,
  };
}

// --- Optional Native Device Folder Save (File System Access API on supported mobile/desktop browsers) ---
export function isDeviceDirectoryPickerSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'showDirectoryPicker' in window &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
  );
}

export async function saveArchiveToDeviceDirectoryPicker(
  folders: ArchiveFolderRecord[],
  files: ArchiveFileRecord[]
): Promise<{ filesWritten: number; directoryName: string }> {
  if (!isDeviceDirectoryPickerSupported()) {
    throw new Error('Tu navegador no soporta selección directa de carpeta nativa.');
  }
  const picker = (
    window as unknown as {
      showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
    }
  ).showDirectoryPicker;

  const rootDir = await picker({ mode: 'readwrite' });
  const appRoot = await rootDir.getDirectoryHandle('SGM_API653_Archivador', { create: true });

  const folderHandles = new Map<string, FileSystemDirectoryHandle>();
  for (const folder of folders) {
    const safeName = folder.name.replace(/[\\/:*?"<>|]/g, '_').slice(0, 100) || folder.id;
    const handle = await appRoot.getDirectoryHandle(safeName, { create: true });
    folderHandles.set(folder.id, handle);
  }

  let filesWritten = 0;
  for (const file of files) {
    const blob = await loadLocalArchiveBlob(file.id);
    if (!blob || blob.size <= 0) continue;
    const dirHandle = folderHandles.get(file.folderId) ?? appRoot;
    const safeFileName = file.name.replace(/[\\/:*?"<>|]/g, '_').slice(0, 140) || file.id;
    const fileHandle = await dirHandle.getFileHandle(safeFileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
    filesWritten += 1;
  }

  recordArchiveMovement(
    'device_persist',
    'Copia guardada en carpeta del dispositivo',
    `${folders.length} carpetas y ${filesWritten} archivos escritos en "${rootDir.name}/SGM_API653_Archivador".`
  );

  return {
    filesWritten,
    directoryName: rootDir.name,
  };
}
