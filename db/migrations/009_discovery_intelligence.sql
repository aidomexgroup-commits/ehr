-- 009_discovery_intelligence.sql
-- Active property discovery, unified marketplace, demand matching and
-- transaction orchestration. Additive only: all new tables use IF NOT EXISTS
-- and existing tables/data are preserved.
--
-- Rollback: these tables are new and are not referenced by earlier platform
-- tables. A rollback can DROP the tables in reverse order after exporting
-- them; do not drop them on production without a backup.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- Source registry and connector framework
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS discovery_connectors (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  connector_type TEXT NOT NULL CHECK (connector_type IN ('xml_feed','rss','json_api','csv','excel','web_page','manual')),
  config_json TEXT NOT NULL DEFAULT '{}',
  attribution_name TEXT,
  attribution_url TEXT,
  terms_url TEXT,
  license_note TEXT,
  permission_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (permission_status IN ('pending','authorized','rejected','expired')),
  permission_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (permission_confirmed IN (0,1)),
  robots_checked INTEGER NOT NULL DEFAULT 0 CHECK (robots_checked IN (0,1)),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  sync_interval_minutes INTEGER NOT NULL DEFAULT 360,
  last_run_at TEXT,
  last_status TEXT DEFAULT 'never_run',
  last_error TEXT,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS discovery_runs (
  id TEXT PRIMARY KEY,
  connector_id TEXT NOT NULL REFERENCES discovery_connectors(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running','completed','failed','skipped')),
  items_fetched INTEGER NOT NULL DEFAULT 0,
  items_normalized INTEGER NOT NULL DEFAULT 0,
  duplicates_found INTEGER NOT NULL DEFAULT 0,
  items_imported INTEGER NOT NULL DEFAULT 0,
  items_updated INTEGER NOT NULL DEFAULT 0,
  items_rejected INTEGER NOT NULL DEFAULT 0,
  stale_marked INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  log_json TEXT,
  triggered_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_discovery_runs_connector_started
  ON discovery_runs(connector_id, started_at DESC);

-- ---------------------------------------------------------------------------
-- Discovered external inventory (one source of truth, normalized)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS discovered_properties (
  id TEXT PRIMARY KEY,
  connector_id TEXT REFERENCES discovery_connectors(id) ON DELETE SET NULL,
  source_url TEXT NOT NULL,
  source_name TEXT,
  external_id TEXT,
  fingerprint TEXT NOT NULL,
  dedupe_cluster_id TEXT,
  duplicate_of TEXT REFERENCES discovered_properties(id),
  title TEXT NOT NULL,
  description TEXT,
  transaction_type TEXT NOT NULL DEFAULT 'rent'
    CHECK (transaction_type IN ('rent','sale','lease','short_stay')),
  property_type TEXT NOT NULL DEFAULT 'apartment',
  listing_category TEXT NOT NULL DEFAULT 'residential'
    CHECK (listing_category IN ('residential','commercial','land')),
  price_amount INTEGER,
  price_period TEXT DEFAULT 'month',
  currency TEXT NOT NULL DEFAULT 'UGX',
  bedrooms INTEGER,
  bathrooms INTEGER,
  city TEXT,
  district TEXT,
  neighbourhood TEXT,
  latitude REAL,
  longitude REAL,
  amenities_json TEXT NOT NULL DEFAULT '[]',
  images_json TEXT NOT NULL DEFAULT '[]',
  contact_name TEXT,
  contact_phone TEXT,
  contact_email TEXT,
  agency_name TEXT,
  attribution_url TEXT,
  license_note TEXT,
  raw_json TEXT,
  verification_status TEXT NOT NULL DEFAULT 'imported'
    CHECK (verification_status IN ('discovered','imported','verification_pending','verified','available','reserved','rented','sold','stale','removed','rejected')),
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  last_checked_at TEXT NOT NULL,
  imported_property_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_discovered_properties_fingerprint ON discovered_properties(fingerprint);
CREATE INDEX IF NOT EXISTS idx_discovered_properties_cluster ON discovered_properties(dedupe_cluster_id);
CREATE INDEX IF NOT EXISTS idx_discovered_properties_status ON discovered_properties(verification_status, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_discovered_properties_type_price ON discovered_properties(transaction_type, property_type, price_amount);
CREATE INDEX IF NOT EXISTS idx_discovered_properties_location ON discovered_properties(district, city, neighbourhood);
CREATE INDEX IF NOT EXISTS idx_discovered_properties_source_url ON discovered_properties(connector_id, source_url);

CREATE TABLE IF NOT EXISTS property_verifications (
  id TEXT PRIMARY KEY,
  discovered_property_id TEXT REFERENCES discovered_properties(id) ON DELETE CASCADE,
  property_id TEXT,
  method TEXT NOT NULL DEFAULT 'source_check'
    CHECK (method IN ('source_check','agent_confirmation','document','site_visit')),
  result TEXT NOT NULL DEFAULT 'pending' CHECK (result IN ('pending','verified','failed','stale','rejected')),
  verified_by TEXT REFERENCES users(id),
  notes TEXT,
  evidence_url TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_property_verifications_item ON property_verifications(discovered_property_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Seeker requirements (demand)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS search_requirements (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  title TEXT,
  transaction_type TEXT NOT NULL DEFAULT 'rent'
    CHECK (transaction_type IN ('rent','sale','lease','short_stay')),
  property_type TEXT,
  listing_category TEXT CHECK (listing_category IS NULL OR listing_category IN ('residential','commercial','land')),
  location TEXT,
  min_budget INTEGER,
  max_budget INTEGER,
  currency TEXT NOT NULL DEFAULT 'UGX',
  min_bedrooms INTEGER,
  max_bedrooms INTEGER,
  min_bathrooms INTEGER,
  amenities_json TEXT NOT NULL DEFAULT '[]',
  move_in_date TEXT,
  lease_months INTEGER,
  short_stay_guests INTEGER,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','fulfilled','expired')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_search_requirements_user ON search_requirements(user_id, status);
CREATE INDEX IF NOT EXISTS idx_search_requirements_status ON search_requirements(status, transaction_type);

-- ---------------------------------------------------------------------------
-- Recommendations and deduplicated notifications
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS demand_matches (
  id TEXT PRIMARY KEY,
  requirement_id TEXT NOT NULL REFERENCES search_requirements(id) ON DELETE CASCADE,
  discovered_property_id TEXT NOT NULL REFERENCES discovered_properties(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id),
  score INTEGER NOT NULL DEFAULT 0,
  explanation_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','notified','viewed','saved','dismissed')),
  notified_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (requirement_id, discovered_property_id)
);
CREATE INDEX IF NOT EXISTS idx_demand_matches_user ON demand_matches(user_id, status, score DESC);
CREATE INDEX IF NOT EXISTS idx_demand_matches_property ON demand_matches(discovered_property_id);

CREATE TABLE IF NOT EXISTS saved_properties (
  user_id TEXT NOT NULL REFERENCES users(id),
  discovered_property_id TEXT NOT NULL REFERENCES discovered_properties(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, discovered_property_id)
);

-- ---------------------------------------------------------------------------
-- Transaction orchestration: enquiries, viewings and offers
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS property_enquiries (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id),
  property_id TEXT REFERENCES properties(id) ON DELETE SET NULL,
  discovered_property_id TEXT REFERENCES discovered_properties(id) ON DELETE SET NULL,
  requirement_id TEXT REFERENCES search_requirements(id) ON DELETE SET NULL,
  contact_name TEXT,
  contact_phone TEXT,
  contact_email TEXT,
  message TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'new'
    CHECK (stage IN ('new','contacted','viewing_scheduled','offer_submitted','offer_accepted','reserved','closed_won','closed_lost')),
  assigned_to TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_property_enquiries_stage ON property_enquiries(stage, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_property_enquiries_user ON property_enquiries(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS property_viewings (
  id TEXT PRIMARY KEY,
  enquiry_id TEXT REFERENCES property_enquiries(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id),
  property_id TEXT REFERENCES properties(id) ON DELETE SET NULL,
  discovered_property_id TEXT REFERENCES discovered_properties(id) ON DELETE SET NULL,
  scheduled_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested','confirmed','completed','cancelled','no_show')),
  notes TEXT,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_property_viewings_schedule ON property_viewings(scheduled_at);

CREATE TABLE IF NOT EXISTS property_offers (
  id TEXT PRIMARY KEY,
  enquiry_id TEXT REFERENCES property_enquiries(id) ON DELETE CASCADE,
  property_id TEXT REFERENCES properties(id) ON DELETE SET NULL,
  discovered_property_id TEXT REFERENCES discovered_properties(id) ON DELETE SET NULL,
  user_id TEXT REFERENCES users(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'UGX',
  terms TEXT,
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted','countered','accepted','rejected','withdrawn')),
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_property_offers_enquiry ON property_offers(enquiry_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Seed a disabled manual connector for demonstrations and tests.
-- No external site is scraped unless an administrator adds and authorizes a
-- connector. RED, Uganda Property Centre, Homes.ug, Lamudi and agencies all
-- use the same connector model only after written permission or a licensed feed.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO discovery_connectors
  (id, name, slug, connector_type, config_json, attribution_name, permission_status, permission_confirmed, enabled, sync_interval_minutes, last_status)
VALUES
  ('connector-manual-demo', 'Manual / Agency Submission (sample)', 'manual-demo', 'manual', '{"items":[]}', 'Erikot direct submission', 'authorized', 1, 0, 60, 'never_run');
