-- ---------------------------------------------------------------------------
-- Secure retention: optional automated deletion window. Do not delete
-- production records automatically during this implementation; the table only
-- defines the retention window and therons are kept for audit.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS discovery_retention (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES discovery_sources(id) ON DELETE CASCADE,
  retention_days INTEGER NOT NULL DEFAULT 90,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'cancelled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_discovery_retention_source
  ON discovery_retention(source_id, status);

-- ---------------------------------------------------------------------------
-- Discovery metrics counters (per source and aggregate)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS discovery_metrics (
  source_id TEXT PRIMARY KEY REFERENCES discovery_sources(id) ON DELETE CASCADE,
  records_created INTEGER NOT NULL DEFAULT 0,
  records_approved INTEGER NOT NULL DEFAULT 0,
  records_rejected INTEGER NOT NULL DEFAULT 0,
  records_marked_unavailable INTEGER NOT NULL DEFAULT 0,
  records_removed INTEGER NOT NULL DEFAULT 0,
  duplicates_found INTEGER NOT NULL DEFAULT 0,
  records_sent_to_moderation INTEGER NOT NULL DEFAULT 0,
  records_published INTEGER NOT NULL DEFAULT 0,
  total_checks INTEGER NOT NULL DEFAULT 0,
  total_errors INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_discovery_metrics_source
  ON discovery_metrics(source_id);

-- ---------------------------------------------------------------------------
-- Seed audit roles for later administrators and moderators.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS discovery_roles (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL
    CHECK (role IN ('admin', 'moderator', 'source_manager', 'feed_editor', 'member')),
  display_name TEXT NOT NULL,
  is_system INTEGER NOT NULL DEFAULT 0
    CHECK (is_system IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_discovery_roles_role
  ON discovery_roles(role);

-- ---------------------------------------------------------------------------
-- Seed the source security audit identifiers used by the discovery engine.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS discovery_source_audit (
  source_id TEXT PRIMARY KEY REFERENCES discovery_sources(id) ON DELETE CASCADE,
  audit_provider TEXT NOT NULL DEFAULT 'd1',
  audit_key TEXT,
  audit_last_used_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ---------------------------------------------------------------------------
-- Seed the discovery feed configuration used to project the source records.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS discovery_feed_config (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES discovery_sources(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'discovery_feed',
  "limit" INTEGER NOT NULL DEFAULT 50,
  sort_order TEXT NOT NULL DEFAULT 'identified_at DESC',
  is_active INTEGER NOT NULL DEFAULT 0
    CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_discovery_feed_config_source
  ON discovery_feed_config(source_id, is_active);

-- ---------------------------------------------------------------------------
-- Seed the rate-limiter defaults for a single source worker worker.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS discovery_rate_limits (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES discovery_sources(id) ON DELETE CASCADE,
  scope TEXT NOT NULL,
  limit_per INTEGER NOT NULL DEFAULT 30,
  window_seconds INTEGER NOT NULL DEFAULT 60,
  bucket_key TEXT NOT NULL,
  remaining INTEGER NOT NULL DEFAULT 30,
  reset_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_discovery_rate_limits_source
  ON discovery_rate_limits(source_id, bucket_key);

-- ---------------------------------------------------------------------------
-- Discovery job state and worker orchestration.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS discovery_jobs (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES discovery_sources(id) ON DELETE CASCADE,
  status TEXT NOT NULL
    CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'paused')),
  payload TEXT,
  started_at TEXT,
  finished_at TEXT,
  attempt INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_discovery_jobs_source
  ON discovery_jobs(source_id, created_at);

CREATE INDEX IF NOT EXISTS idx_discovery_jobs_status
  ON discovery_jobs(status, created_at);

-- ---------------------------------------------------------------------------
-- Discovery snapshots: preserve previous versions of each discovery result.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS discovery_snapshots (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES discovery_sources(id) ON DELETE CASCADE,
  result_id TEXT NOT NULL REFERENCES discovery_results(id) ON DELETE CASCADE,
  kind TEXT NOT NULL
    CHECK (kind IN ('created', 'updated', 'checked', 'changed_fields', 'full')),
  payload TEXT NOT NULL,
  snapshotted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_discovery_snapshots_source
  ON discovery_snapshots(source_id, snapshotted_at);

CREATE INDEX IF NOT EXISTS idx_discovery_snapshots_result
  ON discovery_snapshots(result_id, snapshotted_at);

-- ---------------------------------------------------------------------------
-- Feed publication, moderation, takedown and reports.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS feed_publication_events (
  id TEXT PRIMARY KEY,
  result_id TEXT NOT NULL REFERENCES discovery_results(id) ON DELETE CASCADE,
  channel TEXT NOT NULL
    CHECK (channel IN ('discovery_feed', 'map_index', 'categories', 'home_feed', 'admin_queue')),
  status TEXT NOT NULL
    CHECK (status IN ('published', 'queued', 'failed', 'retracted', 'expired')),
  old_status TEXT,
  reason TEXT,
  modified_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_feed_publication_events_result
  ON feed_publication_events(result_id, created_at);

CREATE TABLE IF NOT EXISTS discovery_moderation_events (
  id TEXT PRIMARY KEY,
  result_id TEXT NOT NULL REFERENCES discovery_results(id) ON DELETE CASCADE,
  moderator_id TEXT,
  action TEXT NOT NULL
    CHECK (action IN ('approved', 'rejected', 'marked_unavailable', 'restored', 'marked_missing', 'suppressed')),
  reason TEXT,
  request_ip_hash TEXT,
  user_agent_hash TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_discovery_moderation_events_result
  ON discovery_moderation_events(result_id, created_at);

CREATE TABLE IF NOT EXISTS discovery_reports (
  id TEXT PRIMARY KEY,
  result_id TEXT NOT NULL REFERENCES discovery_results(id) ON DELETE CASCADE,
  reporter_contact TEXT,
  reason TEXT NOT NULL
    CHECK (reason IN ('scam', 'duplicate', 'inaccurate', 'unavailable', 'inappropriate', 'other')),
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  priority TEXT NOT NULL DEFAULT 'medium'
    CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_discovery_reports_result
  ON discovery_reports(result_id, created_at);

CREATE INDEX IF NOT EXISTS idx_discovery_reports_status
  ON discovery_reports(status, created_at);

CREATE TABLE IF NOT EXISTS takedown_requests (
  id TEXT PRIMARY KEY,
  result_id TEXT REFERENCES discovery_results(id) ON DELETE SET NULL,
  source_id TEXT NOT NULL REFERENCES discovery_sources(id) ON DELETE CASCADE,
  requester TEXT NOT NULL,
  request_type TEXT NOT NULL
    CHECK (request_type IN ('rights_withdrawal', 'opt_out', 'contact_data_removal', 'media_removal')),
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'acknowledged', 'processing', 'resolved', 'dismissed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  responded_at TEXT,
  responded_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_takedown_requests_source
  ON takedown_requests(source_id, created_at);

CREATE INDEX IF NOT EXISTS idx_takedown_requests_status
  ON takedown_requests(status, created_at);

-- ---------------------------------------------------------------------------
-- Source state and short-lived caches.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS source_state (
  source_id TEXT PRIMARY KEY REFERENCES discovery_sources(id) ON DELETE CASCADE,
  next_run_at TEXT,
  last_job_id TEXT,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  last_feed_serial TEXT,
  last_feed_check_at TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_source_state_next_run
  ON source_state(next_run_at);