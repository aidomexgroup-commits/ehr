-- 002_seed_categories_and_locations.sql
-- Seed property categories and Uganda administrative/locality hierarchy.
-- Keep this data-driven; do not hard-code location lists in the React bundle.

-- Property categories
INSERT OR IGNORE INTO property_categories (id, name, slug, is_active, sort_order) VALUES
  ('single-room', 'Single room', 'single-room', 1, 10),
  ('double-room', 'Double room', 'double-room', 1, 20),
  ('shared-accommodation', 'Shared accommodation', 'shared-accommodation', 1, 30),
  ('self-contained', 'Self-contained room', 'self-contained', 1, 40),
  ('bedsitter', 'Bedsitter', 'bedsitter', 1, 50),
  ('studio', 'Studio', 'studio', 1, 60),
  ('apartment', 'Apartment / flat', 'apartment', 1, 70),
  ('guest-house', 'Guest house', 'guest-house', 1, 80),
  ('family-house', 'Family house', 'family-house', 1, 90),
  ('lodge', 'Lodge', 'lodge', 1, 100),
  ('short-stay', 'Airbnb / short-stay accommodation', 'short-stay', 1, 110),
  ('premium', 'Premium / luxury accommodation', 'premium', 1, 120);

-- Facilities vocabulary
INSERT OR IGNORE INTO facilities (id, name, slug, is_active) VALUES
  ('water', 'Water', 'water', 1),
  ('electricity', 'Electricity', 'electricity', 1),
  ('security', 'Security', 'security', 1),
  ('parking', 'Parking', 'parking', 1),
  ('furniture', 'Furnished', 'furniture', 1),
  ('laundry', 'Laundry', 'laundry', 1),
  ('internet', 'Internet', 'internet', 1),
  ('cooking', 'Cooking space', 'cooking', 1),
  ('storage', 'Storage', 'storage', 1);

-- Uganda regions (mobile-first hierarchy; adjust names/slugs as needed)
INSERT OR IGNORE INTO locations (id, parent_id, location_type, name, slug, is_active) VALUES
  ('region-central', NULL, 'region', 'Central Uganda', 'central', 1),
  ('region-eastern', NULL, 'region', 'Eastern Uganda', 'eastern', 1),
  ('region-western', NULL, 'region', 'Western Uganda', 'western', 1),
  ('region-northern', NULL, 'region', 'Northern Uganda', 'northern', 1);

-- Central districts
INSERT OR IGNORE INTO locations (id, parent_id, location_type, name, slug, is_active) VALUES
  ('district-wakiso', 'region-central', 'district', 'Wakiso', 'wakiso', 1),
  ('district-kampala', 'region-central', 'district', 'Kampala', 'kampala', 1),
  ('district-mukono', 'region-central', 'district', 'Mukono', 'mukono', 1),
  ('district-mbarara', 'region-central', 'district', 'Mbarara', 'mbarara', 1),
  ('district-ibuye', 'region-central', 'district', 'Ibuye', 'ibuye', 1);

-- Kampala city/neighbourhoods
INSERT OR IGNORE INTO locations (id, parent_id, location_type, name, slug, is_active) VALUES
  ('city-kampala', 'district-kampala', 'city', 'Kampala', 'kampala-city', 1),
  ('town-kireka', 'district-wakiso', 'town', 'Kireka', 'kireka', 1),
  ('town-bwaise', 'district-wakiso', 'town', 'Bwaise', 'bwaise', 1),
  ('town-mpererwe', 'district-wakiso', 'town', 'Mpererwe', 'mpererwe', 1),
  ('town-lungujja', 'district-wakiso', 'town', 'Lungujja', 'lungujja', 1),
  ('neighbourhood-kisenyi', 'city-kampala', 'neighbourhood', 'Kisenyi', 'kisenyi', 1),
  ('neighbourhood-nakawa', 'city-kampala', 'neighbourhood', 'Nakawa', 'nakawa', 1),
  ('neighbourhood-makindye', 'city-kampala', 'neighbourhood', 'Makindye', 'makindye', 1),
  ('neighbourhood-luggapere', 'city-kampala', 'neighbourhood', 'Lugga Pere', 'lugga-pere', 1);

-- Mukono localities
INSERT OR IGNORE INTO locations (id, parent_id, location_type, name, slug, is_active) VALUES
  ('city-seeta', 'district-mukono', 'town', 'Seeta', 'seeta', 1),
  ('town-najja', 'district-mukono', 'town', 'Najja', 'najja', 1),
  ('neighbourhood-naggalama', 'district-mukono', 'neighbourhood', 'Naggalama', 'naggalama', 1);

-- Wakiso localities
INSERT OR IGNORE INTO locations (id, parent_id, location_type, name, slug, is_active) VALUES
  ('town-luwero', 'district-wakiso', 'town', 'Luwero', 'luwero', 1),
  ('town-nansana', 'district-wakiso', 'town', 'Nansana', 'nansana', 1),
  ('town-luwero-kasana', 'district-wakiso', 'neighbourhood', 'Kasana', 'kasana', 1);
