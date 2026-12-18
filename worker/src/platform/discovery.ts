// Discovery engine: runs connectors, normalizes and deduplicates listings,
// tracks freshness, and matches active requirements with deduplicated alerts.

import type { Env } from '../types/env';
import type { Row } from './http';
import { nowIso } from './http';
import { notify, sha256Hex } from './auth';
import {
  locationKey,
  normalizeItem,
  parseConnectorPayload,
  titleSimilarity,
  type ConnectorConfig,
  type ConnectorType,
  type NormalizedProperty,
} from './connectors';
import { MATCH_NOTIFY_THRESHOLD, scoreMatch, type MatchFactor } from './matching';

const MAX_ITEMS_PER_RUN = 500;

export interface RunSummary {
  runId: string;
  connectorId: string;
  status: 'completed' | 'failed';
  itemsFetched: number;
  itemsNormalized: number;
  duplicatesFound: number;
  itemsImported: number;
  itemsUpdated: number;
  itemsRejected: number;
  staleMarked: number;
  error?: string;
}

function emptyToNull(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function fingerprintFor(property: NormalizedProperty): string {
  const title = property.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const location = locationKey(property).replace(/[^a-z0-9]+/g, ' ').trim();
  return `${property.transactionType}|${property.propertyType}|${property.priceAmount ?? 0}|${location}|${title}`;
}

export async function runConnector(
  env: Env,
  connector: Row,
  triggeredBy = 'manual',
): Promise<RunSummary> {
  const runId = crypto.randomUUID();
  const startedAt = nowIso();
  const connectorId = String(connector.id);
  const connectorType = String(connector.connector_type) as ConnectorType;
  let config: ConnectorConfig = {};
  try {
    config = connector.config_json ? JSON.parse(String(connector.config_json)) : {};
  } catch {
    config = {};
  }
  const baseUrl = String(connector.attribution_url ?? '');
  const sourceName = emptyToNull(connector.attribution_name) ?? String(connector.name ?? 'External source');
  const licenseNote = emptyToNull(connector.license_note);

  await env.DB.prepare(
    `INSERT INTO discovery_runs (id, connector_id, started_at, status, triggered_by) VALUES (?, ?, ?, 'running', ?)`,
  )
    .bind(runId, connectorId, startedAt, triggeredBy)
    .run();

  const summary: RunSummary = {
    runId,
    connectorId,
    status: 'completed',
    itemsFetched: 0,
    itemsNormalized: 0,
    duplicatesFound: 0,
    itemsImported: 0,
    itemsUpdated: 0,
    itemsRejected: 0,
    staleMarked: 0,
  };

  try {
    if (!config || typeof config !== 'object') throw new Error('Connector configuration is invalid.');
    const parsed = await parseConnectorPayload(connectorType, config, baseUrl);
    summary.itemsFetched = parsed.fetchedCount;
    const items = parsed.items.slice(0, MAX_ITEMS_PER_RUN);
    if (parsed.items.length > MAX_ITEMS_PER_RUN) {
      summary.itemsRejected += parsed.items.length - MAX_ITEMS_PER_RUN;
    }

    const now = nowIso();
    const seenCanonicalIds = new Set<string>();

    for (const raw of items) {
      const normalizedResult = normalizeItem(
        raw,
        {
          connectorId,
          attributionUrl: emptyToNull(connector.attribution_url),
          sourceName,
          licenseNote,
        },
        config.fieldMap,
      );
      if (normalizedResult.error || !normalizedResult.property) {
        summary.itemsRejected += 1;
        continue;
      }
      const property = normalizedResult.property;
      summary.itemsNormalized += 1;
      const fingerprint = await sha256Hex(fingerprintFor(property));

      const existingByUrl = await env.DB.prepare(
        'SELECT * FROM discovered_properties WHERE connector_id = ? AND source_url = ? LIMIT 1',
      )
        .bind(connectorId, property.sourceUrl)
        .first<Row>();

      // Candidate canonical listing for duplicate detection across sources and agents.
      const price = property.priceAmount ?? 0;
      const loc = locationKey(property);
      let candidate: Row | null = null;
      if (loc) {
        const locParts = loc.split(' ').filter(Boolean);
        const clauses = locParts.map(() => `LOWER(COALESCE(neighbourhood,'') || ' ' || COALESCE(city,'') || ' ' || COALESCE(district,'')) LIKE ?`).join(' OR ');
        const candidates = await env.DB.prepare(
          `SELECT * FROM discovered_properties
           WHERE duplicate_of IS NULL AND transaction_type = ? AND price_amount BETWEEN ? AND ?
             AND (${clauses})
           ORDER BY created_at ASC LIMIT 25`,
        )
          .bind(property.transactionType, Math.floor(price * 0.95), Math.ceil(price * 1.05), ...locParts.map((part) => `%${part}%`))
          .all<Row>();
        for (const row of candidates.results ?? []) {
          if (existingByUrl && row.id === existingByUrl.id) continue;
          if (row.fingerprint === fingerprint || titleSimilarity(String(row.title), property.title) >= 0.6) {
            candidate = row;
            break;
          }
        }
      }
      if (!candidate) {
        const byFingerprint = await env.DB.prepare(
          `SELECT * FROM discovered_properties WHERE duplicate_of IS NULL AND fingerprint = ? LIMIT 1`,
        )
          .bind(fingerprint)
          .first<Row>();
        if (byFingerprint && (!existingByUrl || byFingerprint.id !== existingByUrl.id)) candidate = byFingerprint;
      }

      if (existingByUrl) {
        const existingId = String(existingByUrl.id);
        const wasGone = ['stale', 'removed', 'rejected'].includes(String(existingByUrl.verification_status));
        const nextStatus = existingByUrl.duplicate_of ? String(existingByUrl.verification_status) : wasGone ? 'verification_pending' : String(existingByUrl.verification_status);
        await env.DB.prepare(
          `UPDATE discovered_properties SET
             fingerprint = ?, title = ?, description = ?, transaction_type = ?, property_type = ?, listing_category = ?,
             price_amount = ?, price_period = ?, currency = ?, bedrooms = ?, bathrooms = ?, city = ?, district = ?,
             neighbourhood = ?, latitude = ?, longitude = ?, amenities_json = ?, images_json = ?,
             contact_name = ?, contact_phone = ?, contact_email = ?, agency_name = ?,
             source_name = ?, attribution_url = ?, license_note = ?, raw_json = ?,
             verification_status = ?, last_seen_at = ?, last_checked_at = ?, updated_at = ?
           WHERE id = ?`,
        )
          .bind(
            fingerprint,
            property.title,
            property.description,
            property.transactionType,
            property.propertyType,
            property.listingCategory,
            property.priceAmount,
            property.pricePeriod,
            property.currency,
            property.bedrooms,
            property.bathrooms,
            property.city,
            property.district,
            property.neighbourhood,
            property.latitude,
            property.longitude,
            JSON.stringify(property.amenities),
            JSON.stringify(property.images),
            property.contactName,
            property.contactPhone,
            property.contactEmail,
            property.agencyName,
            sourceName,
            emptyToNull(connector.attribution_url),
            licenseNote,
            JSON.stringify(raw),
            nextStatus,
            now,
            now,
            now,
            existingId,
          )
          .run();
        if (!existingByUrl.duplicate_of) seenCanonicalIds.add(existingId);
        summary.itemsUpdated += 1;
        continue;
      }

      const id = crypto.randomUUID();
      const duplicateOf = candidate ? String(candidate.id) : null;
      const clusterId = candidate ? String(candidate.dedupe_cluster_id ?? candidate.id) : id;
      if (duplicateOf) {
        summary.duplicatesFound += 1;
        await env.DB.prepare(
          `INSERT INTO discovered_properties
             (id, connector_id, source_url, source_name, external_id, fingerprint, dedupe_cluster_id, duplicate_of,
              title, description, transaction_type, property_type, listing_category, price_amount, price_period, currency,
              bedrooms, bathrooms, city, district, neighbourhood, latitude, longitude, amenities_json, images_json,
              contact_name, contact_phone, contact_email, agency_name, attribution_url, license_note, raw_json,
              verification_status, first_seen_at, last_seen_at, last_checked_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'imported', ?, ?, ?, ?, ?)`,
        )
          .bind(
            id,
            connectorId,
            property.sourceUrl,
            sourceName,
            property.externalId,
            fingerprint,
            clusterId,
            duplicateOf,
            property.title,
            property.description,
            property.transactionType,
            property.propertyType,
            property.listingCategory,
            property.priceAmount,
            property.pricePeriod,
            property.currency,
            property.bedrooms,
            property.bathrooms,
            property.city,
            property.district,
            property.neighbourhood,
            property.latitude,
            property.longitude,
            JSON.stringify(property.amenities),
            JSON.stringify(property.images),
            property.contactName,
            property.contactPhone,
            property.contactEmail,
            property.agencyName,
            emptyToNull(connector.attribution_url),
            licenseNote,
            JSON.stringify(raw),
            now,
            now,
            now,
            now,
            now,
          )
          .run();
        summary.itemsImported += 1;
        continue;
      }

      await env.DB.prepare(
        `INSERT INTO discovered_properties
           (id, connector_id, source_url, source_name, external_id, fingerprint, dedupe_cluster_id, duplicate_of,
            title, description, transaction_type, property_type, listing_category, price_amount, price_period, currency,
            bedrooms, bathrooms, city, district, neighbourhood, latitude, longitude, amenities_json, images_json,
            contact_name, contact_phone, contact_email, agency_name, attribution_url, license_note, raw_json,
            verification_status, first_seen_at, last_seen_at, last_checked_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'verification_pending', ?, ?, ?, ?, ?)`,
      )
        .bind(
          id,
          connectorId,
          property.sourceUrl,
          sourceName,
          property.externalId,
          fingerprint,
          clusterId,
          property.title,
          property.description,
          property.transactionType,
          property.propertyType,
          property.listingCategory,
          property.priceAmount,
          property.pricePeriod,
          property.currency,
          property.bedrooms,
          property.bathrooms,
          property.city,
          property.district,
          property.neighbourhood,
          property.latitude,
          property.longitude,
          JSON.stringify(property.amenities),
          JSON.stringify(property.images),
          property.contactName,
          property.contactPhone,
          property.contactEmail,
          property.agencyName,
          emptyToNull(connector.attribution_url),
          licenseNote,
          JSON.stringify(raw),
          now,
          now,
          now,
          now,
          now,
        )
        .run();
      seenCanonicalIds.add(id);
      summary.itemsImported += 1;
    }

    // Freshness: canonical items from this connector that were not seen in this run
    // become stale but are kept for audit and can return on a later run.
    const seen = [...seenCanonicalIds];
    const notSeenClause = seen.length > 0 ? `AND id NOT IN (${seen.map(() => '?').join(',')})` : '';
    const staleResult = await env.DB.prepare(
      `UPDATE discovered_properties
       SET verification_status = 'stale', updated_at = ?
       WHERE connector_id = ? AND duplicate_of IS NULL
         AND verification_status IN ('imported','verification_pending','verified','available')
         ${notSeenClause}`,
    )
      .bind(now, connectorId, ...seen)
      .run();
    summary.staleMarked = Number(staleResult.meta?.changes ?? 0);

    await env.DB.prepare(
      `UPDATE discovery_connectors SET last_run_at = ?, last_status = 'completed', last_error = NULL, updated_at = ? WHERE id = ?`,
    )
      .bind(now, now, connectorId)
      .run();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Connector run failed.';
    summary.status = 'failed';
    summary.error = message;
    await env.DB.prepare(
      `UPDATE discovery_connectors SET last_run_at = ?, last_status = 'failed', last_error = ?, updated_at = ? WHERE id = ?`,
    )
      .bind(nowIso(), message.slice(0, 500), nowIso(), connectorId)
      .run();
  }

  await env.DB.prepare(
    `UPDATE discovery_runs SET finished_at = ?, status = ?, items_fetched = ?, items_normalized = ?,
       duplicates_found = ?, items_imported = ?, items_updated = ?, items_rejected = ?, stale_marked = ?, error = ?
     WHERE id = ?`,
  )
    .bind(
      nowIso(),
      summary.status,
      summary.itemsFetched,
      summary.itemsNormalized,
      summary.duplicatesFound,
      summary.itemsImported,
      summary.itemsUpdated,
      summary.itemsRejected,
      summary.staleMarked,
      summary.error ?? null,
      runId,
    )
    .run();

  // Match newly imported/updated inventory against active requirements.
  if (summary.status === 'completed' && summary.itemsNormalized > 0) {
    await runMatchingForAllActive(env);
  }

  return summary;
}

export interface MatchingSummary {
  requirementsChecked: number;
  matchesCreated: number;
  notificationsSent: number;
}

function parseExplanation(value: unknown): MatchFactor[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(String(value));
    return Array.isArray(parsed) ? (parsed as MatchFactor[]) : [];
  } catch {
    return [];
  }
}

function buildMatchNotification(requirement: Row, property: Row, score: number): { title: string; body: string } {
  const verified = ['verified', 'available'].includes(String(property.verification_status));
  const price = property.price_amount ? `UGX ${Number(property.price_amount).toLocaleString('en-US')}` : 'price not listed';
  const location = [property.neighbourhood, property.city, property.district].filter(Boolean).join(', ') || 'location not listed';
  const label = verified ? 'Erikot verified.' : 'Unverified external listing.';
  const title = `New match (${score}%): ${String(property.title).slice(0, 80)}`;
  const body = `Your requirement "${String(requirement.title || requirement.transaction_type)}" matched a property in ${location} for ${price}. ${label} Source: ${String(property.source_name || 'external source')}. Open your matches to view details and contact options.`;
  return { title: title.slice(0, 150), body: body.slice(0, 1000) };
}

export async function runMatchingForRequirement(env: Env, requirement: Row): Promise<MatchingSummary> {
  const summary: MatchingSummary = { requirementsChecked: 1, matchesCreated: 0, notificationsSent: 0 };
  if (String(requirement.status) !== 'active') return summary;

  const candidates = await env.DB.prepare(
    `SELECT * FROM discovered_properties
     WHERE duplicate_of IS NULL
       AND verification_status IN ('imported','verification_pending','verified','available')
       AND transaction_type = ?
     ORDER BY last_seen_at DESC LIMIT 500`,
  )
    .bind(requirement.transaction_type)
    .all<Row>();

  const now = nowIso();
  for (const property of candidates.results ?? []) {
    const result = scoreMatch(
      {
        transaction_type: String(requirement.transaction_type),
        property_type: requirement.property_type ?? null,
        listing_category: requirement.listing_category ?? null,
        location: requirement.location ?? null,
        min_budget: requirement.min_budget ?? null,
        max_budget: requirement.max_budget ?? null,
        min_bedrooms: requirement.min_bedrooms ?? null,
        max_bedrooms: requirement.max_bedrooms ?? null,
        min_bathrooms: requirement.min_bathrooms ?? null,
        amenities_json: requirement.amenities_json ?? null,
      },
      {
        transaction_type: String(property.transaction_type),
        property_type: String(property.property_type),
        listing_category: String(property.listing_category),
        price_amount: property.price_amount ?? null,
        bedrooms: property.bedrooms ?? null,
        bathrooms: property.bathrooms ?? null,
        city: property.city ?? null,
        district: property.district ?? null,
        neighbourhood: property.neighbourhood ?? null,
        title: String(property.title),
        description: property.description ?? null,
        amenities_json: property.amenities_json ?? null,
        verification_status: String(property.verification_status),
        last_seen_at: String(property.last_seen_at),
      },
    );
    if (!result.eligible) continue;

    const existing = await env.DB.prepare(
      `SELECT * FROM demand_matches WHERE requirement_id = ? AND discovered_property_id = ? LIMIT 1`,
    )
      .bind(requirement.id, property.id)
      .first<Row>();

    if (!existing) {
      const matchId = crypto.randomUUID();
      const shouldNotify = result.score >= MATCH_NOTIFY_THRESHOLD;
      await env.DB.prepare(
        `INSERT INTO demand_matches
           (id, requirement_id, discovered_property_id, user_id, score, explanation_json, status, notified_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          matchId,
          requirement.id,
          property.id,
          requirement.user_id,
          result.score,
          JSON.stringify(result.explanation),
          shouldNotify ? 'notified' : 'new',
          shouldNotify ? now : null,
          now,
          now,
        )
        .run();
      summary.matchesCreated += 1;
      if (shouldNotify) {
        const notification = buildMatchNotification(requirement, property, result.score);
        await notify(env, {
          userId: String(requirement.user_id),
          template: 'demand.match',
          title: notification.title,
          body: notification.body,
          data: { requirementId: requirement.id, matchId, discoveredPropertyId: property.id, score: result.score },
        });
        summary.notificationsSent += 1;
      }
    } else {
      const nextExplanation = JSON.stringify(result.explanation);
      const previous = parseExplanation(existing.explanation_json);
      const changed = Number(existing.score) !== result.score || JSON.stringify(previous) !== nextExplanation;
      if (changed && ['new', 'notified', 'viewed'].includes(String(existing.status))) {
        await env.DB.prepare(
          `UPDATE demand_matches SET score = ?, explanation_json = ?, updated_at = ? WHERE id = ?`,
        )
          .bind(result.score, nextExplanation, now, existing.id)
          .run();
      }
      // A match that is new (below threshold earlier) can be notified once when it crosses the threshold.
      if (String(existing.status) === 'new' && result.score >= MATCH_NOTIFY_THRESHOLD && !existing.notified_at) {
        await env.DB.prepare(
          `UPDATE demand_matches SET status = 'notified', notified_at = ?, updated_at = ? WHERE id = ?`,
        )
          .bind(now, now, existing.id)
          .run();
        const notification = buildMatchNotification(requirement, property, result.score);
        await notify(env, {
          userId: String(requirement.user_id),
          template: 'demand.match',
          title: notification.title,
          body: notification.body,
          data: { requirementId: requirement.id, matchId: existing.id, discoveredPropertyId: property.id, score: result.score },
        });
        summary.notificationsSent += 1;
      }
    }
  }
  return summary;
}

export async function runMatchingForAllActive(env: Env): Promise<MatchingSummary> {
  const requirements = await env.DB.prepare(`SELECT * FROM search_requirements WHERE status = 'active' LIMIT 500`).all<Row>();
  const total: MatchingSummary = { requirementsChecked: 0, matchesCreated: 0, notificationsSent: 0 };
  for (const requirement of requirements.results ?? []) {
    const result = await runMatchingForRequirement(env, requirement);
    total.requirementsChecked += 1;
    total.matchesCreated += result.matchesCreated;
    total.notificationsSent += result.notificationsSent;
  }
  return total;
}
