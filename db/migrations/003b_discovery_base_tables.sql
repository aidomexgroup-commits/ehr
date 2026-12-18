-- 003b_discovery_base_tables.sql
-- Base tables for the discovery engine that migration 004 extends and
-- migration 005 seeds. On existing databases these tables already exist, so
-- every statement is additive (CREATE TABLE IF NOT EXISTS) and preserves data.
-- Added so a fresh local or staging database can run migrations 004-008 in order.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS discovery_sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE,
  source_type TEXT,
  owner TEXT,
  url TEXT,
  permission_status TEXT NOT NULL DEFAULT 'pending',
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  last_successful_check_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS discovery_results (
  id TEXT PRIMARY KEY,
  source_id TEXT REFERENCES discovery_sources(id) ON DELETE CASCADE,
  external_ref TEXT,
  title TEXT,
  payload TEXT,
  price_amount INTEGER,
  currency TEXT DEFAULT 'UGX',
  identified_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_checked_at TEXT,
  moderation_status TEXT NOT NULL DEFAULT 'pending',
  publication_status TEXT NOT NULL DEFAULT 'unpublished',
  duplicate_cluster_id TEXT,
  ai_confidence REAL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_discovery_results_source
  ON discovery_results(source_id, identified_at DESC);

CREATE TABLE IF NOT EXISTS discovery_schedules (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  source_id TEXT NOT NULL REFERENCES discovery_sources(id) ON DELETE CASCADE,
  cron_expression TEXT NOT NULL DEFAULT '0 * * * *',
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  last_run_at TEXT,
  next_run_at TEXT,
  last_status TEXT DEFAULT 'idle',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_discovery_schedules_next_run
  ON discovery_schedules(next_run_at);

-- Seed the default discovery sources before migration 005 creates rows that
-- reference source-001. Migration 006 repeats these inserts with OR IGNORE.
INSERT OR IGNORE INTO discovery_sources (id, name, slug, source_type, owner, url, permission_status, enabled)
VALUES
  ('source-001', 'ERIKOT PROPERTIES Discovery Seed — Sample Partner Feed', 'ehr-demo-partner-feed', 'partner_feed', 'Aidomex Group Ltd', 'https://example.com/discovery/partner-feed.xml', 'approved', 0),
  ('source-002', 'ERIKOT PROPERTIES Discovery Seed — Sample RSS Feed', 'ehr-demo-rss-feed', 'rss', 'Aidomex Group Ltd', 'https://example.com/discovery/sample-rss.xml', 'approved', 0),
  ('source-003', 'ERIKOT PROPERTIES Discovery Seed — Sample Public Listing Extract', 'ehr-demo-public-listings', 'public_website', 'Aidomex Group Ltd', 'https://example.com/discovery/public-listings.html', 'approved', 0),
  ('source-004', 'ERIKOT PROPERTIES Discovery Seed — Failed Source', 'ehr-demo-failed-source', 'public_website', 'Aidomex Group Ltd', 'https://example.com/discovery/failing-endpoint', 'approved', 0);
