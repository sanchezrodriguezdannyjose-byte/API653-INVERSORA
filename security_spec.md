# Security Specification — SGM API 653 & Procura (Firestore Zero-Trust Rules)

## 1. Data Invariants
1. **Verified Google Identity & Active Membership Gate**: Every read or write across all SGM API 653 and Procura collections requires `request.auth != null`, `request.auth.token.email_verified == true`, and either bootstrap admin (`sanchezrodriguezdannyjose@gmail.com`) or an active `procura_members/{uid}` document (`active == true`).
2. **Write-Role Separation**: Only members with `role in ['admin', 'editor']` (or bootstrap admin) may create, update, or delete records in SGM workspace and Procura collections (`sgm_work_orders`, `sgm_workspace_config`, `sgm_personnel`, `sgm_attendance`, `sgm_siaho_*`, `sgm_siaho_daily_talks`, `sgm_tank_evaluations`, `sgm_qa_reports`, `sgm_operational_formats`, `sgm_scada_alarms`, `sgm_corrective_reports`, `sgm_hydrostatic_reports`, `sgm_tpm_audit`, `sgm_archive_*`, `sgm_ot_evidences`, `procura_*`). `viewer` members have read-only access.
3. **No Self-Assigned Roles**: A user creating their own `procura_members/{uid}` profile must reference an active `procura_invites/{inviteId}` whose `emailLower` matches `request.auth.token.email.lower()` and must adopt the exact `role` defined by the invite. Non-admins cannot mutate `role`, `active`, `uid`, `emailLower`, or `inviteId`.
4. **PII Isolation**: `procura_members` and `procura_invites` contain `emailLower`. Only the record owner or an active `admin` may read/list those records. `sgm_personnel` (which contains employee national IDs and phones) is strictly readable/writable only by verified authorized workspace members (`isAuthorizedProcuraReader()` / `isAuthorizedProcuraWriter()`), never public or blanket `isSignedIn()`.
5. **Monotonic Purchase Order Correlative**: `procura_oc_sequence/{seqId}` strictly enforces `incoming().lastSeq >= existing().lastSeq` on updates so correlative OC numbers never regress.
6. **Terminal State Locking**:
   - Once a `ProcuraPurchaseOrderDoc` enters `'Anulada'`, non-admin editors cannot reopen or modify it.
   - Once `sgm_siaho_incidents/{id}` reaches `'Cerrado'`, `sgm_siaho_unsafe_acts/{id}` reaches `'Corregido'`, `sgm_attendance/{id}` reaches `'Completada'`, or `sgm_replenishment_orders/{id}` reaches `'Recibida'`, only an active `admin` may modify it.
7. **Temporal, Author & Schema Integrity**: `createdAt` must equal `request.time` on `create` and remain immutable on `update`; `updatedAt` must equal `request.time`; `updatedByUid` must equal `request.auth.uid`; all strings, maps, and arrays have strict `.size()` caps to prevent >1MB document overflow or Denial-of-Wallet abuse, and all writes enforce `keys().hasAll(...) && keys().hasOnly(...)` + `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write** (`request.auth == null`) on `sgm_work_orders/OT-23-01-P01`.
2. **Unverified email spoofing** (`email == "sanchezrodriguezdannyjose@gmail.com"`, `email_verified: false`) attempting write on `sgm_workspace_config/pd_guatire`.
3. **Unauthorized signed-in Google user** (no active `procura_members/{uid}` and no invite) reading `sgm_work_orders` or `sgm_personnel`.
4. **Viewer role privilege escalation** (`procura_members/{uid}` has `role: "viewer"`, `active: true`) attempting `create` on `sgm_siaho_incidents/inc1`.
5. **Self-assigned Admin on member creation** (`procura_members/{uid}` with `role: "admin"`, no valid admin invite) by non-admin user.
6. **Invite hijacking** (claiming `procura_invites/inv_other` whose `emailLower` belongs to another user).
7. **Shadow Ghost Field injection** (`isSuperApproved: true`) on `sgm_work_orders/OT-23-01-P01` (`hasOnly` rejection).
8. **PII Cross-Read** (`procura_members/otherUid` `get` or `list` by non-admin `editor`).
9. **Author UID Spoofing** (`updatedByUid: "another_uid"` != `request.auth.uid`) on `sgm_operational_formats/PKG-23-01-001`.
10. **Monotonic OC Sequence Rewind** (`lastSeq: 1` when existing `lastSeq: 5`) on `procura_oc_sequence/pd_guatire`.
11. **Terminal State Tampering** (non-admin reopening `sgm_siaho_incidents/inc1` from `'Cerrado'` to `'Abierto'` or `ProcuraPurchaseOrderDoc` from `'Anulada'`).
12. **Client Timestamp Tampering / ID Poisoning / Oversized Payload** (`createdAt != request.time`, `docId` > 128 chars or containing `/`, or `imageDataUrl` > 760000 bytes) on `sgm_ot_evidences`.
