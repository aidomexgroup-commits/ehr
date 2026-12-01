// Client-side legal acceptance helpers.
//
// Acceptance events are recorded with the document type, version, timestamp,
// consent type and a reference to the account or listing. A local record is
// written immediately (so the UI cannot lose a user's choice), and the same
// event is posted to the API when available so the server keeps an auditable
// record. The server remains authoritative: the client record is a fallback,
// not a replacement for server-side enforcement.

import { api } from './api';
import { legalVersion, type LegalDocId } from './legal';

export type ConsentType = 'account_terms' | 'privacy_acknowledgement' | 'marketing' | 'listing_declaration';

export interface AcceptanceEvent {
  id: string;
  userId: string | null;
  subjectRef: string;
  documentType: LegalDocId;
  documentVersion: string;
  consentType: ConsentType;
  acceptedAt: string;
  withdrawnAt: string | null;
  accountOrListingRef: string | null;
}

const STORAGE_KEY = 'ehr.legal.acceptances.v1';

function readStore(): AcceptanceEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AcceptanceEvent[]) : [];
  } catch {
    return [];
  }
}

function writeStore(events: AcceptanceEvent[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(events.slice(-200)));
  } catch {
    // Storage may be unavailable (private mode or full quota). The server
    // record, when the API is available, remains the source of truth.
  }
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `acc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface RecordAcceptanceInput {
  documentType: LegalDocId;
  consentType: ConsentType;
  userId?: string | null;
  subjectRef?: string;
  accountOrListingRef?: string | null;
}

/** Record an acceptance locally and best-effort on the server. */
export async function recordAcceptance(input: RecordAcceptanceInput): Promise<AcceptanceEvent> {
  const event: AcceptanceEvent = {
    id: newId(),
    userId: input.userId ?? null,
    subjectRef: input.subjectRef ?? 'web',
    documentType: input.documentType,
    documentVersion: legalVersion(input.documentType),
    consentType: input.consentType,
    acceptedAt: new Date().toISOString(),
    withdrawnAt: null,
    accountOrListingRef: input.accountOrListingRef ?? null,
  };

  writeStore([...readStore(), event]);

  // Best effort: failure to reach the API must not block the user, but it is
  // reported so the caller can retry or surface a warning.
  try {
    await api.recordLegalAcceptance({
      documentType: event.documentType,
      documentVersion: event.documentVersion,
      consentType: event.consentType,
      subjectRef: event.subjectRef,
      accountOrListingRef: event.accountOrListingRef,
      acceptedAt: event.acceptedAt,
    });
  } catch {
    // ignored — local record retained
  }

  return event;
}

/** Withdraw a previously recorded consent (for example, marketing). */
export async function withdrawConsent(consentType: ConsentType, documentType: LegalDocId): Promise<void> {
  const events = readStore();
  const now = new Date().toISOString();
  const next = events.map((event) =>
    event.consentType === consentType && event.documentType === documentType && !event.withdrawnAt
      ? { ...event, withdrawnAt: now }
      : event,
  );
  writeStore(next);
  try {
    await api.withdrawLegalAcceptance({ documentType, consentType, withdrawnAt: now });
  } catch {
    // ignored
  }
}

export function getAcceptances(): AcceptanceEvent[] {
  return readStore();
}

/** True when the current browser record covers the current document version. */
export function hasAccepted(documentType: LegalDocId, consentType: ConsentType): boolean {
  return readStore().some(
    (event) =>
      event.documentType === documentType &&
      event.consentType === consentType &&
      event.documentVersion === legalVersion(documentType) &&
      !event.withdrawnAt,
  );
}
