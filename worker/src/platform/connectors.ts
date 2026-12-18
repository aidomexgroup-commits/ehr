// Connector framework for active property discovery.
// Supports authorized JSON APIs, XML feeds, RSS feeds, CSV, Excel (.xlsx),
// permitted public pages (JSON-LD) and direct/manual submissions.
// No source is fetched unless an administrator configures it with confirmed
// permission; this module never bypasses authentication or robots restrictions.

export type ConnectorType = 'xml_feed' | 'rss' | 'json_api' | 'csv' | 'excel' | 'web_page' | 'manual';

export interface ConnectorConfig {
  url?: string;
  text?: string;
  items?: unknown[];
  headers?: Record<string, string>;
  fieldMap?: Record<string, string>;
  [key: string]: unknown;
}

export interface NormalizedProperty {
  externalId: string | null;
  sourceUrl: string;
  title: string;
  description: string | null;
  transactionType: 'rent' | 'sale' | 'lease' | 'short_stay';
  propertyType: string;
  listingCategory: 'residential' | 'commercial' | 'land';
  priceAmount: number | null;
  pricePeriod: string | null;
  currency: string;
  bedrooms: number | null;
  bathrooms: number | null;
  city: string | null;
  district: string | null;
  neighbourhood: string | null;
  latitude: number | null;
  longitude: number | null;
  amenities: string[];
  images: string[];
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  agencyName: string | null;
  raw: unknown;
}

export interface ParseResult {
  items: Record<string, unknown>[];
  fetchedCount: number;
}

const MAX_FETCH_BYTES = 5 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15_000;

// ---------------------------------------------------------------------------
// Fetch safety
// ---------------------------------------------------------------------------

export function validateSourceUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return 'The source URL is not valid.';
  }
  if (url.protocol !== 'https:') return 'Only HTTPS source URLs are allowed.';
  const host = url.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^\d+\.\d+\.\d+\.\d+$/.test(host) ||
    host.startsWith('[') ||
    host === '::1'
  ) {
    return 'Private and local network addresses are not allowed.';
  }
  if (url.username || url.password) return 'Credentials must not be placed in the source URL.';
  return null;
}

async function fetchText(url: string, headers?: Record<string, string>): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'application/json, application/xml, text/xml, application/rss+xml, text/csv, text/html;q=0.9, */*;q=0.5',
        'User-Agent': 'ErikotPropertiesDiscovery/1.0 (+https://erikot.site)',
        ...(headers ?? {}),
      },
    });
    if (!response.ok) throw new Error(`Source returned HTTP ${response.status}.`);
    const text = await response.text();
    if (text.length > MAX_FETCH_BYTES) throw new Error('Source response is larger than the 5 MB limit.');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBytes(url: string, headers?: Record<string, string>): Promise<Uint8Array> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'ErikotPropertiesDiscovery/1.0 (+https://erikot.site)', ...(headers ?? {}) },
    });
    if (!response.ok) throw new Error(`Source returned HTTP ${response.status}.`);
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_FETCH_BYTES) throw new Error('Source response is larger than the 5 MB limit.');
    return new Uint8Array(buffer);
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Text parsing helpers
// ---------------------------------------------------------------------------

export function decodeEntities(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&amp;/g, '&');
}

export function stripHtml(value: string): string {
  return decodeEntities(value)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tagContent(xml: string, names: string[]): string | null {
  for (const name of names) {
    const match = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i'));
    if (match) {
      const text = stripHtml(match[1]);
      if (text) return text;
    }
  }
  return null;
}

function tagAttribute(xml: string, tagNames: string[], attribute: string): string | null {
  for (const name of tagNames) {
    const match = xml.match(new RegExp(`<${name}\\b[^>]*\\b${attribute}\\s*=\\s*["']([^"']+)["']`, 'i'));
    if (match) return decodeEntities(match[1]);
  }
  return null;
}

function allTags(xml: string, names: string[]): string[] {
  const out: string[] = [];
  for (const name of names) {
    const regex = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'gi');
    let match: RegExpExecArray | null;
    while ((match = regex.exec(xml))) {
      const value = decodeEntities(match[1]).trim();
      if (value && !/^</.test(value)) out.push(value);
    }
  }
  return out;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const input = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i += 1;
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim() !== '')) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== '')) rows.push(row);
  }
  return rows;
}

function rowsToObjects(rows: string[][]): Record<string, unknown>[] {
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
  const out: Record<string, unknown>[] = [];
  for (let r = 1; r < rows.length; r += 1) {
    const record: Record<string, unknown> = {};
    let hasValue = false;
    for (let c = 0; c < headers.length; c += 1) {
      if (!headers[c]) continue;
      const value = (rows[r][c] ?? '').trim();
      if (value !== '') hasValue = true;
      record[headers[c]] = value;
    }
    if (hasValue) out.push(record);
  }
  return out;
}

/** XML feed parser: reads repeated record elements and converts leaf tags to fields. */
export function parseXmlFeed(xml: string): Record<string, unknown>[] {
  const blocks: string[] = [];
  for (const name of ['property', 'listing', 'item', 'entry', 'result', 'advert']) {
    const regex = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'gi');
    let match: RegExpExecArray | null;
    while ((match = regex.exec(xml))) blocks.push(match[0]);
    if (blocks.length > 0) break;
  }
  return blocks.map((block) => {
    const record: Record<string, unknown> = {};
    const leafRegex = /<([a-zA-Z][\w:-]*)(?:\s[^>]*)?>([^<]*(?:<!\[CDATA\[[\s\S]*?\]\]>[^<]*)*)<\/\1>/g;
    let match: RegExpExecArray | null;
    while ((match = leafRegex.exec(block))) {
      const key = match[1].toLowerCase().replace(/^.*:/, '');
      const value = stripHtml(match[2]);
      if (value && !(key in record)) record[key] = value;
    }
    const images = [...allTags(block, ['image', 'imageurl', 'photo', 'img'])];
    if (images.length > 0 && !record.images) record.images = images;
    const link = tagAttribute(block, ['link', 'enclosure'], 'href') ?? tagAttribute(block, ['link', 'guid'], 'url');
    if (link && !record.link) record.link = link;
    return record;
  });
}

function flattenJson(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object' && !Array.isArray(item));
  }
  if (!payload || typeof payload !== 'object') return [];
  const obj = payload as Record<string, unknown>;
  for (const key of ['properties', 'listings', 'items', 'results', 'data', 'records']) {
    if (key in obj) {
      const nested = flattenJson(obj[key]);
      if (nested.length > 0) return nested;
    }
  }
  return [];
}

function flattenLd(node: unknown, out: Record<string, unknown>[], baseUrl: string): void {
  if (Array.isArray(node)) {
    for (const item of node) flattenLd(item, out, baseUrl);
    return;
  }
  if (!node || typeof node !== 'object') return;
  const obj = node as Record<string, unknown>;
  if ('@graph' in obj) flattenLd(obj['@graph'], out, baseUrl);
  const type = String(obj['@type'] ?? '').toLowerCase();
  const isListing = /(realestatelisting|residence|apartment|house|singlefamilyresidence|product|offer|place|accommodation)/.test(type);
  if (isListing) {
    const record: Record<string, unknown> = { ...obj };
    if (typeof obj.url === 'string' && obj.url.startsWith('/')) record.url = baseUrl.replace(/\/$/, '') + obj.url;
    const offers = Array.isArray(obj.offers) ? obj.offers[0] : obj.offers;
    if (offers && typeof offers === 'object') {
      const offer = offers as Record<string, unknown>;
      if (offer.price !== undefined) record.price = offer.price;
      if (offer.priceCurrency !== undefined) record.currency = offer.priceCurrency;
      if (typeof offer.url === 'string') record.url = record.url ?? offer.url;
    }
    out.push(record);
  }
  for (const key of Object.keys(obj)) {
    if (key === 'offers' || key === '@context') continue;
    const value = obj[key];
    if (value && typeof value === 'object') flattenLd(value, out, baseUrl);
  }
}

export function parsePublicPage(html: string, baseUrl: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const regex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html))) {
    try {
      flattenLd(JSON.parse(match[1].trim()), out, baseUrl);
    } catch {
      // Ignore malformed JSON-LD blocks from third-party pages.
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Minimal XLSX reader (zip + deflate-raw via DecompressionStream)
// ---------------------------------------------------------------------------

function u16(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}
function u32(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
}

async function inflateRaw(data: Uint8Array): Promise<string> {
  if (typeof DecompressionStream === 'undefined') throw new Error('This runtime cannot decompress Excel files.');
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const stream = new Blob([copy.buffer]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(stream).text();
}

async function readZipEntries(bytes: Uint8Array, wanted: string[]): Promise<Record<string, Uint8Array>> {
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i -= 1) {
    if (u32(bytes, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('The Excel file is not a valid .xlsx archive.');
  const total = u16(bytes, eocd + 10);
  let offset = u32(bytes, eocd + 16);
  const result: Record<string, Uint8Array> = {};
  const decoder = new TextDecoder();
  for (let i = 0; i < total; i += 1) {
    if (u32(bytes, offset) !== 0x02014b50) break;
    const method = u16(bytes, offset + 10);
    const compressedSize = u32(bytes, offset + 20);
    const nameLen = u16(bytes, offset + 28);
    const extraLen = u16(bytes, offset + 30);
    const commentLen = u16(bytes, offset + 32);
    const localOffset = u32(bytes, offset + 42);
    const name = decoder.decode(bytes.slice(offset + 46, offset + 46 + nameLen));
    offset += 46 + nameLen + extraLen + commentLen;
    if (!wanted.includes(name)) continue;
    if (u32(bytes, localOffset) !== 0x04034b50) continue;
    const localNameLen = u16(bytes, localOffset + 26);
    const localExtraLen = u16(bytes, localOffset + 28);
    const start = localOffset + 30 + localNameLen + localExtraLen;
    const data = bytes.slice(start, start + compressedSize);
    if (method === 0) {
      result[name] = data;
    } else if (method === 8) {
      result[name] = new TextEncoder().encode(await inflateRaw(data));
    }
  }
  return result;
}

function columnIndex(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, '').toUpperCase();
  let index = 0;
  for (const ch of letters) index = index * 26 + (ch.charCodeAt(0) - 64);
  return Math.max(0, index - 1);
}

export async function parseXlsx(bytes: Uint8Array): Promise<Record<string, unknown>[]> {
  const entries = await readZipEntries(bytes, ['xl/sharedStrings.xml', 'xl/worksheets/sheet1.xml']);
  const decoder = new TextDecoder();
  const shared: string[] = [];
  if (entries['xl/sharedStrings.xml']) {
    const xml = decoder.decode(entries['xl/sharedStrings.xml']);
    const items = xml.match(/<si>[\s\S]*?<\/si>/g) ?? [];
    for (const si of items) {
      const texts = [...si.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decodeEntities(m[1]));
      shared.push(texts.join(''));
    }
  }
  const sheet = entries['xl/worksheets/sheet1.xml'];
  if (!sheet) throw new Error('The Excel workbook has no first worksheet.');
  const sheetXml = decoder.decode(sheet);
  const rows: string[][] = [];
  const rowMatches = sheetXml.match(/<row[^>]*>[\s\S]*?<\/row>/g) ?? [];
  for (const rowXml of rowMatches) {
    const cells: string[] = [];
    const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cell: RegExpExecArray | null;
    while (true) {
      cell = cellRegex.exec(rowXml);
      if (!cell) break;
      const attrs = cell[1] ?? '';
      const inner = cell[2] ?? '';
      const refMatch = attrs.match(/\br="([A-Z]+\d+)"/i);
      const col = refMatch ? columnIndex(refMatch[1]) : cells.length;
      const type = attrs.match(/\bt="([^"]+)"/)?.[1] ?? '';
      let value = '';
      if (type === 's') {
        const index = Number(decodeEntities(inner.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? ''));
        value = shared[index] ?? '';
      } else if (type === 'inlineStr') {
        value = [...inner.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decodeEntities(m[1])).join('');
      } else {
        value = decodeEntities(inner.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? '');
      }
      while (cells.length < col) cells.push('');
      cells[col] = value;
    }
    if (cells.some((c) => c.trim() !== '')) rows.push(cells);
  }
  return rowsToObjects(rows);
}

// ---------------------------------------------------------------------------
// Connector parsing entry point
// ---------------------------------------------------------------------------

export async function parseConnectorPayload(
  connectorType: ConnectorType,
  config: ConnectorConfig,
  baseUrl: string,
): Promise<ParseResult> {
  let rawItems: Record<string, unknown>[] = [];
  let fetched = 0;

  if (connectorType === 'manual') {
    const items = Array.isArray(config.items) ? config.items : [];
    rawItems = items.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object' && !Array.isArray(item));
    fetched = rawItems.length;
    return { items: rawItems, fetchedCount: fetched };
  }

  if (connectorType === 'excel') {
    let bytes: Uint8Array;
    if (typeof config.text === 'string' && config.text.trim()) {
      bytes = new TextEncoder().encode(config.text);
    } else {
      const validation = validateSourceUrl(String(config.url ?? ''));
      if (validation) throw new Error(validation);
      bytes = await fetchBytes(String(config.url), config.headers);
    }
    // A pasted CSV/TSV export from Excel is accepted as well as real .xlsx files.
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
      rawItems = await parseXlsx(bytes);
    } else {
      const text = new TextDecoder().decode(bytes);
      rawItems = rowsToObjects(parseCsv(text.includes('\t') && !text.includes(',') ? text.replace(/\t/g, ',') : text));
    }
    return { items: rawItems, fetchedCount: rawItems.length };
  }

  let text: string;
  if (typeof config.text === 'string' && config.text.trim()) {
    text = config.text;
  } else {
    const validation = validateSourceUrl(String(config.url ?? ''));
    if (validation) throw new Error(validation);
    text = await fetchText(String(config.url), config.headers);
  }

  if (connectorType === 'json_api') {
    rawItems = flattenJson(JSON.parse(text));
  } else if (connectorType === 'csv') {
    rawItems = rowsToObjects(parseCsv(text));
  } else if (connectorType === 'xml_feed') {
    rawItems = parseXmlFeed(text);
  } else if (connectorType === 'rss') {
    const blocks = text.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
    rawItems = blocks.map((block) => {
      const title = tagContent(block, ['title']) ?? '';
      const description = tagContent(block, ['description', 'content:encoded', 'summary']) ?? '';
      const link = tagContent(block, ['link', 'guid']) ?? '';
      return { title, description, link, pubDate: tagContent(block, ['pubdate', 'updated']) };
    });
  } else if (connectorType === 'web_page') {
    rawItems = parsePublicPage(text, baseUrl);
  }
  fetched = rawItems.length;
  return { items: rawItems, fetchedCount: fetched };
}

// ---------------------------------------------------------------------------
// Normalization
// ---------------------------------------------------------------------------

function fieldLookup(record: Record<string, unknown>, names: string[]): unknown {
  const normalized = new Map<string, unknown>();
  for (const [key, value] of Object.entries(record)) {
    normalized.set(key.toLowerCase().replace(/[^a-z0-9]+/g, ''), value);
  }
  for (const name of names) {
    const key = name.toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (normalized.has(key) && normalized.get(key) !== '' && normalized.get(key) !== null && normalized.get(key) !== undefined) {
      return normalized.get(key);
    }
  }
  return undefined;
}

function asText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') {
    const clean = stripHtml(value);
    return clean || null;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    for (const key of ['name', 'title', 'text', 'value', 'url', '@id']) {
      if (typeof obj[key] === 'string' && obj[key]) return stripHtml(String(obj[key]));
    }
  }
  return null;
}

function asNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    for (const key of ['price', 'amount', 'value']) {
      if (key in obj) return asNumber(obj[key]);
    }
    return null;
  }
  const textValue = String(value).replace(/,/g, '');
  const match = textValue.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function asArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap((entry) => asArray(entry));
  if (value === null || value === undefined) return [];
  if (typeof value === 'object') {
    const url = asText(value);
    return url ? [url] : [];
  }
  const textValue = String(value).trim();
  if (!textValue) return [];
  if (textValue.startsWith('[')) {
    try {
      return asArray(JSON.parse(textValue));
    } catch {
      // Fall through to comma splitting.
    }
  }
  return textValue
    .split(/[|,;\n]/)
    .map((entry) => decodeEntities(entry).trim())
    .filter(Boolean);
}

function normalizePropertyType(raw: string | null): string {
  const value = (raw ?? '').toLowerCase();
  if (!value) return 'apartment';
  if (/land|plot|acre/.test(value)) return 'land';
  if (/warehouse|godown/.test(value)) return 'warehouse';
  if (/shop|retail|commercial/.test(value)) return 'shop';
  if (/office/.test(value)) return 'office';
  if (/studio|bedsitter|single room/.test(value)) return 'studio';
  if (/villa|mansion/.test(value)) return 'villa';
  if (/bungalow/.test(value)) return 'bungalow';
  if (/house|home|terrace|town/.test(value)) return 'house';
  if (/room/.test(value)) return 'room';
  if (/apartment|flat|condo/.test(value)) return 'apartment';
  return value.replace(/[^a-z0-9_ -]/g, '').trim().slice(0, 40) || 'apartment';
}

function normalizeTransactionType(raw: string | null, propertyType: string, pricePeriod: string | null, title: string): 'rent' | 'sale' | 'lease' | 'short_stay' {
  const value = `${raw ?? ''} ${title}`.toLowerCase();
  if (/airbnb|short[- ]?stay|holiday|serviced|nightly|per night|\/day|\/night/.test(value) || pricePeriod === 'day' || pricePeriod === 'night') {
    return 'short_stay';
  }
  if (/sale|sell|buy|for sale/.test(value)) return 'sale';
  if (/lease|commercial lease/.test(value)) return propertyType === 'shop' || propertyType === 'office' || propertyType === 'warehouse' ? 'lease' : 'rent';
  return 'rent';
}

function normalizePeriod(raw: string | null): string | null {
  if (!raw) return null;
  const value = raw.toLowerCase();
  if (/night|day|daily/.test(value)) return 'day';
  if (/week/.test(value)) return 'week';
  if (/month/.test(value)) return 'month';
  if (/year|annual/.test(value)) return 'year';
  return null;
}

function locationTextFromAddress(value: unknown, record: Record<string, unknown>): { city: string | null; district: string | null; neighbourhood: string | null } {
  const obj = value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  const city = asText(obj?.addressLocality ?? obj?.city) ?? asText(fieldLookup(record, ['city', 'town', 'town_name']));
  const district = asText(obj?.addressRegion ?? obj?.district) ?? asText(fieldLookup(record, ['district', 'region', 'state']));
  const neighbourhood = asText(obj?.addressNeighborhood ?? obj?.neighbourhood ?? obj?.area) ?? asText(fieldLookup(record, ['neighbourhood', 'neighborhood', 'area', 'zone']));
  const street = asText(obj?.streetAddress) ?? asText(fieldLookup(record, ['address', 'street', 'location', 'address_line']));
  if (!neighbourhood && street) {
    const segments = street.split(',').map((part) => part.trim()).filter(Boolean);
    if (segments.length > 1) return { city: city ?? segments[segments.length - 1], district: district ?? segments[segments.length - 2], neighbourhood: segments[0] };
    return { city, district, neighbourhood: street };
  }
  return { city, district, neighbourhood };
}

export function normalizeItem(
  record: Record<string, unknown>,
  meta: { connectorId: string; attributionUrl: string | null; sourceName: string | null; licenseNote: string | null },
  fieldMap?: Record<string, string>,
): { property?: NormalizedProperty; error?: string } {
  const mapped: Record<string, unknown> = { ...record };
  if (fieldMap) {
    for (const [target, source] of Object.entries(fieldMap)) {
      const value = fieldLookup(record, [source]);
      if (value !== undefined) mapped[target] = value;
    }
  }

  const title = asText(fieldLookup(mapped, ['title', 'name', 'headline', 'property_title', 'listing_title'])) ?? '';
  if (!title) return { error: 'Missing property title.' };

  const description = asText(fieldLookup(mapped, ['description', 'summary', 'details', 'body', 'content']));
  const explicitTransaction = asText(fieldLookup(mapped, ['transaction_type', 'transaction', 'listing_type', 'purpose', 'category', 'offer_type', 'type']));
  const rawPrice = asNumber(fieldLookup(mapped, ['price_amount', 'price', 'rent_amount', 'rent', 'amount', 'monthly_rent', 'nightly_rate', 'sale_price', 'cost']));
  const priceTextFromDescription = description ? asNumber(description.match(/(?:UGX|USh|Shs|USD|\$)\s*([\d,]+)/i)?.[1]) : null;
  const priceAmount = rawPrice !== null && rawPrice > 0 ? Math.round(rawPrice) : priceTextFromDescription;
  if (priceAmount === null || priceAmount <= 0) return { error: 'Missing or invalid price.' };

  const rawType = asText(fieldLookup(mapped, ['property_type', 'type', 'propertyType', 'category', 'room_type']));
  const propertyType = normalizePropertyType(rawType);
  const period = normalizePeriod(asText(fieldLookup(mapped, ['price_period', 'period', 'rent_period', 'frequency', 'billing_period'])));
  const transactionType = normalizeTransactionType(explicitTransaction, propertyType, period, `${title} ${description ?? ''}`);
  const pricePeriod = period ?? (transactionType === 'sale' ? 'sale' : transactionType === 'short_stay' ? 'day' : 'month');
  const listingCategory: 'residential' | 'commercial' | 'land' =
    propertyType === 'land' ? 'land' : ['shop', 'office', 'warehouse'].includes(propertyType) ? 'commercial' : 'residential';

  const loc = locationTextFromAddress(fieldLookup(mapped, ['address', 'location', 'addressLocality']), mapped);
  const rawSourceUrl = asText(fieldLookup(mapped, ['source_url', 'url', 'link', 'listing_url', 'permalink', 'detail_url']));
  const externalId = asText(fieldLookup(mapped, ['external_id', 'id', 'listing_id', 'reference', 'ref', 'sku']));
  const sourceUrl = rawSourceUrl ?? (meta.attributionUrl ? `${meta.attributionUrl.replace(/\/$/, '')}#${encodeURIComponent(externalId ?? title)}` : `manual://${meta.connectorId}/${encodeURIComponent(externalId ?? title)}`);

  const images = asArray(fieldLookup(mapped, ['images', 'image', 'photos', 'photo', 'image_url', 'imageurl', 'picture', 'media']));
  const amenities = asArray(fieldLookup(mapped, ['amenities', 'features', 'facilities', 'amenity']))
    .map((a) => a.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim())
    .filter(Boolean);

  return {
    property: {
      externalId,
      sourceUrl: sourceUrl.slice(0, 1000),
      title: title.slice(0, 200),
      description: description ? description.slice(0, 4000) : null,
      transactionType,
      propertyType,
      listingCategory,
      priceAmount,
      pricePeriod,
      currency: (asText(fieldLookup(mapped, ['currency'])) ?? 'UGX').toUpperCase().slice(0, 3),
      bedrooms: asNumber(fieldLookup(mapped, ['bedrooms', 'bedroom', 'numberOfRooms', 'beds', 'rooms'])),
      bathrooms: asNumber(fieldLookup(mapped, ['bathrooms', 'bathroom', 'numberOfBathroomsTotal', 'baths'])),
      city: loc.city,
      district: loc.district,
      neighbourhood: loc.neighbourhood,
      latitude: asNumber(fieldLookup(mapped, ['latitude', 'lat'])),
      longitude: asNumber(fieldLookup(mapped, ['longitude', 'lng', 'lon'])),
      amenities: [...new Set(amenities)],
      images: [...new Set(images)].slice(0, 20),
      contactName: asText(fieldLookup(mapped, ['contact_name', 'agent_name', 'owner_name', 'contact'])),
      contactPhone: asText(fieldLookup(mapped, ['contact_phone', 'phone', 'telephone', 'whatsapp'])),
      contactEmail: asText(fieldLookup(mapped, ['contact_email', 'email'])),
      agencyName: asText(fieldLookup(mapped, ['agency_name', 'agency', 'company', 'broker'])),
      raw: record,
    },
  };
}

/** Token overlap similarity between two titles, 0..1. */
export function titleSimilarity(a: string, b: string): number {
  const tokens = (value: string) =>
    new Set(
      value
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, ' ')
        .split(/\s+/)
        .filter((word) => word.length > 2 && !['the', 'and', 'for', 'with', 'ugx', 'rent', 'sale', 'house', 'apartment'].includes(word)),
    );
  const left = tokens(a);
  const right = tokens(b);
  if (left.size === 0 || right.size === 0) return 0;
  let common = 0;
  for (const token of left) if (right.has(token)) common += 1;
  return common / Math.max(left.size, right.size);
}

export function locationKey(property: Pick<NormalizedProperty, 'district' | 'city' | 'neighbourhood'>): string {
  return [property.district, property.city, property.neighbourhood]
    .filter((part): part is string => !!part)
    .join(' ')
    .toLowerCase();
}
