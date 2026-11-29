# Security Specification — Registro API 653 (Archivador Global)

## 1. Data Invariants
1. **Strict Owner Isolation & Email Verification**: Every document under `/users/{userId}/archive_folders/{folderId}`, `/users/{userId}/archive_files/{fileId}`, and `/users/{userId}/archive_files/{fileId}/chunks/{chunkId}` can only be read, queried, created, updated, or deleted by `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
2. **Identity Integrity**: Every created and updated document must carry `ownerId == request.auth.uid`, and `ownerId` and `id` are immutable after creation.
3. **Referential Integrity (No Orphaned Files or Chunks)**:
   - An `ArchiveFile` cannot be created or moved into a `folderId` unless `/users/{userId}/archive_folders/{folderId}` exists and belongs to `request.auth.uid`.
   - An `ArchiveFileChunk` cannot be created or read unless its parent `/users/{userId}/archive_files/{fileId}` exists and belongs to `request.auth.uid` (Master Gate).
4. **Path Hardening & Bounded Payloads**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string and number is type-checked and bounded (`chunkCount` 1..60, `sizeBytes` 1..26214400, `dataBase64.size() <= 750000`).
5. **Temporal Integrity**: `createdAt` must equal `request.time` on creation and remain immutable on updates; `updatedAt` must equal `request.time` on creation and update.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read/List**: `request.auth == null` listing `/users/u1/archive_folders`.
2. **Unverified Email Write**: `request.auth = { uid: 'u1', token: { email_verified: false } }` creating a folder.
3. **Cross-Tenant Read/Write**: `u2` attempting `get`/`list`/`create`/`delete` under `/users/u1/archive_folders`.
4. **Owner Spoofing**: `u1` creating a folder under `/users/u1/archive_folders/f1` with `ownerId: 'u2'`.
5. **Shadow / Ghost Field Injection**: `u1` creating a folder with an undeclared field `isAdmin: true` or `role: 'superadmin'`.
6. **Oversized ID Poisoning**: Creating a folder with `folderId` > 128 chars or containing invalid characters (`../evil`).
7. **Orphaned File Write**: Creating an `ArchiveFile` referencing a non-existent `folderId: 'missing_folder'`.
8. **Orphaned Chunk Write**: Creating an `ArchiveFileChunk` under a non-existent `fileId`.
9. **Client Timestamp Forgery**: Creating a folder with a spoofed past `createdAt` instead of `request.time`.
10. **Immutable Field Mutation**: Updating an `ArchiveFolder` to mutate `id`, `ownerId`, `isSystemFolder`, or `createdAt`.
11. **Value Poisoning on Update**: Updating `ArchiveFolder.name` with a `boolean` or a string > 120 chars.
12. **DoW / Oversized Chunk Injection**: Creating an `ArchiveFileChunk` with `dataBase64.size() > 750000` or `fileId` mismatch.
