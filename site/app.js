import {LIFTS, analyze, checks, score, gradable, tipFor, calibrate, profile, loadPlates, pctOfMax, heldFor, maxes, live, phaseAt, startOf, moment, indexAt, shift, biggestGap, PHASES} from './core.js';
import {Gray, PlateTracker, CameraTracker, findPlate, findShape, findNarrow, follow, followCircles} from './track.js';
import {openFrames, readFrames} from './frames.js';
import {findLift, closeUps, addPeople, setSpan, expect, cropFor, pickLifter, link, gripsIn, handBars, bodyAt, followPerson, hasCompany, torso, usual} from './people.js';
import {followOne, looks, steady, typical, unlike} from './who.js';
import {sampleSet} from './sample.js';
import {C, FONTS, SIDE, TOP, drawPanel} from './panel.js';
import {$, el, sv, fmt, plural, nice, NAME, KG, showTip, hideTip} from './dom.js';
import {pack, unpack, fillBodies} from './pack.js';
import {openStore} from './store.js';
import {start, showHistory, showProgress} from './history.js';
import {bridge, fits, settleBody, shiftBy} from './bench.js';
import {findBencher, lies, oneEach, onBench, otherEnd, wrongEnd} from './lifter.js';
import {findPeople, loadFinder} from './finder.js';

const S = {lift: 'squat', unit: 'kg', load: 160, paused: false, count: 1, barW: 20, collars: true, plateMm: 450, slow: 1, fps: 30, model: 'full', steady: true, height: 175, keepVid: false}, DEF = {...S, load: 100};
const mySet = {}; // what the person last typed, kept apart from the sample's numbers
try { const q = JSON.parse(localStorage.getItem('lift-settings') || '{}'); for (const k in q) if (k in S) mySet[k] = q[k]; } catch {}
const keep = () => { if (isSample || old) return; Object.assign(mySet, S); try { localStorage.setItem('lift-settings', JSON.stringify(S)); } catch {} };
let isSample = true, raw = sampleSet(), res = null, rep = 0, vt = 0, playing = false, stopAt = null, setup = null, busy = false, scan = null, found = null, picked = {}, url = null, clip = null, tab = 'score', sets = [];
let cur = null, old = false, off0 = 0; // the saved lift on screen, whether it was opened from the history, and where its kept video starts
const vid = $('vid'), cv = $('cv'), screen = cv.getContext('2d'), pc = $('panel');
let g = screen; // what the drawing functions below draw on
const onto = (ctx, fn) => { const was = g; g = ctx; try { fn(); } finally { g = was; } };
const fitCanvas = (w, h) => { cv.width = w; cv.height = h; cv.style.width = `min(100%, ${(74 * w / h).toFixed(2)}vh)`; cv.style.setProperty('--ar', w / h); };
const calm = matchMedia('(prefers-reduced-motion:reduce)');
// Bring the video, and the buttons under it, back when its top has scrolled out of sight.
const showVideo = () => { const s = cv.closest('.stack'); if (s.getBoundingClientRect().top < 0) s.scrollIntoView({block: 'start', behavior: calm.matches ? 'auto' : 'smooth'}); };
const say = (t, bad) => { $('status').textContent = t; $('status').className = bad ? 'bad' : ''; };
const step = () => S.unit === 'kg' ? 2.5 : 5;

function showSettings() {
  for (const id of ['lift', 'unit']) for (const b of $(id).children) { b.setAttribute('aria-pressed', b.dataset.v === S[id]); b.disabled = id === 'lift' && isSample && b.dataset.v !== 'squat'; }
  $('barW').replaceChildren(...(S.unit === 'kg' ? [20, 15, 25] : [45, 35, 55]).map(v => el('option', {value: v, text: v + ' ' + S.unit})));
  for (const id of ['load', 'count', 'barW', 'plateMm', 'slow', 'fps', 'model', 'height']) $(id).value = S[id];
  for (const id of ['paused', 'collars', 'steady']) $(id).checked = S[id];
  summary(); drawBarbell();
}
function summary() {
  $('setSum').textContent = `${NAME[S.lift]}, ${S.load} ${S.unit}${S.paused ? `, ${S.count} count pause` : ''}`; $('countBox').hidden = !S.paused;
  $('countNote').textContent = `One count is one second ${{squat: 'at the bottom', bench: 'on the chest', deadlift: 'held partway up'}[S.lift]}.`;
}
const changed = () => { summary(); drawBarbell(); keep(); recompute(); saveSoon(); };
for (const id of ['lift', 'unit']) $(id).addEventListener('click', e => {
  const v = e.target.dataset.v; if (!v || v === S[id]) return;
  if (id === 'unit') { S.load = Math.round(S.load * (v === 'lb' ? 1 / KG : KG) * 2) / 2; S.barW = v === 'kg' ? 20 : 45; }
  if (id === 'lift') picked.lift = true; S[id] = v; showSettings(); keep(); recompute(); saveSoon();
});
for (const id of ['load', 'barW', 'plateMm', 'slow', 'fps', 'height']) $(id).addEventListener('input', () => { const v = parseFloat($(id).value); if (!(v > 0)) return; S[id] = v; changed(); });
for (const [id, d] of [['less', -1], ['more', 1]]) $(id).onclick = () => { S.load = Math.max(step(), S.load + d * step()); $('load').value = S.load; changed(); };
$('count').addEventListener('input', () => { const v = Math.round(+$('count').value); if (v >= 1 && v <= 10) { S.count = v; changed(); } });
for (const [id, d] of [['cLess', -1], ['cMore', 1]]) $(id).onclick = () => { S.count = Math.min(10, Math.max(1, S.count + d)); $('count').value = S.count; changed(); };
for (const id of ['model']) $(id).addEventListener('input', () => { S[id] = $(id).value; keep(); });
for (const id of ['paused', 'collars', 'steady']) $(id).addEventListener('input', () => { S[id] = $(id).checked; changed(); });
$('myRpe').addEventListener('input', () => { recompute(); saveSoon(); });

// ---------- barbell ----------
const SPEC = {kg: {25: ['#d22630', 450, 27], 20: ['#1c5bb8', 450, 23], 15: ['#f0b90b', 400, 21], 10: ['#1e8a4c', 325, 21], 5: ['#f4f4f2', 228, 20], 2.5: ['#2b2e30', 190, 16], 1.25: ['#aeb4b8', 160, 13], .5: ['#aeb4b8', 134, 10], .25: ['#aeb4b8', 112, 9]},
  lb: {45: ['#1c5bb8', 450, 25], 35: ['#f0b90b', 400, 23], 25: ['#1e8a4c', 325, 22], 10: ['#f4f4f2', 228, 20], 5: ['#2b2e30', 190, 16], 2.5: ['#aeb4b8', 160, 13], 1.25: ['#aeb4b8', 134, 10]}};
const collarW = () => S.collars ? (S.unit === 'kg' ? 5 : 11) : 0;
const plates = () => loadPlates(S.load, S.barW, collarW(), S.unit);
// Shapes for a loaded bar seen from the front, in a w×h box.
function barShapes(w, h) {
  const out = [], {out: ps} = plates(), k = h / 470, sp = w / 2200, mid = h / 2;
  out.push(['#8d9397', w * .02, mid - 3, w * .96, 6]);
  for (const s of [-1, 1]) {
    let x = 655; const put = (c, d, t) => { const a = w / 2 + s * x * sp, tw = Math.max(5, t * sp * 2.1); out.push([c, s > 0 ? a : a - tw, mid - d * k / 2, tw, d * k]); x += (tw + 1.5) / sp; };
    put('#c6cbce', 90, 16); for (const p of ps) put(...SPEC[S.unit][p]); if (S.collars) put('#c6cbce', 105, 26);
  }
  return out;
}
function drawBarbell() {
  const e = $('barbell'), w = e.clientWidth || 330; e.replaceChildren();
  for (const [c, x, y, a, b] of barShapes(w, 84)) sv(e, 'rect', {x, y, width: a, height: b, rx: 1.5, fill: c, stroke: '#0b0c0d', 'stroke-width': 1});
  const {out, rest} = plates();
  $('plates').textContent = rest < -1e-6 ? `That is lighter than the bar${S.collars ? ' and collars' : ''}.` : (out.length ? out.join(' + ') + ' each side' : 'Empty bar') + (rest > 1e-6 ? `, with ${fmt(rest, 1)} ${S.unit} that standard plates can’t make` : '');
}

// ---------- drawing on the video ----------
const BONES = [[33, 11], [33, 12], [33, 34], [34, 23], [34, 24], [11, 13], [13, 15], [12, 14], [14, 16], [15, 17], [15, 19], [15, 21], [17, 19], [16, 18], [16, 20], [16, 22], [18, 20], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32], [33, 0], [0, 2], [2, 7], [0, 5], [5, 8], [9, 10], [1, 2], [2, 3], [4, 5], [5, 6]];
const near = t => { const f = raw.frames; let a = 0, b = f.length - 1; while (a < b) { const m = (a + b) >> 1; f[m].vt < t - 1e-4 ? a = m + 1 : b = m; } return a > 0 && t - f[a - 1].vt < f[a].vt - t ? a - 1 : a; };
const idx = t => res?.v ? Math.min(res.n - 1, Math.max(0, Math.round((t / S.slow - res.t0) * res.fs))) : 0;
const vtOf = i => (res.t0 + i / res.fs) * S.slow;
function backdrop(src) {
  if (raw?.bare) return ground();
  if (!raw?.sample) return void (src ? src(g, cv.width, cv.height) : g.drawImage(vid, 0, 0, cv.width, cv.height));
  const s = raw; g.fillStyle = '#34383b'; g.fillRect(0, 0, s.W, s.H); g.fillStyle = '#3d4245'; for (let x = 40; x < s.W; x += 220) g.fillRect(x, 0, 3, s.ground);
  g.fillStyle = '#a9835a'; g.fillRect(0, s.ground, s.W, s.H); g.fillStyle = '#8c6b48'; g.fillRect(0, s.ground, s.W, 5);
  g.fillStyle = '#1f2224'; g.fillRect(648, 190, 16, s.ground - 190); g.fillRect(610, s.ground - 12, 130, 12); g.fillRect(618, 300, 34, 10);
}
// An old lift opened without its video: the tracking on a plain ground.
function ground() {
  const s = raw, F = s.frames.filter(f => f.lm), y = s.floor ??= F.length ? Math.max(...F.filter((f, i) => i % 9 === 0).map(f => Math.max(f.lm[29].y, f.lm[30].y, f.lm[31].y, f.lm[32].y))) + 6 : s.H; g.fillStyle = '#16151d'; g.fillRect(0, 0, s.W, s.H); g.fillStyle = '#211f2a'; g.fillRect(0, y, s.W, s.H);
  const f = frameAt(vt), d = f.bar?.c > 0 && !f.ends && s.by !== 'height'; if (d) { g.fillStyle = '#3b3748'; g.beginPath(); g.ellipse(f.bar.x, f.bar.y, s.plateR * (s.k || 1), s.plateR, 0, 0, 7); g.fill(); }
}
function figure(f) { // simulated lifter
  const p = i => [f.lm[i].x, f.lm[i].y], limb = (c, w, ...q) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); q.forEach((a, i) => i ? g.lineTo(...p(a)) : g.moveTo(...p(a))); g.stroke(); };
  limb('#85624d', 30, 12, 14, 16); limb('#7c5a46', 44, 24, 26, 28); limb('#1c1e20', 22, 30, 32); limb('#21406f', 78, 33, 34); limb('#21406f', 58, 34, 23); limb('#21406f', 52, 23, 25); limb('#a87c62', 36, 25, 27); limb('#101214', 24, 29, 31);
  g.fillStyle = '#a87c62'; g.beginPath(); g.ellipse((f.lm[7].x + f.lm[0].x) / 2, f.lm[7].y - 6, 32, 38, 0, 0, 7); g.fill(); limb('#101214', 12, 23, 34);
  const {x, y} = f.bar, disc = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const c = SPEC[S.unit][plates().out[0]]?.[0] || '#555'; g.globalAlpha = .8; disc(raw.plateR, '#111'); disc(raw.plateR - 4, c); g.globalAlpha = 1; disc(raw.plateR * .42, '#1a1c1e'); disc(12, '#c6cbce');
  limb('#a87c62', 24, 13, 15);
}
// Points between two measured frames, so a 60 fps clip stays smooth.
function frameAt(t) {
  const F = raw.frames, a = near(t), A = F[a], B = F[t > A.vt ? a + 1 : a - 1]; if (!A || !B) return A;
  const u = (t - A.vt) / (B.vt - A.vt); if (!(u > 0 && u < 1) || Math.abs(B.vt - A.vt) > .2) return A;
  const m = (p, q) => p && q ? {...p, x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u} : p;
  return {...A, bar: m(A.bar, B.bar), cam: m(A.cam, B.cam), ends: A.ends && B.ends ? A.ends.map((e, k) => m(e, B.ends[k])) : A.ends, lm: A.lm && B.lm ? A.lm.map((p, k) => m(p, B.lm[k])) : A.lm};
}
const CHAIN = ['shoulder', 'hip', 'knee', 'ankle', 'toe'], ARM = ['shoulder', 'elbow', 'wrist'];
const repAt = i => { const R = res.reps; let k = 0; R.forEach((q, j) => { if (i >= startOf(q, S.lift, res.fs)) k = j; }); return k; };
function overlay(t) {
  if (!raw.frames.length) return; const f = frameAt(t), u = cv.width / 900 + cv.height / 2400 + .1, i = idx(t);
  if (raw.sample) figure(f);
  const r = res?.reps?.[res.v ? repAt(i) : 0], ox = f.cam?.x || 0, oy = f.cam?.y || 0, z = res?.scale, px = (x, y) => [x / z + ox, oy - y / z], P = res?.pose, side = P && !P.across;
  const stroke = (pts, w, c, edge = '#0b0c0dcc') => { g.lineCap = g.lineJoin = 'round'; for (const [W, k] of [[w + 3, edge], [w, c]]) { g.beginPath(); pts.forEach(p => g.lineTo(...p)); g.lineWidth = W * u; g.strokeStyle = k; g.stroke(); } };
  const dot = ([x, y], s, c, edge = '#15151c', w = 2) => { g.beginPath(); g.arc(x, y, s * u, 0, 7); g.fillStyle = c; g.fill(); if (w) { g.lineWidth = w * u; g.strokeStyle = edge; g.stroke(); } };
  const label = (s, x, y, a = 'center') => { g.font = `600 ${15 * u}px Barlow,Arial,sans-serif`; g.textAlign = a; g.lineWidth = 4 * u; g.strokeStyle = '#0b0c0dcc'; g.strokeText(s, x, y); g.fillStyle = '#fff'; g.fillText(s, x, y); g.textAlign = 'left'; };
  const tags = $('showTags').checked, q = r && tags && P?.seen[i] ? live(res, r, i, S) : [];
  if (r && side && tags && (S.lift === 'bench' || !P.skew)) { // reference line
    const p = P.p, x = S.lift === 'bench' ? p.shoulder.x[i] : (p.heel.x[i] + p.toe.x[i]) / 2, [X] = px(x, 0); g.setLineDash([1, 9 * u]); g.lineCap = 'round'; g.lineWidth = 3 * u; g.strokeStyle = '#ffffffcc'; g.beginPath(); g.moveTo(X, cv.height * .06); g.lineTo(X, cv.height * .97); g.stroke(); g.setLineDash([]);
    label(S.lift === 'bench' ? 'shoulder line' : 'mid-foot', X + 8 * u, cv.height * .97, 'left');
  }
  if ($('showPath').checked && r) {
    const gap = Math.max(1, Math.round(res.fs * .07)), trail = (a, b, c) => { for (let k = a; k <= b; k += gap) dot(px(res.x[k], res.y[k]), 3, c, '#0b0c0d99', 1.2); };
    if (r.d0 != null) trail(r.d0, Math.min(i, r.d1), C.down); trail(r.s, Math.min(i, r.e), C.up);
  }
  if ($('showBody').checked && f.lm) {
    const M = f.lm, vis = k => M[k].v > .35; g.lineWidth = (side ? 1.6 : 4) * u; g.strokeStyle = side ? '#ffffff8c' : C.good; g.beginPath(); for (const [a, b] of BONES) if (vis(a) && vis(b)) { g.moveTo(M[a].x, M[a].y); g.lineTo(M[b].x, M[b].y); } g.stroke();
    M.forEach((p, k) => { if (vis(k)) dot([p.x, p.y], side ? 2.2 : 3.6, '#fff', '#15151c', side ? .8 : 1.6); });
    if (side) {
      const at = k => px(P.p[k].x[i], P.p[k].y[i]), col = (a, b) => { const h = q.find(l => l.at && (l.at.length === 2 ? l.at[0] === a && l.at[1] === b : l.at[0] === b)); return h && h.state !== 'info' ? C[h.state] : C.good; };
      const show = k => P.p[k].conf > .3;
      for (const ch of [CHAIN, ARM]) for (let k = 1; k < ch.length; k++) if (show(ch[k]) && show(ch[k - 1])) stroke([at(ch[k - 1]), at(ch[k])], 4.5, col(ch[k - 1], ch[k]));
      for (const k of new Set([...CHAIN, ...ARM])) if (show(k)) dot(at(k), 5.5, '#fff', '#15151c', 2.5);
      const G = ghost(r); if (G) { // best rep, same moment, planted on the same foot
        const j = indexAt(res, G.ref, moment(res, r, i, S.lift)), [sx, sy] = shift(res, i, j, S.lift), gp = k => px(P.p[k].x[j] + sx, P.p[k].y[j] + sy);
        for (const ch of S.lift === 'bench' ? [ARM] : P.arms ? [CHAIN, ARM] : [CHAIN]) stroke(ch.map(gp), 4, '#fff');
        if (G.gap && Math.abs(moment(res, r, i, S.lift) - G.gap.u) < .06) { const [x, y] = gp(G.gap.k); g.beginPath(); g.arc(x, y, 34 * u, 0, 7); g.lineWidth = 5 * u; g.strokeStyle = '#ff3b3b'; g.stroke(); }
      }
      if (tags) q.filter(l => l.at).forEach((l, n) => { // numbered callouts, matching the panel
        const a = l.at.map(at), x = a.reduce((s, p) => s + p[0], 0) / a.length, y = a.reduce((s, p) => s + p[1], 0) / a.length, d = (n ? -1 : 1) * P.face;
        const X = Math.min(cv.width - 20 * u, Math.max(20 * u, x + d * 62 * u)), Y = Math.max(20 * u, y + (n === 2 ? 34 : -20) * u); stroke([[x, y], [X, Y]], 1.6, C[l.state]); dot([X, Y], 14, C[l.state], '#15151c', 3);
        g.fillStyle = '#15151c'; g.font = `700 ${21 * u}px "Barlow Condensed",Arial,sans-serif`; g.textAlign = 'center'; g.fillText(n + 1, X, Y + 7 * u); g.textAlign = 'left';
      });
    }
  }
  if (f.ends) for (const e of f.ends) { g.lineWidth = 3 * u; g.strokeStyle = C.up; g.beginPath(); g.ellipse(e.x, e.y, Math.max(3, e.r * e.k), e.r, 0, 0, 7); g.stroke(); }
  if (f.bar?.c > 0) { dot([f.bar.x, f.bar.y], 4, '#fff', '#15151c', 1.5); g.beginPath(); g.arc(f.bar.x, f.bar.y, 13 * u, 0, 7); g.lineWidth = 3.5 * u; g.strokeStyle = C.up; g.stroke(); }
}
// What the white ghost is compared with.
let pair = null; // [rep index, reference index]
const ranked = () => res.reps.map((q, k) => k).sort((a, b) => (res.reps[b].score ?? 0) - (res.reps[a].score ?? 0) || res.reps[b].mcv - res.reps[a].mcv);
const noArms = () => S.lift === 'bench' && !!res.pose && !res.pose.arms; // hidden or mixed up with a spotter's, so nothing is said about them
function ghost(r) { if (!$('showGhost').checked || !pair || !res.pose || res.pose.across || noArms()) return null; const ref = res.reps[pair[1]]; return ref === r ? null : {ref, gap: biggestGap(res, r, ref, S.lift)}; }

// ---------- coach panel ----------
function coach(t, off) { // off: outside the tracked part of the clip
  const i = idx(t), R = res.reps, k = repAt(i), r = R[k], begun = i >= startOf(r, S.lift, res.fs), o = opts(), sec = v => v == null ? '–' : v.toFixed(1) + ' s', done = q => q.checks.filter(c => begun && i >= c.i || q.n - 1 < k);
  const sc = q => gradable(q.checks) && q.n - 1 <= k ? score(done(q)) : null, end = i >= r.e, when = (v, at = r.e) => begun && i >= at ? v : '–', last = k === R.length - 1, m = maxes(S.load, r.n, r.rir, last ? o.rpe : null, r.sd), left = last && o.rpe ? 10 - o.rpe : r.rir;
  const tipRep = end ? r : R[k - 1], view = {side: 'side view', angled: 'angled view', front: 'front view', back: 'from behind'}[res.pose?.view] || 'bar only';
  const nums = [...(S.lift === 'deadlift' ? [] : [['Lowering', when(sec(r.tDown), r.d1 ?? r.e)]]), ['Time up', when(sec(r.tUp))], ['Average speed', when(fmt(r.mcv) + ' m/s')], ['Peak speed', when(fmt(r.pcv) + ' m/s', r.pk)], ['Speed vs rep 1', k ? when((r.mcv >= R[0].mcv ? '+' : '−') + Math.abs(Math.round((r.mcv / R[0].mcv - 1) * 100)) + '%') : '–'], ['Reps left', when(left > 5 ? '5+' : String(Math.round(left)))], ['Estimated 1RM', when(round(m.one) + ' ' + S.unit)]];
  if (S.paused) nums.push(['Pause', when(sec(heldFor(r, S.lift)), S.lift === 'deadlift' ? r.e : r.s)]);
  let lo = Infinity, hi = -Infinity, vm = .1; for (let j = 0; j < res.n; j++) { lo = Math.min(lo, res.y[j]); hi = Math.max(hi, res.y[j]); vm = Math.max(vm, Math.abs(res.v[j])); }
  return {lift: S.lift, title: NAME[S.lift], load: `${S.load} ${S.unit}`, bar: barShapes, sub: `${view}, rep ${k + 1} of ${R.length}`, score: sc(r), phases: PHASES[S.lift].map((p, j) => S.paused && j === 1 && S.lift !== 'deadlift' ? 'pause' : p), phase: phaseAt(res, r, i, S.lift), cur: k,
    reps: R.map(q => ({score: sc(q), states: q.checks.map(c => q.n - 1 < k || q === r && begun && i >= c.i ? c.state : 'wait')})),
    chart: {y: res.y, v: res.v, n: res.n, i, marks: R.map(q => startOf(q, S.lift, res.fs)), lo, hi, top: hi, vm}, now: i / res.fs, total: (res.n - 1) / res.fs, speed: off ? 0 : res.v[i], nums, live: live(res, r, i, S).map(l => off || !res.pose.seen[i] ? {...l, value: '–', state: 'wait'} : l),
    checks: r.checks.map(c => ({...c, state: begun && i >= c.i ? c.state : 'wait'})), tip: tipRep && tipFor(tipRep.checks), hint: !res.pose || res.pose.across ? 'Film from the side for joint angles and a score' : ''};
}
let hits = [];
function paintPanel() {
  if (!res?.reps?.length || pc.hidden) return; const w = pc.clientWidth; if (!w) return; const d = Math.min(2.5, devicePixelRatio || 1), W = Math.round(w * d), H = Math.round(W * SIDE.h / SIDE.w);
  if (pc.width !== W || pc.height !== H) { pc.width = W; pc.height = H; } hits = drawPanel(pc.getContext('2d'), coach(vt), 0, 0, W, false).map(q => ({i: q.i, x: q.x / d, y: q.y / d, w: q.w / d, h: q.h / d}));
}
pc.onclick = e => { const b = pc.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, q = hits.find(q => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h); if (q) pick(q.i); };

const sameBody = (a, b) => a && b && Math.hypot(a[34].x - b[34].x, a[34].y - b[34].y) + Math.hypot(a[33].x - b[33].x, a[33].y - b[33].y) < .9 * Math.max(torso(a), torso(b), 1);
const lifterAt = t => found?.lifter?.some(q => Math.abs(q.t - t) < .8) ? expect(found.lifter, t) : null;
function boxBody(lm, u, mine) {
  const q = lm.filter(p => p.v > .3); if (q.length < 6) return; const xs = q.map(p => p.x), ys = q.map(p => p.y), x = Math.max(2, Math.min(...xs) - 12 * u), y = Math.max(2, Math.min(...ys) - 12 * u), w = Math.min(cv.width - 2, Math.max(...xs) + 12 * u) - x, h = Math.min(cv.height - 2, Math.max(...ys) + 12 * u) - y;
  g.save(); g.lineWidth = 6 * u; g.strokeStyle = '#0b0c0d'; g.strokeRect(x, y, w, h); g.lineWidth = 3 * u; g.strokeStyle = mine ? C.good : '#fff'; if (!mine) g.setLineDash([9 * u, 6 * u]); g.strokeRect(x, y, w, h); g.setLineDash([]);
  if (mine) { g.font = `600 ${13 * u}px Barlow, Arial, sans-serif`; const t = 'Lifter', tw = g.measureText(t).width + 12 * u; g.fillStyle = C.good; g.fillRect(x - 1.5 * u, y, tw, 19 * u); g.fillStyle = '#16151d'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(t, x + 4.5 * u, y + 10 * u); } g.restore();
}
function drawSetup() {
  const s = setup, u = Math.max(cv.width / 500, .9 * cv.width / (cv.clientWidth || 500)); g.drawImage(tapOn === 'lifter' && crowd ? snap : vid, 0, 0, cv.width, cv.height);
  if (tapOn === 'lifter') { // everyone in this frame, with the lifter marked
    if (!crowd) return; const lm = picked.person && Math.abs(picked.person.t - crowd.t) < .05 ? picked.person.lm : lifterAt(crowd.t); for (const q of crowd.people) if (!sameBody(q, lm)) boxBody(q, u); if (lm) boxBody(lm, u, true); return;
  }
  for (const [w, c] of [[6, '#0b0c0d'], [3, '#ffd23e']]) { g.strokeStyle = c; g.lineWidth = w * u; g.beginPath(); if (s.src === 'hands') continue; for (const e of [s, ...(s.twin ? [s.twin] : [])]) { g.moveTo(e.x + e.r * e.k, e.y); g.ellipse(e.x, e.y, e.r * e.k, e.r, 0, 0, 7); } g.moveTo(s.x, s.y - s.r * .2); g.lineTo(s.x, s.y + s.r * .2); g.moveTo(s.x - s.r * .2 * s.k, s.y); g.lineTo(s.x + s.r * .2 * s.k, s.y); g.stroke(); }
  const me = lifterAt(tOf('t0')); if (me) boxBody(me, u, true);
  if (s.src !== 'hands') for (const [x, y] of [[s.x + s.r * s.k, s.y], [s.x, s.y + s.r]]) { g.fillStyle = '#ffd23e'; g.strokeStyle = '#0b0c0d'; g.lineWidth = 2 * u; g.beginPath(); g.arc(x, y, 8 * u, 0, 7); g.fill(); g.stroke(); }
}
function paint() {
  if ($('vAnalyze').hidden) return; if (setup) return setup.ready ? drawSetup() : undefined; if (stilling && !playing && !busy) return;
  backdrop(); if (!busy) { overlay(vt); paintPanel(); }
  const [a, b] = span(); if (document.activeElement !== $('scrub') || playing) $('scrub').value = (vt - a) / (b - a) * 1000;
  for (const s of document.querySelectorAll('.head-line')) { const x = s._x?.(vt / S.slow); s.setAttribute('visibility', x == null ? 'hidden' : 'visible'); if (x != null) { s.setAttribute('x1', x); s.setAttribute('x2', x); } }
}
const span = () => raw ? [raw.start, raw.end] : [0, vid.duration || 1];

// ---------- playback ----------
let lastTick = 0, loopId = 0;
function tick(now) {
  if (!playing) return;
  const [a, b] = span();
  if (raw.sample || raw.bare) { vt += Math.min(.1, (now - lastTick) / 1000) * +$('rate').value; } else vt = vid.currentTime + off0;
  lastTick = now;
  if (vt >= (stopAt ?? b) || (!raw.sample && !raw.bare && vid.ended)) { vt = Math.min(vt, stopAt ?? b); pause(); }
  paint(); loopId = requestAnimationFrame(tick);
}
function pause() { playing = false; stopAt = null; cancelAnimationFrame(loopId); if (!raw?.sample && !raw?.bare) vid.pause(); $('play').textContent = 'Play'; }
async function play(from, to) {
  if (!raw || busy || setup) return; pause(); const [a, b] = span();
  if (from != null) vt = from; else if (vt >= b - .05) vt = a;
  stopAt = to ?? null;
  if (!raw.sample && !raw.bare) { vid.muted = !$('sound').checked; vid.playbackRate = +$('rate').value; await seek(vt); try { await vid.play(); } catch { return say('The browser blocked playback. Press Play again.', true); } }
  playing = true; $('play').textContent = 'Pause'; lastTick = performance.now(); loopId = requestAnimationFrame(tick);
}
async function go(t) { pause(); stillNo++; stilling = false; stillKey = ''; const [a, b] = span(); vt = Math.min(b, Math.max(a, t)); if (!raw.sample) await seek(vt); paint(); clearTimeout(stillTmr); stillTmr = setTimeout(() => { if (tab === 'score' && view === 'analyze' && res?.reps?.length && !playing) stills(); }, 250); }
$('play').onclick = () => playing ? pause() : play();
const nudge = d => { if (!raw || busy || setup) return; const k = Math.min(raw.frames.length - 1, Math.max(0, near(vt) + d)); go(raw.frames[k].vt); };
$('prevF').onclick = () => nudge(-1); $('nextF').onclick = () => nudge(1);
$('scrub').oninput = () => { const [a, b] = span(); go(a + (b - a) * $('scrub').value / 1000); };
$('rate').oninput = () => { vid.playbackRate = +$('rate').value; };
cv.addEventListener('keydown', e => { if (setup) return; if (e.key === ' ') { e.preventDefault(); $('play').click(); } if (e.key === 'ArrowLeft') { e.preventDefault(); nudge(-1); } if (e.key === 'ArrowRight') { e.preventDefault(); nudge(1); } });
for (const i of ['showBody', 'showPath', 'showTags', 'showGhost']) $(i).oninput = paint;
$('sound').oninput = () => { vid.muted = !$('sound').checked; };

// Seek, then report the time stamp of the frame actually shown (null = browser did not say).
let seekQ = Promise.resolve();
function seek(t) {
  if (raw?.bare) return Promise.resolve(null);
  return seekQ = seekQ.then(() => new Promise(done => {
    let mt = null, sought = false, over = false, h;
    const end = () => { if (over) return; over = true; clearTimeout(guard); if (h && vid.cancelVideoFrameCallback) vid.cancelVideoFrameCallback(h); vid.removeEventListener('seeked', on); done(mt); };
    const on = () => { sought = true; mt != null || !vid.requestVideoFrameCallback ? end() : setTimeout(end, 70); };
    const guard = setTimeout(end, 4000);
    vid.addEventListener('seeked', on);
    if (vid.requestVideoFrameCallback) h = vid.requestVideoFrameCallback((_, m) => { mt = m.mediaTime + off0; if (sought) end(); });
    vid.currentTime = Math.min(Math.max(0, t - off0), Math.max(0, vid.duration - .001));
  }));
}

// ---------- body model ----------
let landmarker = null, lmKey = '', lmClock = 0;
async function bytes(u, on) { const r = await fetch(u); if (!r.ok) throw Error('The body model could not be loaded.'); const total = {full: 9398198, heavy: 30664242}[S.model], rd = r.body.getReader(), parts = []; let n = 0; for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); n += value.length; on(Math.min(1, n / total)); } const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; }
let loading = null;
const realGpu = () => { try { const c = document.createElement('canvas').getContext('webgl2'), x = c.getExtension('WEBGL_debug_renderer_info'), n = c.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : c.RENDERER); c.getExtension('WEBGL_lose_context')?.loseContext(); return !/swiftshader|llvmpipe|software/i.test(n); } catch { return false; } };
function getModel(on = () => {}) {
  const key = S.model; if (landmarker && lmKey === key) return Promise.resolve(landmarker);
  if (loading?.key === key) { loading.on = on; return loading.p; }
  const job = {key, on};
  job.p = (async () => {
    const {PoseLandmarker} = await import('./lib/vision_bundle.mjs'), buf = await bytes(`./lib/pose_${S.model}.task`, f => job.on(f));
    const base = new URL('./lib/', import.meta.url).href, files = {wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm'};
    const make = delegate => PoseLandmarker.createFromOptions(files, {baseOptions: {modelAssetBuffer: buf.slice(), delegate}, runningMode: 'VIDEO', numPoses: 1});
    let m; try { m = await make(realGpu() ? 'GPU' : 'CPU'); } catch { m = await make('CPU'); }
    landmarker?.close(); landmarker = m; lmKey = key; return m;
  })().finally(() => { if (loading === job) loading = null; });
  loading = job; return job.p;
}
// How many people to look for, and how sure to be (0 to 1). Less sure finds small or half-hidden bodies, and more that aren't there.
const aim = (runningMode, numPoses, sure = .5) => landmarker.setOptions({runningMode, numPoses, minPoseDetectionConfidence: sure, minPosePresenceConfidence: sure, minTrackingConfidence: sure});
// Everyone found in a canvas that shows this part of the video, as 33 model points plus neck base and pelvis centre, in cv pixels.
function bodies(canvas, {x, y, w, h}, still, colours = still) {
  let img = null; const out = still ? landmarker.detect(canvas) : landmarker.detectForVideo(canvas, lmClock += 33);
  return out.landmarks.map(P => { const lm = P.map(p => ({x: x + p.x * w, y: y + p.y * h, v: p.visibility ?? 1})), m = (a, b) => ({x: (lm[a].x + lm[b].x) / 2, y: (lm[a].y + lm[b].y) / 2, v: Math.min(lm[a].v, lm[b].v)}); lm.push(m(11, 12), m(23, 24)); return lm; }).map(lm => { if (!colours) return lm; img ||= canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height); lm.look = looks(img, lm, canvas.width / w, x, y); return lm; });
}

// ---------- choosing and setting up a video ----------
const wc = document.createElement('canvas'), wg = wc.getContext('2d', {willReadFrequently: true});
const grab = () => { wg.drawImage(vid, 0, 0, wc.width, wc.height); return Gray.from(wg.getImageData(0, 0, wc.width, wc.height)); };
function mode(m, tap) { // 'results' | 'setup' | 'busy'
  $('results').hidden = pc.hidden = $('playCtl').hidden = $('layers').hidden = $('export').hidden = m !== 'results'; $('setup').hidden = m !== 'setup'; $('soundChip').hidden = isSample || !!raw?.bare;
  if (m === 'setup') { setBox(true); crowd = null; crowdNo++; tapOn = tap || (setup?.src === 'hands' ? 'none' : 'plate'); for (const b of $('tapSeg').children) b.setAttribute('aria-pressed', b.dataset.v === tapOn); tapUi(); } if (m === 'results') setBox(false); $('run').hidden = m !== 'setup' && (isSample || old || m === 'busy'); $('run').className = m === 'setup' ? 'go' : ''; $('run').textContent = m === 'results' ? 'Fix the tracking' : 'Analyze the set';
  $('cancel').hidden = $('prog').hidden = m !== 'busy'; cv.classList.toggle('setup', m === 'setup' && tapOn !== 'lifter'); cv.closest('.work').classList.toggle('fix', m === 'setup');
  // What the app has to say goes next to the buttons it is about.
  if (m === 'setup') { $('tapSeg').after($('status')); showVideo(); } else if ($('setup').contains($('status'))) $('prog').before($('status')); $('sampleBtn').hidden = isSample;
}
$('file').onchange = async () => {
  const f = $('file').files[0]; $('file').value = ''; if (!f) return;
  if (busy) { stopRun = true; await runDone; }
  flush(); cur = null; off0 = 0; openNo++; show('analyze', true);
  pause(); if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(f); clip = f; say('Opening the video…');
  const good = await new Promise(r => { vid.onloadeddata = () => r(true); vid.onerror = () => r(false); vid.src = url; vid.load(); });
  if (!good || !vid.videoWidth) return say('This browser can’t read that video. On a computer, iPhone clips often need Safari, or set Camera to “Most Compatible” under Formats and export as MP4.', true);
  if (!isFinite(vid.duration)) { vid.currentTime = 1e7; await new Promise(r => { vid.ondurationchange = () => isFinite(vid.duration) && r(); setTimeout(r, 3000); }); }
  if (isSample || old) { isSample = old = false; Object.assign(S, DEF, mySet); } $('myRpe').value = ''; showSettings();
  raw = null; res = null; pair = null; const k = Math.min(1, 960 / Math.max(vid.videoWidth, vid.videoHeight));
  wc.width = Math.round(vid.videoWidth * k); wc.height = Math.round(vid.videoHeight * k); const z = Math.min(1600, Math.max(960, vid.videoWidth, vid.videoHeight)) / Math.max(vid.videoWidth, vid.videoHeight); fitCanvas(Math.round(vid.videoWidth * z), Math.round(vid.videoHeight * z));
  $('t0').value = 0; $('t1').value = 1000; $('cr').min = Math.round(Math.min(cv.width, cv.height) * .03); $('cr').max = Math.round(Math.min(cv.width, cv.height) * .45);
  setup = null; scan = found = null; picked = {}; setBox(true); runDone = auto(); await runDone;
};
const setBox = open => { $('setBox').open = open; };
let sink = null;
// Frames from a to b as {t, draw}, decoded in order, or by seeking when the browser cannot decode the file itself.
async function* framesOf(a, b, fps) {
  if (sink) { try { let n = 0; for await (const f of readFrames(sink, a, b, fps)) { n++; a = f.t + .5 / fps; yield f; } if (n) return; } catch (e) { console.warn(e); } sink = null; }
  for (let t = a + .5 / fps; t <= b; t += 1 / fps) { const m = await seek(t); yield {t: m ?? t, draw: (c, w, h) => c.drawImage(vid, 0, 0, w, h)}; }
}
// Look through the whole clip for the bar, the lifter and the set. If the answer is clear, go straight on to measuring.
async function auto() {
  busy = true; stopRun = false; mode('busy'); $('prog').value = 0; let bodyOk = true, unclear = false;
  try {
    say('Looking for the lifter. Meanwhile, set the weight on the bar.');
    try { await getModel(f => { $('prog').value = f * .2; }); await aim('IMAGE', 4); } catch (e) { console.warn(e); bodyOk = false; }
    sink = await openFrames(clip); const D = vid.duration, fps = Math.min(5, 200 / D), N = D * fps, z = Math.min(1, 400 / Math.max(wc.width, wc.height)), c = document.createElement('canvas'), q = c.getContext('2d', {willReadFrequently: true}), eye = new CameraTracker(), full = {x: 0, y: 0, w: cv.width, h: cv.height};
    c.width = Math.round(wc.width * z); c.height = Math.round(wc.height * z); const s = {frames: [], shots: [], k: cv.width / c.width, bars: []};
    let i = 0;
    for await (const f of framesOf(0, D, fps)) {
      if (stopRun) throw Error('stopped'); f.draw(wg, wc.width, wc.height); q.drawImage(wc, 0, 0, c.width, c.height);
      s.fps = fps; s.shots.push({t: f.t, g: Gray.from(q.getImageData(0, 0, c.width, c.height), Uint8Array)}); const at = eye.step(s.shots.at(-1).g); s.frames.push({t: f.t, people: bodyOk ? bodies(wc, full, true) : [], cam: {x: at.x * s.k, y: at.y * s.k}});
      if (i++ % 3 === 0) { g.drawImage(wc, 0, 0, cv.width, cv.height); $('prog').value = .2 + .5 * i / N; await new Promise(r => setTimeout(r)); }
    }
    if (s.shots.length < 8) throw Error('too short');
    say('Finding the bar. Meanwhile, set the weight on it.');
    s.bars = (await followCircles(s.shots, async f => { $('prog').value = .7 + .3 * f; await new Promise(r => setTimeout(r)); if (stopRun) throw Error('stopped'); })).map(b => toCv(b, s.k));
    let f = findLift(s.frames, s.bars);
    if (f && bodyOk && !(f.sure && f.agree && f.hold > .3)) { // zoom in on the likeliest bars and look for a person there
      const c2 = document.createElement('canvas'), g2 = c2.getContext('2d');
      for (const u of closeUps(f, cv.width, cv.height)) {
        const m = Math.min(1.5, 640 / Math.max(u.box.w, u.box.h)); c2.width = Math.round(u.box.w * m); c2.height = Math.round(u.box.h * m);
        for await (const p of framesOf(u.from, Math.min(u.to, u.from + 12), fps)) {
          if (stopRun) throw Error('stopped'); g2.setTransform(m, 0, 0, m, -u.box.x * m, -u.box.y * m); p.draw(g2, cv.width, cv.height);
          addPeople(s.frames.reduce((a, q) => Math.abs(q.t - p.t) < Math.abs(a.t - p.t) ? q : a), bodies(c2, u.box, true)); await new Promise(r => setTimeout(r));
        }
      }
      f = findLift(s.frames, s.bars);
    }
    const tracks = bodyOk ? link(s.frames) : [];
    if (bodyOk && !f?.sure) { // not a plain side view: look for narrow plates beside the hands, then make do with the hands
      say('Trying other angles. Meanwhile, set the weight on the bar.'); s.bars.push(...await narrowBars(s, tracks, async q => { $('prog').value = .7 + .3 * q; await new Promise(r => setTimeout(r)); if (stopRun) throw Error('stopped'); })); f = findLift(s.frames, s.bars);
      if (!f?.sure) { const h = findLift(s.frames, [...s.bars, ...handBars(s.frames)]); if (h?.sure) { f = h; s.bars.push(...handBars(s.frames)); } }
    }
    scan = s; found = f;
    // The body model can take a spotter for a bench presser, so another model checks who is lying down with their hands up.
    if (!picked.lift || S.lift === 'bench') {
      say('Checking who is lifting. Meanwhile, set the weight on the bar.'); await loadFinder(q => { $('prog').value = q; }); const u = f?.bar?.reps?.length && f.lift === 'bench' ? setSpan(f, D) : {from: 0, to: D}, here = () => !stopRun;
      const w = await whoBenches(u.from, u.to, here, {force: f?.lift === 'bench' || S.lift === 'bench' && picked.lift, tell: q => { $('prog').value = q / 100; }}); if (stopRun) throw Error('stopped');
      if (w?.sure && (w.flat || f?.lift === 'bench' || S.lift === 'bench' && picked.lift)) { const firm = await takeBencher(w, false, here); if (stopRun) throw Error('stopped'); found.sure = firm; } else if (f?.lift === 'bench') { found = {...f, sure: false, lifter: null}; unclear = true; }
    }
  } catch (e) { if (e.message !== 'stopped') console.error(e); }
  busy = false; await useFound(); if (found?.sure && !stopRun) return track();
  if (unclear) { mode('setup', 'lifter'); await atStart(); return say('I can’t tell who is on the bench. Tap the person lifting. If they’re hidden here, move the slider first.'); }
  mode('setup'); await atStart(); say(picked.person?.still ? found?.bar ? 'I found you on the bench. If the yellow outline isn’t on the near plate, tap the middle of that plate. Then press Analyze.' : 'I found you on the bench. Now tap the middle of the near plate, then press Analyze.' : !scan ? 'Stopped. Tap the near plate, then press Analyze.' : found ? 'I’m not certain which plate is yours. Tap the middle of the near plate.' : 'I couldn’t find the bar. Tap the middle of the near plate.');
}
// Narrow plates, looked for along the line through these people's hands.
const narrowBars = async (s, tracks, on) => (await followCircles(s.shots, on, (gr, k) => findNarrow(gr, gripsIn(tracks, s.frames[k].t).map(q => ({a: {x: q.a.x / s.k, y: q.a.y / s.k}, b: {x: q.b.x / s.k, y: q.b.y / s.k}, L: q.L / s.k}))))).map(b => toCv(b, s.k));
const toCv = (b, k) => ({...b, r: b.r * k, path: b.path.map(p => ({...p, x: p.x * k, y: p.y * k}))});
// Take the trim, lift and plate position from what was found.
async function useFound(keepPlate) {
  const D = vid.duration, f = found; setup = setup || {x: cv.width / 2, y: cv.height / 2, r: Math.min(cv.width, cv.height) * .15, k: 1, twin: null, src: 'plate', touched: false};
  if (!f?.bar || !f.sure && !picked.plate) return; if (f.lift && !picked.lift && f.lift !== S.lift) { S.lift = f.lift; showSettings(); }
  if (!picked.trim) { const s = setSpan({...f, lift: S.lift}, D); $('t0').value = Math.floor(s.from / D * 1000); $('t1').value = Math.ceil(s.to / D * 1000); }
  if (!keepPlate || !picked.trim) await plateAtStart();
}
// Where the found plate is at the start of the trim, fitted to its rim.
async function plateAtStart() {
  const b = found?.bar; if (!b) return; const t = tOf('t0'), k = cv.width / wc.width; setup = {...setup, src: b.hands ? 'hands' : 'plate', ready: false}; await seek(t); const shot = grab();
  const put = b => { const p = b.ok.reduce((a, q) => Math.abs(q.t - t) < Math.abs(a.t - t) ? q : a), x = p.x + b.cam[p.i].x, y = b.cam[p.i].y - p.y, q = b.hands ? null : findShape(shot, {x: x / k, y: y / k}, {r: b.r / k, k: b.k}); return q && Math.abs(Math.log(q.r * k / b.r)) < .35 ? {x: q.x * k, y: q.y * k, r: q.r * k, k: q.k} : {x, y, r: b.r, k: b.k}; };
  if (setup) Object.assign(setup, put(b), {twin: found.twin && Math.min(b.k, found.twin.k) < .75 ? put(found.twin) : null}); if (setup) { setup.ready = true; $('cr').value = setup.r; }
}
// One tap on the plate is enough to find the lifter, the lift and the set again.
async function fromTap() {
  if (!scan) return; const t = tOf('t0'), k = scan.shots.reduce((a, q, i) => Math.abs(q.t - t) < Math.abs(scan.shots[a].t - t) ? i : a, 0), s = setup;
  const b = toCv(follow(scan.shots, k, {x: s.x / scan.k, y: s.y / scan.k, r: s.r / scan.k, k: s.k, sc: 9}), scan.k), f = withPerson(findLift(scan.frames, [b, ...scan.bars], picked.person, true)); if (!setup) return; picked.path = b.path; // where this plate goes, for when Start moves
  if (!f?.bar) { if (!picked.person && !(found?.hold > .6)) found = null; say('Plate set. Trim to your set if the clip is long, then press Analyze.'); return; }
  found = f; picked.plate = true; await useFound(); drawSetup(); say(`Found ${{squat: 'a squat', bench: 'a bench press', deadlift: 'a deadlift'}[S.lift]}, ${plural(setSpan({...f, lift: S.lift}, vid.duration).reps, 'rep')}. Change the lift if that’s wrong, then press Analyze.`);
}
const tOf = id => vid.duration * $(id).value / 1000;
let guessNo = 0;
async function atStart(force) {
  const no = ++guessNo, was = crowdNo; if (!setup) return; if (force) { setup.touched = picked.mine = false; picked.path = null; } setup.ready = false;
  if ((found?.sure || picked.plate) && !setup.touched) await plateAtStart(); else { await seek(tOf('t0')); if (no !== guessNo || !setup) return; const own = picked.mine && picked.path; if (own?.length) { const t = tOf('t0'), p = own.reduce((a, q) => Math.abs(q.t - t) < Math.abs(a.t - t) ? q : a); if (Math.abs(p.t - t) < .5) { setup.x = p.x; setup.y = p.y; } } else if (!setup.touched) { const k = cv.width / wc.width, p = findPlate(grab()); if (p) Object.assign(setup, {x: p.x * k, y: p.y * k, r: p.r * k, k: 1, twin: null}); $('cr').value = setup.r; } }
  if (no !== guessNo || !setup) return; setup.ready = true; if (tapOn === 'lifter') { if (crowdNo !== was) return; $('tp').value = $('t0').value; return showPeople(); } drawSetup(); say('Tap the near plate if the outline is wrong, or choose Lifter to pick the person, then press Analyze.');
}
let tapOn = 'plate'; $('tapSeg').onclick = e => { const v = e.target.dataset.v; if (!v) return; tapOn = v; cv.classList.toggle('setup', v !== 'lifter'); showVideo(); for (const b of $('tapSeg').children) b.setAttribute('aria-pressed', b.dataset.v === v); tapUi(); if (v === 'lifter') { $('tp').value = picked.person ? picked.person.t / vid.duration * 1000 : $('t0').value; return void showPeople(); } crowdNo++; if (v === 'none') useHands(); else if (v === 'plate' && setup?.src !== 'hands') seek(tOf('t0')).then(() => { if (setup && tapOn === 'plate') { drawSetup(); say('Tap the near plate if the outline is wrong, then press Analyze.'); } }); else if (v === 'plate') { setup.src = 'plate'; if (found?.bar?.hands) found = {...found, bar: null}; atStart(true); } };
function tapUi() { const v = tapOn; $('plateFit').hidden = v !== 'plate'; $('handFit').hidden = v !== 'none'; $('lifterFit').hidden = v !== 'lifter'; $('tapNote').textContent = {plate: 'The yellow outline should sit on the rim. Tap a plate, or drag the two dots to fit an oval or edge-on plate.', lifter: 'Tap the person lifting. The green box is who will be followed. If they’re hidden here, move the slider to a moment where you can see them. It won’t change your trim. On a bench press, pick a moment when they’re lying down and tap the middle of their chest.', none: 'Follows the lifter’s hands, for an empty bar or plates out of the shot. Your height sets the scale.'}[v]; }
// No plate to measure: follow the hands of the lifter already found, or of whoever moves like a lift.
function useHands() {
  if (!setup) return; picked.mine = true; setup.src = 'hands'; setup.twin = null; const f = scan && withPerson(findLift(scan.frames, handBars(scan.frames, picked.person ? [picked.person.track] : undefined), picked.person)); if (f?.bar) { found = f; picked.plate = true; useFound().then(() => setup?.ready && drawSetup()); say(`Following the hands: ${NAME[f.lift].toLowerCase()}, ${plural(setSpan(f, vid.duration).reps, 'rep')}. Check your height, then press Analyze.`); } else { seek(tOf('t0')).then(() => { if (setup && tapOn === 'none') drawSetup(); }); say('Check your height and trim to your set, then press Analyze.'); }
}
let tmr; $('t0').oninput = () => { picked.trim = true; if (+$('t0').value > +$('t1').value - 10) $('t0').value = +$('t1').value - 10; clearTimeout(tmr); tmr = setTimeout(() => atStart(), 160); if (setup && !picked.mine) setup.touched = false; };
$('t1').oninput = () => { picked.trim = true; if (+$('t1').value < +$('t0').value + 10) $('t1').value = +$('t0').value + 10; guessNo++; clearTimeout(tmr); tmr = setTimeout(async () => { await seek(tOf('t1')); if (setup) { g.drawImage(vid, 0, 0, cv.width, cv.height); } }, 120); };
$('t1').onchange = () => { clearTimeout(tmr); tmr = setTimeout(async () => { if (tapOn === 'lifter') return showPeople(); await seek(tOf('t0')); if (setup) { setup.ready = true; drawSetup(); } }, 1200); };
$('cr').oninput = () => { setup.r = +$('cr').value; setup.twin = null; setup.touched = true; drawSetup(); }; $('find').onclick = () => atStart(true);
const at = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * cv.width / b.width, (e.clientY - b.top) * cv.height / b.height, cv.width / b.width]; };
let drag = null;
cv.addEventListener('pointerdown', e => { if (!setup) return; const [x, y, k] = at(e), s = setup; if (!s.ready || tapOn === 'lifter') return; if (tapOn === 'none') return; drag = Math.hypot(x - s.x, y - s.y - s.r) < 24 * k ? {size: true} : Math.hypot(x - s.x - s.r * s.k, y - s.y) < 24 * k ? {wide: true} : Math.hypot(x - s.x, y - s.y) < s.r + 8 * k ? {dx: s.x - x, dy: s.y - y, tap: [x, y, k]} : {dx: 0, dy: 0, tap: [x, y, k]}; cv.setPointerCapture(e.pointerId); move(e); });
const move = e => { if (!drag || !setup) return; const [x, y] = at(e), s = setup; s.touched = picked.mine = true; picked.path = null; if (drag.size) { s.r = Math.max(8, Math.hypot(x - s.x, y - s.y)); $('cr').value = s.r; } else if (drag.wide) s.k = Math.min(1, Math.max(.08, Math.abs(x - s.x) / s.r)); else { s.twin = null; s.x = x + drag.dx; s.y = y + drag.dy; } drawSetup(); };
cv.addEventListener('click', e => { if (setup && tapOn === 'lifter') { const [x, y] = at(e); tapLifter(x, y); } }); // a click, not a press, so a swipe over the video still scrolls
cv.addEventListener('pointermove', move); cv.addEventListener('pointercancel', () => { drag = null; });
cv.addEventListener('pointerup', e => { // a tap on the middle of a plate fits the circle to its rim
  const d = drag; drag = null; if (!d?.tap || !setup) return; const [x, y] = at(e); if (Math.hypot(x - d.tap[0], y - d.tap[1]) > 3 * d.tap[2]) return;
  const k = cv.width / wc.width, p = findShape(grab(), {x: x / k, y: y / k}); if (p) { Object.assign(setup, {x: p.x * k, y: p.y * k, r: p.r * k, k: p.k, twin: null}); $('cr').value = setup.r; drawSetup(); } setTimeout(fromTap, 30);
});
// ---------- someone lying on a bench ----------
const slab = document.createElement('canvas'), sg = slab.getContext('2d');
// How far the camera's view had moved by time t.
const panAt = t => { const F = scan?.frames; if (!F?.length || !F[0].cam) return {x: 0, y: 0}; const k = F.findIndex(f => f.t >= t); if (k < 1) return (k ? F.at(-1) : F[0]).cam; const a = F[k - 1], b = F[k], u = (t - a.t) / (b.t - a.t || 1); return {x: a.cam.x + u * (b.cam.x - a.cam.x), y: a.cam.y + u * (b.cam.y - a.cam.y)}; };
const plateNear = t => { const P = picked.path || found?.bar && !found.bar.hands && found.bar.ok.map(p => ({t: p.t, x: p.x + found.bar.cam[p.i].x, y: found.bar.cam[p.i].y - p.y})), p = P?.length ? P.reduce((a, q) => Math.abs(q.t - t) < Math.abs(a.t - t) ? q : a) : null; return p && Math.abs(p.t - t) < 2 ? p : setup?.touched && setup.src !== 'hands' ? setup : null; };
const whole = () => ({x: 0, y: 0, w: cv.width, h: cv.height}), drawVid = q => q.drawImage(vid, 0, 0, cv.width, cv.height);
// A square part of the picture around a place.
const square = (x, y, side) => { const s = Math.min(side, Math.max(cv.width, cv.height)), w = Math.min(s, cv.width), h = Math.min(s, cv.height); return {x: Math.min(cv.width - w, Math.max(0, x - w / 2)), y: Math.min(cv.height - h, Math.max(0, y - h / 2)), w, h}; };
// Everybody at time t, looked for in each of these parts of the picture.
async function everyone(t, boxes) { await seek(t); const out = []; for (const b of boxes) { out.push(...await findPeople(drawVid, b, .15, b.turn)); await rest(); } return boxes.length > 1 ? oneEach(out) : out; }
const bothWays = b => [b, {...b, turn: 1}, {...b, turn: -1}]; // for someone lying down and half hidden
/* Looks at moments from a to b and works out who is on the bench. Gives what findBencher gives, or null. force: the lift is known
   to be a bench press, otherwise it stops early when nobody is lying down. near: a tap, {t, x, y, maybe, people}, maybe being the
   bodies it could mean: the one that is seen there again at other moments counts. plain: whole pictures only. Close-ups find
   people who are half hidden, but they also make someone bent over a bar look like they're lying under it. */
async function whoBenches(a, b, here, {force, near, tell = () => {}} = {}) {
  const N = near ? 6 : 10, F = [], order = near ? [] : [4, 1, 7, 9, 0, 2, 3, 5, 6, 8]; if (near) for (let i = 0; i < N; i++) order.push(i); const long = Math.max(cv.width, cv.height), at = i => a + (i + .5) * (b - a) / N, done = () => { const G = [...F].sort((p, q) => p.t - q.t); return near ? near.maybe.map(lm => findBencher(G, {t: near.t, lm})).filter(Boolean).sort((p, q) => q.flat - p.flat || q.worth - p.worth || q.share - p.share)[0] || null : findBencher(G); };
  if (near) F.push({t: near.t, people: near.people, cam: panAt(near.t)}); const aim = lm => lm && square((lm[33].x + lm[34].x) / 2, (lm[33].y + lm[34].y) / 2, .6 * long);
  for (const [n, i] of order.entries()) {
    if (!here()) return null; const t = at(i), p = panAt(t), q = near && panAt(near.t); F.push({t, i, cam: p, people: await everyone(t, near && !near.plain ? [square(near.x + p.x - q.x, near.y + p.y - q.y, .6 * long)] : [whole()])}); tell(Math.round(100 * (n + 1) / N));
    if (n === 3 && !force && !F.some(f => f.people.some(lm => lies(lm) && onBench(lm) > .08))) return null;
  }
  let w = done(); if (near ? near.plain || w?.share > .5 && w.worth > .1 : w?.sure) return w;
  let n = 0; // Not clear yet. The lifter may be small or half hidden, so look closer where the bar is, or where somebody seemed to be.
  for (const f of F) { if (!here()) return null; if (near) { if (f.t === near.t) continue; const p = panAt(near.t), b = square(near.x + f.cam.x - p.x, near.y + f.cam.y - p.y, .6 * long); f.people = oneEach([...f.people, ...await everyone(f.t, [whole(), {...b, turn: 1}, {...b, turn: -1}])]); tell(100 * ++n / N); continue; }
    const bar = plateNear(f.t), p = w && panAt(w.t), q = w && w.worth > .03 ? aim(shiftBy(w.lm, f.cam.x - p.x, f.cam.y - p.y)) : null; f.people = oneEach([...f.people, ...await everyone(f.t, bothWays(bar ? square(bar.x, bar.y, .6 * long) : q || square(cv.width / 2, .65 * cv.height, .6 * long)))]); }
  return done();
}
// The part of the picture around someone on a bench, with room for their arms. wide: 1 when they weren't found in the smaller one.
const benchBox = (lm, wide) => { const P = [0, 11, 12, 23, 24, 25, 26].map(i => lm[i]), xs = P.map(p => p.x), ys = P.map(p => p.y), L = Math.hypot(lm[33].x - lm[34].x, lm[33].y - lm[34].y, .6 * (lm[11].x - lm[12].x)); return square((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2 - .4 * L, Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys) + L, 2.4 * L) * [1.25, 1.8][wide]); };
// Makes the one on the bench the lifter, and looks for the bar over them. Gives whether the bar is clear as well. keep: it's already known.
async function takeBencher(w, keep, here) {
  const old = panAt(w.t), still = {lm: w.lm, t: w.t}, far = Math.max(.7, 1.2 * Math.max(0, ...w.seen.slice(1).map((q, i) => q.t - w.seen[i].t))), track = []; if (S.lift !== 'bench') { S.lift = 'bench'; showSettings(); }
  for (const f of scan.frames) { const h = w.seen.reduce((u, q) => Math.abs(q.t - f.t) < Math.abs(u.t - f.t) ? q : u); if (Math.abs(h.t - f.t) > far) continue; const p = panAt(f.t), q = panAt(h.t); track.push({t: f.t, lm: w.lm.map((m, i) => { const arm = i > 12 && i < 23, z = arm ? h.lm[i] : m, o = arm ? q : old; return {x: z.x + p.x - o.x, y: z.y + p.y - o.y, v: z.v}; })}); }
  picked.person = {t: w.t, lm: w.lm, marks: [{t: w.t, lm: w.lm}], track, still}; found = withPerson(found); if (keep) return true;
  const plates = () => findLift(scan.frames, scan.bars.filter(b => !b.hands), picked.person); let f = plates();
  if (!f?.lifter) { scan.bars.push(...await narrowBars(scan, [track], async () => { await rest(); })); if (!here()) return false; f = plates(); }
  found = withPerson(f?.lifter ? f : {...found, bar: null, twin: null, sure: false}); const b = found.bar; picked.plate = !!b; return !!b && !!b.reps?.length && !!found.sure && (b.reps.length > 1 || b.c > .92); // one short look at a round shape is not proof that it's their plate
}

// ---------- picking the lifter ----------
const snap = document.createElement('canvas'); // the frame people are picked on, so a later seek can't swap it
let early = null; // a tap made before the picture was ready
let crowd = null, crowdNo = 0, looking = 0; // crowd: everyone found in the frame on screen, {t, people}
const momentOf = () => vid.duration * $('tp').value / 1000, rest = () => new Promise(r => setTimeout(r, 20));
// Runs fn with the body model set up for single pictures. Gives null if the person has moved on, or the model can't load.
async function withModel(no, fn, many = 5, sure = .3) {
  looking++; $('run').disabled = true;
  try { if (!landmarker) say('Loading the body model…'); await getModel(f => say(`Loading the body model, ${Math.round(f * 100)}%`)); if (no !== crowdNo || !setup) return null; await aim('IMAGE', many, sure); return no !== crowdNo || !setup ? null : await fn(); }
  catch (e) { console.warn(e); if (no === crowdNo && setup) say('The body model didn’t load. Check the connection and try again.', true); return null; } finally { if (!--looking) $('run').disabled = false; }
}
// The same for the people model.
async function withFinder(no, fn) {
  looking++; $('run').disabled = true; try { await loadFinder(f => say(`Loading the people model, ${Math.round(f * 100)}%`)); return no === crowdNo && setup ? await fn() : null; }
  catch (e) { console.warn(e); if (no === crowdNo && setup) say('The people model didn’t load. Check the connection and try again.', true); return null; } finally { if (!--looking) $('run').disabled = false; }
}
const noteDup = (list, more) => { for (const lm of more) if (!list.some(q => sameBody(q, lm))) list.push(lm); return list; };
async function showPeople() {
  const no = ++crowdNo, t = momentOf(); crowd = null; early = null; say('Looking for people…'); await seek(t); if (no !== crowdNo || !setup) return; snap.width = cv.width; snap.height = cv.height; snap.getContext('2d').drawImage(vid, 0, 0, cv.width, cv.height); crowd = {t, people: []}; drawSetup(); await rest();
  if (S.lift === 'bench') { const people = await withFinder(no, () => findPeople(q => q.drawImage(snap, 0, 0, cv.width, cv.height), whole())); if (people) { crowd = {t, people}; drawSetup(); say(people.length ? picked.person ? 'Tap someone else if the green box is on the wrong person, then press Analyze.' : 'Tap the person lifting.' : 'Nobody stands out here. Tap the lifter’s chest and I’ll look closer, or move the slider to another moment.'); } }
  else await withModel(no, async () => {
    wg.drawImage(snap, 0, 0, wc.width, wc.height); const near = scan?.frames.reduce((a, q) => Math.abs(q.t - t) < Math.abs(a.t - t) ? q : a), people = noteDup(bodies(wc, {x: 0, y: 0, w: cv.width, h: cv.height}, true), near && Math.abs(near.t - t) < .07 ? near.people : []), me = lifterAt(t); if (me) noteDup(people, [me]);
    crowd = {t, people}; drawSetup(); const have = picked.person || lifterAt(t); say(people.length ? have ? 'Tap someone else if the green box is on the wrong person, then press Analyze.' : 'Tap the person lifting.' : 'Nobody stands out here. Tap the lifter’s chest and I’ll look closer, or move the slider to another moment.');
  });
  if (no === crowdNo && setup && early) { const [x, y] = early; early = null; await tapLifter(x, y); }
}
async function tapLifter(x, y) {
  if (!crowd) { early = [x, y]; return; } let there = null; if (scan && (S.lift === 'bench' || !picked.lift && !(found?.sure && found.lift && found.lift !== 'bench'))) { there = await tapBencher(x, y); if (!there || !crowd || !setup) return; } let t = crowd.t; const tip = 20 * cv.width / (cv.clientWidth || cv.width); let hit = bodyAt(crowd.people, x, y, .35, tip);
  if (!hit) { // look closer, in smaller and smaller windows around the tap
    const no = ++crowdNo; say('Looking closer…'); await rest(); const c = document.createElement('canvas'), q = c.getContext('2d'), seen = [];
    const ok = await withModel(no, async () => { for (const f of [.7, .45, .28]) { const d = f * Math.max(cv.width, cv.height), w = Math.min(cv.width, d), h = Math.min(cv.height, d), b = {x: Math.min(cv.width - w, Math.max(0, x - w / 2)), y: Math.min(cv.height - h, Math.max(0, y - h / 2)), w, h}, m = 640 / Math.max(w, h); c.width = Math.round(w * m); c.height = Math.round(h * m); q.setTransform(m, 0, 0, m, -b.x * m, -b.y * m); q.drawImage(snap, 0, 0); noteDup(seen, bodies(c, b, true)); hit = bodyAt(seen, x, y, .35, tip); if (hit) break; await rest(); } return true; });
    if (!ok || no !== crowdNo || !setup) return; crowd = {t, people: noteDup(crowd?.people || [], seen)};
    if (!hit) hit = bodyAt(seen, x, y, .8);
    // Hidden at this very moment? Use the nearest one where somebody was seen right there.
    if (!hit && scan) for (const f of scan.frames.filter(f => Math.abs(f.t - t) < 1.5).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))) if (hit = bodyAt(f.people, x, y, .25, tip)) { t = f.t; break; }
  }
  // The body model may answer a tap with somebody else's body. The people model knows who really stands there.
  const own = hit && there?.find(q => Math.hypot(q[33].x - hit[33].x, q[33].y - hit[33].y) < .4 * torso(hit)); if (own && !bodyAt([own], x, y, .5, tip)) hit = null;
  if (!hit) { drawSetup(); return say('I can’t make out a body there. Move the slider to a moment where more of the lifter shows, then tap their chest.', true); }
  // Keep the bar when the user set it, or when it's already this person's.
  const keep = !scan || picked.mine || !!found?.bar && (found.sure || picked.plate) && !!sameBody(lifterAt(t), hit);
  // Tapping the same person at another moment adds to what is known of them, which mends a clip where they were mixed up.
  // If the one tapped now looks less like the earlier tap than whoever was being followed does, this is a change of mind: start over.
  const then = found?.lifter?.length ? found.lifter.reduce((a, q) => Math.abs(q.t - t) < Math.abs(a.t - t) ? q : a).lm.look : null, mark = {t, lm: hit}, marks = [...(picked.person?.marks || []).filter(m => Math.abs(m.t - t) > .5 && (sameBody(lifterAt(t), hit) || unlike(m.lm.look, hit.look) < unlike(m.lm.look, then) - .03)), mark];
  picked.person = {t, lm: hit, marks, track: scan ? followPerson(scan.frames, {marks}) : [mark]}; found = withPerson(found); if (!keep) { picked.plate = false; setup.src = 'plate'; setup.twin = null; found = {...found, bar: null, twin: null, sure: false}; } drawSetup(); await settle(keep);
}
/* A tap when the lift is, or may be, a bench press. Gives null when that settles it, or the person has moved on, and everybody in
   the picture when it isn't a bench press after all. Nobody else is ever followed in place of someone who can't be made out. */
async function tapBencher(x, y) {
  const no = ++crowdNo, t = crowd.t, here = () => no === crowdNo && setup, bench = S.lift === 'bench', long = Math.max(cv.width, cv.height), tip = 20 * cv.width / (cv.clientWidth || cv.width); say('Looking closer…');
  const got = await withFinder(no, async () => {
    const people = await everyone(t, bench ? [whole(), ...bothWays(square(x, y, .6 * long)), ...bothWays(square(x, y, .35 * long))] : [whole()]); if (!here()) return null;
    const hits = people.filter(lm => bodyAt([lm], x, y, .5, tip)).sort((p, q) => onBench(q) - onBench(p) || q.sure - p.sure), maybe = bench ? hits.slice(0, 6) : hits.filter(q => onBench(q) > .05 && lies(q)); if (!maybe.length) return {people}; const a = picked.trim ? tOf('t0') - .5 : Math.max(0, t - 6), b = picked.trim ? tOf('t1') + .5 : Math.min(vid.duration, t + 6);
    return {people, w: await whoBenches(Math.max(0, a), Math.min(vid.duration, b), here, {near: {t, x, y, maybe, people, plain: !bench}, tell: q => say(`Looking closer at them, ${Math.min(99, Math.round(q))}%`)})};
  });
  if (!here() || !got) return null; const {people, w} = got; if (!bench && !(w && w.flat && w.worth > .08 && w.up > -.45)) return people; // someone bent over a bar on the floor looks flat too, but with their hands low
  const back = async s => { await seek(t); if (!here()) return null; crowd = {t, people: people.filter(lm => lm.sure > .4 || lies(lm) && onBench(lm) > .15)}; drawSetup(); say(s, true); return null; };
  if (!w || w.seen.length < 2) return back('I can’t make out the lifter there. Move the slider to a moment when more of them shows, then tap their chest or arm. Or just press Analyze: bar path, speed and RPE work without the body.');
  if (w.worth < .05 && !(w.flat && w.share > .3)) return back('That looks like someone standing by, not the person on the bench. Tap the one lying down with the bar.');
  const keep = picked.mine || !!found?.bar && !found.bar.hands && (found.sure || picked.plate); say('Got them, on the bench. Finding their bar…'); const firm = await takeBencher(w, keep, here); if (!here()) return null;
  crowd = {t, people: []}; if (found.bar && !keep) { await useFound(); if (!here()) return null; }
  if (!firm) {
    tapOn = 'plate'; cv.classList.add('setup'); for (const b of $('tapSeg').children) b.setAttribute('aria-pressed', b.dataset.v === tapOn); tapUi(); await seek(tOf('t0')); if (!setup) return null; setup.ready = true; drawSetup();
    say(found.bar ? 'Got them, on the bench. Now the bar: if the yellow outline isn’t on the near plate, tap the middle of that plate. Then press Analyze.' : 'Got them, on the bench. Now tap the middle of the near plate, then press Analyze.'); return null;
  }
  await seek(t); if (!here()) return null; if (tapOn === 'lifter') drawSetup(); say(`Got them${found.bar?.reps?.length ? `, bench press, ${plural(setSpan({...found, lift: 'bench'}, vid.duration).reps, 'rep')}` : ''}. Press Analyze.`); return null;
}
/* After a tap: watch that person closely through the clip, then work out which bar they hold.
   keep: the bar is already settled. */
async function settle(keep) {
  const no = ++crowdNo, p = picked.person, here = () => no === crowdNo && setup; let bar = keep && !!found.bar;
  const a = keep ? tOf('t0') - 1 : 0, b = keep ? tOf('t1') + 1 : vid.duration, F = scan?.frames.filter(q => q.t >= a && q.t <= b) || [], grow = () => { p.track = followPerson(scan.frames, {marks: p.marks}); found = withPerson(found); };
  if (F.length && (p.track.filter(q => q.t >= a && q.t <= b).length < .7 * F.length || !keep)) await withModel(no, async () => {
    const c = document.createElement('canvas'), q = c.getContext('2d', {willReadFrequently: true}); let n = 0;
    for await (const s of framesOf(Math.max(0, a), Math.min(vid.duration, b), scan.fps)) { if (!here()) return; const box = around(p.track.some(k => Math.abs(k.t - s.t) < .8) ? expect(p.track, s.t) : p.lm, .6), m = Math.min(2, 560 / Math.max(box.w, box.h)); c.width = Math.round(box.w * m); c.height = Math.round(box.h * m); q.setTransform(m, 0, 0, m, -box.x * m, -box.y * m); s.draw(q, cv.width, cv.height); const f = scan.frames.reduce((u, r) => Math.abs(r.t - s.t) < Math.abs(u.t - s.t) ? r : u); const more = bodies(c, box, true); f.all = [...(f.all || f.people), ...more]; addPeople(f, more); if (n++ % 3 === 0) { say(`Got them. Following them through the clip, ${Math.min(99, Math.round(100 * n / F.length))}%`); await rest(); } }
  }, 5, .15);
  if (!here()) return; if (scan) grow();
  if (!keep) {
    say('Got them. Finding their bar…'); await rest(); let f = findLift(scan.frames, scan.bars, p); const ok = f => f?.lifter && f.sure;
    if (!ok(f)) { scan.bars.push(...await narrowBars(scan, [p.track], async q => { say(`Got them. Finding their bar, ${Math.round(q * 100)}%`); await rest(); })); if (!here()) return; f = findLift(scan.frames, scan.bars, p); }
    // Their hands are the fallback, and the better guide when a plate disagrees with them.
    const h = findLift(scan.frames, handBars(scan.frames, [p.track]), p), n = f => f.bar.reps.length; if (!ok(f)) f = h?.lifter && !(f?.lifter && n(f) > n(h)) ? h : f?.lifter ? f : null; else if (h?.lifter && n(h) > n(f) && h.hold > f.hold + .6) f = h;
    if (f) { picked.plate = bar = true; found = withPerson(f); await useFound(); if (!here()) return; }
  }
  if (tapOn === 'lifter') drawSetup();
  const n = bar && found.bar?.reps.length ? `, ${NAME[S.lift].toLowerCase()}, ${plural(setSpan({...found, lift: S.lift}, vid.duration).reps, 'rep')}` : '';
  say(!bar && !keep ? 'Got them, but not their bar. Choose Near plate and tap it, or No plate to follow their hands.' : setup.src === 'hands' ? `Got them${n}. No plate is clear, so the bar will be followed by their hands. Press Analyze.` : `Got them${n}. Press Analyze.`);
}
// Once someone has been tapped, they are the lifter whatever the scan thought.
function withPerson(f) { const p = picked.person; return p ? {lift: null, hold: 0, sure: false, twin: null, bar: null, ...f, lifter: p.track, L: usual(p.track), others: [p.track]} : f; }
$('tp').oninput = () => { clearTimeout(tmr); crowdNo++; tmr = setTimeout(showPeople, 160); };

// ---------- tracking ----------
let stopRun = false, runDone = Promise.resolve(); $('cancel').onclick = () => { stopRun = true; };
$('run').onclick = () => {
  if (!setup) { const lost = !!res && !res.pose; pause(); setup = {...lastSetup, touched: true}; mode('setup', lost ? 'lifter' : null); atStart(); return; } if (looking) return;
  runDone = track();
};
let lastSetup = null;
// The part of the frame the lifter and bar use during the set. Cropping to it keeps most other people out of the picture
// and gives the body model more pixels to work with.
function region(a, b, s) {
  const p = picked.person, k = [...(found?.lifter?.filter(q => q.t > a - .5 && q.t < b + .5) || []), ...(p ? [p] : [])]; if (k.length < (p ? 1 : 4)) return {x: 0, y: 0, w: cv.width, h: cv.height};
  const c = k.map(q => around(q.lm, p && k.length < 8 ? .6 : 0)), x = Math.min(...c.map(q => q.x), s.x), y = Math.min(...c.map(q => q.y)); return {x, y, w: Math.max(...c.map(q => q.x + q.w), s.x) - x, h: Math.max(...c.map(q => q.y + q.h), s.y) - y};
}
// The space around one body, with this many trunk lengths to spare.
const around = (lm, pad) => { const z = cropFor(lm, cv.width, cv.height), e = pad * Math.max(torso(lm), .3 * z.h), x = Math.max(0, z.x - e), y = Math.max(0, z.y - e); return {x, y, w: Math.min(cv.width, z.x + z.w + e) - x, h: Math.min(cv.height, z.y + z.h + e) - y}; };
// Where the bar is when it's followed by the hands.
const handsOf = lm => { const q = lm ? [15, 16].map(j => lm[j]).filter(p => p.v > .3) : []; return q.length ? {x: q.reduce((z, p) => z + p.x, 0) / q.length, y: q.reduce((z, p) => z + p.y, 0) / q.length, c: 1} : null; };
async function track(all) {
  clearTimeout(tmr); guessNo++; const s = lastSetup = {...setup}, a = tOf('t0'), b = tOf('t1'), k = cv.width / wc.width; stopRun = false; busy = true; setup = null; res = null; mode('busy'); $('prog').value = 0;
  const job = {W: cv.width, H: cv.height, plateR: s.twin ? (s.r + s.twin.r) / 2 : s.r, k: s.src === 'hands' ? 1 : s.k, by: s.src === 'hands' ? 'height' : 'plate', frames: [], start: a, end: b}, back = () => { raw = null; busy = false; setup = s; mode('setup'); };
  if (S.lift !== 'bench' && picked.person?.still) picked.person = null; // found as a bencher, but the lift was changed
  let bodyOk = true, unsure = false; // unsure: nobody was tapped and it isn't clear who the lifter is
  try {
    say('Loading the body model…'); 
    try { await getModel(f => { $('prog').value = f; say(`Loading the body model, ${Math.round(f * 100)}%`); }); } catch (e) { console.warn(e); bodyOk = false; if (s.src === 'hands') throw Error('The body model didn’t load, and following the hands needs it. Check the connection, or choose Near plate.'); }
    // On a bench press only someone the people model found lying there is followed. With nobody like that, no body is shown.
    if (S.lift === 'bench' && !picked.person?.still) {
      say('Checking who is on the bench…'); await loadFinder(f => { $('prog').value = f; }); const w = await whoBenches(a, b, () => !stopRun, {force: true, tell: q => { $('prog').value = q / 100; }});
      if (stopRun) { back(); await atStart(); say('Stopped.'); return; } if (w?.sure && scan) await takeBencher(w, true, () => !stopRun); else { bodyOk = false; unsure = true; if (s.src === 'hands') throw Error('I can’t tell who is on the bench. Choose Lifter and tap them, or choose Near plate.'); }
    }
    const lifter = found?.lifter, mine = picked.person, rc = document.createElement('canvas'), rg = rc.getContext('2d'); let R, rs; const look = q => { R = q; rs = Math.min(mine ? 2 : 1, 720 / Math.max(R.w, R.h)); rc.width = Math.round(R.w * rs); rc.height = Math.round(R.h * rs); }; const R0 = region(a, b, s); look(R0);
    // Someone tapped, or with others close by: everyone is looked for in every frame and told apart afterwards. A lone lifter is followed more simply.
    const home = lifter?.length ? usual(lifter) : 1, at = t => lifter?.some(q => Math.abs(q.t - t) < .8) ? expect(lifter, t) : null;
    // A window that moves with the lifter, big enough for them and whoever is holding on to them.
    const spot = (lm, tight) => {
      const P = lm.filter(p => p.v > .4 && p.x > 0 && p.y > 0 && p.x < cv.width && p.y < cv.height), q = P.length > 7 ? P : lm, mid = (lm[33].x + lm[34].x) / 2, top = Math.min(lm[0].y, lm[33].y, lm[34].y), xs = q.map(p => p.x), h = home;
      const x0 = Math.max(0, tight ? mid - .85 * h : Math.min(mid - h, Math.min(...xs) - .2 * h)), x1 = Math.min(cv.width, tight ? mid + .85 * h : Math.max(mid + h, Math.max(...xs) + .2 * h)), y0 = Math.max(0, top - (tight ? .3 : .5) * h), y1 = Math.min(cv.height, Math.max(y0 + (tight ? 1.5 : 2.2) * h, tight ? 0 : Math.max(...q.map(p => p.y)) + .25 * h)); return {x: x0, y: y0, w: Math.max(40, x1 - x0), h: Math.max(40, y1 - y0)};
    };
    const aimAt = z => { R = z; rs = Math.min(2, 512 / Math.max(R.w, R.h)); rc.width = Math.round(R.w * rs); rc.height = Math.round(R.h * rs); }, view = shot => { rg.setTransform(rs, 0, 0, rs, -R.x * rs, -R.y * rs); shot.draw(rg, cv.width, cv.height); };
    const flat = bodyOk && mine?.still, lain = []; // on a bench: looked for where they lie, and nowhere else
    let crew = bodyOk && !flat && !!lifter?.length && (!!mine || hasCompany(scan?.frames || [], lifter, a - .5, b + .5));
    if (bodyOk && !flat && lifter?.length && !crew) { // the quick scan can miss a spotter, so look closer at a few moments
      await aim('IMAGE', 5, .15); const P = [], K = []; say('Checking who else is in the picture…'); await rest();
      for await (const shot of framesOf(a, b, Math.min(3, 15 / (b - a)))) { if (stopRun) break; const me = at(shot.t); if (!me) continue; aimAt(around(me, .5)); view(shot); const people = bodies(rc, R, true); P.push({t: shot.t, people}); K.push({t: shot.t, lm: me}); await rest(); }
      crew = hasCompany(P, K, a - 1, b + 1, 2);
    }
    look(R0);
    const mylook = crew ? typical([...(mine?.marks || []).map(m => m.lm.look), ...lifter.map(q => q.lm.look)]) : null, seen = [], eye = crew ? new CameraTracker() : null;
    let people = !mine && found?.others?.length ? 3 : 1, lostFor = 0; if (flat) await loadFinder(); else if (bodyOk) await (crew ? aim('IMAGE', 5, .15) : aim('VIDEO', people, mine ? .3 : .5));
    raw = job; await seek(a); let tr = null, tr2 = null, off = [0, 0], cam = S.steady ? new CameraTracker() : null, last = -1, body = mine ? {t: mine.t, lm: mine.lm} : null; const N = Math.max(1, Math.floor((b - a) * S.fps)), w0 = performance.now();
    let i = -1, pan = null, vain = 0; const there = (A, me) => A.some(q => Math.hypot(q[33].x - me[33].x, q[33].y - me[33].y) < .3 * home && Math.hypot(q[0].x - me[0].x, q[0].y - me[0].y) < .35 * home);
    for await (const shot of framesOf(a, b, S.fps)) {
      i++; if (stopRun) { back(); await atStart(); say('Stopped.'); return; }
      const t = shot.t; if (t <= last + 1e-4) continue; shot.draw(wg, wc.width, wc.height); const gr = Gray.from(wg.getImageData(0, 0, wc.width, wc.height));
      const steps = last < 0 ? 1 : Math.min(4, (t - last) * S.fps);
      last = t; const f = {vt: t, bar: null, lm: null};
      if (!tr) { tr = new PlateTracker(gr, s.x / k, s.y / k, s.r / k, s.k); if (s.twin) tr2 = new PlateTracker(gr, s.twin.x / k, s.twin.y / k, s.twin.r / k, s.twin.k); }
      if (s.src !== 'hands') {
        const p = tr.step(gr, steps), q = tr2?.step(gr, steps); f.bar = {x: p.x * k, y: p.y * k, c: p.c};
        if (q) { // both ends in view: measure the middle of the bar, and carry on with one end if the other is hidden
          if (p.c && q.c) { off = [(q.x - p.x) / 2, (q.y - p.y) / 2]; f.ends = [{x: p.x * k, y: p.y * k, r: s.r, k: s.k}, {x: q.x * k, y: q.y * k, r: s.twin.r, k: s.twin.k}]; if (p.x > q.x) f.ends.reverse(); }
          const [z, d] = p.c ? [p, 1] : [q, -1]; f.bar = {x: (z.x + d * off[0]) * k, y: (z.y + d * off[1]) * k, c: p.c && q.c ? Math.min(p.c, q.c) : z.c};
        }
      }
      if (eye) { const c = eye.step(gr); pan = {x: c.x * k, y: c.y * k}; }
      if (cam) { const q = f.bar || {x: s.x, y: s.y}, c = cam.step(gr, {x: s.twin ? tr.x : q.x / k, y: s.twin ? tr.y : q.y / k, r: s.r / k}); f.cam = {x: c.x * k, y: c.y * k}; }
      if (flat) { if (i % Math.max(1, Math.round(S.fps / 5)) === 0) { const p = panAt(t), q = panAt(flat.t), want = shiftBy(flat.lm, p.x - q.x, p.y - q.y), look = async (wide, turn) => fits(await findPeople(c => shot.draw(c, cv.width, cv.height), wide < 2 ? benchBox(want, wide) : whole(), .1, turn), want, .45)?.lm, lm = await look(0) || (vain < 4 || vain % 4 === 0) && (await look(0, want[33].x < want[34].x ? 1 : -1) || await look(1) || await look(2)) || null; vain = lm ? 0 : vain + 1; if (lm) { f.lm = lm; lain.push({t, x: p.x, y: p.y, lm, bar: s.src !== 'hands' && f.bar?.c > .6 ? f.bar : null, f}); } } }
      else if (bodyOk && (i % Math.max(1, Math.round(S.fps / (crew ? 10 : 15))) === 0 || s.src === 'hands' && !crew)) {
        // Whoever was tapped is followed by where they are, wherever the bar is. Otherwise being near the bar counts too.
        const gone = body ? Math.abs(t - body.t) : 9, plan = lifter && (!(mine || crew) || lifter.some(q => Math.abs(q.t - t) < .8)) ? expect(lifter, t) : null;
        if (crew && (plan || body)) aimAt(spot(plan || body.lm));
        view(shot); const all = bodies(rc, R, crew);
        if (crew && plan && !there(all, plan) && (vain < 5 || i % 7 === 0)) { aimAt(spot(plan, true)); view(shot); const more = bodies(rc, R, true); all.push(...more); vain = there(more, plan) ? 0 : vain + 1; } // not where they should be: look again, closer
        if (crew) seen.push({t, people: all, cam: pan, bar: s.src !== 'hands' && f.bar?.c > .6 ? f.bar : null, f});
        f.lm = pickLifter(all, {L: found?.L, prev: body && (gone < .4 || mine && !plan) ? body.lm : null, look: mylook, slack: mine ? Math.min(1.4, .75 + .5 * gone) : .75, plan, bar: !mine && f.bar?.c && !s.twin ? f.bar : null, r: s.r});
        if (crew) { if (f.lm) body = {t, lm: f.lm}; } else if (f.lm) { body = {t, lm: f.lm}; if (mine && people > 1 && lostFor) { people = 1; await aim('VIDEO', 1, .3); } lostFor = 0; } else { lostFor++; if (lostFor === 6 && people < 3) { people = 3; await aim('VIDEO', 3, mine ? .3 : .5); } if (mine && lostFor % 8 === 0) look([{x: 0, y: 0, w: cv.width, h: cv.height}, around(body.lm, .5), around(body.lm, 1.2), R0][lostFor / 8 % 4]); } // lost: look again where they last were
      }
      if (s.src === 'hands' && f.lm) f.bar = handsOf(f.lm);
      job.frames.push(f);
      if (i % 3 === 0) { vt = t; shot.draw(g, cv.width, cv.height); overlay(t); if (f.bar) { g.strokeStyle = f.bar.c ? '#ffd23e' : '#ff5f69'; g.lineWidth = 3; g.beginPath(); for (const e of f.ends || [{...f.bar, r: s.src === 'hands' ? 14 : s.r, k: s.src === 'hands' || s.twin ? 1 : s.k}]) { g.moveTo(e.x + e.r * e.k, e.y); g.ellipse(e.x, e.y, e.r * e.k, e.r, 0, 0, 7); } g.stroke(); }
        $('prog').value = i / N; const left = (performance.now() - w0) / (i + 1) * (N - i) / 1000; say(i < 15 ? 'Tracking the bar and body…' : `Tracking the bar and body, about ${left < 60 ? Math.ceil(left) + ' s' : Math.ceil(left / 60) + ' min'} left. Keep this tab open.`); await new Promise(r => setTimeout(r)); }
    }
    await seek(last); if (flat) { const V = picked.mine || found?.sure ? lain.filter(q => q.bar) : []; if (V.length > 4 && 2 * V.filter(q => wrongEnd(q.lm, q.bar)).length > V.length) for (const q of lain) q.lm = otherEnd(q.lm);
      const clean = settleBody(lain), gaps = new Map(job.frames.filter(f => !f.lm).map(f => [f.vt, f])); clean.forEach((q, n) => { lain[n].f.lm = q.lm; }); for (const q of bridge(clean.map((q, n) => ({...q, x: lain[n].x, y: lain[n].y})), [...gaps.keys()].map(t => ({t, ...panAt(t)})))) gaps.get(q.t).lm = q.lm; }
    if (crew && seen.length) { // the whole set is known now: settle who is who
      say('Telling the lifter from the people around them…'); await rest(); const inSet = lifter.filter(m => m.t > seen[0].t - .2 && m.t < last + .2), L = (inSet.length ? inSet : [...lifter]).sort((p, q) => unlike(p.lm.look, mylook) - unlike(q.lm.look, mylook));
      // The tap may be outside the set. The quick scan links that moment to the set.
      const own = mine?.marks || [], t0 = Math.min(...own.map(m => m.t)) - .3, t1 = Math.max(...own.map(m => m.t)) + .3, F = scan?.frames || [], shift = (i, c) => ({x: F[i].cam.x - c.x, y: F[i].cam.y - c.y});
      const closest = t => F.reduce((m, q, i) => Math.abs(q.t - t) < Math.abs(F[m].t - t) ? i : m, 0), d = F[0]?.cam ? shift(closest(seen[0].t), seen[0].cam) : {x: 0, y: 0}, e = F[0]?.cam ? shift(closest(last), seen.at(-1).cam) : d;
      const ctx = (lo, hi, o) => F.filter(q => q.t > lo && q.t < hi).map(q => ({t: q.t, people: q.all || q.people, cam: {x: q.cam.x - o.x, y: q.cam.y - o.y}})), before = ctx(t0, seen[0].t - .05, d);
      const after = ctx(last + .05, t1, e), sort = () => followOne([...before, ...seen, ...after], own.length ? own : L.slice(0, 1)).slice(before.length, before.length + seen.length); let who = sort();
      if (who.filter(Boolean).length < .6 * seen.length) { // badly hidden, by the plate say: see what steady tracking from frame to frame makes of them
        await aim('VIDEO', 1, .3); look(R0); const byTime = new Map(seen.map(q => [q.t, q])), all = new Map(job.frames.map(f => [f.vt, f])); let n = -1, miss = 0, near = seen[0], kept = mine || {t: L[0].t, lm: L[0].lm};
        for await (const shot of framesOf(a, b, S.fps)) {
          n++; if (stopRun) break; if (n % Math.max(1, Math.round(S.fps / 15)) || !all.has(shot.t)) continue; view(shot); const gone = Math.abs(shot.t - kept.t), plan = at(shot.t), lm = pickLifter(bodies(rc, R, false, true), {L: found?.L, prev: gone < .4 || !plan ? kept.lm : null, slack: Math.min(1.4, .75 + .5 * gone), plan, bar: null, r: s.r}); near = byTime.get(shot.t) || near;
          if (lm) { miss = 0; kept = {t: shot.t, lm}; if (byTime.has(shot.t)) { near.people.push(lm); near.solo = lm; } else seen.push({t: shot.t, solo: lm, people: [lm], cam: near.cam, bar: near.bar, f: all.get(shot.t)}); } else if (++miss % 8 === 0) look([{x: 0, y: 0, w: cv.width, h: cv.height}, around(kept.lm, .5), around(kept.lm, 1.2), R0][(miss / 8 - 1) % 4]);
          if (n % 6 === 0) { $('prog').value = n / N; say('The lifter is often hidden here. Taking a second look…'); await rest(); }
        }
        if (stopRun) { back(); await atStart(); say('Stopped.'); return; }
        seen.sort((p, q) => p.t - q.t); who = sort();
        if (!hasCompany(scan?.frames || [], lifter, a - .5, b + .5, 3, .2)) who = seen.map((q, n) => q.solo || who[n]); // nobody to mix them up with
      }
      const ok = seen.filter((q, n) => who[n]), put = steady(ok.map(q => ({t: q.t, lm: who[seen.indexOf(q)]})));
      for (const q of seen) q.f.lm = null; ok.forEach((q, n) => { q.f.lm = put[n].lm; });
    }
    fillBodies(job.frames); if ((crew || flat) && s.src === 'hands') for (const f of job.frames) f.bar = handsOf(f.lm); const saw = job.frames.filter(f => f.lm).length / Math.max(1, job.frames.length); busy = false; rep = 0; pair = null; recompute();
    if (res.error) {
      const m = res.error; back(); await atStart();
      // The set was marked out from a quick look at the hands. Before giving up, try all of the clip.
      if (s.src === 'hands' && !picked.trim && !all && vid.duration < 60 && (a > 1 || b < vid.duration - 1)) { $('t0').value = 0; $('t1').value = 1000; return track(true); }
      say(m, true); return;
    }
    mode('results'); say(bodyOk || unsure ? `Done: ${NAME[S.lift].toLowerCase()}, ${plural(res.reps.length, 'rep')} at ${S.load} ${S.unit}. Change the weight below if that isn’t right.${unsure ? ' I couldn’t tell who is on the bench, so no body is shown. Choose Fix the tracking, then Lifter, and tap your chest while you’re lying down.' : saw >= .7 ? '' : saw ? ` The lifter’s body was only visible for ${Math.round(saw * 100)}% of the set, so angles are missing in places.` : ' The lifter’s body wasn’t found. Choose Fix the tracking, then tap them.'}` : 'Done, but the body model didn’t load, so there is no body position analysis.', !bodyOk && !unsure);
    await pick(0, false); await autosave();
  } catch (e) { console.error(e); back(); await atStart(); say(e.message || 'Tracking stopped with an error.', true); }
}

// ---------- results ----------
const inKg = v => S.unit === 'kg' ? v : v * KG, round = v => { const q = S.unit === 'kg' ? 2.5 : 5; return Math.round(v / q) * q; }, wt = v => round(v) + ' ' + S.unit;
const opts = () => { const past = sets.filter(q => q.id !== cur), c = calibrate(past, S.lift); return {lift: S.lift, load: S.load, slow: S.slow, plateM: S.plateMm / 1000, v1: c?.v1, perRep: c?.perRep, rpe: parseFloat($('myRpe').value) || null, cal: c, one: (profile(past, S.lift, c?.v1 ?? LIFTS[S.lift].v1)?.one ?? 0) / (S.unit === 'kg' ? 1 : KG), paused: S.paused, count: S.count, heightM: S.height / 100, scaleBy: raw?.scaleBy || 'plate'}; };
function recompute() {
  if (!raw || setup || busy) return; res = analyze(raw, opts());
  if (res.error) { say(res.error, true); $('results').hidden = pc.hidden = $('export').hidden = true; paint(); return; }
  for (const r of res.reps) { r.checks = checks(res, r, opts()); r.score = gradable(r.checks) ? score(r.checks) : null; }
  if (!pair || pair.some(k => k >= res.reps.length)) { const q = ranked(); pair = q.length > 1 ? [q.at(-1), q[0]] : null; }
  if (isSample) say('Simulated sample set. Choose New video to replace it.'); else if ($('status').className === 'bad') say('');
  $('results').hidden = pc.hidden = $('export').hidden = false; rep = Math.min(rep, res.reps.length - 1); stillKey = ''; render(); paint();
}
async function pick(i, replay = true) { rep = i; const r = res.reps[i], a = vtOf(Math.max(0, startOf(r, S.lift, res.fs) - Math.round(res.fs * .2))); replay ? play(a, vtOf(Math.min(res.n - 1, r.e + Math.round(res.fs * .3)))) : await go(vtOf(r.iLow)); render(); }
const jump = i => { go(vtOf(i)); cv.scrollIntoView({block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'}); };
$('tabs').onclick = e => { const v = e.target.dataset.v; if (v) { tab = v; render(); paint(); } };

const easy = M => M.rough && !$('myRpe').value;
function render() {
  const R = res.reps, o = opts(), r = R[rep];
  for (const b of $('tabs').children) b.setAttribute('aria-selected', b.dataset.v === tab); for (const p of document.querySelectorAll('[data-p]')) p.hidden = p.dataset.p !== tab;
  const w = [...res.warn]; if (!res.pose) w.push('The lifter’s body wasn’t found, so only the bar is measured. Press Fix the tracking, choose Lifter and tap them.');
  if (res.pose?.skew) w.push(`At this scale the lifter would be about ${fmt(res.pose.height, 1)} m tall. Either the circle or plate diameter is off, which would make every speed wrong, or the phone is very close to the plate. Bar-to-foot distance is left out.`);
  const byHeight = raw.by === 'height' || raw.scaleBy === 'height';
  $('warn').className = w.length ? 'warn' : ''; $('warn').replaceChildren(...w.map(t => el('p', {text: t})), ...(res.pose?.skew || raw.scaleBy === 'height' ? [el('button', {text: raw.scaleBy === 'height' ? 'Scale from the plate' : 'Scale from my height instead', onclick: () => { raw.scaleBy = raw.scaleBy === 'height' ? null : 'height'; recompute(); saveSoon(); }})] : []), ...(byHeight ? [el('label', {class: 'f'}, 'Your height, cm', el('input', {type: 'number', id: 'heightNow', inputmode: 'numeric', min: 120, max: 230, value: S.height, onchange: e => { const v = +e.target.value; if (v >= 120 && v <= 230) { S.height = v; $('height').value = v; changed(); } }}))] : []));
  ({score: scoreTab, reps: repsTab, compare: compareTab, maxes: maxTab, details})[tab](R, r, o);
}
function scoreTab(R, r) {
  const graded = R.filter(q => q.score != null), names = R[0].checks.filter(c => c.state !== 'info').map(c => c.name);
  $('scoreHead').textContent = graded.length ? (graded.length === 1 ? `This rep scored ${graded[0].score}` : `Your set averaged ${Math.round(graded.reduce((s, q) => s + q.score, 0) / graded.length)} out of 100`) : 'Not enough to score';
  const get = (q, n) => q.checks.find(c => c.name === n), pts = n => R.reduce((s, q) => s + ({good: 1, close: .5}[get(q, n)?.state] || 0), 0), all = names.filter(n => R.every(q => get(q, n)?.state === 'good')), worst = names.filter(n => pts(n) < R.length).sort((a, b) => pts(a) - pts(b))[0];
  const bad = worst && R.map(q => get(q, worst)).filter(Boolean).sort((a, b) => ({fix: 0, close: 1, good: 2}[a.state] - {fix: 0, close: 1, good: 2}[b.state]))[0], where = worst && R.filter(q => get(q, worst)?.state !== 'good').map(q => q.n);
  $('advice').replaceChildren(el('div', {class: 'strong'}, ...(graded.length ? [] : [el('p', {style: 'display:block', text: 'Scoring needs at least four checks, and most of them need the lifter filmed from the side with the whole body in view.'})]), ...all.slice(0, 2).map(n => el('p', {}, mark('good'), `${n} on every rep`)),
    bad ? el('div', {class: 'fixbar ' + bad.state, text: bad.tip + (R.length > 1 ? ` (${where.length === R.length ? 'every rep' : 'rep ' + where.join(', ')})` : '')}) : graded.length ? el('div', {class: 'fixbar good', text: 'Nothing to fix. Repeat it next time.'}) : ''));
  $('grid').replaceChildren(el('thead', {}, el('tr', {}, el('th', {text: 'Check'}), ...R.map(q => el('th', {text: 'R' + q.n})))), el('tbody', {}, ...names.map(n => el('tr', {}, el('td', {text: n}), ...R.map((q, k) => { const c = get(q, n); return el('td', {}, c ? el('button', {'aria-label': `${n}, rep ${q.n}: ${c.value}, ${WORD[c.state]}`, onclick: () => { rep = k; jump(c.i); render(); $('gridNote').textContent = `Rep ${q.n}, ${n.toLowerCase()}: ${c.value}. ${c.note}`; }}, mark(c.state)) : '–'); })))), el('tfoot', {}, el('tr', {}, el('td', {text: 'Score'}), ...R.map(q => el('td', {text: q.score ?? '–'})))));
  $('gridNote').textContent = 'Green passes, orange is borderline and pink needs work.';
  $('repSeg').replaceChildren(...R.map((q, k) => el('button', {text: R.length > 5 ? q.n : 'Rep ' + q.n, 'aria-label': 'Rep ' + q.n, 'aria-pressed': k === rep, onclick: () => pick(k, false)}))); $('repSeg').hidden = R.length < 2;
  $('pauseCard').hidden = !S.paused; if (S.paused) pauseRows(R); stills();
}
const WORD = {good: 'pass', close: 'borderline', fix: 'needs work'}, mark = s => el('span', {class: 'mk ' + s, 'aria-hidden': 'true', text: {good: '✓', close: '~', fix: '✕'}[s]});
// Top, halfway and bottom of the chosen rep, cropped to the lifter.
let stillKey = '', stillNo = 0, stillTmr, stilling = false; // stilling: the video is showing another moment for a while
async function stills() {
  const key = rep + S.lift + raw.start; if (key === stillKey || busy || setup || playing || exporting) return; stillKey = key; const no = ++stillNo, r = res.reps[rep], dead = S.lift === 'deadlift', a = r.d0 ?? r.s;
  const pts = (dead ? [['Floor', r.s], ['Halfway', indexAt(res, r, 1.5)], ['Top', r.e]] : [['Top', a], ['Halfway', indexAt(res, r, .5)], ['Bottom', r.iLow]]), figs = pts.map(([n]) => { const c = el('canvas', {width: 300, height: 400}); return {c, f: el('figure', {}, c, el('figcaption', {text: n}))}; });
  $('stills').replaceChildren(...figs.map(q => q.f));
  const xs = [], ys = []; for (let i = a; i <= r.e; i += 4) { const f = raw.frames[near(vtOf(i))]; if (f.lm) for (const p of f.lm) if (p.v > .35) { xs.push(p.x); ys.push(p.y); } if (f.bar) { xs.push(f.bar.x - raw.plateR, f.bar.x + raw.plateR); ys.push(f.bar.y - raw.plateR, f.bar.y + raw.plateR); } }
  let x0 = Math.max(0, Math.min(...xs) - 20), x1 = Math.min(cv.width, Math.max(...xs) + 20), y0 = Math.max(0, Math.min(...ys) - 20), y1 = Math.min(cv.height, Math.max(...ys) + 20); const w = Math.max(x1 - x0, (y1 - y0) * .75), h = w / .75, X = (x0 + x1 - w) / 2, Y = (y0 + y1 - h) / 2, back = vt, full = el('canvas', {width: cv.width, height: cv.height}), fg = full.getContext('2d');
  stilling = !raw.sample && !raw.bare;
  for (const [k, [, i]] of pts.entries()) { const t = vtOf(i); if (!raw.sample) await seek(t); if (no !== stillNo || playing || busy || setup || !raw || exporting) { if (no === stillNo) { stillKey = ''; stilling = false; } return; } onto(fg, () => { backdrop(); overlay(t); }); const c = figs[k].c.getContext('2d'); c.fillStyle = '#100f15'; c.fillRect(0, 0, 300, 400); c.drawImage(full, X, Y, w, h, 0, 0, 300, 400); }
  if (!raw.sample) { await seek(back); if (no !== stillNo) return; stilling = false; if (!playing && raw && !setup && !busy) paint(); }
}
function repsTab(R) {
  const P = res.pose?.across || noArms() ? null : res.pose, J = S.lift === 'bench' ? 'elbow' : 'knee', Jn = J[0].toUpperCase() + J.slice(1), low = R[0], last = R.at(-1), drop = Math.round((1 - last.mcv / low.mcv) * 100), sec = v => v == null ? '–' : fmt(v, 1) + ' s';
  $('slow-head').textContent = R.length < 2 ? `${fmt(last.mcv)} m/s on the way up` : drop >= 5 ? `You slowed down ${drop}% by the last rep` : drop <= -5 ? `You sped up ${-drop}% by the last rep` : 'Your speed held steady';
  const cols = [['Speed', q => fmt(q.mcv) + ' m/s'], ['Peak', q => fmt(q.pcv) + ' m/s'], ['Reps left', q => q.rir > 5 ? '5+' : Math.round(q.rir)], ...(S.lift === 'deadlift' ? [] : [['Down', q => sec(q.tDown)]]), ...(S.paused ? [['Pause', q => sec(heldFor(q, S.lift))]] : []), ['Up', q => sec(q.tUp)], ['Travel', q => Math.round(q.rom * 100) + ' cm'], ...(P ? [[Jn, q => Math.round(P[J][S.lift === 'deadlift' ? q.s : q.iLow]) + '°'], ...(S.lift === 'bench' ? [] : [['Back lean', q => Math.round(P.lean[S.lift === 'deadlift' ? q.s : q.iLow]) + '°']])] : [])];
  $('reps').replaceChildren(el('thead', {}, el('tr', {}, ...['Rep', ...cols.map(c => c[0])].map(h => el('th', {text: h})))), el('tbody', {}, ...R.map((q, i) => el('tr', {'aria-selected': i === rep}, el('td', {}, el('button', {text: '▶ ' + q.n, 'aria-label': 'Replay rep ' + q.n, onclick: () => { pick(i); cv.scrollIntoView({block: 'nearest'}); }})), ...cols.map(c => el('td', {text: c[1](q)}))))));
  speedChart(); pathChart(); $('angHead').textContent = Jn + ' angle'; $('angNone').textContent = P ? '' : noArms() ? 'The arms couldn’t be told apart from what’s behind them, so there are no elbow angles for this set.' : 'Film from the side to measure joint angles.'; $('angles').style.display = P ? '' : 'none';
  if (P) timeChart('angles', [{name: J, v: P[J], c: 'var(--up)'}], {min: 30, max: 190, deg: true, dots: R.map(q => S.lift === 'deadlift' ? q.s : q.iLow)});
}
function compareTab(R) {
  const P = res.pose, box = $('cmp'); if (!pair || !P || P.across || noArms()) { $('cmpHead').textContent = 'Compare two reps'; box.replaceChildren(el('p', {class: 'note', text: !pair ? 'This needs a set with at least two reps.' : noArms() ? 'On bench this compares the arms, and they weren’t clear enough in this video.' : 'This needs a side view with the lifter’s body in the shot.'})); return; }
  const [a, b] = pair.map(k => R[k]), G = biggestGap(res, a, b, S.lift), J = S.lift === 'bench' ? 'elbow' : 'knee', sel = (k, id) => { const s = el('select', {id}, ...R.map((q, i) => el('option', {value: i, text: `Rep ${q.n}${q.score == null ? '' : ', score ' + q.score}`}))); s.value = pair[k]; s.onchange = () => { pair[k] = +s.value; if (pair[0] === pair[1]) pair[1 - k] = pair[k] ? 0 : 1; render(); paint(); }; return s; };
  const part = {hip: 'Hips', knee: 'Knees', shoulder: 'Shoulders', elbow: 'Elbow', wrist: 'Hands'}, c = G && Math.round(G.d * 100), when = G && (G.u < .97 ? `${Math.round(G.u * 100)}% of the way down` : G.u > 1.03 ? `${Math.round((G.u - 1) * 100)}% of the way up` : S.lift === 'deadlift' ? 'off the floor' : 'at the bottom');
  const dir = G && [Math.abs(G.dy) > .01 ? `${Math.round(Math.abs(G.dy) * 100)} cm ${G.dy > 0 ? 'higher' : 'lower'}` : '', Math.abs(G.dx) > .01 ? `${Math.round(Math.abs(G.dx) * 100)} cm further ${G.dx > 0 ? (S.lift === 'bench' ? 'toward the head' : 'forward') : (S.lift === 'bench' ? 'toward the feet' : 'back')}` : ''].filter(Boolean).join(' and ');
  $('cmpHead').textContent = c < 3 ? 'These reps match closely' : `Biggest gap: ${part[G.k].toLowerCase()}, ${c} cm`;
  const key = (col, t) => { const i = el('i'); i.style.background = col; return el('span', {}, i, t); }, ang = (q, i) => `${J} ${Math.round(P[J][i])}°`;
  box.replaceChildren(el('div', {class: 'figs', style: 'margin:10px 0'}, el('label', {class: 'f'}, 'Rep on the video', sel(0, 'cmpA')), el('label', {class: 'f'}, 'White ghost', sel(1, 'cmpB'))), el('div', {class: 'key'}, key('var(--good)', `Rep ${a.n}, ${ang(a, G.i)}`), key('#fff', `Rep ${b.n}, ${ang(b, G.j)}`), key('#ff3b3b', 'Biggest gap')),
    el('div', {class: 'stack'}, el('p', {text: `Same moment in both reps, ${when}, lined up at the ${{squat: 'ankle', bench: 'shoulder', deadlift: 'bar'}[S.lift]}.`}), el('p', {text: dir ? `On rep ${a.n} the ${part[G.k].toLowerCase()} sit ${dir} than on rep ${b.n}.`.replace('the elbow sit', 'the elbow sits') : `There is no real difference in position between rep ${a.n} and rep ${b.n}.`}), el('p', {text: `Rep ${a.n} moved at ${fmt(a.mcv)} m/s and rep ${b.n} at ${fmt(b.mcv)} m/s.`}), el('button', {class: 'go', text: 'See it on the video', onclick: () => { $('showGhost').checked = true; rep = pair[0]; jump(G.i); }})));
}
function maxTab(R, r, o) {
  const M = res.maxes, last = res.last, rpe = o.rpe ?? last.rpe, rir = Math.max(0, 10 - rpe), low = rpe <= 5, fig = (k, v, u, s) => el('div', {}, el('div', {text: k}), el('div', {class: 'big'}, v, el('small', {text: u ? ' ' + u : ''})), el('div', {class: 's', text: s}));
  const lo = Math.max(0, Math.round(last.rir - last.sd)), hi = Math.round(last.rir + last.sd), left = o.rpe ? rir : Math.round(last.rir), v1 = o.v1 ?? LIFTS[S.lift].v1;
  $('effort').textContent = `${S.load} ${S.unit} for ${R.length}, ` + (left > 5 ? 'more than five left' : left < .5 ? 'nothing left' : `about ${left} left`);
  $('nums').replaceChildren(fig('Estimated 1RM', String(round(M.one)), S.unit, easy(M) ? `likely ${round(M.low)} or more` : `likely ${round(M.low)} to ${round(M.high)}`), fig('Reps in reserve', left > 5 ? '5+' : String(left), '', o.rpe ? `speed suggests ${Math.round(last.rir)}` : `likely ${lo} to ${hi}, RPE ${low ? '5 or less' : rpe}`));
  $('why').replaceChildren(el('p', {class: 'note', text: `Your last rep moved at ${fmt(last.mcv)} m/s. ${o.cal ? 'From your own sets, your' : 'A powerlifter’s'} true max usually moves at about ${fmt(v1)} m/s. Each clue below is weighed by how well it tends to predict.`}), ...last.clues.map(c => el('p', {}, el('strong', {text: c.rir > 5 ? '5+ left' : `${Math.round(c.rir)} left`}), ` from ${c.name}`)));
  if (M.rough && !o.rpe) $('nums').append(el('p', {class: 'note', style: 'grid-column:1/-1', text: 'This set was well short of failure, so these are rough. A set taken to three reps in reserve or fewer gives a better estimate.'}));
  maxRows(M);
}
const win = () => { const R = res.reps; return [Math.max(0, Math.min(...R.map(q => q.d0 ?? q.s)) - Math.round(res.fs * .6)), Math.min(res.n - 1, R.at(-1).e + Math.round(res.fs * .6))]; };
function timeChart(id, series, o) {
  const s = $(id), W = s.clientWidth || 600, H = +s.getAttribute('height'), l = 42, r = 8, t = 12, b = 26, [i0, i1] = win(); s.replaceChildren();
  const X = i => l + (i - i0) / (i1 - i0) * (W - l - r), Y = v => t + (o.max - v) / (o.max - o.min) * (H - t - b);
  for (const q of res.reps) { const box = (a, c, fill, op) => sv(s, 'rect', {x: X(a), y: t, width: Math.max(0, X(c) - X(a)), height: H - t - b, fill, opacity: op}); box(q.s, q.e, 'var(--up)', .1); if (S.paused) { if (q.pause > 0 && S.lift !== 'deadlift') box(q.d1, q.s, 'var(--dim)', .2); for (const h of q.holds) box(h.i0, h.i1, 'var(--dim)', .2); } sv(s, 'text', {x: X((q.s + q.e) / 2), y: t + 12, 'text-anchor': 'middle'}, W / res.reps.length > 90 ? 'Rep ' + q.n : q.n); }
  for (const v of nice(o.min, o.max, o.deg ? 4 : 7)) { sv(s, 'line', {x1: l, x2: W - r, y1: Y(v), y2: Y(v), stroke: 'var(--line)', 'stroke-width': v === 0 ? 1.5 : 1}); sv(s, 'text', {x: l - 7, y: Y(v) + 4, 'text-anchor': 'end'}, v + (o.deg ? '°' : '')); }
  const T = i => i / res.fs; for (const v of nice(0, (i1 - i0) / res.fs, Math.max(3, W / 110))) sv(s, 'text', {x: X(i0 + v * res.fs), y: H - 6, 'text-anchor': 'middle'}, v + ' s');
  for (const q of series) { let d = ''; for (let i = i0; i <= i1; i++) d += (i > i0 ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(Math.max(o.min, Math.min(o.max, q.v[i]))).toFixed(1); sv(s, 'path', {d, fill: 'none', stroke: q.c, 'stroke-width': 2, 'stroke-linejoin': 'round'}); }
  for (const i of o.dots || []) { const q = series[0].v[i]; sv(s, 'circle', {cx: X(i), cy: Y(q), r: 5, fill: '#fff'}); sv(s, 'text', {x: X(i), y: Y(q) + 20, 'text-anchor': 'middle'}, Math.round(q) + '°').style.fill = '#fff'; }
  const hl = sv(s, 'line', {class: 'head-line', y1: t, y2: H - b, stroke: 'var(--ink)', 'stroke-width': 1.5}); hl._x = tt => { const i = (tt - res.t0) * res.fs; return i < i0 || i > i1 ? null : X(i); };
  const cr = sv(s, 'line', {y1: t, y2: H - b, stroke: 'var(--dim)', visibility: 'hidden'}), hit = sv(s, 'rect', {x: l, y: 0, width: W - l - r, height: H, fill: 'transparent', class: 'hit'});
  const ix = e => Math.round(i0 + Math.min(1, Math.max(0, (e.clientX - s.getBoundingClientRect().left - l) / (W - l - r))) * (i1 - i0));
  hit.addEventListener('pointermove', e => { const i = ix(e); cr.setAttribute('visibility', 'visible'); cr.setAttribute('x1', X(i)); cr.setAttribute('x2', X(i)); showTip(e, series.map(q => `${o.deg ? Math.round(q.v[i]) + '°' : fmt(q.v[i]) + ' m/s'}  ${q.name}`).join('\n') + `\n${fmt(T(i - i0), 1)} s`); });
  hit.addEventListener('pointerleave', () => { cr.setAttribute('visibility', 'hidden'); hideTip(); }); hit.addEventListener('click', e => jump(ix(e)));
}
function speedChart() { const [a, b] = win(); let lo = 0, hi = 0; for (let i = a; i <= b; i++) { lo = Math.min(lo, res.v[i]); hi = Math.max(hi, res.v[i]); } timeChart('speed', [{name: 'bar speed, up is positive', v: res.v, c: 'var(--up)'}], {min: lo * 1.08, max: hi * 1.18}); }
function pathChart() {
  const fb = res.pose?.across ? ['to one side', 'to one side'] : S.lift === 'bench' ? ['toward the head', 'toward the feet'] : ['forward', 'back'];
  const s = $('path'), W = s.clientWidth || 500, H = 340, R = res.reps, n = R.length, show = R.slice(Math.max(0, Math.min(rep - 2, n - Math.floor(W / 78)))).slice(0, Math.max(1, Math.floor(W / 78))), cw = W / show.length; s.replaceChildren();
  const rom = Math.max(...R.map(q => q.rom)), dir = res.pose?.face || 1; let wide = 0;
  for (const q of show) for (let i = q.d0 ?? q.s; i <= q.e; i++) wide = Math.max(wide, Math.abs(res.x[i] - res.x[q.s]));
  const k = Math.min((H - 64) / rom, (cw - 14) / 2 / Math.max(.05, wide)); // one scale both ways
  for (const [j, q] of show.entries()) {
    const cx = cw * (j + .5), base = H - 40, P = i => `${(cx + (res.x[i] - res.x[q.s]) * k).toFixed(1)} ${(base - (res.y[i] - res.y[q.s]) * k).toFixed(1)}`, path = (a, b, c) => { if (a == null) return; let d = ''; for (let i = a; i <= b; i++) d += (i > a ? 'L' : 'M') + P(i); sv(s, 'path', {d, fill: 'none', stroke: c, 'stroke-width': q.n - 1 === rep ? 3 : 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round'}); };
    if (q.n - 1 === rep) sv(s, 'rect', {x: cx - cw / 2 + 2, y: 0, width: cw - 4, height: H, fill: 'var(--wash)', rx: 4});
    sv(s, 'line', {x1: cx, x2: cx, y1: base - rom * k, y2: base, stroke: 'var(--dim)', 'stroke-width': 1.5, 'stroke-dasharray': '6 4', opacity: .6});
    path(q.d0, q.s, 'var(--down)'); path(q.s, q.e, 'var(--up)');
    if (q.stick) { const [a, b] = P(q.stick.i).split(' '); sv(s, 'circle', {cx: a, cy: b, r: 5, fill: 'var(--ink)', stroke: 'var(--bg)', 'stroke-width': 2}); }
    sv(s, 'text', {x: cx, y: H - 16, 'text-anchor': 'middle'}, (cw > 70 ? 'Rep ' : '') + q.n);
    const h = sv(s, 'rect', {x: cx - cw / 2, y: 0, width: cw, height: H, fill: 'transparent', class: 'hit'}); h.onclick = () => pick(q.n - 1, false);
    h.addEventListener('pointermove', e => showTip(e, `Rep ${q.n}\n${fmt(q.xRange * 100, 1)} cm side-to-side range\nfinishes ${fmt(Math.abs(q.xNet) * 100, 1)} cm ${fb[q.xNet >= 0 ? 0 : 1]}` + (q.stick ? `\nslowest at ${Math.round(q.stick.height * 100)}% of the way up, ${fmt(q.stick.v)} m/s` : ''))); h.addEventListener('pointerleave', hideTip);
  }
  const q = R[rep];
  $('pathNote').textContent = `Rep ${q.n}: the bar moves within ${fmt(q.xRange * 100, 1)} cm ${res.pose?.across ? 'side to side' : 'front to back'} and finishes ${fmt(Math.abs(q.xNet) * 100, 1)} cm ${q.xNet >= 0 ? fb[0] : fb[1]} of where the drive began.` + (q.stick ? ` The dot marks the sticking point, ${Math.round(q.stick.height * 100)}% of the way up at ${fmt(q.stick.v)} m/s.` : ' No clear sticking point.') + (show.length < n ? ` Showing ${show.length} of ${n} reps.` : '');
}
function pauseRows(R) {
  const T = S.count, held = R.map(q => heldFor(q, S.lift)), max = Math.max(T * 1.3, ...held), hit = held.filter(h => h >= T - .15).length, where = {squat: 'at the bottom', bench: 'on the chest', deadlift: 'partway up'}[S.lift];
  $('pauseNote').textContent = `Time the bar stays still ${where}. ` + (hit === R.length ? `Every rep held the ${T} count.` : hit ? `${hit} of ${R.length} reps held the ${T} count.` : `No rep held the ${T} count.`);
  const kids = R.map((q, k) => { const t = el('div', {class: 'trk'}), b = el('b'), u = el('u'); b.style.width = held[k] / max * 100 + '%'; u.style.left = T / max * 100 + '%'; t.append(b, u); return el('div', {class: 'row'}, el('span', {text: 'Rep ' + q.n}), t, el('div', {}, el('strong', {text: held[k] ? fmt(held[k]) + ' s' : 'None'}), el('span', {class: 'r', text: held[k] >= T - .15 ? 'Held it' : 'Too short'}))); });
  const moved = S.lift === 'deadlift' ? [] : R.filter(q => q.pause >= .3 && q.drift > .015); if (moved.length) kids.push(el('p', {class: 'note', style: 'margin-top:10px', text: `The bar drifted during the pause on rep ${moved.map(q => `${q.n} (${fmt(q.drift * 100, 1)} cm)`).join(', ')}. Sinking or heaving there can cost the lift.`}));
  $('pauses').replaceChildren(...kids);
}
function maxRows(M) {
  const T = +$('target').value, rows = M.table.map(q => { const f = pctOfMax(q.reps + 10 - T); return {n: q.reps, v: M.one * f, lo: M.low * f, hi: M.high * f}; }), top = rows[0].hi;
  $('maxNote').textContent = T === 10 ? 'The most you would expect for each rep count today, rounded to loadable plates.' : `Working weights that should feel like RPE ${T} today.`;
  $('maxes').replaceChildren(...rows.map(q => { const t = el('div', {class: 'trk'}), b = el('b'); b.style.width = q.v / top * 100 + '%'; t.append(b); return el('div', {class: 'row'}, el('span', {text: q.n + (q.n === 1 ? ' rep' : ' reps')}), t, el('div', {}, el('strong', {text: wt(q.v)}), el('span', {class: 'r', text: easy(M) ? `${round(q.lo)} or more` : `${round(q.lo)} to ${round(q.hi)}`}))); }));
}
$('target').oninput = () => maxRows(res.maxes);

// ---------- history ----------
let store = null, note = {loading: true, text: ''}, saveTmr = null, openNo = 0, learned = '', copying = false, saving = Promise.resolve(); const pend = new Map();
const byDate = a => a.sort((p, q) => q.at < p.at ? -1 : 1), rec = () => sets.find(q => q.id === cur), newId = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// What the estimates learn from, leaving out the set on screen. They are only worked out again when it changes.
const lessons = () => JSON.stringify(sets.filter(q => q.id !== cur).map(q => [q.id, q.lift, q.kg, q.lastV, q.bestV, q.myRpe]));
function gotSets(list) {
  const all = new Map(list.map(s => [s.id, s])); for (const [id, s] of pend) s ? all.set(id, s) : all.delete(id); sets = byDate([...all.values()]); const l = lessons(); if (l !== learned) { learned = l; if (!playing) recompute(); } drawView();
}
// Saves one lift's summary, in order, and shows it straight away. null means remove.
function write(s, gone) {
  pend.set(s.id, gone ? null : s); gotSets(sets); const mine = pend.get(s.id);
  return saving = saving.then(async () => { await ready; if (!gone && pend.get(s.id) !== mine) return true; try { await (gone ? store.drop(s) : store.put(s)); return true; } catch (e) { console.warn(e); if (gone) sets = byDate([...sets.filter(q => q.id !== s.id), s]); toast(why(e, gone ? 'The lift was not deleted.' : 'This lift was not saved.')); return false; } finally { if (pend.get(s.id) === mine) pend.delete(s.id); } });
}
const why = (e, t) => t + (e?.code === 'quota_exceeded' || e?.name === 'QuotaExceededError' ? ' Your storage is full. Delete some saved videos or old lifts.' : ' Check your connection and try again.');
let toastTmr; function toast(text, label, fn) { clearTimeout(toastTmr); $('toast').hidden = false; $('toast').replaceChildren(el('span', {text}), ...(label ? [el('button', {text: label, onclick: () => { $('toast').hidden = true; fn(); }})] : [])); toastTmr = setTimeout(() => { $('toast').hidden = true; }, label ? 9000 : 6000); }
function record() {
  const o = opts(), R = res.reps, graded = R.filter(q => q.score != null), last = res.last;
  return {...rec(), id: cur, lift: S.lift, kg: +inKg(S.load).toFixed(2), unit: S.unit, reps: R.length, lastV: +last.mcv.toFixed(3), bestV: +res.best.toFixed(3), v: R.map(q => +q.mcv.toFixed(3)), rpe: last.rpe, rir: +last.rir.toFixed(2), myRpe: o.rpe, oneKg: +inKg(res.maxes.one).toFixed(1), pauses: R.map(q => q.pause == null ? null : +q.pause.toFixed(2)),
    score: graded.length ? Math.round(graded.reduce((s, q) => s + q.score, 0) / graded.length) : null, view: res.pose?.view || null, scaleBy: raw.scaleBy || null, set: Object.fromEntries(['barW', 'collars', 'plateMm', 'slow', 'paused', 'count', 'height'].map(k => [k, S[k]]))};
}
const flush = () => { if (!saveTmr) return; clearTimeout(saveTmr); saveTmr = null; if (cur && rec() && res?.reps?.length) write(record()); };
const saveSoon = () => { if (!cur || !rec() || !res?.reps?.length) return; clearTimeout(saveTmr); saveTmr = setTimeout(flush, 700); };
addEventListener('pagehide', () => flush());
// A small picture of the lifter at the bottom of the first rep.
function thumb() {
  const f = frameAt(vt), P = [...(f.lm || []).filter(p => p.v > .4), ...(f.bar ? [-1, 1].map(d => ({x: f.bar.x + d * raw.plateR, y: f.bar.y + d * raw.plateR})) : [])]; if (!P.length) return null; const xs = P.map(p => p.x), ys = P.map(p => p.y), w = Math.min(cv.width, cv.height, 1.15 * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)));
  const at = (a, n) => Math.min(n - w, Math.max(0, (Math.min(...a) + Math.max(...a) - w) / 2)), c = el('canvas', {width: 128, height: 128}); c.getContext('2d').drawImage(vid, at(xs, cv.width) * vid.videoWidth / cv.width, at(ys, cv.height) * vid.videoHeight / cv.height, w * vid.videoWidth / cv.width, w * vid.videoHeight / cv.height, 0, 0, 128, 128); return c.toDataURL('image/jpeg', .7);
}
// Every analyzed set goes into the history by itself. Fixing the tracking updates the same entry.
async function autosave() {
  const no = openNo, mine = raw, had = rec(), filmed = clip?.lastModified, now = Date.now(); cur = had ? cur : newId(); let s = {...record(), at: had?.at || new Date(filmed > 9e11 && filmed < now ? filmed : now).toISOString(), parts: had?.parts || 0}; try { s.thumb = thumb(); } catch (e) { console.warn(e); }
  if (!await write(s)) return; let parts = 0; try { parts = await store.putTrack(s, await pack(mine)); } catch (e) { console.warn(e); toast(why(e, 'The numbers were saved, but not the tracking.')); }
  const q = sets.find(z => z.id === s.id); if (!q) return; await write({...q, parts}); if (no !== openNo) return; if (tab === 'details') render(); if (S.keepVid && !q.video) keepVideo();
}
// A smaller copy of the set's video, stored with the lift.
async function keepVideo() {
  const s = rec(); if (!s || !clip || old || copying || !store?.canKeep || exporting) return; copying = true; const id = cur, sayIt = t => { $('keepNote').textContent = t; }, from = Math.max(0, raw.start - .5), to = Math.min(vid.duration, raw.end + .5), k = Math.min(1, 960 / Math.max(vid.videoWidth, vid.videoHeight)), even = v => Math.round(v * k / 2) * 2; copyStop = new AbortController();
  try {
    const {makeVideo} = await import('./export.js'), v = await makeVideo({file: clip, width: even(vid.videoWidth), height: even(vid.videoHeight), from, to, quality: 'medium', signal: copyStop.signal, draw: (c, src) => src(c, even(vid.videoWidth), even(vid.videoHeight)), onProgress: p => sayIt(`Copying the video, ${Math.round(p * 100)}%. Keep this open.`)});
    if (v.blob.size > 32e6) throw Object.assign(Error(), {code: 'too_large'}); sayIt('Saving the video…'); const video = await store.putVideo(v.blob), q = sets.find(z => z.id === id); if (!q) { await store.dropVideo({video}); return; } await write({...q, video, off: +from.toFixed(3), mb: +(v.blob.size / 1e6).toFixed(1)});
  } catch (e) { if (!copyStop.signal.aborted) { console.warn(e); toast(e.code === 'too_large' ? 'This set is too long to keep its video. The limit is 32 MB.' : why(e, 'The video was not kept.')); } } finally { copying = false; if (cur === id && tab === 'details') details(); }
}
let copyStop = null;
function details() {
  const s = rec(); $('dNone').hidden = !!s; $('dBox').hidden = !s; if (!s) { $('dNone').textContent = isSample ? 'This is the sample, so it isn’t saved. Lifts from your own videos go into your history by themselves.' : 'This lift isn’t in your history.'; return; }
  if (document.activeElement !== $('dDate')) $('dDate').value = dayOf(s.at); if (document.activeElement !== $('dNote')) $('dNote').value = s.note || ''; $('keepBox').hidden = !store?.canKeep || old && !s.video; $('keepVid').checked = S.keepVid; $('keepLbl').hidden = old; $('dropVid').hidden = !s.video;
  if (!copying) $('keepNote').textContent = s.video ? `The video is kept with this lift${s.mb ? `, ${s.mb} MB` : ''}.` : store?.kind === 'account' ? 'Off, the video stays on this device and only the tracking is saved. On, a smaller copy of each set is uploaded to this page’s storage on claude.ai, where anyone you give access to this page could reach it.' : 'Off, only the tracking is saved. On, a smaller copy of each set is kept in this browser.';
}
const dayOf = at => { const n = new Date(at); return new Date(n - n.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }, onDay = (v, at) => { const [y, m, d] = v.split('-').map(Number), t = new Date(at); return new Date(y, m - 1, d, t.getHours(), t.getMinutes(), t.getSeconds()).toISOString(); };
const amend = ch => { flush(); const s = rec(); if (s) write({...s, ...ch}); };
$('dDate').onchange = e => { if (e.target.value) amend({at: onDay(e.target.value, rec().at)}); }; $('dNote').onchange = e => amend({note: e.target.value.trim()});
$('keepVid').oninput = e => { S.keepVid = e.target.checked; keep(); if (S.keepVid && !rec()?.video) keepVideo(); else if (copying) copyStop.abort(); };
$('dropVid').onclick = async () => { const s = rec(); if (!s?.video) return; try { await store.dropVideo(s); } catch (e) { return toast(why(e, 'The video was not deleted.')); } await write({...s, video: null, mb: null}); details(); toast('The video was deleted. The tracking is still saved.'); };
// Deleting lifts can be undone for a few seconds. Their tracking and videos go after that, or when the page is closed.
async function remove(list) {
  clearTimeout(saveTmr); saveTmr = null; const ok = await Promise.all(list.map(s => write(s, true))), gone = list.filter((_, i) => ok[i]); if (!gone.length) return; const clear = () => { forget(); gone.forEach(s => store.purge(s)); }, t = setTimeout(clear, 9500), forget = () => { clearTimeout(t); removeEventListener('pagehide', clear); }; addEventListener('pagehide', clear); if (gone.some(s => s.id === cur)) { copyStop?.abort(); showSample(); } if (view === 'analyze') location.hash = 'history'; toast(gone.length < list.length ? `${gone.length} of ${list.length} lifts deleted. The rest are still here, so try those again.` : gone.length > 1 ? `${gone.length} lifts deleted.` : 'Lift deleted.', 'Undo', () => { forget(); gone.forEach(s => write(s)); });
}
$('dDel').onclick = () => remove([rec()]);
// Opens a saved lift with its tracking, and its video when that was kept.
async function openSet(id) {
  const s = sets.find(q => q.id === id); if (!s) return void (note.loading ? 0 : (toast('That lift isn’t in your history.'), location.hash = 'history')); if (id === cur && raw) return show('analyze');
  if (!s.parts) { location.hash = 'history'; return edit(s); } if (busy) { location.hash = 'history'; return toast('A video is being analyzed. Open this when it’s done, or stop it first.', 'Go to it', () => { location.hash = 'analyze'; }); }
  flush(); const no = ++openNo; pause(); show('analyze'); say('Opening the lift…'); let r, film = null;
  try { r = await unpack(await store.getTrack(s)); if (s.video) film = await store.getVideo(s).catch(() => null); } catch (e) { console.warn(e); if (no !== openNo) return; location.hash = 'history'; return toast(why(e, 'The tracking could not be opened.')); }
  if (film) { const u = film.blob ? URL.createObjectURL(film.blob) : film.url; const ok = no === openNo && await new Promise(y => { vid.onloadeddata = () => y(true); vid.onerror = () => y(false); vid.src = u; vid.load(); setTimeout(y, 15000, false); }); if (!ok) film = null; else { if (url) URL.revokeObjectURL(url); url = film.blob ? u : null; } }
  if (no !== openNo) return; guessNo++; setup = scan = found = null; isSample = false; old = true; cur = id; clip = film?.blob || null; off0 = film ? s.off || 0 : 0; raw = Object.assign(r, film ? {} : {bare: true}, s.scaleBy ? {scaleBy: s.scaleBy} : {}); learned = lessons();
  const u = s.unit || 'kg'; Object.assign(S, DEF, s.set, {lift: s.lift, unit: u, load: Math.round((u === 'kg' ? s.kg : s.kg / KG) * 4) / 4}); $('myRpe').value = s.myRpe || ''; fitCanvas(raw.W, raw.H); showSettings(); mode('results'); $('export').hidden = false; rep = 0; pair = null; vt = raw.start; recompute(); if (res.error) return;
  say(`${new Date(s.at).toLocaleDateString(undefined, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'})}${film ? '' : s.video ? '. The video couldn’t be loaded, so this shows the tracking.' : '. The video wasn’t kept, so this shows the tracking.'}`); await pick(0, false);
}
// Adding a set by hand, or changing one that has no tracking.
let editing = null;
function edit(s) {
  editing = s || null; const d = $('addDlg'), u = S.unit, k = v => Math.round((u === 'kg' ? v : v / KG) * 4) / 4; $('addH').textContent = s ? `${NAME[s.lift]}, ${k(s.kg)} ${u} × ${s.reps}` : 'Add a set by hand'; $('aUnit').textContent = `Weight, ${u}`; $('aDate').value = dayOf(s?.at || Date.now()); $('aLift').value = s?.lift || S.lift; $('aKg').value = s ? k(s.kg) : ''; $('aReps').value = s?.reps || ''; $('aRpe').value = s?.myRpe || ''; $('aNote').value = s?.note || '';
  $('aOld').textContent = s?.lastV ? `Last rep ${fmt(s.lastV)} m/s. Saved before tracking was kept with each lift, so there is no replay.` : ''; $('aDel').hidden = !s; $('aSave').textContent = s ? 'Save changes' : 'Add to history'; d.showModal();
}
$('aClose').onclick = () => $('addDlg').close(); $('aDel').onclick = () => { $('addDlg').close(); remove([editing]); };
$('aForm').onsubmit = e => {
  e.preventDefault(); const v = +$('aKg').value, reps = Math.round(+$('aReps').value), my = +$('aRpe').value || null; if (!(v > 0 && reps > 0) || !$('aDate').value) return; const s = editing, kg = +inKg(v).toFixed(2), same = s && Math.abs(s.kg - kg) < .2 && s.reps === reps && (s.myRpe || null) === my, left = my ? 10 - my : s?.rpe ? 10 - s.rpe : null;
  write({...s, id: s?.id || newId(), at: onDay($('aDate').value, s?.at || Date.now()), lift: $('aLift').value, kg: same ? s.kg : kg, unit: S.unit, reps, myRpe: my, note: $('aNote').value.trim(), oneKg: same ? s.oneKg ?? null : left == null ? null : +maxes(kg, reps, left, my).one.toFixed(1)}); $('addDlg').close(); toast(s ? 'Changes saved.' : 'Added to your history.');
};
// The three screens. The address keeps the one you are on.
let view = 'analyze', moved = false;
function show(v, hash) {
  view = v; if (hash) { moved = true; if (location.hash && location.hash !== '#analyze') window.history.replaceState(null, '', '#analyze'); } if (v !== 'analyze') pause(); for (const [id, n] of [['vAnalyze', 'analyze'], ['vHistory', 'history'], ['vProgress', 'progress']]) $(id).hidden = n !== v;
  for (const a of $('nav').children) { if (a.dataset.v === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); } drawView(); if (v === 'analyze') { drawBarbell(); if (res?.reps?.length && !$('results').hidden && !busy) { stillKey = ''; render(); } if (raw || setup) paint(); }
}
function drawView() { if (view === 'history') showHistory(); else if (view === 'progress') showProgress(); else if (tab === 'details' && !$('results').hidden) details(); }
function route() { const h = location.hash.slice(1); if (h) moved = true; if (h.startsWith('set-')) return openSet(h.slice(4)); scrollTo(0, 0); show(['history', 'progress'].includes(h) ? h : 'analyze'); }
addEventListener('hashchange', route);
start({sets: () => sets, unit: () => S.unit, open: id => { location.hash = 'set-' + id; if (location.hash === '#set-' + id && view !== 'analyze') openSet(id); }, edit, remove, state: () => note, saveCsv: rows => saveFile('lifts.csv', new Blob([rows.map(r => r.join(',')).join('\n')], {type: 'text/csv'})).catch(e => { if (e.name !== 'AbortError' && e.code !== 'declined') toast(e.message || 'The file was not saved.'); })});
const ready = openStore(gotSets, t => { note.text = t; $('hNote').textContent = t; $('hNote').hidden = !t; }).then(s => {
  store = s; s.onchange = () => drawView(); note = {...note, loading: false}; $('where').textContent = {account: 'Saved to your account on claude.ai.', browser: 'Saved in this browser only. Clearing its data deletes them.', memory: 'This browser isn’t letting the page save, so lifts are lost when you close it.'}[s.kind];
  const h = location.hash; if (h.startsWith('#set-')) openSet(h.slice(5)); else if (!h && sets.length && !moved && !busy && isSample) location.hash = 'history'; else drawView();
}, e => { console.warn(e); note = {loading: false, text: 'Your history can’t be reached right now.'}; $('hNote').textContent = note.text; $('hNote').hidden = false; drawView(); throw e; }); ready.catch(() => {});
// ---------- saving files ----------
let dl = null; window.claude?.use?.('downloads').then(d => { dl = d; }).catch(() => {});
async function saveFile(name, blob) {
  if (dl) return dl.save({filename: name, data: blob});
  if (window.claude) throw Error('Saving isn’t available in this view. Open the page in a browser on claude.ai.');
  const f = new File([blob], name, {type: blob.type}); if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({files: [f]})) return navigator.share({files: [f]});
  const u = URL.createObjectURL(blob), a = el('a', {href: u, download: name}); a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
$('csv').onclick = async () => {
  const rows = [['time_s', 'height_m', 'forward_m', 'speed_m_s', 'rep', ...(res.pose ? ['knee_deg', 'hip_deg', 'elbow_deg', 'torso_lean_deg'] : [])]], P = res.pose, d = P?.face || 1;
  for (let i = 0; i < res.n; i++) rows.push([(i / res.fs).toFixed(3), (res.y[i] - res.y[0]).toFixed(4), ((res.x[i] - res.x[0]) * d).toFixed(4), res.v[i].toFixed(4), res.reps.find(q => i >= (q.d0 ?? q.s) && i <= q.e)?.n ?? '', ...(P ? [P.knee, P.hip, P.elbow, P.lean].map(a => a === P.elbow && !P.arms ? '' : a[i].toFixed(1)) : [])]);
  try { await saveFile(`${S.lift}-${S.load}${S.unit}.csv`, new Blob([rows.map(r => r.join(',')).join('\n')], {type: 'text/csv'})); } catch {}
};

// ---------- saving the video ----------
let exporting = null, made = null, exSpan = 'all', exUrl = null;
// Tall clips get the panel beside them, wide clips get it above.
function layout(panel) {
  const w = cv.width, h = cv.height, top = h / w < 1.1, pw = !panel ? 0 : top ? w : h * SIDE.w / SIDE.h, ph = panel && top ? w * TOP.h / TOP.w : 0, W = top ? w : w + pw, H = h + ph, long = Math.max(W, H);
  const k = Math.min(1920, Math.max(1280, Math.max(vid.videoWidth || 0, vid.videoHeight || 0) / Math.max(w, h) * long)) / long, even = v => Math.max(2, Math.round(v * k / 2) * 2);
  return {top, k, pw, ph, W: even(W), H: even(H)};
}
function compose(ctx, L, src, t) {
  const on = raw.sample || raw.bare || t >= raw.start - .05 && t <= raw.end + .05; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#211f2a'; ctx.fillRect(0, 0, L.W, L.H);
  ctx.setTransform(L.k, 0, 0, L.k, 0, L.ph * L.k); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, cv.width, cv.height); ctx.clip(); onto(ctx, () => { backdrop(src); if (on) overlay(t); }); ctx.restore();
  ctx.setTransform(1, 0, 0, 1, 0, 0); if (L.pw) drawPanel(ctx, coach(Math.min(raw.end, Math.max(raw.start, t)), !on), L.top ? 0 : cv.width * L.k, 0, L.top ? L.W : L.W - cv.width * L.k, L.top);
}
const exReset = () => { if (exUrl) URL.revokeObjectURL(exUrl); exUrl = made = null; $('exVid').hidden = true; $('exVid').removeAttribute('src'); $('exSave').hidden = $('exProg').hidden = true; $('exOpt').hidden = false; $('exSay').textContent = ''; $('exClose').textContent = 'Close'; };
$('export').onclick = () => { if (!res?.reps?.length || busy) return; pause(); exReset(); $('exSpan').hidden = isSample || old; $('exNote').textContent = `Saves what is switched on under the video${isSample ? '. The sample has no sound' : raw.bare ? '. The video itself wasn’t kept with this lift, so it shows the tracking alone' : ', with the original sound'}.`; $('dlg').showModal(); };
$('exSpan').onclick = e => { const v = e.target.dataset.v; if (!v) return; exSpan = v; for (const b of $('exSpan').children) b.setAttribute('aria-pressed', b.dataset.v === v); };
$('exGo').onclick = async () => {
  const ac = exporting = new AbortController(), L = layout($('exPanel').checked), whole = isSample || old || exSpan === 'all'; $('exOpt').hidden = true; $('exProg').hidden = false; $('exProg').value = 0; $('exClose').textContent = 'Stop'; $('exSay').textContent = 'Starting…';
  try {
    const {makeVideo} = await import('./export.js'); await Promise.all(FONTS.map(f => document.fonts.load(f).catch(() => {}))); const w0 = performance.now();
    made = await makeVideo({file: isSample || raw.bare ? null : clip, width: L.W, height: L.H, from: whole && !isSample && !raw.bare ? null : raw.start, to: raw.end, signal: ac.signal, draw: (c, src, t) => { if (raw.bare) vt = t; compose(c, L, src, t + (raw.bare ? 0 : off0)); },
      onProgress: p => { $('exProg').value = p; const left = (performance.now() - w0) / 1000 * (1 - p) / p; $('exSay').textContent = `Making the video, ${Math.round(p * 100)}%` + (p > .05 ? `, about ${left < 60 ? Math.ceil(left) + ' s' : Math.ceil(left / 60) + ' min'} left. Keep this open.` : ''); }});
    if (ac.signal.aborted) throw Error('stopped');
    exUrl = URL.createObjectURL(made.blob); $('exVid').src = exUrl; $('exVid').hidden = $('exSave').hidden = false; $('exProg').hidden = true;
    $('exSay').textContent = `Ready, ${(made.blob.size / 1e6).toFixed(1)} MB.` + (made.sound === 'lost' ? ' This browser couldn’t keep the sound. Try Chrome or Safari.' : made.sound === 'none' && !isSample && !raw.bare ? ' The original has no sound.' : '');
  } catch (e) { exReset(); if (!ac.signal.aborted) { console.error(e); $('exSay').textContent = e.message || 'The video could not be made.'; } }
  finally { $('exClose').textContent = 'Close'; exporting = null; }
};
$('exSave').onclick = async () => { try { await saveFile(`${S.lift}-${S.load}${S.unit}-tracked.${made.ext}`, made.blob); } catch (e) { if (!['declined'].includes(e.code) && e.name !== 'AbortError') $('exSay').textContent = e.code === 'too_large' ? 'That file is too big to save here. Choose “Just the set”.' : e.message || 'The video was not saved. Try again.'; } };
$('exClose').onclick = () => { if (exporting) exporting.abort(); else $('dlg').close(); }; $('dlg').oncancel = e => { if (exporting) { e.preventDefault(); exporting.abort(); } }; $('dlg').onclose = exReset;

function showSample() { flush(); openNo++; cur = null; old = false; off0 = 0; pause(); guessNo++; setup = null; isSample = true; raw = sampleSet(); rep = 1; pair = null; Object.assign(S, {lift: 'squat', unit: 'kg', load: 160, paused: false, count: 1, barW: 20, collars: true, plateMm: 450, slow: 1}); $('myRpe').value = ''; fitCanvas(raw.W, raw.H); showSettings(); mode('results'); recompute(); go(vtOf(res.reps[1].iLow)); }
$('sampleBtn').onclick = async () => { if (busy) { stopRun = true; await runDone; } showSample(); };
let wid = 0; const ro = new ResizeObserver(() => { const w = $('results').clientWidth + $('barbell').clientWidth * 2 + pc.clientWidth; if (w !== wid) { wid = w; drawBarbell(); if (res?.reps?.length && !$('results').hidden) { if (tab === 'reps') render(); paint(); } } }); ro.observe(document.body);
showSample(); Promise.all(FONTS.map(f => document.fonts.load(f))).then(paint, () => {});
$('setBox').addEventListener('toggle', drawBarbell); if (location.hash) route();
