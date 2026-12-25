/** Pictures strictly tied to one address: aerial views, street photos, files named after the street. */
import { distanceKm, searchAddress, type LonLat } from './geo';

const FILLERS = new Set(['rue', 'place', 'avenue', 'boulevard', 'chemin', 'route', 'impasse', 'allee', 'quai', 'cours',
  'de', 'des', 'du', 'la', 'le', 'les', 'l', 'd', 'aux', 'au', 'bis', 'ter', 'street', 'road', 'calle']);

export const words = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Words that identify a street: without its number, kind of way and articles. */
export const streetWords = (address: string) => words(address).filter((w) => !FILLERS.has(w) && !/^\d+$/.test(w));

const containsAll = (text: string, wanted: string[]) => {
  const have = new Set(words(text));
  return wanted.every((w) => have.has(w));
};

export interface Located { coords: LonLat; level: 'house' | 'street' }

interface Hit { label: string; town: string; coords: LonLat }

/**
 * A label also lists the district and region, often named after a big city nearby: only the town of the
 * answer counts, or a smaller area written before it (a former commune now part of it).
 */
function inTown(hit: Hit, town: string) {
  const name = words(town).join(' ');
  const parts = hit.label.split(',').map((p) => words(p).join(' '));
  const main = words(hit.town).join(' ');
  return main === name || parts.slice(0, Math.max(parts.indexOf(main), 0)).includes(name);
}

/** Accepts a geocoder answer only when it names the same street in the same town. */
export function matchAddress(address: string, town: string, hits: Hit[]): Located | undefined {
  const street = streetWords(address);
  if (!street.length) return undefined;
  const number = /^\s*(\d+)/.exec(address)?.[1];
  const good = hits.filter((h) => containsAll(h.label, street) && inTown(h, town));
  const house = number ? good.find((h) => words(h.label)[0] === number) : undefined;
  const best = house ?? good[0];
  return best && { coords: best.coords, level: house ? 'house' : 'street' };
}

export async function locateAddress(address: string, town: string, lang: string) {
  return matchAddress(address, town, await searchAddress(`${address}, ${town}`, lang));
}

/**
 * A search result only names the commune: what was typed for a smaller place in it (hamlet, district,
 * seaside resort) has to be kept. Returns that name, or nothing when the commune itself was typed.
 */
export function localityOf(typed: string, commune: string, label: string) {
  const name = typed.split(',')[0].trim();
  const own = words(name);
  if (!own.length || own.join(' ') === words(commune).join(' ')) return undefined;
  return containsAll(name, words(commune)) || containsAll(label, own) ? name : undefined;
}

const DEGREE = 111_320;
const box = ([lon, lat]: LonLat, halfWidth: number, halfHeight: number) => {
  const dx = halfWidth / (DEGREE * Math.cos((lat * Math.PI) / 180));
  const dy = halfHeight / DEGREE;
  return [lon - dx, lat - dy, lon + dx, lat + dy].join(',');
};

/** IGN aerial picture centred on a point (France). */
export function aerialUrl(at: LonLat, old: boolean) {
  const layer = `ORTHOIMAGERY.ORTHOPHOTOS${old ? '.1950-1965' : ''}`;
  return 'https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&STYLES=normal&CRS=CRS:84' +
    `&LAYERS=${layer}&BBOX=${box(at, 50, 35)}&WIDTH=480&HEIGHT=336&FORMAT=image/png`;
}

/** Compass direction from one point to another, in degrees. */
export function bearing(from: LonLat, to: LonLat) {
  const dx = (to[0] - from[0]) * Math.cos((from[1] * Math.PI) / 180);
  return (Math.atan2(dx, to[1] - from[1]) * 180 / Math.PI + 360) % 360;
}

export interface StreetPhoto { thumb: string; page: string; metres: number; year: string; credit: string }

/** Panoramax street photos taken close by and looking towards the point. */
export async function streetPhotos(at: LonLat): Promise<StreetPhoto[]> {
  const res = await fetch(`https://api.panoramax.xyz/api/search?limit=100&bbox=${box(at, 60, 60)}`);
  if (!res.ok) throw new Error('Panoramax');
  const data = await res.json();
  const found: StreetPhoto[] = [];
  for (const f of data.features ?? []) {
    const p = f.properties;
    const from = f.geometry.coordinates as LonLat;
    const metres = Math.round(distanceKm(from, at) * 1000);
    const azimuth = p['view:azimuth'];
    const round = p['pers:interior_orientation']?.field_of_view === 360;
    const off = azimuth === undefined ? 180 : Math.abs(((bearing(from, at) - azimuth + 540) % 360) - 180);
    if (!round && off > 45 && metres > 8) continue;
    found.push({
      thumb: f.assets.thumb.href,
      page: `https://api.panoramax.xyz/?focus=pic&pic=${encodeURIComponent(f.id)}`,
      metres,
      year: String(p.datetime ?? '').slice(0, 4),
      credit: [f.providers?.at(-1)?.name, p.license].filter(Boolean).join(', '),
    });
  }
  // One photo every few metres: successive shots of a car ride look alike.
  return found.sort((a, b) => a.metres - b.metres)
    .filter((x, i, all) => all.findIndex((y) => Math.abs(y.metres - x.metres) < 6) === i)
    .slice(0, 4);
}
