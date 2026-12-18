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

// Free stock photos (Unsplash and Pexels) downloaded to /assets/houses/.
// Each category has its own photo so no two cards show the same image.
const IMG = {
  singleRoom: '/assets/houses/single-room.jpg',
  doubleRoom: '/assets/houses/double-room.jpg',
  sharedRoom: '/assets/houses/shared-room.jpg',
  nonSelfContained: '/assets/houses/non-self-contained.jpg',
  selfContained: '/assets/houses/self-contained.jpg',
  bedsitter: '/assets/houses/bedsitter.jpg',
  studio: '/assets/houses/studio.jpg',
  apartment: '/assets/houses/apartment.jpg',
  familyHouse: '/assets/houses/family-house.jpg',
  bungalow: '/assets/houses/bungalow.jpg',
  mansion: '/assets/houses/mansion.jpg',
  guestHouse: '/assets/houses/guest-house.jpg',
  airbnb: '/assets/houses/airbnb.jpg',
  furnishedApartment: '/assets/houses/furnished-apartment.jpg',
  holidayRental: '/assets/houses/holiday-rental.jpg',
  shop: '/assets/houses/shop.jpg',
  office: '/assets/houses/office.jpg',
  warehouse: '/assets/houses/warehouse.jpg',
  commercialBuilding: '/assets/houses/commercial-building.jpg',
} as const;

export const CATEGORY_GROUPS: CategoryGroup[] = [
  {
    id: 'residential',
    title: 'Residential rentals',
    description: 'Affordable rooms, bedsitters, apartments and family homes across Uganda.',
    categories: [
      { slug: 'single-room', name: 'Single Rooms', group: 'residential', image: IMG.singleRoom, imageAlt: 'Simple bedroom in a rental home' },
      { slug: 'double-room', name: 'Double Rooms', group: 'residential', image: IMG.doubleRoom, imageAlt: 'Double room with a bed and sitting space' },
      { slug: 'shared-room', name: 'Shared Rooms', group: 'residential', image: IMG.sharedRoom, imageAlt: 'Shared living room in a rental home' },
      { slug: 'non-self-contained', name: 'Non-Self-Contained Rooms', group: 'residential', image: IMG.nonSelfContained, imageAlt: 'Rental houses in a residential compound' },
      { slug: 'self-contained', name: 'Self-Contained Rooms', group: 'residential', image: IMG.selfContained, imageAlt: 'Self-contained house exterior' },
      { slug: 'bedsitter', name: 'Bedsitters', group: 'residential', image: IMG.bedsitter, imageAlt: 'Bedsitter interior with living area' },
      { slug: 'studio', name: 'Studios', group: 'residential', image: IMG.studio, imageAlt: 'Studio apartment interior' },
      { slug: 'apartment', name: 'Apartments', group: 'residential', image: IMG.apartment, imageAlt: 'Apartment building with balconies' },
      { slug: 'family-house', name: 'Family Houses', group: 'residential', image: IMG.familyHouse, imageAlt: 'Family house exterior' },
      { slug: 'bungalow', name: 'Bungalows', group: 'residential', image: IMG.bungalow, imageAlt: 'Bungalow house with a red roof' },
      { slug: 'mansion', name: 'Mansions', group: 'residential', image: IMG.mansion, imageAlt: 'Large residential house' },
    ],
  },
  {
    id: 'short-stay',
    title: 'Short stays',
    description: 'Guest houses, furnished apartments and holiday rentals for short visits.',
    categories: [
      { slug: 'guest-house', name: 'Guest Houses', group: 'short-stay', image: IMG.guestHouse, imageAlt: 'Guest house with a pool' },
      { slug: 'airbnb', name: 'Airbnb', group: 'short-stay', image: IMG.airbnb, imageAlt: 'Short-stay living room' },
      { slug: 'furnished-apartment', name: 'Furnished Apartments', group: 'short-stay', image: IMG.furnishedApartment, imageAlt: 'Furnished apartment living room' },
      { slug: 'holiday-rental', name: 'Holiday Rentals', group: 'short-stay', image: IMG.holidayRental, imageAlt: 'Holiday rental house with an outdoor area' },
    ],
  },
  {
    id: 'commercial',
    title: 'Commercial rentals',
    description: 'Shops, offices, warehouses and commercial buildings for businesses.',
    categories: [
      { slug: 'shop', name: 'Shops', group: 'commercial', image: IMG.shop, imageAlt: 'Shop interior with shelves of goods' },
      { slug: 'office', name: 'Offices', group: 'commercial', image: IMG.office, imageAlt: 'Office workspace with desks' },
      { slug: 'warehouse', name: 'Warehouses', group: 'commercial', image: IMG.warehouse, imageAlt: 'Warehouse storage racks' },
      { slug: 'commercial-building', name: 'Commercial Buildings', group: 'commercial', image: IMG.commercialBuilding, imageAlt: 'Commercial building exterior' },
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
