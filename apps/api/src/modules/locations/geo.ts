// US place lookup for job search (docs/job-search-filters.md): City / State autocomplete,
// turning "Austin, TX" or "Austin, Texas, United States" into coordinates, and distances.
// Everything runs from a bundled GeoNames list; no request leaves the server.
// Author: Ryan Naidji
import { US_CITIES_TSV } from './us-cities.data';

export const US_STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
  RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
  VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  PR: 'Puerto Rico',
};

export type City = { name: string; state: string; lat: number; lng: number; population: number; key: string };
export type Suggestion = { label: string; type: 'city' | 'state'; city?: string; state: string };
export type Place = { state: string; city?: string; lat?: number; lng?: number };

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
// Common spellings: "St. Louis" = "Saint Louis", "Ft Worth" = "Fort Worth"
const alias = (s: string) => s.replace(/^st /, 'saint ').replace(/^ft /, 'fort ').replace(/^mt /, 'mount ');

const STATE_BY_NAME = new Map(Object.entries(US_STATES).map(([code, name]) => [fold(name), code]));

let cities: City[] | null = null;
let byKey: Map<string, City> | null = null;

function load() {
  if (cities) return;
  cities = US_CITIES_TSV.split('\n').map((line) => {
    const [name, state, lat, lng, population] = line.split('\t');
    return { name: name!, state: state!, lat: Number(lat), lng: Number(lng), population: Number(population), key: alias(fold(name!)) };
  });
  byKey = new Map();
  // The list is sorted by population, so the first match is the biggest place with that name
  for (const c of cities) if (!byKey.has(`${c.key}|${c.state}`)) byKey.set(`${c.key}|${c.state}`, c);
}

/** "TX", "Texas" or "texas" -> "TX". */
export function stateCode(value: string): string | undefined {
  const v = value.trim();
  if (/^[A-Za-z]{2}$/.test(v) && US_STATES[v.toUpperCase()]) return v.toUpperCase();
  return STATE_BY_NAME.get(fold(v));
}

/** Read a free-text US location: "Austin, TX 78701", "Austin, Texas, United States", "Texas". */
export function parsePlace(text: string | null | undefined): Place | null {
  if (!text) return null;
  load();
  const parts = text
    .split(',')
    .map((p) => p.trim().replace(/\s+\d{5}(-\d{4})?$/, '')) // drop a ZIP code
    .filter((p) => p && !/^(united states|usa|us|united states of america)$/i.test(p));
  if (parts.length === 0) return null;
  if (parts.length === 1) {
    const st = stateCode(parts[0]!);
    if (st) return { state: st };
    // A bare city name: the biggest US place with that name
    const key = alias(fold(parts[0]!));
    const city = cities!.find((c) => c.key === key);
    return city ? { state: city.state, city: city.name, lat: city.lat, lng: city.lng } : null;
  }
  const st = stateCode(parts[1]!);
  if (!st) return null;
  const city = byKey!.get(`${alias(fold(parts[0]!))}|${st}`);
  return city ? { state: st, city: city.name, lat: city.lat, lng: city.lng } : { state: st, city: parts[0] };
}

/** City / State suggestions for what the user typed, biggest places first. */
export function suggest(query: string, limit = 8): Suggestion[] {
  load();
  const [cityPart = '', statePart = ''] = query.split(',').map((s) => s.trim());
  const q = alias(fold(cityPart));
  if (!q) return [];
  const stateFilter = statePart ? statePart.toUpperCase() : '';
  const stateMatches = (code: string) =>
    !stateFilter || code.startsWith(stateFilter) || fold(US_STATES[code] ?? '').startsWith(fold(statePart));

  const out: Suggestion[] = [];
  if (!statePart) {
    for (const [code, name] of Object.entries(US_STATES)) {
      if (fold(name).startsWith(q) || code.toLowerCase() === q) out.push({ label: name, type: 'state', state: code });
    }
  }
  for (const c of cities!) {
    if (out.length >= limit) break;
    if (c.key.startsWith(q) && stateMatches(c.state)) out.push({ label: `${c.name}, ${c.state}`, type: 'city', city: c.name, state: c.state });
  }
  return out.slice(0, limit);
}

/** The biggest nearby place for browser coordinates ("Your location"), within 30 miles. */
export function nearest(lat: number, lng: number): Suggestion | null {
  load();
  let best: City | null = null;
  let bestScore = Infinity;
  for (const c of cities!) {
    if (Math.abs(c.lat - lat) > 0.5 || Math.abs(c.lng - lng) > 0.6) continue; // cheap box first
    const miles = milesBetween({ lat, lng }, c);
    if (miles > 30) continue;
    // Prefer the town the user is in, but a big city a few miles away beats a tiny suburb
    const score = miles - Math.log10(Math.max(c.population, 1000)) * 2;
    if (score < bestScore) { bestScore = score; best = c; }
  }
  return best ? { label: `${best.name}, ${best.state}`, type: 'city', city: best.name, state: best.state } : null;
}

/** Great-circle distance in miles. */
export function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
