// Legal documents for Erikot Properties , a product of Aidomex Group Ltd.
//
// IMPORTANT: everything below is a DRAFT pending review and approval by a
// qualified Ugandan legal professional. The pages render a persistent draft
// banner via the LegalPageLayout component and refuse to present the documents
// as approved. No company registration number, address, director or regulator
// approval has been invented — see MISSING_COMPANY_DETAILS in ./company.
//
// The legal documents reference the following Ugandan legislation, which was
// checked against publicly available sources before drafting:
//   • Constitution of the Republic of Uganda, Article 27 (privacy)
//   • Data Protection and Privacy Act, Cap. 97 (Act 9 of 2019, commenced 3 May 2019)
//   • Data Protection and Privacy Regulations, 2021 (in force 12 March 2021)
//   • Electronic Transactions Act, Cap. 99 (Act 8 of 2011)
//   • Electronic Signatures Act, Cap. 98
//   • Computer Misuse Act, Cap. 96 (Act 2 of 2011, as amended)
//   • Copyright and Neighbouring Rights Act, 2006
//   • Contracts Act, 2010
// Counsel must confirm the current status and applicability of each of these
// (and any consumer-protection legislation) before publication.

import { COMPANY, CONTACT, LEGAL_DRAFT_NOTICE } from './company';

export type LegalDocId =
  | 'terms'
  | 'privacy'
  | 'cookies'
  | 'advertiser'
  | 'seeker'
  | 'acceptable-use'
  | 'complaints'
  | 'notices';

export type LegalBlock =
  | { type: 'p'; text: string }
  | { type: 'list'; items: string[] };

export interface LegalSection {
  id: string;
  title: string;
  blocks: LegalBlock[];
}

export interface LegalDocument {
  id: LegalDocId;
  slug: string;
  title: string;
  shortTitle: string;
  version: string;
  effectiveDate: string;
  lastUpdated: string;
  summary: string;
  status: 'draft';
  requiresAcceptance: boolean;
  sections: LegalSection[];
}

const VERSION = '0.9 (draft)';
const EFFECTIVE = '1 December 2026';
const UPDATED = '1 December 2026';

const status = 'draft' as const;

const p = (text: string): LegalBlock => ({ type: 'p', text });
const list = (items: string[]): LegalBlock => ({ type: 'list', items });

export const LEGAL_DOCUMENTS: LegalDocument[] = [
  // -------------------------------------------------------------------------
  {
    id: 'terms',
    slug: 'terms',
    title: 'Terms and Conditions',
    shortTitle: 'Terms',
    version: VERSION,
    effectiveDate: EFFECTIVE,
    lastUpdated: UPDATED,
    summary:
      'The rules for using Erikot Properties, including accounts, listings, contact between users, and liability.',
    status,
    requiresAcceptance: true,
    sections: [
      {
        id: 'who-we-are',
        title: '1. Who we are',
        blocks: [
          p(
            `${COMPANY.product}  is a product of ${COMPANY.name}, a company operating in Uganda. ERIKOT PROPERTIES is a property discovery and communication platform that helps people find and advertise rental accommodation across Uganda.`,
          ),
          p(
            'These Terms and Conditions govern your access to and use of the ERIKOT PROPERTIES website, its features and any related services. By using ERIKOT PROPERTIES, or by creating an account, you agree to these Terms.',
          ),
          p(
            'ERIKOT PROPERTIES is not a landlord, property owner, estate agent, property manager, escrow provider, payment processor or rental guarantor. ERIKOT PROPERTIES does not own, inspect or guarantee any property advertised on the platform. Any rental agreement is made directly between the person advertising the property and the person renting it.',
          ),
        ],
      },
      {
        id: 'eligibility',
        title: '2. Eligibility and account responsibilities',
        blocks: [
          p('To create an account you must be at least 18 years old and legally able to enter into a binding contract under Ugandan law.'),
          p('You agree to:'),
          list([
            'Provide accurate, current and complete information when registering and when posting content.',
            'Keep your account credentials secure and not share them with anyone else.',
            'Accept responsibility for all activity that occurs under your account.',
            'Notify ERIKOT PROPERTIES promptly if you believe your account has been used without your authorisation.',
          ]),
          p('You may browse public listings without creating an account. An account is required to post properties, publish housing requests, save listings or communicate through the platform.'),
        ],
      },
      {
        id: 'registration-security',
        title: '3. Registration and account security',
        blocks: [
          p('We may verify phone numbers, email addresses or other identifiers before certain features are enabled. We may refuse, suspend or close an account where we reasonably believe the information provided is false, the account is being misused, or applicable law requires it.'),
          p('One person or business should generally maintain one account. Creating multiple accounts to evade a suspension, duplicate listings or manipulate the platform is prohibited.'),
        ],
      },
      {
        id: 'listing-rules',
        title: '4. Property advertising rules',
        blocks: [
          p('Anyone who advertises a property on ERIKOT PROPERTIES must:'),
          list([
            'Own the property, or have documented authority from the owner or an authorised representative to advertise it.',
            'Describe the property accurately, including the category, rooms, facilities, condition and location.',
            'State the rent amount and the applicable rental period (per night, week, month or year) clearly, without silently converting one period into another.',
            'Disclose a security deposit, agency fee, service charge or any other mandatory payment separately where it applies.',
            'Use photographs and videos that the advertiser owns or has permission to use, and that genuinely depict the advertised property.',
            'Keep availability information current and remove or update listings that are no longer available.',
            'Choose an appropriate public-location privacy setting and not publish an address that they are not authorised to disclose.',
          ]),
          p('Illustrative or stock images may not be presented as photographs of a real, currently available property. Listings that misrepresent the property may be removed.'),
        ],
      },
      {
        id: 'advertiser-responsibilities',
        title: '5. Landlord and agent responsibilities',
        blocks: [
          p('Advertisers are solely responsible for the content they publish and for their dealings with housing seekers. Advertisers must comply with applicable Ugandan law, including laws on housing, tenancy, consumer protection, electronic transactions, data protection and prohibited discrimination.'),
          p('Advertisers must respond honestly to enquiries, must not demand payment before a property has been inspected unless the parties have separately agreed a lawful arrangement, and must not use the platform to harass, defraud or mislead anyone.'),
        ],
      },
      {
        id: 'seeker-responsibilities',
        title: '6. Housing seeker responsibilities',
        blocks: [
          p('Housing seekers are responsible for verifying a property and the identity and authority of the advertiser before making any payment. You should inspect the property, confirm ownership or authority, confirm the rent, deposit and any other charges in writing, and avoid transferring money to an unverified person.'),
          p('ERIKOT PROPERTIES does not guarantee the conduct, solvency or representations of any advertiser, and does not guarantee that any advertised property is available, suitable or lawful.'),
        ],
      },
      {
        id: 'accuracy',
        title: '7. Accuracy of prices, photographs and property information',
        blocks: [
          p('While ERIKOT PROPERTIES moderates listings, we cannot independently verify every statement made by every advertiser. Prices, photographs, facilities and availability are supplied by advertisers. Where ERIKOT PROPERTIES displays an availability status, it reflects the information available to us at that time and is not a guarantee.'),
          p('If you believe a listing is inaccurate or misleading, you may report it using the report action on the listing or by contacting us.'),
        ],
      },
      {
        id: 'payments',
        title: '8. Rental deposits and payment arrangements',
        blocks: [
          p('ERIKOT PROPERTIES does not currently collect rent, deposits or agency fees on behalf of advertisers, and does not operate an escrow service. Any payment arrangement is made directly between the parties, at their own risk.'),
          p('Where a listing states a deposit or additional charge, that information is provided by the advertiser. You are responsible for confirming the amount, purpose and refund conditions before paying.'),
        ],
      },
      {
        id: 'communication',
        title: '9. Direct communication between parties',
        blocks: [
          p('ERIKOT PROPERTIES provides contact tools such as telephone links, WhatsApp links and email links so that users can communicate directly. ERIKOT PROPERTIES does not monitor every conversation and is not a party to any agreement reached between users.'),
          p('Do not use these tools to send unlawful, threatening, fraudulent or unsolicited commercial content.'),
        ],
      },
      {
        id: 'availability',
        title: '10. Platform availability and service limitations',
        blocks: [
          p('We aim to keep ERIKOT PROPERTIES available, but the platform is provided on an "as available" basis. We may suspend, change or withdraw features, carry out maintenance, or restrict access where necessary. We do not guarantee uninterrupted or error-free operation.'),
          p('Map, geocoding and location features depend on third-party providers. Their availability, accuracy and coverage may change.'),
        ],
      },
      {
        id: 'prohibited',
        title: '11. Prohibited activities',
        blocks: [
          p('You must not:'),
          list([
            'Post fraudulent, misleading or duplicated listings.',
            'Impersonate another person, business or authority, or misrepresent your relationship to a property.',
            'Publish another person\'s private information, including a home address or exact coordinates, without authorisation.',
            'Use the platform for spam, harassment, threats, hate speech or unlawful discrimination.',
            'Infringe copyright, trade marks or other intellectual property rights.',
            'Introduce malware, attempt unauthorised access, scrape the platform at scale, or interfere with its operation.',
            'Manipulate rankings, reviews or moderation, or evade a suspension.',
          ]),
        ],
      },
      {
        id: 'content-ownership',
        title: '12. Content ownership and platform licence',
        blocks: [
          p('You retain ownership of the content you upload. By posting content on ERIKOT PROPERTIES, you grant ERIKOT PROPERTIES a non-exclusive, worldwide, royalty-free licence to host, store, reproduce, adapt (for example, to resize images), display and distribute that content for the purpose of operating and promoting the platform.'),
          p('You confirm that you have the rights necessary to grant this licence. This licence ends when you delete the content or your account, except where retention is required by law or where content has been shared with others.'),
          p('The ERIKOT PROPERTIES name, logo, design and software are owned by Aidomex Group Ltd or its licensors and may not be used without permission.'),
        ],
      },
      {
        id: 'moderation',
        title: '13. Moderation, suspension and account termination',
        blocks: [
          p('We may review, edit, restrict, reject or remove any listing or content that we reasonably believe breaches these Terms, the law, or the rights of others. We may suspend or close accounts, with or without notice where necessary to protect users or the platform.'),
          p('Where appropriate, we will explain the reason for a moderation decision and provide a way to request a review. You may appeal a decision by contacting us.'),
        ],
      },
      {
        id: 'complaints',
        title: '14. Complaints and disputes',
        blocks: [
          p('If you have a complaint about the platform, a listing or another user, please contact us first so that we can try to resolve it. Our Complaints, Reports and Takedown Policy explains the process.'),
          p('ERIKOT PROPERTIES is not responsible for resolving disputes between advertisers and housing seekers, but we may remove content that breaches our policies.'),
        ],
      },
      {
        id: 'liability',
        title: '15. Limitation of liability',
        blocks: [
          p('To the maximum extent permitted by applicable Ugandan law, ERIKOT PROPERTIES and Aidomex Group Ltd are not liable for indirect, incidental, special, consequential or punitive loss, or for loss of profit, opportunity, data or goodwill, arising from your use of the platform or from dealings with another user.'),
          p('Nothing in these Terms excludes or limits liability that cannot lawfully be excluded or limited, including liability for fraud or for death or personal injury caused by negligence.'),
          p('Subject to the preceding paragraph, our total liability arising out of or in connection with the platform is limited to the amount (if any) you paid to ERIKOT PROPERTIES for the relevant service in the twelve months before the claim.'),
        ],
      },
      {
        id: 'amendments',
        title: '16. Amendments to these Terms',
        blocks: [
          p('We may update these Terms from time to time. Where a change is material, we will publish the new version, update the version number and effective date, and take reasonable steps to notify registered users. Where required, we will ask you to accept the updated Terms before continuing to use the relevant features.'),
          p('Each version of these Terms is recorded with its effective date. Continued use after an update takes effect constitutes acceptance of the updated Terms.'),
        ],
      },
      {
        id: 'governing-law',
        title: '17. Governing law and dispute resolution',
        blocks: [
          p('These Terms are governed by the laws of the Republic of Uganda. The parties will first attempt to resolve any dispute through good-faith discussion. If a dispute is not resolved, it may be referred to the courts of competent jurisdiction in Uganda, subject to any mandatory consumer-protection rights.'),
          p('Electronic acceptance of these Terms is intended to satisfy the requirements for electronic transactions under the Electronic Transactions Act, Cap. 99.'),
        ],
      },
      {
        id: 'contact',
        title: '18. Contact',
        blocks: [
          p(`Questions about these Terms may be sent to ${CONTACT.email} or raised on ${CONTACT.phoneDisplay}.`),
        ],
      },
    ],
  },

  // -------------------------------------------------------------------------
  {
    id: 'privacy',
    slug: 'privacy',
    title: 'Privacy Policy',
    shortTitle: 'Privacy',
    version: VERSION,
    effectiveDate: EFFECTIVE,
    lastUpdated: UPDATED,
    summary:
      'What personal data ERIKOT PROPERTIES collects, why we collect it, how long we keep it, and the rights available to you under Ugandan data protection law.',
    status,
    requiresAcceptance: true,
    sections: [
      {
        id: 'controller',
        title: '1. Data controller',
        blocks: [
          p(`${COMPANY.name} is the data controller for personal data processed through ${COMPANY.product}. You can contact us about privacy matters at ${CONTACT.email} or on ${CONTACT.phoneDisplay}.`),
          p('This policy describes how we handle personal data in accordance with the Data Protection and Privacy Act, Cap. 97 and the Data Protection and Privacy Regulations, 2021, and with Article 27 of the Constitution of the Republic of Uganda.'),
        ],
      },
      {
        id: 'information-collected',
        title: '2. Information we collect',
        blocks: [
          p('We collect information you provide directly, information generated when you use the platform, and information supplied by others (for example, when an advertiser lists a property).'),
          list([
            'Account information: name or business name, phone number, email address, password (stored only as a secure hash), account role and verification status.',
            'Property listing information: property details, rent and payment period, deposit and fees, facilities, photographs and videos, and the location information you choose to publish.',
            'Contact information: details you publish so that housing seekers can contact you, and the content of messages you send through the platform.',
            'Location and map information: district, town, neighbourhood and, where you choose to provide it, latitude and longitude together with the public-location privacy setting you select.',
            'Technical and device information: internet protocol address, browser type, device type, pages viewed, and timestamps, collected to operate and secure the service.',
            'Cookie and similar information: as described in our Cookie Policy.',
          ]),
        ],
      },
      {
        id: 'location',
        title: '3. Location and map data',
        blocks: [
          p('Advertisers may place a pin on the map to indicate where a property is located. ERIKOT PROPERTIES stores the coordinates together with a public-location setting chosen by the advertiser:'),
          list([
            'Exact location: the property pin is shown to the public at the coordinates supplied.',
            'Approximate location: the public map shows an approximate neighbourhood-level position rather than the exact pin.',
            'Hidden public location: the property does not appear as a pin on the public map; it remains discoverable through ordinary search using its town or neighbourhood.',
          ]),
          p('Public map interfaces return only the coordinates permitted by the selected setting. Precise coordinates are retained privately to operate the service, prevent duplicate listings and support moderation. We do not publish a landlord\'s private residential address without authorisation.'),
        ],
      },
      {
        id: 'purposes',
        title: '4. Purposes and lawful basis for processing',
        blocks: [
          p('We process personal data to:'),
          list([
            'Create and manage accounts and verify identity where required.',
            'Publish, moderate and display property listings and housing requests.',
            'Enable contact between advertisers and housing seekers through the tools you choose to use.',
            'Operate map, search, filtering and location features.',
            'Protect users, detect fraud and enforce our policies.',
            'Comply with legal obligations, respond to lawful requests and maintain audit records.',
            'Improve the platform and understand how features are used.',
            'Send service messages and, only where you have separately consented, marketing communications.',
          ]),
          p('Depending on the context, processing is based on your consent, the performance of a contract with you, compliance with a legal obligation, or our legitimate interests in operating and securing the platform, balanced against your rights.'),
        ],
      },
      {
        id: 'sharing',
        title: '5. Data sharing and service providers',
        blocks: [
          p('We may share personal data with:'),
          list([
            'Service providers that host, secure or support the platform, including cloud infrastructure, database, storage, email and mapping providers, under appropriate confidentiality and data-protection terms.',
            'Other users, where you choose to publish contact details or send a message.',
            'Professional advisers, auditors and insurers where necessary.',
            'Law enforcement, regulators or courts where required or permitted by law.',
            'A successor organisation in connection with a merger, acquisition or transfer of the platform, subject to appropriate safeguards.',
          ]),
          p('We do not sell personal data. We do not claim that personal data is never shared: operating the platform necessarily involves sharing with service providers and, where you choose, with other users.'),
        ],
      },
      {
        id: 'storage-security',
        title: '6. Data storage and security',
        blocks: [
          p('Data may be stored and processed in Uganda or in other jurisdictions where our service providers operate. Where personal data is transferred outside Uganda, we take reasonable steps to ensure an appropriate level of protection consistent with applicable law.'),
          p('We use technical and organisational measures appropriate to the risk, including access controls, hashing of passwords, encryption of sensitive configuration values, audit logging and moderation controls. No system is completely secure, and we cannot guarantee absolute security.'),
          p('Where a personal data breach is likely to result in a risk to data subjects, we will notify the Personal Data Protection Office and affected individuals as required by applicable law.'),
        ],
      },
      {
        id: 'retention',
        title: '7. Retention and deletion',
        blocks: [
          p('We retain personal data only for as long as necessary for the purposes described in this policy, including to maintain accurate listing history, resolve disputes, prevent fraud and comply with legal obligations.'),
          p('When data is no longer needed, we delete it or anonymise it. Some records, such as legal acceptance records and moderation history, may be retained for longer where necessary to demonstrate compliance or defend legal claims.'),
          p('You may request deletion of your account and personal data, subject to any retention obligations.'),
        ],
      },
      {
        id: 'rights',
        title: '8. Your privacy rights',
        blocks: [
          p('Subject to applicable law, you have the right to:'),
          list([
            'Be informed about how your personal data is processed.',
            'Access the personal data we hold about you.',
            'Request correction of inaccurate or incomplete data.',
            'Request deletion of data where there is no lawful reason for continued processing.',
            'Object to or restrict certain processing, including direct marketing.',
            'Withdraw consent where processing is based on consent, without affecting processing already carried out.',
            'Request portability of data you provided, where applicable.',
            'Lodge a complaint with the Personal Data Protection Office.',
          ]),
          p(`To exercise a right, contact ${CONTACT.email}. We may need to verify your identity before acting on a request. We will respond within the period required by applicable law.`),
        ],
      },
      {
        id: 'marketing',
        title: '9. Marketing communications',
        blocks: [
          p('We will only send marketing communications where you have opted in. Account, security and service messages are not marketing and may be sent regardless of your marketing preferences. You can withdraw marketing consent at any time using the unsubscribe link or by contacting us.'),
        ],
      },
      {
        id: 'children',
        title: '10. Children',
        blocks: [
          p('ERIKOT PROPERTIES is not intended for people under 18. We do not knowingly collect personal data from children. If you believe a child has provided personal data, please contact us so that we can remove it.'),
        ],
      },
      {
        id: 'changes',
        title: '11. Changes to this policy',
        blocks: [
          p('We may update this policy. Material changes will be reflected in a new version number and effective date, and we will take reasonable steps to notify registered users. Where required, we will ask you to renew your acceptance.'),
        ],
      },
      {
        id: 'complaints',
        title: '12. Complaints and privacy enquiries',
        blocks: [
          p(`For privacy enquiries or complaints, contact ${CONTACT.email}. You may also complain to the Personal Data Protection Office, the regulator established under the Data Protection and Privacy Act and operating under the National Information Technology Authority-Uganda.`),
        ],
      },
    ],
  },

  // -------------------------------------------------------------------------
  {
    id: 'cookies',
    slug: 'cookie-policy',
    title: 'Cookie Policy',
    shortTitle: 'Cookie Policy',
    version: VERSION,
    effectiveDate: EFFECTIVE,
    lastUpdated: UPDATED,
    summary:
      'How ERIKOT PROPERTIES uses cookies and similar technologies, and how you can manage them.',
    status,
    requiresAcceptance: false,
    sections: [
      {
        id: 'what-are-cookies',
        title: '1. What cookies are',
        blocks: [
          p('Cookies are small text files stored on your device by a website. Similar technologies include local storage and session storage, which the ERIKOT PROPERTIES web application uses to remember preferences and, where applicable, session information.'),
        ],
      },
      {
        id: 'categories',
        title: '2. Cookies and storage we use',
        blocks: [
          p('ERIKOT PROPERTIES currently uses the following categories:'),
          list([
            'Essential: required to sign in, keep a session secure, remember your legal-acceptance choices, protect forms against abuse and balance traffic. These cannot be switched off without breaking the service.',
            'Functional: remember preferences such as your chosen list or map view, saved filters and recent location searches.',
            'Analytics: ERIKOT PROPERTIES does not currently install analytics cookies or third-party analytics trackers. If analytics is introduced, this policy and the consent controls will be updated before it is enabled.',
            'Advertising: ERIKOT PROPERTIES does not currently use advertising cookies or third-party advertising trackers. If advertising is introduced, this policy and consent controls will be updated before it is enabled.',
          ]),
        ],
      },
      {
        id: 'third-party',
        title: '3. Third-party services',
        blocks: [
          p('Some features may load content from third-party providers. For example, map tiles and geocoding results may be requested from a map provider, which may receive technical information such as your internet protocol address and the area you are viewing. Where we embed such content, we configure the provider and limit the information transmitted to what is needed for the feature.'),
          p('Following a telephone, WhatsApp or email link may take you to a third-party service governed by its own privacy and cookie policies.'),
        ],
      },
      {
        id: 'managing',
        title: '4. Managing your preferences',
        blocks: [
          p('You can control or delete cookies through your browser settings. Blocking essential cookies may prevent you from signing in or posting a property. You can clear local storage for this site in your browser settings.'),
          p('Where consent is required for a category of cookie, ERIKOT PROPERTIES will request it before setting that cookie and will provide a way to change your choice.'),
        ],
      },
      {
        id: 'contact',
        title: '5. Contact',
        blocks: [
          p(`Questions about this Cookie Policy may be sent to ${CONTACT.email}.`),
        ],
      },
    ],
  },

  // -------------------------------------------------------------------------
  {
    id: 'advertiser',
    slug: 'advertiser-policy',
    title: 'Landlord and Advertiser Policy',
    shortTitle: 'Advertiser Policy',
    version: VERSION,
    effectiveDate: EFFECTIVE,
    lastUpdated: UPDATED,
    summary:
      'What landlords, agents and property managers must do when advertising a property on ERIKOT PROPERTIES.',
    status,
    requiresAcceptance: true,
    sections: [
      {
        id: 'authority',
        title: '1. Ownership or authority to advertise',
        blocks: [
          p('You may only advertise a property if you own it, manage it under a documented arrangement, or are otherwise authorised by the owner to advertise it. By publishing a listing you confirm that you have that authority and can provide evidence if asked.'),
          p('Advertising a property without authority, or continuing to advertise after your authority ends, is prohibited.'),
        ],
      },
      {
        id: 'accuracy',
        title: '2. Accurate property details',
        blocks: [
          p('Describe the property honestly. Include the category, number of rooms or bedrooms, facilities, condition, access and any material limitation. Do not exaggerate, conceal material defects or present a different property as the one advertised.'),
          p('If a material detail changes, update the listing promptly.'),
        ],
      },
      {
        id: 'photographs',
        title: '3. Authentic photographs and video',
        blocks: [
          p('Use photographs and videos that you own or have permission to use, and that genuinely show the advertised property. Do not use another property\'s images, stock images or manipulated images to represent an available rental. Illustrative imagery must be clearly labelled and must not be presented as the actual property.'),
        ],
      },
      {
        id: 'prices',
        title: '4. Correct prices and payment periods',
        blocks: [
          p('State the rent amount and the period to which it applies: per night, per week, per month or per year. Do not state a monthly rent when the amount is weekly, and do not silently convert one period into another.'),
          p('Where the rent is negotiable or depends on circumstances, say so clearly.'),
        ],
      },
      {
        id: 'deposits',
        title: '5. Deposits and additional fees',
        blocks: [
          p('Disclose any security deposit, agency fee, service charge, utility charge or other mandatory payment separately from the rent, and explain whether it is refundable. Do not describe a price as inclusive of fees that have not been confirmed.'),
        ],
      },
      {
        id: 'location',
        title: '6. Location accuracy and privacy',
        blocks: [
          p('Provide the correct district, town and neighbourhood. If you place a pin on the map, place it at the property location and choose an appropriate public-location setting. Do not publish an exact residential address without authorisation from the person who occupies or owns it.'),
          p('Listings without coordinates remain discoverable through ordinary search and are not required to publish a pin.'),
        ],
      },
      {
        id: 'availability',
        title: '7. Availability updates',
        blocks: [
          p('Keep availability current. Mark a property as unavailable or remove the listing when it is no longer available. Do not claim that a property is available unless you have confirmed that it is.'),
        ],
      },
      {
        id: 'prohibited',
        title: '8. Prohibited advertising',
        blocks: [
          p('You must not publish advertising that is fraudulent, misleading, discriminatory or unlawful, including advertising that:'),
          list([
            'Excludes or prefers tenants on a prohibited ground.',
            'Demands payment before any inspection as part of a deceptive scheme.',
            'Impersonates an owner, agent or authority.',
            'Advertises a property that does not exist or is not available.',
            'Contains another person\'s private information without authorisation.',
            'Repeats the same property as multiple listings to gain visibility.',
          ]),
        ],
      },
      {
        id: 'contact-details',
        title: '9. Contact details and communication',
        blocks: [
          p('Provide contact details that you are authorised to publish and that actually reach you. Respond to genuine enquiries reasonably and do not use contact information obtained through ERIKOT PROPERTIES for unrelated marketing.'),
        ],
      },
      {
        id: 'verification',
        title: '10. Verification and moderation',
        blocks: [
          p('ERIKOT PROPERTIES may request evidence of ownership, authority, identity or property details. Listings may be reviewed before publication. ERIKOT PROPERTIES does not guarantee that every listing is verified, and a listing\'s presence on the platform is not a representation that the property is available, lawful or suitable.'),
        ],
      },
      {
        id: 'removal',
        title: '11. Reporting and removal of listings',
        blocks: [
          p('We may remove or restrict a listing that breaches this policy. Advertisers may report listings that infringe their rights, including duplicate or impersonating listings, using the report action or by contacting us.'),
        ],
      },
    ],
  },

  // -------------------------------------------------------------------------
  {
    id: 'seeker',
    slug: 'housing-seeker-guidelines',
    title: 'Housing Seeker Guidelines',
    shortTitle: 'Seeker Guidelines',
    version: VERSION,
    effectiveDate: EFFECTIVE,
    lastUpdated: UPDATED,
    summary:
      'Practical safety guidance for anyone using ERIKOT PROPERTIES to find a rental home in Uganda.',
    status,
    requiresAcceptance: false,
    sections: [
      {
        id: 'before-viewing',
        title: '1. Before you view a property',
        blocks: [
          list([
            'Check the listing carefully and compare the photographs, price and location with what you expect.',
            'Ask who owns or manages the property and in what capacity.',
            'Arrange to view the property in daylight, ideally with someone you trust.',
            'Tell someone where you are going and who you are meeting.',
          ]),
        ],
      },
      {
        id: 'confirm-authority',
        title: '2. Confirm ownership or authority',
        blocks: [
          p('Ask the advertiser to confirm that they own the property or are authorised to rent it out. Request supporting evidence where reasonable, such as a tenancy agreement, a landlord\'s written authority or identification. Be cautious if the advertiser is evasive or refuses to identify themselves.'),
        ],
      },
      {
        id: 'inspect',
        title: '3. Inspect before you pay',
        blocks: [
          p('Inspect the property before paying anything. Check the rooms, water, electricity, security, access and condition. Confirm what is included in the rent and what is not. Avoid paying a deposit for a property you have not seen.'),
        ],
      },
      {
        id: 'confirm-costs',
        title: '4. Confirm rent, deposit and other fees',
        blocks: [
          p('Confirm the rent amount and period, the security deposit, any agency fee, service charge and connection fees. Ask whether the deposit is refundable and on what conditions. Get the agreed terms in writing, including a receipt for any payment.'),
        ],
      },
      {
        id: 'payment-safety',
        title: '5. Avoid suspicious payment requests',
        blocks: [
          p('Be cautious where someone asks for money urgently, requests payment to a personal mobile-money number without identification, refuses to meet, or pressures you not to inspect the property. ERIKOT PROPERTIES does not collect rent or deposits on behalf of advertisers and does not operate an escrow service.'),
        ],
      },
      {
        id: 'reporting',
        title: '6. Report scams and misleading listings',
        blocks: [
          p('Use the report action on the listing, or contact us, if a listing looks false, duplicated, misleading or suspicious. Include the listing title and reference where possible so we can act quickly.'),
        ],
      },
      {
        id: 'respect',
        title: '7. Respectful communication',
        blocks: [
          p('Communicate politely and do not send unsolicited marketing, threats or personal information that is not needed. Respect the privacy of the people who live at or manage a property.'),
        ],
      },
      {
        id: 'no-guarantee',
        title: '8. ERIKOT PROPERTIES does not guarantee advertiser conduct',
        blocks: [
          p('ERIKOT PROPERTIES provides a discovery and communication platform. We do not guarantee the conduct or representations of any independent advertiser, and we are not a party to your rental agreement. Take the same care you would when responding to any property advertisement.'),
        ],
      },
    ],
  },

  // -------------------------------------------------------------------------
  {
    id: 'acceptable-use',
    slug: 'acceptable-use-policy',
    title: 'Acceptable Use and Content Policy',
    shortTitle: 'Acceptable Use',
    version: VERSION,
    effectiveDate: EFFECTIVE,
    lastUpdated: UPDATED,
    summary:
      'The content and behaviour that are not allowed on Erikot Properties, and how we respond to reports.',
    status,
    requiresAcceptance: true,
    sections: [
      {
        id: 'fraud',
        title: '1. Fraudulent listings',
        blocks: [
          p('Do not post a property that does not exist, that you are not authorised to advertise, or that you do not intend to rent on the terms stated. Do not use the platform to collect money from people under false pretences.'),
        ],
      },
      {
        id: 'identity',
        title: '2. Fake identities and impersonation',
        blocks: [
          p('Do not create accounts under a false identity, impersonate another person or business, or claim an affiliation you do not have. Do not use another advertiser\'s photographs or listing text without permission.'),
        ],
      },
      {
        id: 'spam',
        title: '3. Spam and platform manipulation',
        blocks: [
          p('Do not post repetitive or unrelated content, send unsolicited bulk messages, create multiple accounts to evade limits, or attempt to manipulate search ranking, reviews or moderation. Automated scraping without written permission is prohibited.'),
        ],
      },
      {
        id: 'harassment',
        title: '4. Harassment and threats',
        blocks: [
          p('Do not harass, threaten, intimidate or abuse anyone, and do not publish content intended to cause distress.'),
        ],
      },
      {
        id: 'illegal-discriminatory',
        title: '5. Illegal or discriminatory content',
        blocks: [
          p('Do not publish content that is unlawful, or that discriminates against people on grounds prohibited by Ugandan law. This includes discriminatory tenancy advertising.'),
        ],
      },
      {
        id: 'copyright',
        title: '6. Copyright and intellectual property',
        blocks: [
          p('Only upload content you own or are licensed to use. Do not post material that infringes copyright, trade marks or other rights. We respond to valid takedown requests under the Copyright and Neighbouring Rights Act, 2006 and applicable law.'),
        ],
      },
      {
        id: 'personal-information',
        title: '7. Misuse of personal information',
        blocks: [
          p('Do not publish another person\'s phone number, home address, exact coordinates, identity documents or other private information without their authorisation. Do not use contact details obtained through ERIKOT PROPERTIES for unrelated purposes.'),
        ],
      },
      {
        id: 'malware',
        title: '8. Harmful links and malware',
        blocks: [
          p('Do not upload or link to malware, phishing pages, deceptive redirects or content that attempts to compromise a device or account.'),
        ],
      },
      {
        id: 'false-information',
        title: '9. False property information',
        blocks: [
          p('Do not misstate the rent, period, deposit, location, facilities or availability of a property. Material inaccuracies may result in removal and account action.'),
        ],
      },
      {
        id: 'moderation',
        title: '10. Reporting and moderation',
        blocks: [
          p('Reports are reviewed by our moderation team. We may remove content, restrict features, suspend or close accounts, and preserve evidence where required by law. Serious matters may be referred to law enforcement. You may appeal a moderation decision by contacting us.'),
        ],
      },
    ],
  },

  // -------------------------------------------------------------------------
  {
    id: 'complaints',
    slug: 'complaints-and-reports',
    title: 'Complaints, Reports and Takedown Policy',
    shortTitle: 'Complaints & Reports',
    version: VERSION,
    effectiveDate: EFFECTIVE,
    lastUpdated: UPDATED,
    summary:
      'How to report a listing, content or conduct issue, and what happens after you report it.',
    status,
    requiresAcceptance: false,
    sections: [
      {
        id: 'how-to-report',
        title: '1. How to make a report',
        blocks: [
          p(`The fastest way is to use the report action on the relevant listing. If you cannot use that action, email ${CONTACT.email} or call ${CONTACT.phoneDisplay}.`),
          p('Please include:'),
          list([
            'The listing title and reference or web address.',
            'What the problem is and why you believe it breaches our policies or the law.',
            'Any supporting information, such as screenshots or correspondence.',
            'How we can contact you, if you are willing to be contacted.',
          ]),
        ],
      },
      {
        id: 'suspicious-property',
        title: '2. Reporting a suspicious property',
        blocks: [
          p('Tell us if a property appears not to exist, if the advertiser asks for payment before inspection in suspicious circumstances, or if the same property is advertised by different people. Do not send money to resolve a suspected scam.'),
        ],
      },
      {
        id: 'inaccurate',
        title: '3. Reporting inaccurate information',
        blocks: [
          p('Report incorrect rent, payment period, location, facilities or availability so that we can ask the advertiser to correct it.'),
        ],
      },
      {
        id: 'impersonation',
        title: '4. Reporting impersonation',
        blocks: [
          p('Report accounts or listings that impersonate you, your business or an authority. We may request evidence of identity or authority before restoring or removing content.'),
        ],
      },
      {
        id: 'copyright',
        title: '5. Copyright and content takedown',
        blocks: [
          p('If content infringes your copyright or other rights, contact us with details of the work, the infringing content, your contact details and a statement that you have a good-faith belief the use is unauthorised. We may remove or restrict the content while we review the request.'),
        ],
      },
      {
        id: 'privacy-request',
        title: '6. Privacy concerns and data requests',
        blocks: [
          p(`Send privacy concerns and data-protection requests to ${CONTACT.email}. You may also complain to the Personal Data Protection Office.`),
        ],
      },
      {
        id: 'process',
        title: '7. What happens after you report',
        blocks: [
          list([
            'We acknowledge the report and record it.',
            'We assess urgency and may restrict the content while we investigate.',
            'We may contact the reporter and the advertiser for more information.',
            'We decide whether to take no action, request a correction, remove content, or take account action.',
            'We tell the reporter the outcome where appropriate, subject to privacy and legal constraints.',
          ]),
          p('We aim to review reports promptly, but response times depend on complexity and volume. Reports about immediate safety risks are prioritised.'),
        ],
      },
      {
        id: 'appeals',
        title: '8. Appeals',
        blocks: [
          p('If your content was removed and you believe the decision was wrong, you may ask for a review by replying to our decision message or contacting us. Provide any evidence of ownership or authority.'),
        ],
      },
    ],
  },

  // -------------------------------------------------------------------------
  {
    id: 'notices',
    slug: 'legal-notices',
    title: 'Legal Notices',
    shortTitle: 'Legal Notices',
    version: VERSION,
    effectiveDate: EFFECTIVE,
    lastUpdated: UPDATED,
    summary:
      'Ownership, company information and legal contact details for Erikot Properties.',
    status,
    requiresAcceptance: false,
    sections: [
      {
        id: 'ownership',
        title: '1. Ownership',
        blocks: [
          p(`${COMPANY.product}  is a product of ${COMPANY.name}.`),
          p(`${COMPANY.name} operates in ${COMPANY.country}. ERIKOT PROPERTIES is a property discovery and communication platform; it is not a landlord, estate agent, escrow provider or rental guarantor.`),
        ],
      },
      {
        id: 'company-details',
        title: '2. Company information',
        blocks: [
          p(`Verified details available at the date of this draft:`),
          list([
            `Company name: ${COMPANY.name}`,
            `Country: ${COMPANY.country}`,
            `Product: ${COMPANY.product}`,
            `Email: ${CONTACT.email}`,
            `Telephone: ${CONTACT.phoneDisplay}`,
          ]),
          p('The company registration number, registered office address and authorised representative have not been verified for publication and are therefore omitted rather than invented. These details must be supplied by the company administrator and added before these notices are approved.'),
        ],
      },
      {
        id: 'legal-contact',
        title: '3. Legal contact',
        blocks: [
          p(`Legal correspondence should be addressed to ${COMPANY.name} at ${CONTACT.email}. Telephone: ${CONTACT.phoneDisplay}.`),
          p('A postal service address will be added once the registered office or business address has been confirmed.'),
        ],
      },
      {
        id: 'intellectual-property',
        title: '4. Intellectual property',
        blocks: [
          p(`The ERIKOT PROPERTIES name, logo, website design and software are the property of ${COMPANY.name} or its licensors. Property photographs and listing content remain the property of the advertiser or the rights holder and are used under the licence described in the Terms and Conditions.`),
        ],
      },
      {
        id: 'third-party',
        title: '5. Third-party marks and map data',
        blocks: [
          p('Third-party product names and marks are the property of their respective owners. Map data and map tiles are provided by third-party providers and are used subject to their attribution, usage and licensing terms. Where required, attribution is displayed on the map.'),
        ],
      },
      {
        id: 'status',
        title: '6. Status of these documents',
        blocks: [
          p(LEGAL_DRAFT_NOTICE),
          p('Nothing on this page constitutes legal advice to any user. These documents must be reviewed and approved by a qualified Ugandan legal professional before they are relied upon or presented as final policies.'),
        ],
      },
    ],
  },
];

export const LEGAL_DOCUMENT_MAP: Record<LegalDocId, LegalDocument> = LEGAL_DOCUMENTS.reduce(
  (acc, doc) => {
    acc[doc.id] = doc;
    return acc;
  },
  {} as Record<LegalDocId, LegalDocument>,
);

export function getLegalDocument(id: LegalDocId): LegalDocument {
  return LEGAL_DOCUMENT_MAP[id];
}

/** Current version recorded against acceptance events for each document. */
export function legalVersion(id: LegalDocId): string {
  return LEGAL_DOCUMENT_MAP[id].version;
}

/**
 * Publication gate. Legal pages are drafts until a legal reviewer and the
 * company administrator explicitly flip this flag. Keeping the gate in code
 * means a draft can never be silently presented as an approved policy.
 */
export const LEGAL_PUBLICATION = {
  approvedForProduction: false,
  approvedBy: null as string | null,
  approvedAt: null as string | null,
  reviewNote: 'Pending review by a qualified Ugandan legal professional and company approval.',
};
