export type LonLat = [number, number];

export interface GeoEntry {
  status: 'ok' | 'uncertain' | 'notfound' | 'manual';
  coords?: LonLat;
  label?: string;
}

export const GEOCODER_HOSTS = 'data.geopf.fr (IGN), nominatim.openstreetmap.org, photon.komoot.io';

const plain = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export interface Feature {
  geometry: { coordinates: LonLat };
  properties: { name?: string; county?: string; state?: string; country?: string; osm_key?: string };
}

/** Prefers towns of the right name, then the one in the right county or region. */
export function pickResult(place: string, features: Feature[]): GeoEntry {
  const [town, ...rest] = place.split(',').map(plain);
  const isArea = (f: Feature) => f.properties.osm_key === 'place' || f.properties.osm_key === 'boundary';
  const sameName = (f: Feature) => {
    const name = plain(f.properties.name ?? '');
    return name === town || name === `${town} arrondissement`;
  };
  const inRegion = (f: Feature) =>
    [f.properties.county, f.properties.state, f.properties.country].filter((x) => x && rest.includes(plain(x))).length;
  const score = (f: Feature) => (sameName(f) ? 100 : 0) + (isArea(f) ? 10 : 0) + inRegion(f);
  const best = [...features].sort((a, b) => score(b) - score(a))[0];
  if (!best) return { status: 'notfound' };
  const { name, county, state, country } = best.properties;
  return {
    status: sameName(best) ? 'ok' : 'uncertain',
    coords: best.geometry.coordinates,
    label: [name, county ?? state, country].filter(Boolean).join(', '),
  };
}

/** Drops what does not help a search: "[Hamlet] -", a leading "(remark)," and postcodes. */
export const cleanPlace = (place: string) =>
  place
    .replace(/^\s*\[[^\]]*\]\s*-\s*/, '')
    .split(',')
    .map((part) => part.trim())
    .filter((part, i) => part && !(i === 0 && /^\(.*\)$/.test(part)) && !/^\d{5}$/.test(part))
    .join(', ');

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson(url: string) {
  for (let attempt = 1; ; attempt++) {
    let status = 0;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      status = res.status;
      if (res.ok) return await res.json();
      throw new Error(`HTTP ${status}`);
    } catch (error) {
      // A refusal (4xx) will not change by insisting.
      if (attempt >= 2 || (status >= 400 && status < 500)) throw error;
      await pause(2000);
    }
  }
}

interface Service { search: (query: string, lang: string) => Promise<Feature[]>; failures: number }

/** French official geocoder: communes only, very reliable. */
const ign: Service = {
  failures: 0,
  async search(query) {
    const town = query.split(',')[0].replace(/ \d{1,2}(er|e)$/, '');
    const data = await getJson(`https://data.geopf.fr/geocodage/search?type=municipality&limit=10&q=${encodeURIComponent(town)}`);
    return data.features.map((f: { geometry: Feature['geometry']; properties: { name: string; context?: string } }) => {
      const [, county, state] = (f.properties.context ?? '').split(',').map((x) => x.trim());
      return { geometry: f.geometry, properties: { name: f.properties.name, county, state, country: 'France', osm_key: 'place' } };
    });
  },
};

/** "Village, Province, Region, Country" often fails where "Village, Country" succeeds. */
export function queriesFor(query: string): string[] {
  const parts = query.split(', ');
  return parts.length > 2 ? [query, `${parts[0]}, ${parts.at(-1)}`] : [query];
}

const nominatim: Service = {
  failures: 0,
  async search(query, lang) {
    await pause(1100); // usage policy: at most one request per second
    query = query.replace(/^Paris (\d{1,2}(er|e)),/, 'Paris $1 Arrondissement,');
    const list = await getJson('https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=8' +
      `&accept-language=${encodeURIComponent(lang)}&q=${encodeURIComponent(query)}`);
    return list.map((r: { lon: string; lat: string; name?: string; category?: string; address?: Record<string, string> }) => ({
      geometry: { coordinates: [Number(r.lon), Number(r.lat)] },
      properties: { name: r.name, county: r.address?.county, state: r.address?.state, country: r.address?.country, osm_key: r.category },
    }));
  },
};

const photon: Service = {
  failures: 0,
  async search(query, lang) {
    const language = ['de', 'en', 'fr'].includes(lang) ? lang : 'default';
    return (await getJson(`https://photon.komoot.io/api/?limit=8&lang=${language}&q=${encodeURIComponent(query)}`)).features;
  },
};

/**
 * Asks each service in turn until one is sure. A service that keeps failing is left alone
 * until the page is reloaded. Throws only if none answers.
 */
export async function geocode(place: string, lang = 'en'): Promise<GeoEntry> {
  const query = cleanPlace(place);
  const services = /,\s*France$/i.test(query) ? [ign, nominatim, photon] : [nominatim, photon];
  let doubtful: GeoEntry | undefined;
  let failure: unknown = new Error('No geocoding service available');
  for (const service of services) {
    if (service.failures >= 3) continue;
    try {
      // The IGN service already searches by town name only.
      for (const q of service === ign ? [query] : queriesFor(query)) {
        const result = pickResult(query, await service.search(q, lang));
        service.failures = 0;
        if (result.status === 'ok') return result;
        if (!doubtful || doubtful.status === 'notfound') doubtful = result;
        if (result.status !== 'notfound') break;
      }
    } catch (error) {
      service.failures++;
      failure = error;
    }
  }
  if (doubtful) return doubtful;
  throw failure;
}

export interface AddressHit { label: string; town: string; country: string; coords: LonLat }

const plainName = (name: string) =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !['le', 'la', 'les'].includes(w)).join(' ');

/** A place bearing exactly the typed name comes before streets named after it elsewhere. */
export function namedFirst<T extends { label: string }>(query: string, hits: T[]) {
  const wanted = plainName(query);
  const other = (h: T) => Number(plainName(h.label.split(',')[0]) !== wanted);
  return [...hits].sort((a, b) => other(a) - other(b));
}

/** Searches an address anywhere in the world (IGN for France, Nominatim everywhere). On demand only. */
export async function searchAddress(query: string, lang = 'en'): Promise<AddressHit[]> {
  const french = async (): Promise<AddressHit[]> => {
    const data = await getJson(`https://data.geopf.fr/geocodage/search?limit=4&q=${encodeURIComponent(query)}`);
    return data.features
      .filter((f: { properties: { score: number } }) => f.properties.score > 0.55)
      .map((f: { geometry: { coordinates: LonLat }; properties: { label: string; city: string } }) =>
        ({ label: f.properties.label, town: f.properties.city, country: 'France', coords: f.geometry.coordinates }));
  };
  const world = async (): Promise<AddressHit[]> => {
    const list = await getJson('https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5' +
      `&accept-language=${encodeURIComponent(lang)}&q=${encodeURIComponent(query)}`);
    return list.map((r: { lon: string; lat: string; display_name: string; name?: string; address?: Record<string, string> }) => ({
      label: r.display_name,
      town: r.address?.city ?? r.address?.town ?? r.address?.village ?? r.address?.municipality ?? r.name ?? '',
      country: r.address?.country ?? '',
      coords: [Number(r.lon), Number(r.lat)] as LonLat,
    }));
  };
  const results = await Promise.allSettled([french(), world()]);
  if (results.every((r) => r.status === 'rejected')) throw new Error('No geocoding service available');
  return namedFirst(query, results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))).slice(0, 7);
}

export function distanceKm(a: LonLat, b: LonLat): number {
  const rad = Math.PI / 180;
  const x = Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(((b[0] - a[0]) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

/** Very coarse land masses, only used to guess whether a trip crossed the sea. */
export function landmass([lon, lat]: LonLat): string {
  if (lon < -30) return 'americas';
  if (lon > 110 && lat < -8) return 'oceania';
  if (lat >= 38.6 && lat <= 40.2 && lon >= 1.1 && lon <= 4.4) return 'balearics';
  if (lat >= 41.3 && lat <= 43.05 && lon >= 8.5 && lon <= 9.6) return 'corsica';
  if (lat >= 49.9 && lat <= 59 && lon >= -10.7 && lon <= 1.8 && !(lat < 51.05 && lon > 1.4)) return 'isles';
  if (lon > -18 && lon < 35 && (lat < 35.9 || (lat < 37.4 && lon > -1 && lon < 11.5))) return 'africa';
  return 'eurasia';
}

export const MODES = { walk: '🚶', horse: '🐎', train: '🚂', car: '🚗', boat: '⛵', plane: '✈️' } as const;
export type Mode = keyof typeof MODES;

export function guessMode(a: LonLat, b: LonLat, year?: number): Mode {
  const km = distanceKm(a, b);
  if (landmass(a) !== landmass(b)) return year && year >= 1970 ? 'plane' : 'boat';
  if (km < 40) return 'walk';
  if (!year || year < 1850) return 'horse';
  return year < 1955 ? 'train' : 'car';
}

/** A gentle curve between two points. */
export function arc(a: LonLat, b: LonLat, steps = 100): LonLat[] {
  const c = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * 0.15, (a[1] + b[1]) / 2 + (b[0] - a[0]) * 0.15];
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, u = 1 - t;
    return [0, 1].map((j) => u * u * a[j] + 2 * u * t * c[j] + t * t * b[j]) as LonLat;
  });
}
