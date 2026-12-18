# Security Specification & Hardening Audit — Hotel Shri Ram International

## 1. Data Invariants
- **PII & Financial Isolation**: Guest enquiries (`enquiries`), PMS rooms/bookings/assignments/folios/payments/holds/housekeeping (`pms_rooms`, `pms_bookings`, `pms_room_assignments`, `pms_folios`, `pms_payments`, `pms_reservation_holds`, `pms_housekeeping`), staff accounts (`staff_accounts`, `admins`), and audit logs (`audit_logs`) contain guest PII, tariffs, or operational history. Unauthenticated visitors can never read or list these collections.
- **Role-Based Access Control (RBAC — 5 Roles)**:
  - `owner`: Full access including staff/role management (`/admins`, `/staff_accounts`, `/staff_roles`), core hotel settings (`/site_settings`), CMS publishing/rollbacks, PMS operations, financials, audit logs, and record deletion.
  - `manager`: Operational management, PMS bookings/folios/payments, enquiries, reports, permitted CMS/events/media access (cannot alter core owner settings like phone/WhatsApp/tariff or manage staff), and audit log reads.
  - `reception`: Enquiries CRM, PMS bookings, room assignments, check-in/out, room status, and authorized guest folio payments (no hotel-wide financial ledger/staff/CMS access).
  - `housekeeping`: Restricted to `pms_rooms` and `pms_housekeeping` cleaning states and notes (`tariff`, `currentBookingId`, `currentGuestName` locked; cannot overwrite Occupied/Reserved room states).
  - `editor`: Website CMS drafts/blocks/revisions/pages, gallery media, banners, and events (no access to `pms_rooms`, `pms_bookings`, `enquiries`, `staff_accounts`, or `audit_logs`).
- **Public Read-Only Surface**: Only non-PII website publishing data (`site_settings`, `cms_pages`, published `cms_blocks`, `gallery_assets`, `events` where `status == 'published'`, single-doc `uploaded_media` fetches) is publicly readable. Unpublished `cms_drafts` and `cms_revisions` remain strictly CMS-staff-only.
- **Server-Side Session & Role Validation (`/api/admin/*`)**:
  - Verifies both Firebase Auth ID tokens (RS256 against Google public X.509 certs, resolving authoritative role from Firestore `/admins/{uid}` or primary owner email) and Owner HMAC server passcode sessions (`HttpOnly; Secure; SameSite=None; Partitioned` cookie on HTTPS + `Authorization: Bearer`).
  - Client-supplied role claims are ignored; logout revokes session nonces and clears the `HttpOnly` cookie; cookie-authenticated mutations enforce CSRF origin/`X-Requested-With` verification.
- **Nonce-Gated Public WhatsApp Handoff**: Public enquiry creation requires `status == 'enquiry_received'`, `whatsappHandoffStatus == 'not_initiated'`, `createdAt == request.time`, and a secret `handoffNonce`. Public updates are allowed ONLY once to mark `whatsappHandoffStatus: 'initiated'` + `status: 'whatsapp_handoff_initiated'` with `whatsappHandoffAt == request.time` and matching `handoffNonce`.
- **Immutable Audit Trail**: `audit_logs` permits create by verified staff with server timestamp (`createdAt == request.time`) and denies all `update`/`delete`.

## 2. Adversarial Test Payloads
1. Unauthenticated read/list on `/enquiries`, `/pms_rooms`, `/pms_bookings`, `/pms_folios`, `/pms_payments`, `/audit_logs`, `/cms_drafts`, `/staff_accounts` -> `PERMISSION_DENIED`
2. Unauthenticated write to `/site_settings/hotelProfile`, `/cms_blocks/*`, `/events/*` -> `PERMISSION_DENIED`
3. Reading unpublished/draft `/events/{id}` (`status == 'draft'`) while unauthenticated -> `PERMISSION_DENIED`
4. Spoofed email claim (`email: 'prabhve5@gmail.com'`, `email_verified: false`) -> `PERMISSION_DENIED`
5. Authenticated non-owner trying to self-register `/admins/{uid}` or `/staff_accounts/{id}` -> `PERMISSION_DENIED`
6. Content Editor (`editor`) attempting to read `/pms_rooms` or `/pms_housekeeping` or update core `mobileDisplay`/`defaultRoomTariff` in `/site_settings` -> `PERMISSION_DENIED`
7. Housekeeping role attempting to mutate `tariff`, `currentBookingId`, `currentGuestName`, or force an `'Occupied'` room to `'Available'` on `/pms_rooms/{id}` -> `PERMISSION_DENIED`
8. Reception or Housekeeping attempting to upload media via `/api/admin/upload` -> `403 Forbidden`
9. Pre-confirmed status injection (`status: 'converted'`) or shadow field injection (`isAdmin: true`) on public `/enquiries` create -> `PERMISSION_DENIED`
10. Backdated `createdAt` timestamp on `/enquiries`, `/monitoring_events`, `/cms_revisions`, or `/audit_logs` -> `PERMISSION_DENIED`
11. Attempting `update` or `delete` on `/audit_logs/{id}` -> `PERMISSION_DENIED`
12. Invalid path variable ID (`../admin` or >128 char ID) on any collection -> `PERMISSION_DENIED`
