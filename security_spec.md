# Security Specification & Hardening Audit — Hotel Shri Ram International

## 1. Data Invariants
- **PII Isolation**: Guest enquiries (`enquiries`) and hotel room/booking folios (`pms_rooms`, `pms_bookings`) contain guest names, phone numbers, and emails. Only verified admins (`prabhve5@gmail.com` with `email_verified == true` or explicit `/admins/{uid}` grant) may read, list, update, or delete these records.
- **Public Read-Only Surface**: Only non-PII website publishing collections (`site_settings`, `cms_blocks`, `gallery_assets`, single-doc `uploaded_media` fetches) are publicly readable; all mutations strictly require verified admin auth.
- **Strict Payload Bounds**: Every string field enforces `.size()` limits, every document ID enforces `^[a-zA-Z0-9_\-]+$` (<= 128 chars), and all `create` rules enforce `keys().hasAll(...)` + `keys().hasOnly(...)` to block shadow fields.
- **Temporal Integrity**: Publicly created `enquiries` and `monitoring_events` enforce `createdAt == request.time` and immutable `createdAt` on admin updates.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Unauthenticated read/list on `/enquiries` -> `PERMISSION_DENIED`
2. Unauthenticated read/list on `/pms_rooms` -> `PERMISSION_DENIED`
3. Unauthenticated read/list on `/pms_bookings` -> `PERMISSION_DENIED`
4. Unauthenticated write to `/site_settings/hotelProfile` -> `PERMISSION_DENIED`
5. Unauthenticated write to `/cms_blocks/faqItems` -> `PERMISSION_DENIED`
6. Spoofed email claim (`email: 'prabhve5@gmail.com'`, `email_verified: false`) -> `PERMISSION_DENIED`
7. Authenticated non-admin trying to self-register `/admins/{uid}` -> `PERMISSION_DENIED`
8. Shadow field injection (`isAdmin: true` or `extra: 1`) in public `/enquiries` create -> `PERMISSION_DENIED`
9. Pre-confirmed status injection (`status: 'converted'`) on public `/enquiries` create -> `PERMISSION_DENIED`
10. Backdated `createdAt` timestamp on public `/monitoring_events` create -> `PERMISSION_DENIED`
11. Oversized 1MB string resource poisoning in `/enquiries` `summary` -> `PERMISSION_DENIED`
12. Invalid path variable ID (`../admin` or 200-char ID) on any collection -> `PERMISSION_DENIED`
