import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';

export type ArchiveCategory =
  | 'registros'
  | 'normativa_api'
  | 'sistema_sgm'
  | 'personalizado';

export type FileCategory =
  | 'document'
  | 'image'
  | 'blueprint'
  | 'video'
  | 'spreadsheet'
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

export const MAX_ARCHIVE_FILE_BYTES = 20 * 1024 * 1024; // 20 MB per file (chunked safely in Firestore)
const CHUNK_RAW_BYTES = 420 * 1024; // 420 KB binary -> ~560 KB Base64 (< 750 KB rule cap & < 1 MB doc cap)

const FOLDERS_LOCAL_KEY = 'sgm_api653_archive_folders_v1';
const FILES_LOCAL_KEY = 'sgm_api653_archive_files_v1';
const DELETED_FOLDERS_KEY = 'sgm_api653_archive_deleted_folders_v1';
const SEEDED_CLOUD_USERS_KEY = 'sgm_api653_archive_seeded_users_v1';

const ARCHIVE_IDB_NAME = 'sgm_api653_archive_blobs_db';
const ARCHIVE_IDB_VERSION = 1;
const ARCHIVE_BLOB_STORE = 'file_blobs';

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
    description: 'Órdenes de Trabajo (OT T-2303, T-2208, T-2209), EDT y fichas Niveles I–V',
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

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  const str = typeof val === 'string' ? val.trim() : fallback;
  return str.slice(0, maxLen);
}

export function inferFileExtension(fileName: string, mimeType: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx > 0 && idx < fileName.length - 1) {
    return fileName.slice(idx + 1).toUpperCase().slice(0, 20);
  }
  if (mimeType.includes('pdf')) return 'PDF';
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'JPG';
  if (mimeType.includes('png')) return 'PNG';
  if (mimeType.includes('webp')) return 'WEBP';
  if (mimeType.includes('mp4')) return 'MP4';
  if (mimeType.includes('webm')) return 'WEBM';
  if (mimeType.includes('quicktime')) return 'MOV';
  if (mimeType.includes('json')) return 'JSON';
  if (mimeType.includes('csv')) return 'CSV';
  return 'BIN';
}

export function inferFileCategory(fileName: string, mimeType: string): FileCategory {
  const ext = inferFileExtension(fileName, mimeType).toLowerCase();
  const mime = mimeType.toLowerCase();
  if (['dwg', 'dxf', 'cad', 'step', 'stp', 'iges', 'rvt', 'svg'].includes(ext)) {
    return 'blueprint';
  }
  if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic', 'tif', 'tiff'].includes(ext)) {
    return 'image';
  }
  if (mime.startsWith('video/') || ['mp4', 'webm', 'mov', 'avi', 'mkv', 'm4v', '3gp'].includes(ext)) {
    return 'video';
  }
  if (['xlsx', 'xls', 'csv', 'ods'].includes(ext) || mime.includes('spreadsheet') || mime.includes('excel')) {
    return 'spreadsheet';
  }
  if (['json', 'xml', 'yaml', 'yml'].includes(ext)) {
    return 'data';
  }
  if (['pdf', 'doc', 'docx', 'txt', 'md', 'rtf', 'odt', 'ppt', 'pptx'].includes(ext) || mime.includes('pdf') || mime.includes('word')) {
    return 'document';
  }
  return 'other';
}

export function formatArchiveBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// --- IndexedDB Binary Blob Cache ---
function openArchiveBlobDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB no disponible en este navegador.'));
      return;
    }
    const request = window.indexedDB.open(ARCHIVE_IDB_NAME, ARCHIVE_IDB_VERSION);
    request.onupgradeneeded = () => {
      const idb = request.result;
      if (!idb.objectStoreNames.contains(ARCHIVE_BLOB_STORE)) {
        idb.createObjectStore(ARCHIVE_BLOB_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('No se pudo abrir caché local de archivos.'));
  });
}

export async function saveLocalArchiveBlob(fileId: string, blob: Blob): Promise<void> {
  try {
    const idb = await openArchiveBlobDb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(ARCHIVE_BLOB_STORE, 'readwrite');
      const store = tx.objectStore(ARCHIVE_BLOB_STORE);
      const req = store.put({ id: fileId, blob, updatedAt: Date.now() });
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('Error guardando archivo local.'));
    });
  } catch {
    // Graceful degradation if IndexedDB is restricted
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
  } catch {
    // Ignore IDB delete error
  }
}

// --- LocalStorage Folders & Files Persistence ---
function loadDeletedSystemFolderIds(): Set<string> {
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

function saveDeletedSystemFolderIds(ids: Set<string>): void {
  try {
    window.localStorage.setItem(DELETED_FOLDERS_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage error
  }
}

function getSeededUsersSet(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SEEDED_CLOUD_USERS_KEY);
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

function markUserCloudSeeded(uid: string): void {
  try {
    const set = getSeededUsersSet();
    set.add(uid);
    window.localStorage.setItem(SEEDED_CLOUD_USERS_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // Ignore
  }
}

export function buildDefaultFolders(ownerId = 'local'): ArchiveFolderRecord[] {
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
    syncedToCloud: false,
  }));
}

export function loadLocalArchiveFolders(): ArchiveFolderRecord[] {
  try {
    const raw = window.localStorage.getItem(FOLDERS_LOCAL_KEY);
    const deletedSet = loadDeletedSystemFolderIds();
    if (!raw) {
      const seeded = buildDefaultFolders('local').filter((f) => !deletedSet.has(f.id));
      saveLocalArchiveFolders(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return buildDefaultFolders('local');
    }
    const existingList = (parsed as ArchiveFolderRecord[]).filter(
      (f) => f && typeof f.id === 'string' && typeof f.name === 'string'
    );
    const existingIds = new Set(existingList.map((f) => f.id));
    const missingSeeds = buildDefaultFolders('local').filter(
      (seed) => !existingIds.has(seed.id) && !deletedSet.has(seed.id)
    );
    const merged = [...existingList, ...missingSeeds].sort((a, b) => a.sortOrder - b.sortOrder);
    if (missingSeeds.length > 0) {
      saveLocalArchiveFolders(merged);
    }
    return merged;
  } catch {
    return buildDefaultFolders('local');
  }
}

export function saveLocalArchiveFolders(folders: ArchiveFolderRecord[]): void {
  try {
    window.localStorage.setItem(FOLDERS_LOCAL_KEY, JSON.stringify(folders));
  } catch {
    // Ignore quota errors
  }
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
  } catch {
    // Ignore quota errors
  }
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
  const missing = buildDefaultFolders('local').filter((s) => !existingIds.has(s.id));
  const merged = [...existing, ...missing].sort((a, b) => a.sortOrder - b.sortOrder);
  saveLocalArchiveFolders(merged);
  return merged;
}

// --- Base64 Chunking Helpers ---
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

async function splitBlobToBase64Chunks(blob: Blob): Promise<string[]> {
  const totalBytes = blob.size;
  if (totalBytes <= 0) {
    throw new Error('El archivo está vacío (0 bytes).');
  }
  if (totalBytes > MAX_ARCHIVE_FILE_BYTES) {
    throw new Error(
      `El archivo supera el límite de ${formatArchiveBytes(MAX_ARCHIVE_FILE_BYTES)} para sincronización en la nube.`
    );
  }

  const chunks: string[] = [];
  let offset = 0;
  while (offset < totalBytes) {
    const slice = blob.slice(offset, offset + CHUNK_RAW_BYTES);
    const buffer = await slice.arrayBuffer();
    chunks.push(arrayBufferToBase64(buffer));
    offset += CHUNK_RAW_BYTES;
  }
  return chunks;
}

// --- Firestore Timestamp Conversion ---
function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

// --- Cloud Subscriptions & CRUD ---
export function subscribeArchiveCloud(
  uid: string,
  callbacks: {
    onFolders: (folders: ArchiveFolderRecord[]) => void;
    onFiles: (files: ArchiveFileRecord[]) => void;
    onError: (error: Error) => void;
  }
): () => void {
  const foldersPath = `users/${uid}/archive_folders`;
  const filesPath = `users/${uid}/archive_files`;

  const foldersQuery = query(
    collection(db, foldersPath),
    where('ownerId', '==', uid)
  );
  const filesQuery = query(
    collection(db, filesPath),
    where('ownerId', '==', uid)
  );

  const unsubFolders = onSnapshot(
    foldersQuery,
    (snapshot) => {
      const list: ArchiveFolderRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          name: String(data.name ?? d.id),
          description: String(data.description ?? ''),
          category: (data.category as ArchiveCategory) || 'personalizado',
          parentId: String(data.parentId ?? 'root'),
          color: String(data.color ?? 'sky'),
          iconKey: String(data.iconKey ?? 'folder'),
          sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 500,
          isSystemFolder: Boolean(data.isSystemFolder),
          systemKey: String(data.systemKey ?? ''),
          createdAtIso: timestampToIso(data.createdAt),
          updatedAtIso: timestampToIso(data.updatedAt),
          syncedToCloud: true,
        };
      });
      list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
      callbacks.onFolders(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, foldersPath);
      } catch (wrapped) {
        callbacks.onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const unsubFiles = onSnapshot(
    filesQuery,
    (snapshot) => {
      const list: ArchiveFileRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          folderId: String(data.folderId ?? ''),
          name: String(data.name ?? d.id),
          extension: String(data.extension ?? 'BIN'),
          mimeType: String(data.mimeType ?? 'application/octet-stream'),
          fileCategory: (data.fileCategory as FileCategory) || 'other',
          sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : 0,
          chunkCount: typeof data.chunkCount === 'number' ? data.chunkCount : 1,
          tankTag: String(data.tankTag ?? 'General'),
          otCode: String(data.otCode ?? ''),
          notes: String(data.notes ?? ''),
          sourceType: (data.sourceType as ArchiveSourceType) || 'user_upload',
          uploadedByEmail: String(data.uploadedByEmail ?? ''),
          createdAtIso: timestampToIso(data.createdAt),
          updatedAtIso: timestampToIso(data.updatedAt),
          syncedToCloud: true,
        };
      });
      list.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
      callbacks.onFiles(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, filesPath);
      } catch (wrapped) {
        callbacks.onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    unsubFolders();
    unsubFiles();
  };
}

export async function ensureCloudSeededAndPushLocal(
  uid: string,
  userEmail: string,
  cloudFolders: ArchiveFolderRecord[],
  cloudFiles: ArchiveFileRecord[]
): Promise<{ foldersPushed: number; filesPushed: number }> {
  const foldersPath = `users/${uid}/archive_folders`;
  const cloudFolderIds = new Set(cloudFolders.map((f) => f.id));
  const cloudFileIds = new Set(cloudFiles.map((f) => f.id));
  const alreadySeededForUser = getSeededUsersSet().has(uid);
  const deletedSet = loadDeletedSystemFolderIds();

  let foldersPushed = 0;
  let filesPushed = 0;

  const localFolders = loadLocalArchiveFolders();
  const foldersToPush: ArchiveFolderRecord[] = [];

  if (!alreadySeededForUser && cloudFolders.length === 0) {
    // Seed system folders + any local custom folders
    for (const f of localFolders) {
      if (!cloudFolderIds.has(f.id)) {
        foldersToPush.push(f);
      }
    }
    const localIds = new Set(localFolders.map((f) => f.id));
    for (const seed of buildDefaultFolders(uid)) {
      if (!localIds.has(seed.id) && !cloudFolderIds.has(seed.id) && !deletedSet.has(seed.id)) {
        foldersToPush.push(seed);
      }
    }
  } else {
    // Push any locally created folders that haven't been synced to cloud yet
    for (const f of localFolders) {
      if (!f.syncedToCloud && !cloudFolderIds.has(f.id)) {
        foldersToPush.push(f);
      }
    }
  }

  for (const folder of foldersToPush) {
    const safeId = sanitizeArchiveId(folder.id);
    const docRef = doc(db, foldersPath, safeId);
    try {
      await setDoc(docRef, {
        id: safeId,
        ownerId: uid,
        name: clampString(folder.name, 120, 'Carpeta'),
        description: clampString(folder.description, 300, ''),
        category: folder.category,
        parentId: sanitizeArchiveId(folder.parentId || 'root'),
        color: clampString(folder.color, 32, 'sky'),
        iconKey: clampString(folder.iconKey, 40, 'folder'),
        sortOrder: Number.isFinite(folder.sortOrder) ? folder.sortOrder : 500,
        isSystemFolder: Boolean(folder.isSystemFolder),
        systemKey: clampString(folder.systemKey, 80, ''),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      foldersPushed += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `${foldersPath}/${safeId}`);
    }
  }

  markUserCloudSeeded(uid);

  // Push any unsynced local files whose blobs are in IndexedDB
  const localFiles = loadLocalArchiveFiles();
  for (const lf of localFiles) {
    if (!lf.syncedToCloud && !cloudFileIds.has(lf.id)) {
      const blob = await loadLocalArchiveBlob(lf.id);
      if (!blob || blob.size <= 0) continue;
      await uploadBlobToCloud(uid, userEmail, {
        fileId: lf.id,
        folderId: lf.folderId,
        name: lf.name,
        mimeType: lf.mimeType,
        tankTag: lf.tankTag,
        otCode: lf.otCode,
        notes: lf.notes,
        sourceType: lf.sourceType,
        blob,
      });
      filesPushed += 1;
    }
  }

  return { foldersPushed, filesPushed };
}

export async function restoreDefaultSystemFoldersCloud(uid: string): Promise<void> {
  saveDeletedSystemFolderIds(new Set());
  const foldersPath = `users/${uid}/archive_folders`;
  const existingSnap = await getDocs(
    query(collection(db, foldersPath), where('ownerId', '==', uid))
  );
  const existingIds = new Set(existingSnap.docs.map((d) => d.id));

  for (const seed of buildDefaultFolders(uid)) {
    if (existingIds.has(seed.id)) continue;
    try {
      await setDoc(doc(db, foldersPath, seed.id), {
        id: seed.id,
        ownerId: uid,
        name: clampString(seed.name, 120, seed.id),
        description: clampString(seed.description, 300, ''),
        category: seed.category,
        parentId: 'root',
        color: seed.color,
        iconKey: seed.iconKey,
        sortOrder: seed.sortOrder,
        isSystemFolder: true,
        systemKey: seed.systemKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `${foldersPath}/${seed.id}`);
    }
  }
}

export async function createFolderCloud(
  uid: string,
  payload: {
    name: string;
    description: string;
    category: ArchiveCategory;
    parentId?: string;
    color: string;
    iconKey?: string;
    sortOrder?: number;
  }
): Promise<string> {
  const folderId = generateUniqueArchiveId('carpeta');
  const foldersPath = `users/${uid}/archive_folders`;
  try {
    await setDoc(doc(db, foldersPath, folderId), {
      id: folderId,
      ownerId: uid,
      name: clampString(payload.name, 120, 'Nueva carpeta'),
      description: clampString(payload.description, 300, ''),
      category: payload.category,
      parentId: sanitizeArchiveId(payload.parentId ?? 'root'),
      color: clampString(payload.color, 32, 'sky'),
      iconKey: clampString(payload.iconKey, 40, 'folder'),
      sortOrder: typeof payload.sortOrder === 'number' ? payload.sortOrder : 500,
      isSystemFolder: false,
      systemKey: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return folderId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${foldersPath}/${folderId}`);
  }
}

export async function updateFolderCloud(
  uid: string,
  folderId: string,
  updates: {
    name: string;
    description: string;
    category: ArchiveCategory;
    color: string;
  }
): Promise<void> {
  const safeId = sanitizeArchiveId(folderId);
  const docPath = `users/${uid}/archive_folders/${safeId}`;
  try {
    await updateDoc(doc(db, docPath), {
      name: clampString(updates.name, 120, 'Carpeta'),
      description: clampString(updates.description, 300, ''),
      category: updates.category,
      color: clampString(updates.color, 32, 'sky'),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteFolderAndFilesCloud(
  uid: string,
  folderId: string,
  childFiles: ArchiveFileRecord[]
): Promise<void> {
  for (const file of childFiles) {
    await deleteFileCloud(uid, file.id);
  }
  const safeId = sanitizeArchiveId(folderId);
  const docPath = `users/${uid}/archive_folders/${safeId}`;
  try {
    await deleteDoc(doc(db, docPath));
    markSystemFolderDeletedLocally(safeId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

export async function uploadBlobToCloud(
  uid: string,
  userEmail: string,
  params: {
    fileId?: string;
    folderId: string;
    name: string;
    mimeType: string;
    tankTag: string;
    otCode: string;
    notes: string;
    sourceType: ArchiveSourceType;
    blob: Blob;
    onProgress?: (pct: number) => void;
  }
): Promise<string> {
  const safeFolderId = sanitizeArchiveId(params.folderId);
  const fileId = params.fileId ? sanitizeArchiveId(params.fileId) : generateUniqueArchiveId('archivo');
  const safeName = clampString(params.name, 180, 'archivo_sgm');
  const safeMime = clampString(params.mimeType || params.blob.type, 120, 'application/octet-stream');
  const extension = inferFileExtension(safeName, safeMime);
  const fileCategory = inferFileCategory(safeName, safeMime);

  const chunks = await splitBlobToBase64Chunks(params.blob);
  params.onProgress?.(20);

  // Cache binary locally immediately for offline & fast preview
  await saveLocalArchiveBlob(fileId, params.blob);

  const filesPath = `users/${uid}/archive_files`;
  const fileDocPath = `${filesPath}/${fileId}`;

  try {
    await setDoc(doc(db, filesPath, fileId), {
      id: fileId,
      ownerId: uid,
      folderId: safeFolderId,
      name: safeName,
      extension,
      mimeType: safeMime,
      fileCategory,
      sizeBytes: params.blob.size,
      chunkCount: chunks.length,
      tankTag: clampString(params.tankTag, 20, 'General'),
      otCode: clampString(params.otCode, 40, ''),
      notes: clampString(params.notes, 600, ''),
      sourceType: params.sourceType,
      uploadedByEmail: clampString(userEmail, 160, ''),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, fileDocPath);
  }

  params.onProgress?.(40);

  const chunksColPath = `${fileDocPath}/chunks`;
  for (let i = 0; i < chunks.length; i += 1) {
    const chunkId = `chunk_${String(i).padStart(4, '0')}`;
    const chunkPath = `${chunksColPath}/${chunkId}`;
    try {
      await setDoc(doc(db, chunksColPath, chunkId), {
        id: chunkId,
        ownerId: uid,
        fileId,
        chunkIndex: i,
        dataBase64: chunks[i],
        createdAt: serverTimestamp(),
      });
      const pct = 40 + Math.round(((i + 1) / chunks.length) * 60);
      params.onProgress?.(pct);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, chunkPath);
    }
  }

  return fileId;
}

export async function updateFileMetadataCloud(
  uid: string,
  fileId: string,
  updates: {
    name: string;
    folderId: string;
    tankTag: string;
    otCode: string;
    notes: string;
  }
): Promise<void> {
  const safeFileId = sanitizeArchiveId(fileId);
  const docPath = `users/${uid}/archive_files/${safeFileId}`;
  try {
    await updateDoc(doc(db, docPath), {
      name: clampString(updates.name, 180, 'archivo'),
      folderId: sanitizeArchiveId(updates.folderId),
      tankTag: clampString(updates.tankTag, 20, 'General'),
      otCode: clampString(updates.otCode, 40, ''),
      notes: clampString(updates.notes, 600, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteFileCloud(uid: string, fileId: string): Promise<void> {
  const safeFileId = sanitizeArchiveId(fileId);
  const fileDocPath = `users/${uid}/archive_files/${safeFileId}`;
  const chunksColPath = `${fileDocPath}/chunks`;

  try {
    const chunksSnap = await getDocs(
      query(collection(db, chunksColPath), where('ownerId', '==', uid))
    );
    if (!chunksSnap.empty) {
      const batchSize = 400;
      for (let i = 0; i < chunksSnap.docs.length; i += batchSize) {
        const batch = writeBatch(db);
        chunksSnap.docs.slice(i, i + batchSize).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    await deleteDoc(doc(db, fileDocPath));
    await deleteLocalArchiveBlob(safeFileId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, fileDocPath);
  }
}

export async function resolveFileBlob(
  uid: string | null,
  file: ArchiveFileRecord
): Promise<Blob | null> {
  const cached = await loadLocalArchiveBlob(file.id);
  if (cached && cached.size > 0) {
    return cached;
  }
  if (!uid) return null;

  const safeFileId = sanitizeArchiveId(file.id);
  const chunksColPath = `users/${uid}/archive_files/${safeFileId}/chunks`;
  try {
    const snap = await getDocs(
      query(collection(db, chunksColPath), where('ownerId', '==', uid))
    );
    if (snap.empty) return null;
    const sorted = snap.docs
      .map((d) => d.data() as { chunkIndex?: number; dataBase64?: string })
      .sort((a, b) => (a.chunkIndex ?? 0) - (b.chunkIndex ?? 0));

    const parts: BlobPart[] = [];
    for (const chunk of sorted) {
      if (typeof chunk.dataBase64 === 'string' && chunk.dataBase64.length > 0) {
        const bytes = base64ToUint8Array(chunk.dataBase64);
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        parts.push(copy.buffer);
      }
    }
    if (parts.length === 0) return null;
    const assembled = new Blob(parts, { type: file.mimeType || 'application/octet-stream' });
    await saveLocalArchiveBlob(file.id, assembled);
    return assembled;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, chunksColPath);
  }
}
