# CIVIX Multi-Role Security Specification

## 1. Roles & Authorization Matrix
- **Super Admin** (`isAdmin()`): Bootstrapped via verified email `nnandinitn7@gmail.com` or existence in `/admins/{uid}`. Can view/manage all complaints, assign officers/field workers, promote user roles, manage `/staffDirectory`, and read/update support tickets.
- **Officer** (`role == 'officer'`): Can read and update complaints where `assignedOfficerId == request.auth.uid`, assign field workers, upload evidence, post updates, request citizen info, reject, or resolve (STRICTLY requiring `evidenceCount >= 1`).
- **Field Worker** (`role == 'field_worker'`): Can read complaints where `assignedFieldWorkerId == request.auth.uid`, post field updates, advance `Under Review -> In Progress`, and upload evidence. Cannot finalize/resolve without officer/admin verification.
- **Citizen** (`role == 'citizen'`): Can create complaints (`ownerId == request.auth.uid`), read/pin their own complaints, view uploaded resolution evidence, respond to `Info Requested`, and submit support tickets. Cannot self-assign roles, modify officer remarks, or resolve their own complaints.

## 2. Core Data Invariants
1. Self-registration ALWAYS forces `role == 'citizen'` (except bootstrapped Super Admin).
2. `status == 'Resolved'` is REJECTED by Firestore rules unless `incoming().evidenceCount >= 1`.
3. Notifications are strictly scoped to `resource.data.recipientId == request.auth.uid`.
4. Activities are strictly scoped via `request.auth.uid in resource.data.visibleToUids || isAdmin()`.
5. Staff assignment reads non-PII `/staffDirectory`, keeping citizen `email`, `phone`, and `address` private.
6. All `allow update` blocks execute `isValid[Entity](incoming())` first and restrict fields via `affectedKeys().hasOnly(...)`.
7. All timestamps (`createdAt`, `updatedAt`, stage timestamps) validate against `request.time`.

## 3. Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. Citizen self-promotes `role: "super_admin"` on profile create/update.
2. Citizen resolves own complaint via direct Firestore update.
3. Officer resolves complaint when `evidenceCount == 0`.
4. Unassigned officer reads another officer's complaint.
5. Unauthenticated user reads `/complaints` or `/users`.
6. User reads another user's `/notifications` where `recipientId != auth.uid`.
7. User reads `/users/{otherId}` PII without `isAdmin()`.
8. Unverified email account performs any write.
9. Shadow field (`isVerified: true`) injected on complaint create.
10. Invalid document ID > 128 chars or special characters.
11. Unbounded `visibleToUids` array (`size > 6`) on `/activities`.
12. Tampering with immutable `ownerId`, `referenceCode`, or `createdAt`.
