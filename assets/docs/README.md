# Erikot Properties 
## Project documentation

**Product:** Erikot Properties  
**Acronym:** ERIKOT PROPERTIES  
**Market:** Uganda — all cities, towns and districts  
**Product type:** Rental and accommodation discovery marketplace  
**Stack:** React + Vite + TypeScript, Cloudflare Workers, Cloudflare D1, Cloudflare R2, Cloudflare Turnstile

This documentation is the product and engineering baseline for building ERIKOT PROPERTIES. It describes the intended system; it does not claim that the application, infrastructure, integrations, or security controls have already been implemented.

### Product purpose
Help people in Uganda find places to rent, with particular attention to low- and middle-income renters, without excluding higher-end accommodation. The platform is rental-only: it does not support property sales or purchases.

### Documentation index
| Document | Purpose |
|---|---|
| [Product requirements](PRODUCT_REQUIREMENTS.md) | Goals, users, scope, user journeys and MVP |
| [Architecture](ARCHITECTURE.md) | Components, responsibilities and data flow |
| [Database design](DATABASE.md) | D1 entities, relationships and migration guidance |
| [API specification](API.md) | Proposed endpoints, payload conventions and errors |
| [Frontend guide](FRONTEND.md) | React structure, routes, state and UX |
| [Security and privacy](SECURITY_PRIVACY.md) | Authentication, authorization, data protection |
| [Deployment guide](DEPLOYMENT.md) | Local setup, Cloudflare resources and releases |
| [Testing strategy](TESTING.md) | Unit, integration, end-to-end and acceptance tests |
| [Operations guide](OPERATIONS.md) | Moderation, support, backups and incident handling |
| [Roadmap and decisions](ROADMAP_ADR.md) | Delivery stages, assumptions and architecture decisions |
| [Environment template](.env.example) | Local/public configuration variable names |
| [Wrangler template](wrangler.example.toml) | Illustrative Worker and D1/R2 binding configuration |

### Product rules to preserve
1. ERIKOT PROPERTIES is for rentals and accommodation only; no sale listings.
2. Coverage is intended for Uganda-wide cities and towns, not Kampala alone.
3. Support budget rooms and ordinary homes as well as premium properties.
4. Tenants can browse without creating an account.
5. Initial tenant contact is direct phone or WhatsApp; do not introduce complex rent collection or tenant subscriptions into the MVP.
6. Landlords and agents can register and manage their listings.
7. Listings should be reviewed before public publication.
8. Property availability must be maintainable (available, occupied, unavailable, archived).
9. The experience must be mobile-first and usable on slow or expensive connections.
10. Do not publish private contact details beyond the contact methods a listing owner intentionally makes public.

### Status and assumptions
All endpoints, schema and configuration in this package are proposed implementation specifications. Confirm current Cloudflare product limits and pricing before production. Keep secrets in Cloudflare secrets, not source control. Use migrations for every D1 schema change.
