/* The opening screen: Earth as a disco ball. ball.json holds one entry per mirror, 0 for sea or [country, colour]. */
const ROWS = await fetch("data/ball.json").then(r => r.json());
const cv = document.getElementById("ball"), cx = cv.getContext("2d"), rad = Math.PI / 180, still = matchMedia("(prefers-reduced-motion:reduce)").matches;
const hex = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)), rnd = (n => () => (n = n * 16807 % 2147483647) / 2147483647)(7);
const SEA = [[24, 92, 214], [32, 112, 232], [44, 130, 244]], GAP = .93, TILT = 12 * rad, ct = Math.cos(TILT), st = Math.sin(TILT);
const unit = (lon, lat) => [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
/* each mirror sits a few degrees off true, which is what makes a real one twinkle */
const mirrors = ROWS.flatMap((row, i) => { const h = Math.PI / ROWS.length, lat = Math.PI / 2 - h * (i + .5), w = 2 * Math.PI / row.length; return row.map((m, k) => {
  const lon = -Math.PI + w * (k + .5), a = w / 2 * GAP, b = h / 2 * GAP;
  return { cc: m && m[0], rgb: m ? hex(m[1]) : SEA[Math.floor(rnd() * 3)], n: unit(lon + (rnd() - .5) * .2, lat + (rnd() - .5) * .2), p: [[-a, b], [a, b], [a, -b], [-a, -b]].map(([x, y]) => unit(lon + x, lat + y)) };
}); });
const LIGHTS = [[[-.5, .62, .6], [255, 255, 255]], [[.7, .25, .67], [255, 120, 80]], [[.1, -.5, .86], [90, 235, 180]], [[-.72, -.12, .68], [120, 170, 255]]].map(([v, c]) => { const h = [v[0], v[1], v[2] + 1], l = Math.hypot(...h); return { v, c, h: h.map(x => x / l) }; });
/* spots the ball throws on the wall behind */
const SPOTS = Array.from({ length: 150 }, () => ({ a: rnd() * 2 * Math.PI, y: rnd() * 2.2 - 1.1, s: 4 + rnd() * 8, c: ["255,255,255", "255,120,80", "90,235,180", "120,170,255"][Math.floor(rnd() * 4)], o: .12 + rnd() * .24 }));

export const ball = { lon: 10, found: new Set(), place: null };
function draw(t) {
  const W = innerWidth, H = innerHeight, d = Math.min(devicePixelRatio || 1, 2), { x: X, y: Y, r: r0, lon } = ball.place(); ball.lon = lon ?? ball.lon;
  if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
  cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, W, H);
  const L = -ball.lon * rad, cl = Math.cos(L), sl = Math.sin(L), far = Math.max(W, H) * .62;
  for (const s of SPOTS) {
    const a = Math.atan2(Math.sin(s.a + L), Math.cos(s.a + L)); if (Math.abs(a) > 1.2) continue;
    const x = X + Math.tan(a) * far * .7, y = Y + s.y * far / Math.cos(a) * .7, k = 1 / Math.cos(a);
    cx.fillStyle = `rgba(${s.c},${s.o * Math.min(1, (1.2 - Math.abs(a)) * 3)})`; cx.beginPath(); cx.ellipse(x, y, s.s * k * 1.5, s.s, a * .5, 0, 7); cx.fill();
  }
  const g = cx.createRadialGradient(X, Y, r0 * .8, X, Y, r0 * 1.55); g.addColorStop(0, "rgba(70,130,255,.3)"); g.addColorStop(1, "rgba(70,130,255,0)"); cx.fillStyle = g; cx.fillRect(X - r0 * 1.6, Y - r0 * 1.6, r0 * 3.2, r0 * 3.2);
  cx.strokeStyle = "#8b94a8"; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(X, 0); cx.lineTo(X, Y - r0); cx.stroke();
  cx.fillStyle = "#c3cad8"; cx.beginPath(); cx.roundRect(X - r0 * .07, Y - r0 * 1.06, r0 * .14, r0 * .1, 3); cx.fill();
  cx.fillStyle = "#071226"; cx.beginPath(); cx.arc(X, Y, r0, 0, 7); cx.fill();
  const turn = ([x, y, z]) => { const x1 = x * cl + z * sl, z1 = z * cl - x * sl; return [x1, y * ct - z1 * st, y * st + z1 * ct]; }, stars = [];
  for (const m of mirrors) {
    const n = turn(m.n); if (n[2] < -.12) continue;
    const P = m.p.map(turn); if (P.every(p => p[2] < .02)) continue;
    const lit = ball.found.has(m.cc), base = lit ? [70, 224, 160] : m.rgb; let k = .34 + .5 * Math.max(0, n[0] * -.5 + n[1] * .62 + n[2] * .6), add = [0, 0, 0], top = 0;
    /* the room in the mirror: bands of light and dark that slide over the facets as it turns */
    k += .2 * Math.sin(n[0] * 9 + n[1] * 5) * Math.cos(n[1] * 11 - n[0] * 3);
    for (const l of LIGHTS) { const s = Math.max(0, n[0] * l.h[0] + n[1] * l.h[1] + n[2] * l.h[2]) ** 170; if (s > .02) { l.c.forEach((c, i) => add[i] += c * s * 1.1); if (l === LIGHTS[0]) top = s; } }
    cx.fillStyle = `rgb(${base.map((c, i) => Math.min(255, Math.max(0, c * k * 1.25 + add[i])) | 0)})`;
    cx.beginPath(); P.forEach((p, i) => cx[i ? "lineTo" : "moveTo"](X + p[0] * r0, Y - p[1] * r0)); cx.closePath(); cx.fill();
    if (top > .8) stars.push([X + n[0] * r0, Y - n[1] * r0, (top - .8) * 5]);
  }
  cx.fillStyle = "#fff";
  for (const [x, y, s] of stars) { const q = r0 * .2 * s, e = q * .09; cx.globalAlpha = Math.min(1, s * 1.4); cx.beginPath(); cx.moveTo(x, y - q); for (const [a, b, c, f] of [[e, -e, q, 0], [e, e, 0, q], [-e, e, -q, 0], [-e, -e, 0, -q]]) cx.quadraticCurveTo(x + a, y + b, x + c, y + f); cx.fill(); } cx.globalAlpha = 1;
}
let last = 0;
(function tick(t) {
  requestAnimationFrame(tick); if (!ball.place || getComputedStyle(cv).opacity === "0") return last = t;
  if (!still) ball.lon = ((ball.lon - Math.min(60, t - last) * .009 + 540) % 360) - 180; last = t; draw(t);
})(0);
