-- 006_discovery_engine_fixtures.sql
--
-- Seed controlled test sources that do NOT depend on live third-party
-- properties. These are the controlled, authorized sample sources described in
-- the acceptance plan. They are disabled by default and must be activated only
-- after a source manager has reviewed permissions.

PRAGMA foreign_keys = ON;

INSERT OR IGNORE INTO discovery_sources (id, name, slug, source_type, owner, url, permission_status, enabled)
VALUES
  ('source-001', 'EHR Discovery Seed — Sample Partner Feed', 'ehr-demo-partner-feed', 'partner_feed', 'Aidomex Group Ltd', 'https://example.com/discovery/partner-feed.xml', 'approved', 0),
  ('source-002', 'EHR Discovery Seed — Sample RSS Feed', 'ehr-demo-rss-feed', 'rss', 'Aidomex Group Ltd', 'https://example.com/discovery/sample-rss.xml', 'approved', 0),
  ('source-003', 'EHR Discovery Seed — Sample Public Listing Extract', 'ehr-demo-public-listings', 'public_website', 'Aidomex Group Ltd', 'https://example.com/discovery/public-listings.html', 'approved', 0);

INSERT OR IGNORE INTO discovery_sources (id, name, slug, source_type, owner, url, permission_status, enabled)
VALUES
  ('source-004', 'EHR Discovery Seed — Failed Source', 'ehr-demo-failed-source', 'public_website', 'Aidomex Group Ltd', 'https://example.com/discovery/failing-endpoint', 'approved', 0);
