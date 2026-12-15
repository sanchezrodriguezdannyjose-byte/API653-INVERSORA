import {
  User,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  CollectionReference,
  DocumentData,
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isTransientFirestoreOfflineError,
} from '../firebase';
import {
  PROCURA_CORPORATE_META,
  ProcuraCatalogConfig,
  ProcuraMasterItem,
  ProcuraPurchaseOrderDoc,
  ProcuraRequisitionDoc,
  ProcuraSupplierRecord,
  formatOcCodeFromSequence,
  recalculateMasterItem,
} from './procuraMasterStorage';
import { GeneralInventoryItem } from './generalInventoryStorage';
import { ConsumableInventoryOverride } from './consumablesInventory';

export const PROCURA_WORKSPACE_ID = 'pd_guatire' as const;
export const BOOTSTRAP_ADMIN_EMAIL = 'sanchezrodriguezdannyjose@gmail.com';

export type ProcuraMemberRole = 'admin' | 'editor' | 'viewer';

export interface ProcuraMemberRecord {
  uid: string;
  emailLower: string;
  fullName: string;
  roleTitle: string;
  role: ProcuraMemberRole;
  active: boolean;
  inviteId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ProcuraInviteRecord {
  inviteId: string;
  emailLower: string;
  fullName: string;
  roleTitle: string;
  role: ProcuraMemberRole;
  active: boolean;
  createdByUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type ProcuraAccessResolution =
  | { status: 'signed_out' }
  | { status: 'unverified_email'; email: string }
  | { status: 'revoked'; member: ProcuraMemberRecord }
  | { status: 'unauthorized'; email: string }
  | { status: 'authorized'; member: ProcuraMemberRecord };

export interface ProcuraActorIdentity {
  uid: string;
  name: string;
}

export function toFirestoreDocId(rawId: string, fallbackPrefix = 'doc'): string {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  if (cleaned.length >= 1) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`.slice(0, 128);
}

export function buildInviteIdFromEmail(email: string): string {
  const norm = email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 118);
  return `inv_${norm || 'user'}`;
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : val == null ? fallback : String(val);
  return s.slice(0, maxLen);
}

function clampNonNeg(val: unknown, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}

export async function signInProcuraWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutProcuraGoogle(): Promise<void> {
  await signOut(auth);
}

export async function resolveProcuraMemberForUser(
  user: User | null
): Promise<ProcuraAccessResolution> {
  if (!user) return { status: 'signed_out' };
  const emailLower = (user.email || '').trim().toLowerCase();
  if (!emailLower || !user.emailVerified) {
    return { status: 'unverified_email', email: user.email || '' };
  }

  const memberRef = doc(db, 'procura_members', user.uid);
  const memberPath = `procura_members/${user.uid}`;
  let memberSnap = null;
  try {
    memberSnap = await getDoc(memberRef);
  } catch (error) {
    if (isTransientFirestoreOfflineError(error)) {
      try {
        memberSnap = await getDocFromCache(memberRef);
      } catch {
        memberSnap = null;
      }
      if (!memberSnap && emailLower === BOOTSTRAP_ADMIN_EMAIL) {
        return {
          status: 'authorized',
          member: {
            uid: user.uid,
            emailLower,
            fullName:
              clampStr(user.displayName || 'Ing. Danny Sánchez', 120) ||
              'Ing. Danny Sánchez',
            roleTitle: 'Administrador del Sistema',
            role: 'admin',
            active: true,
            inviteId: '',
            createdAt: null,
            updatedAt: null,
          },
        };
      }
      if (!memberSnap) {
        throw new Error(
          'Sin conexión con la nube en este momento. El sistema reintentará al recuperar internet.'
        );
      }
    } else {
      handleFirestoreError(error, OperationType.GET, memberPath);
    }
  }

  if (memberSnap && memberSnap.exists()) {
    const data = memberSnap.data() as ProcuraMemberRecord;
    if (!data.active) {
      return { status: 'revoked', member: data };
    }
    return { status: 'authorized', member: data };
  }

  // Bootstrap Admin auto-registration on first sign-in
  if (emailLower === BOOTSTRAP_ADMIN_EMAIL) {
    const newMember = {
      uid: user.uid,
      emailLower,
      fullName: clampStr(user.displayName || 'Ing. Danny Sánchez', 120) || 'Ing. Danny Sánchez',
      roleTitle: 'Administrador del Sistema',
      role: 'admin' as ProcuraMemberRole,
      active: true,
      inviteId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(memberRef, newMember);
      const createdSnap = await getDoc(memberRef);
      return {
        status: 'authorized',
        member: (createdSnap.data() as ProcuraMemberRecord) ?? {
          ...newMember,
          createdAt: null,
          updatedAt: null,
        },
      };
    } catch (error) {
      if (isTransientFirestoreOfflineError(error)) {
        return {
          status: 'authorized',
          member: {
            ...newMember,
            createdAt: null,
            updatedAt: null,
          },
        };
      }
      handleFirestoreError(error, OperationType.CREATE, memberPath);
    }
  }

  // Check if user has an active pre-authorized invite matching emailLower
  try {
    const invitesQuery = query(
      collection(db, 'procura_invites'),
      where('emailLower', '==', emailLower),
      limit(5)
    );
    const invitesSnap = await getDocs(invitesQuery);
    const activeInvite = invitesSnap.docs
      .map((d) => d.data() as ProcuraInviteRecord)
      .find((inv) => inv.active === true && inv.emailLower === emailLower);

    if (!activeInvite) {
      return { status: 'unauthorized', email: user.email || emailLower };
    }

    const claimedMember = {
      uid: user.uid,
      emailLower,
      fullName: clampStr(activeInvite.fullName || user.displayName || emailLower, 120),
      roleTitle: clampStr(activeInvite.roleTitle || 'Operador de Procura', 120),
      role: activeInvite.role,
      active: true,
      inviteId: activeInvite.inviteId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'procura_members', user.uid), claimedMember);
    const savedSnap = await getDoc(doc(db, 'procura_members', user.uid));
    return {
      status: 'authorized',
      member: (savedSnap.data() as ProcuraMemberRecord) ?? {
        ...claimedMember,
        createdAt: null,
        updatedAt: null,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'procura_invites');
  }
}

export function subscribeProcuraAdminDirectory(params: {
  onMembers: (members: ProcuraMemberRecord[]) => void;
  onInvites: (invites: ProcuraInviteRecord[]) => void;
  onError?: (err: unknown) => void;
}): () => void {
  const { onMembers, onInvites, onError } = params;
  const membersQ = query(collection(db, 'procura_members'), limit(200));
  const invitesQ = query(collection(db, 'procura_invites'), limit(200));

  const unsubMembers = onSnapshot(
    membersQ,
    (snap) => {
      onMembers(snap.docs.map((d) => d.data() as ProcuraMemberRecord));
    },
    (error) => {
      if (onError) onError(error);
      if (isTransientFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, 'procura_members');
    }
  );

  const unsubInvites = onSnapshot(
    invitesQ,
    (snap) => {
      onInvites(snap.docs.map((d) => d.data() as ProcuraInviteRecord));
    },
    (error) => {
      if (onError) onError(error);
      if (isTransientFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, 'procura_invites');
    }
  );

  return () => {
    unsubMembers();
    unsubInvites();
  };
}

export async function upsertProcuraAuthorizedInvite(params: {
  email: string;
  fullName: string;
  roleTitle: string;
  role: ProcuraMemberRole;
  active: boolean;
  createdByUid: string;
  existingMembers: ProcuraMemberRecord[];
}): Promise<void> {
  const emailLower = params.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
    throw new Error('Ingresa un correo electrónico válido de Google.');
  }
  const inviteId = buildInviteIdFromEmail(emailLower);
  const inviteRef = doc(db, 'procura_invites', inviteId);
  const fullName = clampStr(params.fullName.trim() || emailLower, 120);
  const roleTitle = clampStr(params.roleTitle.trim() || 'Especialista de Procura', 120);

  try {
    const existingSnap = await getDoc(inviteRef);
    if (existingSnap.exists()) {
      await updateDoc(inviteRef, {
        emailLower: clampStr(emailLower, 160),
        fullName,
        roleTitle,
        role: params.role,
        active: params.active,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(inviteRef, {
        inviteId,
        emailLower: clampStr(emailLower, 160),
        fullName,
        roleTitle,
        role: params.role,
        active: params.active,
        createdByUid: clampStr(params.createdByUid, 128),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `procura_invites/${inviteId}`);
  }

  // Also synchronize any already-claimed member doc for that email
  const matchedMembers = params.existingMembers.filter((m) => m.emailLower === emailLower);
  for (const member of matchedMembers) {
    try {
      await updateDoc(doc(db, 'procura_members', member.uid), {
        fullName,
        roleTitle,
        role: params.role,
        active: params.active,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `procura_members/${member.uid}`);
    }
  }
}

export async function updateProcuraMemberAccess(params: {
  member: ProcuraMemberRecord;
  active: boolean;
  role: ProcuraMemberRole;
}): Promise<void> {
  const { member, active, role } = params;
  try {
    await updateDoc(doc(db, 'procura_members', member.uid), {
      fullName: member.fullName,
      roleTitle: member.roleTitle,
      role,
      active,
      updatedAt: serverTimestamp(),
    });
    if (member.inviteId) {
      const invRef = doc(db, 'procura_invites', member.inviteId);
      const invSnap = await getDoc(invRef);
      if (invSnap.exists()) {
        await updateDoc(invRef, {
          role,
          active,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `procura_members/${member.uid}`);
  }
}

export async function removeProcuraInvite(inviteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'procura_invites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `procura_invites/${inviteId}`);
  }
}

// -----------------------------------------------------------------------------
// Blueprint-Synchronized Entity Sanitizers (exact keys & bounds)
// -----------------------------------------------------------------------------
function sanitizeMasterItemPayload(
  item: ProcuraMasterItem,
  actor: ProcuraActorIdentity
) {
  const recalc = recalculateMasterItem(item);
  const id = toFirestoreDocId(recalc.id, 'mitem');
  return {
    id,
    mutable: {
      itemNumber: clampNonNeg(recalc.itemNumber, 0),
      requisitionNumber: clampStr(recalc.requisitionNumber, 64),
      department: clampStr(recalc.department, 80, 'Operaciones'),
      category: clampStr(recalc.category, 80, 'Materiales Industriales'),
      description: clampStr(recalc.description, 1000),
      priority: clampStr(recalc.priority, 48, 'Normal'),
      requestDateYmd: clampStr(recalc.requestDateYmd, 20),
      responseDateYmd: clampStr(recalc.responseDateYmd, 20),
      quantity: clampNonNeg(recalc.quantity, 0),
      unit: clampStr(recalc.unit, 32, 'UND'),
      quote1Usd: clampNonNeg(recalc.quote1Usd, 0),
      quote2Usd: clampNonNeg(recalc.quote2Usd, 0),
      quote3Usd: clampNonNeg(recalc.quote3Usd, 0),
      totalEstimatedUsd: clampNonNeg(recalc.totalEstimatedUsd, 0),
      status: clampStr(recalc.status, 48, 'Pendiente'),
      selectedSupplier: clampStr(recalc.selectedSupplier, 200),
      observations: clampStr(recalc.observations, 1500),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario Procura', 120),
    },
  };
}

function sanitizeRequisitionPayload(
  req: ProcuraRequisitionDoc,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(req.id, 'req');
  const sig = req.signatories ?? {
    solicitadoNombre: PROCURA_CORPORATE_META.firmas.solicitadoPor.nombre,
    solicitadoCargo: PROCURA_CORPORATE_META.firmas.solicitadoPor.cargo,
    elaboradoNombre: PROCURA_CORPORATE_META.firmas.elaboradoPor.nombre,
    elaboradoCargo: PROCURA_CORPORATE_META.firmas.elaboradoPor.cargo,
    verificadoNombre: PROCURA_CORPORATE_META.firmas.verificadoPor.nombre,
    verificadoCargo: PROCURA_CORPORATE_META.firmas.verificadoPor.cargo,
    aprobadoNombre: PROCURA_CORPORATE_META.firmas.aprobadoPor.nombre,
    aprobadoCargo: PROCURA_CORPORATE_META.firmas.aprobadoPor.cargo,
  };
  return {
    id,
    mutable: {
      code: clampStr(req.code || id, 64) || id,
      issueDateYmd: clampStr(req.issueDateYmd, 20),
      executionWeek: clampStr(req.executionWeek, 64),
      requestingArea: clampStr(req.requestingArea, 80, 'Operaciones'),
      priority: clampStr(req.priority, 48, 'Normal'),
      currency: clampStr(req.currency, 32, 'USD ($)'),
      applyIva: Boolean(req.applyIva),
      technicalNotes: clampStr(req.technicalNotes, 2000),
      lines: (Array.isArray(req.lines) ? req.lines : []).slice(0, 150).map((l, idx) => ({
        id: toFirestoreDocId(l.id || `line_${idx + 1}`, 'reql'),
        itemNumber: clampNonNeg(l.itemNumber, idx + 1),
        requisitionRef: clampStr(l.requisitionRef, 64),
        description: clampStr(l.description, 500),
        category: clampStr(l.category, 80, 'Materiales Industriales'),
        quantity: clampNonNeg(l.quantity, 0),
        unit: clampStr(l.unit, 32, 'UND'),
        supplier1: clampStr(l.supplier1, 160),
        quote1UnitUsd: clampNonNeg(l.quote1UnitUsd, 0),
        supplier2: clampStr(l.supplier2, 160),
        quote2UnitUsd: clampNonNeg(l.quote2UnitUsd, 0),
        supplier3: clampStr(l.supplier3, 160),
        quote3UnitUsd: clampNonNeg(l.quote3UnitUsd, 0),
        awardedSupplier: clampStr(l.awardedSupplier, 160),
        status: clampStr(l.status, 40, 'Pendiente por Cotizar'),
      })),
      signatories: {
        solicitadoNombre: clampStr(sig.solicitadoNombre, 120),
        solicitadoCargo: clampStr(sig.solicitadoCargo, 120),
        elaboradoNombre: clampStr(sig.elaboradoNombre, 120),
        elaboradoCargo: clampStr(sig.elaboradoCargo, 120),
        verificadoNombre: clampStr(sig.verificadoNombre, 120),
        verificadoCargo: clampStr(sig.verificadoCargo, 120),
        aprobadoNombre: clampStr(sig.aprobadoNombre, 120),
        aprobadoCargo: clampStr(sig.aprobadoCargo, 120),
      },
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario Procura', 120),
    },
  };
}

function sanitizePurchaseOrderPayload(
  oc: ProcuraPurchaseOrderDoc,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(oc.id, 'oc');
  const validStatuses = new Set(['Emitida', 'Aprobada', 'Entregada', 'Cerrada', 'Anulada']);
  return {
    id,
    mutable: {
      ocNumber: clampStr(oc.ocNumber || id, 64) || id,
      requisitionCode: clampStr(oc.requisitionCode, 64),
      supplierId: clampStr(oc.supplierId, 128),
      supplierName: clampStr(oc.supplierName, 200),
      supplierRif: clampStr(oc.supplierRif, 40),
      supplierFiscalAddress: clampStr(oc.supplierFiscalAddress, 400),
      supplierContact: clampStr(oc.supplierContact, 120),
      supplierPhoneEmail: clampStr(oc.supplierPhoneEmail, 200),
      paymentCondition: clampStr(oc.paymentCondition, 160),
      deliveryAddress: clampStr(oc.deliveryAddress, 400),
      companyReceiver: clampStr(oc.companyReceiver, 200),
      issueDateYmd: clampStr(oc.issueDateYmd, 20),
      bankAccountToTransfer: clampStr(oc.bankAccountToTransfer, 200),
      bankHolderOrMobilePay: clampStr(oc.bankHolderOrMobilePay, 200),
      supplierQuoteRef: clampStr(oc.supplierQuoteRef, 120),
      currency: clampStr(oc.currency, 32, 'USD ($)'),
      bcvRateVes: clampNonNeg(oc.bcvRateVes, 0),
      bcvRateDateYmd: clampStr(oc.bcvRateDateYmd ?? oc.issueDateYmd, 20),
      autoSyncBcv: oc.autoSyncBcv !== false,
      status: validStatuses.has(oc.status) ? oc.status : 'Emitida',
      deliveryDeadline: clampStr(oc.deliveryDeadline, 120),
      freightUsd: clampNonNeg(oc.freightUsd, 0),
      applyIva: Boolean(oc.applyIva),
      billingClause: clampStr(oc.billingClause, 1000),
      warrantyClause: clampStr(oc.warrantyClause, 1000),
      lines: (Array.isArray(oc.lines) ? oc.lines : []).slice(0, 150).map((l, idx) => ({
        id: toFirestoreDocId(l.id || `ocl_${idx + 1}`, 'ocl'),
        itemNumber: clampNonNeg(l.itemNumber, idx + 1),
        partNumber: clampStr(l.partNumber, 80),
        description: clampStr(l.description, 500),
        equipmentApplication: clampStr(l.equipmentApplication, 160),
        quantity: clampNonNeg(l.quantity, 0),
        unit: clampStr(l.unit, 32, 'UND'),
        unitPriceUsd: clampNonNeg(l.unitPriceUsd, 0),
        discountPct: clampNonNeg(l.discountPct, 0),
      })),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario Procura', 120),
    },
  };
}

function sanitizeSupplierPayload(
  sup: ProcuraSupplierRecord,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(sup.id, 'sup');
  return {
    id,
    mutable: {
      code: clampStr(sup.code || id, 40) || id,
      businessName: clampStr(sup.businessName, 200),
      rif: clampStr(sup.rif, 40),
      category: clampStr(sup.category, 80),
      contactName: clampStr(sup.contactName, 120),
      phone: clampStr(sup.phone, 80),
      email: clampStr(sup.email, 160),
      fiscalAddress: clampStr(sup.fiscalAddress, 400),
      bankName: clampStr(sup.bankName, 120),
      bankAccount: clampStr(sup.bankAccount, 120),
      mobilePayInfo: clampStr(sup.mobilePayInfo, 200),
      paymentTerms: clampStr(sup.paymentTerms, 160),
      approved: Boolean(sup.approved),
      notes: clampStr(sup.notes, 1000),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario Procura', 120),
    },
  };
}

function sanitizeGeneralInventoryPayload(
  inv: GeneralInventoryItem,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(inv.id, 'inv');
  const validConditions = new Set(['Nuevo', 'Operativo', 'En Revisión']);
  return {
    id,
    mutable: {
      code: clampStr(inv.code || id, 40) || id,
      description: clampStr(inv.description, 500),
      category: clampStr(inv.category, 80, 'Otros'),
      unit: clampStr(inv.unit, 32, 'UND'),
      currentStock: clampNonNeg(inv.currentStock, 0),
      minStock: clampNonNeg(inv.minStock, 0),
      location: clampStr(inv.location, 160),
      condition: validConditions.has(inv.condition) ? inv.condition : 'Nuevo',
      lastCountDateYmd: clampStr(inv.lastCountDateYmd, 20),
      notes: clampStr(inv.notes, 1000),
      updatedAtIso: clampStr(inv.updatedAtIso || new Date().toISOString(), 40),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario Procura', 120),
    },
  };
}

function sanitizeCatalogConfigPayload(
  cat: ProcuraCatalogConfig,
  actor: ProcuraActorIdentity
) {
  return {
    departments: (cat.departments || []).slice(0, 40).map((d) => clampStr(d, 80)),
    categories: (cat.categories || []).slice(0, 50).map((c) => clampStr(c, 80)),
    priorities: (cat.priorities || []).slice(0, 20).map((p) => clampStr(p, 48)),
    units: (cat.units || []).slice(0, 50).map((u) => clampStr(u, 32)),
    defaultBcvRateVes: clampNonNeg(cat.defaultBcvRateVes, 0),
    defaultBcvDateYmd: clampStr(cat.defaultBcvDateYmd ?? '', 20),
    defaultPaymentTerms: clampStr(cat.defaultPaymentTerms, 160),
    defaultDeliveryDeadline: clampStr(cat.defaultDeliveryDeadline, 160),
    updatedByUid: actor.uid,
    updatedByName: clampStr(actor.name || 'Usuario Procura', 120),
  };
}

function sanitizeConsumablePayload(
  consumableId: string,
  ov: ConsumableInventoryOverride,
  actor: ProcuraActorIdentity
) {
  const id = toFirestoreDocId(consumableId, 'cons');
  return {
    id,
    mutable: {
      initialStock: clampNonNeg(ov.initialStock, 0),
      reorderPoint: clampNonNeg(ov.reorderPoint, 0),
      maxStock: clampNonNeg(ov.maxStock ?? 0, 0),
      receivedRestock: clampNonNeg(ov.receivedRestock, 0),
      stockInitialized: Boolean(ov.stockInitialized),
      updatedByUid: actor.uid,
      updatedByName: clampStr(actor.name || 'Usuario Procura', 120),
    },
  };
}

// -----------------------------------------------------------------------------
// Diff-Based Real-Time Collection Synchronization Engine
// -----------------------------------------------------------------------------
export interface TrackedCollectionState {
  fingerprints: Map<string, string>;
  existsInCloud: Set<string>;
}

export function createEmptyTrackedState(): TrackedCollectionState {
  return {
    fingerprints: new Map(),
    existsInCloud: new Set(),
  };
}

function stripSyncMeta<T extends Record<string, unknown>>(docData: T): T {
  const copy = { ...docData };
  delete copy.workspaceId;
  delete copy.createdAt;
  delete copy.updatedAt;
  delete copy.updatedByUid;
  delete copy.updatedByName;
  return copy;
}

export function subscribeWorkspaceCollection<T>(params: {
  collectionName: string;
  tracked: TrackedCollectionState;
  onData: (items: T[], meta: { lastEditorName: string | null }) => void;
  onError?: (error: unknown) => void;
}): () => void {
  const { collectionName, tracked, onData, onError } = params;
  const colQuery = query(
    collection(db, collectionName),
    where('workspaceId', '==', PROCURA_WORKSPACE_ID),
    limit(500)
  );

  return onSnapshot(
    colQuery,
    (snapshot) => {
      const nextItems: T[] = [];
      const nextFingerprints = new Map<string, string>();
      const nextExists = new Set<string>();
      let latestEditor: string | null = null;
      let latestMillis = 0;

      snapshot.docs.forEach((docSnap) => {
        const raw = docSnap.data() as Record<string, unknown>;
        const updatedAt = raw.updatedAt as Timestamp | undefined;
        const ms = updatedAt && typeof updatedAt.toMillis === 'function' ? updatedAt.toMillis() : 0;
        if (ms >= latestMillis && typeof raw.updatedByName === 'string') {
          latestMillis = ms;
          latestEditor = raw.updatedByName;
        }
        const domain = stripSyncMeta(raw) as unknown as T;
        nextItems.push(domain);
        const docId = docSnap.id;
        nextExists.add(docId);
        // Fingerprint domain fields (without audit meta) to prevent redundant writes
        nextFingerprints.set(docId, JSON.stringify(domain));
      });

      tracked.fingerprints = nextFingerprints;
      tracked.existsInCloud = nextExists;
      onData(nextItems, { lastEditorName: latestEditor });
    },
    (error) => {
      if (onError) onError(error);
      if (isTransientFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, collectionName);
    }
  );
}

export async function syncCollectionDiffToFirestore<T>(params: {
  collectionName: string;
  items: T[];
  tracked: TrackedCollectionState;
  actor: ProcuraActorIdentity;
  sanitize: (item: T, actor: ProcuraActorIdentity) => {
    id: string;
    mutable: Record<string, unknown>;
  };
  allowDelete?: boolean;
}): Promise<void> {
  const {
    collectionName,
    items,
    tracked,
    actor,
    sanitize,
    allowDelete = true,
  } = params;

  const nextMap = new Map<string, Record<string, unknown>>();
  const nextFingerprints = new Map<string, string>();

  for (const item of items) {
    const { id, mutable } = sanitize(item, actor);
    nextMap.set(id, mutable);
    // Compute domain fingerprint excluding updatedByUid/updatedByName
    const domainOnly = { id, ...mutable };
    delete (domainOnly as Record<string, unknown>).updatedByUid;
    delete (domainOnly as Record<string, unknown>).updatedByName;
    nextFingerprints.set(id, JSON.stringify(domainOnly));
  }

  const colRef = collection(db, collectionName) as CollectionReference<DocumentData>;
  const operations: Array<() => Promise<void>> = [];

  for (const [id, mutable] of nextMap.entries()) {
    const nextFp = nextFingerprints.get(id)!;
    const prevFp = tracked.fingerprints.get(id);
    if (prevFp === nextFp) continue;

    const ref = doc(colRef, id);
    if (tracked.existsInCloud.has(id)) {
      tracked.fingerprints.set(id, nextFp);
      operations.push(async () => {
        try {
          await updateDoc(ref, {
            ...mutable,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `${collectionName}/${id}`);
        }
      });
    } else {
      tracked.existsInCloud.add(id);
      tracked.fingerprints.set(id, nextFp);
      operations.push(async () => {
        try {
          await setDoc(ref, {
            workspaceId: PROCURA_WORKSPACE_ID,
            id,
            ...mutable,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `${collectionName}/${id}`);
        }
      });
    }
  }

  if (allowDelete) {
    for (const prevId of Array.from(tracked.existsInCloud)) {
      if (!nextMap.has(prevId)) {
        tracked.existsInCloud.delete(prevId);
        tracked.fingerprints.delete(prevId);
        operations.push(async () => {
          try {
            await deleteDoc(doc(colRef, prevId));
          } catch (error) {
            handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${prevId}`);
          }
        });
      }
    }
  }

  for (const op of operations) {
    await op();
  }
}

export async function syncMasterItemsToFirestore(
  items: ProcuraMasterItem[],
  tracked: TrackedCollectionState,
  actor: ProcuraActorIdentity
): Promise<void> {
  return syncCollectionDiffToFirestore({
    collectionName: 'procura_master_items',
    items,
    tracked,
    actor,
    sanitize: sanitizeMasterItemPayload,
  });
}

export async function syncRequisitionsToFirestore(
  items: ProcuraRequisitionDoc[],
  tracked: TrackedCollectionState,
  actor: ProcuraActorIdentity
): Promise<void> {
  return syncCollectionDiffToFirestore({
    collectionName: 'procura_requisitions',
    items,
    tracked,
    actor,
    sanitize: sanitizeRequisitionPayload,
  });
}

export async function syncPurchaseOrdersToFirestore(
  items: ProcuraPurchaseOrderDoc[],
  tracked: TrackedCollectionState,
  actor: ProcuraActorIdentity
): Promise<void> {
  return syncCollectionDiffToFirestore({
    collectionName: 'procura_purchase_orders',
    items,
    tracked,
    actor,
    sanitize: sanitizePurchaseOrderPayload,
  });
}

export async function syncSuppliersToFirestore(
  items: ProcuraSupplierRecord[],
  tracked: TrackedCollectionState,
  actor: ProcuraActorIdentity
): Promise<void> {
  return syncCollectionDiffToFirestore({
    collectionName: 'procura_suppliers',
    items,
    tracked,
    actor,
    sanitize: sanitizeSupplierPayload,
  });
}

export async function syncGeneralInventoryToFirestore(
  items: GeneralInventoryItem[],
  tracked: TrackedCollectionState,
  actor: ProcuraActorIdentity
): Promise<void> {
  return syncCollectionDiffToFirestore({
    collectionName: 'procura_general_inventory',
    items,
    tracked,
    actor,
    sanitize: sanitizeGeneralInventoryPayload,
  });
}

export async function syncConsumablesMapToFirestore(
  configMap: Record<string, ConsumableInventoryOverride>,
  tracked: TrackedCollectionState,
  actor: ProcuraActorIdentity
): Promise<void> {
  const entries = Object.entries(configMap).map(([id, ov]) => ({ id, ov }));
  return syncCollectionDiffToFirestore({
    collectionName: 'procura_consumables',
    items: entries,
    tracked,
    actor,
    sanitize: (entry, act) => sanitizeConsumablePayload(entry.id, entry.ov, act),
    allowDelete: false,
  });
}

export function subscribeCatalogConfig(params: {
  onData: (config: ProcuraCatalogConfig) => void;
  onExistsChange?: (exists: boolean) => void;
  onError?: (error: unknown) => void;
}): () => void {
  const ref = doc(db, 'procura_catalogs', PROCURA_WORKSPACE_ID);
  return onSnapshot(
    ref,
    (snap) => {
      params.onExistsChange?.(snap.exists());
      if (!snap.exists()) return;
      const raw = stripSyncMeta(snap.data() as Record<string, unknown>);
      params.onData(raw as unknown as ProcuraCatalogConfig);
    },
    (error) => {
      params.onError?.(error);
      if (isTransientFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.GET, `procura_catalogs/${PROCURA_WORKSPACE_ID}`);
    }
  );
}

export async function saveCatalogConfigToFirestore(
  config: ProcuraCatalogConfig,
  existsInCloud: boolean,
  actor: ProcuraActorIdentity
): Promise<void> {
  const ref = doc(db, 'procura_catalogs', PROCURA_WORKSPACE_ID);
  const mutable = sanitizeCatalogConfigPayload(config, actor);
  try {
    if (existsInCloud) {
      await updateDoc(ref, {
        ...mutable,
        updatedAt: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          ...mutable,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          workspaceId: PROCURA_WORKSPACE_ID,
          ...mutable,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `procura_catalogs/${PROCURA_WORKSPACE_ID}`);
  }
}

export function subscribeCloudOcSequence(params: {
  onSeq: (lastSeq: number) => void;
  onError?: (error: unknown) => void;
}): () => void {
  const ref = doc(db, 'procura_oc_sequence', PROCURA_WORKSPACE_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as { lastSeq?: number };
      if (typeof data.lastSeq === 'number' && Number.isFinite(data.lastSeq)) {
        params.onSeq(Math.max(1, Math.floor(data.lastSeq)));
      }
    },
    (error) => {
      params.onError?.(error);
      handleFirestoreError(error, OperationType.GET, `procura_oc_sequence/${PROCURA_WORKSPACE_ID}`);
    }
  );
}

export async function allocateCloudOcSequence(
  minFloorSeq: number,
  actor: ProcuraActorIdentity
): Promise<{ seq: number; code: string }> {
  const seqRef = doc(db, 'procura_oc_sequence', PROCURA_WORKSPACE_ID);
  try {
    const nextSeq = await runTransaction(db, async (tx) => {
      const snap = await tx.get(seqRef);
      const currentSeq = snap.exists()
        ? Math.max(1, Math.floor(Number(snap.data().lastSeq) || 1))
        : 0;
      const allocated = Math.max(currentSeq, Math.max(1, Math.floor(minFloorSeq))) + 1;
      if (snap.exists()) {
        tx.update(seqRef, {
          lastSeq: allocated,
          updatedByUid: actor.uid,
          updatedByName: clampStr(actor.name || 'Usuario Procura', 120),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(seqRef, {
          workspaceId: PROCURA_WORKSPACE_ID,
          lastSeq: allocated,
          updatedByUid: actor.uid,
          updatedByName: clampStr(actor.name || 'Usuario Procura', 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return allocated;
    });
    return {
      seq: nextSeq,
      code: formatOcCodeFromSequence(nextSeq),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `procura_oc_sequence/${PROCURA_WORKSPACE_ID}`);
  }
}

export async function pushLocalSnapshotToCloud(params: {
  masterItems: ProcuraMasterItem[];
  requisitions: ProcuraRequisitionDoc[];
  purchaseOrders: ProcuraPurchaseOrderDoc[];
  suppliers: ProcuraSupplierRecord[];
  generalInventory: GeneralInventoryItem[];
  catalogs: ProcuraCatalogConfig;
  ocSeqFloor: number;
  actor: ProcuraActorIdentity;
  tracked?: {
    master: TrackedCollectionState;
    req: TrackedCollectionState;
    oc: TrackedCollectionState;
    sup: TrackedCollectionState;
    inv: TrackedCollectionState;
  };
}): Promise<number> {
  const {
    masterItems,
    requisitions,
    purchaseOrders,
    suppliers,
    generalInventory,
    catalogs,
    ocSeqFloor,
    actor,
    tracked,
  } = params;

  type PendingWrite = {
    ref: ReturnType<typeof doc>;
    isUpdate: boolean;
    mutable: Record<string, unknown>;
    full: Record<string, unknown>;
  };
  const writes: PendingWrite[] = [];

  const enqueue = (
    colName: string,
    id: string,
    mutable: Record<string, unknown>,
    existsSet?: Set<string>
  ) => {
    const isUpdate = Boolean(existsSet?.has(id));
    writes.push({
      ref: doc(db, colName, id),
      isUpdate,
      mutable: {
        ...mutable,
        updatedAt: serverTimestamp(),
      },
      full: {
        workspaceId: PROCURA_WORKSPACE_ID,
        id,
        ...mutable,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  };

  masterItems.forEach((it) => {
    const { id, mutable } = sanitizeMasterItemPayload(it, actor);
    enqueue('procura_master_items', id, mutable, tracked?.master.existsInCloud);
  });

  requisitions.forEach((r) => {
    const { id, mutable } = sanitizeRequisitionPayload(r, actor);
    enqueue('procura_requisitions', id, mutable, tracked?.req.existsInCloud);
  });

  purchaseOrders.forEach((o) => {
    const { id, mutable } = sanitizePurchaseOrderPayload(o, actor);
    enqueue('procura_purchase_orders', id, mutable, tracked?.oc.existsInCloud);
  });

  suppliers.forEach((s) => {
    const { id, mutable } = sanitizeSupplierPayload(s, actor);
    enqueue('procura_suppliers', id, mutable, tracked?.sup.existsInCloud);
  });

  generalInventory.forEach((g) => {
    const { id, mutable } = sanitizeGeneralInventoryPayload(g, actor);
    enqueue('procura_general_inventory', id, mutable, tracked?.inv.existsInCloud);
  });

  // Chunk into batches of 400 (Firestore batch limit is 500)
  for (let i = 0; i < writes.length; i += 400) {
    const chunk = writes.slice(i, i + 400);
    const batch = writeBatch(db);
    chunk.forEach((w) => {
      if (w.isUpdate) {
        batch.update(w.ref, w.mutable);
      } else {
        batch.set(w.ref, w.full);
      }
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'procura_batch_upload');
    }
  }

  await saveCatalogConfigToFirestore(catalogs, false, actor);

  const seqRef = doc(db, 'procura_oc_sequence', PROCURA_WORKSPACE_ID);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(seqRef);
      const current = snap.exists() ? Math.max(1, Number(snap.data().lastSeq) || 1) : 1;
      const nextVal = Math.max(current, Math.max(1, Math.floor(ocSeqFloor)));
      if (snap.exists()) {
        tx.update(seqRef, {
          lastSeq: nextVal,
          updatedByUid: actor.uid,
          updatedByName: clampStr(actor.name || 'Usuario Procura', 120),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(seqRef, {
          workspaceId: PROCURA_WORKSPACE_ID,
          lastSeq: nextVal,
          updatedByUid: actor.uid,
          updatedByName: clampStr(actor.name || 'Usuario Procura', 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `procura_oc_sequence/${PROCURA_WORKSPACE_ID}`);
  }

  return writes.length;
}
