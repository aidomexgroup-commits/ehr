// Property category taxonomy used by the homepage, category grid and filters.
//
// Images are taken from the approved asset set supplied by the company and are
// illustrative of the category only. They must never be presented as a real,
// currently available property.

export type CategoryGroupId = 'residential' | 'short-stay' | 'commercial';

export interface CategoryGroup {
  id: CategoryGroupId;
  title: string;
  description: string;
  categories: PropertyCategory[];
}

export interface PropertyCategory {
  slug: string;
  name: string;
  group: CategoryGroupId;
  image: string;
  imageAlt: string;
}

const IMG = {
  rowHouses: '/assets/Golden-Hour Row Houses.png',
  hillside: '/assets/Golden-Hour Hillside Settlement.png',
  colourful: '/assets/Colorful Self-Contained Urban Home-2.png',
  shops: '/assets/Vibrant Urban Market Shops.png',
  photoA: '/assets/a0e08bfe-7d70-403b-8109-cbf4a004da89.png',
  photoB: '/assets/3ab373ea-94d8-4ab5-ac77-a74abfcecb58.png',
} as const;

export const CATEGORY_GROUPS: CategoryGroup[] = [
  {
    id: 'residential',
    title: 'Residential rentals',
    description: 'Affordable rooms, bedsitters, apartments and family homes across Uganda.',
    categories: [
      { slug: 'single-room', name: 'Single Rooms', group: 'residential', image: IMG.hillside, imageAlt: 'Hillside settlement of homes' },
      { slug: 'double-room', name: 'Double Rooms', group: 'residential', image: IMG.colourful, imageAlt: 'Colourful self-contained home' },
      { slug: 'shared-room', name: 'Shared Rooms', group: 'residential', image: IMG.photoA, imageAlt: 'Shared residential property' },
      { slug: 'non-self-contained', name: 'Non-Self-Contained Rooms', group: 'residential', image: IMG.rowHouses, imageAlt: 'Row of rental houses' },
      { slug: 'self-contained', name: 'Self-Contained Rooms', group: 'residential', image: IMG.colourful, imageAlt: 'Self-contained urban home' },
      { slug: 'bedsitter', name: 'Bedsitters', group: 'residential', image: IMG.photoB, imageAlt: 'Bedsitter rental property' },
      { slug: 'studio', name: 'Studios', group: 'residential', image: IMG.rowHouses, imageAlt: 'Studio rental in a row of houses' },
      { slug: 'apartment', name: 'Apartments', group: 'residential', image: IMG.colourful, imageAlt: 'Apartment building' },
      { slug: 'family-house', name: 'Family Houses', group: 'residential', image: IMG.hillside, imageAlt: 'Family homes on a hillside' },
      { slug: 'bungalow', name: 'Bungalows', group: 'residential', image: IMG.rowHouses, imageAlt: 'Bungalow-style rental homes' },
      { slug: 'mansion', name: 'Mansions', group: 'residential', image: IMG.photoB, imageAlt: 'Large residential property' },
    ],
  },
  {
    id: 'short-stay',
    title: 'Short stays',
    description: 'Guest houses, furnished apartments and holiday rentals for short visits.',
    categories: [
      { slug: 'guest-house', name: 'Guest Houses', group: 'short-stay', image: IMG.colourful, imageAlt: 'Guest house building' },
      { slug: 'airbnb', name: 'Airbnb', group: 'short-stay', image: IMG.rowHouses, imageAlt: 'Short-stay home' },
      { slug: 'furnished-apartment', name: 'Furnished Apartments', group: 'short-stay', image: IMG.photoA, imageAlt: 'Furnished apartment' },
      { slug: 'holiday-rental', name: 'Holiday Rentals', group: 'short-stay', image: IMG.hillside, imageAlt: 'Holiday rental in a hillside setting' },
    ],
  },
  {
    id: 'commercial',
    title: 'Commercial rentals',
    description: 'Shops, offices, warehouses and commercial buildings for businesses.',
    categories: [
      { slug: 'shop', name: 'Shops', group: 'commercial', image: IMG.shops, imageAlt: 'Busy street of shops' },
      { slug: 'office', name: 'Offices', group: 'commercial', image: IMG.photoB, imageAlt: 'Office premises' },
      { slug: 'warehouse', name: 'Warehouses', group: 'commercial', image: IMG.rowHouses, imageAlt: 'Warehouse premises' },
      { slug: 'commercial-building', name: 'Commercial Buildings', group: 'commercial', image: IMG.shops, imageAlt: 'Commercial building and market street' },
    ],
  },
];

export const ALL_CATEGORIES: PropertyCategory[] = CATEGORY_GROUPS.flatMap((group) => group.categories);

export const CATEGORY_LABEL: Record<string, string> = ALL_CATEGORIES.reduce(
  (acc, category) => {
    acc[category.slug] = category.name;
    return acc;
  },
  {} as Record<string, string>,
);

/** Human label for a category id, falling back to a readable slug. */
export function categoryLabel(slug: string | undefined): string {
  if (!slug) return 'Rental';
  if (CATEGORY_LABEL[slug]) return CATEGORY_LABEL[slug];
  return slug
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
