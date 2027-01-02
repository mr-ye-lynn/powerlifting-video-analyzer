// Keeps to one body that lies still, as on a bench. No browser code. People are 35-point arrays in pixels.
import {median} from './core.js';
const NECK = 33, PELVIS = 34, CORE = [0, 11, 12, 23, 24, 25, 26], ARMS = [13, 14, 15, 16, 17, 18, 19, 20, 21, 22], RAD = Math.PI / 180;
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), mean = a => a.reduce((s, v) => s + v, 0) / a.length;
export const size = lm => Math.max(far(lm[NECK], lm[PELVIS]), far(lm[11], lm[12]), 1);
// Which way the head points in the picture, in degrees clockwise from straight up.
export const heading = lm => Math.atan2(lm[NECK].x - lm[PELVIS].x, lm[PELVIS].y - lm[NECK].y) / RAD;
export const isFlat = lm => Math.abs(heading(lm)) > 50; // lying, as seen from the side or the head end
export const shiftBy = (lm, dx, dy) => lm.map(p => ({x: p.x + dx, y: p.y + dy, v: p.v}));
const PAIRS = Array.from({length: 11}, (_, k) => [11 + 2 * k, 12 + 2 * k]);
const mirror = lm => { const q = lm.slice(); for (const [a, b] of PAIRS) [q[a], q[b]] = [q[b], q[a]]; return q; };
const gap = (a, b) => mean(CORE.map(i => far(a[i], b[i])).sort((p, q) => p - q).slice(0, 5)); // two of the seven may be off: a hidden knee, a turned head
// The same body with left and right named as in b. From the side the model often mixes them up.
export const facing = (lm, b) => { const m = mirror(lm); return gap(m, b) < gap(lm, b) ? m : lm; };
export const differ = (a, b) => Math.min(gap(a, b), gap(mirror(a), b)) / size(b); // how far apart two bodies lie, in trunk lengths
// Could these be one body lying still? They must be about as big and point the same way. Seen from the end of the bench the trunk is too short to tell a way.
const stubby = lm => far(lm[NECK], lm[PELVIS]) < .8 * far(lm[11], lm[12]);
export const alike = (a, b) => { const k = size(a) / size(b); return k > .55 && k < 1.8 && (stubby(a) || stubby(b) || Math.abs(((heading(a) - heading(b)) % 360 + 540) % 360 - 180) < 50); };
// The middle of many views of one body. Arms come from like.
export const usual = (list, like) => { const A = list.map(q => facing(q, like)); return A.length < 3 ? like : like.map((p, i) => ARMS.includes(i) ? p : {x: median(A.map(q => q[i].x)), y: median(A.map(q => q[i].y)), v: median(A.map(q => q[i].v))}); };
// The body among these that lies where it should, named left and right the same way. Somebody standing over the bench does not fit.
export function fits(list, want, most = .33) { let best = null, d = most; for (const q of list) { const g = differ(q, want); if (g < d && alike(q, want)) { d = g; best = q; } } return best && {lm: facing(best, want), off: d}; }
/* On a bench the body stays put, so it is carried over a short gap between two sightings. The arms move, so after .45 s they are left out.
   F: as for settleBody. times: [{t, x, y}], the moments wanted and the camera's movement at each. Gives [{t, lm}] for the gaps. */
export function bridge(F, times, most = 1.5) {
  const out = []; let j = 0; for (const q of times) { while (j < F.length && F[j].t < q.t) j++; const a = F[j - 1], b = F[j]; if (!a || !b || b.t === q.t || b.t - a.t > most) continue;
    const to = f => shiftBy(f.lm, q.x - f.x, q.y - f.y), A = to(a), B = facing(to(b), A); if (differ(B, A) > .3) continue; const u = (q.t - a.t) / (b.t - a.t); out.push({t: q.t, lm: A.map((p, i) => ({x: p.x + u * (B[i].x - p.x), y: p.y + u * (B[i].y - p.y), v: ARMS.includes(i) && b.t - a.t > .45 ? 0 : Math.min(p.v, B[i].v)}))}); }
  return out;
}
/* Cleans up a finished set. F: [{t, lm, bar}] in order, bar where the plate is or null. On a bench only the arms move, so the
   rest is the middle of what was seen around each moment. Arms that do not go up and down with the bar are somebody else's, or
   a guess: they are marked as not seen. */
export function settleBody(F) {
  const L = F.length ? median(F.map(f => size(f.lm))) : 1, out = F.map(({t, lm}, k) => { const near = []; for (let j = k; j >= 0 && t - F[j].t < .5; j--) near.push(F[j].lm); for (let j = k + 1; j < F.length && F[j].t - t < .5; j++) near.push(F[j].lm); return near.length < 3 ? lm.slice() : usual(near, lm); });
  const bars = F.filter(f => f.bar), rise = bars.length > 7 ? spread(bars.map(f => f.bar.y)) : 0;
  for (const [e, w] of [[13, 15], [14, 16]]) {
    const ok = F.map(f => f.bar && rise > .15 * L ? f.lm[w].y - f.bar.y : null).filter(v => v != null), m = ok.length ? median(ok) : 0, slip = ok.length ? median(ok.map(v => Math.abs(v - m))) : 0, apart = spread(F.filter(f => f.bar).map(f => f.lm[w].y)), trust = ok.length < 8 || slip < .16 * L && apart > .45 * rise;
    F.forEach((f, k) => { const stray = ok.length >= 8 && f.bar && Math.abs(f.lm[w].y - f.bar.y - m) > .45 * L; if (!trust || stray) for (const i of [e, w, w + 2, w + 4, w + 6]) out[k][i] = {...out[k][i], v: 0}; });
  }
  return out.map((lm, k) => ({t: F[k].t, lm}));
}
const spread = a => { const s = [...a].sort((p, q) => p - q); return s.length ? s[Math.round((s.length - 1) * .95)] - s[Math.round((s.length - 1) * .05)] : 0; };
