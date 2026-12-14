# Security Specification — MabarHost Badminton Manager

## 1. Data Invariants

1. **Strict Multi-Tenant Host Isolation**: Every document in `/clubs`, `/members`, `/sessions`, `/sessions/{sessionId}/participants`, and `/transactions` belongs to a single authenticated host via `ownerId == request.auth.uid`.
2. **PII Isolation**: Player phone numbers (`phone` on `/members` and `/participants`) are strictly unreadable and unqueryable by any user other than the owning host (`resource.data.ownerId == request.auth.uid`).
3. **Referential Integrity (Master Gate)**: A `/sessions/{sessionId}/participants/{participantId}` document cannot exist without a valid parent `/sessions/{sessionId}` document owned by `request.auth.uid`, and `incoming().sessionId` must equal `sessionId`.
4. **Immutable Ownership & Creation Time**: `ownerId`, `createdAt`, and (for participants) `sessionId` cannot be changed after creation.
5. **Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
6. **Terminal State Locking**: Once a session reaches `status == 'arsip'`, non-admin updates to `/sessions/{sessionId}` are denied.
7. **Anti-Shadow-Field & Size Bounds**: Every `create` validates exact required and allowed keys (`hasAll` + `hasOnly`), every `update` validates `affectedKeys().hasOnly(...)` per action, and every string enforces explicit min/max `.size()` bounds.

## 2. The "Dirty Dozen" Payloads

1. **Identity Spoofing on Session Create**: `ownerId: "victim-uid"` when `request.auth.uid == "attacker-uid"`. -> `PERMISSION_DENIED`
2. **Shadow Field Injection on Member Create**: Valid member payload + `isVerified: true` or `role: "admin"`. -> `PERMISSION_DENIED`
3. **Unverified Email Write**: Authenticated token with `email_verified: false` attempting `create` on `/sessions`. -> `PERMISSION_DENIED`
4. **Client Timestamp Forgery**: `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()` (`request.time`). -> `PERMISSION_DENIED`
5. **Path ID Poisoning**: Creating `/members/invalid$$id` or a 500-char ID. -> `PERMISSION_DENIED`
6. **PII Blanket Read / Cross-Tenant List**: `getDocs(collection(db, "members"))` without matching `ownerId == request.auth.uid`. -> `PERMISSION_DENIED`
7. **Orphan Participant Write**: Creating `/sessions/nonexistent/participants/p1` where parent session does not exist or belongs to another host. -> `PERMISSION_DENIED`
8. **Session ID Mismatch**: Creating `/sessions/s1/participants/p1` with `sessionId: "s2"`. -> `PERMISSION_DENIED`
9. **Value Poisoning on Update**: Updating `feeDue` on participant to `-5000` or `"gratis"` (string). -> `PERMISSION_DENIED`
10. **Ghost Key Update on Club**: Updating `kasBalance` together with unauthorized `ownerId` change. -> `PERMISSION_DENIED`
11. **Terminal State Bypass**: Non-admin attempting to edit `courtFee` or revert `status` after session has `status == 'arsip'`. -> `PERMISSION_DENIED`
12. **Resource Exhaustion (1MB String)**: Updating `notes` on a member with a 5,000-character string (exceeds `maxLength: 240`). -> `PERMISSION_DENIED`
