import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  OperationType,
  db,
  handleFirestoreError,
  isTransientFirestoreOfflineError,
} from '../firebase';
import { useProcuraCloud } from '../context/ProcuraCloudContext';
import type { ProcuraActorIdentity } from './firebaseProcuraSync';
import type { DigitalSignatureRecord } from '../data/cierreT2307Data';

export const REMOTE_SIGNATURES_COLLECTION = 'sgm_remote_signatures';
export const REMOTE_SIGNATURE_WORKSPACE_ID = 'pd_guatire' as const;
export const MAX_SIGNATURE_DATA_URL_LENGTH = 250_000;

export type RemoteSignatureSlotKind = 'attendee' | 'approval' | 'conformity';

export interface RemoteSignatureDocRecord {
  workspaceId: typeof REMOTE_SIGNATURE_WORKSPACE_ID;
  id: string;
  docKey: string;
  docTitle: string;
  slotKey: string;
  slotKind: RemoteSignatureSlotKind;
  slotLabel: string;
  signerName: string;
  signerRole: string;
  signerOrg: string;
  dataUrl: string;
  width: number;
  height: number;
  inkColor: string;
  signedAtIso: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface UpsertRemoteSignatureInput {
  docKey: string;
  docTitle: string;
  slotKey: string;
  slotKind: RemoteSignatureSlotKind;
  slotLabel: string;
  signerName: string;
  signerRole: string;
  signerOrg: string;
  record: DigitalSignatureRecord;
}

export function sanitizeRemoteKey(raw: string, maxLen = 58): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned) return 'slot';
  return cleaned.slice(0, maxLen);
}

export function buildRemoteSignatureDocId(docKey: string, slotKey: string): string {
  const safeDoc = sanitizeRemoteKey(docKey, 58);
  const safeSlot = sanitizeRemoteKey(slotKey, 58);
  return `${safeDoc}__${safeSlot}`.slice(0, 128);
}

function clipText(val: string | undefined, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function isValidSignatureDataUrl(dataUrl: string): boolean {
  return (
    typeof dataUrl === 'string' &&
    dataUrl.length >= 24 &&
    dataUrl.length <= MAX_SIGNATURE_DATA_URL_LENGTH &&
    /^data:image\/(png|jpeg);base64,/.test(dataUrl)
  );
}

export function remoteDocToDigitalSignature(
  item: RemoteSignatureDocRecord
): DigitalSignatureRecord {
  return {
    dataUrl: item.dataUrl,
    width: item.width,
    height: item.height,
    signedAt: item.signedAtIso,
    inkColor: item.inkColor || '#1E3A8A',
  };
}

export async function upsertRemoteSignature(
  input: UpsertRemoteSignatureInput,
  actor: ProcuraActorIdentity
): Promise<void> {
  const docKey = sanitizeRemoteKey(input.docKey, 80);
  const slotKey = sanitizeRemoteKey(input.slotKey, 80);
  const id = buildRemoteSignatureDocId(docKey, slotKey);
  const path = `${REMOTE_SIGNATURES_COLLECTION}/${id}`;

  if (!isValidSignatureDataUrl(input.record.dataUrl)) {
    throw new Error(
      'La imagen de la firma no es válida o excede el tamaño permitido para sincronización en la nube.'
    );
  }

  const width = Math.max(1, Math.min(2000, Math.round(Number(input.record.width) || 320)));
  const height = Math.max(1, Math.min(2000, Math.round(Number(input.record.height) || 120)));
  const ref = doc(db, REMOTE_SIGNATURES_COLLECTION, id);

  try {
    const existingSnap = await getDoc(ref);
    const mutableFields = {
      docTitle: clipText(input.docTitle, 180),
      slotKind: input.slotKind,
      slotLabel: clipText(input.slotLabel, 120),
      signerName: clipText(input.signerName, 120),
      signerRole: clipText(input.signerRole, 120),
      signerOrg: clipText(input.signerOrg, 160),
      dataUrl: input.record.dataUrl,
      width,
      height,
      inkColor: clipText(input.record.inkColor || '#1E3A8A', 24),
      signedAtIso: clipText(input.record.signedAt || new Date().toISOString(), 40),
      updatedByUid: actor.uid,
      updatedByName: clipText(actor.name || 'Usuario autorizado', 120) || 'Usuario autorizado',
      updatedAt: serverTimestamp(),
    };

    if (existingSnap.exists()) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        workspaceId: REMOTE_SIGNATURE_WORKSPACE_ID,
        id,
        docKey,
        slotKey,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    if (isTransientFirestoreOfflineError(err)) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteRemoteSignature(docKey: string, slotKey: string): Promise<void> {
  const safeDoc = sanitizeRemoteKey(docKey, 80);
  const safeSlot = sanitizeRemoteKey(slotKey, 80);
  const id = buildRemoteSignatureDocId(safeDoc, safeSlot);
  const path = `${REMOTE_SIGNATURES_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, REMOTE_SIGNATURES_COLLECTION, id));
  } catch (err) {
    if (isTransientFirestoreOfflineError(err)) {
      throw err;
    }
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeDocumentSignatures(
  docKey: string,
  onUpdate: (items: RemoteSignatureDocRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const safeDoc = sanitizeRemoteKey(docKey, 80);
  const q = query(
    collection(db, REMOTE_SIGNATURES_COLLECTION),
    where('workspaceId', '==', REMOTE_SIGNATURE_WORKSPACE_ID),
    where('docKey', '==', safeDoc),
    limit(80)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: RemoteSignatureDocRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as RemoteSignatureDocRecord;
        if (data && data.slotKey && typeof data.dataUrl === 'string') {
          items.push({ ...data, id: data.id || docSnap.id });
        }
      });
      onUpdate(items);
    },
    (err) => {
      if (!isTransientFirestoreOfflineError(err)) {
        try {
          handleFirestoreError(err, OperationType.LIST, REMOTE_SIGNATURES_COLLECTION);
        } catch (wrapped) {
          onError?.(wrapped);
          return;
        }
      }
      onError?.(err);
    }
  );
}

/**
 * Generates a direct shareable URL for remote signing across any device worldwide.
 * Points to the current origin and includes ?signDoc=&signSlot= (optional) query parameters.
 */
export function buildRemoteSignLink(
  docKey: string,
  slotKey?: string,
  tank?: string
): string {
  if (typeof window === 'undefined') {
    const params = new URLSearchParams({ signDoc: sanitizeRemoteKey(docKey, 80) });
    if (slotKey) params.set('signSlot', sanitizeRemoteKey(slotKey, 80));
    if (tank) params.set('signTank', tank);
    return `?${params.toString()}`;
  }
  const url = new URL(window.location.href);
  url.searchParams.delete('signDoc');
  url.searchParams.delete('signSlot');
  url.searchParams.delete('signTank');
  url.searchParams.set('signDoc', sanitizeRemoteKey(docKey, 80));
  if (slotKey) {
    url.searchParams.set('signSlot', sanitizeRemoteKey(slotKey, 80));
  }
  if (tank) {
    url.searchParams.set('signTank', tank);
  }
  url.hash = '';
  return url.toString();
}

export interface ParsedRemoteSignDeepLink {
  docKey: string;
  slotKey?: string;
  tank?: string;
}

export function readRemoteSignDeepLink(): ParsedRemoteSignDeepLink | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const docKey = params.get('signDoc');
  if (!docKey) return null;
  return {
    docKey: sanitizeRemoteKey(docKey, 80),
    slotKey: params.get('signSlot') ? sanitizeRemoteKey(params.get('signSlot')!, 80) : undefined,
    tank: params.get('signTank') || undefined,
  };
}

export function clearRemoteSignSlotFromUrl(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has('signSlot')) return;
  url.searchParams.delete('signSlot');
  window.history.replaceState({}, '', url.toString());
}

export interface UseRemoteDocumentSignaturesResult {
  remoteBySlot: Record<string, RemoteSignatureDocRecord>;
  cloudActive: boolean;
  canWriteCloud: boolean;
  isLoading: boolean;
  isSyncing: boolean;
  lastError: string | null;
  lastSyncedAt: string | null;
  saveSignatureToCloud: (input: Omit<UpsertRemoteSignatureInput, 'docKey'>) => Promise<boolean>;
  removeSignatureFromCloud: (slotKey: string) => Promise<boolean>;
  syncBatchToCloud: (items: Array<Omit<UpsertRemoteSignatureInput, 'docKey'>>) => Promise<number>;
}

/**
 * Real-time Firestore hook for a document's digital signatures.
 * Subscribes via onSnapshot whenever the user is authenticated & authorized,
 * and delivers live updates from signers on any device worldwide.
 */
export function useRemoteDocumentSignatures(
  docKey: string,
  onRemoteSnapshot?: (bySlot: Record<string, RemoteSignatureDocRecord>) => void
): UseRemoteDocumentSignaturesResult {
  const { authReady, isAuthorizedOnline, canWriteOnline, actor } = useProcuraCloud();
  const [remoteBySlot, setRemoteBySlot] = useState<Record<string, RemoteSignatureDocRecord>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const onSnapshotRef = useRef(onRemoteSnapshot);
  onSnapshotRef.current = onRemoteSnapshot;

  const cloudActive = authReady && isAuthorizedOnline;
  const canWriteCloud = cloudActive && canWriteOnline && Boolean(actor);
  const safeDocKey = sanitizeRemoteKey(docKey, 80);

  useEffect(() => {
    if (!cloudActive) {
      setRemoteBySlot({});
      setIsLoading(false);
      setLastError(null);
      return;
    }

    setIsLoading(true);
    setLastError(null);

    const unsubscribe = subscribeDocumentSignatures(
      safeDocKey,
      (items) => {
        const nextMap: Record<string, RemoteSignatureDocRecord> = {};
        for (const item of items) {
          nextMap[item.slotKey] = item;
        }
        setRemoteBySlot(nextMap);
        setIsLoading(false);
        setLastError(null);
        setLastSyncedAt(new Date().toISOString());
        onSnapshotRef.current?.(nextMap);
      },
      (err) => {
        setIsLoading(false);
        if (isTransientFirestoreOfflineError(err)) {
          setLastError('Sin conexión — las firmas se sincronizarán al volver la red.');
        } else {
          setLastError('No se pudo sincronizar las firmas con la nube.');
        }
      }
    );

    return () => unsubscribe();
  }, [cloudActive, safeDocKey]);

  const saveSignatureToCloud = useCallback(
    async (input: Omit<UpsertRemoteSignatureInput, 'docKey'>): Promise<boolean> => {
      if (!canWriteCloud || !actor) return false;
      setIsSyncing(true);
      setLastError(null);
      try {
        await upsertRemoteSignature({ ...input, docKey: safeDocKey }, actor);
        setLastSyncedAt(new Date().toISOString());
        return true;
      } catch (err) {
        setLastError(
          isTransientFirestoreOfflineError(err)
            ? 'Sin conexión — firma guardada localmente en este dispositivo.'
            : 'Error al subir la firma a la nube.'
        );
        return false;
      } finally {
        setIsSyncing(false);
      }
    },
    [actor, canWriteCloud, safeDocKey]
  );

  const removeSignatureFromCloud = useCallback(
    async (slotKey: string): Promise<boolean> => {
      if (!canWriteCloud) return false;
      setIsSyncing(true);
      setLastError(null);
      try {
        await deleteRemoteSignature(safeDocKey, slotKey);
        setLastSyncedAt(new Date().toISOString());
        return true;
      } catch (err) {
        setLastError(
          isTransientFirestoreOfflineError(err)
            ? 'Sin conexión — firma borrada localmente.'
            : 'Error al eliminar la firma de la nube.'
        );
        return false;
      } finally {
        setIsSyncing(false);
      }
    },
    [canWriteCloud, safeDocKey]
  );

  const syncBatchToCloud = useCallback(
    async (items: Array<Omit<UpsertRemoteSignatureInput, 'docKey'>>): Promise<number> => {
      if (!canWriteCloud || !actor || items.length === 0) return 0;
      setIsSyncing(true);
      setLastError(null);
      let okCount = 0;
      try {
        for (const item of items) {
          if (!isValidSignatureDataUrl(item.record.dataUrl)) continue;
          await upsertRemoteSignature({ ...item, docKey: safeDocKey }, actor);
          okCount += 1;
        }
        if (okCount > 0) setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        setLastError(
          isTransientFirestoreOfflineError(err)
            ? 'Sin conexión — intenta sincronizar nuevamente con red.'
            : 'No se pudieron subir todas las firmas locales.'
        );
      } finally {
        setIsSyncing(false);
      }
      return okCount;
    },
    [actor, canWriteCloud, safeDocKey]
  );

  return {
    remoteBySlot,
    cloudActive,
    canWriteCloud,
    isLoading,
    isSyncing,
    lastError,
    lastSyncedAt,
    saveSignatureToCloud,
    removeSignatureFromCloud,
    syncBatchToCloud,
  };
}
