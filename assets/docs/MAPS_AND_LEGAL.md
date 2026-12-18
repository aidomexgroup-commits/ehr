# Maps, Location Privacy and Legal Documents

This note records the implementation choices for the ERIKOT PROPERTIES map feature and the legal
acceptance workflow, including what still needs external configuration or approval.

## 1. Map technology

- **Library:** Leaflet 1.9 with `leaflet.markercluster`, dynamically imported inside
  `apps/web/src/components/PropertyMap.tsx`. Leaflet is therefore not part of the
  initial page bundle (it is emitted as separate chunks).
- **Abstraction:** `apps/web/src/lib/mapConfig.ts` defines `TileProvider` and
  `GeocodeProvider`. Tiles and geocoding are configured through environment variables,
  not hard-coded.
- **Map features:** interactive Uganda map, zoom/pan, clustered markers, custom price
  pins, popups with image/price/category/location, list ⇄ map switching, loading and
  error states, "Search this area" for viewport queries, bounded result sizes.

### Tile provider configuration

| Variable | Purpose |
| --- | --- |
| `VITE_MAP_PROVIDER_NAME` | Display name for the provider |
| `VITE_MAP_TILE_URL` | Tile URL template, e.g. `https://…/{z}/{x}/{y}.png` |
| `VITE_MAP_ATTRIBUTION` | Required attribution HTML |
| `VITE_MAP_MAX_ZOOM` | Maximum zoom supported by the provider |

**Development default:** `https://tile.openstreetmap.org/{z}/{x}/{y}.png`.
Public OpenStreetMap tiles are subject to the OSM tile usage policy and **must not be
used for production traffic**. Configure a licensed OSM-compatible provider or your own
tile server before launch. The UI shows a configuration warning while the default is in
use.

### Geocoding

| Variable | Purpose |
| --- | --- |
| `VITE_GEOCODE_PROVIDER_NAME` | Display name |
| `VITE_GEOCODE_URL` | Search endpoint returning an array of lat/lon results |

**Development default:** public Nominatim (`https://nominatim.openstreetmap.org/search`).
`apps/web/src/lib/geocode.ts` adds input validation, in-memory + session caching, a
1.1-second request interval, an 8-second timeout, ambiguity handling (multiple
suggestions) and explicit error states. Public Nominatim is **not** suitable for
unrestricted commercial production use; configure a licensed or self-hosted provider.

## 2. Location data model

Migration `db/migrations/003_geolocation_and_legal_acceptance.sql` adds:

- `country`, `district`, `town_name`, `neighbourhood`
- `latitude`, `longitude` (nullable; listings without coordinates remain searchable)
- `location_precision` (`exact`/`street`/`neighbourhood`/`town`/`district`)
- `location_visibility` (`exact`/`approximate`/`hidden`)
- indexes for bounded map queries

### Public-location privacy

| Setting | Public map behaviour |
| --- | --- |
| `exact` | Coordinates returned as stored |
| `approximate` | Deterministic neighbourhood-level offset applied server-side; exact pin never returned |
| `hidden` | No coordinates returned at all; listing stays discoverable through search |

The rule is enforced in **both** places: `apps/web/src/lib/geo.ts` for rendering and
`worker/src/index.ts` (`publicCoordinates`) for public API responses. Hidden listings are
excluded from map queries but remain in ordinary search results.

### Landlord pin placement

`apps/web/src/components/LocationPicker.tsx` is used in the property-posting flow:
search a place, tap the map to place or move the pin, preview it, choose a visibility
mode, and confirm. Coordinates are validated against Uganda's bounding box.

**Partial:** the pin is captured in the posting form and the database/API support
storing it, but the existing frontend posting flow still saves drafts locally (there is
no authenticated listing-creation endpoint yet). Persisting pins end-to-end requires
the advertiser authentication and listing CRUD endpoints to be implemented.

## 3. Map API

- `GET /api/v1/map/listings?south=&west=&north=&east=&category=&minRent=&maxRent=&limit=`
  returns only approved listings with permitted public coordinates inside the viewport.
  Results are capped at 100; no endpoint returns the whole table.
- Map filters and debounced location search are wired in
  `apps/web/src/features/src/landing/MapPage.tsx`.

## 4. Legal documents

Implemented in `apps/web/src/lib/legal.ts` and rendered through
`apps/web/src/components/LegalPageLayout.tsx`:

1. Terms and Conditions
2. Privacy Policy
3. Cookie Policy
4. Landlord and Advertiser Policy
5. Housing Seeker Guidelines
6. Acceptable Use and Content Policy
7. Complaints, Reports and Takedown Policy
8. Legal Notices

Each page shows document title, company, version, effective date, last updated date,
a table of contents, print-friendly styling, contact details, related documents, and a
persistent **"Draft — pending legal review and company approval"** banner.

### Jurisdiction and legislation referenced

Uganda is the primary jurisdiction. The drafts reference, and counsel must confirm the
current status of:

- Constitution of the Republic of Uganda, Article 27 (privacy)
- Data Protection and Privacy Act, Cap. 97 (commenced 3 May 2019) and the Data
  Protection and Privacy Regulations, 2021; regulator: Personal Data Protection Office
  under NITA-U
- Electronic Transactions Act, Cap. 99
- Electronic Signatures Act, Cap. 98
- Computer Misuse Act, Cap. 96 (as amended)
- Copyright and Neighbouring Rights Act, 2006
- Contracts Act, 2010
- Applicable consumer-protection and tenancy law (to be confirmed by counsel)

### Verified company details

Only these details were treated as verified and published:

- Company: **Aidomex Group Ltd**
- Country: **Uganda**
- Product: **Erikot Properties **
- Email: **inquiries@erikot.site**
- Telephone / WhatsApp: **0709 998 327**

### Missing company details (must be supplied before approval)

The legal pages list these explicitly rather than inventing them:

- Company registration number
- Registered office / business address
- Data protection contact (or designated DPO)
- Data controller/processor registration details (PDPO)
- Authorised representative
- Legal review sign-off

### Publication gate

`LEGAL_PUBLICATION.approvedForProduction` in `apps/web/src/lib/legal.ts` is `false`, and
`legal_documents.is_published` is `0` for every document. Drafts cannot be presented as
approved without an explicit code/DB change after review.

## 5. Acceptance workflow

- **Registration:** Terms acceptance is mandatory and unchecked by default; Privacy
  Policy acknowledgement is required; marketing consent is separate and optional.
- **Property posting:** five declarations must be confirmed before saving (authority,
  accuracy, media rights, listing rules, location privacy).
- **Records:** `apps/web/src/lib/legalConsent.ts` writes each event locally (document
  type, version, consent type, timestamp, reference) and posts it to
  `POST /api/v1/legal/acceptances`. Withdrawals are recorded at
  `POST /api/v1/legal/acceptances/withdraw`.
- **Server storage:** `legal_acceptances` is append-only (delete and rewrite triggers
  abort), and the API rejects a stale document version.
