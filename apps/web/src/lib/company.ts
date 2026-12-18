// Verified company, product and contact details.
//
// Only details confirmed by the project brief are recorded here. Details that
// could not be verified are deliberately NOT invented — they are listed in
// MISSING_COMPANY_DETAILS so the company administrator can supply them before
// the legal pages are approved for production.

export const PRODUCT_NAME = 'Erikot Properties';
export const PRODUCT_SHORT_NAME = 'ERIKOT PROPERTIES';

export const COMPANY = {
  name: 'Aidomex Group Ltd',
  country: 'Uganda',
  product: PRODUCT_NAME,
  ownershipLine: `${PRODUCT_NAME} is a product of Aidomex Group Ltd.`,
  tagline: 'Affordable rental housing made easier to find across Uganda.',
  purpose:
    'Making it easier and more convenient for people in Uganda to find affordable rental accommodation.',
} as const;

// Official ERIKOT PROPERTIES contact details. These replace every previous placeholder.
export const CONTACT = {
  phoneDisplay: '0709 998 327',
  phoneTel: 'tel:+256709998327',
  phoneE164: '+256709998327',
  whatsappNumber: '256709998327',
  whatsappBase: 'https://wa.me/256709998327',
  email: 'inquiries@erikot.site',
  emailHref: 'mailto:inquiries@erikot.site',
  hours: 'Mon–Sat, 8am–6pm EAT',
} as const;

/** Build a WhatsApp deep link, optionally pre-filling a message. */
export function whatsAppLink(message?: string): string {
  if (!message) return CONTACT.whatsappBase;
  return `${CONTACT.whatsappBase}?text=${encodeURIComponent(message)}`;
}

/** Build a mailto link, optionally pre-filling subject and body. */
export function mailLink(subject?: string, body?: string): string {
  const params: string[] = [];
  if (subject) params.push(`subject=${encodeURIComponent(subject)}`);
  if (body) params.push(`body=${encodeURIComponent(body)}`);
  return params.length ? `${CONTACT.emailHref}?${params.join('&')}` : CONTACT.emailHref;
}

/**
 * Company details required by the legal documents that have NOT been verified.
 * The legal pages surface these explicitly rather than fabricating values.
 */
export const MISSING_COMPANY_DETAILS = [
  {
    label: 'Company registration number',
    note: 'Required in the Legal Notices once the certificate of incorporation has been confirmed.',
  },
  {
    label: 'Registered office / business address',
    note: 'Required for legal notices, data-protection correspondence and service of process.',
  },
  {
    label: 'Data protection contact (or designated DPO)',
    note: 'The Personal Data Protection Office expects a named privacy contact where one is designated.',
  },
  {
    label: 'Data controller / data processor registration details',
    note: 'Registration with the Personal Data Protection Office under the Data Protection and Privacy Act, Cap. 97, where applicable.',
  },
  {
    label: 'Authorised representative',
    note: 'Name and capacity of the person authorised to accept legal notices on behalf of Aidomex Group Ltd.',
  },
  {
    label: 'Legal review sign-off',
    note: 'These documents are drafts pending review and approval by a qualified Ugandan legal professional.',
  },
] as const;

export const LEGAL_DRAFT_NOTICE =
  'Draft — pending legal review and company approval. These documents are provided for review and are not yet approved, certified or legally binding policies.';
