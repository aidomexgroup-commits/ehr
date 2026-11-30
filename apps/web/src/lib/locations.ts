// Location helpers for Uganda. In production these would be served by the API.
// When the API is unavailable we use a fallback tree so search, filters and
// the listing pages still render with meaningful location data.

// Uganda top towns and cities used in search dropdowns and location chips.
export const UGANDA_TOP_TOWNS = [
  { slug: 'kampala', name: 'Kampala' },
  { slug: 'nansana', name: 'Nansana' },
  { slug: 'kira', name: 'Kira' },
  { slug: 'nakawa', name: 'Nakawa' },
  { slug: 'wakiso', name: 'Wakiso town' },
  { slug: 'mbarara', name: 'Mbarara' },
  { slug: 'gulu', name: 'Gulu' },
  { slug: 'jinja', name: 'Jinja town' },
  { slug: 'mbale', name: 'Mbale' },
  { slug: 'masaka', name: 'Masaka' },
  { slug: 'soroti', name: 'Soroti' },
  { slug: 'arua', name: 'Arua' },
  { slug: 'lira', name: 'Lira' },
  { slug: 'fort-portal', name: 'Fort Portal' },
  { slug: 'kabale', name: 'Kabale' },
  { slug: 'hoima', name: 'Hoima' },
  { slug: 'kasese', name: 'Kasese' },
  { slug: 'tororo', name: 'Tororo' },
  { slug: 'iganga', name: 'Iganga' },
  { slug: 'mukono', name: 'Mukono town' },
  { slug: 'entebbe', name: 'Entebbe' },
  { slug: 'bushenyi', name: 'Bushenyi' },
  { slug: 'busoga', name: 'Busoga region' },
  { slug: 'bugisu', name: 'Bugisu region' },
  { slug: 'tooro', name: 'Tooro region' },
  { slug: 'acholi', name: 'Acholi region' },
  { slug: 'lango', name: 'Lango region' },
  { slug: 'karamoja', name: 'Karamoja region' },
];

// Kampala sub-areas and neighborhoods used for listing locality tags and filters.
export const KAMPALA_NEIGHBOURHOODS = [
  { slug: 'kampala-central', name: 'Central Kampala' },
  { slug: 'nakasero', name: 'Nakasero' },
  { slug: 'kololo', name: 'Kololo' },
  { slug: 'kamwokha', name: 'Kamwokha' },
  { slug: 'kisementi', name: 'Kisementi' },
  { slug: 'kadongo', name: 'Kadongo' },
  { slug: 'mulago', name: 'Mulago' },
  { slug: 'bulwa', name: 'Bulwa' },
  { slug: 'bwaise', name: 'Bwaise' },
  { slug: 'murchison-bay', name: 'Murchison Bay' },
  { slug: 'kisenyi', name: 'Kisenyi' },
  { slug: 'kireka', name: 'Kireka' },
  { slug: 'namasuba', name: 'Namasuba' },
  { slug: 'wakiso', name: 'Wakiso' },
  { slug: 'nansana', name: 'Nansana' },
  { slug: 'kira', name: 'Kira' },
  { slug: 'nakawa', name: 'Nakawa' },
  { slug: 'rubaga', name: 'Rubaga' },
  { slug: 'sla', name: 'Sla' },
  { slug: 'kansanga', name: 'Kansanga' },
  { slug: 'nsambya', name: 'Nsambya' },
  { slug: 'mutundwe', name: 'Mutundwe' },
  { slug: 'nahla', name: 'Nahla' },
  { slug: 'gaba', name: 'Gaba' },
  { slug: 'port-bell', name: 'Port Bell' },
  { slug: 'lazima', name: 'Lazima' },
  { slug: 'kireka-b', name: 'Kireka-B' },
  { slug: 'kira-road', name: 'Kira Road' },
  { slug: 'lugogo', name: 'Lugogo' },
  { slug: 'olung', name: 'Olung' },
  { slug: 'kira-municipality', name: 'Kira Municipality' },
  { slug: 'makindye-estates', name: 'Makindye Estates' },
  { slug: 'mabingo', name: 'Mabingo' },
  { slug: 'mpererwe', name: 'Mpererwe' },
  { slug: 'bukoto', name: 'Bukoto' },
  { slug: 'bwaise-2', name: 'Bwaise II' },
  { slug: 'kabwe', name: 'Kabwe' },
];

// Placeholder Uganda location tree returned when the API is not available.
export const DEFAULT_LOCATION_TREE = {
  country: 'Uganda',
  topTowns: UGANDA_TOP_TOWNS,
  kampalaNeighbourhoods: KAMPALA_NEIGHBOURHOODS,
  districts: [
    { slug: 'kampala-district', name: 'Kampala District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'kampala')] },
    { slug: 'wakiso-district', name: 'Wakiso District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'wakiso')] },
    { slug: 'mukono-district', name: 'Mukono District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'mukono')] },
    { slug: 'mbarara-district', name: 'Mbarara District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'mbarara')] },
    { slug: 'gulu-district', name: 'Gulu District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'gulu')] },
    { slug: 'jinja-district', name: 'Jinja District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'jinja')] },
    { slug: 'mbale-district', name: 'Mbale District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'mbale')] },
    { slug: 'masaka-district', name: 'Masaka District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'masaka')] },
    { slug: 'soroti-district', name: 'Soroti District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'soroti')] },
    { slug: 'arua-district', name: 'Arua District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'arua')] },
    { slug: 'lira-district', name: 'Lira District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'lira')] },
    { slug: 'fort-portal-district', name: 'Fort Portal District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'fort-portal')] },
    { slug: 'kabale-district', name: 'Kabale District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'kabale')] },
    { slug: 'hoima-district', name: 'Hoima District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'hoima')] },
    { slug: 'kasese-district', name: 'Kasese District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'kasese')] },
    { slug: 'tororo-district', name: 'Tororo District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'tororo')] },
    { slug: 'iganga-district', name: 'Iganga District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'iganga')] },
    { slug: 'entebbe-district', name: 'Entebbe District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'entebbe')] },
    { slug: 'bushenyi-district', name: 'Bushenyi District', topTowns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'bushenyi')] },
  ],
};

// Map a slug to a readable label. Falls back to a title-cased slug.
export function locationLabel(slug: string | undefined, fallback = 'Location'): string {
  if (!slug) return fallback;
  const bySlug = UGANDA_TOP_TOWNS.find(t => t.slug === slug);
  if (bySlug) return bySlug.name;
  const byNeighbourhood = KAMPALA_NEIGHBOURHOODS.find(n => n.slug === slug);
  if (byNeighbourhood) return byNeighbourhood.name;
  return slug
    .split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .replace(/[^a-z0-9 ]/gi, '')
    .trim() || fallback;
}

// Check whether a slug is a known top town.
export function isTopTown(slug: string): boolean {
  return UGANDA_TOP_TOWNS.some(t => t.slug === slug);
}

// Check whether a slug is a known Kampala neighborhood.
export function isKampalaNeighbourhood(slug: string): boolean {
  return KAMPALA_NEIGHBOURHOODS.some(n => n.slug === slug);
}

// Render a locality fallback label when no explicit location is given.
export function localityFallback(town: string | undefined, neighbourhood: string | undefined): string {
  const townName = locationLabel(town, 'Uganda');
  if (!neighbourhood) return townName;
  return `${neighbourhood}, ${townName}`;
}

// Search suggestions for locations. In production this comes from the API;
// here it is a simple in-memory subset for demo purposes.
export function locationSuggestions(query: string): { slug: string; name: string; type: 'town' | 'neighbourhood' }[] {
  if (!query.trim()) return [];
  const q = query.toLowerCase();
  const results: { slug: string; name: string; type: 'town' | 'neighbourhood' }[] = [];
  for (const town of UGANDA_TOP_TOWNS) {
    if (town.name.toLowerCase().includes(q) || town.slug.includes(q)) {
      results.push({ slug: town.slug, name: town.name, type: 'town' });
    }
  }
  for (const nb of KAMPALA_NEIGHBOURHOODS) {
    if (nb.name.toLowerCase().includes(q) || nb.slug.includes(q)) {
      results.push({ slug: nb.slug, name: nb.name, type: 'neighbourhood' });
    }
  }
  return results.slice(0, 12);
}

// Group towns by region for the admin or slow UI filters.
export const UGANDA_REGIONS: Record<string, { label: string; towns: typeof UGANDA_TOP_TOWNS }> = {
  central: {
    label: 'Central Uganda',
    towns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'kampala')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'wakiso')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'mukono')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'entebbe')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'nakawa')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'nansana')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'kira')!],
  },
  east: {
    label: 'Eastern Uganda',
    towns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'jinja')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'mbale')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'tororo')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'iganga')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'busoga')!],
  },
  west: {
    label: 'Western Uganda',
    towns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'mbarara')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'fort-portal')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'kasese')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'kabale')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'hoima')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'bushenyi')!],
  },
  north: {
    label: 'Northern Uganda',
    towns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'gulu')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'lira')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'soroti')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'arua')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'acholi')!, UGANDA_TOP_TOWNS.find(t => t.slug === 'lango')!],
  },
  karamoja: {
    label: 'Karamoja',
    towns: [UGANDA_TOP_TOWNS.find(t => t.slug === 'karamoja')!],
  },
};
