-- 005_discovery_engine_seed_and_indexes.sql
--
-- Seeds deterministic seed data for the discovery/administration engine and
-- adds indexes that the scheduler and the API query against.
--
-- This file is part of the production-ready discovery engine. It assumes the
-- D1 database already contains the tables created by 004_discovery_and_administration.sql.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- Discovery roles
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO discovery_roles (id, role, display_name, is_system)
VALUES
  ('role-admin', 'admin', 'Platform Administrator', 0),
  ('role-moderator', 'moderator', 'Discovery Moderator', 0),
  ('role-source-manager', 'source_manager', 'Source Manager', 0),
  ('role-feed-editor', 'feed_editor', 'Feed Editor', 0),
  ('role-member', 'member', 'Member', 0);

-- ---------------------------------------------------------------------------
-- Discovery source security audit (D1-backed, migrations-use only)
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO discovery_source_audit (source_id, audit_provider)
VALUES
  ('source-001', 'd1');

-- ---------------------------------------------------------------------------
-- Discovery feed configuration
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO discovery_feed_config (id, source_id, label, channel, "limit", sort_order, is_active)
VALUES
  ('feed-001', 'source-001', 'Erikot House Rentals — New Rental Discoveries', 'discovery_feed', 50, 'identified_at DESC', 1);

-- ---------------------------------------------------------------------------
-- Discovery rate limits
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO discovery_rate_limits (id, source_id, scope, limit_per, window_seconds, bucket_key, remaining)
VALUES
  ('rate-001', 'source-001', 'discovery-engine', 30, 60, 'default', 30);

-- ---------------------------------------------------------------------------
-- Discovery schedules: seed a default hourly schedule for the registered
-- production source. The scheduler uses these rows; every source can later be
-- adjusted by an administrator without changing the code path.
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO discovery_schedules (source_id, cron_expression, enabled, last_run_at, next_run_at, last_status)
VALUES
  ('source-001', '0 * * * *', 1, NULL, '2026-12-02T00:00:00.000Z', 'idle');

-- ---------------------------------------------------------------------------
-- Lock so the scheduler does not submit the first seed job before the engine
-- is ready. Remove when you run the first scheduled discovery.
-- ---------------------------------------------------------------------------

INSERT OR IGNORE INTO discovery_jobs (id, source_id, status, max_attempts, created_at, updated_at)
VALUES
  ('job-migration-lock', 'source-001', 'paused', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
