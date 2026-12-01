-- 003_geolocation_and_legal_acceptance.sql
--
-- Additive, non-destructive migration:
--   * geographic fields and public-location privacy for listings
--   * legal document registry with versions and publication gate
--   * auditable legal acceptance / consent records
--   * supporting indexes for bounded map queries
--
-- Existing property records are preserved. New columns are nullable or have a
-- safe default, so no backfill is required before the application is deployed.
--
-- ROLLBACK (manual; run only after taking a backup):
--   DROP INDEX IF EXISTS idx_listings_geo;
--   DROP INDEX IF EXISTS idx_listings_district_town;
--   DROP TABLE IF EXISTS legal_acceptances;
--   DROP TABLE IF EXISTS legal_documents;
--   ALTER TABLE listings DROP COLUMN location_visibility;
--   ALTER TABLE listings DROP COLUMN location_precision;
--   ALTER TABLE listings DROP COLUMN longitude;
--   ALTER TABLE listings DROP COLUMN latitude;
--   ALTER TABLE listings DROP COLUMN neighbourhood;
--   ALTER TABLE listings DROP COLUMN town_name;
--   ALTER TABLE listings DROP COLUMN district;
--   ALTER TABLE listings DROP COLUMN country;

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- Listings: geographic data and public-location privacy
-- ---------------------------------------------------------------------------

ALTER TABLE listings ADD COLUMN country TEXT NOT NULL DEFAULT 'Uganda';
ALTER TABLE listings ADD COLUMN district TEXT;
ALTER TABLE listings ADD COLUMN town_name TEXT;
ALTER TABLE listings ADD COLUMN neighbourhood TEXT;

-- Coordinates are stored as REAL and validated by the API before insert/update.
-- They are nullable: a listing without coordinates remains fully usable and
-- discoverable through ordinary search.
ALTER TABLE listings ADD COLUMN latitude REAL;
ALTER TABLE listings ADD COLUMN longitude REAL;

-- Precision describes how accurate the stored pin is; visibility describes
-- what may be returned by public map APIs.
ALTER TABLE listings ADD COLUMN location_precision TEXT NOT NULL DEFAULT 'town'
  CHECK (location_precision IN ('exact','street','neighbourhood','town','district'));

ALTER TABLE listings ADD COLUMN location_visibility TEXT NOT NULL DEFAULT 'hidden'
  CHECK (location_visibility IN ('exact','approximate','hidden'));

-- Local, human-readable reference used in contact messages and reports.
ALTER TABLE listings ADD COLUMN public_reference_text TEXT;

-- Coordinates must be within valid global ranges when present, and a pair must
-- be supplied together. (Uganda-specific bounds are enforced in the API.)
-- SQLite checks cannot be added to an existing table, so these guards are
-- documented here and enforced server-side in worker/src/index.ts.
CREATE INDEX IF NOT EXISTS idx_listings_geo
  ON listings(moderation_status, location_visibility, latitude, longitude);

CREATE INDEX IF NOT EXISTS idx_listings_location_text
  ON listings(district, town_name, neighbourhood);

-- ---------------------------------------------------------------------------
-- Legal document registry and publication gate
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS legal_documents (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','in_review','approved','retired')),
  effective_date TEXT,
  last_updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  approved_by TEXT,
  approved_at TEXT,
  requires_acceptance INTEGER NOT NULL DEFAULT 0 CHECK (requires_acceptance IN (0,1)),
  is_published INTEGER NOT NULL DEFAULT 0 CHECK (is_published IN (0,1)),
  content_hash TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Draft documents are seeded unpublished. Publishing requires an explicit
-- administrator action after legal review.
INSERT OR IGNORE INTO legal_documents
  (id, slug, title, version, status, effective_date, requires_acceptance, is_published)
VALUES
  ('terms', 'terms', 'Terms and Conditions', '0.9 (draft)', 'draft', '2026-12-01', 1, 0),
  ('privacy', 'privacy', 'Privacy Policy', '0.9 (draft)', 'draft', '2026-12-01', 1, 0),
  ('cookies', 'cookie-policy', 'Cookie Policy', '0.9 (draft)', 'draft', '2026-12-01', 0, 0),
  ('advertiser', 'advertiser-policy', 'Landlord and Advertiser Policy', '0.9 (draft)', 'draft', '2026-12-01', 1, 0),
  ('seeker', 'housing-seeker-guidelines', 'Housing Seeker Guidelines', '0.9 (draft)', 'draft', '2026-12-01', 0, 0),
  ('acceptable-use', 'acceptable-use-policy', 'Acceptable Use and Content Policy', '0.9 (draft)', 'draft', '2026-12-01', 1, 0),
  ('complaints', 'complaints-and-reports', 'Complaints, Reports and Takedown Policy', '0.9 (draft)', 'draft', '2026-12-01', 0, 0),
  ('notices', 'legal-notices', 'Legal Notices', '0.9 (draft)', 'draft', '2026-12-01', 0, 0);

-- ---------------------------------------------------------------------------
-- Auditable acceptance records
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS legal_acceptances (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  -- Anonymous or pre-account references (for example a phone number entered at
  -- registration) so acceptance can be evidenced before an account exists.
  subject_ref TEXT,
  document_type TEXT NOT NULL,
  document_version TEXT NOT NULL,
  consent_type TEXT NOT NULL
    CHECK (consent_type IN ('account_terms','privacy_acknowledgement','marketing','listing_declaration')),
  account_or_listing_ref TEXT,
  accepted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  withdrawn_at TEXT,
  request_ip_hash TEXT,
  user_agent_hash TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_legal_acceptances_subject
  ON legal_acceptances(subject_ref, document_type, document_version);

CREATE INDEX IF NOT EXISTS idx_legal_acceptances_user
  ON legal_acceptances(user_id, consent_type, accepted_at);

CREATE INDEX IF NOT EXISTS idx_legal_acceptances_listing
  ON legal_acceptances(account_or_listing_ref, consent_type);

-- Acceptance records are append-only: they must not be silently edited. A
-- withdrawal is recorded by setting withdrawn_at once, never by deleting or
-- overwriting the original acceptance.
CREATE TRIGGER IF NOT EXISTS trg_legal_acceptances_no_delete
BEFORE DELETE ON legal_acceptances
BEGIN
  SELECT RAISE(ABORT, 'legal acceptance records are append-only');
END;

CREATE TRIGGER IF NOT EXISTS trg_legal_acceptances_no_version_change
BEFORE UPDATE OF document_type, document_version, consent_type, accepted_at ON legal_acceptances
WHEN OLD.withdrawn_at IS NOT NULL
  OR NEW.document_type <> OLD.document_type
  OR NEW.document_version <> OLD.document_version
  OR NEW.consent_type <> OLD.consent_type
BEGIN
  SELECT RAISE(ABORT, 'legal acceptance records cannot be rewritten');
END;
