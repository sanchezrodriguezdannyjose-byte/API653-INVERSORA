import { Modality, TankId } from '../data/activitiesData';
import { emitLocalStoreChanged } from './cloudSyncBus';

export interface EvidenceRecord {
  id: string;
  otCode: string;
  tank: TankId;
  modality: Modality;
  kind: 'image' | 'video';
  title: string;
  notes: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  blob: Blob;
}

const DB_NAME = 'sgm_api653_evidence_db';
const DB_VERSION = 1;
const STORE_NAME = 'ot_evidences';

function openEvidenceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB no está disponible en este navegador.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('by_otCode', 'otCode', { unique: false });
        store.createIndex('by_createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('No se pudo abrir la base de datos local de testigos.'));
  });
}

export async function listAllEvidences(): Promise<EvidenceRecord[]> {
  try {
    const db = await openEvidenceDb();
    return await new Promise<EvidenceRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const records = (req.result as EvidenceRecord[]) ?? [];
        records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        resolve(records);
      };
      req.onerror = () => reject(req.error ?? new Error('Error al leer testigos almacenados.'));
    });
  } catch {
    return [];
  }
}

export async function saveEvidence(record: EvidenceRecord): Promise<void> {
  const db = await openEvidenceDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('No se pudo guardar el testigo en almacenamiento local.'));
  });
  emitLocalStoreChanged('ot_evidences');
}

export async function deleteEvidence(id: string): Promise<void> {
  const db = await openEvidenceDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('No se pudo eliminar el testigo.'));
  });
  emitLocalStoreChanged('ot_evidences');
}

export async function clearAllEvidences(): Promise<void> {
  try {
    const db = await openEvidenceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () =>
        reject(req.error ?? new Error('No se pudieron limpiar los testigos locales.'));
    });
    emitLocalStoreChanged('ot_evidences');
  } catch {
    // Ignore storage clear errors when IndexedDB is unavailable
  }
}

/**
 * Downscales large mobile camera photos (> 1600px) to keep IndexedDB fast while preserving visual clarity.
 */
export async function optimizeCapturedImage(file: File): Promise<{ blob: Blob; mimeType: string }> {
  if (!file.type.startsWith('image/')) {
    return { blob: file, mimeType: file.type || 'application/octet-stream' };
  }
  if (file.size <= 650 * 1024) {
    return { blob: file, mimeType: file.type || 'image/jpeg' };
  }

  return await new Promise((resolve) => {
    const imgUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1600;
        let targetW = img.naturalWidth || 1280;
        let targetH = img.naturalHeight || 720;

        if (targetW > maxDim || targetH > maxDim) {
          if (targetW >= targetH) {
            targetH = Math.round((targetH / targetW) * maxDim);
            targetW = maxDim;
          } else {
            targetW = Math.round((targetW / targetH) * maxDim);
            targetH = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(imgUrl);
          resolve({ blob: file, mimeType: file.type || 'image/jpeg' });
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        canvas.toBlob(
          (compressed) => {
            URL.revokeObjectURL(imgUrl);
            if (compressed && compressed.size < file.size) {
              resolve({ blob: compressed, mimeType: 'image/jpeg' });
            } else {
              resolve({ blob: file, mimeType: file.type || 'image/jpeg' });
            }
          },
          'image/jpeg',
          0.84
        );
      } catch {
        URL.revokeObjectURL(imgUrl);
        resolve({ blob: file, mimeType: file.type || 'image/jpeg' });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(imgUrl);
      resolve({ blob: file, mimeType: file.type || 'image/jpeg' });
    };
    img.src = imgUrl;
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface QaPhotoEvidenceItem {
  id: string;
  title: string;
  notes: string;
  createdAt: string;
  dataUrl: string;
  width: number;
  height: number;
}

export async function listOtPhotoWitnessCounts(): Promise<Record<string, number>> {
  const all = await listAllEvidences();
  const counts: Record<string, number> = {};
  all.forEach((rec) => {
    if (rec.kind === 'image') {
      counts[rec.otCode] = (counts[rec.otCode] ?? 0) + 1;
    }
  });
  return counts;
}

export async function countOtPhotoEvidences(otCode: string): Promise<number> {
  const all = await listAllEvidences();
  return all.filter((rec) => rec.otCode === otCode && rec.kind === 'image').length;
}

async function blobToNormalizedJpegDataUrl(
  blob: Blob
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }
  const objectUrl = URL.createObjectURL(blob);
  try {
    const decoded = await new Promise<{ dataUrl: string; width: number; height: number } | null>(
      (resolve) => {
        const img = new Image();
        img.onload = () => {
          try {
            const maxDim = 1100;
            let width = img.naturalWidth || 960;
            let height = img.naturalHeight || 720;
            if (width > maxDim || height > maxDim) {
              if (width >= height) {
                height = Math.max(1, Math.round((height / width) * maxDim));
                width = maxDim;
              } else {
                width = Math.max(1, Math.round((width / height) * maxDim));
                height = maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(null);
              return;
            }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
            resolve({ dataUrl, width, height });
          } catch {
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = objectUrl;
      }
    );
    if (decoded) return decoded;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  // Fallback FileReader if canvas conversion cannot run
  if (typeof FileReader !== 'undefined') {
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
          resolve({ dataUrl: reader.result, width: 960, height: 720 });
        } else {
          resolve(null);
        }
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  }
  return null;
}

export async function loadOtPhotoEvidencesForPdf(
  otCode: string
): Promise<QaPhotoEvidenceItem[]> {
  const all = await listAllEvidences();
  const images = all.filter((rec) => rec.otCode === otCode && rec.kind === 'image');
  const results: QaPhotoEvidenceItem[] = [];
  for (const imgRec of images) {
    const converted = await blobToNormalizedJpegDataUrl(imgRec.blob);
    if (!converted) continue;
    results.push({
      id: imgRec.id,
      title: imgRec.title,
      notes: imgRec.notes,
      createdAt: imgRec.createdAt,
      dataUrl: converted.dataUrl,
      width: converted.width,
      height: converted.height,
    });
  }
  return results;
}

