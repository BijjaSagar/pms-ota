// Per-property competitor set for Performance Overview / Analytics.
// Stored locally for now (API-ready shape); swap these helpers with API calls later.
const STORAGE_PREFIX = 'triponx.partner.competitors.';
export const MIN_COMPETITORS = 5;
const DEFAULT_IMAGE = '/hotel-placeholder.svg';
const IMAGES = [
  '/competitor-1.svg',
  '/competitor-2.svg',
  '/competitor-3.svg',
  '/competitor-4.svg',
  '/competitor-5.svg',
  '/competitor-6.svg',
];

const clean = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');
const slug = (value) => clean(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'competitor';
const imageFor = (index = 0, image) => clean(image) || IMAGES[Math.abs(index) % IMAGES.length] || DEFAULT_IMAGE;

const normalizeCompetitor = (item, index = 0, fallbackCity = 'Nearby') => {
  const name = clean(item?.name);
  if (!name) return null;
  const location = clean(item?.location || item?.city || fallbackCity);
  const address = clean(item?.address) || location || fallbackCity;
  return {
    id: clean(item?.id) || `comp-${slug(name)}-${index + 1}`,
    name,
    location,
    address,
    image: imageFor(index, item?.image),
    source: item?.source === 'suggested' ? 'suggested' : item?.source === 'manual' ? 'manual' : 'seed',
  };
};

const dedupe = (items, fallbackCity) => {
  const seen = new Set();
  const out = [];
  items.forEach((item, index) => {
    const normalized = normalizeCompetitor(item, index, fallbackCity);
    if (!normalized) return;
    const key = normalized.name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(normalized);
  });
  return out;
};

const cityOf = (property) => clean(property?.city || property?.basic?.city || property?.location?.city || 'your area');
const typeOf = (property) => clean(property?.typeLabel || property?.type || 'hotel').toLowerCase();

function seedCompetitors(property) {
  const city = cityOf(property);
  const type = typeOf(property);
  const label = type.includes('resort') ? 'Resort' : type.includes('villa') ? 'Villa' : type.includes('apartment') ? 'Suites' : 'Hotel';
  const names = [
    { name: `${city} Grand ${label}`, address: `Central ${city}` },
    { name: `${city} Central Stay`, address: `Main Road, ${city}` },
    { name: `${city} Comfort Inn`, address: `Station Area, ${city}` },
    { name: `${city} Royal ${label}`, address: `Lake View Road, ${city}` },
    { name: `${city} Parkview ${label}`, address: `Park Street, ${city}` },
    { name: `${city} Signature Suites`, address: `Business District, ${city}` },
  ];
  return names.slice(0, MIN_COMPETITORS).map((item, index) => ({
    id: `seed-${index + 1}-${slug(item.name)}`,
    name: item.name,
    location: city,
    address: item.address,
    image: imageFor(index),
    source: 'seed',
  }));
}

function suggestionPool(property) {
  const city = cityOf(property);
  const type = typeOf(property);
  const label = type.includes('resort') ? 'Resort' : type.includes('villa') ? 'Retreat' : type.includes('apartment') ? 'Residences' : 'Hotel';
  const names = [
    { name: `${city} Grand ${label}`, address: `Central ${city}` },
    { name: `${city} Central Stay`, address: `Main Road, ${city}` },
    { name: `${city} Comfort Inn`, address: `Station Area, ${city}` },
    { name: `${city} Royal ${label}`, address: `Lake View Road, ${city}` },
    { name: `${city} Parkview ${label}`, address: `Park Street, ${city}` },
    { name: `${city} Signature Suites`, address: `Business District, ${city}` },
    { name: `${city} Lakeview ${label}`, address: `Lake Side, ${city}` },
    { name: `${city} Business ${label}`, address: `Market Road, ${city}` },
    { name: `${city} Riverside Stay`, address: `Riverside Avenue, ${city}` },
    { name: `${city} Elite ${label}`, address: `City Center, ${city}` },
    { name: `The ${city} Palace`, address: `Old Town, ${city}` },
    { name: `${city} Urban Retreat`, address: `Ring Road, ${city}` },
  ];
  return dedupe(names.map((item, index) => ({
    id: `suggest-${index + 1}-${slug(item.name)}`,
    ...item,
    location: city,
    image: imageFor(index + 2),
    source: 'suggested',
  })), city);
}

function storageKey(propertyId) {
  return `${STORAGE_PREFIX}${propertyId || 'current'}`;
}

export function getCompetitors(propertyId, property) {
  const city = cityOf(property);
  try {
    const raw = window.localStorage.getItem(storageKey(propertyId));
    if (raw) {
      const parsed = JSON.parse(raw);
      const list = dedupe(Array.isArray(parsed) ? parsed : [], city);
      if (list.length >= MIN_COMPETITORS) return list;
    }
  } catch {
    // ignore bad local data
  }
  const seeded = seedCompetitors(property);
  try { window.localStorage.setItem(storageKey(propertyId), JSON.stringify(seeded)); } catch { /* ignore */ }
  return seeded;
}

export function saveCompetitors(propertyId, competitors, property) {
  const list = dedupe(competitors, cityOf(property));
  try { window.localStorage.setItem(storageKey(propertyId), JSON.stringify(list)); } catch { /* ignore */ }
  return list;
}

export function suggestCompetitors(property, selected = [], query = '') {
  const city = cityOf(property);
  const needle = clean(query).toLowerCase();
  const selectedNames = new Set(dedupe(selected, city).map((item) => item.name.toLowerCase()));
  const available = suggestionPool(property).filter((item) => !selectedNames.has(item.name.toLowerCase()));
  const matches = needle
    ? available.filter((item) => [item.name, item.address, item.location].some((value) => clean(value).toLowerCase().includes(needle)))
    : available;
  return matches.slice(0, 6);
}

export function canRemoveCompetitor(competitors) {
  return dedupe(competitors).length > MIN_COMPETITORS;
}
