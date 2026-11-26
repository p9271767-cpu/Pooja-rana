# Firestore Security Specification — Folio Academic Hub

## 1. Data Invariants
1. **Default Deny**: All unspecified paths under `/databases/{database}/documents` are denied for read and write.
2. **PII Isolation**: `/users/{userId}` holds private email addresses and is strictly restricted to `request.auth.uid == userId`. No `list` access is permitted on `/users`.
3. **Master Gate Parent Sync**: Every subcollection write under `/users/{userId}/bookmarks`, `/users/{userId}/notes`, and `/users/{userId}/chatSessions` requires `exists(/databases/$(database)/documents/users/$(userId))`.
4. **Verified Identity**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
5. **Immutable Ownership & Timestamps**: `uploaderUid`, `userId`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
6. **Bounded Payloads**: Every string enforces a `.size()` ceiling matching `firebase-blueprint.json`; `tags` is capped at 8 elements and `messages` at 40 elements.
7. **Tiered Action-Based Updates**: Only the uploader may edit material metadata or delete a material; other verified users may only increment `downloads` by `+1` or adjust `upvotes` by `+1`/`-1` on `public` materials.
8. **Secure List Queries**: Every `allow list` checks `resource.data` directly without `get()`/`exists()` calls (`visibility == 'public' || uploaderUid == uid` for materials; `userId == uid` for user subcollections).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Material Create**: Including `isFeatured: true` in `/materials/{id}` create -> `PERMISSION_DENIED`.
2. **Identity Spoofing on Material Create**: Setting `uploaderUid` to another user's UID -> `PERMISSION_DENIED`.
3. **PII Cross-User Read**: User B attempting `get` on `/users/userA` -> `PERMISSION_DENIED`.
4. **Users Collection Scraping**: Any user attempting `list` on `/users` -> `PERMISSION_DENIED`.
5. **Unverified Email Write**: Authenticated user with `email_verified: false` creating a material -> `PERMISSION_DENIED`.
6. **ID Poisoning**: Document ID exceeding 128 chars or containing invalid characters (`../hack`) -> `PERMISSION_DENIED`.
7. **Resource Exhaustion (Oversized Description)**: `description` > 600 chars or `tags.size() > 8` -> `PERMISSION_DENIED`.
8. **Counter Tampering**: Non-owner attempting to increment `upvotes` by `+100` in a single update -> `PERMISSION_DENIED`.
9. **Unauthorized Metadata Edit**: Non-owner attempting to modify `title` on another user's public material -> `PERMISSION_DENIED`.
10. **Immortal Field Mutation**: Owner attempting to change `createdAt` or `uploaderUid` during update -> `PERMISSION_DENIED`.
11. **Client-Forged Timestamp**: Setting `createdAt` to a past timestamp (`!= request.time`) -> `PERMISSION_DENIED`.
12. **Orphaned Subcollection Write**: Creating a bookmark or note when `/users/{userId}` does not exist -> `PERMISSION_DENIED`.
