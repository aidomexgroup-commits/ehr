-- 005b_discovery_engine_indexes.sql
--
-- Adds non-repeated query indexes used by the discovery scheduler, the admin
-- dashboard and the public feed API.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- Discovery result queries
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_discovery_results_source_identified
  ON discovery_results(source_id, identified_at DESC);

CREATE INDEX IF NOT EXISTS idx_discovery_results_source_status
  ON discovery_results(source_id, moderation_status, publication_status);

CREATE INDEX IF NOT EXISTS idx_discovery_results_is_visible
  ON discovery_results(moderation_status, publication_status, identified_at DESC);

CREATE INDEX IF NOT EXISTS idx_discovery_results_price_band
  ON discovery_results(source_id, price_amount, identified_at DESC);

CREATE INDEX IF NOT EXISTS idx_discovery_results_ai_watch
  ON discovery_results(ai_confidence, moderation_status, identified_at DESC);

CREATE INDEX IF NOT EXISTS idx_discovery_results_source_last_check
  ON discovery_results(source_id, last_checked_at DESC);

CREATE INDEX IF NOT EXISTS idx_discovery_results_duplicate_cluster
  ON discovery_results(duplicate_cluster_id, identified_at DESC);

-- ---------------------------------------------------------------------------
-- Snapshot, feed and report indexes
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_discovery_snapshots_source_time
  ON discovery_snapshots(source_id, snapshotted_at DESC);

CREATE INDEX IF NOT EXISTS idx_feed_publication_events_channel
  ON feed_publication_events(channel, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_discovery_reports_status
  ON discovery_reports(status, created_at);

CREATE INDEX IF NOT EXISTS idx_takedown_requests_status
  ON takedown_requests(status, created_at);

-- ---------------------------------------------------------------------------
-- Source and scheduler indexes
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_discovery_sources_status_type
  ON discovery_sources(permission_status, source_type, enabled);

CREATE INDEX IF NOT EXISTS idx_discovery_sources_last_check
  ON discovery_sources(last_successful_check_at);

CREATE INDEX IF NOT EXISTS idx_discovery_schedules_next_run
  ON discovery_schedules(next_run_at);
