# Security Specification & Hardening Audit — Hotel Shri Ram International

## 1. Data Invariants
- **PII & Financial Isolation**: Guest enquiries (`enquiries`), PMS rooms/bookings/folios (`pms_rooms`, `pms_bookings`), staff accounts (`staff_accounts`), and audit logs (`audit_logs`) contain guest PII, tariffs, or operational history. Unauthenticated visitors can never read or list these collections.
- **Role-Based Access Control (RBAC)**:
  - `owner`: Full access including staff/role management (`/admins`, `/staff_accounts`), CMS publishing/rollbacks, PMS operations, financials, and audit logs.
  - `manager`: PMS, enquiries, reports, CMS draft/publish, events, media, and audit log reads.
  - `reception`: Enquiries CRM, PMS bookings/folios, room assignments, check-in/out, and payments.
  - `housekeeping`: Restricted to `pms_rooms` housekeeping status, cleaning notes, and `Housekeeping`/`Available` status transitions (`tariff` & `currentBookingId` locked).
  - `editor`: CMS drafts/blocks/revisions, gallery media, and events.
- **Public Read-Only Surface**: Only non-PII website publishing data (`site_settings`, published `cms_blocks`, `gallery_assets`, `events` where `status == 'published'`, single-doc `uploaded_media` fetches) is publicly readable. Unpublished `cms_drafts` and `cms_revisions` remain strictly staff-only.
- **Nonce-Gated Public WhatsApp Handoff**: Public enquiry creation requires `status == 'enquiry_received'`, `whatsappHandoffStatus == 'not_initiated'`, `createdAt == request.time`, and a secret `handoffNonce`. Public updates are allowed ONLY once to mark `whatsappHandoffStatus: 'initiated'` + `status: 'whatsapp_handoff_initiated'` with `whatsappHandoffAt == request.time` and matching `handoffNonce`.
- **Immutable Audit Trail**: `audit_logs` permits create by verified staff with server timestamp (`createdAt == request.time`) and denies all `update`/`delete`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Unauthenticated read/list on `/enquiries`, `/pms_rooms`, `/pms_bookings`, `/audit_logs`, `/cms_drafts`, `/staff_accounts` -> `PERMISSION_DENIED`
2. Unauthenticated write to `/site_settings/hotelProfile`, `/cms_blocks/*`, `/events/*` -> `PERMISSION_DENIED`
3. Reading unpublished/draft `/events/{id}` (`status == 'draft'`) while unauthenticated -> `PERMISSION_DENIED`
4. Spoofed email claim (`email: 'prabhve5@gmail.com'`, `email_verified: false`) -> `PERMISSION_DENIED`
5. Authenticated non-owner trying to self-register `/admins/{uid}` or `/staff_accounts/{id}` -> `PERMISSION_DENIED`
6. Housekeeping role attempting to mutate `tariff` or `currentBookingId` on `/pms_rooms/{id}` -> `PERMISSION_DENIED`
7. Shadow field injection (`isAdmin: true`) in `/enquiries` create -> `PERMISSION_DENIED`
8. Pre-confirmed status injection (`status: 'converted'`) on public `/enquiries` create -> `PERMISSION_DENIED`
9. Unauthorized public update to `/enquiries/{id}` with wrong `handoffNonce` or trying to alter `mobileNumber` -> `PERMISSION_DENIED`
10. Backdated `createdAt` timestamp on `/enquiries`, `/monitoring_events`, `/cms_revisions`, or `/audit_logs` -> `PERMISSION_DENIED`
11. Attempting `update` or `delete` on `/audit_logs/{id}` -> `PERMISSION_DENIED`
12. Invalid path variable ID (`../admin` or >128 char ID) on any collection -> `PERMISSION_DENIED`
