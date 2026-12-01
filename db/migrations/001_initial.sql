-- 001_initial.sql
-- EHR core schema: users, advertiser profiles, locations, categories, listings,
-- images, facilities, reports, moderation events, saved listings, audit logs.
-- Rent is stored as integer UGX. All queries must use bound parameters.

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
