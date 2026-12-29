import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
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
export const SIGNATURE_INVITES_COLLECTION = 'sgm_signature_invites';
export const REMOTE_SIGNATURE_WORKSPACE_ID = 'pd_guatire' as const;
export const MAX_SIGNATURE_DATA_URL_LENGTH = 250_000;
const DEFAULT_INVITE_TTL_DAYS = 14;

export type RemoteSignatureSlotKind = 'attendee' | 'approval' | 'conformity';
export type SignatureInviteStatus = 'pending' | 'signed' | 'revoked';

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

export interface SignatureInviteDocRecord {
  workspaceId: typeof REMOTE_SIGNATURE_WORKSPACE_ID;
  token: string;
  docKey: string;
  docTitle: string;
  slotKey: string;
  slotKind: RemoteSignatureSlotKind;
  slotLabel: string;
  signerName: string;
  signerRole: string;
  signerOrg: string;
  status: SignatureInviteStatus;
  dataUrl: string;
  width: number;
  height: number;
  inkColor: string;
  signedAtIso: string;
  expiresAt: Timestamp;
  createdByUid: string;
  createdByName: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface CreateSignatureInviteInput {
  docKey: string;
  docTitle: string;
  slotKey: string;
  slotKind: RemoteSignatureSlotKind;
  slotLabel: string;
  signerName: string;
  signerRole: string;
  signerOrg: string;
  ttlDays?: number;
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

export function isValidInviteToken(token: string): boolean {
  return typeof token === 'string' && /^[a-f0-9]{32,64}$/.test(token);
}

export function generateInviteToken(): string {
  const bytes = new Uint8Array(20); // 160-bit unguessable token (40 hex chars)
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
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

export function inviteDocToRemoteSignature(
  inv: SignatureInviteDocRecord
): RemoteSignatureDocRecord {
  return {
    workspaceId: inv.workspaceId,
    id: buildRemoteSignatureDocId(inv.docKey, inv.slotKey),
    docKey: inv.docKey,
    docTitle: inv.docTitle,
    slotKey: inv.slotKey,
    slotKind: inv.slotKind,
    slotLabel: inv.slotLabel,
    signerName: inv.signerName,
    signerRole: inv.signerRole,
    signerOrg: inv.signerOrg,
    dataUrl: inv.dataUrl,
    width: inv.width,
    height: inv.height,
    inkColor: inv.inkColor || '#1E3A8A',
    signedAtIso: inv.signedAtIso,
    updatedByUid: inv.createdByUid,
    updatedByName: inv.signerName || inv.createdByName || 'Firma QR',
    createdAt: inv.createdAt,
    updatedAt: inv.updatedAt,
  };
}

export function isInviteExpired(inv: SignatureInviteDocRecord): boolean {
  const exp = inv.expiresAt;
  if (!exp) return false;
  const ms =
    typeof (exp as Timestamp).toMillis === 'function'
      ? (exp as Timestamp).toMillis()
      : new Date(String(exp)).getTime();
  return Number.isFinite(ms) && ms <= Date.now();
}

export async function createSignatureInvite(
  input: CreateSignatureInviteInput,
  actor: ProcuraActorIdentity
): Promise<SignatureInviteDocRecord> {
  const token = generateInviteToken();
  const ttlDays = Math.max(1, Math.min(29, Math.round(input.ttlDays ?? DEFAULT_INVITE_TTL_DAYS)));
  const expiresAt = Timestamp.fromMillis(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
  const path = `${SIGNATURE_INVITES_COLLECTION}/${token}`;

  const payload = {
    workspaceId: REMOTE_SIGNATURE_WORKSPACE_ID,
    token,
    docKey: sanitizeRemoteKey(input.docKey, 80),
    docTitle: clipText(input.docTitle, 180),
    slotKey: sanitizeRemoteKey(input.slotKey, 80),
    slotKind: input.slotKind,
    slotLabel: clipText(input.slotLabel, 120),
    signerName: clipText(input.signerName, 120),
    signerRole: clipText(input.signerRole, 120),
    signerOrg: clipText(input.signerOrg, 160),
    status: 'pending' as SignatureInviteStatus,
    dataUrl: '',
    width: 0,
    height: 0,
    inkColor: '#1E3A8A',
    signedAtIso: '',
    expiresAt,
    createdByUid: actor.uid,
    createdByName: clipText(actor.name || 'Usuario autorizado', 120) || 'Usuario autorizado',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, SIGNATURE_INVITES_COLLECTION, token), payload);
    return {
      ...payload,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };
  } catch (err) {
    if (isTransientFirestoreOfflineError(err)) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export const SERVER_SIGNATURE_EVENT = 'sgm-server-signature-signed';

interface RawServerSignInvite {
  workspaceId: 'pd_guatire';
  token: string;
  docKey: string;
  docTitle: string;
  slotKey: string;
  slotKind: RemoteSignatureSlotKind;
  slotLabel: string;
  signerName: string;
  signerRole: string;
  signerOrg: string;
  status: SignatureInviteStatus;
  dataUrl: string;
  width: number;
  height: number;
  inkColor: string;
  signedAtIso: string;
  expiresAtMs: number;
  createdByUid: string;
  createdByName: string;
  createdAtIso?: string;
  updatedAtIso?: string;
}

function rawServerInviteToDocRecord(raw: RawServerSignInvite): SignatureInviteDocRecord {
  return {
    workspaceId: REMOTE_SIGNATURE_WORKSPACE_ID,
    token: raw.token,
    docKey: raw.docKey,
    docTitle: raw.docTitle,
    slotKey: raw.slotKey,
    slotKind: raw.slotKind,
    slotLabel: raw.slotLabel,
    signerName: raw.signerName,
    signerRole: raw.signerRole,
    signerOrg: raw.signerOrg,
    status: raw.status,
    dataUrl: raw.dataUrl || '',
    width: raw.width || 0,
    height: raw.height || 0,
    inkColor: raw.inkColor || '#1E3A8A',
    signedAtIso: raw.signedAtIso || '',
    expiresAt: Timestamp.fromMillis(raw.expiresAtMs || Date.now() + DEFAULT_INVITE_TTL_DAYS * 86400000),
    createdByUid: raw.createdByUid || 'local_operator',
    createdByName: raw.createdByName || 'Operador SGM',
    createdAt: raw.createdAtIso ? Timestamp.fromDate(new Date(raw.createdAtIso)) : Timestamp.now(),
    updatedAt: raw.updatedAtIso ? Timestamp.fromDate(new Date(raw.updatedAtIso)) : Timestamp.now(),
  };
}

export function dispatchServerSignatureSigned(invite: SignatureInviteDocRecord): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(SERVER_SIGNATURE_EVENT, {
      detail: { docKey: invite.docKey, invite },
    })
  );
}

export async function createServerSignatureInvite(
  input: CreateSignatureInviteInput,
  actor?: ProcuraActorIdentity | null
): Promise<SignatureInviteDocRecord> {
  const res = await fetch('/api/signature-invites', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...input,
      createdByUid: actor?.uid || 'local_operator',
      createdByName: actor?.name || 'Operador SGM',
    }),
  });
  if (!res.ok) {
    throw new Error('No se pudo crear la invitación QR en el servidor.');
  }
  const data = (await res.json()) as { ok: boolean; invite?: RawServerSignInvite };
  if (!data.ok || !data.invite) {
    throw new Error('Respuesta inválida del servidor al crear QR.');
  }
  return rawServerInviteToDocRecord(data.invite);
}

export async function getServerSignatureInviteByToken(
  token: string
): Promise<SignatureInviteDocRecord | null> {
  if (!isValidInviteToken(token)) return null;
  const res = await fetch(`/api/signature-invites/${encodeURIComponent(token)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Error al consultar QR en el servidor.');
  const data = (await res.json()) as { ok: boolean; invite?: RawServerSignInvite };
  return data.ok && data.invite ? rawServerInviteToDocRecord(data.invite) : null;
}

export async function submitServerSignatureForInvite(
  token: string,
  record: DigitalSignatureRecord,
  signerNameOverride?: string
): Promise<void> {
  const res = await fetch(`/api/signature-invites/${encodeURIComponent(token)}/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dataUrl: record.dataUrl,
      width: record.width,
      height: record.height,
      inkColor: record.inkColor || '#1E3A8A',
      signedAtIso: record.signedAt || new Date().toISOString(),
      signerName: signerNameOverride,
    }),
  });
  if (!res.ok) {
    throw new Error('No se pudo registrar la firma en el servidor.');
  }
}

export async function revokeServerSignatureInvite(token: string): Promise<void> {
  if (!isValidInviteToken(token)) return;
  try {
    await fetch(`/api/signature-invites/${encodeURIComponent(token)}/revoke`, {
      method: 'POST',
    });
  } catch {
    // Ignore revoke errors
  }
}

export async function getServerSignedInvitesForDoc(
  docKey: string
): Promise<SignatureInviteDocRecord[]> {
  const safeDoc = sanitizeRemoteKey(docKey, 80);
  try {
    const res = await fetch(`/api/signature-invites/doc/${encodeURIComponent(safeDoc)}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { ok: boolean; invites?: RawServerSignInvite[] };
    if (!data.ok || !Array.isArray(data.invites)) return [];
    return data.invites.map(rawServerInviteToDocRecord);
  } catch {
    return [];
  }
}

export function subscribeServerSignatureInviteByToken(
  token: string,
  onUpdate: (invite: SignatureInviteDocRecord | null) => void
): () => void {
  if (!isValidInviteToken(token)) {
    onUpdate(null);
    return () => {};
  }
  let stopped = false;
  let timerId: number | null = null;
  const poll = async () => {
    if (stopped) return;
    const visible = typeof document === 'undefined' || document.visibilityState === 'visible';
    if (visible) {
      try {
        const updated = await getServerSignatureInviteByToken(token);
        if (!stopped) {
          onUpdate(updated);
          if (updated?.status === 'signed' || updated?.status === 'revoked') {
            return;
          }
        }
      } catch {
        // Keep polling gently on transient hiccups
      }
    }
    if (!stopped) {
      timerId = window.setTimeout(() => {
        void poll();
      }, visible ? 5000 : 15000);
    }
  };
  void poll();
  return () => {
    stopped = true;
    if (timerId !== null) window.clearTimeout(timerId);
  };
}

export async function getSignatureInviteByToken(
  token: string
): Promise<SignatureInviteDocRecord | null> {
  if (!isValidInviteToken(token)) return null;
  try {
    const snap = await getDoc(doc(db, SIGNATURE_INVITES_COLLECTION, token));
    if (snap.exists()) {
      return snap.data() as SignatureInviteDocRecord;
    }
  } catch {
    // Fall back to Express server invite store when Firestore is unreachable/unauthorized
  }
  return getServerSignatureInviteByToken(token);
}

export function subscribeSignatureInviteByToken(
  token: string,
  onUpdate: (invite: SignatureInviteDocRecord | null) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!isValidInviteToken(token)) {
    onUpdate(null);
    return () => {};
  }
  const ref = doc(db, SIGNATURE_INVITES_COLLECTION, token);
  return onSnapshot(
    ref,
    (snap) => {
      onUpdate(snap.exists() ? (snap.data() as SignatureInviteDocRecord) : null);
    },
    (err) => {
      onError?.(err);
    }
  );
}

/**
 * Called directly from the signer's phone after scanning the QR code.
 * Works WITHOUT Google login — protected by the 160-bit single-use token rule.
 */
export async function submitSignatureForInvite(
  token: string,
  record: DigitalSignatureRecord,
  signerNameOverride?: string
): Promise<void> {
  if (!isValidInviteToken(token)) {
    throw new Error('El código QR de firma no es válido.');
  }
  if (!isValidSignatureDataUrl(record.dataUrl)) {
    throw new Error(
      'La imagen de la firma no es válida o excede el tamaño máximo permitido.'
    );
  }
  const width = Math.max(1, Math.min(2000, Math.round(Number(record.width) || 320)));
  const height = Math.max(1, Math.min(2000, Math.round(Number(record.height) || 120)));
  const ref = doc(db, SIGNATURE_INVITES_COLLECTION, token);
  const path = `${SIGNATURE_INVITES_COLLECTION}/${token}`;

  const updatePayload: Record<string, unknown> = {
    status: 'signed',
    dataUrl: record.dataUrl,
    width,
    height,
    inkColor: clipText(record.inkColor || '#1E3A8A', 24),
    signedAtIso: clipText(record.signedAt || new Date().toISOString(), 40),
    updatedAt: serverTimestamp(),
  };

  if (typeof signerNameOverride === 'string') {
    updatePayload.signerName = clipText(signerNameOverride, 120);
  }

  try {
    await updateDoc(ref, updatePayload);
  } catch {
    // Automatically submit to server-backed QR store when invite lives on the Express backend
    await submitServerSignatureForInvite(token, record, signerNameOverride);
  }
}

export async function revokeSignatureInvite(token: string): Promise<void> {
  if (!isValidInviteToken(token)) return;
  const ref = doc(db, SIGNATURE_INVITES_COLLECTION, token);
  try {
    await updateDoc(ref, {
      status: 'revoked',
      dataUrl: '',
      signedAtIso: '',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore Firestore errors and revoke on Express backend
  }
  await revokeServerSignatureInvite(token);
}

export function subscribeDocumentSignedInvites(
  docKey: string,
  onUpdate: (items: SignatureInviteDocRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const safeDoc = sanitizeRemoteKey(docKey, 80);
  const q = query(
    collection(db, SIGNATURE_INVITES_COLLECTION),
    where('workspaceId', '==', REMOTE_SIGNATURE_WORKSPACE_ID),
    where('docKey', '==', safeDoc),
    limit(60)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: SignatureInviteDocRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as SignatureInviteDocRecord;
        if (
          data &&
          data.status === 'signed' &&
          data.slotKey &&
          typeof data.dataUrl === 'string' &&
          data.dataUrl.length >= 24
        ) {
          items.push({ ...data, token: data.token || docSnap.id });
        }
      });
      onUpdate(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

async function deleteInvitesForSlot(docKey: string, slotKey: string): Promise<void> {
  const safeDoc = sanitizeRemoteKey(docKey, 80);
  const safeSlot = sanitizeRemoteKey(slotKey, 80);
  try {
    const q = query(
      collection(db, SIGNATURE_INVITES_COLLECTION),
      where('workspaceId', '==', REMOTE_SIGNATURE_WORKSPACE_ID),
      where('docKey', '==', safeDoc),
      limit(60)
    );
    const snap = await getDocs(q);
    const tasks: Array<Promise<void>> = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as SignatureInviteDocRecord;
      if (data && data.slotKey === safeSlot) {
        tasks.push(deleteDoc(doc(db, SIGNATURE_INVITES_COLLECTION, docSnap.id)));
      }
    });
    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
  } catch {
    // Non-fatal cleanup if offline
  }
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
    await deleteInvitesForSlot(safeDoc, safeSlot);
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
 * Returns the best base URL for external phones scanning a QR code.
 * In AI Studio dev preview (ais-dev-*), maps to the public shared preview host (ais-pre-*)
 * so external devices can open the signing pad immediately.
 */
export function isRunningOnDevPreviewHost(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.startsWith('ais-dev-');
}

export function resolveShareOrigin(preferPublicHost = true): string {
  if (typeof window === 'undefined') return '';
  if (preferPublicHost && window.location.hostname.startsWith('ais-dev-')) {
    return window.location.origin.replace('://ais-dev-', '://ais-pre-');
  }
  return window.location.origin;
}

export function buildQrInviteShareUrl(token: string, preferPublicHost = true): string {
  const params = new URLSearchParams({ signToken: token });
  if (typeof window === 'undefined') return `?${params.toString()}`;
  return `${resolveShareOrigin(preferPublicHost)}/?${params.toString()}`;
}

export function readQrSignTokenFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get('signToken') || '').trim().toLowerCase();
  return isValidInviteToken(raw) ? raw : null;
}

/**
 * Generates a direct shareable URL for remote signing across any device worldwide.
 * Points to the current (or shared preview) origin and includes ?signDoc=&signSlot= (optional).
 */
export function buildRemoteSignLink(
  docKey: string,
  slotKey?: string,
  tank?: string,
  preferPublicHost = true
): string {
  const params = new URLSearchParams({ signDoc: sanitizeRemoteKey(docKey, 80) });
  if (slotKey) params.set('signSlot', sanitizeRemoteKey(slotKey, 80));
  if (tank) params.set('signTank', tank);
  if (typeof window === 'undefined') return `?${params.toString()}`;
  return `${resolveShareOrigin(preferPublicHost)}/?${params.toString()}`;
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
 * Subscribes to BOTH canonical `sgm_remote_signatures` AND signed `sgm_signature_invites`
 * so instant QR signatures submitted without Google login appear immediately on the document
 * and are automatically mirrored permanently into `sgm_remote_signatures`.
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
  const mirroredTokensRef = useRef<Set<string>>(new Set());

  const cloudActive = authReady && isAuthorizedOnline;
  const canWriteCloud = cloudActive && canWriteOnline && Boolean(actor);
  const safeDocKey = sanitizeRemoteKey(docKey, 80);

  useEffect(() => {
    if (!cloudActive) {
      let cancelled = false;
      const serverMerged: Record<string, RemoteSignatureDocRecord> = {};

      const applyServerInvite = (inv: SignatureInviteDocRecord) => {
        if (inv.docKey !== safeDocKey || inv.status !== 'signed' || !inv.dataUrl) return;
        const existing = serverMerged[inv.slotKey];
        if (!existing || String(inv.signedAtIso || '') >= String(existing.signedAtIso || '')) {
          serverMerged[inv.slotKey] = inviteDocToRemoteSignature(inv);
        }
      };

      void getServerSignedInvitesForDoc(safeDocKey).then((items) => {
        if (cancelled) return;
        items.forEach(applyServerInvite);
        if (Object.keys(serverMerged).length > 0) {
          const snapshot = { ...serverMerged };
          setRemoteBySlot(snapshot);
          setLastSyncedAt(new Date().toISOString());
          onSnapshotRef.current?.(snapshot);
        } else {
          setRemoteBySlot({});
        }
        setIsLoading(false);
        setLastError(null);
      });

      const handleServerSigned = (ev: Event) => {
        const detail = (ev as CustomEvent<{ docKey?: string; invite?: SignatureInviteDocRecord }>).detail;
        if (!detail?.invite || detail.docKey !== safeDocKey) return;
        applyServerInvite(detail.invite);
        const snapshot = { ...serverMerged };
        setRemoteBySlot(snapshot);
        setLastSyncedAt(new Date().toISOString());
        onSnapshotRef.current?.(snapshot);
      };
      window.addEventListener(SERVER_SIGNATURE_EVENT, handleServerSigned);
      return () => {
        cancelled = true;
        window.removeEventListener(SERVER_SIGNATURE_EVENT, handleServerSigned);
      };
    }

    setIsLoading(true);
    setLastError(null);

    let canonicalItems: RemoteSignatureDocRecord[] = [];
    let signedInvites: SignatureInviteDocRecord[] = [];

    const emitMerged = () => {
      const merged: Record<string, RemoteSignatureDocRecord> = {};
      for (const item of canonicalItems) {
        merged[item.slotKey] = item;
      }

      for (const inv of signedInvites) {
        const existing = merged[inv.slotKey];
        const isNewer =
          !existing || String(inv.signedAtIso || '') > String(existing.signedAtIso || '');
        if (isNewer) {
          merged[inv.slotKey] = inviteDocToRemoteSignature(inv);

          // Mirror newly received QR signature into canonical collection so it persists forever
          if (
            canWriteCloud &&
            actor &&
            !mirroredTokensRef.current.has(inv.token) &&
            isValidSignatureDataUrl(inv.dataUrl)
          ) {
            mirroredTokensRef.current.add(inv.token);
            void upsertRemoteSignature(
              {
                docKey: safeDocKey,
                docTitle: inv.docTitle,
                slotKey: inv.slotKey,
                slotKind: inv.slotKind,
                slotLabel: inv.slotLabel,
                signerName: inv.signerName,
                signerRole: inv.signerRole,
                signerOrg: inv.signerOrg,
                record: {
                  dataUrl: inv.dataUrl,
                  width: inv.width,
                  height: inv.height,
                  inkColor: inv.inkColor || '#1E3A8A',
                  signedAt: inv.signedAtIso,
                },
              },
              actor
            ).catch(() => {
              mirroredTokensRef.current.delete(inv.token);
            });
          }
        }
      }

      setRemoteBySlot(merged);
      setIsLoading(false);
      setLastError(null);
      setLastSyncedAt(new Date().toISOString());
      onSnapshotRef.current?.(merged);
    };

    const unsubCanonical = subscribeDocumentSignatures(
      safeDocKey,
      (items) => {
        canonicalItems = items;
        emitMerged();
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

    const unsubInvites = subscribeDocumentSignedInvites(
      safeDocKey,
      (items) => {
        signedInvites = items;
        emitMerged();
      },
      () => {
        // Non-fatal: canonical listener keeps working if invites listener fails transiently
      }
    );

    return () => {
      unsubCanonical();
      unsubInvites();
    };
  }, [cloudActive, canWriteCloud, actor, safeDocKey]);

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
