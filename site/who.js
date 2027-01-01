// Tells one person in the clip from another, so the lifter stays the lifter when a spotter steps in close.
// No browser code. People are 35-point arrays in pixels; a person's look is kept on the array as `look`.
import {median} from './core.js';
const NECK = 33, PELVIS = 34;
const mix = (a, b, u) => ({x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, v: Math.min(a.v, b.v)});
const lab = (r, g, b) => { const m = (r + g + b) / 3; return [m * .6, r - g, .5 * (r + g) - b]; }; // brightness counts less than colour: gym light changes as people bend
/* What someone looks like: the colours of their head, a grid over the shirt, their arms and their legs.
   img: {data, width, height}, the frame; s, x0, y0: image pixel = (point - origin) * s. */
export function looks(img, lm, s = 1, x0 = 0, y0 = 0) {
  const {data, width, height} = img, L = Math.hypot(lm[NECK].x - lm[PELVIS].x, lm[NECK].y - lm[PELVIS].y), wide = Math.hypot(lm[11].x - lm[12].x, lm[11].y - lm[12].y), rad = Math.max(1.5, .07 * Math.max(L, wide) * s);
  const spot = p => {
    const X = (p.x - x0) * s, Y = (p.y - y0) * s; if (!(p.v > .3) || X < 0 || Y < 0 || X >= width || Y >= height) return null; let r = 0, g = 0, b = 0, n = 0; const step = Math.max(1, rad / 2.5);
    for (let y = Math.max(0, Y - rad); y < Math.min(height, Y + rad); y += step) for (let x = Math.max(0, X - rad); x < Math.min(width, X + rad); x += step) { const i = 4 * ((y | 0) * width + (x | 0)); r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; } return n ? lab(r / n, g / n, b / n) : null;
  };
  const face = lm[0], up = {x: lm[NECK].x - lm[PELVIS].x, y: lm[NECK].y - lm[PELVIS].y}, hair = {x: mix(lm[7], lm[8], .5).x + .16 * up.x, y: mix(lm[7], lm[8], .5).y + .16 * up.y, v: face.v}, out = [spot(face), spot(hair)];
  for (const v of [.08, .33, .6, .88]) { const a = mix(lm[11], lm[23], v), b = mix(lm[12], lm[24], v); for (const u of [.12, .5, .88]) out.push(spot(mix(a, b, u))); }
  out.push(spot(mix(lm[11], lm[13], .5)), spot(mix(lm[12], lm[14], .5)), spot(mix(lm[23], lm[25], .45)), spot(mix(lm[24], lm[26], .45)), spot(mix(lm[25], lm[27], .5)), spot(mix(lm[26], lm[28], .5)));
  return out;
}
const median3 = P => P.length ? [0, 1, 2].map(k => median(P.map(p => p[k]))) : null;
const off = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// How differently two people are coloured, 0 to 1, over the parts seen in both. w: how much each part counts.
export function unlike(a, b, w) {
  let s = 0, n = 0; if (!a || !b) return .3; a.forEach((p, i) => { const q = b[i], u = w ? w[i] : 1; if (!p || !q || !u) return; s += u * Math.min(1, off(p, q) / 60); n += u; }); return n ? s / n : .3;
}
const trunk = lm => Math.hypot(lm[NECK].x - lm[PELVIS].x, lm[NECK].y - lm[PELVIS].y), broad = lm => Math.hypot(lm[11].x - lm[12].x, lm[11].y - lm[12].y);
const size = lm => Math.max(trunk(lm), 1.1 * broad(lm), 1), PTS = [0, NECK, PELVIS, 11, 12];
const moved = (a, b, dx = 0, dy = 0) => PTS.reduce((s, i) => s + Math.hypot(a[i].x - b[i].x - dx, a[i].y - b[i].y - dy), 0) / PTS.length;
/* Follows one person through frames where several may be found, from the moments they were pointed out.
   frames: [{t, people, cam, bar}], cam being how far the camera's view has shifted so far and bar where the plate is; marks: [{t, lm}]. Gives one body or null for each frame.
   It weighs the whole clip at once: where they were before and after, their size, their colours, and that their shoulders or hands stay with the bar. Losing them for a
   moment costs less than jumping to somebody else, so an unsure frame is left empty. */
export function followOne(frames, marks) {
  // The body that was pointed out may itself be a garbled one. Of those found in the same place, start from the one that
  // the frames around it agree with most.
  const firm = m => {
    const near = frames.filter(f => Math.abs(f.t - m.t) < .5), L = size(m.lm), held = lm => near.reduce((s, f) => s + Math.max(0, ...f.people.map(q => q === lm ? 0 : 1 - moved(q, lm) / (.5 * L))), 0), f = near.reduce((a, q) => !a || Math.abs(q.t - m.t) < Math.abs(a.t - m.t) ? q : a, null); let best = m, most = held(m.lm) * 1.15 + .05;
    for (const lm of f && Math.abs(f.t - m.t) < .2 ? f.people : []) if (Math.hypot(lm[0].x - m.lm[0].x, lm[0].y - m.lm[0].y) < .35 * Math.max(L, size(lm))) { const s = held(lm); if (s > most) { most = s; best = {t: f.t, lm}; } }
    return best;
  };
  // Once easily and once strictly. A body that only passes the easier test counts when it is right beside a sure one.
  const from = marks.map(firm), out = solve(frames, from, 2.2), strict = solve(frames, from, 1.8), sure = frames.filter((_, k) => strict[k] && strict[k] === out[k]).map(f => f.t);
  return out.map((lm, k) => lm && sure.some(t => Math.abs(t - frames[k].t) < .3) ? lm : null);
}
function solve(frames, marks, gain, tries = 3) {
  const n = frames.length, out = Array(n).fill(null); if (!n || !marks.length) return out; const L = median(marks.map(m => size(m.lm)));
  const held = new Map(); for (const m of marks) { let k = 0; frames.forEach((f, i) => { if (Math.abs(f.t - m.t) < Math.abs(frames[k].t - m.t)) k = i; }); const dt = Math.abs(frames[k].t - m.t); if (dt < .5) held.set(k, m.lm); }
  let me = median3s(marks.map(m => m.lm.look).filter(Boolean)), w = null, L0 = L, rivals = [], ties = [];
  // How close each body is to one found just before. Somebody who was already standing there has not become the lifter.
  const pan = (k, j) => { const A = frames[k].cam, B = frames[j].cam; return A && B ? [A.x - B.x, A.y - B.y] : [0, 0]; };
  const was = frames.map((f, k) => f.people.map(lm => { let d = 9; for (let j = k - 1; j >= 0 && f.t - frames[j].t < .5; j--) for (const q of frames[j].people) d = Math.min(d, moved(lm, q, ...pan(k, j)) / L); return d; }));
  const ms = marks.map(m => m.t), away = frames.map(f => Math.min(...ms.map(t => Math.abs(t - f.t)))), ring = [...away].sort((a, b) => a - b);
  for (let go = 0; go < tries; go++) {
    const own = frames.map((f, k) => f.people.map(lm => { const d = unlike(me, lm.look, w), r = Math.min(1, ...rivals.map(q => unlike(q, lm.look, w))), s = Math.abs(Math.log(size(lm) / L0)), h = held.get(k), e = f.bar ? ties.reduce((z, q) => z + q.w * Math.min(1, Math.max(0, Math.hypot(q.at(lm).x - f.bar.x - q.x, q.at(lm).y - f.bar.y - q.y) / L0 - q.loose) / .45), 0) : 0; return 5 * d + 3 * e + (rivals.length ? 4 * Math.max(0, d - r + .05) : 0) + 2 * Math.max(0, s - .15) + (h ? Math.min(25, 80 * Math.max(0, moved(h, lm) / L - .25)) - 25 : 0); }));
    const best = own.map(a => a.map(() => Infinity)), from = own.map(a => a.map(() => null)); let end = null, endCost = Infinity; const LOST = 3.2; // cost of a second without them
    for (let k = 0; k < n; k++) for (let i = 0; i < own[k].length; i++) {
      const a = frames[k].people[i]; best[k][i] = LOST * (frames[k].t - frames[0].t); let prev = null;
      for (let j = k - 1; j >= 0 && frames[k].t - frames[j].t < 3; j--) { if (k - j > 10 && j % 3 && !held.has(j)) continue; const dt = frames[k].t - frames[j].t, [dx, dy] = pan(k, j); for (let q = 0; q < own[j].length; q++) { const d = moved(a, frames[j].people[q], dx, dy) / L0, c = best[j][q] + 2.5 * Math.max(0, d - .05 - .9 * Math.min(dt, .8)) * (1 + .3 / Math.max(.1, dt)) + .5 * d + .25 * Math.abs(Math.log(size(a) / size(frames[j].people[q]))) * 2 + LOST * Math.max(0, dt - gapOf(frames, k)) + 15 * Math.min(1, Math.max(0, (d - was[k][i] - .1) / .25)) + 1.2 * unlike(a.look, frames[j].people[q].look); if (c < best[k][i]) { best[k][i] = c; prev = [j, q]; } } }
      best[k][i] += own[k][i] - (go ? gain : 3.4); from[k][i] = prev; const c = best[k][i] + LOST * (frames[n - 1].t - frames[k].t); if (c < endCost) { endCost = c; end = [k, i]; }
    }
    out.fill(null); for (let p = end; p; p = from[p[0]][p[1]]) out[p[0]] = frames[p[0]].people[p[1]];
    // Learn their colours from where they were surely found, and what tells them from everybody else.
    // It starts near the moments they were pointed out and works outwards.
    const far = ring[Math.min(n - 1, Math.ceil(n * (go + 1) / tries))], use = out.map((q, k) => away[k] <= far ? q : null), mine = use.filter(Boolean), rest = []; frames.forEach((f, k) => { if (use[k]) for (const lm of f.people) if (moved(lm, use[k]) > .7 * L0) rest.push(lm); }); if (mine.length < 5) break;
    me = median3s(mine.map(q => q.look).concat(...marks.map(m => Array(Math.ceil(mine.length / 4 / marks.length)).fill(m.lm.look))).filter(Boolean)); L0 = median(mine.map(size)); rivals = groups(rest);
    ties = [lm => lm[NECK], lm => ({x: (lm[15].x + lm[16].x) / 2, y: (lm[15].y + lm[16].y) / 2})].map(at => {
      const D = []; frames.forEach((f, k) => { if (f.bar && use[k]) { const p = at(use[k]); D.push([p.x - f.bar.x, p.y - f.bar.y]); } }); if (D.length < 8) return null;
      const x = median(D.map(q => q[0])), y = median(D.map(q => q[1])), loose = median(D.map(q => Math.hypot(q[0] - x, q[1] - y))) / L0; return {at, x, y, loose, w: Math.max(0, 1 - loose / .3)};
    }).filter(q => q && q.w > .2).sort((a, b) => b.w - a.w).slice(0, 1);
    w = me && me.map((p, i) => { if (!p) return 0; const own = mine.map(q => q.look?.[i]).filter(Boolean), spread = own.length ? median(own.map(q => off(q, p))) : 60, gap = Math.min(...rivals.map(r => r[i] ? off(r[i], p) : 40), 60); return .25 + Math.min(2, gap / (spread + 12)); });
  }
  return out;
}
/* Takes out single joints that leap onto somebody else for a moment while the rest of the body stays put.
   bodies: [{t, lm}] in order. */
export function steady(bodies) {
  const rel = bodies.map(({lm}) => lm.map(p => [p.x - lm[PELVIS].x, p.y - lm[PELVIS].y])), L = bodies.length ? median(bodies.map(q => size(q.lm))) : 1;
  return bodies.map(({t, lm}, k) => {
    const near = []; for (let j = Math.max(0, k - 4); j <= Math.min(bodies.length - 1, k + 4); j++) if (j !== k && Math.abs(bodies[j].t - t) < .32) near.push(j); if (near.length < 4) return {t, lm}; let put = lm;
    for (let i = 0; i < 33; i++) { const x = median(near.map(j => rel[j][i][0])), y = median(near.map(j => rel[j][i][1])); if (Math.hypot(rel[k][i][0] - x, rel[k][i][1] - y) > .38 * L) { if (put === lm) { put = lm.slice(); put.look = lm.look; } put[i] = {x: lm[PELVIS].x + x, y: lm[PELVIS].y + y, v: lm[i].v * .6}; } }
    return {t, lm: put};
  });
}
export const typical = list => median3s(list.filter(Boolean)); // one look standing for many
const gapOf = (F, k) => k ? F[k].t - F[k - 1].t : 0;
const median3s = looks => looks.length ? looks[0].map((_, i) => median3(looks.map(l => l[i]).filter(Boolean))) : null;
// The other people, sorted into a few typical looks.
function groups(rest) {
  const G = []; for (const lm of rest) { if (!lm.look) continue; let g = G.find(g => unlike(g[0], lm.look) < .22); if (!g) G.push(g = []); g.push(lm.look); } return G.filter(g => g.length >= 4).sort((a, b) => b.length - a.length).slice(0, 4).map(median3s);
}
