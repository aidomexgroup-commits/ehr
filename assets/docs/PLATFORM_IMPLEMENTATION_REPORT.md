# ERIKOT PROPERTIES — Implementation Report

Date: 2026-12-18
Branch: `feat/erikot-properties-platform`
Status: implementation on a feature branch; no production migration, deployment
or production secrets were changed.

## 1. Phase 1 inspection findings

- Stack: React 19 + Vite 8 frontend (`apps/web`), one Cloudflare Worker
  (`worker/src/index.ts`), D1 (SQLite), R2, Resend email.
- Existing capabilities: public listing search, map discovery, categories,
  locations, legal acceptance records, listing reports, account registration
  with email verification, admin moderation.
- Existing gaps: no login endpoint or sessions, no role-based access control,
  no property/unit management, tenants, applications, leases, rent schedules,
  short-stay bookings, calendars, billing, pricing rules, invoices, payments,
  deposits, ledger, maintenance, owner statements or payouts. No payment
  provider was integrated.
- Payment integration existing: none. MarzPay was chosen and its official
  documentation was checked before writing the adapter.
- Database: D1/SQLite with 7 migrations. Fresh databases previously failed at
  migration 004 (`limit` keyword) and 005 (missing discovery base tables). Both
  were fixed in an additive way (quoted `"limit"` and new
  `003b_discovery_base_tables.sql` with `IF NOT EXISTS`).
- Reference repositories: inspected in `/tmp/ref-repos` only. OpenStay is MIT
  licensed; LandTen is proprietary (All Rights Reserved). See
  `THIRD_PARTY_NOTICES.md`.

## 2. Database migration

New migrations: `db/migrations/008_properties_platform.sql` and
`db/migrations/009_discovery_intelligence.sql` (additive only). Migration 009
adds the connector registry and run history, discovered external inventory,
verification records, seeker requirements, deduplicated demand matches, saved
properties, enquiries, viewings and offers. Its rollback note is at the top of
the file.

Entities created (mapped to the requirement list):
`users` (existing, extended by `user_roles`), `roles`, `permissions`,
`role_permissions`, `sessions`, `owners`, `properties`, `property_units`,
`tenants`, `tenant_documents`, `tenant_applications`,
`application_references`, `leases`, `lease_versions`, `lease_events`,
`rent_schedules`, `invoices`, `invoice_items`, `payments`, `payment_attempts`,
`payment_webhook_events`, `payment_reconciliation`, `ledger_accounts`,
`ledger_entries`, `deposits`, `refunds`, `owner_subscriptions`,
`pricing_plans`, `billing_rules`, `pricing_change_log`,
`management_agreements`, `commissions`, `guests`, `bookings`,
`booking_guests`, `booking_availability`, `external_calendar_connections`,
`external_calendar_events`, `room_blocks`, `property_reviews`,
`maintenance_requests`, `work_orders`, `expenses`, `owner_statements`,
`owner_payouts`, `notifications`, `coupons`, plus extra columns on
`listings` and `audit_logs`.

Existing `advertiser_profiles` is kept as the public owner profile. Existing
`listings` records are preserved.

Integrity and history:
- Booking overlap triggers on insert/update of confirmed or checked-in bookings
  and on room-block insert/update, including property-level vs unit-level
  overlap. A null `unit_id` applies to the whole property.
- Partial unique index prevents two active long-term leases on one unit.
- Unique constraints for invoice `source_key`, payment `provider_reference`,
  webhook `payload_hash`, commission service/period and calendar external UID.
- Ledger entries and audit logs are append-only triggers.
- Invoices and bookings store a pricing snapshot (`pricing_snapshot_json`) so
  later rule changes do not rewrite historical prices.
- Indexes on owner/tenant/status/date lookups used by the API.

Seeded editable values (all changeable by an administrator):
- Tenant: registration/browsing/enquiry/maintenance free; viewing optional
  10,000 (inactive by default); booking reservation 20,000; tenancy agreement
  30,000; payment convenience fee 1.5% (150 bp).
- Short stay: guest service fee 5% (500 bp); platform commission 10%
  (1000 bp); cancellation fee 20% (2000 bp); tax 0%.
- Owner commissions: placement 7.5% (750 bp), rent collection 4% (400 bp), full
  management 10% (1000 bp); featured listing 20,000; inspection 40,000.
- Subscriptions: Basic 0; Professional 30,000/month (300,000/year); Premium
  Property Manager 75,000/month (750,000/year).

Rollback plan is documented at the top of migration 008.

## 3. Backend implementation

New code under `worker/src/platform/`:
- `http.ts` — JSON/CORS/validation helpers.
- `auth.ts` — PBKDF2 password verification, session tokens (Bearer + HttpOnly
  cookie), RBAC roles/permissions, AES-GCM encryption for sensitive ID numbers,
  audit log, notifications, login/logout/me routes.
- `pricing.ts` — pure pricing engine. No commercial rate is hardcoded: every
  charge is read from `billing_rules`. Short-stay quote calculates
  accommodation subtotal (nightly/weekly/monthly), cleaning, extra guests,
  late checkout, guest service fee, taxes, discount, total guest charge,
  refundable deposit, platform commission and owner payout.
- `marzpay.ts` — provider adapter: `POST /collect-money`,
  `GET /collect-money/{id}`, `POST /send-money`, `GET /send-money/{id}`,
  HTTP Basic `base64(api_key:api_secret)`, HMAC-SHA256 webhook signature
  verification (`{timestamp}.{rawBody}`, `X-MarzPay-Signature: v1=hex`).
- `ledger.ts` — invoice creation with idempotent `source_key`, payment
  initiation with pending-payment reuse, confirmed-payment application,
  double-entry ledger posting, deposits, commissions, subscription activation.
- `routes/core.ts` — properties, units, tenants, applications, leases,
  rent schedules, rent billing run, tenant fee invoices, management agreements,
  commissions.
- `routes/bookings.ts` — quotes, availability, bookings, approval, cancellation
  with fee, modifications, check-in/out, room blocks, iCal export/import sync,
  reviews, self check-in link.
- `routes/finance.ts` — invoices, payment initiation/verification/webhook,
  deposits/refunds, subscriptions, expenses, owner statements, payouts,
  maintenance/work orders, admin dashboard, billing-rule and plan control,
  coupons, waivers, account suspension, roles, reconciliation, reports,
  audit logs, notifications.
- `router.ts` — route dispatcher; existing public routes in `index.ts` remain.

Registration (`/api/v1/auth/register`) now accepts `accountType` =
`owner` (default), `tenant` or `guest`, creates the matching profile and role.
Branding in verification emails was updated to Erikot Properties.

### MarzPay payment workflow
1. Invoice or booking exists; balance and fees are computed from active rules.
2. `POST /api/v1/payments/initiate` returns a full breakdown (invoice amount,
   convenience fee, refundable deposit, total) and creates a `pending` or
   `processing` payment plus an attempt record. A pending payment for the same
   invoice is reused.
3. Adapter calls `POST /collect-money` with a UUID v4 reference.
4. Webhook `POST /api/v1/payments/marzpay/webhook` verifies signature when
   `MARZPAY_WEBHOOK_SECRET` is set, deduplicates by raw payload hash, looks up
   the payment by reference, checks the amount, verifies the transaction with
   `GET /collect-money/{uuid}` when credentials exist, then updates payment,
   invoice, rent schedule, deposit, commission, ledger and notifications in a
   batch.
5. Amount mismatch records a reconciliation mismatch and does not mark the
   invoice paid.
6. Payouts: `POST /send-money`; status is `processing` until a confirmed
   `disbursement.completed` webhook (verified with `GET /send-money/{id}`) or an
   explicit manual confirmation. Manual payouts also require a confirmation
   reference/note before completion.
7. Refund provider API is not documented in the inspected MarzPay docs, so
   refunds use a controlled local approval → completion workflow with audit
   records. No provider refund call is invented.

Environment variables (Worker secrets): `MARZPAY_API_KEY`,
`MARZPAY_API_SECRET`, `MARZPAY_WEBHOOK_SECRET`, optional `MARZPAY_BASE_URL`,
`MARZPAY_CALLBACK_URL`, `MARZPAY_COUNTRY` (default `UG`), `MARZPAY_CURRENCY`.
`MARZPAY_TEST_MODE=true` is only for local/sandbox simulation and must never
be set in production. Sandbox usage also depends on the merchant account mode
in the MarzPay dashboard.

## 3b. Active discovery, matching and transaction orchestration (attachment)

Added to the same Worker and D1 database (no separate application or database):

- **Source registry and connectors** (`discovery_connectors`, `discovery_runs`,
  `worker/src/platform/connectors.ts`): XML feeds, RSS feeds, JSON APIs, CSV,
  Excel exports (CSV/TSV and `.xlsx` zip/XML reader), permitted public pages
  (JSON-LD extraction) and direct/manual submissions. An administrator must
  confirm written permission or a licensed feed, record attribution and terms,
  and confirm robots.txt checks for public web pages before a connector can be
  enabled or run. URLs must use HTTPS; private/local network addresses and URLs
  with embedded credentials are rejected. Responses are limited to 5 MB and a
  15-second timeout.
- **Normalization and duplicate detection** (`worker/src/platform/discovery.ts`):
  each item is normalized to title, transaction type (rent/sale/lease/short
  stay), property type, category (residential/commercial/land), price, period,
  bedrooms, bathrooms, city/district/neighbourhood, amenities, images, contacts
  and source attribution. Deduplication matches on fingerprint, source URL, or
  similar title plus location and price within 5%; duplicates are kept for audit with `duplicate_of` and a shared cluster ID but hidden from marketplace
  results.
- **Listing lifecycle and freshness**: `imported` → `verification_pending` →
  `verified` → `available` → `reserved` → `rented`/`sold`, plus `stale`,
  `removed` and `rejected`. Items missing from a later connector run become
  `stale` and leave the marketplace. An unverified listing cannot be marked
  available/reserved/rented/sold. External listings are labelled unverified
  until an administrator records verification. Every verification is stored in
  `property_verifications` with method, reviewer, notes and evidence URL.
- **Unified marketplace** (`GET /api/v1/marketplace/search`): one searchable
  result set for managed Erikot properties and external discovered listings,
  with filters for purpose, property type, category, location, price range,
  bedrooms, source, verified-only, keyword and sorting. Managed results carry
  an `erikot` inventory type; external results include source attribution,
  original listing URL and a `verified` flag. Detail endpoint:
  `GET /api/v1/marketplace/discovered/:id`.
- **Demand capture** (`search_requirements`): free for signed-in seekers to
  submit a requirement (purpose, property type, category, location, budget,
  bedrooms, bathrooms, amenities, move-in date, lease length, guest count) even
  when no property matches now. Requirements can be paused, activated and
  re-matched.
- **AI scoring and explanations** (`worker/src/platform/matching.ts`):
  deterministic scoring up to 100 using transaction type, property type,
  location, budget, bedrooms, bathrooms, amenities, freshness and verification
  status. Each match stores a factor-by-factor explanation (`score`,
  `explanation`). Hard filters exclude wrong purpose/type/location, over-budget
  listings and listings without the minimum bedrooms/bathrooms.
- **Deduplicated alerts**: `demand_matches` has a unique
  (requirement, property) constraint; notifications are created once when a
  match first reaches the alert threshold (score 60+). Re-matching updates score
  and explanation without sending duplicate notifications; dismissed matches
  are not alerted again.
- **Transaction orchestration** (`property_enquiries`, `property_viewings`,
  `property_offers`): seekers or guests can send enquiries; staff and property
  owners manage the pipeline stages (new, contacted, viewing scheduled, offer
  submitted, offer accepted, reserved, closed won/lost); viewings can be
  requested and confirmed; offers can be submitted, countered, accepted,
  rejected or withdrawn. Accepted offers can then use the existing invoice and
  MarzPay payment flows or booking flows.
- **APIs**: `/api/v1/marketplace/*`, `/api/v1/demand*`, `/api/v1/matches*`,
  `/api/v1/saved-properties*`, `/api/v1/enquiries*`, `/api/v1/viewings*`,
  `/api/v1/offers*`, `/api/v1/admin/discovery/dashboard`,
  `/api/v1/admin/discovery/connectors*`, `/api/v1/admin/discovery/items*`,
  `/api/v1/admin/discovery/run-due`, `/api/v1/admin/demand`,
  `/api/v1/admin/matching/run`.
- **Connector workflow**: an administrator adds a source, confirms permission,
  enables it and runs a sync. `POST /api/v1/admin/discovery/run-due` runs every
  enabled connector whose sync interval has elapsed; it is ready to be called by
  a Cloudflare Cron Trigger or scheduled job. Source health, last error,
  fetched/normalized/imported/duplicate/stale counts and recent runs are
  recorded and shown in the admin dashboard.
- **Integration policy for RED, Uganda Property Centre, Homes.ug, Lamudi and
  agencies**: no site is crawled by default. Each can be connected only after
  written permission or a licensed feed/API is obtained; the connector's
  permission, terms URL and attribution fields record that authorisation.
  The code does not bypass logins, paywalls, robots restrictions or copyright.

## 4. Frontend implementation

- Rebranded user-facing text to **ERIKOT PROPERTIES** across the app (title,
  navigation, company config, legal labels, comments, Worker emails).
- New **Discover** page at `/discover` (`apps/web/src/features/src/marketplace/`):
  premium hero with "Discover. Match. Rent. Buy. Manage.", filterable
  marketplace results (search, purpose, type, location, budget, bedrooms,
  source, verified-only), photographic property cards, detail dialog with
  gallery/source attribution/verification history, guest/enquiry action, save
  button, requirement form with live match count, requirement list with
  pause/activate/re-match, and ranked matches with plain-English explanations
  and dismissal. The homepage hero now uses the same tagline and links to
  Discover.
- Administration tab in `/portal` now shows discovery sources with run-sync
  buttons, listings awaiting verification with Verify / Mark available actions,
  active requirements with match counts, and discovery summary statistics.
- The existing "Explore Rentals" page and map still read the legacy `listings`
  endpoint; they are kept unchanged for existing users.
- Login page now calls the real login API and stores the session token.
- Registration page lets the user pick owner, tenant or guest.
- New `/portal` page (`apps/web/src/features/src/portal/PortalPage.tsx`) with:
  - Tenant/Guest: bookings with payment/cancel, invoices with MarzPay payment,
    leases, applications, maintenance request form and history.
  - Owner: properties list, create draft property, publish/unpublish, add unit,
    iCal connection + sync, approve/decline bookings, check-in/out, approve/
    reject tenant applications, subscription plans, management agreement,
    commissions, invoices, statements, payouts.
  - Administration: revenue overview, occupancy, trial balance, editable
    billing rules with mandatory reason, pending payments with verify/reconcile,
    payout completion/failure, audit log.
- `apps/web/src/lib/platformApi.ts` is the API client; no secrets are in the
  browser bundle.
- All amounts display in UGX.

## 5. Testing

Local Worker (`wrangler dev` with local D1, `MARZPAY_TEST_MODE=true`).

| Suite | Result |
|---|---|
| Fresh migration chain 001 → 009 (temp D1) | all 11 migrations pass |
| Existing main end-to-end script | 58 pass, 1 check returned 404 instead of 403 for another tenant's lease (safe non-disclosure) |
| Calendar/iCal suite | 7 pass, 0 fail |
| Webhook signature suite (secret set) | 6 pass, 0 fail |
| Discovery/matching/transaction suite | 73 pass, 0 fail |
| Worker TypeScript check | pass |
| Frontend build (`tsc -b && vite build`) | pass |
| Frontend lint (oxlint) | 0 errors, 13 warnings |

Covered cases (main suite): property creation/activation, public search,
pricing quote math (extra guest, 5% guest fee, 10% commission, payout), instant
booking, overlap rejection, cross-tenant invoice isolation, 1.5% payment
convenience fee on invoice + deposit, payment initiation and pending-payment
reuse, signed and unsigned webhook, duplicate webhook, amount mismatch
rejection, invoice paid state, deposit held, commission row, balanced ledger
trial balance, admin dashboard, billing rule change with reason and audit log,
protected free registration rule, cross-role admin access rejection,
application approval, lease creation/activation, duplicate active lease
rejection, schedule and invoice generation, rent collection commission 4%,
statement, manual payout confirmation requirement and completion, deposit
refund with deduction and confirmation, iCal export/import, UID deduplication
on re-sync, conflict reporting, external block preventing booking.

Covered cases (discovery suite): permission required before enabling a source,
non-HTTPS/private URL rejected, non-staff admin access denied, CSV import with
in-feed duplicate detection, XML feed cross-source duplicate detection, JSON
API, Excel-compatible export, manual and web-page JSON-LD connectors,
verification required before available and rejected items cannot be made
available, unverified items labelled unverified in marketplace, verified-only
filter, managed + external unified search and filters, stale marking on removal
from feed with marketplace hiding, requirement creation with immediate matches,
budget/type/location/bedroom disqualified candidates excluded, match
explanations include location and budget, duplicate re-match creates no new
matches or notifications, dismissed match is not re-notified, requirement
privacy between tenants, saved properties, enquiry creation by user and guest,
cross-tenant enquiry/offer restrictions, staff stage and viewing/offer actions,
connector run history, dashboard counts and run-due endpoint.

Not tested against a live MarzPay account or real mobile-money payment; no
production deployment or production migration was run.

## 6. Outstanding work / limitations

- Live MarzPay credentials, webhook URL registration and sandbox/live testing
  with the merchant account are required before accepting real payments.
- Payment refunds and charge reversals need a verified MarzPay mechanism; until
  then refunds are approved and completed manually with audit records.
- Email/SMS/WhatsApp delivery: notifications are stored in-app and queued for
  other channels; only account verification email is dispatched (Resend).
- PDF/Excel export for statements and reports is not implemented; JSON APIs
  return the report data.
- Document/photo uploads to R2 for tenant KYC and maintenance photos: schema
  and metadata endpoints/fields exist, but binary upload routes are not built.
- Electronically signed lease documents: lease versions, renewal, termination
  and audit trail exist; e-signature provider is not integrated.
- The legacy Explore Rentals and map pages still call the old `listings`
  endpoint; they have not been merged into the new `/discover` marketplace.
- Demand matching currently scores discovered external inventory. Active
  managed Erikot properties appear in unified marketplace search but are not
  yet candidates in `demand_matches`; adding them needs a small schema extension
  to link a match to a managed property.
- The `.xlsx` zip/XML reader is implemented; automated tests covered the CSV/TSV
  export path and the other connector types, not a binary `.xlsx` file.
- Connector scheduling is exposed through `run-due`; a Cloudflare Cron Trigger
  is not configured yet. robots.txt checks for web-page connectors are confirmed
  by the administrator, not fetched automatically.
- No connector for RED, Uganda Property Centre, Homes.ug or Lamudi is enabled.
  Each needs written permission or a licensed feed before activation.
- Legal documents (Terms, Privacy, Advertiser Policy) were rebranded but still
  contain older statements such as "does not collect rent" from the discovery
  phase. They must be reviewed and updated for payments, escrow/deposits and
  fees before production use.
- Scheduled jobs (rent reminders, subscription renewals, calendar sync cron)
  are exposed as authenticated endpoints; Cloudflare Cron Triggers are not
  configured.
- Some admin operations (reports export, coupon editing, statement generation
  UI) are API-only.
- No automated test files were added to the repository; the test scripts used
  above ran locally from `/tmp`.
