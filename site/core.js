// Pure analysis: no DOM. Positions in metres, up = positive, times in real seconds.
export const LIFTS = {
  // v1: mean bar speed at a true 1RM in powerlifters (Helms et al. 2017).
  // perRep: speed gained per rep left in reserve. Squat and bench are fitted to the group means in Table 2 of
  // Paulsen et al. 2025 (PeerJ 19797; 19 trained lifters, last rep of each set). Deadlift was not in that study, so
  // its value is scaled from a published deadlift load-velocity line. All are replaced once a lifter logs enough sets.
  squat:    {name: 'Squat',    v1: 0.23, perRep: 0.107, down: true},
  bench:    {name: 'Bench press', v1: 0.10, perRep: 0.093, down: true},
  deadlift: {name: 'Deadlift', v1: 0.14, perRep: 0.065, down: false},
};
// Percent of 1RM by reps-to-failure (widely used RPE chart). Index 0 = 1 rep.
const PCT = [100, 95.5, 92.2, 89.2, 86.3, 83.7, 81.1, 78.6, 76.2, 73.9, 70.7, 68, 65.3, 62.6, 60, 57.5];
export function pctOfMax(repsToFail) {
  const x = Math.min(PCT.length - 1, Math.max(0, repsToFail - 1)), i = Math.floor(x);
  return (PCT[i] + (PCT[Math.min(i + 1, PCT.length - 1)] - PCT[i]) * (x - i)) / 100;
}
const repsAt = pct => { let i = 0; while (i < PCT.length - 1 && PCT[i + 1] > pct) i++; return i >= PCT.length - 1 ? PCT.length : 1 + i + Math.max(0, (PCT[i] - pct) / (PCT[i] - PCT[i + 1])); };
// Speed of a fresh rep at 40, 50 ... 100% of 1RM. Squat: PMC12127943, free weight, 39 trained men. Deadlift: PMC7429441,
// 50 men. Bench: PMC12274453, free weight, 30 untrained men, mean propulsive speed.
const FRESH = {squat: [.98, .88, .78, .68, .59, .49, .28], deadlift: [1.02, .91, .80, .68, .57, .45, .33], bench: [1.09, .94, .79, .64, .49, .34, .19]};
// Powerlifters grind slower at a true max than those groups did, so the curve bends from 70% up to end at v1.
export function pctFromSpeed(v, lift, v1 = LIFTS[lift].v1) {
  const c = FRESH[lift].map((q, i) => q + (v1 - FRESH[lift][6]) * Math.max(0, i - 3) / 3); if (v <= c[6]) return 100; if (v >= c[0]) return 40;
  let i = 0; while (c[i + 1] > v) i++; return 40 + 10 * (i + (c[i] - v) / (c[i] - c[i + 1]));
}
/* Reps left after the last of these reps, from their speeds. Each clue gets a say in proportion to how well it predicts:
   the last rep's speed, how fast the set is slowing, the %1RM the freshest rep's speed points to, and the lifter's log.
   k: {v1, perRep, n: logged sets behind them, one: 1RM from the log, load}. The spreads are this app's judgement,
   set from the errors those studies report. */
export function effort(speeds, lift, k = {}) {
  const L = LIFTS[lift], v1 = k.v1 ?? L.v1, per = k.perRep ?? L.perRep, n = speeds.length, know = Math.min(1, (k.n || 0) / 6), clues = [], add = (name, rir, sd) => clues.push({name, rir: Math.min(12, Math.max(0, rir)), sd});
  const a = (speeds[n - 1] - v1) / per; add('speed of the last rep', a, (1.5 - .6 * know) + .15 * Math.max(0, a));
  const top = speeds.indexOf(Math.max(...speeds.slice(0, 2))), run = speeds.slice(top);
  if (run.length >= 3) { // speed falls faster near failure, so a steeper recent slope wins
    const f = fit(run.map((_, i) => i), run), end = f.a + f.b * (run.length - 1), m = run.length, b = Math.max(-f.b, (run[m - 3] - run[m - 1]) / 2); if (-f.b * (m - 1) > .05 * run[0]) { const r = (end - v1) / b; add('how fast you slowed down', r, Math.max(1.3, .45 * r)); } }
  const pct = pctFromSpeed(speeds[top], lift, v1), total = repsAt(pct); add('speed of your first reps', total - n, (lift === 'deadlift' ? 2.8 : 2.3) + Math.max(0, total - 8) * .3);
  if (k.one > 0 && k.load > 0) add('your logged sets', repsAt(100 * k.load / k.one) - n, 1.3);
  const w = clues.map(c => 1 / c.sd ** 2), W = w.reduce((s, q) => s + q, 0), rir = clues.reduce((s, c, i) => s + c.rir * w[i], 0) / W;
  const split = clues.reduce((s, c, i) => s + w[i] * (c.rir - rir) ** 2, 0) / W; // clues share the same camera, so never claim better than one rep
  return {rir, sd: Math.sqrt(Math.max(1 - .3 * know, 1 / W + split / clues.length)), clues, pct};
}
export const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
export const median = a => { const b = [...a].sort((p, q) => p - q), n = b.length; return n ? (b[(n - 1) >> 1] + b[n >> 1]) / 2 : NaN; };
const quant = (a, q) => { const b = [...a].sort((p, r) => p - r); return b[Math.round((b.length - 1) * q)]; };

// Zero-lag Butterworth (second order, run forward then back), with reflected ends.
export function lowpass(x, fs, fc) {
  const n = x.length;
  if (n < 8 || fc >= fs * 0.45) return Float64Array.from(x);
  const k = Math.tan(Math.PI * fc / 0.802 / fs > 1.5 ? 1.5 : Math.PI * fc / 0.802 / fs), q = Math.SQRT2;
  const d = 1 + q * k + k * k, b0 = k * k / d, a1 = 2 * (k * k - 1) / d, a2 = (1 - q * k + k * k) / d;
  const pad = Math.min(n - 1, Math.round(fs)), ext = [];
  for (let i = pad; i > 0; i--) ext.push(2 * x[0] - x[i]);
  for (let i = 0; i < n; i++) ext.push(x[i]);
  for (let i = 1; i <= pad; i++) ext.push(2 * x[n - 1] - x[n - 1 - i]);
  const run = s => {
    let x1 = s[0], x2 = s[0], y1 = s[0], y2 = s[0];
    return s.map(v => { const y = b0 * (v + 2 * x1 + x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; return y; });
  };
  return Float64Array.from(run(run(ext).reverse()).reverse().slice(pad, pad + n));
}
// Put irregular samples on an even clock. Returns null if there is too little to use.
function resample(ts, vs, t0, n, fs) {
  const out = new Float64Array(n); let j = 0;
  if (ts.length < 2) return null;
  for (let i = 0; i < n; i++) {
    const t = t0 + i / fs;
    while (j < ts.length - 2 && ts[j + 1] < t) j++;
    const u = Math.min(1, Math.max(0, (t - ts[j]) / (ts[j + 1] - ts[j] || 1)));
    out[i] = vs[j] + (vs[j + 1] - vs[j]) * u;
  }
  return out;
}
const angle = (a, b, c) => { // at b, degrees
  const u = [a[0] - b[0], a[1] - b[1]], w = [c[0] - b[0], c[1] - b[1]];
  return Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1]) / (Math.hypot(...u) * Math.hypot(...w) || 1)))) * 180 / Math.PI;
};

export function turningPoints(y, thr) {
  const pts = []; let lo = 0, hi = 0, dir = 0;
  for (let i = 1; i < y.length; i++) {
    if (y[i] > y[hi]) hi = i;
    if (y[i] < y[lo]) lo = i;
    if (dir >= 0 && y[hi] - y[i] > thr) { pts.push({i: hi, top: true}); dir = -1; lo = i; }
    else if (dir <= 0 && y[i] - y[lo] > thr) { pts.push({i: lo, top: false}); dir = 1; hi = i; }
  }
  if (dir > 0) pts.push({i: hi, top: true});
  if (dir < 0) pts.push({i: lo, top: false});
  return pts;
}

// Where the camera had turned to by this frame, in video pixels.
const cx = f => f.cam?.x || 0, cy = f => f.cam?.y || 0;
/* raw: {frames:[{vt, cam:{x,y}?, bar:{x,y,c}|null, lm:[35×{x,y,v}]|null}], plateR (px)}
   o: {lift, load, slow, plateM (diameter, m), v1, perRep, pauseTarget} */
export function analyze(raw, o) {
  const L = LIFTS[o.lift], tallPx = raw.by === 'height' || o.scaleBy === 'height' ? heightPx(raw, o.lift) : null, scale = tallPx ? o.heightM / tallPx : o.plateM / 2 / raw.plateR, slow = o.slow || 1, warn = [];
  const ok = raw.frames.filter(f => f.bar && f.bar.c > 0);
  if (ok.length < 15) return {error: 'The bar was only found in ' + ok.length + ' frames. Check the circle sits on the plate at the start of the set.'};
  const ts = ok.map(f => f.vt / slow), dt = median(ts.slice(1).map((t, i) => t - ts[i]));
  const fs = Math.min(120, Math.max(15, 1 / dt)), t0 = ts[0], n = Math.floor((ts.at(-1) - t0) * fs) + 1;
  const fc = o.lift === 'deadlift' ? 7 : 6;
  const x = lowpass(resample(ts, ok.map(f => (f.bar.x - cx(f)) * scale), t0, n, fs), fs, fc);
  const y = lowpass(resample(ts, ok.map(f => (cy(f) - f.bar.y) * scale), t0, n, fs), fs, fc);
  const v = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) v[i] = (y[i + 1] - y[i - 1]) * fs / 2;
  const T = i => t0 + i / fs;
  const lost = 1 - ok.length / raw.frames.length;
  if (lost > 0.08) warn.push(`The bar was lost in ${Math.round(lost * 100)}% of frames, and those gaps are filled in with straight lines.`);
  if (tallPx) warn.push(`Distances are scaled from your height, ${Math.round(o.heightM * 100)} cm, ${raw.by === 'height' ? 'and the bar is followed by your hands, because no plate was clear enough to measure' : 'not from the plate'}. Speeds are less exact than with a plate.`);
  if (median(ok.map(f => f.bar.c)) < .74) warn.push('The plate was hard to follow in this clip, so treat the speeds, reps left and 1RM as rough. A side view with the near plate fully in the shot works best.');
  if (fs < 24) warn.push('The video has few frames per second, so peak speeds read low.');

  const sway = Math.max(...ok.map(f => Math.hypot(cx(f), cy(f))));
  if (sway * scale > 0.04) warn.push(`The camera moved during the set by about ${Math.round(sway * scale * 100)} cm at the plate. That has been taken out of the speeds, but a phone that stays still is more accurate.`);
  const pose = poseSeries(raw, o, scale, t0, n, fs);
  if (pose?.across) warn.push(`Filmed from ${pose.view === 'back' ? 'behind' : 'the front'}, so this measures bar speed${raw.frames.some(f => f.ends) ? ', bar tilt' : ''} and side-to-side movement. Depth, joint angles and forward drift need a side view.`);

  // With both ends of the bar in view: how far the bar is off level, in degrees, compared with its usual angle.
  let tilt = null; const two = ok.filter(f => f.ends); if (two.length > ok.length * .7) { const wide = median(two.map(f => Math.abs(f.ends[1].x - f.ends[0].x))), a = resample(two.map(f => f.vt / slow), two.map(f => Math.atan2(f.ends[1].y - f.ends[0].y, wide) * 180 / Math.PI), t0, n, fs); tilt = lowpass(a, fs, 3); }
  const lo = quant(y, 0.01), hi = quant(y, 0.99), range = hi - lo;
  const reps = [];
  if (range >= 0.08) {
    const tp = turningPoints(y, Math.max(0.06, range * 0.45));
    for (let k = 0; k < tp.length - 1; k++) {
      if (tp[k].top || !tp[k + 1].top) continue;
      const prev = tp[k - 1];
      if (L.down && !prev) continue;                                   // starts from the bottom: no descent, so an unrack
      if (!L.down && y[tp[k].i] > lo + range * 0.35) continue;         // deadlifts start near the floor
      reps.push(measure(prev ? prev.i : null, tp[k].i, tp[k + 1].i));
    }
  }
  function measure(iPrev, iLow, iTop) {
    const yl = y[iLow], rise = y[iTop] - yl;
    let s = iLow; while (s < iTop && y[s] < yl + Math.min(0.02, rise * 0.1)) s++;
    while (s > iLow && v[s] > 0.03) s--;
    // A rebound or a heave also starts upward. Work back from a fifth of the way up to the real drive,
    // unless the bar was held off the bottom, which is a pause rather than a rebound.
    let c = iLow; while (c < iTop && y[c] < yl + rise * 0.2) c++;
    while (c > iLow && v[c] > 0.03) c--;
    let fell = false; for (let i = iLow; i < c; i++) fell ||= v[i] < -0.08;
    if (c > s && (fell || y[c] < yl + 0.05)) s = c;
    let e = s; while (e < iTop && !(y[e] >= yl + rise * 0.95 && v[e] <= 0.05)) e++;
    let d0 = null, d1 = null;
    if (iPrev != null) {
      let m = iPrev; for (let i = iPrev; i <= iLow; i++) if (v[i] < v[m]) m = i;
      // Plates bounce on the floor, so a deadlift's stop starts once the bar has settled.
      if (L.down) { d1 = m; while (d1 < s && v[d1] < -0.06) d1++; } else { d1 = s; while (d1 > m && Math.abs(v[d1 - 1]) < 0.08) d1--; }
      d0 = m; while (d0 > iPrev && v[d0] < -0.05) d0--;
    }
    // Holds on the way up (pause deadlifts, or a grind that stops dead)
    const holds = [];
    for (let i = s + 1; i < e; i++) if (Math.abs(v[i]) < 0.05) {
      let j = i; while (j < e && Math.abs(v[j]) < 0.05) j++;
      const h = (y[i] - yl) / rise;
      if ((j - i) / fs >= 0.25 && h > 0.08 && h < 0.92) holds.push({i0: i, i1: j, dur: (j - i) / fs, height: h});
      i = j;
    }
    const held = holds.reduce((a, h) => a + h.dur, 0), tUp = (e - s) / fs;
    let pk = s; for (let i = s; i <= e; i++) if (v[i] > v[pk]) pk = i;
    // Sticking point: the slowest spot between two speed peaks
    let stick = null, run = s;
    for (let i = s + 1; i < e; i++) {
      if (v[i] > v[run]) run = i;
      if (v[i] < v[i - 1] && v[i] <= v[i + 1] && v[i] < v[run] * 0.88) {
        let after = 0; for (let j = i; j <= e; j++) after = Math.max(after, v[j]);
        if (after > v[i] * 1.1 && after - v[i] > 0.02 && (!stick || v[i] < stick.v)) stick = {i, v: v[i], height: (y[i] - yl) / rise};
      }
    }
    const seg = (a, b) => { let p = Infinity, q = -Infinity; for (let i = a; i <= b; i++) { p = Math.min(p, x[i]); q = Math.max(q, x[i]); } return q - p; };
    let drift = 0;
    if (d1 != null && s > d1) { let p = Infinity, q = -Infinity; for (let i = d1; i <= s; i++) { p = Math.min(p, y[i]); q = Math.max(q, y[i]); } drift = q - p; }
    const face = pose?.face || 1;
    return {
      iPrev, d0, d1, iLow, s, e, pk, rom: y[e] - y[s], tUp, held, holds, mcv: (y[e] - y[s]) / Math.max(0.05, tUp - held), pcv: v[pk],
      tDown: d0 != null ? (d1 - d0) / fs : null, vDown: d0 != null ? (y[d0] - y[d1]) / Math.max(0.05, (d1 - d0) / fs) : null,
      pause: d1 != null ? Math.max(0, (s - d1) / fs) : null, drift, stick,
      xRange: seg(d0 ?? s, e), xNet: (x[e] - x[s]) * face, top: y[e],
    };
  }
  if (reps.length && !L.down) reps[0].pause = null; // the first pull has no previous touchdown to time
  // A walkout or re-rack is shorter than a real rep.
  const med = reps.length ? median(reps.map(r => r.rom)) : 0, good = reps.filter(r => r.rom > med * 0.6);
  good.forEach((r, i) => { r.n = i + 1; r.pose = pose && poseAtRep(pose, r, o, y, x, T); });
  if (!good.length) return {error: 'No full reps found between the start and end marks. Check the lift type and that the circle follows the plate.', t0, fs, n, x, y, v, pose, warn, reps: []};
  const best = Math.max(...good.map(r => r.mcv));
  const v1 = o.v1 ?? L.v1, perRep = o.perRep ?? L.perRep;
  good.forEach(r => {
    r.loss = 1 - r.mcv / best;
    Object.assign(r, effort(good.slice(0, r.n).map(q => q.mcv), o.lift, {v1, perRep, n: o.cal?.n, one: o.one, load: o.load}));
    r.rpe = Math.max(5, Math.round((10 - r.rir) * 2) / 2);
    r.pauseKind = pauseKind(r.pause);
  });
  const last = good.at(-1);
  return {t0, fs, n, x, y, v, T, pose, tilt, reps: good, best, last, warn, scale, maxes: maxes(o.load, good.length, last.rir, o.rpe, last.sd)};
}
export function pauseKind(p) { return p == null ? null : p < 0.3 ? 'Touch and go' : p < 0.6 ? 'Brief stop' : p < 2 ? 'Paused' : 'Long pause'; }

// rpeOverride: the lifter's own call, which beats the speed estimate.
export function maxes(load, reps, rir, rpeOverride, sd = 1) {
  const r = rpeOverride ? 10 - rpeOverride : Math.min(7, rir), at = q => load / pctOfMax(reps + Math.max(0, q));
  const spread = rpeOverride ? 0.5 : sd;
  const one = at(r), low = at(r - spread), high = at(r + spread);
  return {one, low, high, rough: !rpeOverride && rir > 4.5, far: reps + r > 10,
    table: [1, 2, 3, 4, 5].map(k => ({reps: k, max: one * pctOfMax(k), low: low * pctOfMax(k), high: high * pctOfMax(k)}))};
}

// ---------- body ----------
const J = {shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31};
// The lifter's full height in pixels: standing height when it can be seen, otherwise worked out from the longest sight of
// the trunk and shins (Winter's body segment proportions).
function heightPx(raw, lift) {
  const F = raw.frames.filter(f => f.lm); if (F.length < 15) return null; const len = (a, b) => quant(F.map(f => Math.hypot(f.lm[a].x - f.lm[b].x, f.lm[a].y - f.lm[b].y)), .9);
  const parts = Math.max(len(33, 34) / .288, len(25, 27) / .246, len(26, 28) / .246), feet = mean(F.map(f => Math.max(f.lm[29].v, f.lm[30].v)));
  return lift === 'bench' || feet < .5 ? parts : quant(F.map(f => Math.max(f.lm[29].y, f.lm[30].y) - f.lm[0].y), .95) * 1.08;
}
function poseSeries(raw, o, scale, t0, n, fs) {
  const fr = raw.frames.filter(f => f.lm), slow = o.slow || 1;
  if (fr.length < 15) return null;
  const vis = s => mean(fr.map(f => mean([11, 23, 25, 27].map(j => f.lm[j + s].v)))), side = vis(0) >= vis(1) ? 0 : 1;
  const torso = median(fr.map(f => Math.hypot(f.lm[33].x - f.lm[34].x, f.lm[33].y - f.lm[34].y)));
  const wide = median(fr.map(f => Math.abs(f.lm[11].x - f.lm[12].x))) / (torso || 1);
  // From in front or behind the plates look narrow and the hands sit wide apart. From behind, the lifter's left is on our left.
  const hands = median(fr.map(f => Math.abs(f.lm[15].x - f.lm[16].x))) / (torso || 1), across = raw.k < .58 || (o.lift === 'bench' ? torso * scale <= 0.3 : wide > 0.62 || hands > .95), behind = median(fr.map(f => f.lm[12].x - f.lm[11].x)) > 0;
  const view = across ? (behind && o.lift !== 'bench' ? 'back' : 'front') : o.lift !== 'bench' && wide > 0.38 ? 'angled' : 'side';
  const p = {};
  for (const k in J) {
    const seen = fr.filter(f => f.lm[J[k] + side].v > 0.3), use = seen.length > fr.length * 0.3 ? seen : fr;
    const t = use.map(f => f.vt / slow), a = resample(t, use.map(f => (f.lm[J[k] + side].x - cx(f)) * scale), t0, n, fs), b = resample(t, use.map(f => (cy(f) - f.lm[J[k] + side].y) * scale), t0, n, fs);
    if (!a) return null;
    p[k] = {x: lowpass(a, fs, 4), y: lowpass(b, fs, 4), conf: mean(fr.map(f => f.lm[J[k] + side].v))};
  }
  // How far the hips sit to one side of the middle of the feet.
  let sway = null; if (across && o.lift !== 'bench') { const a = resample(fr.map(f => f.vt / slow), fr.map(f => (f.lm[34].x - (f.lm[27].x + f.lm[28].x) / 2) * scale), t0, n, fs); if (a && mean(fr.map(f => Math.min(f.lm[27].v, f.lm[28].v))) > .5) sway = lowpass(a, fs, 3); }
  // Was the body really seen near this moment, or is it only filled in between two sightings?
  const seen = new Uint8Array(n); for (const f of fr) { const c = Math.round((f.vt / slow - t0) * fs), w = Math.ceil(.15 * fs); for (let i = Math.max(0, c - w); i <= Math.min(n - 1, c + w); i++) seen[i] = 1; }
  const at = (k, i) => [p[k].x[i], p[k].y[i]], ang = (a, b, c) => Float64Array.from({length: n}, (_, i) => angle(at(a, i), at(b, i), at(c, i)));
  const face = o.lift === 'bench' ? Math.sign(median(fr.map(f => f.lm[33].x - f.lm[34].x))) || 1
    : Math.sign(median(fr.map(f => f.lm[31 + side].x - f.lm[29 + side].x))) || 1;
  const tall = fr.map(f => Math.max(f.lm[29].y, f.lm[30].y) - f.lm[0].y).sort((a, b) => a - b), height = tall[Math.floor(tall.length * .95)] * scale * 1.08;
  // Body and plate at different distances from the camera: bar-to-foot distances mean nothing.
  const skew = raw.by !== 'height' && o.scaleBy !== 'height' && o.lift !== 'bench' && (height < 1.4 || height > 2.2);
  return {p, at, seen, arms: Math.min(p.elbow.conf, p.wrist.conf) > .3, height, skew, sway, across, side: side ? 'right' : 'left', view, face,
    knee: ang('hip', 'knee', 'ankle'), hip: ang('shoulder', 'hip', 'knee'), elbow: ang('shoulder', 'elbow', 'wrist'),
    lean: Float64Array.from({length: n}, (_, i) => Math.atan2(Math.abs(p.shoulder.x[i] - p.hip.x[i]), p.shoulder.y[i] - p.hip.y[i]) * 180 / Math.PI)};
}
function poseAtRep(P, r, o, y, x) {
  const p = P.p, mid = i => (p.heel.x[i] + p.toe.x[i]) / 2, out = {};
  const span = (a, b, f) => { let m = -Infinity; for (let i = a; i <= b; i++) m = Math.max(m, f(i)); return m; };
  if (o.lift === 'squat') {
    out.depth = p.knee.y[r.iLow] - p.hip.y[r.iLow];               // + = hip joint below knee joint
    out.knee = P.knee[r.iLow]; out.lean = P.lean[r.iLow];
    const half = r.s + Math.round((r.e - r.s) * 0.5);
    out.leanGain = span(r.s, half, i => P.lean[i]) - P.lean[r.s];
    let m = r.s; for (let i = r.d0 ?? r.s; i <= r.e; i++) if (Math.abs(x[i] - mid(i)) > Math.abs(x[m] - mid(m))) m = i;
    out.foot = (x[m] - mid(m)) * P.face; out.footI = m;
  } else if (o.lift === 'deadlift') {
    out.lean = P.lean[r.s]; out.knee = P.knee[r.s];
    let q = r.s; while (q < r.e && y[q] < y[r.s] + (y[r.e] - y[r.s]) * 0.3) q++;
    const hip = p.hip.y[q] - p.hip.y[r.s], sh = p.shoulder.y[q] - p.shoulder.y[r.s];
    out.shoot = sh > 0.02 ? hip / sh : null; out.shootI = q;
    out.lockKnee = P.knee[r.e]; out.lockHip = P.hip[r.e];
    out.foot = (x[r.s] - mid(r.s)) * P.face; out.footI = r.s;
  } else {
    out.elbow = P.elbow[r.iLow]; out.lockElbow = span(r.e - 2, r.e, i => P.elbow[i]);
    out.forearm = Math.atan2(Math.abs(p.wrist.x[r.iLow] - p.elbow.x[r.iLow]), Math.abs(p.wrist.y[r.iLow] - p.elbow.y[r.iLow])) * 180 / Math.PI;
    out.touch = (p.shoulder.x[r.iLow] - x[r.iLow]) * P.face;      // + = touches toward the feet from the shoulder
    let a = Infinity, b = -Infinity; for (let i = r.s; i <= r.e; i++) { a = Math.min(a, p.hip.y[i]); b = Math.max(b, p.hip.y[i]); }
    out.hipLift = b - p.hip.y[r.s];
  }
  return out;
}
// ---------- coaching ----------
// How long the bar was held where this lift is paused: the bottom, the chest, or partway up a deadlift.
export const heldFor = (r, lift) => lift === 'deadlift' ? Math.max(0, ...r.holds.map(h => h.dur)) : r.pause ?? 0;
const tenth = t => Math.round(t * 10) / 10; // grade the number people see
const grade = (v, good, close) => v >= good ? 'good' : v >= close ? 'close' : 'fix';
const bodySeen = (res, r) => { let k = 0; const a = r.d0 ?? r.s; for (let i = a; i <= r.e; i++) k += res.pose.seen[i]; return k >= .7 * (r.e - a + 1); };
/* Checks for one rep: {name, value, state: good|close|fix|info, i: the moment it is settled, tip, note}.
   Body checks need a side view. 'info' is shown but never scored. o.paused and o.count add the pause check. */
export function checks(res, r, o) {
  const q = r.pose, P = res.pose, body = q && !P.across && bodySeen(res, r), out = [], {x, y, v, fs} = res;
  const cm = m => Math.abs(m * 100).toFixed(0) + ' cm', deg = a => a.toFixed(0) + '°', sec = t => t.toFixed(1) + ' s';
  const add = (name, value, state, i, tip, note) => out.push({name, value, state, i, tip, note});
  const d0 = r.d0 ?? r.s, span = (a, b, f) => { let p = Infinity, m = -Infinity; for (let i = a; i <= b; i++) { p = Math.min(p, f(i)); m = Math.max(m, f(i)); } return m - p; };
  const tall = (name, i, tip) => add(name, 'knee ' + deg(P.knee[i]), P.knee[i] > 160 && P.hip[i] > 155 ? 'good' : P.knee[i] > 150 && P.hip[i] > 145 ? 'close' : 'fix', i, tip, 'Knees and hips should be close to straight. Baggy clothing lowers this reading.');
  const lower = () => r.tDown != null && add('Lowering time', sec(r.tDown), grade(tenth(r.tDown), 1, .7), r.d1, `Lower slower: ${sec(r.tDown)} down, aim for 1 to 2 s`, 'A controlled descent takes at least a second.');
  const pause = () => { if (!o.paused) return; const h = tenth(heldFor(r, o.lift)); add(`Pause, ${o.count} count`, h ? sec(h) : 'none', grade(h, o.count - .15, o.count * .7), o.lift === 'deadlift' ? r.e : r.s, h ? `Hold longer: ${sec(h)}, aim for a ${o.count} count` : `No pause found, aim for a ${o.count} count`, 'One count is one second with the bar still.'); };
  const sink = () => { let d = 0, top = y[r.s]; for (let i = r.s; i <= r.e; i++) { top = Math.max(top, y[i]); d = Math.max(d, top - y[i]); } add('Bar keeps rising', d < .005 ? 'yes' : 'sinks ' + (d * 100).toFixed(1) + ' cm', grade(-d, -.01, -.02), r.e, 'Keep driving: the bar sank on the way up', 'Downward movement before lockout fails the lift in competition.'); };
  const feet = () => { if (P.p.toe.conf < .5) return; const m = span(d0, r.e, i => (P.p.heel.x[i] + P.p.toe.x[i]) / 2); add('Feet stay still', cm(m), grade(-m, -.04, -.07), r.e, 'Plant your feet: they shifted ' + cm(m), 'How far the foot moves during the rep.'); };
  const path = () => { const m = span(r.s, r.e, i => x[i]); add('Bar path straight', cm(m) + ' drift', grade(-m, -.06, -.1), r.e, `Keep the bar path straight: it drifted ${cm(m)}`, 'Forward and back movement on the way up.'); };
  // From behind or in front: does the bar stay level, and do the hips stay over the feet? Both compared with the start of the rep.
  const level = () => { const a = o.lift === 'deadlift' ? r.s : d0; if (res.tilt) { let m = a; for (let i = a; i <= r.e; i++) if (Math.abs(res.tilt[i] - res.tilt[a]) > Math.abs(res.tilt[m] - res.tilt[a])) m = i; const t = res.tilt[m] - res.tilt[a], side = t > 0 ? 'left' : 'right'; add('Bar stays level', Math.abs(t).toFixed(1) + '°', grade(-Math.abs(t), -2.5, -5), m, `Keep the bar level: the ${side} side of the picture got ${Math.abs(t).toFixed(0)}° high`, 'The most the bar tipped compared with the start of the rep. Needs both plates in the shot.'); }
    if (P?.sway && bodySeen(res, r)) { let m = a; for (let i = a; i <= r.e; i++) if (Math.abs(P.sway[i] - P.sway[a]) > Math.abs(P.sway[m] - P.sway[a])) m = i; const t = P.sway[m] - P.sway[a]; add('Hips stay centred', cm(t) + (Math.abs(t) < .005 ? '' : t > 0 ? ' right' : ' left'), grade(-Math.abs(t), -.04, -.07), m, `Stay even on both legs: the hips moved ${cm(t)} to the ${t > 0 ? 'right' : 'left'} of the picture`, 'Sideways movement of the hips over the feet.'); } };
  const foot = (name, tip) => !P.skew && add(name, cm(q.foot) + (q.foot >= 0 ? ' forward' : ' back'), grade(-Math.abs(q.foot), -.05, -.09), q.footI, tip, 'Distance from the bar to the middle of the foot.');
  if (o.lift === 'squat') {
    if (body) tall('Starts standing tall', d0, 'Stand fully tall before you descend');
    lower(); level();
    if (body) add('Depth', q.depth >= 0 ? cm(q.depth) + ' below' : cm(q.depth) + ' above', grade(q.depth, .02, -.04), r.iLow, 'Go deeper: get the hips clearly below the knees', 'Hip joint against knee joint. Judges use the hip crease and the top of the knee, so within 4 cm is unsettled.');
    pause();
    if (body) {
      add('Chest stays up', q.leanGain < 1 ? 'held' : 'tips ' + deg(q.leanGain), grade(-q.leanGain, -6, -12), Math.round((r.s + r.e) / 2), 'Chest up: the hips rose before the shoulders', 'Extra forward lean in the first half of the drive.');
      foot('Bar over mid-foot', 'Keep the bar over the middle of your foot'); feet(); path();
    }
    sink();
    if (body) { tall('Finishes standing tall', r.e, 'Finish the rep: lock the hips and knees'); add('Back lean at the bottom', deg(q.lean), 'info', r.iLow, '', 'From vertical. Build and bar position set what is normal for you.'); }
  } else if (o.lift === 'deadlift') {
    if (body) {
      foot('Bar over mid-foot at start', 'Start with the bar over the middle of your foot');
      if (q.shoot != null) add('Hips rise with the bar', q.shoot.toFixed(1) + '×', grade(-q.shoot, -1.4, -2), q.shootI, 'Hips shot up first: push the floor away for longer', 'Hip rise compared with shoulder rise off the floor.');
    }
    level(); pause();
    if (body) path(); // no foot check: the plates hide the feet
    sink();
    if (body) {
      add('Knees locked', deg(q.lockKnee), grade(q.lockKnee, 162, 152), r.e, 'Lock the knees at the top', 'A straight leg is 180°. Plates in front of the knee lower this reading.');
      add('Hips locked', deg(q.lockHip), grade(q.lockHip, 160, 150), r.e, 'Finish tall: push the hips through', 'Shoulder, hip and knee in line is 180°.');
      add('Back lean at the start', deg(q.lean), 'info', r.s, '', 'From vertical.');
    }
  } else {
    const arms = body && P.arms; // elbow angles mean nothing when the arms were not made out
    if (arms) { const a = P.elbow[d0]; add('Starts locked out', deg(a), grade(a, 160, 148), d0, 'Start each rep with the elbows locked', 'Elbow angle before lowering.'); }
    lower(); level(); pause();
    if (arms) add('Forearm vertical', deg(q.forearm) + ' off', grade(-q.forearm, -12, -22), r.iLow, 'Stack the wrist over the elbow at the chest', 'Forearm angle from vertical when the bar is on the chest.');
    sink();
    if (body) {
      add('Hips stay down', q.hipLift < .02 ? 'still' : 'rise ' + cm(q.hipLift), grade(-q.hipLift, -.03, -.06), r.e, 'Keep your hips on the bench', 'Lifting off the bench fails the attempt.'); feet();
      if (arms) add('Elbows locked', deg(q.lockElbow), grade(q.lockElbow, 160, 148), r.e, 'Press all the way to lockout', 'Elbow angle at the top.');
      add('Touch point', cm(q.touch) + (q.touch >= 0 ? ' below' : ' above'), 'info', r.iLow, '', 'From the shoulder joint, along the body.');
    }
  }
  return out;
}
// Pass = 1, borderline = half, miss = 0. Under four scored checks is too little to grade.
const PTS = {good: 1, close: .5, fix: 0};
export const gradable = list => list.filter(c => c.state !== 'info').length >= 4;
export const score = list => { const s = list.filter(c => c.state !== 'info'); return s.length ? Math.round(100 * mean(s.map(c => PTS[c.state]))) : null; };
export function tipFor(list) {
  const c = list.find(c => c.state === 'fix') || list.find(c => c.state === 'close');
  return c ? {text: c.tip, state: c.state} : list.some(c => c.state === 'good') ? {text: 'Strong rep. Do the next one the same way', state: 'good'} : null;
}
export const PHASES = {squat: ['lower', 'bottom', 'drive', 'lockout'], bench: ['lower', 'chest', 'press', 'lockout'], deadlift: ['floor', 'pull', 'lockout', 'lower']};
export const startOf = (r, lift, fs) => lift === 'deadlift' ? r.d1 ?? Math.max(0, r.s - Math.round(fs * .8)) : r.d0 ?? r.s;
export function phaseAt(res, r, i, lift) {
  if (i < startOf(r, lift, res.fs)) return -1;
  if (lift === 'deadlift') return i < r.s ? 0 : i < r.e ? 1 : res.v[i] < -.05 ? 3 : res.y[i] < res.y[r.s] + r.rom * .15 ? 0 : 2;
  return i < (r.d1 ?? r.s) ? 0 : i < r.s ? 1 : i < r.e ? 2 : 3;
}
// Numbers that change with every frame. at: the joint or pair of joints each one is measured on.
export function live(res, r, i, o) {
  const P = res.pose; if (!P) return [];
  if (P.across) { const a = o.lift === 'deadlift' ? r.s : r.d0 ?? r.s, t = res.tilt && res.tilt[i] - res.tilt[a], h = P.sway && P.sway[i] - P.sway[a]; return [...(t == null ? [] : [{name: 'Bar tilt', value: Math.abs(t).toFixed(1) + '°', state: grade(-Math.abs(t), -2.5, -5)}]), ...(h == null ? [] : [{name: 'Hips off centre', value: Math.abs(h * 100).toFixed(0) + ' cm', state: grade(-Math.abs(h), -.04, -.07)}])]; }
  const p = P.p, deg = a => Math.round(a) + '°', cm = m => (m >= 0 ? '+' : '−') + Math.abs(m * 100).toFixed(0) + ' cm', mid = (p.heel.x[i] + p.toe.x[i]) / 2;
  const foot = P.skew ? [] : [{name: 'Bar vs mid-foot', value: cm((res.x[i] - mid) * P.face), state: grade(-Math.abs(res.x[i] - mid), -.05, -.09)}];
  if (o.lift === 'bench') {
    const f = Math.atan2(Math.abs(p.wrist.x[i] - p.elbow.x[i]), Math.abs(p.wrist.y[i] - p.elbow.y[i])) * 180 / Math.PI, h = p.hip.y[i] - p.hip.y[r.d0 ?? r.s];
    return [...(P.arms ? [{name: 'Elbow', value: deg(P.elbow[i]), state: 'good', at: ['elbow']}, {name: 'Forearm off vertical', value: deg(f), state: grade(-f, -12, -22), at: ['elbow', 'wrist']}] : []), {name: 'Hips vs start', value: cm(h), state: grade(-h, -.03, -.06), at: ['hip']}, {name: 'Bar vs shoulder', value: cm((p.shoulder.x[i] - res.x[i]) * P.face), state: 'info'}];
  }
  const a = [{name: 'Knee', value: deg(P.knee[i]), state: 'good', at: ['knee']}, {name: 'Back lean', value: deg(P.lean[i]), state: 'good', at: ['shoulder', 'hip']}];
  const h = p.knee.y[i] - p.hip.y[i];
  a.push(o.lift === 'squat' ? {name: 'Hip below knee', value: cm(h), state: h > .02 ? 'good' : 'info', at: ['hip']} : {name: 'Hip', value: deg(P.hip[i]), state: 'good', at: ['hip']});
  return [...a, ...foot];
}
// Same moment in two reps, by bar height: 0 to 1 on the way down, 1 to 2 on the way up.
export function moment(res, r, i, lift) {
  const {y} = res, part = (a, b) => Math.min(1, Math.max(0, (y[i] - y[a]) / (y[b] - y[a] || 1)));
  if (lift !== 'deadlift' && r.d0 != null && i < r.d1) return i <= r.d0 ? 0 : part(r.d0, r.d1);
  return i <= r.s ? 1 : i >= r.e ? 2 : 1 + part(r.s, r.e);
}
export function indexAt(res, r, u) {
  if (u === 1) return r.iLow; const {y} = res, down = u < 1 && r.d0 != null, a = down ? r.d0 : r.s, b = down ? r.d1 : r.e, f = down ? u : Math.max(0, u - 1);
  let i = a; while (i < b && (y[i] - y[a]) / (y[b] - y[a] || 1) < f) i++; return i;
}
// Shift that lines rep b up with rep a: on the planted joint, or on the bar for deadlifts, where plates hide the feet.
export function shift(res, i, j, lift) { if (lift === 'deadlift') return [res.x[i] - res.x[j], res.y[i] - res.y[j]]; const q = res.pose.p[lift === 'bench' ? 'shoulder' : 'ankle']; return [q.x[i] - q.x[j], q.y[i] - q.y[j]]; }
// Where rep a strays furthest from rep b.
export function biggestGap(res, a, b, lift) {
  const P = res.pose; if (!P || P.across || a === b || lift === 'bench' && !P.arms) return null;
  let best = null;
  for (let u = lift === 'deadlift' ? 1 : 0; u <= 2; u += .02) {
    const i = indexAt(res, a, u), j = indexAt(res, b, u), [sx, sy] = shift(res, i, j, lift);
    for (const k of lift === 'bench' ? ['elbow', 'wrist'] : ['shoulder', 'hip', 'knee']) {
      const dx = P.p[k].x[i] - P.p[k].x[j] - sx, dy = P.p[k].y[i] - P.p[k].y[j] - sy, d = Math.hypot(dx, dy);
      if (!best || d > best.d) best = {d, dx: dx * P.face, dy, k, u, i, j};
    }
  }
  return best;
}

// ---------- log ----------
function fit(xs, ys) {
  const mx = mean(xs), my = mean(ys), sxx = xs.reduce((s, v) => s + (v - mx) ** 2, 0);
  const b = xs.reduce((s, v, i) => s + (v - mx) * (ys[i] - my), 0) / sxx; return {a: my - b * mx, b};
}
// Lifter's own speed-to-RPE line, from sets where they logged an RPE themselves.
export function calibrate(sets, lift) {
  const s = sets.filter(q => q.lift === lift && q.myRpe >= 6 && q.lastV > 0);
  if (!s.length) return null;
  // Starts from the published figures and moves toward the lifter's own as sets come in.
  const L = LIFTS[lift], e = 1 / .05 ** 2; let A = 1 / .05 ** 2, B = 0, D = 1 / .03 ** 2, p = A * L.v1, q = D * L.perRep;
  for (const z of s) { const x = 10 - z.myRpe; A += e; B += e * x; D += e * x * x; p += e * z.lastV; q += e * x * z.lastV; }
  const det = A * D - B * B; return {v1: Math.min(.5, Math.max(.05, (D * p - B * q) / det)), perRep: Math.min(.2, Math.max(.03, (A * q - B * p) / det)), n: s.length};
}
// Load-velocity profile: fastest rep of each set against load, extended to the 1RM speed.
export function profile(sets, lift, v1) {
  const s = sets.filter(q => q.lift === lift && q.kg > 0 && q.bestV > 0), kg = s.map(q => q.kg);
  if (s.length < 3 || Math.min(...kg) > Math.max(...kg) * 0.85) return null;
  const f = fit(kg, s.map(q => q.bestV)); if (f.b >= 0) return null;
  const one = (v1 - f.a) / f.b;
  return one > Math.max(...kg) * 0.95 && one < Math.max(...kg) * 1.8 ? {...f, one, n: s.length} : null;
}
export function loadPlates(total, bar, collars, unit) {
  const sizes = unit === 'kg' ? [25, 20, 15, 10, 5, 2.5, 1.25, 0.5, 0.25] : [45, 35, 25, 10, 5, 2.5, 1.25];
  let side = (total - bar - collars) / 2; const out = [];
  if (side < -1e-6) return {out, rest: side * 2};
  for (const s of sizes) while (side >= s - 1e-6) { out.push(s); side -= s; }
  return {out, rest: side * 2};
}
// ---------- history ----------
// Sets stopped far from failure say little about a 1RM, so they never count as a best.
export const firm = s => s.oneKg > 0 && (s.myRpe >= 6 || (s.rir != null ? s.rir <= 4.5 : s.rpe > 5.5));
export const leftOf = s => s.myRpe ? 10 - s.myRpe : s.rir ?? (s.rpe ? 10 - s.rpe : null);
// Ids of sets whose estimated 1RM beat every earlier one of that lift.
export function bests(sets) { const top = {}, out = new Set(); for (const s of [...sets].sort((a, b) => a.at < b.at ? -1 : 1)) if (firm(s)) { if (top[s.lift] && s.oneKg > top[s.lift] + .25) out.add(s.id); top[s.lift] = Math.max(top[s.lift] || 0, s.oneKg); } return out; }
