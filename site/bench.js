// Finds someone lying on a bench. No browser code.
// The body model is made for upright people: with a spotter standing over the bench it likes to draw the spotter's upper body
// on the lifter's legs. So the picture is looked at many times through narrow strips laid over the lifter's chest, turned
// every way, and the body most of those looks agree on is the lifter. People are 35-point arrays in pixels.
import {median} from './core.js';
const NECK = 33, PELVIS = 34, CORE = [0, 11, 12, 23, 24, 25, 26], ARMS = [13, 14, 15, 16, 17, 18, 19, 20, 21, 22], FEET = [27, 28, 29, 30, 31, 32], RAD = Math.PI / 180;
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), mean = a => a.reduce((s, v) => s + v, 0) / a.length;
export const size = lm => Math.max(far(lm[NECK], lm[PELVIS]), far(lm[11], lm[12]), 1);
// Which way the head points in the picture, in degrees clockwise from straight up.
export const heading = lm => Math.atan2(lm[NECK].x - lm[PELVIS].x, lm[PELVIS].y - lm[NECK].y) / RAD;
export const isFlat = lm => Math.abs(heading(lm)) > 50; // lying, as seen from the side or the head end
export const chest = lm => ({x: lm[NECK].x + .3 * (lm[PELVIS].x - lm[NECK].x), y: lm[NECK].y + .3 * (lm[PELVIS].y - lm[NECK].y)});
export const shiftBy = (lm, dx, dy) => lm.map(p => ({x: p.x + dx, y: p.y + dy, v: p.v}));
/* A strip of the picture with the chest near the top and the head up, when dir is the way the head points.
   w and h are its size in picture pixels. to: from a place in the strip, 0 to 1 each way, back to the picture. */
export function strip(c, dir, len) {
  const w = 2 * len, h = 3.4 * len, a = dir * RAD; return {...c, a, w, h, top: .34 * h, to: (u, v) => { const x = u * w - w / 2, y = v * h - .34 * h; return {x: c.x + x * Math.cos(a) - y * Math.sin(a), y: c.y + x * Math.sin(a) + y * Math.cos(a)}; }};
}
// The looks to take around a tapped chest. big: the longer side of the picture. n: looks alternate between two sets of directions.
export const looksAround = (c, big, n = 0) => [.17, .26, .4].flatMap(f => [0, 90, 180, 270].map(a => strip(c, a + 45 * (n % 2), f * big)));
const PAIRS = Array.from({length: 11}, (_, k) => [11 + 2 * k, 12 + 2 * k]);
const mirror = lm => { const q = lm.slice(); for (const [a, b] of PAIRS) [q[a], q[b]] = [q[b], q[a]]; return q; };
const gap = (a, b) => mean(CORE.map(i => far(a[i], b[i])).sort((p, q) => p - q).slice(0, 5)); // two of the seven may be off: a hidden knee, a turned head
// The same body with left and right named as in b. From the side the model often mixes them up.
export const facing = (lm, b) => { const m = mirror(lm); return gap(m, b) < gap(lm, b) ? m : lm; };
export const differ = (a, b) => Math.min(gap(a, b), gap(mirror(a), b)) / size(b); // how far apart two bodies lie, in trunk lengths
// How far a place is from the trunk, in trunk lengths.
export function offTrunk(lm, x, y) { const a = lm[NECK], b = lm[PELVIS], X = b.x - a.x, Y = b.y - a.y, u = Math.min(1, Math.max(0, ((x - a.x) * X + (y - a.y) * Y) / (X * X + Y * Y || 1))); return Math.hypot(a.x + u * X - x, a.y + u * Y - y) / size(lm); }
/* The body most looks agree on, as {lm, votes, up}, or null. up: in what share of those looks the hands are above the neck. seen: bodies from all the looks. tap: a place on the chest.
   plate: the near plate if known. A bencher's head is at the bar's end of the bench, which settles which end is which. */
export function agree(seen, tap, plate) {
  let best = null, votes = 0; const on = seen.filter(lm => offTrunk(lm, tap.x, tap.y) < .35);
  for (const lm of on) { const L = size(lm), back = plate ? Math.max(0, far(lm[NECK], plate) - far(lm[PELVIS], plate)) / L : 0, s = on.reduce((z, q) => z + (q === lm ? 0 : Math.max(0, 1 - differ(q, lm) / .5)), 0) * (1 - .8 * Math.min(1, 2 * back)); if (!best || s > votes) { best = lm; votes = s; } }
  const like = on.filter(q => differ(q, best) < .3); return best && {lm: usual(like, best), votes, up: mean(like.map(q => +handsUp(q)))};
}
// How many of the looks found this very body, each counted by how closely.
export const backing = (seen, lm) => seen.reduce((z, q) => z + Math.max(0, 1 - differ(q, lm) / .5), 0);
export const handsUp = lm => Math.min(lm[15].y, lm[16].y) < lm[NECK].y - .1 * size(lm);
/* Is the one most looks agree on a bencher, rather than the body (hit) that was first found under the tap? bench: the lift is
   known to be a bench press. sure: the user said so. */
export function isLying(got, hit, bench, sure) {
  if (!got || got.votes < 2) return false; const flat = isFlat(got.lm), same = hit && differ(got.lm, hit) < .3; if (bench && (sure || flat || !same)) return true;
  // someone bent over a deadlift lies as flat, but with the hands hanging down
  return flat && (got.up >= .5 || !same && got.votes > 1.5 * (hit ? backing(got.seen, hit) : 0));
}
// The middle of many views of one body. Arms come from like.
export const usual = (list, like) => { const A = list.map(q => facing(q, like)); return A.length < 3 ? like : like.map((p, i) => ARMS.includes(i) ? p : {x: median(A.map(q => q[i].x)), y: median(A.map(q => q[i].y)), v: median(A.map(q => q[i].v))}); };
// Looks for one frame of a set, best first, from where the body is expected to be.
export const looksFor = lm => { const c = chest(lm), d = heading(lm), L = size(lm); return [[0, 1.4], [45, 1.1], [-45, 1.8], [180, 1.3], [90, 1.5]].map(([a, k]) => strip(c, d + a, k * L)); };
// The body among these that lies where it should, named left and right the same way. Somebody standing over the bench does not fit.
export function fits(list, want, most = .33) { let best = null, d = most; for (const q of list) { const g = differ(q, want); if (g < d) { d = g; best = q; } } return best && {lm: facing(best, want), off: d}; }
/* On a bench the body stays put, so it is carried over a short gap between two sightings. The arms move, so they are left out.
   F: as for settleBody. times: [{t, x, y}], the moments wanted and the camera's movement at each. Gives [{t, lm}] for the gaps. */
export function bridge(F, times, most = 1.5) {
  const out = []; let j = 0; for (const q of times) { while (j < F.length && F[j].t < q.t) j++; const a = F[j - 1], b = F[j]; if (!a || !b || b.t === q.t || b.t - a.t > most) continue;
    const to = f => shiftBy(f.lm, q.x - f.x, q.y - f.y), A = to(a), B = facing(to(b), A); if (differ(B, A) > .3) continue; const u = (q.t - a.t) / (b.t - a.t); out.push({t: q.t, lm: A.map((p, i) => ({x: p.x + u * (B[i].x - p.x), y: p.y + u * (B[i].y - p.y), v: ARMS.includes(i) ? 0 : Math.min(p.v, B[i].v)}))}); }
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
  return out.map((lm, k) => ({t: F[k].t, lm: lm.map((p, i) => FEET.includes(i) ? {...p, v: 0} : p)})); // the looks hardly reach the feet
}
const spread = a => { const s = [...a].sort((p, q) => p - q); return s.length ? s[Math.round((s.length - 1) * .95)] - s[Math.round((s.length - 1) * .05)] : 0; };
