// Works out who is lifting from everybody a people model found. No browser code.
// On a bench press the one lifting lies down and holds their hands up. A spotter stands, with the hands low or on the hips.
import {median} from './core.js';
import {alike, differ, facing, isFlat, size, usual} from './bench.js';
const NECK = 33, PELVIS = 34, FROM = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]; // where the model's 17 points go among the 35
const NEAR = [[1, 2], [3, 2], [4, 5], [6, 5], [9, 0], [10, 0], [17, 15], [19, 15], [21, 15], [18, 16], [20, 16], [22, 16], [29, 27], [31, 27], [30, 28], [32, 28]];
/* One person from the model as 35 points in picture pixels. k: 17 rows of x, y, sure. Points it doesn't give, such as the
   fingers and toes, stand on the nearest one it does and are marked as not seen. */
export function fromModel(k, sure = 1) {
  const lm = Array(35); FROM.forEach((i, n) => { lm[i] = {x: k[n][0], y: k[n][1], v: k[n][2]}; }); for (const [i, j] of NEAR) lm[i] = {...lm[j], v: 0};
  const m = (a, b) => ({x: (lm[a].x + lm[b].x) / 2, y: (lm[a].y + lm[b].y) / 2, v: Math.min(lm[a].v, lm[b].v)}); lm[NECK] = m(11, 12); lm[PELVIS] = m(23, 24); lm.sure = sure; return lm;
}
// The model often reports one person several times. Keeps the surest of each.
export function oneEach(list) { const out = []; for (const lm of [...list].sort((a, b) => b.sure - a.sure)) if (!out.some(q => differ(lm, q) < .3 || differ(q, lm) < .3)) out.push(lm); return out; }
// How far the higher hand is above the neck, in trunk lengths, or null when neither hand is seen.
export const reach = lm => { const h = [15, 16].filter(i => lm[i].v > .4).map(i => (lm[NECK].y - lm[i].y) / size(lm)); return h.length ? Math.max(...h) : null; };
// Lying, as far as one picture tells: flat across it, or with the hands up and a trunk so squashed by the view from the end of the bench that it's shorter than the shoulders are wide.
export const lies = lm => isFlat(lm) || reach(lm) > .3 && Math.hypot(lm[NECK].x - lm[PELVIS].x, lm[NECK].y - lm[PELVIS].y) < .8 * Math.hypot(lm[11].x - lm[12].x, lm[11].y - lm[12].y);
// From 0 to 1: how much one sighting looks like someone on a bench with a bar. The shoulders must be in sight: the model makes up bodies from a pair of legs.
export function onBench(lm) { const up = reach(lm), best = (a, b) => Math.max(lm[a].v, lm[b].v), seen = best(11, 12) * (.5 + .5 * best(23, 24)); return lm.sure * seen * (isFlat(lm) ? up == null ? .2 : up > .15 ? 1 : up > -.45 ? .6 : .1 : up != null && up > .15 ? .5 : 0); }
/* With the head hidden behind the plates the model sometimes takes the hips for the shoulders. The bar is over the chest, so a
   plate that is out past the hips gives it away, and otherEnd puts it right: what it took for shoulders are the hips. */
export function wrongEnd(lm, plate) { const n = lm[NECK], p = lm[PELVIS], ax = n.x - p.x, ay = n.y - p.y; return isFlat(lm) && ((plate.x - p.x) * ax + (plate.y - p.y) * ay) / (ax * ax + ay * ay || 1) < .35; }
export const otherEnd = lm => { const q = lm.map((p, i) => i < 11 || i > 24 && i < 33 ? {...p, v: 0} : p); for (const [a, b] of [[11, 23], [12, 24], [NECK, PELVIS]]) [q[a], q[b]] = [q[b], q[a]]; return q; };
const moved = (lm, c, s) => lm.map(p => ({...p, x: p.x + s * (c?.x || 0), y: p.y + s * (c?.y || 0)}));
/* Who is on the bench. frames: [{t, people, cam}], people from oneEach, cam how far the camera's view had moved. near: someone
   picked by hand, {t, lm}: then it is them or nobody. Gives {seen: [{t, lm}], t, lm, flat (are they lying), up, share, worth, rival, sure} or null.
   lm is the middle of all sightings, where they lie at time t. share: in how many of the frames they were seen.
   worth: how much they look like it, from 0 to 1. rival: the next best, as a part of that. */
export function findBencher(frames, near) {
  const all = frames.flatMap((f, i) => f.people.map(lm => ({i, lm, at: moved(lm, f.cam, -1), b: onBench(lm)}))), groups = [];
  // A bencher's trunk stays put, so all sightings of them lie in one place. Start from the best and gather what lies there.
  const gather = (at, pool) => { const m = new Map(); for (const q of pool) if (differ(q.at, at) < .45 && alike(q.at, at)) { const had = m.get(q.i); if (!had || q.b > had.b || q.b === had.b && q.lm.sure > had.lm.sure) m.set(q.i, q); } return [...m.values()]; };
  const sum = Q => Q.reduce((z, q) => z + q.b, 0) / frames.length;
  for (const s of all.filter(q => q.b > 0).sort((a, b) => b.b - a.b)) { if (s.used) continue; const Q = gather(s.at, all.filter(q => !q.used)); for (const q of all) if (differ(q.at, s.at) < .45) q.used = true; groups.push({Q, worth: sum(Q)}); }
  groups.sort((a, b) => b.worth - a.worth); let [g, next] = groups;
  if (near) { const f = frames.reduce((a, q) => Math.abs(q.t - near.t) < Math.abs(a.t - near.t) ? q : a), Q = gather(moved(near.lm, f.cam, -1), all); if (!Q.length) return null; g = {Q, worth: sum(Q)}; next = groups.find(q => !q.Q.some(p => Q.includes(p))); }
  if (!g) return null;
  const Q = g.Q.sort((a, b) => a.i - b.i), best = Q.reduce((a, q) => q.b > a.b ? q : a), f = frames[best.i], mid = usual(Q.map(q => q.at), best.at), ups = Q.map(q => reach(q.lm)).filter(v => v != null), rival = next ? next.worth / (g.worth || 1e-6) : 0;
  return {seen: Q.map(q => ({t: frames[q.i].t, lm: facing(q.lm, best.lm)})), t: f.t, lm: moved(mid, f.cam, 1), flat: isFlat(mid) || 2 * Q.filter(q => lies(q.lm)).length > Q.length, up: ups.length ? median(ups) : null, share: Q.length / frames.length, worth: g.worth, rival, sure: g.worth > .15 && rival < .45};
}
