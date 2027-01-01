// Plate finder and tracker, on greyscale frames.
export class Gray {
  constructor(w, h, Type = Float32Array) { this.w = w; this.h = h; this.d = new Type(w * h); }
  static from(img, Type) { const g = new Gray(img.width, img.height, Type), s = img.data; for (let i = 0, j = 0; i < g.d.length; i++, j += 4) g.d[i] = s[j] * 0.3 + s[j + 1] * 0.59 + s[j + 2] * 0.11; return g; }
  at(x, y) {
    x = Math.min(this.w - 1.001, Math.max(0, x)); y = Math.min(this.h - 1.001, Math.max(0, y));
    const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * this.w + i, d = this.d;
    return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + this.w] * (1 - u) + d[k + this.w + 1] * u) * v;
  }
}
// Matches the plate's pattern in eight wedges and trusts the best five, so a hand, upright or
// loose plate covering part of it does no harm. Spin is followed too, since plates turn as they move.
const WEDGE = 8, RINGS = 9, STEPS = 48, M = RINGS * STEPS, PER = M / WEDGE, KEEP = 5;
export class PlateTracker {
  constructor(g, x, y, r) {
    Object.assign(this, {r, x, y, q: 0, vx: 0, vy: 0, vq: 0, miss: 0}); this.buf = new Float32Array(M); this.sc = new Float32Array(WEDGE);
    this.t0 = this.patch(g, x, y, 0).slice(); this.t1 = this.t0.slice();
  }
  patch(g, x, y, q) { // samples ordered wedge by wedge, each wedge zero-mean and unit length
    const a = this.buf; let n = 0;
    for (let s = 0; s < STEPS; s++) { const t = s * 2 * Math.PI / STEPS + q, c = Math.cos(t), d = Math.sin(t); for (let k = 0; k < RINGS; k++) { const R = this.r * (.14 + .89 * k / (RINGS - 1)); a[n++] = g.at(x + c * R, y + d * R); } }
    return this.norm(a);
  }
  norm(a, e = 9) {
    for (let w = 0; w < WEDGE; w++) { const i = w * PER, j = i + PER; let m = 0, s = 0; for (let k = i; k < j; k++) m += a[k]; m /= PER; for (let k = i; k < j; k++) { a[k] -= m; s += a[k] * a[k]; } s = Math.sqrt(s + PER * e + 1e-9); for (let k = i; k < j; k++) a[k] /= s; }
    return a;
  }
  score(g, x, y, q) {
    const a = this.patch(g, x, y, q), z = this.sc;
    for (let w = 0; w < WEDGE; w++) { let p = 0, u = 0; for (let k = w * PER, j = k + PER; k < j; k++) { p += a[k] * this.t0[k]; u += a[k] * this.t1[k]; } z[w] = .35 * p + .65 * u; }
    z.sort(); let s = 0; for (let w = WEDGE - KEEP; w < WEDGE; w++) s += z[w]; return s / KEEP;
  }
  // reach: for quick scans with long gaps between frames, how many radii up or down to look
  step(g, frames = 1, reach = 0) {
    const px = this.x + this.vx * frames, py = this.y + this.vy * frames, pq = this.q + this.vq * frames, r = this.r;
    if (reach && !this.miss && this.score(g, this.x, this.y, this.q) > .93) return {x: this.x, y: this.y, c: .95}; // has not moved
    const R = reach ? r * reach : Math.min(r * (.5 + .2 * this.miss), r * 2), st = Math.max(1, r / (reach ? 5 : 9)), Q = reach ? .45 : .6; let best = -2, b = [px, py, pq];
    for (let dy = -R; dy <= R; dy += st) for (let dx = -R * Q; dx <= R * Q; dx += st) for (const dq of [-.1, 0, .1]) {
      const s = this.score(g, px + dx, py + dy, pq + dq) - (reach ? .012 : .05) * (dx * dx + dy * dy) / (r * r); if (s > best) { best = s; b = [px + dx, py + dy, pq + dq]; }
    }
    let c = this.score(g, ...b);
    for (let h = st / 2; h >= .12; h /= 2) for (let n = 0; n < 4; n++) { // downhill in x, y and spin
      let m = null; for (const d of [[h, 0, 0], [-h, 0, 0], [0, h, 0], [0, -h, 0], [0, 0, 1.5 * h / r], [0, 0, -1.5 * h / r]]) { const q = [b[0] + d[0], b[1] + d[1], b[2] + d[2]], s = this.score(g, ...q); if (s > c) { c = s; m = q; } }
      if (!m) break; b = m;
    }
    if (c < .5) { this.miss++; this.vx *= .6; this.vy *= .6; this.vq *= .6; return {x: this.x, y: this.y, c: 0}; }
    const k = this.miss ? .3 : .7, n = frames * (1 + this.miss), [x, y, q] = b;
    this.vx += ((x - this.x) / n - this.vx) * k; this.vy += ((y - this.y) / n - this.vy) * k; this.vq += ((q - this.q) / n - this.vq) * k * .7;
    this.x = x; this.y = y; this.q = q; this.miss = 0;
    if (c > .6) { const a = this.patch(g, x, y, q); for (let i = 0; i < M; i++) this.t1[i] = this.t1[i] * .6 + a[i] * .4; this.norm(this.t1, 0); }
    return {x, y, c};
  }
}
/* Everything plate-like in a quick scan, followed through it. shots: [{t, g}], about a fifth of a second apart.
   Returns [{r, path: [{t, x, y, c}]}]; c is how well the pattern still matches, 0 when lost. */
export function follow(shots, k, c) {
  const n = shots.length, path = Array(n); path[k] = {t: shots[k].t, x: c.x, y: c.y, c: 1}; if (n < 2) return {r: c.r, sc: c.sc ?? .4, path};
  const reach = Math.min(3, 1.4 * Math.max(1, (shots[1].t - shots[0].t) / .22));
  for (const d of [1, -1]) { const T = new PlateTracker(shots[k].g, c.x, c.y, c.r); for (let i = k + d; i >= 0 && i < n; i += d) { T.vx = T.vy = T.vq = 0; const q = T.miss > 8 ? {x: T.x, y: T.y, c: 0} : T.step(shots[i].g, 1, reach); path[i] = {t: shots[i].t, x: q.x, y: q.y, c: q.c}; } }
  return {r: c.r, sc: c.sc ?? .4, path};
}
export async function followCircles(shots, rest = async () => {}) {
  const out = [], n = shots.length;
  for (let s = 0; s < 7; s++) {
    const k = Math.min(n - 1, Math.round((s + .5) / 7 * n));
    for (const c of findPlates(shots[k].g, 7)) {
      if (out.some(b => { const p = b.path[k]; return p.c && Math.hypot(p.x - c.x, p.y - c.y) < .5 * c.r && Math.abs(Math.log(b.r / c.r)) < .35; })) continue;
      out.push(follow(shots, k, c)); await rest(s / 7);
    }
  }
  return out;
}
// Circle search: every strong edge votes for centres along its gradient. near: optional {x,y} where the hands are.
// tap: true means near is where the person touched, so stay close to it.
export const findPlate = (g, near, tap) => circles(g, near, tap)[0] || null;
// Every separate plate-like circle, clearest first.
export const findPlates = (g, n = 10) => { const out = []; for (const c of circles(g).sort((a, b) => b.sc - a.sc)) { if (c.sc < .2 || out.length >= n) break; if (!out.some(q => Math.hypot(q.x - c.x, q.y - c.y) < .6 * Math.max(q.r, c.r) && Math.abs(Math.log(q.r / c.r)) < .35)) out.push(c); } return out; };
function circles(g, near, tap) {
  const f = Math.max(1, Math.max(g.w, g.h) / 360), w = Math.floor(g.w / f), h = Math.floor(g.h / f), s = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0; for (const [i, j] of [[.25, .25], [.75, .25], [.25, .75], [.75, .75]]) a += g.at((x + i) * f, (y + j) * f); s[y * w + x] = a / 4; }
  const E = [], mags = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const k = y * w + x, gx = s[k + 1] - s[k - 1] + (s[k + 1 + w] - s[k - 1 + w] + s[k + 1 - w] - s[k - 1 - w]) / 2, gy = s[k + w] - s[k - w] + (s[k + w + 1] - s[k - w + 1] + s[k + w - 1] - s[k - w - 1]) / 2, m = Math.hypot(gx, gy);
    mags.push(m); E.push([x, y, gx / (m || 1), gy / (m || 1), m]);
  }
  const thr = Math.max(18, [...mags].sort((a, b) => b - a)[Math.floor(mags.length * 0.14)]), e = E.filter(q => q[4] >= thr);
  const dim = Math.min(w, h), r0 = Math.max(9, Math.round(dim * 0.07)), r1 = Math.round(dim * 0.3), cand = [];
  const G = new Float32Array(w * h * 2); for (const q of e) { const k = (q[1] * w + q[0]) * 2; G[k] = q[2]; G[k + 1] = q[3]; }
  for (let r = r0; r <= r1; r++) {
    const A = new Float32Array(w * h), top = [];
    for (const q of e) for (const d of [-1, 1]) { const x = Math.round(q[0] + d * r * q[2]), y = Math.round(q[1] + d * r * q[3]); if (x >= 0 && y >= 0 && x < w && y < h) A[y * w + x]++; }
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { if (!A[y * w + x]) continue; let c = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) c += A[(y + j) * w + x + i]; if (tap && Math.hypot(x * f - near.x, y * f - near.y) > dim * f * .05) continue; top.push([c, x, y]); }
    top.sort((a, b) => b[0] - a[0]); for (const t of top.slice(0, 25)) cand.push([t[1], t[2], r]);
  }
  // Keep the circle whose rim is really there most of the way round.
  const rim = (x, y, r) => { let n = 0; for (let a = 0; a < 72; a++) { const c = Math.cos(a * Math.PI / 36), d = Math.sin(a * Math.PI / 36); let hit = 0; for (let o = -1; o <= 1; o++) { const X = Math.round(x + c * (r + o)), Y = Math.round(y + d * (r + o)); if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = (Y * w + X) * 2; if (Math.abs(G[k] * c + G[k + 1] * d) > .9) hit = 1; } n += hit; } return n / 72; };
  const all = [];
  for (const [x, y, r] of cand) {
    let sc = rim(x, y, r) * Math.pow(r / r1, .5); if (near && !tap) sc *= 0.8 + 0.2 * Math.exp(-((x * f - near.x) ** 2 + (y * f - near.y) ** 2) / (2 * (dim * f * 0.25) ** 2));
    all.push({sc, x: (x + .5) * f, y: (y + .5) * f, r: r * f});
  }
  // Plates are full of rings (hub, lip, lettering): take the widest one that is nearly as clear.
  if (!near && !tap) return all.sort((a, b) => b.sc - a.sc);
  const m = Math.max(...all.map(c => c.sc)); return all.filter(c => c.sc > m * (tap ? 0.95 : 1) - 1e-9).sort((a, b) => b.r - a.r);
}

// How far the camera itself has turned since the first frame, from patches of background.
// People move too, so the answer is the shift most patches agree on, and "no movement" wins whenever enough of them say so.
export class CameraTracker {
  constructor() { this.x = 0; this.y = 0; this.px = 0; this.py = 0; this.prev = null; this.moved = 0; }
  small(g) {
    const f = Math.max(1, Math.max(g.w, g.h) / 320), w = Math.floor(g.w / f), h = Math.floor(g.h / f), d = new Float32Array(w * h); this.f = f;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = f === 1 ? g.d[y * g.w + x] : (g.at((x + .25) * f, (y + .25) * f) + g.at((x + .75) * f, (y + .25) * f) + g.at((x + .25) * f, (y + .75) * f) + g.at((x + .75) * f, (y + .75) * f)) / 4;
    return {w, h, d};
  }
  // skip: {x, y, r} of the plate, which moves on its own
  step(g, skip) {
    const c = this.small(g), p = this.prev; this.prev = c; if (!p) return {x: 0, y: 0};
    const {w, h} = c, B = 5, R = 7, m = B + 1, votes = [], ox = Math.round(this.px), oy = Math.round(this.py), nx = w > h ? 15 : 9, ny = w > h ? 9 : 15;
    const sad = (x, y, u, v) => { let s = 0; for (let j = -B; j <= B; j++) { let a = (y + j) * w + x - B, b = (y + j + v) * w + x + u - B; for (let i = -B; i <= B; i++) s += Math.abs(p.d[a++] - c.d[b++]); } return s; };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = Math.round(m + (i + .5) * (w - 2 * m) / nx), y = Math.round(m + (j + .5) * (h - 2 * m) / ny);
      if (skip && Math.hypot(x * this.f - skip.x, y * this.f - skip.y) < skip.r * 1.25) continue;
      let gx = 0, gy = 0, gxy = 0; for (let b = -B; b <= B; b++) for (let a = -B; a <= B; a++) { const k = (y + b) * w + x + a, q = p.d[k + 1] - p.d[k - 1], z = p.d[k + w] - p.d[k - w]; gx += q * q; gy += z * z; gxy += q * z; }
      const corner = (gx + gy) / 2 - Math.sqrt(((gx - gy) / 2) ** 2 + gxy * gxy); if (corner < 121 * 40) continue; // needs detail in both directions
      let best = Infinity, bu = 0, bv = 0;
      for (let v = oy - R; v <= oy + R; v++) for (let u = ox - R; u <= ox + R; u++) { if (x + u < m || y + v < m || x + u >= w - m || y + v >= h - m) continue; const s = sad(x, y, u, v); if (s < best) { best = s; bu = u; bv = v; } }
      if (best > 121 * 14 || x + bu < m + 1 || y + bv < m + 1 || x + bu >= w - m - 1 || y + bv >= h - m - 1) continue;
      const sub = (a, b, d) => { const e = a - 2 * b + d; return e > 0 ? Math.max(-.5, Math.min(.5, .5 * (a - d) / e)) : 0; };
      votes.push([bu + sub(sad(x, y, bu - 1, bv), best, sad(x, y, bu + 1, bv)), bv + sub(sad(x, y, bu, bv - 1), best, sad(x, y, bu, bv + 1))]);
    }
    const agree = (a, b, t) => votes.filter(q => Math.hypot(q[0] - a, q[1] - b) < t); let set = [];
    if (votes.length >= 8 && agree(0, 0, .3).length < votes.length * .4) {
      for (const q of votes) { const s = agree(q[0], q[1], .7); if (s.length > set.length) set = s; }
      if (set.length < Math.max(6, votes.length * .25)) set = [];
    }
    this.info = set.length + "/" + votes.length;
    const mid = k => { const a = set.map(q => q[k]).sort((a, b) => a - b); return a.length ? a[a.length >> 1] : 0; };
    this.px = mid(0); this.py = mid(1); this.x += this.px * this.f; this.y += this.py * this.f; this.moved = Math.max(this.moved, Math.hypot(this.x, this.y));
    return {x: this.x, y: this.y};
  }
}
