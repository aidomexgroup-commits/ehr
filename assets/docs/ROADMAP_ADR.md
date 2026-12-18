# Roadmap and architecture decisions

## 1. Delivery roadmap

### Phase 0 — Foundation
- Confirm product name, visual identity and brand assets.
- Establish repository structure and CI checks.
- Create separate dev/staging/production Cloudflare resources.
- Implement D1 migrations and seed locations/categories.
- Build shared design system and responsive shell.

### Phase 1 — MVP public marketplace
- Landing page and rental search.
- Location, category and rent filters.
- Listing cards and listing details.
- Phone/WhatsApp contact actions.
- Responsive image delivery.
- SEO-friendly public listing routes and metadata.

### Phase 2 — Advertiser tools
- Advertiser registration and authentication.
- Owner/agent profile.
- Listing create/edit/submit workflow.
- Image upload and management.
- Availability and archive controls.
- Advertiser dashboard.

### Phase 3 — Trust and moderation
- Admin/moderator roles.
- Moderation queue and audit trail.
- Report listing flow.
- Duplicate and stale listing review tools.
- Admin MFA and security hardening.

### Phase 4 — Growth and optimization
- Account-synced favourites.
- Saved searches and notifications.
- Featured listings with transparent rules.
- More advanced search and location landing pages.
- Optional analytics and advertiser insights.
- PWA/offline enhancements where useful.

Do not let later-phase features delay a reliable rental search and listing lifecycle.

## 2. Initial architecture decisions (ADRs)
### ADR-001: React + Vite for web client
**Decision:** Use React and Vite with TypeScript.  
**Reason:** Fast development, component reuse and a practical responsive web experience.  
**Consequence:** Client bundle must be optimized; server-side rendering is not assumed in the initial MVP.

### ADR-002: Cloudflare Workers for API
**Decision:** Use a Worker-based API.  
**Reason:** Edge deployment and integration with D1/R2.  
**Consequence:** Use runtime-compatible libraries and test against the Workers runtime.

### ADR-003: D1 for relational application data
**Decision:** Use Cloudflare D1 for users, listings, locations and moderation records.  
**Reason:** Fits a focused initial marketplace with relational queries.  
**Consequence:** Design indexes, bounded queries and migration discipline; reassess if workload or relational needs outgrow D1.

### ADR-004: R2 for property images
**Decision:** Store image objects in R2 and metadata in D1.  
**Reason:** Separate binary media from relational data.  
**Consequence:** Define upload authorization, public delivery, image processing and cleanup.

### ADR-005: Rental-only marketplace
**Decision:** ERIKOT PROPERTIES supports rental accommodation only.  
**Reason:** Keep the product focused and understandable.  
**Consequence:** No property sales or purchase workflows.

### ADR-006: Direct contact before payments
**Decision:** Initial renter contact is by phone or WhatsApp; no complex rent payment or deposit collection in the MVP.  
**Reason:** Reduce payment, reconciliation and dispute complexity during validation.  
**Consequence:** ERIKOT PROPERTIES is a discovery/contact platform initially, not a rent escrow or payment processor.

### ADR-007: Anonymous renter browsing
**Decision:** Public search and listing detail do not require tenant registration.  
**Reason:** Reduce friction for the target audience.  
**Consequence:** Rate-limit public abuse endpoints; anonymous favourites may initially be stored on-device.

## 3. Open decisions to resolve before production
- Final public domain and deployment topology (Pages vs Workers static assets).
- Authentication provider or custom session implementation.
- Email/SMS provider for verification and password recovery.
- Exact advertiser verification policy and what “verified” means.
- Listing expiry and advertiser reconfirmation interval.
- Whether short-stay listings need nightly availability calendars in a later phase.
- Exact image limits and image transformation pipeline.
- Privacy notice, terms, content policy and complaint handling.
- Whether account-based favourites are needed in MVP.
- Whether any paid featured-listing model will be introduced later.

## 4. Change control
Record future significant architecture decisions here. Update API and database documentation whenever contracts or schema change. Documentation should describe implemented behavior separately from planned behavior.
