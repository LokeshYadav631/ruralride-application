/* RuralRide map layer.
 * - With GOOGLE_MAPS_API_KEY on the server: Google Maps (map + Places search box + Routes with two-wheeler mode).
 * - Without a key, or if Google fails to load / rejects the key: free OpenStreetMap (Leaflet), OSRM routing, Nominatim search.
 * The rest of the app only talks to window.RR.maps, so both back-ends behave the same. */
(function () {
  'use strict';
  const RR = (window.RR = window.RR || {});
  const M = (RR.maps = { provider: 'osm', key: null, mapId: 'DEMO_MAP_ID', failed: false });
  const ALWAR = [27.5665, 76.61];

  const loadScript = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error('failed: ' + src)); document.head.append(s); });
  const num = (v) => (typeof v === 'function' ? v() : v);
  const rad = (d) => (d * Math.PI) / 180;
  const hav = (a, b) => { const x = Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
  M.distanceKm = hav;
  const thin = (pts, max = 300) => { const k = Math.ceil(pts.length / max); return k > 1 ? pts.filter((_, i) => i % k === 0 || i === pts.length - 1) : pts; };

  M.init = (cfg) => { M.key = cfg.google_maps_key || null; M.mapId = cfg.google_map_id || 'DEMO_MAP_ID'; M.provider = M.key ? 'google' : 'osm'; };
  window.gm_authFailure = () => { M.failed = true; M.provider = 'osm'; if (RR.onMapsFailed) RR.onMapsFailed(); }; // bad key / billing off / referrer blocked

  let gP, lP;
  function loadGoogle() {
    if (gP) return gP;
    gP = new Promise((res, rej) => {
      window.__gmReady = res;
      loadScript(`https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(M.key)}&v=weekly&loading=async&callback=__gmReady&libraries=places,routes,marker`).catch(rej);
      setTimeout(() => rej(new Error('Google Maps timed out')), 15000);
    });
    return gP;
  }
  async function useGoogle() {
    if (!M.key || M.failed) return false;
    try { await loadGoogle(); return true; } catch (e) { console.warn('Google Maps unavailable, using OpenStreetMap:', e.message); M.failed = true; M.provider = 'osm'; return false; }
  }
  function leaflet() {
    if (lP) return lP;
    lP = new Promise((res, rej) => {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.append(l);
      loadScript('https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js').then(() => res(window.L), rej);
    });
    return lP;
  }

  const pin = (o) => { const d = document.createElement('div'); d.className = 'pin' + (o.pulse ? ' pulse' : ''); d.style.setProperty('--pc', o.color || '#10b981'); d.textContent = o.emoji || '📍'; return d; };
  /** Marker wrapper with a smooth glide between GPS fixes. */
  function marker(o, setPos, remove) {
    let cur = [o.lat, o.lng], raf = 0;
    return {
      get pos() { return cur; },
      set(lat, lng, animate = true) {
        cancelAnimationFrame(raf);
        if (!animate) { cur = [lat, lng]; return setPos(lat, lng); }
        const a = cur, t0 = performance.now();
        const step = (t) => { const k = Math.min(1, (t - t0) / 900), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; cur = [a[0] + (lat - a[0]) * e, a[1] + (lng - a[1]) * e]; setPos(cur[0], cur[1]); if (k < 1) raf = requestAnimationFrame(step); };
        raf = requestAnimationFrame(step);
      },
      remove() { cancelAnimationFrame(raf); remove(); },
    };
  }

  async function gmap(el, center, zoom) {
    const { Map } = await google.maps.importLibrary('maps');
    const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
    const map = new Map(el, { center: { lat: center[0], lng: center[1] }, zoom, mapId: M.mapId, gestureHandling: 'greedy', mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false });
    el.style.animation = 'none';
    return {
      kind: 'google', raw: map,
      line(path, color = '#6366f1') { const pl = new google.maps.Polyline({ path: path.map(([a, b]) => ({ lat: a, lng: b })), strokeColor: color, strokeOpacity: 0.95, strokeWeight: 6, map }); return { remove: () => pl.setMap(null) }; },
      marker(o) { const m = new AdvancedMarkerElement({ map, position: { lat: o.lat, lng: o.lng }, content: pin(o), title: o.title || '' }); return marker(o, (a, b) => { m.position = { lat: a, lng: b }; }, () => { m.map = null; }); },
      fit(points, pad = 50) { if (!points.length) return; if (points.length === 1) return this.center(points[0][0], points[0][1], 15); const b = new google.maps.LatLngBounds(); points.forEach(([a, c]) => b.extend({ lat: a, lng: c })); map.fitBounds(b, pad); },
      center(lat, lng, z) { map.setCenter({ lat, lng }); if (z) map.setZoom(z); },
      onClick(cb) { map.addListener('click', (e) => cb(e.latLng.lat(), e.latLng.lng())); },
    };
  }
  async function lmap(el, center, zoom) {
    const L = await leaflet();
    const map = L.map(el).setView(center, zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    el.style.animation = 'none';
    return {
      kind: 'osm', raw: map,
      line(path, color = '#6366f1') { const pl = L.polyline(path, { color, weight: 6, opacity: 0.95 }).addTo(map); return { remove: () => pl.remove() }; },
      marker(o) { const m = L.marker([o.lat, o.lng], { icon: L.divIcon({ className: '', html: pin(o).outerHTML, iconSize: [40, 40], iconAnchor: [20, 20] }), title: o.title || '' }).addTo(map); return marker(o, (a, b) => m.setLatLng([a, b]), () => m.remove()); },
      fit(points, pad = 50) { if (!points.length) return; if (points.length === 1) return this.center(points[0][0], points[0][1], 15); map.fitBounds(L.latLngBounds(points), { padding: [pad, pad] }); },
      center(lat, lng, z) { map.setView([lat, lng], z || map.getZoom()); },
      onClick(cb) { map.on('click', (e) => cb(e.latlng.lat, e.latlng.lng)); },
    };
  }

  /** Create a map inside element `el`. Returns {line, marker, fit, center, onClick}. */
  M.create = async (el, { center = ALWAR, zoom = 12 } = {}) => ((await useGoogle()) ? gmap(el, center, zoom) : lmap(el, center, zoom));

  async function osrm(a, b) {
    try {
      const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(9000) });
      const d = await r.json(), rt = d.routes[0];
      return { path: thin(rt.geometry.coordinates.map(([ln, la]) => [la, ln])), km: rt.distance / 1000, mins: Math.round(rt.duration / 60), by: 'osrm' };
    } catch {
      const km = hav([a.lat, a.lng], [b.lat, b.lng]) * 1.3; // last resort: straight line, road factor 1.3
      return { path: [[a.lat, a.lng], [b.lat, b.lng]], km, mins: Math.round((km / 30) * 60), by: 'line' };
    }
  }
  /** Road route between two {lat,lng}: Google Routes (two-wheeler) -> OSRM -> straight line. */
  M.route = async (a, b) => {
    if (await useGoogle()) {
      try {
        const { Route } = await google.maps.importLibrary('routes');
        const req = { origin: { lat: a.lat, lng: a.lng }, destination: { lat: b.lat, lng: b.lng }, fields: ['path', 'distanceMeters', 'durationMillis'] };
        let res;
        try { res = await Route.computeRoutes({ ...req, travelMode: 'TWO_WHEELER' }); } catch { res = await Route.computeRoutes({ ...req, travelMode: 'DRIVING' }); }
        const r = res.routes && res.routes[0];
        if (r && r.path && r.path.length) return { path: thin(r.path.map((p) => [num(p.lat), num(p.lng)])), km: r.distanceMeters / 1000, mins: Math.round((r.durationMillis || 0) / 60000), by: 'google' };
      } catch (e) { console.warn('Google Routes failed, using OSRM:', e.message || e); }
    }
    return osrm(a, b);
  };

  /** Google Places search box inside `host`. Returns false if Google is not available (caller shows the free search instead). */
  M.autocomplete = async (host, onPick) => {
    if (!(await useGoogle())) return false;
    try {
      const { PlaceAutocompleteElement } = await google.maps.importLibrary('places');
      const el = new PlaceAutocompleteElement({ includedRegionCodes: ['in'] });
      el.className = 'pac'; host.append(el);
      const pick = async (ev) => {
        try {
          const pl = ev.placePrediction ? ev.placePrediction.toPlace() : ev.place;
          await pl.fetchFields({ fields: ['displayName', 'formattedAddress', 'location'] });
          onPick({ name: String(pl.displayName || pl.formattedAddress || 'Place').slice(0, 80), lat: num(pl.location.lat), lng: num(pl.location.lng) });
        } catch (e) { console.warn('place pick failed', e); }
      };
      el.addEventListener('gmp-select', pick); el.addEventListener('gmp-placeselect', pick); // event name differs between Maps JS versions
      return true;
    } catch (e) { console.warn('Google Places unavailable:', e.message || e); return false; }
  };

  /** Free place search (Nominatim / OpenStreetMap), biased to Alwar district. Call on submit, not on every keystroke (usage policy). */
  M.searchPlaces = async (q) => {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=in&viewbox=75.6,28.4,77.7,26.8&q=${encodeURIComponent(q)}`, { headers: { accept: 'application/json' } });
    return (await r.json()).map((x) => ({ name: String(x.display_name).split(',').slice(0, 2).join(',').slice(0, 80), lat: +x.lat, lng: +x.lon }));
  };

  /** Free deep links: open turn-by-turn navigation in the Google Maps app (works without any API key). */
  M.navUrl = (from, to) => `https://www.google.com/maps/dir/?api=1${from ? `&origin=${from.lat},${from.lng}` : ''}&destination=${to.lat},${to.lng}&travelmode=two-wheeler`;
  M.pinUrl = (p) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
})();
