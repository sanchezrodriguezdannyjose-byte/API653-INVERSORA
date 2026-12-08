# Security Specification — Procura & Logística (Firestore Zero-Trust Rules)

## 1. Data Invariants
1. **Verified Google Identity & Active Membership Gate**: Every read or write on Procura operational collections requires `request.auth != null`, `request.auth.token.email_verified == true`, and either bootstrap admin (`sanchezrodriguezdannyjose@gmail.com`) or an active `procura_members/{uid}` document (`active == true`).
2. **Write-Role Separation**: Only members with `role in ['admin', 'editor']` (or bootstrap admin) may create, update, or delete Procura items, requisitions, purchase orders, suppliers, inventory items, catalogs, or consumables. `viewer` members have read-only access.
3. **No Self-Assigned Roles**: A user creating their own `procura_members/{uid}` profile must reference an active `procura_invites/{inviteId}` whose `emailLower` matches `request.auth.token.email.lower()` and must adopt the exact `role` defined by the invite. Non-admins cannot mutate `role`, `active`, `uid`, `emailLower`, or `inviteId`.
4. **PII Isolation**: `procura_members` and `procura_invites` contain `emailLower`. Only the record owner or an active `admin` may read/list those records.
5. **Monotonic Purchase Order Correlative**: `procura_oc_sequence/{seqId}` strictly enforces `incoming().lastSeq >= existing().lastSeq` on updates so correlative OC numbers never regress.
6. **Terminal State Locking**: Once a `ProcuraPurchaseOrderDoc` enters `'Anulada'`, non-admin editors cannot reopen or modify it.
7. **Temporal & Author Integrity**: `createdAt` must equal `request.time` on `create` and remain immutable on `update`; `updatedAt` must equal `request.time`; `updatedByUid` must equal `request.auth.uid`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write** (`request.auth == null`) on `procura_master_items/item1`.
2. **Unverified email spoofing** (`email == "sanchezrodriguezdannyjose@gmail.com"`, `email_verified: false`) attempting write on `procura_invites/inv1`.
3. **Unauthorized signed-in Google user** (no active `procura_members/{uid}` and no invite) reading `procura_purchase_orders`.
4. **Viewer role privilege escalation** (`procura_members/{uid}` has `role: "viewer"`, `active: true`) attempting `create` on `procura_requisitions/req1`.
5. **Self-assigned Admin on member creation** (`procura_members/{uid}` with `role: "admin"`, no valid admin invite) by non-admin user.
6. **Invite hijacking** (claiming `procura_invites/inv_other` whose `emailLower` belongs to another user).
7. **Shadow Ghost Field injection** (`isApprovedByRoot: true`) on `procura_suppliers/sup1` (`hasOnly` rejection).
8. **PII Cross-Read** (`procura_members/otherUid` `get` or `list` by non-admin `editor`).
9. **Author UID Spoofing** (`updatedByUid: "another_uid"` != `request.auth.uid`) on `procura_general_inventory/inv1`.
10. **Monotonic OC Sequence Rewind** (`lastSeq: 1` when existing `lastSeq: 5`) on `procura_oc_sequence/pd_guatire`.
11. **Terminal State Tampering** (non-admin updating `status: "Emitida"` on an `'Anulada'` PO).
12. **Client Timestamp Tampering / ID Poisoning** (`createdAt` != `request.time` or `docId` > 128 chars or containing `/`) on `procura_master_items`.
