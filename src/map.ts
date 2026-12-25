import type { FeatureCollection } from 'geojson';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { arc, type LonLat } from './geo';

export interface Line { coords: LonLat[]; color: string }
export interface Pin { at: LonLat; el: HTMLElement }

const collection = (lines: Line[]): FeatureCollection => ({
  type: 'FeatureCollection',
  features: lines.map((l) => ({
    type: 'Feature', properties: { color: l.color }, geometry: { type: 'LineString', coordinates: l.coords },
  })),
});

export class MapView {
  private map: maplibregl.Map;
  private markers: maplibregl.Marker[] = [];
  private lines: Line[] = [];
  private old = '';
  private language = 'en';
  private ready = false;
  private stopAnimation = () => {};

  constructor(container: HTMLElement, onClick: (at: LonLat) => void) {
    this.map = new maplibregl.Map({
      container, style: 'https://tiles.openfreemap.org/styles/positron', center: [2, 45], zoom: 4,
      attributionControl: { compact: true },
    });
    this.map.on('click', (e) => onClick([e.lngLat.lng, e.lngLat.lat]));
    this.map.on('load', () => {
      this.map.addSource('lines', { type: 'geojson', data: collection(this.lines) });
      this.map.addLayer({
        id: 'lines', type: 'line', source: 'lines', layout: { 'line-cap': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-dasharray': [2, 1.5] },
      });
      this.ready = true;
      this.setAerial(this.old);
      this.setLanguage(this.language);
    });
  }

  /** Shows the aerial tiles of a period under the route, or none. */
  setAerial(tiles: string) {
    this.old = tiles;
    if (!this.ready) return;
    const source = this.map.getSource('old') as maplibregl.RasterTileSource | undefined;
    if (!tiles) {
      if (source) { this.map.removeLayer('old'); this.map.removeSource('old'); }
    } else if (source) {
      source.setTiles([tiles]);
    } else {
      this.map.addSource('old', { type: 'raster', tileSize: 256, attribution: '© IGN', tiles: [tiles] });
      // Seen from far away the old surveys are only a grey patchwork.
      this.map.addLayer({ id: 'old', type: 'raster', source: 'old', minzoom: 11 }, 'lines');
    }
  }

  setLanguage(code: string) {
    this.language = code;
    if (!this.ready) return;
    for (const layer of this.map.getStyle().layers) {
      if (layer.type !== 'symbol' || !JSON.stringify(layer.layout?.['text-field'] ?? '').includes('name')) continue;
      this.map.setLayoutProperty(layer.id, 'text-field',
        ['coalesce', ['get', `name:${code.slice(0, 2)}`], ['get', 'name:latin'], ['get', 'name']]);
    }
  }

  setLines(lines: Line[]) {
    this.lines = lines;
    if (this.ready) (this.map.getSource('lines') as maplibregl.GeoJSONSource).setData(collection(lines));
  }

  setPins(pins: Pin[]) {
    this.markers.forEach((m) => m.remove());
    this.markers = pins.map((p) => new maplibregl.Marker({ element: p.el }).setLngLat(p.at).addTo(this.map));
  }

  fit(points: LonLat[]) {
    if (!points.length) return;
    const bounds = new maplibregl.LngLatBounds();
    points.forEach((p) => bounds.extend(p));
    const narrow = innerWidth < 760;
    this.map.fitBounds(bounds, {
      padding: narrow
        ? { top: 130, bottom: innerHeight * 0.45, left: 40, right: 40 }
        : { top: 110, bottom: 60, left: 400, right: 60 },
      maxZoom: 9, duration: 900,
    });
  }

  /** `street` zooms close enough to see the house of a known address. */
  flyTo(at: LonLat, street = false) {
    this.map.flyTo({ center: at, zoom: street ? 16 : Math.max(this.map.getZoom(), 7) });
  }

  stop() {
    this.stopAnimation();
  }

  /** Moves a traveller along an arc, drawing the trail behind it. */
  travel(from: LonLat, to: LonLat, before: Line[], color: string, done: () => void) {
    this.stop();
    const points = arc(from, to, 200);
    const box = document.createElement('div');
    const icon = box.appendChild(document.createElement('div'));
    box.className = 'mover';
    const figure = icon.appendChild(document.createElement('div'));
    figure.textContent = '🚶';
    // The character faces left: turn it round when it heads east.
    if (to[0] > from[0]) icon.style.transform = 'scaleX(-1)';
    const marker = new maplibregl.Marker({ element: box }).setLngLat(from).addTo(this.map);
    const start = performance.now();
    let timer = 0;
    let frame = requestAnimationFrame(function step(now) {
      const k = Math.max(0, Math.min(1, (now - start) / 2600));
      const n = Math.round(k * 200);
      marker.setLngLat(points[n]);
      draw(points.slice(0, n + 1));
      if (k < 1) frame = requestAnimationFrame(step);
      else timer = window.setTimeout(() => { marker.remove(); done(); }, 500);
    });
    const draw = (coords: LonLat[]) => this.setLines([...before, { coords, color }]);
    this.stopAnimation = () => { cancelAnimationFrame(frame); clearTimeout(timer); marker.remove(); };
  }
}
