import * as ml from "./maplibre/maplibre-gl.mjs";
import { ball } from "./ball.js";

const NAME = "Hearabouts";
const ROUNDS = 5, FULL = 10000, FOR_COUNTRY = 2000, FOR_DISTANCE = FULL - FOR_COUNTRY;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const n0 = x => Math.round(x).toLocaleString("en-AU");
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
const flat = () => innerHeight <= 500 && innerWidth > 540, phone = () => innerWidth <= 900 && !flat(); // flat is a phone held sideways
const view = v => { document.body.dataset.view = v; };
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("radio." + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("radio." + k, JSON.stringify(v)); } catch {} },
};

const load = f => fetch(`data/${f}.json`).then(r => r.json());
const [lands, countries, labels] = await Promise.all(["stations", "countries", "labels"].map(load));
/* games saved before 21/12/2026 were out of 25,000 */
if (store.get("scale", 1) < 2) {
  const twice = g => { g.rounds.forEach(r => { r.pts *= 2; }); if (g.total) g.total *= 2; return g; }, now = store.get("now", null);
  store.set("history", store.get("history", []).map(twice)); if (now) store.set("now", twice(now)); store.set("scale", 2);
}
const cname = new Map(countries.features.map(f => [f.properties.cc, f.properties.name]));

/* ---------- geography ---------- */
const rad = Math.PI / 180, R = 6371;
function km([a, b], [c, d]) {
  const h = Math.sin((d - b) * rad / 2) ** 2 + Math.cos(b * rad) * Math.cos(d * rad) * Math.sin((c - a) * rad / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
function arc(a, b, n = 64) {
  const v = ([l, p]) => [Math.cos(p * rad) * Math.cos(l * rad), Math.cos(p * rad) * Math.sin(l * rad), Math.sin(p * rad)];
  const A = v(a), B = v(b), w = km(a, b) / R || 1e-6, out = [];
  for (let i = 0; i <= n; i++) {
    const s = Math.sin((1 - i / n) * w) / Math.sin(w), t = Math.sin(i / n * w) / Math.sin(w);
    const [x, y, z] = [0, 1, 2].map(k => s * A[k] + t * B[k]);
    let lon = Math.atan2(y, x) / rad;
    if (i) while (Math.abs(lon - out[i - 1][0]) > 180) lon += lon < out[i - 1][0] ? 360 : -360;
    out.push([lon, Math.atan2(z, Math.hypot(x, y)) / rad]);
  }
  return out;
}
const inRing = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
for (const f of countries.features) {
  const g = f.geometry; f.polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  f.boxes = f.polys.map(p => p[0].reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [999, 999, -999, -999]));
}
const inCountry = p => countries.features.find(f => f.polys.some((poly, i) => { const b = f.boxes[i]; return p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3] && inRing(p, poly[0]) && !poly.slice(1).some(h => inRing(p, h)); }));
/* a pin just off the coast counts as the nearest shore */
function countryAt([x, y]) {
  x = ((x + 540) % 360) - 180;
  for (const r of [0, .3, .8]) for (let a = 0; a < (r ? 360 : 1); a += 30) {
    const X = x + r * Math.cos(a * rad) / Math.cos(y * rad), Y = y + r * Math.sin(a * rad), f = inCountry([X, Y]) ?? inCountry([X + 360, Y]);
    if (f) return f.properties;
  }
  return null;
}
/* the nearest point of a country, for a pin outside it */
function border(p, cc) {
  const v = ([l, q]) => [Math.cos(q * rad) * Math.cos(l * rad), Math.cos(q * rad) * Math.sin(l * rad), Math.sin(q * rad)], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const P = v(p); let best = -2, at;
  for (const f of countries.features) if (f.properties.cc === cc) for (const poly of f.polys) for (const ring of poly) for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i], n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1)); // a long edge follows its line of latitude, one degree at a time
    for (let k = 0; k < n; k++) {
      const s = [0, 1].map(m => a[m] + (b[m] - a[m]) * k / n), A = v(s), B = v([0, 1].map(m => a[m] + (b[m] - a[m]) * (k + 1) / n)), D = B.map((x, m) => x - A[m]);
      const u = Math.max(0, Math.min(1, dot(P.map((x, m) => x - A[m]), D) / (dot(D, D) || 1))), Q = A.map((x, m) => x + D[m] * u), d = dot(P, Q) / Math.hypot(...Q);
      if (d > best) { best = d; at = [Math.atan2(Q[1], Q[0]) / rad, Math.asin(Q[2] / Math.hypot(...Q)) / rad]; }
    }
  }
  return at;
}
/* sine of the sun's height at a place is A*sin(lat) + B*cos(lat)*cos(lon - noon) */
function sun(now = new Date()) {
  const doy = (now - Date.UTC(now.getUTCFullYear(), 0, 0)) / 864e5, dec = -23.44 * Math.cos(2 * Math.PI / 365 * (doy + 10)) * rad;
  return { A: Math.sin(dec), B: Math.cos(dec), noon: -15 * (now.getUTCHours() + now.getUTCMinutes() / 60 - 12) * rad };
}

/* ---------- the globe ---------- */
const gibs = id => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${id}/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg`;
/* 10 m a pixel, for close up */
const NEAR = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg";
const fc = features => ({ type: "FeatureCollection", features });
const point = L => ({ type: "Feature", properties: { n: L[0], k: L[3], o: L[4] }, geometry: { type: "Point", coordinates: [L[1], L[2]] } });
/* NASA's city lights, showing only where it is dark right now. The 2016 map: the 2012 one has outback bushfires in it */
const LIGHTS = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png";
/* iPhones before iOS 16.4 have no OffscreenCanvas */
const sheet = n => window.OffscreenCanvas ? new OffscreenCanvas(n, n) : Object.assign(document.createElement("canvas"), { width: n, height: n });
const png = async (c, type = "image/png") => (await (c.convertToBlob ? c.convertToBlob({ type, quality: .9 }) : new Promise(r => c.toBlob(r, type, .9)))).arrayBuffer();
const blank = (() => { const c = sheet(1); c.getContext("2d"); return png(c); })();
/* how dark each pixel of a tile is right now, 0 to 225, or null when it is all day */
const S = 256;
function night(z, x, y) {
  const N = 2 ** z, { A, B, noon } = sun(), alpha = new Uint8Array(S * S); let any = 0;
  const cos = Float32Array.from({ length: S }, (_, i) => Math.cos(((x + (i + .5) / S) / N * 360 - 180) * rad - noon));
  for (let j = 0, k = 0; j < S; j++) {
    const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + (j + .5) / S) / N))), a = A * Math.sin(lat), b = B * Math.cos(lat);
    for (let i = 0; i < S; i++, k++) { const t = Math.max(0, Math.min(1, -(a + b * cos[i]) / .2)); any |= alpha[k] = t * t * (3 - 2 * t) * 225; }
  }
  return any ? alpha : null;
}
const tile = async (u, z, x, y, signal) => { const r = await fetch(u.replace("{z}", z).replace("{y}", y).replace("{x}", x), { signal }); if (!r.ok) throw new Error(r.status); return r.blob(); };
ml.addProtocol("dark", async ({ url }, stop) => {
  const [z, x, y] = url.match(/\d+/g).map(Number), alpha = night(z, x, y);
  if (!alpha) return { data: (await blank).slice(0) };
  const cv = sheet(S), cx = cv.getContext("2d"); cx.drawImage(await createImageBitmap(await tile(LIGHTS, z, x, y, stop.signal)), 0, 0, S, S);
  const px = cx.getImageData(0, 0, S, S); for (let k = 0; k < S * S; k++) px.data[k * 4 + 3] = alpha[k]; cx.putImageData(px, 0, 0);
  return { data: await png(cv) };
});
/* the photo by day; by night the same photo dimmed, with the city lights glowing through it */
ml.addProtocol("near", async ({ url }, stop) => {
  const [z, x, y] = url.match(/\d+/g).map(Number), alpha = night(z, x, y), up = Math.max(0, z - 8), f = 2 ** up;
  const [photo, lights] = await Promise.all([tile(NEAR, z, x, y, stop.signal), alpha && tile(LIGHTS, z - up, x >> up, y >> up, stop.signal)]);
  if (!alpha) return { data: await photo.arrayBuffer() };
  const draw = async (b, ...at) => { const cx = sheet(S).getContext("2d", { willReadFrequently: true }); cx.imageSmoothingQuality = "high"; cx.drawImage(await createImageBitmap(b), ...at); return [cx, cx.getImageData(0, 0, S, S)]; };
  const [[cx, P], [, L]] = await Promise.all([draw(photo, 0, 0, S, S), draw(lights, -(x % f) * S, -(y % f) * S, S * f, S * f)]), p = P.data, l = L.data;
  for (let k = 0, i = 0; k < S * S; k++, i += 4) {
    const a = alpha[k] / 255, lum = (p[i] + p[i + 1] + p[i + 2]) / 765, glow = a * (.6 * .5 ** up + 1.15 * lum);
    for (let c = 0; c < 3; c++) p[i + c] = p[i + c] * (1 - a * (.86 - .05 * c)) + l[i + c] * glow;
  }
  cx.putImageData(P, 0, 0); return { data: await png(cx.canvas, "image/jpeg") };
});
const now10 = s => [`${s}://{z}/{x}/{y}/${Math.floor(Date.now() / 6e5)}`];
/* tiers 0-2 are countries, 3-5 cities; the font is drawn in the browser from style.css */
const lbl = (k, min, size) => ({ id: "l" + k, type: "symbol", source: "labels", minzoom: min, filter: ["==", ["get", "k"], k], layout: { "text-field": ["get", "n"], "text-font": [k < 3 ? "Map Bold" : "Map"], "text-size": size, "symbol-sort-key": ["get", "o"], "text-max-width": 8, "text-line-height": 1.1, "text-padding": 8 }, paint: { "text-color": k < 3 ? "#fff" : "#dfe4ee", "text-halo-color": "#05070dcc", "text-halo-width": 1.3, "text-halo-blur": .4, "text-opacity": ["-", 1, ["number", ["feature-state", "off"], 0]] } });
const grow = ["interpolate", ["linear"], ["zoom"], 1, 12, 3, 13.5, 6, 18];
const map = new ml.Map({
  container: "map", center: [20, 12], zoom: 1.4, minZoom: -1, maxZoom: 10, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, doubleClickZoom: false,
  style: {
    version: 8, projection: { type: "globe" }, sky: { "sky-color": "#3d7bd9", "horizon-color": "#3d7bd9", "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, .8, 5, .6, 7, 0] }, 
    sources: {
      sat: { type: "raster", tiles: [gibs("BlueMarble_ShadedRelief_Bathymetry")], tileSize: 256, maxzoom: 8, attribution: "NASA" },
      dark: { type: "raster", tiles: now10("dark"), tileSize: 256, maxzoom: 8 },
      near: { type: "raster", tiles: now10("near"), tileSize: 256, maxzoom: 13, attribution: '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless</a> by EOX (modified Copernicus Sentinel data 2020)' },
      countries: { type: "geojson", data: countries }, labels: { type: "geojson", data: fc(labels.map(point)), generateId: true },
      arcs: { type: "geojson", data: fc([]) }, dots: { type: "geojson", data: fc([]) }, chosen: { type: "geojson", data: fc([]) }, truth: { type: "geojson", data: fc([]) },
    },
    layers: [
      { id: "sea", type: "background", paint: { "background-color": "#0b1a33" } },
      ...["sat", "dark"].map(s => ({ id: s, type: "raster", source: s, paint: { "raster-fade-duration": 150 } })),
      { id: "near", type: "raster", source: "near", minzoom: 5.5, paint: { "raster-fade-duration": 400, "raster-opacity": ["interpolate", ["linear"], ["zoom"], 6, 0, 7.5, 1] } },
      { id: "chosen", type: "fill", source: "chosen", paint: { "fill-color": "#ff5a36", "fill-opacity": .4 } },
      { id: "truth", type: "fill", source: "truth", paint: { "fill-color": "#46e0a0", "fill-opacity": .35 } },
      { id: "lines", type: "line", source: "countries", paint: { "line-color": "#fff", "line-opacity": ["interpolate", ["linear"], ["zoom"], 6.5, .38, 8.5, 0], "line-width": ["interpolate", ["linear"], ["zoom"], 1, .6, 6, 1.6] } },
      { id: "arcs", type: "line", source: "arcs", layout: { "line-cap": "round" }, paint: { "line-color": "#fff", "line-width": 3, "line-dasharray": [.1, 2] } },
      { id: "dots", type: "circle", source: "dots", paint: { "circle-radius": 5, "circle-color": "#46e0a0", "circle-stroke-color": "#05070d", "circle-stroke-width": 2 } },
      lbl(5, 5.4, 12), lbl(4, 4.3, 12.5), lbl(3, 3.4, 13), lbl(2, 3.6, 13), lbl(1, 2.5, grow), lbl(0, 0, grow),
    ],
  },
});
/* a name that would hang past the edge of the globe fades out, and back in as it turns into view */
const off = new Map();
function edge() {
  if (map.getZoom() > 5.5) return off.size && (off.forEach((_, i) => map.setFeatureState({ source: "labels", id: i }, { off: 0 })), off.clear());
  const c = map.getCenter(), r = 512 * 2 ** map.getZoom() / (2 * Math.PI * Math.cos(c.lat * rad)), far = 1.5 * innerHeight, lim = Math.acos(r / (r + far)), max = half => Math.cos(Math.max(lim * .45, Math.asin(Math.max(0, Math.sin(lim) - half / r))));
  const sy = Math.sin(c.lat * rad), cy = Math.cos(c.lat * rad);
  labels.forEach((L, i) => { const near = sy * Math.sin(L[2] * rad) + cy * Math.cos(L[2] * rad) * Math.cos((L[1] - c.lng) * rad) - max(Math.min(62, 22 + L[0].length * 2.6)), hide = Math.round(Math.min(1, Math.max(0, 1 - near / .05)) * 20) / 20; if (hide !== (off.get(i) ?? 0)) { hide ? off.set(i, hide) : off.delete(i); map.setFeatureState({ source: "labels", id: i }, { off: hide }); } });
}
map.touchZoomRotate.disableRotation(); map.keyboard.disable();
map.addControl(new ml.AttributionControl({ compact: true, customAttribution: '<a href="https://www.radio-browser.info" target="_blank" rel="noopener">Radio Browser</a>, <a href="https://www.geonames.org" target="_blank" rel="noopener">GeoNames</a>' }), "bottom-right");
const ready = new Promise(r => map.once("load", r)); ready.then(() => { edge(); map.on("move", edge); });

/* the disco ball hangs where the globe will be. Once the game starts it fades on top of the globe, so it takes its place, size and turn from the map */
const deep = () => 1.5 * innerHeight; // how far the map's camera stands back
const limb = r => r * deep() / Math.sqrt(deep() ** 2 + 2 * r * deep()), unlimb = s => (s * s + s * Math.hypot(s, deep())) / deep(); // a globe of radius r looks smaller up close, and the reverse
ball.place = () => {
  if (document.body.dataset.view !== "start") { const c = map.getCenter(), p = map.project(c); return { x: p.x, y: p.y, r: limb(512 * 2 ** map.getZoom() / (2 * Math.PI * Math.cos(c.lat * rad))), lon: c.lng }; }
  const pad = roomAt ?? (roomAt = room()), w = innerWidth - pad.right, h = innerHeight - pad.top - pad.bottom; return { x: w / 2, y: pad.top + h / 2, r: Math.min(w, h) / 2 * .87 }; };
/* what the panels leave free, and the camera that fills it */
function room() {
  if (flat()) return { top: 54, bottom: 10, left: 0, right: innerWidth - document.querySelector(document.body.dataset.view === "play" ? "#radio" : "#" + document.body.dataset.view).getBoundingClientRect().left };
  const top = phone() ? 112 : 64, v = document.body.dataset.view, tall = v === "final" || v === "history";
  const side = !phone() && tall ? 470 : 0, card = side ? null : v === "play" ? $("radio") : $(v);
  const bottom = card ? Math.min(innerHeight * .66, innerHeight - card.getBoundingClientRect().top) : 20;
  return { top, bottom, left: side, right: 0 };
}
function zoomFor(radius, lat) { return Math.log2(radius * 2 * Math.PI * Math.cos(lat * rad) / 512); }
function frame(center, fill, angle = 180, max = 5.5, ms = 1400, keep) {
  const pad = room(), box = Math.min(innerWidth - pad.left - pad.right, innerHeight - pad.top - pad.bottom) / 2;
  const zoom = keep ?? Math.min(max, zoomFor(box * fill / Math.sin(Math.max(angle, 2) * rad / 2), center[1]));
  map.easeTo({ center, zoom, padding: pad, duration: calm ? 0 : ms, essential: true });
}
const whole = (c = [map.getCenter().lng, 12], ms, keep) => frame(c, .94, 180, 5.5, ms, keep);
/* puts the globe exactly under the ball before the ball goes; returns the zoom, so the first round can keep it */
function under() {
  if (document.body.dataset.view !== "start") return;
  const b = ball.place(), zoom = zoomFor(unlimb(b.r), 12); map.jumpTo({ center: [ball.lon, 12], zoom, padding: roomAt }); return zoom;
}
let roomAt = null, spinning = false;
function spin(on) {
  if (on === spinning) return; spinning = on;
  if (on && !calm) requestAnimationFrame(function go(t0) { let last = t0; (function step(t) { if (!spinning) return; if (!map.isMoving()) { const c = map.getCenter(); map.jumpTo({ center: [c.lng + (t - last) * .004, c.lat] }); } last = t; requestAnimationFrame(step); })(t0); });
}

/* ---------- the radio ---------- */
let ac = null, hiss = null, an = null, spec = null;
/* Safari gives a live stream's analyser nothing but zeros, so it gets the drawn meter only */
const safari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent) || /iP(hone|ad|od)/.test(navigator.userAgent);
/* `on` is the three on the dial, `spare` waits for one of them to die; dead and heard hold stations, not positions */
const SLOTS = 3, P = [.2, .5, .8];
const radio = { city: null, on: [], spare: [], i: 0, line: null, state: "off", dead: new Set(), heard: new Set(), again: new Set(), t0: 0, lastT: 0, lastMove: 0, lastLoud: 0, needle: .5 };
function wake() {
  if (!ac) {
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(); src.buffer = buf; src.loop = true; f.type = "bandpass"; f.frequency.value = 2400; f.Q.value = .6;
      hiss = ac.createGain(); hiss.gain.value = 0; src.connect(f).connect(hiss).connect(ac.destination); src.start();
    } catch { ac = null; }
  }
  ac?.resume();
}
const setHiss = v => hiss && hiss.gain.setTargetAtTime(v * $("vol").value, ac.currentTime, v ? .03 : .15);
/* every station on the dial is already connected, muted; tuning only lifts the mute */
const lines = new Map();
function open(st) {
  const [, url, , cors] = st; if (lines.has(url)) return lines.get(url);
  const a = new Audio(), L = { a, url, cors, ready: false, failed: false, blocked: false, an: null }; lines.set(url, L);
  if (cors) a.crossOrigin = "anonymous"; a.muted = true; a.src = url;
  const bad = () => { if (lines.get(url) !== L) return; L.failed = true; if (radio.line === L) dropped(); else if (radio.state !== "off" && radio.on.includes(st)) { lose(st); presets(); } };
  a.addEventListener("playing", () => { L.ready = true; if (radio.line === L && radio.state === "seek") onAir(); });
  a.addEventListener("error", bad);
  L.go = () => a.play().catch(e => { if (e.name === "AbortError" || lines.get(url) !== L) return; if (e.name !== "NotAllowedError") return bad(); L.blocked = true; if (radio.line === L) { hush(); say("Press play"); } });
  L.go(); return L;
}
function close(url) { const L = lines.get(url); if (!L) return; lines.delete(url); L.a.pause(); L.a.removeAttribute("src"); L.a.load(); }
const keep = urls => [...lines.keys()].forEach(u => urls.includes(u) || close(u));
const warm = city => city.on.slice(0, SLOTS).forEach(open);
function hush() { radio.line = null; radio.state = "off"; an = null; setHiss(0); keep([]); icon(); }
const icon = () => $("playicon").setAttribute("d", radio.state === "off" ? "M8 5v14l11-7z" : "M7 5h4v14H7zM13 5h4v14h-4z");
const pick = i => { radio.dead.delete(radio.on[i]); tune(i); };
function tune(i) {
  wake(); if (radio.line) radio.line.a.muted = true;
  const st = radio.on[i], now = performance.now(); if (lines.get(st[1])?.failed) close(st[1]);
  const L = radio.line = open(st); L.blocked = false;
  radio.on.forEach(o => radio.dead.has(o) && o !== st || open(o).go()); /* play() during the tap, or Safari will not let them be unmuted later */ Object.assign(radio, { i, state: "seek", t0: now, lastT: 0, lastMove: now, lastLoud: now }); an = null;
  presets(); icon(); say(""); setHiss(.16);
  if (L.ready) setTimeout(() => radio.line === L && radio.state === "seek" && onAir(), 180);
}
function onAir() {
  const st = radio.on[radio.i]; if (!radio.heard.has(st)) { radio.heard.add(st); presets(); }
  const L = radio.line, a = L.a, now = performance.now(); radio.state = "on"; radio.lastMove = radio.lastLoud = now; a.volume = $("vol").value; a.muted = false; setHiss(0); say("");
  if (L.cors && !L.an && ac?.state === "running" && !safari) try { const n = ac.createAnalyser(); n.fftSize = 256; n.smoothingTimeConstant = .75; ac.createMediaElementSource(a).connect(n).connect(ac.destination); L.an = n; } catch {}
  an = L.an; spec = an && new Uint8Array(an.frequencyBinCount); if (!radio.took) radio.took = []; radio.took.push(Math.round(now - radio.t0));
}
/* nothing in 6 s, no progress for 6 s or 6 s of true silence is a dropped station */
setInterval(() => {
  const L = radio.line, t = performance.now(); $("live").hidden = radio.state !== "on"; if (!L) return;
  if (radio.state === "seek") {
    /* a slow one swaps places with a later one that is ready, as long as neither has been heard */
    const st = radio.on[radio.i]; if (!radio.heard.has(st) && t - radio.t0 > 600) { const j = radio.on.findIndex((o, j) => j > radio.i && !radio.heard.has(o) && !radio.dead.has(o) && lines.get(o[1])?.ready); if (j > 0) { radio.on[radio.i] = radio.on[j]; radio.on[j] = st; return tune(radio.i); } }
    if (t - radio.t0 > 1500) say("Tuning in"); if (t - radio.t0 > 6000) dropped(); return;
  }
  if (L.a.currentTime !== radio.lastT) { radio.lastT = L.a.currentTime; radio.lastMove = t; }
  if (an && ac.state !== "running") { ac.resume(); radio.lastLoud = t; }
  /* measured here and not in draw(), which Chrome stops calling when the window is covered */
  if (an) { an.getByteFrequencyData(spec); if (spec.some(v => v > 12)) radio.lastLoud = t; }
  if (t - radio.lastMove > 6000 || (an && t - radio.lastLoud > 6000)) dropped();
}, 200);
/* a dead station gives its place to a spare; with none left an unheard one goes to the end of the dial */
function lose(st) {
  radio.dead.add(st); close(st[1]);
  const k = radio.on.indexOf(st), s = radio.spare.shift();
  if (s) { radio.on[k] = s; open(s); } else if (!radio.heard.has(st)) { radio.on.splice(k, 1); radio.on.push(st); }
}
function dropped() {
  const st = radio.on[radio.i]; an = null; setHiss(0);
  if (document.body.dataset.view !== "play") return hush();
  if (radio.heard.has(st) && !radio.again.has(st)) { radio.again.add(st); close(st[1]); return tune(radio.i); }  // one reconnect first
  radio.line = null; lose(st); presets();
  const alive = i => !radio.dead.has(radio.on[i]), next = [radio.i, radio.i + 1, radio.i + 2, radio.i - 1, radio.i - 2].find(i => radio.on[i] && alive(i));
  if (next != null) { tune(next); say("Station dropped out, trying another"); } else swapCountry();
}
function swapCountry() {
  const used = new Set(G.cities.map(c => c.cc)), pool = lands.filter(p => !used.has(p.cc));
  G.cities[G.r] = deal(pool[Math.floor(Math.random() * pool.length)], word()); openRound(); say("No stations working, new country");
}
function presets() {
  $("presets").innerHTML = radio.on.map((o, i) => { const dead = radio.dead.has(o); return `<button type="button" data-i="${i}" style="left:${P[i] * 100}%" aria-pressed="${i === radio.i}" class="${dead ? "dead" : ""}" aria-label="Station ${i + 1}">${i + 1}</button>`; }).join("");
}
const say = t => { $("msg").textContent = t; };

const cv = $("scope"), cx = cv.getContext("2d");
(function draw(t) {
  requestAnimationFrame(draw);
  if (document.body.dataset.view !== "play" || !radio.city) return;
  const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(devicePixelRatio, 2);
  if (cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, w, h);
  const css = getComputedStyle(document.documentElement), ink = css.getPropertyValue("--ink"), go = css.getPropertyValue("--go"), hit = css.getPropertyValue("--hit");
  if (an) an.getByteFrequencyData(spec);
  const N = Math.floor(w / 8), mid = 40;
  for (let i = 0; i < N; i++) {
    const on = radio.state === "on", seek = radio.state === "seek";
    const m = Math.abs(i / N - .5) * 2, live = on ? (an ? spec[Math.floor(m * 70)] / 255 : calm ? .35 : .3 + .3 * Math.sin(t / 160 + i * 1.7) * Math.sin(t / 410 + i * .6)) : seek ? Math.random() * .35 : 0;
    const v = 2 + Math.max(0, live) * 34; cx.fillStyle = on ? hit : ink; cx.globalAlpha = on ? .95 : .35; cx.fillRect(i * 8 + 2, mid - v, 4, v);
  }
  cx.fillStyle = ink; for (let i = 0; i <= w / 8; i++) { cx.globalAlpha = i % 5 ? .25 : .6; cx.fillRect(i * 8, mid + 3, 1.5, i % 5 ? 4 : 8); }
  radio.needle += (P[radio.i] - radio.needle) * .14; cx.globalAlpha = 1; cx.fillStyle = go; cx.fillRect(radio.needle * w - 1.5, 0, 3, h);
})(0);

/* ---------- picking the countries ---------- */
function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
/* three stations for the dial and the rest as spares, in an order the seed decides; the first is one heard in the local language */
function deal(L, seed) {
  const on = [...L.on].sort((a, b) => hash(seed + a[1]) - hash(seed + b[1])), k = on.findIndex(o => o[4]); if (k > 0) on.unshift(...on.splice(k, 1));
  const had = new Set(), again = on.filter(o => o[5] && (had.has(o[5]) || !had.add(o[5]))); on.sort((a, b) => again.includes(a) - again.includes(b)); // a second station from a city waits behind the other cities
  return { ...L, on: [...on.slice(0, SLOTS).sort((a, b) => b[4] - a[4]), ...on.slice(SLOTS, SLOTS + 4)] };
}
/* each country draws its own number, so adding or losing one does not reshuffle the day; the continents fall as they may, but never all five from one */
function draw(seed, skip) {
  const order = lands.filter(L => !skip?.has(L.cc)).map(L => [-Math.log(hash(seed + L.cc) || 1e-9) / L.people ** .15, L]).sort((a, b) => a[0] - b[0]).map(o => o[1]), out = order.slice(0, ROUNDS);
  if (out.every(L => L.cont === out[0].cont)) out[ROUNDS - 1] = order.find(L => L.cont !== out[0].cont) ?? out[ROUNDS - 1];
  return out.map(L => deal(L, seed));
}
/* no country twice in the daily between Monday and Sunday */
const FRESH = "2026-12-23";
function five(seed) {
  if (before(seed)) return oldFive(seed);
  if (!/^\d{4}-/.test(seed)) return draw(seed);
  const d = new Date(seed + "T12:00"), used = new Set(seed < "2026-12-28" ? ["IT", "SK", "AR", "PA", "TH", "CH", "RU", "PE", "MX", "CO"] : []); d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  for (let day; (day = dayKey(d)) < seed; d.setDate(d.getDate() + 1)) if (day >= FRESH) draw(day, used).forEach(c => used.add(c.cc));
  return draw(seed, used);
}
/* games from before the switch to countries, a date or a four-letter seed, keep their cities */
const before = seed => /^2026-/.test(seed) && seed < FRESH || /^[a-z]{4}$/.test(seed);
let cities = null;
const needCities = async () => { const h = location.hash; if (!cities && (dayKey() < FRESH || /^#[a-z]{4}-|^#p=\d/.test(h) || /^#\d{4}-/.test(h) && before(daySeed(h.slice(1, 5))))) cities = await load("places"); };
function oldFive(seed) {
  const per = {}, out = [], groups = [...(cities ?? []).reduce((m, p) => m.set(p.cc, [...(m.get(p.cc) ?? []), p]), new Map())];
  const order = groups.map(([cc, L]) => [-Math.log(hash(seed + cc) || 1e-9) / Math.sqrt(L.length), L]).sort((a, b) => a[0] - b[0]);
  for (const [, L] of order) { const k = L[0].cont; if ((per[k] ?? 0) >= 2) continue; per[k] = (per[k] ?? 0) + 1; const pull = p => -Math.log(hash(seed + p.id) || 1e-9) / (p.pop + 2e4) ** .5; out.push(L.reduce((a, b) => pull(a) < pull(b) ? a : b)); if (out.length === ROUNDS) break; }
  return out;
}
const byId = (id, seed) => { const L = lands.find(l => l.id === id); return L ? deal(L, seed) : cities?.find(c => c.id === id); };
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayName = k => new Date(k + "T12:00").toLocaleDateString("en-AU", { day: "numeric", month: "short" });

/* ---------- scoring: 10,000 for the country; outside it, 8,000 falling with the distance to its border ---------- */
function score(d, right) { return { dist: Math.round(FOR_DISTANCE * Math.exp(-Math.max(0, d - 50) / 2000)), land: right ? FOR_COUNTRY : 0 }; }

/* ---------- the game ---------- */
const where = r => (r.city ? r.city + ", " : "") + cname.get(r.cc);
let G = null, pin = null, masts = [];
/* a short link is the seed and the score: #1223-21918 is the game of 23 December, #kzrtm-21918 a free one */
const daySeed = md => { const d = new Date(); let y = d.getFullYear(); if (new Date(`${y}-${md.slice(0, 2)}-${md.slice(2)}T12:00`) - d > 2 * 864e5) y--; return `${y}-${md.slice(0, 2)}-${md.slice(2)}`; };
const word = () => Array.from({ length: 5 }, () => "bcdfghjklmnpqrstvwxz"[Math.random() * 20 | 0]).join("");
const link = () => { const q = location.hash.match(/^#(\d{4}|[a-z]{4,5})-(\d{1,5})$/); if (q) { const seed = q[1] > "9" ? q[1] : daySeed(q[1]); return { cities: five(seed), s: Math.min(+q[2], ROUNDS * FULL), seed }; }
  const m = location.hash.match(/^#p=([\dA-Z.]+)&([st])=(\d{1,5})(?:&free)?$/); /* s is a link from when it was out of 25,000 */ if (!m) return null; const c = m[1].split(".").map(i => byId(i, m[1])); return c.length === ROUNDS && c.every(Boolean) ? { cities: c, s: Math.min(m[3] * (m[2] === "s" ? 2 : 1), ROUNDS * FULL) } : null; };
const total = rs => rs.reduce((s, r) => s + r.pts, 0);
function begin(kind, cities, beat, seed) {
  const keep = under(); spin(false); wake(); const day = dayKey(), saved = kind === "daily" && store.get("now", null);
  G = { kind, day, cities, r: 0, rounds: [], beat, seed: kind === "daily" ? day : seed };
  if (saved?.day === day) { G.rounds = saved.rounds; const had = saved.ids.map(i => byId(i, day)); if (had.every(Boolean)) G.cities = had; G.r = G.rounds.length; }
  openRound(keep);
}
function clearMap() { pin?.remove(); pin = null; masts.forEach(m => m.remove()); masts = []; for (const s of ["arcs", "truth", "dots", "chosen"]) map.getSource(s).setData(fc([])); }
function openRound(size) {
  clearMap(); G.at = null; view("play"); track();
  radio.city = G.cities[G.r]; radio.on = radio.city.on.slice(0, SLOTS); radio.spare = radio.city.on.slice(SLOTS); for (const k of ["dead", "heard", "again"]) radio[k] = new Set(); radio.on.filter(o => lines.get(o[1])?.failed).forEach(lose); radio.needle = .02;
  $("guess").disabled = true; $("guess").textContent = "Place Your Pin";
  keep(radio.on.map(o => o[1])); whole(undefined, undefined, size); tune(0);
}
function track() {
  $("track").innerHTML = Array.from({ length: ROUNDS }, (_, i) => { const r = G.rounds[i]; return `<li class="${r ? "done" : i === G.rounds.length ? "now" : ""}">${r ? n0(r.pts) + `<i style="--w:${r.pts / FULL * 100}%"></i>` : i + 1}</li>`; }).join("");
}
map.on("click", e => {
  if (document.body.dataset.view !== "play") return;
  place([e.lngLat.wrap().lng, e.lngLat.lat]);
});
function place(at) {
  G.at = at;
  if (!pin) { const el = document.createElement("div"); el.className = "pinwrap"; el.innerHTML = '<div class="pin"></div>'; pin = new ml.Marker({ element: el, anchor: "bottom", draggable: true, opacityWhenCovered: "0" }).setLngLat(at).addTo(map); pin.on("dragend", () => { const p = pin.getLngLat().wrap(); place([p.lng, p.lat]); }); }
  pin.setLngLat(at); const c = countryAt(at); G.cc = c?.cc; map.getSource("chosen").setData(shapes(cc => cc && cc === c?.cc)); $("guess").disabled = false; $("guess").textContent = c ? `Guess ${c.name}` : "Guess here";
}
function mast(at, cc, still) { const el = document.createElement("div"); el.innerHTML = `<div class="mast${still ? " still" : ""}" style="background-image:url(flags/${cc.toLowerCase()}.svg)"></div>`; masts.push(new ml.Marker({ element: el, subpixelPositioning: true, opacityWhenCovered: "0" }).setLngLat(at).addTo(map)); }
function guesspin(at) { const el = document.createElement("div"); el.className = "pinwrap still"; el.innerHTML = '<div class="pin"></div>'; masts.push(new ml.Marker({ element: el, anchor: "bottom", subpixelPositioning: true, opacityWhenCovered: "0" }).setLngLat(at).addTo(map)); }
function guess() {
  if (!G?.at || document.body.dataset.view !== "play") return;
  const c = G.cities[G.r], right = G.cc === c.cc, to = c.city ? c.at : right ? null : border(G.at, c.cc), d = to ? km(G.at, to) : 0, s = score(d, right), pts = s.dist + s.land;
  G.rounds.push({ id: c.id, city: c.city, cc: c.cc, at: c.at, me: G.at.map(v => +v.toFixed(2)), km: Math.round(d), pts, ok: right });
  if (G.kind === "daily") store.set("now", { day: G.day, ids: G.cities.map(x => x.id), rounds: G.rounds });
  if (radio.line) keep([radio.line.url]); if (G.cities[G.r + 1]) warm(G.cities[G.r + 1]);
  const last = G.rounds.length === ROUNDS, others = radio.on.map(o => (o[2] ? `<a href="${esc(o[2])}" target="_blank" rel="noopener">${esc(o[0])}</a>` : esc(o[0])) + (o[5] ? `<span> in ${esc(o[5])}</span>` : ""));
  $("result").innerHTML = `<div class="res"><div class="place"><img src="flags/${c.cc.toLowerCase()}.svg" alt="">${esc(where(c))}</div><div class="pts"><span id="count">0</span></div>
    <div class="bar"><i></i><i></i></div>
    <div class="split">${c.city ? `<span><b>${n0(d)} km</b> away, ${n0(s.dist)} points</span><span><b>${right ? "Right country" : "Wrong country"}</b>, ${right ? `${n0(s.land)} bonus` : "no bonus"}</span>` : `<span><b>${right ? "Right country" : `${n0(d)} km`}</b>${right ? "" : " from the border"}</span>`}</div></div>
    <div class="foot"><p class="heard">Stations: ${others.join(", ")}</p><button id="next" class="go" type="button">${last ? "Final Score" : c.city ? "Next City" : "Next Country"}</button></div>`;
  view("result"); track(); $("next").onclick = last ? finish : () => { G.r++; openRound(); };
  const bars = $("result").querySelectorAll(".bar i"); requestAnimationFrame(() => requestAnimationFrame(() => { bars[0].style.width = s.dist / FULL * 100 + "%"; bars[1].style.width = s.land / FULL * 100 + "%"; }));
  const t0 = performance.now(), ms = calm ? 1 : 1400; (function up(t) { const k = Math.min(1, Math.max(0, (t - t0) / ms)); if ($("count")) $("count").textContent = n0(pts * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(up); })(t0);
  pin.setDraggable(false); mast(c.at, c.cc); map.getSource("chosen").setData(fc([])); map.getSource("truth").setData(shapes(cc => cc === c.cc));
  map.getSource("dots").setData(fc(c.city ? [] : radio.on.filter(o => o[6]).map(o => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: o[6] } }))));
  if (to) map.getSource("arcs").setData(fc([{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: arc(G.at, to) } }]));
  const mid = arc(G.at, c.at)[32], reach = c.city ? 0 : c.wide; (refit = () => frame([((mid[0] + 540) % 360) - 180, mid[1]], .72, Math.min(180, Math.max(6, km(G.at, c.at) / R / rad + reach))))();
  $("next").focus({ preventScroll: true });
}
function finish() {
  hush(); const rec = { day: G.day, kind: G.kind, seed: G.seed, rounds: G.rounds, total: total(G.rounds) }, H = store.get("history", []);
  const past = G.kind === "daily" ? H.filter(h => h.kind === "daily").map(h => h.total) : []; H.push(rec); store.set("history", H.slice(-500)); if (G.kind === "daily") store.set("now", null);
  showFinal(rec, G.beat, past);
}
function showFinal(rec, beat, past = []) {
  clearMap(); G = G ?? {}; G.rounds = rec.rounds; view("final"); track();
  const notes = []; if (beat != null) notes.push(rec.total > beat ? `You beat ${n0(beat)} by ${n0(rec.total - beat)}` : rec.total === beat ? `Tied on ${n0(beat)}` : `${n0(beat - rec.total)} short of ${n0(beat)}`);
  if (past.length) notes.push(rec.total > Math.max(...past) ? "Your best score so far" : `Your average is ${n0(past.reduce((a, b) => a + b) / past.length)}`);
  const s = streak(); if (rec.kind === "daily" && s > 1) notes.push(`${s} days in a row`);
  $("final").innerHTML = `<p class="date">${rec.kind === "daily" ? "Daily" : rec.kind === "free" ? "Free Play" : "Challenge"}, ${dayName(rec.day)}</p><h2>${n0(rec.total)} <small>/ ${n0(ROUNDS * FULL)}</small></h2>${notes.length ? `<p class="soft">${notes.join(". ")}</p>` : ""}
    <div class="rows">${rec.rounds.map(r => `<div class="row"><img src="flags/${r.cc.toLowerCase()}.svg" alt=""><div><b>${esc(where(r))}</b><span>${r.ok && !r.city ? "Right country" : `${n0(r.km)} km away`}</span></div><strong>${n0(r.pts)}</strong></div>`).join("")}</div>
    <div class="btns"><button id="share" class="go" type="button">Share</button><button id="again" type="button">Free Play</button></div>`;
  $("share").onclick = () => share(rec); $("again").onclick = free;
  rec.rounds.forEach(r => mast(r.at, r.cc, true)); rec.rounds.forEach(r => guesspin(r.me));
  map.getSource("arcs").setData(fc(rec.rounds.map(r => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: arc(r.me, r.at) } }))));
  whole([rec.rounds[0].at[0], 12]); setTimeout(() => document.body.dataset.view === "final" && spin(true), 1800);
}
/* free play leaves out the countries in your last three games */
const free = () => {
  const last = new Set(store.get("history", []).slice(-3).flatMap(h => h.rounds.map(r => r.cc))); let seed, n = 0;
  do seed = word(); while (n++ < 300 && five(seed).some(c => last.has(c.cc)));
  begin("free", five(seed), null, seed);
};

/* ---------- sharing and history ---------- */
const light = p => p >= 9500 ? "🎯" : p >= 6500 ? "🟢" : p >= 3500 ? "🟡" : p >= 1500 ? "🟠" : "🔴";
async function share(rec) {
  const seed = rec.seed ?? (rec.kind === "daily" ? rec.day : ""), ids = rec.rounds.map(r => r.id), short = seed && five(seed).every((c, i) => c.id === ids[i]);
  const url = `${location.origin}${location.pathname}#${short ? `${seed.replace(/^\d{4}|-/g, "")}-${rec.total}` : `p=${ids.join(".")}&t=${rec.total}`}`;
  // \u200c is invisible: without it WhatsApp links the "918 / 50" in "21,918 / 50,000" as a phone number
  const text = `${NAME}, ${dayName(rec.day)}\n${n0(rec.total)}\u200c / ${n0(ROUNDS * FULL)}\n${rec.rounds.map(r => light(r.pts)).join("")}`;
  if (navigator.share && matchMedia("(pointer:coarse)").matches) { try { await navigator.share({ text, url }); } catch {} return; }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); toast("Copied"); } catch { toast("Couldn't copy"); }
}
let tt; function toast(t) { $("toast").textContent = t; $("toast").classList.add("on"); clearTimeout(tt); tt = setTimeout(() => $("toast").classList.remove("on"), 1800); }
function streak() {
  const days = new Set(store.get("history", []).filter(h => h.kind === "daily").map(h => h.day)), d = new Date(); let n = 0;
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); } return n;
}
const CONT = { EU: "Europe", AS: "Asia", AF: "Africa", NA: "North America", SA: "South America", OC: "Oceania" };
function showHistory() {
  const H = store.get("history", []).map((h, i) => ({ ...h, i })).filter(h => h.kind === "daily"); under(); hush(); clearMap(); view("history"); setTimeout(() => { if (document.body.dataset.view === "history") { whole(); setTimeout(() => document.body.dataset.view === "history" && spin(true), 1500); } }, 0);
  if (!H.length) { $("history").innerHTML = '<h2>No daily games yet</h2><div class="btns" style="margin-top:16px"><button class="go" id="hgo" type="button">Play</button></div>'; $("hgo").onclick = home; return; }
  const T = H.map(h => h.total), tile = (v, l) => `<div><b>${v}</b>${l}</div>`;
  lit(); const F = found(), per = Object.entries(CONT).map(([k, name]) => { const L = lands.filter(l => l.cont === k).map(l => l.cc); return [name, L.filter(cc => F.has(cc)).length, L.length]; }).filter(c => c[2]).sort((a, b) => b[2] - a[2]);
  $("history").innerHTML = `<h2>Your Scores</h2><div class="tiles">${tile(H.length, "Played")}${tile(n0(T.reduce((a, b) => a + b) / T.length), "Average")}${tile(n0(Math.max(...T)), "Best")}${tile(streak(), "Streak")}</div>
    <p class="found"><b>${per.reduce((s, c) => s + c[1], 0)}</b> of ${lands.length} countries found</p>
    <ul class="conts">${per.map(([name, n, of]) => `<li>${name}<i style="--w:${n / of * 100}%"></i><span><b>${n}</b> of ${of}</span></li>`).join("")}</ul>
    ${T.length > 2 ? `<div class="spark" aria-hidden="true">${T.slice(-30).map(t => `<i style="height:${t / (ROUNDS * FULL) * 100}%"></i>`).join("")}</div>` : ""}
    <div>${H.map(h => `<button class="row" type="button" data-h="${h.i}"><div><b>${dayName(h.day)}</b></div><div class="mini">${h.rounds.map(r => `<i style="height:${r.pts / FULL * 100}%"></i>`).join("")}</div><strong>${n0(h.total)}</strong></button>`).reverse().slice(0, 60).join("")}</div>`;
}
$("history").addEventListener("click", e => { const b = e.target.closest("[data-h]"); if (b) { spin(false); showFinal(store.get("history", [])[+b.dataset.h]); } });

/* every country you have pinned, lit on the globe */
const found = () => new Set(store.get("history", []).flatMap(h => h.rounds).filter(r => r.ok ?? countryAt(r.me)?.cc === r.cc).map(r => r.cc));
const shapes = f => fc(countries.features.filter(x => f(x.properties.cc)).map(({ type, properties, geometry }) => ({ type, properties, geometry })));
function lit() { const F = found(); map.getSource("truth").setData(shapes(cc => F.has(cc))); }

let idle;
function home() {
  hush(); clearMap(); lit(); ball.found = found(); roomAt = null; view("start"); const day = dayKey(), done = store.get("history", []).find(h => h.kind === "daily" && h.day === day), now = store.get("now", null), L = link(), s = streak();
  $("today").textContent = new Date().toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long" });
  $("streaks").textContent = s ? `${s}-day streak` : "";
  const ids = five(day), same = L && L.cities.every((c, i) => c.id === ids[i].id);
  $("startline").textContent = L && !(same && done) ? `Your friend got ${n0(L.s)}` : done ? `Today's score: ${n0(done.total)}` : "Where on Earth is this music playing?";
  const b = $("daily"); b.disabled = $("free").disabled = false;
  if (L && !(same && done)) { b.textContent = "Beat Their Score"; b.onclick = () => begin(same ? "daily" : "challenge", L.cities, L.s, L.seed); }
  else if (done) { b.textContent = "See Your Guesses"; b.onclick = () => { under(); spin(false); showFinal(done, same ? L.s : null); }; }
  else { b.textContent = now?.day === day && now.rounds.length ? "Continue" : "Play Today's Game"; b.onclick = () => begin("daily", ids); }
  $("free").onclick = free; if (!done || L) warm(now?.day === day && !L ? byId(now.ids[now.rounds.length], day) ?? ids[0] : (L?.cities ?? ids)[0]);
  clearTimeout(idle); idle = setTimeout(() => document.body.dataset.view === "start" && keep([]), 60000); whole(undefined, 600);
}

$("home").onclick = home; $("histbtn").onclick = showHistory; $("guess").onclick = guess;
$("play").onclick = () => radio.state === "off" ? tune(radio.i) : (hush(), say("Paused"));
$("dial").addEventListener("click", e => { const x = (e.clientX - $("dial").getBoundingClientRect().left) / $("dial").clientWidth; const i = P.reduce((b, p, j) => Math.abs(p - x) < Math.abs(P[b] - x) ? j : b, 0); pick(i); });
$("vol").oninput = () => { if (radio.line) radio.line.a.volume = $("vol").value; };
addEventListener("keydown", e => {
  if (document.body.dataset.view !== "play" || e.target.tagName === "INPUT" || e.ctrlKey || e.metaKey) return;
  if (e.code === "Space") { e.preventDefault(); $("play").click(); }
  if (e.key === "Enter" && G.at) { e.preventDefault(); guess(); }
  const i = +e.key - 1; if (radio.on[i]) pick(i);
});
addEventListener("hashchange", async () => { await needCities(); home(); });
let rz, refit; addEventListener("resize", () => { roomAt = null; clearTimeout(rz); rz = setTimeout(() => document.body.dataset.view === "result" ? refit() : whole(undefined, 200), 200); });

await Promise.all([ready, needCities()]);
document.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"); document.querySelector(".maplibregl-ctrl-attrib")?.removeAttribute("open");
setInterval(() => ["dark", "near"].forEach(s => map.getSource(s).setTiles(now10(s))), 6e5);
home();
if (["localhost", "127.0.0.1"].includes(location.hostname)) window.__game = { map, ball, radio, lines, tune, five, score, km, countryAt, border, place, get G() { return G; } };
