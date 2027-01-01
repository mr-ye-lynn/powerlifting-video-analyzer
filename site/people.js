// Works out who the lifter is, which lift it is and where the set starts and ends, from a quick scan of the clip.
// No browser code. People are 35-point arrays in pixels, heights grow downward as in the image.
import {median, turningPoints} from './core.js';
import {followOne, unlike} from './who.js';
const NECK = 33, PELVIS = 34, mid = (a, b) => ({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2});
export const torso = lm => Math.hypot(lm[NECK].x - lm[PELVIS].x, lm[NECK].y - lm[PELVIS].y);
export const hands = lm => { const a = lm[15], b = lm[16]; return Math.abs(a.v - b.v) > .35 ? (a.v > b.v ? a : b) : mid(a, b); };
const apart = (a, b) => (Math.hypot(a[NECK].x - b[NECK].x, a[NECK].y - b[NECK].y) + Math.hypot(a[PELVIS].x - b[PELVIS].x, a[PELVIS].y - b[PELVIS].y)) / 2;

// A body's size in pixels. Seen from above or bending toward the camera the trunk looks short, so the whole outline counts too.
const size = lm => { const P = lm.filter(p => p.v > .3), d = P.length < 4 ? 0 : Math.hypot(Math.max(...P.map(p => p.x)) - Math.min(...P.map(p => p.x)), Math.max(...P.map(p => p.y)) - Math.min(...P.map(p => p.y))); return Math.max(torso(lm), .28 * d, 1); };
const LIMBS = [[33, 34, .25], [11, 12, .1], [23, 24, .15], [33, 0, .15], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]];
// How far a tap is from this body, in body sizes. 0 is on it.
export function reach(lm, x, y) {
  let best = Infinity; const L = size(lm);
  for (const [i, j, pad = .08] of LIMBS) { const a = lm[i], b = lm[j]; if (Math.min(a.v, b.v) < .2) continue; const X = b.x - a.x, Y = b.y - a.y, u = Math.min(1, Math.max(0, ((x - a.x) * X + (y - a.y) * Y) / (X * X + Y * Y || 1))); best = Math.min(best, Math.max(0, Math.hypot(a.x + u * X - x, a.y + u * Y - y) / L - pad)); }
  const P = lm.filter(p => p.v > .3), xs = P.map(p => p.x), ys = P.map(p => p.y), e = .1 * L; // anywhere in the outline will do when nobody is closer
  return P.length > 5 && x > Math.min(...xs) - e && x < Math.max(...xs) + e && y > Math.min(...ys) - 2.5 * e && y < Math.max(...ys) + e ? Math.min(best, .3) : best;
}
// The person a tap means, or null when nobody is close enough.
// far: how close is close enough, in body sizes; px: or within a fingertip, in pixels, which is what matters for someone small.
export function bodyAt(people, x, y, far = .35, px = 0) { let best = null, d = Infinity; for (const lm of people) { const q = reach(lm, x, y); if (q > Math.max(far, px / size(lm))) continue; if (q < d || best && q === d && size(lm) < size(best)) { d = q; best = lm; } } return best; }
// Someone's usual trunk length over a whole track; one bent-over moment says little.
export const usual = track => median(track.map(q => torso(q.lm)));
/* Follows one chosen person through the scan, both ways from the moments they were picked. pick: {t, lm, marks?}.
   A scanned frame's `all` holds every body found, doubles too; `people` is the tidied list. */
export function followPerson(frames, pick) {
  const marks = pick.marks || [pick], got = followOne(frames.map(f => ({t: f.t, people: f.all || f.people, cam: f.cam})), marks), out = frames.flatMap((f, i) => got[i] ? [{t: f.t, lm: got[i]}] : []);
  for (const m of marks) if (!out.some(q => Math.abs(q.t - m.t) < .3)) out.push({t: m.t, lm: m.lm});
  return out.sort((a, b) => a.t - b.t);
}
// Does anybody else come close to this person between a and b? Then it takes care to keep them apart.
// need, share: how many of the frames must show it.
export function hasCompany(frames, track, a, b, need = 3, share = .06) {
  const near = new Map(track.map(q => [q.t, q.lm])), F = frames.filter(f => f.t > a && f.t < b && near.has(f.t)), L = track.length ? usual(track) : 1; if (!F.length) return false;
  const close = F.filter(f => { const me = near.get(f.t); return (f.all || f.people).some(q => size(q) > .65 * L && size(q) < 2.2 * L && apart(q, me) > .3 * L && Math.hypot(q[0].x - me[0].x, q[0].y - me[0].y) > .35 * L && Math.hypot((q[NECK].x + q[PELVIS].x - me[NECK].x - me[PELVIS].x) / 2, (q[NECK].y + q[PELVIS].y - me[NECK].y - me[PELVIS].y) / 2) < 2.4 * L); });
  return close.length >= Math.max(need, share * F.length);
}
// Same person from frame to frame.
export function link(frames) {
  const tracks = [];
  for (const f of frames) {
    const pairs = []; for (const lm of f.people) for (const k of tracks) { const q = k.at(-1), dt = f.t - q.t, L = Math.max(torso(lm), torso(q.lm), 1), d = apart(lm, q.lm) / L, size = Math.abs(Math.log(Math.max(1, torso(lm)) / Math.max(1, torso(q.lm)))); if (dt > 0 && dt < 4 && d < Math.min(1.3, .6 + .5 * dt) && size < .6) pairs.push([d + .4 * size + .1 * dt, lm, k]); }
    const used = new Set(); for (const [, lm, k] of pairs.sort((a, b) => a[0] - b[0])) if (!used.has(lm) && !used.has(k)) { used.add(lm); used.add(k); k.push({t: f.t, lm}); }
    for (const lm of f.people) if (!used.has(lm)) tracks.push([{t: f.t, lm}]);
  }
  return tracks.filter(k => k.length >= 5);
}
const quant = (a, q) => [...a].sort((p, r) => p - r)[Math.round((a.length - 1) * q)];

/* Takes the camera's own movement out of the circles: whatever step most of them share.
   Then finds the reps in each one. bars: from followCircles. */
export function barMoves(bars) {
  if (!bars.length) return []; const n = bars[0].path.length, cam = [{x: 0, y: 0}];
  for (let i = 1; i < n; i++) { const d = bars.filter(b => b.path[i].c && b.path[i - 1].c).map(b => ({x: b.path[i].x - b.path[i - 1].x, y: b.path[i].y - b.path[i - 1].y})), p = cam[i - 1]; cam.push(d.length < 4 ? p : {x: p.x + median(d.map(q => q.x)), y: p.y + median(d.map(q => q.y))}); }
  return bars.map(b => {
    const ok = b.path.map((p, i) => ({i, t: p.t, x: p.x - cam[i].x, y: cam[i].y - p.y, c: p.c})).filter(p => p.c > .68); if (ok.length < 8) return null;
    const y = ok.map(p => p.y), x = ok.map(p => p.x), range = (quant(y, .96) - quant(y, .04)) / b.r, side = (quant(x, .96) - quant(x, .04)) / b.r, tp = turningPoints(y, Math.max(.75, Math.min(1.3, range * .45)) * b.r), reps = [];
    for (let k = 0; k + 1 < tp.length; k++) if (!tp[k].top && tp[k + 1].top) { const rise = (y[tp[k + 1].i] - y[tp[k].i]) / b.r; if (rise < 4.5 && ok[tp[k + 1].i].t - ok[tp[k].i].t < 30) reps.push({low: tp[k].i, top: tp[k + 1].i, prev: tp[k - 1]?.i ?? null, rise}); }
    const typical = reps.length ? median(reps.map(r => r.rise)) : 0;
    return {r: b.r, k: b.k ?? 1, sc: b.sc, hands: b.hands, ok, y, range, side, c: ok.reduce((s, p) => s + p.c, 0) / ok.length, seen: ok.length / n, reps: reps.filter(r => r.rise > .6 * typical && r.rise < 1.5 * typical), cam};
  }).filter(Boolean);
}
// Scan samples around each rise of the bar, when the lifter must be holding it.
function moving(b) { const on = new Set(); for (const r of b.reps) { let i = r.top; const h = b.y[r.top] - b.y[r.low]; while (i > r.low && b.y[i] > b.y[r.low] + .08 * h) i--; for (let k = Math.max(0, i - 4); k <= Math.min(b.ok.length - 1, r.top + 3); k++) on.add(k); } return [...on].map(k => b.ok[k]); }
const corr = (a, b) => { const m = a.reduce((s, v) => s + v, 0) / a.length, n = b.reduce((s, v) => s + v, 0) / b.length; let x = 0, p = 0, q = 0; a.forEach((v, i) => { x += (v - m) * (b[i] - n); p += (v - m) ** 2; q += (b[i] - n) ** 2; }); return x / Math.sqrt(p * q || 1); };
// How firmly a person is holding this bar: their hands or upper back must rise and fall with it.
function grip(track, bar) {
  const near = new Map(track.map(q => [q.t, q.lm])), all = moving(bar), use = all.filter(p => near.has(p.t)).map(p => ({p, lm: near.get(p.t)})); if (use.length < Math.max(5, all.length * .22)) return null;
  const L = quant(use.map(q => torso(q.lm)), .6), by = q => -q.p.y - 0, cam = q => bar.cam[q.p.i], rise = (quant(use.map(by), .95) - quant(use.map(by), .05)) / bar.r; if (rise < .6) return null;
  const hy = use.map(q => hands(q.lm).y - cam(q).y - by(q)), ny = use.map(q => q.lm[NECK].y - cam(q).y - by(q)), wob = a => { const m = median(a); return median(a.map(v => Math.abs(v - m))); };
  const hx = median(use.map(q => Math.abs(hands(q.lm).x - cam(q).x - q.p.x))) / L, lean = quant(use.map(({lm}) => Math.atan2(Math.abs(lm[NECK].x - lm[PELVIS].x), lm[PELVIS].y - lm[NECK].y) * 180 / Math.PI), .25), off = median(ny.map(Math.abs)) / L, hOff = median(hy.map(Math.abs)) / L;
  const above = median(use.map(q => q.lm[NECK].y - hands(q.lm).y)) / L; // seen from the foot of the bench a bencher looks upright, but with the hands over their head
  const lift = lean > 52 || above > .45 ? 'bench' : off < .5 ? 'squat' : 'deadlift', loose = (lift === 'squat' ? wob(ny) : wob(hy)) / L;
  const bars = use.map(by), own = use.map(q => (lift === 'squat' ? q.lm[NECK].y : hands(q.lm).y) - cam(q).y), along = corr(own, bars); if (along < .45) return null; // moving, but not with this bar
  // The hands stay on the bar, so both must travel about as far. A shirt or a belt moves with the lifter, but less,
  // while a plate nearer the phone than the lifter looks as if it travels further.
  const hr = use.map(q => hands(q.lm).y - cam(q).y), far = Math.log((quant(hr, .95) - quant(hr, .05)) / (rise * bar.r)), slip = 2.5 * Math.max(0, far - .25, -far - .7);
  // From the front or an angle a plate is out to the side, so a circle on the chest is a logo or a shadow.
  const wide = median(use.map(q => Math.abs(q.lm[11].x - q.lm[12].x))) / L, onChest = !bar.hands && lift !== 'bench' && wide > .4 && median(use.map(({p, lm}) => { const x = p.x + bar.cam[p.i].x, y = bar.cam[p.i].y - p.y; return Math.abs(x - lm[NECK].x) < .6 * Math.abs(lm[11].x - lm[12].x) + .2 * L && y > lm[NECK].y - .1 * L && y < lm[PELVIS].y ? 1 : 0; })) > .5;
  return {L, lift, along, hold: 1.5 + 1.2 * (along - .7) - 2.2 * loose - .8 * (lift === 'squat' ? off : hOff) - .35 * Math.max(0, hx - 1) - 2 * Math.max(0, Math.abs(Math.log(bar.r / L / .45)) - .5) - (onChest ? 2 : 0) - slip - .3 * (1 - use.length / all.length)};
}
/* A bar over someone lying on a bench. Their place is known but their hands may not be, and near the phone the plate sits well
   to one side of them, so it is enough that it goes up and down over the chest by about an arm's length. */
function over(track, bar) {
  const near = new Map(track.map(q => [q.t, q.lm])), use = moving(bar).filter(p => near.has(p.t)).map(p => ({x: p.x + bar.cam[p.i].x, y: bar.cam[p.i].y - p.y, lm: near.get(p.t)})); if (use.length < 4) return null;
  const L = Math.max(quant(use.map(q => torso(q.lm)), .6), .8 * quant(use.map(q => size(q.lm)), .6)), rise = median(bar.reps.map(r => r.rise)), side = median(use.map(q => Math.abs(q.x - q.lm[NECK].x))) / L, low = quant(use.map(q => q.y - q.lm[NECK].y), .9) / L, big = bar.r / L;
  if (side > 2.6 || low > 1.2 || low < -1.5 || big < .2 || big > 1.8 || rise < .5 || rise > 3.2) return null; return {L, lift: 'bench', hold: 1 - .15 * side - .2 * Math.max(0, low - .5)};
}
/* A bar beside someone the user has tapped. Their hands can be hidden behind the plates, so being close enough to hold it
   for the whole set will do. */
function beside(track, bar) {
  const near = new Map(track.map(q => [q.t, q.lm])), use = moving(bar).filter(p => near.has(p.t)).map(p => ({x: p.x + bar.cam[p.i].x, y: bar.cam[p.i].y - p.y, lm: near.get(p.t)})); if (use.length < 5 || bar.reps.length < 2 || median(use.map(q => Math.max(q.lm[15].v, q.lm[16].v))) > .6) return null; // hands in plain view settle it
  const L = quant(use.map(q => size(q.lm)), .6), far = quant(use.map(q => Math.abs(q.x - (q.lm[NECK].x + q.lm[PELVIS].x) / 2)), .8) / L, top = quant(use.map(q => q.y - q.lm[NECK].y), .1) / L, big = bar.r / L; if (far > 1.5 || top < -.6 || big < .25 || big > 1.5) return null;
  const lean = quant(use.map(({lm}) => Math.atan2(Math.abs(lm[NECK].x - lm[PELVIS].x), lm[PELVIS].y - lm[NECK].y) * 180 / Math.PI), .25), low = quant(use.map(q => q.y - q.lm[PELVIS].y), .9) / L;
  return {L, lift: lean > 52 ? 'bench' : low > .1 ? 'deadlift' : 'squat', hold: .4 - .15 * far};
}
// The same bar's other end: same size, well to the side, rising and falling together. Seen from behind, in front and at an angle.
function twins(a, b) {
  if (a === b || Math.abs(Math.log(a.r / b.r)) > .4 || Math.abs(a.k - b.k) > .4) return false; const m = new Map(a.ok.map(p => [p.i, p])), use = b.ok.filter(p => m.has(p.i)); if (use.length < 8) return false;
  const r = (a.r + b.r) / 2, gap = median(use.map(p => Math.abs(p.x - m.get(p.i).x))); return gap > 2.6 * r && gap < 11 * r && Math.abs(Math.log(a.range / b.range)) < .35 && corr(use.map(p => m.get(p.i).y), use.map(p => p.y)) > .93;
}
// Is b the rim around a, where a is only the hub or a printed ring? Both then move as one, about the same middle.
function rimOf(a, b) {
  if (a === b || b.hands || a.hands || b.r < 1.2 * a.r || b.r > 2.3 * a.r || b.c < a.c - .08 || b.seen < .85 * a.seen || b.reps.length < a.reps.length) return false;
  const m = new Map(a.ok.map(p => [p.i, p])), use = b.ok.filter(p => m.has(p.i)); return use.length > 7 && median(use.map(p => Math.hypot(p.x - m.get(p.i).x, p.y - m.get(p.i).y - (median(use.map(q => q.y - m.get(q.i).y)))))) < .3 * a.r && Math.abs(median(use.map(q => q.y - m.get(q.i).y))) < .5 * a.r && Math.abs(median(use.map(q => q.x - m.get(q.i).x))) < .5 * a.r && Math.abs(Math.log(b.range * b.r / (a.range * a.r))) < .25;
}
/* Nothing plate-like to follow: an empty bar, tiny plates, or plates out of the shot. The hands hold the bar, so each
   person's hands stand in for one. */
export const handBars = (frames, tracks = link(frames)) => tracks.map(k => { const L = quant(k.map(q => torso(q.lm)), .7), at = new Map(k.map(q => [q.t, q.lm])); return {r: .45 * L, k: 1, sc: .3, hands: true, path: frames.map(f => { const lm = at.get(f.t), h = lm && hands(lm); return h && Math.max(lm[15].v, lm[16].v) > .5 ? {t: f.t, x: h.x, y: h.y, c: .9} : {t: f.t, x: 0, y: 0, c: 0}; })}; });
// Both hands and the torso length of everyone whose hands are apart in this frame, for finding plates seen edge-on.
export const gripsIn = (tracks, t) => tracks.flatMap(k => { const q = k.find(q => q.t === t); return q && q.lm[15].v > .4 && q.lm[16].v > .4 ? [{a: q.lm[15], b: q.lm[16], L: quant(k.map(p => torso(p.lm)), .7)}] : []; });
// Several reps of the same height are a strong sign; one rise could be anything.
const even = R => { const m = median(R.map(r => r.rise)), off = median(R.map(r => Math.abs(r.rise - m))) / m; return .3 + .35 * (Math.min(4, R.length) - 1) * Math.max(0, 1 - off / .2); };
// Two circles that are not on the same plate.
const elsewhere = (a, b) => { const m = new Map(a.ok.map(p => [p.i, p])), d = b.ok.filter(p => m.has(p.i)).map(p => Math.hypot(p.x - m.get(p.i).x, p.y - m.get(p.i).y)); return !d.length || median(d) > .5 * Math.max(a.r, b.r); };
/* The bar that moves like a lift and the person moving with it. Spotters often dip along with the lifter and the
   crowd moves too, so neither moving nor being the biggest person is enough.
   tapped: {t, x, y}, the person the user pointed at. only: use just the first bar, the one the user tapped. Returns {bar, lifter, lift, others, sure} or null. */
export function findLift(frames, bars, tapped, only) {
  const moves = barMoves(bars).filter(b => !only || b.sc === bars[0].sc && b.r === bars[0].r), tracks = link(frames), span = frames.at(-1).t - frames[0].t || 1, all = [];
  const dist = k => { const q = k.reduce((a, b) => Math.abs(b.t - tapped.t) < Math.abs(a.t - tapped.t) ? b : a).lm; return Math.hypot((q[NECK].x + q[PELVIS].x) / 2 - tapped.x, (q[NECK].y + q[PELVIS].y) / 2 - tapped.y); };
  const pool = tapped?.track ? [tapped.track] : tapped && tracks.length ? [tracks.reduce((a, b) => dist(b) < dist(a) ? b : a)] : tracks;
  for (const b of moves) {
    if (!b.reps.length || b.range < .7 || !b.hands && b.seen < .3 && b.c < .83) continue; // a glimpse of something faintly round is no plate
    // a steel plate keeps its pattern as it moves, a shirt or a chest does not
    const s = 1.8 + 9 * (Math.min(.93, b.c) - .87) + .8 * b.seen + 2 * b.sc + even(b.reps) - (b.range < .6 * median(b.reps.map(r => r.rise)) ? .9 : 0) - 1.1 * Math.min(1.5, b.side / b.range) + .25 * Math.min(2, b.r / 30) + (moves.some(q => twins(b, q)) ? 1 : 0) - (moves.some(q => rimOf(b, q)) ? 1 : 0) - (b.hands ? 1.6 : 0);
    for (const k of b.hands ? pool : [null, ...pool]) { let g = k && (tapped?.still && !b.hands ? over(k, b) : grip(k, b)); if (tapped?.still) { if (g) g.lift = 'bench'; } else if (tapped?.track && !b.hands && !(g?.hold > 0)) g = beside(k || pool[0], b); if (k && !(g?.hold > 0) || b.hands && (b.range * b.r < .3 * g.L || b.range * b.r > 2.2 * g.L)) continue; const v = s + (k ? g.hold + .6 * (k.at(-1).t - k[0].t) / span : -.2); all.push({v, bar: b, lifter: k, L: g?.L, lift: g?.lift || null, hold: g?.hold ?? 0}); }
  }
  if (!all.length) return null; const best = all.sort((a, b) => b.v - a.v)[0], twin = best.bar.hands ? null : moves.filter(q => twins(best.bar, q)).sort((a, b) => b.c - a.c)[0] || null, agree = !elsewhere(best.bar, all.find(q => !q.lifter)?.bar || best.bar); return {...best, all, agree, twin, others: tracks.filter(k => k !== best.lifter), sure: !!best.lifter && best.v > 3.8 && (best.bar.reps.length > 1 || best.hold > .75 && agree && !best.bar.hands) && !all.some(q => q.v > best.v - .4 && elsewhere(q.bar, best.bar) && !twins(q.bar, best.bar) && !(q.lifter === best.lifter && (q.bar.hands || best.bar.hands && q.bar.reps.length <= best.bar.reps.length)) && !(!q.lifter && best.hold > 1.4 && best.bar.reps.length > 1 && q.bar.sc < 1))};
}
/* A closer look: where to search for the person on each of the likeliest bars. Across a busy frame the body model
   notices whoever is biggest, so the lifter can be missed until the view is cropped to the bar. */
export function closeUps(found, W, H, n = 2) {
  const out = []; for (const q of found.all.filter(q => !q.lifter && !q.bar.hands)) {
    if (out.length >= n) break; if (out.some(o => !elsewhere(o.bar, q.bar))) continue; const b = q.bar, r = b.r, at = moving(b).map(p => ({t: p.t, x: p.x + b.cam[p.i].x, y: b.cam[p.i].y - p.y})); if (!at.length) continue;
    const xs = at.map(p => p.x), ys = at.map(p => p.y), x = Math.max(0, Math.min(...xs) - 4.5 * r), y = Math.max(0, Math.min(...ys) - 4.5 * r), t = at.map(p => p.t);
    out.push({bar: b, from: Math.min(...t), to: Math.max(...t), box: {x, y, w: Math.min(W, Math.max(...xs) + 4.5 * r) - x, h: Math.min(H, Math.max(...ys) + 4.5 * r) - y}});
  }
  return out;
}
// Adds newly seen people to a scanned frame, leaving out anyone already there.
export function addPeople(frame, more) { for (const lm of more) { const same = frame.people.findIndex(q => apart(q, lm) < .45 * Math.max(torso(q), torso(lm))); if (same < 0) frame.people.push(lm); else frame.people[same] = lm; } }
// Start and end of the run of reps, leaving out the walkout and anything after a long rest.
export function setSpan({bar, lift}, end, rest = 15) {
  const {ok, y} = bar, runs = []; for (const r of bar.reps) { const u = runs.at(-1); u && ok[r.low].t - ok[u.at(-1).top].t < rest ? u.push(r) : runs.push([r]); }
  const set = runs.sort((a, b) => b.length - a.length)[0], r = set[0], h = y[r.top] - y[r.low]; let i = r.low;
  if (lift !== 'deadlift' && r.prev != null) { while (i > r.prev && y[i] < y[r.prev] - .1 * h) i--; } else { i = r.top; while (i > r.low && y[i] > y[r.low] + .1 * h) i--; }
  return {from: Math.max(0, ok[i].t - 1.2), to: Math.min(end, ok[set.at(-1).top].t + 1.6), reps: set.length};
}
// Where the lifter's body should be at time t, between two scanned frames.
export function expect(track, t) {
  let k = track.findIndex(q => q.t >= t); if (k < 0) return track.at(-1).lm; if (!k) return track[0].lm;
  const a = track[k - 1], b = track[k], u = (t - a.t) / (b.t - a.t); return a.lm.map((p, i) => ({x: p.x + (b.lm[i].x - p.x) * u, y: p.y + (b.lm[i].y - p.y) * u, v: Math.min(p.v, b.lm[i].v)}));
}
// The part of the frame that holds this body and their hands on the bar.
export function cropFor(lm, W, H) {
  const P = lm.filter(p => p.v > .2), xs = P.map(p => p.x), ys = P.map(p => p.y), L = torso(lm); if (P.length < 8) return {x: 0, y: 0, w: W, h: H};
  const x0 = Math.max(0, Math.min(...xs) - .45 * L), x1 = Math.min(W, Math.max(...xs) + .45 * L), y0 = Math.max(0, Math.min(...ys) - .5 * L), y1 = Math.min(H, Math.max(...ys) + .4 * L);
  return x1 - x0 < 40 || y1 - y0 < 40 ? {x: 0, y: 0, w: W, h: H} : {x: x0, y: y0, w: x1 - x0, h: y1 - y0};
}
// Of the people in this frame, the one who is the lifter, or null if none of them is.
export function pickLifter(people, want) {
  let best = null, cost = Infinity; 
  for (const lm of people) {
    const L = want.L || torso(lm), size = torso(lm) / L, h = [lm[15], lm[16]], bar = want.bar ? Math.min(...h.map(p => Math.hypot(p.x - want.bar.x, p.y - want.bar.y))) / want.r : 0;
    const move = want.prev ? apart(lm, want.prev) / L : 0, plan = want.plan ? apart(lm, want.plan) / L : 0;
    if (size < .35 || size > 2 || move > (want.slack || .75) || plan > 1.1 || bar > (want.plan ? 5 : 3)) continue;
    const c = move + .6 * plan + .15 * bar + .5 * Math.abs(Math.log(size)) + (want.look ? 1.5 * unlike(lm.look, want.look) : 0); if (c < cost) { cost = c; best = lm; }
  }
  return best;
}
