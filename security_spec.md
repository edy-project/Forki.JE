# Security Specification — Cetak Sertifikat Lomba

## Data Invariants
1. Every document write requires an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
2. Only the bootstrapped owner email (`leptop.b480@gmail.com`, verified) or an existing event owner/active admin can create/update event metadata, import participants, delete participants, change template settings/assets, reset print status, or approve/deactivate committee members.
3. A user requesting to join an event (`members/{uid}`) can ONLY create their own document with `role == 'panitia'`, `active == false`, and `uid == request.auth.uid` (unless they are the event owner or bootstrapped admin).
4. Member `email` (PII) is readable only by the member themselves (`request.auth.uid == memberUid`) or an active event admin/owner.
5. An active committee member (`members/{uid}.active == true`) can read participants and record a certificate print (`isPrinted: true`, `printCount: +1`, `printedAt == request.time`, `printedByUid == request.auth.uid`). They CANNOT alter participant names, barcodes, categories, or awards.
6. Event `totalParticipants` and `printedCount` are non-negative integers; active committee members may only increment `printedCount` by 1 during a print action.
7. All document IDs (`eventId`, `memberUid`, `barcodeKey`, `assetId`) are strictly validated against `^[a-zA-Z0-9_\-]+$` and bounded in length.
8. All strings, numbers, and timestamps are strictly bounded and validated using `request.time`.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated read of `/events/lomba-2026/participants/PSR001` -> DENIED.
2. Unverified email (`email_verified: false`) pretending to be `leptop.b480@gmail.com` creating an event -> DENIED.
3. Self-escalation: user creates `/events/lomba-2026/members/{selfUid}` with `role: 'admin'` or `active: true` -> DENIED.
4. Shadow field injection: creating a participant with extra `isWinner: true` field -> DENIED.
5. Cross-user PII read: active `panitia` reading another member's `/members/{otherUid}` doc containing `email` -> DENIED.
6. Non-admin participant mutation: active `panitia` updating `name` or `award` on a participant -> DENIED.
7. Spoofed print attribution: active `panitia` setting `printedByUid` to someone else's UID -> DENIED.
8. Client-forged timestamp: setting `printedAt` to a past/future timestamp instead of `request.time` -> DENIED.
9. Value poisoning: setting `name` to a 1MB string or `printCount` to a string -> DENIED.
10. ID poisoning: targeting document ID with invalid characters or length > 128 -> DENIED.
11. Counter manipulation: active `panitia` setting `printedCount` to `99999` instead of `existing().printedCount + 1` -> DENIED.
12. Unauthorized template overwrite: active `panitia` (non-admin) overwriting `/events/lomba-2026/assets/templateBg` -> DENIED.

## Forki.JE Member Directory (`forkiMembers` & `forkiMemberPhotos`)
1. Public visitors who scan the QR code may `get` a single member card ONLY by exact sanitized `memberKey` (e.g., `A_2026120001`).
2. `list` on `/forkiMembers` is strictly restricted to authenticated Admin (`isBootstrappedAdmin()`) to prevent scraping of member directory PII (`address`, `ttl`).
3. `create`, `update`, and `delete` on both `/forkiMembers` and `/forkiMemberPhotos` are strictly restricted to authenticated Admin, with full schema validation (`hasAll`/`hasOnly`), bounded sizes, immutable `memberKey`/`createdBy`/`createdAt`, and server timestamp enforcement (`request.time`).
4. Photos are isolated in `/forkiMemberPhotos/{memberKey}` (`photoDataUrl <= 300000` chars) and require parent `/forkiMembers/{memberKey}` existence on write.

### Additional Adversarial Payloads
13. Unauthenticated `list` of `/forkiMembers` -> DENIED.
14. Unauthenticated `create` on `/forkiMembers/A_2026120001` -> DENIED.
15. Admin shadow-field injection (`extraField: true`) on `/forkiMembers/A_2026120001` -> DENIED.
16. Admin writing oversized `photoDataUrl` (> 300KB) or orphaned photo without parent member doc -> DENIED.

## Registered Admin Accounts (`/admins/{adminUid}`)
1. Only Root Admins (`leptop.b480@gmail.com` verified or configured password admins) may `list`, `create`, `update`, or `delete` documents in `/admins/{adminUid}`.
2. A signed-in user may `get` only their own `/admins/{request.auth.uid}` status document.
3. Registered admins with `active == true` receive full admin permissions via `isBootstrappedAdmin()` (recursion-free since `/admins` strictly checks `isRootAdmin()`).
4. `uid`, `email`, `createdBy`, and `createdAt` are immutable after creation.

### Additional Adversarial Payloads
17. Unprivileged user creating their own `/admins/{selfUid}` doc -> DENIED.
18. Registered (non-root) admin listing or deleting other `/admins/{otherUid}` docs -> DENIED.

