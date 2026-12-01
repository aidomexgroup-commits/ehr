# D1 database design

This is a proposed normalized SQLite/D1 schema. Implement it as ordered migration files in `db/migrations/`. Review and test each migration locally and in staging before production.

## 1. Core entities
- `users`: login identity and account status.
- `advertiser_profiles`: owner/agent public profile and contact preferences.
- `locations`: Uganda administrative and locality hierarchy.
- `property_categories`: configurable listing categories.
- `listings`: rental property information and moderation state.
- `listing_images`: R2 object keys and image ordering.
- `listing_facilities`: normalized facilities.
- `facilities`: configurable facility vocabulary.
- `saved_listings`: account-based favourites (optional in MVP).
- `listing_reports`: public reports.
- `moderation_events`: approval/rejection/removal history.
- `sessions`: server-managed session records if using database-backed sessions.
- `audit_logs`: security-sensitive and administrative actions.

## 2. Proposed initial migration

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  phone TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'advertiser'
    CHECK (role IN ('advertiser','moderator','admin')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','active','suspended','closed')),
  email_verified_at TEXT,
  phone_verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE advertiser_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  advertiser_type TEXT NOT NULL
    CHECK (advertiser_type IN ('owner','agent','manager')),
  display_name TEXT NOT NULL,
  public_phone TEXT,
  whatsapp_phone TEXT,
  bio TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE locations (
  id TEXT PRIMARY KEY,
  parent_id TEXT REFERENCES locations(id),
  location_type TEXT NOT NULL
    CHECK (location_type IN ('region','district','city','town','neighbourhood')),
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  UNIQUE(parent_id, slug, location_type)
);

CREATE TABLE property_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE listings (
  id TEXT PRIMARY KEY,
  advertiser_id TEXT NOT NULL REFERENCES users(id),
  category_id TEXT NOT NULL REFERENCES property_categories(id),
  location_id TEXT NOT NULL REFERENCES locations(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  rent_amount INTEGER NOT NULL CHECK (rent_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'UGX' CHECK (currency = 'UGX'),
  rent_period TEXT NOT NULL
    CHECK (rent_period IN ('night','week','month','year')),
  deposit_amount INTEGER CHECK (deposit_amount IS NULL OR deposit_amount >= 0),
  bedrooms INTEGER CHECK (bedrooms IS NULL OR bedrooms >= 0),
  bathrooms INTEGER CHECK (bathrooms IS NULL OR bathrooms >= 0),
  furnished INTEGER NOT NULL DEFAULT 0 CHECK (furnished IN (0,1)),
  self_contained INTEGER NOT NULL DEFAULT 0 CHECK (self_contained IN (0,1)),
  stay_type TEXT NOT NULL DEFAULT 'long_term'
    CHECK (stay_type IN ('long_term','short_term','both')),
  availability TEXT NOT NULL DEFAULT 'available'
    CHECK (availability IN ('available','occupied','unavailable')),
  moderation_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (moderation_status IN ('draft','pending','approved','rejected','removed')),
  rejection_reason TEXT,
  public_reference TEXT UNIQUE,
  submitted_at TEXT,
  approved_at TEXT,
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE listing_images (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  r2_key TEXT NOT NULL UNIQUE,
  alt_text TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  width INTEGER,
  height INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE facilities (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1))
);

CREATE TABLE listing_facilities (
  listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  facility_id TEXT NOT NULL REFERENCES facilities(id),
  PRIMARY KEY (listing_id, facility_id)
);

CREATE TABLE listing_reports (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  reporter_contact TEXT,
  reason TEXT NOT NULL
    CHECK (reason IN ('scam','duplicate','inaccurate','unavailable','inappropriate','other')),
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','reviewing','resolved','dismissed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at TEXT
);

CREATE TABLE moderation_events (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  moderator_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL
    CHECK (action IN ('approved','rejected','edit_requested','removed','restored')),
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE saved_listings (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, listing_id)
);

CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id),
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  request_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_listings_public_search
  ON listings(moderation_status, availability, location_id, category_id, rent_amount);
CREATE INDEX idx_listings_advertiser
  ON listings(advertiser_id, created_at);
CREATE INDEX idx_listings_created
  ON listings(created_at DESC);
CREATE INDEX idx_images_listing_order
  ON listing_images(listing_id, sort_order);
CREATE INDEX idx_reports_status
  ON listing_reports(status, created_at);
CREATE INDEX idx_locations_parent
  ON locations(parent_id, location_type);
```

## 3. Schema notes
- Store rent as an integer UGX amount to avoid floating-point rounding. Confirm whether any future multi-currency support is required before changing the currency constraint.
- `rent_period` distinguishes nightly, weekly, monthly and annual pricing. Display the period prominently; never compare unlike periods as if they were equivalent.
- Do not store exact house coordinates or street addresses unless required. If collected for map features, make them private by default and disclose only an approximate location publicly.
- `moderation_status` and `availability` are different concepts. A listing may be approved but occupied.
- Use soft state transitions (archive/removed) where auditability matters rather than deleting records casually.
- Consider separate `listing_terms` or structured fields for advance rent, service charge and lease duration as requirements become clear.
- Add `sessions` only after choosing a session strategy. Prefer secure, HttpOnly, SameSite cookies and server-side revocation.
- Use random UUIDs/ULIDs generated by trusted server code.
- D1 foreign-key enforcement and transaction behavior should be tested in the deployed environment.

## 4. Seed data
Seed categories and Uganda locations through versioned SQL or import scripts. Do not hard-code district lists in the React bundle. Record the source and update date for administrative location data.

## 5. Migration rules
1. Number migrations sequentially and never edit an already-applied production migration.
2. Test on a local D1 database.
3. Back up or export important data before risky changes.
4. Apply to staging first and run regression tests.
5. Apply production migration during a controlled release.
6. Record migration version and outcome.
