export type LonLat = [number, number];

export interface GeoEntry {
  status: 'ok' | 'uncertain' | 'notfound' | 'manual';
  coords?: LonLat;
  label?: string;
}

export const GEOCODER_HOST = 'photon.komoot.io';

const plain = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export interface Feature {
  geometry: { coordinates: LonLat };
  properties: { name?: string; county?: string; state?: string; country?: string; osm_key?: string };
}

/** Prefers towns and administrative areas; flags a result whose name differs from the requested one. */
export function pickResult(place: string, features: Feature[]): GeoEntry {
  const wanted = plain(place.split(',')[0]);
  const isArea = (f: Feature) => f.properties.osm_key === 'place' || f.properties.osm_key === 'boundary';
  const sameName = (f: Feature) => plain(f.properties.name ?? '') === wanted;
  const best =
    features.find((f) => isArea(f) && sameName(f)) ?? features.find(sameName) ??
    features.find(isArea) ?? features[0];
  if (!best) return { status: 'notfound' };
  const { name, county, state, country } = best.properties;
  return {
    status: sameName(best) ? 'ok' : 'uncertain',
    coords: best.geometry.coordinates,
    label: [name, county ?? state, country].filter(Boolean).join(', '),
  };
}

export async function geocode(place: string): Promise<GeoEntry> {
  const res = await fetch(`https://${GEOCODER_HOST}/api/?limit=8&q=${encodeURIComponent(place)}`);
  if (!res.ok) throw new Error(`Geocoder: HTTP ${res.status}`);
  return pickResult(place, (await res.json()).features);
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
