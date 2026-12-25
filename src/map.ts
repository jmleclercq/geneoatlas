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
  private language = 'en';
  private ready = false;
  private stopAnimation = () => {};
  private pendingFit = 0;
  /** For each pin on the map, the pins it covers. */
  private covering = new Map<maplibregl.Marker, maplibregl.Marker[]>();

  constructor(container: HTMLElement, onClick: (at: LonLat) => void) {
    this.map = new maplibregl.Map({
      container, style: 'https://tiles.openfreemap.org/styles/positron', center: [2, 45], zoom: 4,
      attributionControl: { compact: true },
    });
    this.map.on('click', (e) => onClick([e.lngLat.lng, e.lngLat.lat]));
    this.map.on('zoomend', () => this.declutter());
    this.map.on('load', () => {
      this.map.addSource('lines', { type: 'geojson', data: collection(this.lines) });
      this.map.addLayer({
        id: 'lines', type: 'line', source: 'lines', layout: { 'line-cap': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-dasharray': [2, 1.5] },
      });
      this.ready = true;
      this.setLanguage(this.language);
    });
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
    for (const marker of this.markers) {
      // A click on grouped pins zooms in to tell them apart, when they are not at the very same spot.
      marker.getElement().addEventListener('click', (e) => {
        const under = this.covering.get(marker);
        if (!under?.length) return;
        const bounds = new maplibregl.LngLatBounds();
        [marker, ...under].forEach((m) => bounds.extend(m.getLngLat()));
        const [sw, ne] = [bounds.getSouthWest(), bounds.getNorthEast()];
        if (Math.max(ne.lng - sw.lng, ne.lat - sw.lat) < 0.0005) return;
        e.stopImmediatePropagation();
        this.map.fitBounds(bounds, { padding: this.padding(), maxZoom: 16, duration: 700 });
      }, true);
    }
    this.declutter();
  }

  /** Pins that would hide one another become one, which says how many it stands for. */
  declutter() {
    this.covering = new Map();
    const kept: { marker: maplibregl.Marker; x: number; y: number; r: number }[] = [];
    const chosen = (m: maplibregl.Marker) => Number(m.getElement().classList.contains('here'));
    for (const marker of [...this.markers].sort((a, b) => chosen(b) - chosen(a))) {
      const el = marker.getElement();
      el.classList.remove('covered', 'joined');
      el.querySelector('.more')?.remove();
      if (el.dataset.number) el.firstChild!.textContent = el.dataset.number;
      el.title = el.dataset.name ?? '';
      const { x, y } = this.map.project(marker.getLngLat());
      const r = el.offsetWidth / 2;
      const over = kept.find((k) => Math.hypot(k.x - x, k.y - y) < (k.r + r) * 0.75);
      if (!over) { kept.push({ marker, x, y, r }); this.covering.set(marker, []); continue; }
      el.classList.add('covered');
      this.covering.get(over.marker)!.push(marker);
    }
    for (const [marker, under] of this.covering) {
      if (!under.length) continue;
      const el = marker.getElement();
      const all = [marker, ...under].map((m) => m.getElement());
      el.title = [...new Set(all.map((x) => x.dataset.name))].join(' · ');
      if (el.dataset.number) {
        el.classList.add('joined');
        el.firstChild!.textContent = all.map((x) => Number(x.dataset.number)).sort((a, b) => a - b).join('·');
      } else {
        const more = el.appendChild(document.createElement('span'));
        more.className = 'more';
        more.textContent = `+${under.length}`;
      }
    }
  }

  /** The part of the map left free by the header and the panels. */
  private padding() {
    const box = (id: string) => {
      const el = document.getElementById(id);
      return el && !el.hidden ? el.getBoundingClientRect() : undefined;
    };
    const [side, place] = [box('side'), box('place')];
    if (innerWidth < 760) {
      const top = Math.min(side?.top ?? innerHeight, place?.top ?? innerHeight);
      return { top: 130, bottom: innerHeight - top + 20, left: 40, right: 40 };
    }
    const left = side ? side.right + 30 : 60;
    const right = place ? innerWidth - place.left + 30 : 60;
    // A narrow window cannot give room to both panels.
    return { top: 110, bottom: 60, left, right: left + right > innerWidth - 200 ? 60 : right };
  }

  fit(points: LonLat[]) {
    cancelAnimationFrame(this.pendingFit);
    if (!points.length) return;
    const bounds = new maplibregl.LngLatBounds();
    points.forEach((p) => bounds.extend(p));
    // On the next frame: the panels are then on screen, with their size.
    this.pendingFit = requestAnimationFrame(() => {
      const padding = this.padding();
      padding.bottom = Math.min(padding.bottom, innerHeight - padding.top - 80);
      this.map.fitBounds(bounds, { padding, maxZoom: 9, duration: 900 });
    });
  }

  /** `street` zooms close enough to see the house of a known address. */
  flyTo(at: LonLat, street = false) {
    cancelAnimationFrame(this.pendingFit);
    this.map.flyTo({ center: at, zoom: street ? 16 : Math.max(this.map.getZoom(), 11) });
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
