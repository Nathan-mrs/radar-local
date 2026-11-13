import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { siteStatus } from '../lib/leads.js';

// Mapas gratuitos do OpenFreeMap (sem chave). Se o estilo escuro falhar, cai pro claro.
const STYLE_DARK = 'https://tiles.openfreemap.org/styles/dark';
const STYLE_FALLBACK = 'https://tiles.openfreemap.org/styles/liberty';
const COLORS = { none: '#22c55e', social: '#facc15', site: '#71717a' };

export default function Globe({ places, allPlaces = places, searchId, searching, onSelect, selectedId }) {
  const box = useRef(null);
  const map = useRef(null);
  const markers = useRef([]);
  const spinning = useRef(true);

  useEffect(() => {
    const m = new maplibregl.Map({
      container: box.current,
      style: STYLE_DARK,
      center: [-45, -12],
      zoom: 1.6,
      attributionControl: { compact: true },
    });
    map.current = m;
    let triedFallback = false;
    m.on('error', (e) => {
      if (!triedFallback && String(e?.error?.message || '').match(/style|fetch|404/i)) {
        triedFallback = true;
        m.setStyle(STYLE_FALLBACK);
      }
    });
    m.on('style.load', () => {
      m.setProjection({ type: 'globe' });
      try {
        m.setSky({ 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0] });
      } catch { /* versões antigas */ }
    });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');

    // Gira o globo devagar enquanto ninguém mexe.
    let raf;
    const spin = () => {
      if (spinning.current && m.getZoom() < 3 && !m.isMoving()) {
        const c = m.getCenter();
        m.jumpTo({ center: [c.lng + 0.08, c.lat] });
      }
      raf = requestAnimationFrame(spin);
    };
    raf = requestAnimationFrame(spin);
    const stop = () => (spinning.current = false);
    m.on('mousedown', stop);
    m.on('touchstart', stop);
    m.on('wheel', stop);
    return () => {
      cancelAnimationFrame(raf);
      m.remove();
    };
  }, []);

  // Enquanto busca, volta a girar e afasta.
  useEffect(() => {
    if (searching && map.current) {
      spinning.current = true;
      map.current.easeTo({ zoom: 1.8, duration: 900 });
    }
  }, [searching]);

  // Novos resultados: voa até a cidade e coloca os pinos.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    markers.current.forEach((mk) => mk.remove());
    markers.current = [];
    const pts = places.filter((p) => p.lat != null && p.lng != null);
    if (!pts.length) return;
    spinning.current = false;

    pts.forEach((p) => {
      const el = document.createElement('button');
      el.className = 'pin' + (p.id === selectedId ? ' pin-active' : '');
      el.style.setProperty('--c', COLORS[siteStatus(p.website)]);
      el.title = p.name;
      el.onclick = (ev) => {
        ev.stopPropagation();
        onSelect(p);
      };
      markers.current.push(new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(m));
    });

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places]);

  // Só voa quando chega uma busca nova (mudar filtro não mexe na câmera).
  useEffect(() => {
    const m = map.current;
    const pts = allPlaces.filter((p) => p.lat != null && p.lng != null);
    if (!m || !searchId || !pts.length) return;
    const lng = pts.reduce((s, p) => s + p.lng, 0) / pts.length;
    const lat = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
    const bounds = pts.reduce((b, p) => b.extend([p.lng, p.lat]), new maplibregl.LngLatBounds([lng, lat], [lng, lat]));
    m.flyTo({ center: [lng, lat], zoom: 5, duration: 2200, essential: true });
    const t = setTimeout(() => m.fitBounds(bounds, { padding: 70, maxZoom: 14.5, duration: 1800 }), 2300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchId]);

  // Destaca o selecionado e centraliza nele.
  useEffect(() => {
    const m = map.current;
    if (!m || !selectedId) return;
    const p = places.find((x) => x.id === selectedId);
    markers.current.forEach((mk) => mk.getElement().classList.toggle('pin-active', mk.getElement().title === p?.name));
    if (p?.lat != null) m.easeTo({ center: [p.lng, p.lat], zoom: Math.max(m.getZoom(), 15), duration: 800 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  return <div ref={box} className="globe" />;
}
