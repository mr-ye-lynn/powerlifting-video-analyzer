import {LIFTS, analyze, checks, calibrate, profile, loadPlates, pctOfMax, pauseKind} from './core.js';
import {Gray, PlateTracker, CameraTracker, findPlate} from './track.js';
import {sampleSet} from './sample.js';
const $ = i => document.getElementById(i), NS = 'http://www.w3.org/2000/svg', KG = 0.45359237;
const el = (t, a = {}, ...kids) => { const e = document.createElement(t); for (const k in a) k === 'text' ? e.textContent = a[k] : k.startsWith('on') ? e.addEventListener(k.slice(2), a[k]) : e.setAttribute(k, a[k]); e.append(...kids); return e; };
const sv = (p, t, a = {}, text) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; p.append(e); return e; };
const fmt = (v, d = 2) => v == null || !isFinite(v) ? '–' : v.toFixed(d);

// ---------- settings ----------
const S = {lift: 'squat', unit: 'kg', load: 160, pauseT: 0.8, barW: 20, collars: true, plateMm: 450, slow: 1, fps: 30, src: 'plate', model: 'full', crowd: false, steady: true};
const mySet = {}; // what the person last typed, kept apart from the sample's numbers
try { Object.assign(mySet, JSON.parse(localStorage.getItem('lift-settings') || '{}')); } catch {}
const keep = () => { if (isSample) return; Object.assign(mySet, S); try { localStorage.setItem('lift-settings', JSON.stringify(S)); } catch {} };
let isSample = true, raw = sampleSet(), res = null, rep = 0, vt = 0, playing = false, stopAt = null, setup = null, busy = false, url = null, sets = [], saved = false;
const vid = $('vid'), cv = $('cv'), g = cv.getContext('2d');
const fitCanvas = (w, h) => { cv.width = w; cv.height = h; cv.style.width = `min(100%, ${(68 * w / h).toFixed(2)}vh)`; };
const say = (t, bad) => { $('status').textContent = t; $('status').className = bad ? 'bad' : ''; };

function showSettings() {
  for (const id of ['lift', 'unit']) for (const b of $(id).children) { b.setAttribute("aria-pressed", b.dataset.v === S[id]); b.disabled = id === "lift" && isSample && b.dataset.v !== "squat"; }
  $('barW').replaceChildren(...(S.unit === 'kg' ? [20, 15, 25] : [45, 35, 55]).map(v => el('option', {value: v, text: v + ' ' + S.unit})));
  for (const id of ['load', 'pauseT', 'barW', 'plateMm', 'slow', 'fps', 'src', 'model']) $(id).value = S[id];
  $('collars').checked = S.collars; $('crowd').checked = S.crowd; $('steady').checked = S.steady; drawBarbell();
}
for (const id of ['lift', 'unit']) $(id).addEventListener('click', e => {
  const v = e.target.dataset.v; if (!v || v === S[id]) return;
  if (id === 'unit') { S.load = Math.round(S.load * (v === 'lb' ? 1 / KG : KG) * 2) / 2; S.barW = v === 'kg' ? 20 : 45; }
  S[id] = v; showSettings(); keep(); recompute();
});
for (const id of ['load', 'pauseT', 'barW', 'plateMm', 'slow', 'fps']) $(id).addEventListener('input', () => { const v = parseFloat($(id).value); if (!(v >= 0) || (v === 0 && id !== 'pauseT')) return; S[id] = v; drawBarbell(); keep(); recompute(); });
for (const id of ['src', 'model']) $(id).addEventListener('input', () => { S[id] = $(id).value; keep(); });
for (const id of ['collars', 'crowd', 'steady']) $(id).addEventListener('input', () => { S[id] = $(id).checked; drawBarbell(); keep(); });
$('myRpe').addEventListener('input', () => recompute());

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
  for (const [c, x, y, a, b] of barShapes(w, 112)) sv(e, 'rect', {x, y, width: a, height: b, rx: 1.5, fill: c, stroke: '#0b0c0d', 'stroke-width': 1});
  const {out, rest} = plates();
  $('plates').textContent = rest < -1e-6 ? `That is lighter than the bar${S.collars ? ' and collars' : ''}.` : (out.length ? out.join(' + ') + ' each side' : 'Empty bar') + (rest > 1e-6 ? `, with ${fmt(rest, 1)} ${S.unit} that standard plates can’t make` : '');
}

// ---------- drawing on the video ----------
const BONES = [[33, 11], [33, 12], [33, 34], [34, 23], [34, 24], [11, 13], [13, 15], [12, 14], [14, 16], [15, 17], [15, 19], [15, 21], [17, 19], [16, 18], [16, 20], [16, 22], [18, 20], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32], [33, 0], [0, 2], [2, 7], [0, 5], [5, 8], [9, 10], [1, 2], [2, 3], [4, 5], [5, 6]];
const near = t => { const f = raw.frames; let a = 0, b = f.length - 1; while (a < b) { const m = (a + b) >> 1; f[m].vt < t - 1e-4 ? a = m + 1 : b = m; } return a > 0 && t - f[a - 1].vt < f[a].vt - t ? a - 1 : a; };
const idx = t => res?.v ? Math.min(res.n - 1, Math.max(0, Math.round((t / S.slow - res.t0) * res.fs))) : 0;
const vtOf = i => (res.t0 + i / res.fs) * S.slow;
function backdrop(src) {
  if (!raw?.sample || src) return void g.drawImage(src || vid, 0, 0, cv.width, cv.height);
  const s = raw; g.fillStyle = '#34383b'; g.fillRect(0, 0, s.W, s.H); g.fillStyle = '#3d4245'; for (let x = 40; x < s.W; x += 220) g.fillRect(x, 0, 3, s.ground);
  g.fillStyle = '#a9835a'; g.fillRect(0, s.ground, s.W, s.H); g.fillStyle = '#8c6b48'; g.fillRect(0, s.ground, s.W, 5);
  g.fillStyle = '#1f2224'; g.fillRect(648, 190, 16, s.ground - 190); g.fillRect(610, s.ground - 12, 130, 12); g.fillRect(618, 300, 34, 10);
}
function figure(f) { // simulated lifter
  const p = i => [f.lm[i].x, f.lm[i].y], limb = (c, w, ...q) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); q.forEach((a, i) => i ? g.lineTo(...p(a)) : g.moveTo(...p(a))); g.stroke(); };
  limb('#85624d', 30, 12, 14, 16); limb('#7c5a46', 44, 24, 26, 28); limb('#1c1e20', 22, 30, 32); limb('#21406f', 78, 33, 34); limb('#21406f', 58, 34, 23); limb('#21406f', 52, 23, 25); limb('#a87c62', 36, 25, 27); limb('#101214', 24, 29, 31);
  g.fillStyle = '#a87c62'; g.beginPath(); g.ellipse((f.lm[7].x + f.lm[0].x) / 2, f.lm[7].y - 6, 32, 38, 0, 0, 7); g.fill(); limb('#101214', 12, 23, 34);
  const {x, y} = f.bar, disc = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const c = SPEC[S.unit][plates().out[0]]?.[0] || '#555'; g.globalAlpha = .8; disc(raw.plateR, '#111'); disc(raw.plateR - 4, c); g.globalAlpha = 1; disc(raw.plateR * .42, '#1a1c1e'); disc(12, '#c6cbce');
  limb('#a87c62', 24, 13, 15);
}
function overlay(t) {
  const f = raw.frames[near(t)], u = cv.width / 800 + .15, i = idx(t); if (!f) return;
  if (raw.sample) figure(f);
  const r = res?.reps?.find(q => i >= (q.d0 ?? q.s) - 2 && i <= q.e + res.fs * .5) || res?.reps?.[rep];
  if ($('showPath').checked && r) {
    const ox = f.cam?.x || 0, oy = f.cam?.y || 0, pt = k => [res.x[k] / res.scale + ox, oy - res.y[k] / res.scale], line = (a, b, c) => { if (a == null || b <= a) return; for (const [w, col] of [[7, '#0b0c0dcc'], [3.6, c]]) { g.strokeStyle = col; g.lineWidth = w * u; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let k = a; k <= b; k++) g.lineTo(...pt(k)); g.stroke(); } };
    const a0 = r.d0 ?? r.s; line(r.d0, Math.min(i, r.d1 ?? 0), '#6ea8ff'); line(r.s, Math.min(i, r.e), '#ff5f69');
    if (i < a0 || i > r.e) { line(r.d0, r.d1, '#6ea8ff'); line(r.s, r.e, '#ff5f69'); }
  }
  if ($('showBody').checked && f.lm) {
    const P = f.lm, vis = k => P[k].v > .35;
    for (const [w, c] of [[5, '#0b0c0d99'], [2.4, '#fff']]) { g.strokeStyle = c; g.lineWidth = w * u; g.beginPath(); for (const [a, b] of BONES) if (vis(a) && vis(b)) { g.moveTo(P[a].x, P[a].y); g.lineTo(P[b].x, P[b].y); } g.stroke(); }
    P.forEach((p, k) => { const s = (k < 11 || (k > 16 && k < 23) ? 2.6 : 4.6) * u; g.globalAlpha = vis(k) ? 1 : .35; g.beginPath(); g.arc(p.x, p.y, s, 0, 7); g.fillStyle = k > 32 ? '#ffd23e' : '#fff'; g.fill(); g.lineWidth = 1.4 * u; g.strokeStyle = '#0b0c0d'; g.stroke(); }); g.globalAlpha = 1;
  }
  if (f.bar?.c > 0) { g.fillStyle = '#ff5f69'; g.strokeStyle = '#fff'; g.lineWidth = 2 * u; g.beginPath(); g.arc(f.bar.x, f.bar.y, 6 * u, 0, 7); g.fill(); g.stroke(); }
  if ($('showHud').checked) {
    const z = Math.max(13, cv.width / 34), pad = z * .6, w = z * 11.8, h = z * 5.4; g.fillStyle = '#0c0d0ed9'; g.fillRect(pad, pad, w, h);
    g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.font = `700 ${z * 1.5}px "Barlow Semi Condensed",Arial,sans-serif`; g.fillText(`${S.load} ${S.unit}`, pad * 2, pad + z * 1.65);
    g.save(); g.translate(pad * 2, pad + z * 1.95); for (const [c, x, y, a, b] of barShapes(w - pad * 2, z * 1.5)) { g.fillStyle = c; g.fillRect(x, y, a, b); } g.restore();
    if (res?.v) { const q = res.v[i], now = res.reps.find(r => i >= (r.d0 ?? r.s) && i <= r.e), ph = !now ? 'Set' : 'Rep ' + now.n + (i < (now.d1 ?? now.s) ? ', down' : i < now.s ? ', pause' : ', up'); g.font = `600 ${z * 1.05}px Barlow,Arial,sans-serif`; g.fillText(`${Math.abs(q).toFixed(2)} m/s  ${ph}`, pad * 2, pad + z * 4.8); }
  }
}
function drawSetup() {
  const s = setup; g.drawImage(vid, 0, 0, cv.width, cv.height); const u = cv.width / 500;
  for (const [w, c] of [[6, '#0b0c0d'], [3, '#ffd23e']]) { g.strokeStyle = c; g.lineWidth = w * u; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 7); g.moveTo(s.x - s.r * .2, s.y); g.lineTo(s.x + s.r * .2, s.y); g.moveTo(s.x, s.y - s.r * .2); g.lineTo(s.x, s.y + s.r * .2); g.stroke(); }
  g.fillStyle = '#ffd23e'; g.strokeStyle = '#0b0c0d'; g.lineWidth = 2 * u; g.beginPath(); g.arc(s.x + s.r, s.y, 8 * u, 0, 7); g.fill(); g.stroke();
}
function paint() {
  if (setup) return setup.ready ? drawSetup() : undefined;
  backdrop(); if (!busy) overlay(vt);
  const [a, b] = span(); if (document.activeElement !== $('scrub') || playing) $('scrub').value = (vt - a) / (b - a) * 1000;
  for (const s of document.querySelectorAll('.head-line')) { const x = s._x?.(vt / S.slow); s.setAttribute('visibility', x == null ? 'hidden' : 'visible'); if (x != null) { s.setAttribute('x1', x); s.setAttribute('x2', x); } }
}
const span = () => raw ? [raw.start, raw.end] : [0, vid.duration || 1];

// ---------- playback ----------
let lastTick = 0, loopId = 0;
function tick(now) {
  if (!playing) return;
  const [a, b] = span();
  if (raw.sample) { vt += Math.min(.1, (now - lastTick) / 1000) * +$('rate').value; } else vt = vid.currentTime;
  lastTick = now;
  if (vt >= (stopAt ?? b) || (!raw.sample && vid.ended)) { vt = Math.min(vt, stopAt ?? b); pause(); }
  paint(); loopId = requestAnimationFrame(tick);
}
function pause() { playing = false; stopAt = null; cancelAnimationFrame(loopId); if (!raw?.sample) vid.pause(); $('play').textContent = 'Play'; }
async function play(from, to) {
  if (!raw || busy || setup) return; pause(); const [a, b] = span();
  if (from != null) vt = from; else if (vt >= b - .05) vt = a;
  stopAt = to ?? null;
  if (!raw.sample) { vid.playbackRate = +$('rate').value; await seek(vt); try { await vid.play(); } catch { return say('The browser blocked playback. Press Play again.', true); } }
  playing = true; $('play').textContent = 'Pause'; lastTick = performance.now(); loopId = requestAnimationFrame(tick);
}
async function go(t) { pause(); const [a, b] = span(); vt = Math.min(b, Math.max(a, t)); if (!raw.sample) await seek(vt); paint(); }
$('play').onclick = () => playing ? pause() : play();
const nudge = d => { if (!raw || busy || setup) return; const k = Math.min(raw.frames.length - 1, Math.max(0, near(vt) + d)); go(raw.frames[k].vt); };
$('prevF').onclick = () => nudge(-1); $('nextF').onclick = () => nudge(1);
$('scrub').oninput = () => { const [a, b] = span(); go(a + (b - a) * $('scrub').value / 1000); };
$('rate').oninput = () => { vid.playbackRate = +$('rate').value; };
cv.addEventListener('keydown', e => { if (setup) return; if (e.key === ' ') { e.preventDefault(); $('play').click(); } if (e.key === 'ArrowLeft') { e.preventDefault(); nudge(-1); } if (e.key === 'ArrowRight') { e.preventDefault(); nudge(1); } });
for (const i of ['showBody', 'showPath', 'showHud']) $(i).oninput = paint;

// Seek, then report the time stamp of the frame actually shown (null = browser did not say).
let seekQ = Promise.resolve();
function seek(t) {
  return seekQ = seekQ.then(() => new Promise(done => {
    let mt = null, sought = false, over = false, h;
    const end = () => { if (over) return; over = true; clearTimeout(guard); if (h && vid.cancelVideoFrameCallback) vid.cancelVideoFrameCallback(h); vid.removeEventListener('seeked', on); done(mt); };
    const on = () => { sought = true; mt != null || !vid.requestVideoFrameCallback ? end() : setTimeout(end, 70); };
    const guard = setTimeout(end, 4000);
    vid.addEventListener('seeked', on);
    if (vid.requestVideoFrameCallback) h = vid.requestVideoFrameCallback((_, m) => { mt = m.mediaTime; if (sought) end(); });
    vid.currentTime = Math.min(t, Math.max(0, vid.duration - .001));
  }));
}

// ---------- body model ----------
let landmarker = null, lmKey = '', lmClock = 0;
async function bytes(u, on) { const r = await fetch(u); if (!r.ok) throw Error('The body model could not be loaded.'); const total = {full: 9398198, heavy: 30664242}[S.model], rd = r.body.getReader(), parts = []; let n = 0; for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); n += value.length; on(Math.min(1, n / total)); } const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; }
let loading = null;
const realGpu = () => { try { const c = document.createElement('canvas').getContext('webgl2'), x = c.getExtension('WEBGL_debug_renderer_info'), n = c.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : c.RENDERER); c.getExtension('WEBGL_lose_context')?.loseContext(); return !/swiftshader|llvmpipe|software/i.test(n); } catch { return false; } };
function getModel(on = () => {}) {
  const key = S.model + (S.crowd ? 4 : 1); if (landmarker && lmKey === key) return Promise.resolve(landmarker);
  if (loading?.key === key) { loading.on = on; return loading.p; }
  const job = {key, on};
  job.p = (async () => {
    const {PoseLandmarker} = await import('./lib/vision_bundle.mjs'), buf = await bytes(`./lib/pose_${S.model}.task`, f => job.on(f));
    const base = new URL('./lib/', import.meta.url).href, files = {wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm'};
    const make = delegate => PoseLandmarker.createFromOptions(files, {baseOptions: {modelAssetBuffer: buf.slice(), delegate}, runningMode: 'VIDEO', numPoses: S.crowd ? 4 : 1});
    let m; try { m = await make(realGpu() ? 'GPU' : 'CPU'); } catch { m = await make('CPU'); }
    landmarker?.close(); landmarker = m; lmKey = key; return m;
  })().finally(() => { if (loading === job) loading = null; });
  loading = job; return job.p;
}
// 33 model points plus neck base and pelvis centre, in video pixels.
function bodyPoints(canvas, want) {
  lmClock += 33; const out = landmarker.detectForVideo(canvas, lmClock), W = cv.width, H = cv.height;
  let best = null, cost = Infinity;
  for (const P of out.landmarks) {
    const lm = P.map(p => ({x: p.x * W, y: p.y * H, v: p.visibility ?? 1})), m = (a, b) => ({x: (lm[a].x + lm[b].x) / 2, y: (lm[a].y + lm[b].y) / 2, v: Math.min(lm[a].v, lm[b].v)});
    lm.push(m(11, 12), m(23, 24)); const h = m(15, 16);
    const c = (want?.bar ? Math.hypot(h.x - want.bar.x, h.y - want.bar.y) : 0) + (want?.hip ? 1.5 * Math.hypot(lm[34].x - want.hip.x, lm[34].y - want.hip.y) : 0);
    if (c < cost) { cost = c; best = lm; }
  }
  return best;
}

// ---------- choosing and setting up a video ----------
const wc = document.createElement('canvas'), wg = wc.getContext('2d', {willReadFrequently: true});
const grab = () => { wg.drawImage(vid, 0, 0, wc.width, wc.height); return Gray.from(wg.getImageData(0, 0, wc.width, wc.height)); };
function mode(m) { // 'results' | 'setup' | 'busy'
  $('results').hidden = m !== 'results'; $('playCtl').hidden = $('layers').hidden = m !== 'results'; $('setup').hidden = m !== 'setup';
  $('run').hidden = m !== 'setup' && (isSample || m === 'busy'); $('run').textContent = m === 'results' ? 'Adjust and analyze again' : 'Analyze the set';
  $('cancel').hidden = $('prog').hidden = m !== 'busy'; cv.classList.toggle('setup', m === 'setup'); $('sampleBtn').hidden = isSample;
}
$('file').onchange = async () => {
  const f = $('file').files[0]; $('file').value = ''; if (!f) return;
  if (busy) { stopRun = true; await runDone; }
  pause(); if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(f); say('Opening the video…');
  const good = await new Promise(r => { vid.onloadeddata = () => r(true); vid.onerror = () => r(false); vid.src = url; vid.load(); });
  if (!good || !vid.videoWidth) return say('This browser can’t read that video. On a computer, iPhone clips often need Safari, or set Camera to “Most Compatible” under Formats and export as MP4.', true);
  if (!isFinite(vid.duration)) { vid.currentTime = 1e7; await new Promise(r => { vid.ondurationchange = () => isFinite(vid.duration) && r(); setTimeout(r, 3000); }); }
  if (isSample) { isSample = false; Object.assign(S, {load: 100}, mySet); $('myRpe').value = ''; showSettings(); }
  raw = null; res = null; const k = Math.min(1, 960 / Math.max(vid.videoWidth, vid.videoHeight));
  wc.width = Math.round(vid.videoWidth * k); wc.height = Math.round(vid.videoHeight * k); const z = Math.min(1600, Math.max(960, vid.videoWidth, vid.videoHeight)) / Math.max(vid.videoWidth, vid.videoHeight); fitCanvas(Math.round(vid.videoWidth * z), Math.round(vid.videoHeight * z));
  $('t0').value = 0; $('t1').value = 1000; $('cr').min = Math.round(Math.min(cv.width, cv.height) * .03); $('cr').max = Math.round(Math.min(cv.width, cv.height) * .45);
  setup = {x: cv.width / 2, y: cv.height / 2, r: Math.min(cv.width, cv.height) * .15, touched: false}; mode('setup'); await atStart();
};
const tOf = id => vid.duration * $(id).value / 1000;
let guessNo = 0;
async function atStart(force) {
  const no = ++guessNo; if (force) setup.touched = false;
  setup.ready = false; await seek(tOf('t0')); if (no !== guessNo || !setup) return;
  setup.ready = true; const k = cv.width / wc.width;
  const guess = near => { const p = findPlate(grab(), near); if (p) Object.assign(setup, {x: p.x * k, y: p.y * k, r: p.r * k}); $('cr').value = setup.r; drawSetup(); };
  if (!setup.touched) guess(); else drawSetup();
  say('Move Start to just before the first rep and End to just after the last. Then tap the middle of the near plate, and drag the yellow circle or its dot if it misses the rim. If the plate looks oval, match its height.');
  try { // use the hands to choose between plates
    await getModel(); if (no !== guessNo || !setup || setup.touched || busy) return;
    wg.drawImage(vid, 0, 0, wc.width, wc.height); const b = bodyPoints(wc); if (b && !setup.touched) guess({x: (b[15].x + b[16].x) / 2 / k, y: (b[15].y + b[16].y) / 2 / k});
  } catch {}
}
let tmr; $('t0').oninput = () => { if (+$('t0').value > +$('t1').value - 10) $('t0').value = +$('t1').value - 10; clearTimeout(tmr); tmr = setTimeout(() => atStart(true), 160); };
$('t1').oninput = () => { if (+$('t1').value < +$('t0').value + 10) $('t1').value = +$('t0').value + 10; guessNo++; clearTimeout(tmr); tmr = setTimeout(async () => { await seek(tOf('t1')); if (setup) { g.drawImage(vid, 0, 0, cv.width, cv.height); } }, 120); };
$('t1').onchange = () => { clearTimeout(tmr); tmr = setTimeout(async () => { await seek(tOf('t0')); if (setup) { setup.ready = true; drawSetup(); } }, 1200); };
$('cr').oninput = () => { setup.r = +$('cr').value; setup.touched = true; drawSetup(); }; $('find').onclick = () => atStart(true);
const at = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * cv.width / b.width, (e.clientY - b.top) * cv.height / b.height, cv.width / b.width]; };
let drag = null;
cv.addEventListener('pointerdown', e => { if (!setup?.ready) return; const [x, y, k] = at(e), s = setup; drag = Math.hypot(x - s.x - s.r, y - s.y) < 24 * k ? {size: true} : Math.hypot(x - s.x, y - s.y) < s.r + 8 * k ? {dx: s.x - x, dy: s.y - y, tap: [x, y, k]} : {dx: 0, dy: 0, tap: [x, y, k]}; cv.setPointerCapture(e.pointerId); move(e); });
const move = e => { if (!drag || !setup) return; const [x, y] = at(e), s = setup; s.touched = true; if (drag.size) { s.r = Math.max(8, Math.hypot(x - s.x, y - s.y)); $('cr').value = s.r; } else { s.x = x + drag.dx; s.y = y + drag.dy; } drawSetup(); };
cv.addEventListener('pointermove', move); cv.addEventListener('pointercancel', () => { drag = null; });
cv.addEventListener('pointerup', e => { // a tap on the middle of a plate fits the circle to its rim
  const d = drag; drag = null; if (!d?.tap || !setup) return; const [x, y] = at(e); if (Math.hypot(x - d.tap[0], y - d.tap[1]) > 3 * d.tap[2]) return;
  const k = cv.width / wc.width, p = findPlate(grab(), {x: x / k, y: y / k}, true); if (p) { Object.assign(setup, {x: p.x * k, y: p.y * k, r: p.r * k}); $('cr').value = setup.r; drawSetup(); }
});

// ---------- tracking ----------
let stopRun = false, runDone = Promise.resolve(); $('cancel').onclick = () => { stopRun = true; };
$('run').onclick = () => {
  if (!setup) { pause(); setup = {...lastSetup, touched: true}; mode('setup'); atStart(); return; }
  runDone = track();
};
let lastSetup = null;
async function track() {
  clearTimeout(tmr); guessNo++; const s = lastSetup = {...setup}, a = tOf('t0'), b = tOf('t1'), k = cv.width / wc.width; stopRun = false; busy = true; setup = null; res = null; mode('busy'); $('prog').value = 0;
  const job = {W: cv.width, H: cv.height, plateR: s.r, frames: [], start: a, end: b}, back = () => { raw = null; busy = false; setup = s; mode('setup'); };
  let bodyOk = true;
  try {
    say('Loading the body model…'); 
    try { await getModel(f => { $('prog').value = f; say(`Loading the body model, ${Math.round(f * 100)}%`); }); } catch (e) { console.warn(e); bodyOk = false; if (S.src === 'hands') throw Error('The body model didn’t load, and following the hands needs it. Check the connection, or follow the circled plate.'); }
    raw = job; await seek(a); let tr = null, cam = S.steady ? new CameraTracker() : null, last = -1, prev = null, hip = null; const N = Math.max(1, Math.floor((b - a) * S.fps)), w0 = performance.now();
    for (let i = 0; i <= N; i++) {
      if (stopRun) { back(); await atStart(); say('Stopped.'); return; }
      const want = a + (i + .5) / S.fps; if (want > b + 1 / S.fps) break;
      let t = await seek(want); const gr = grab();
      if (t == null) { let d = 0; if (prev) for (let q = 0; q < gr.d.length; q += 37) d += Math.abs(gr.d[q] - prev.d[q]); if (prev && d === 0) continue; t = want; }
      if (t <= last + 1e-4) continue;
      const steps = last < 0 ? 1 : Math.min(4, (t - last) * S.fps);
      last = t; prev = gr; const f = {vt: t, bar: null, lm: null};
      if (!tr) tr = new PlateTracker(gr, s.x / k, s.y / k, s.r / k);
      if (S.src === 'plate') { const p = tr.step(gr, steps); f.bar = {x: p.x * k, y: p.y * k, c: p.c}; }
      if (cam) { const q = f.bar || {x: s.x, y: s.y}, c = cam.step(gr, {x: q.x / k, y: q.y / k, r: s.r / k}); f.cam = {x: c.x * k, y: c.y * k}; }
      if (bodyOk) { f.lm = bodyPoints(wc, {bar: f.bar || {x: s.x, y: s.y}, hip}); if (f.lm) hip = f.lm[34]; }
      if (S.src === 'hands' && f.lm) { const q = [15, 16].map(j => f.lm[j]).filter(p => p.v > .3); if (q.length) f.bar = {x: q.reduce((z, p) => z + p.x, 0) / q.length, y: q.reduce((z, p) => z + p.y, 0) / q.length, c: 1}; }
      job.frames.push(f);
      if (i % 3 === 0) { vt = t; g.drawImage(vid, 0, 0, cv.width, cv.height); overlay(t); if (f.bar) { g.strokeStyle = f.bar.c ? '#ffd23e' : '#ff5f69'; g.lineWidth = 3; g.beginPath(); g.arc(f.bar.x, f.bar.y, s.r, 0, 7); g.stroke(); }
        $('prog').value = i / N; const left = (performance.now() - w0) / (i + 1) * (N - i) / 1000; say(i < 15 ? 'Tracking the bar and body…' : `Tracking the bar and body, about ${left < 60 ? Math.ceil(left) + ' s' : Math.ceil(left / 60) + ' min'} left. Keep this tab open.`); await new Promise(r => setTimeout(r)); }
    }
    busy = false; rep = 0; saved = false; recompute();
    if (res.error) { const m = res.error; back(); await atStart(); say(m, true); return; }
    mode('results'); say(bodyOk ? 'Done. Change the lift, weight or plate size and the numbers update.' : 'Done, but the body model didn’t load, so there is no body position analysis.', !bodyOk);
    await pick(0, false);
  } catch (e) { console.error(e); back(); await atStart(); say(e.message || 'Tracking stopped with an error.', true); }
}

// ---------- results ----------
const tip = $('tip'); const showTip = (e, t) => { tip.textContent = t; tip.hidden = false; const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.min(innerWidth - w - 8, Math.max(8, e.clientX + 14)) + 'px'; tip.style.top = Math.max(8, e.clientY - h - 12) + 'px'; }; const hideTip = () => { tip.hidden = true; };
const inKg = v => S.unit === 'kg' ? v : v * KG, round = v => { const q = S.unit === 'kg' ? 2.5 : 5; return Math.round(v / q) * q; }, wt = v => round(v) + ' ' + S.unit;
const opts = () => { const c = calibrate(sets, S.lift); return {lift: S.lift, load: S.load, slow: S.slow, plateM: S.plateMm / 1000, v1: c?.v1, perRep: c?.perRep, rpe: parseFloat($('myRpe').value) || null, cal: c}; };
function recompute() {
  if (!raw || setup || busy) return; res = analyze(raw, opts());
  if (res.error) { if (!isSample || S.lift !== 'squat') say(res.error, true); $('results').hidden = true; paint(); return; }
  if ($('status').className === 'bad') say(''); if (!isSample) { /* keep status */ } else say('Simulated sample: a paused squat triple. Choose your own video to replace it.');
  $('results').hidden = false; rep = Math.min(rep, res.reps.length - 1); render(); paint();
}
async function pick(i, replay = true) { rep = i; render(); const r = res.reps[i], a = vtOf(Math.max(0, (r.d0 ?? r.s) - Math.round(res.fs * .2))); replay ? play(a, vtOf(Math.min(res.n - 1, r.e + Math.round(res.fs * .3)))) : await go(vtOf(r.iLow)); }
const jump = i => { go(vtOf(i)); cv.scrollIntoView({block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'}); };

const easy = M => M.rough && !$('myRpe').value;
function render() {
  const R = res.reps, o = opts(), M = res.maxes, last = res.last, r = R[rep], rpe = o.rpe ?? last.rpe, rir = Math.max(0, 10 - rpe);
  // headline numbers
  const fig = (k, v, u, s) => el('div', {}, el('div', {class: 'k', text: k}), el('div', {class: 'big'}, v, el('small', {text: u ? ' ' + u : ''})), el('div', {class: 's', text: s}));
  const timed = R.filter(q => q.pause != null), hit = timed.filter(q => q.pause >= S.pauseT - .05), low = rpe <= 5;
  $('nums').replaceChildren(el('h2', {text: `${S.load} ${S.unit} for ${R.length} ${R.length === 1 ? 'rep' : 'reps'}, ` + (low ? 'with five or more left' : rir < .5 ? 'with nothing left' : `with about ${rir} left`)}),
    fig('Last rep speed', fmt(last.mcv), 'm/s', R.length > 1 ? `${Math.round(last.loss * 100)}% slower than the fastest rep` : `peak ${fmt(last.pcv)} m/s`),
    fig(o.rpe ? 'Your RPE' : 'Estimated RPE', (low ? '≤5' : String(rpe)), '', o.rpe ? `speed suggests ${last.rpe <= 5 ? '5 or less' : last.rpe}` : o.cal ? `from your ${o.cal.n} logged sets` : low ? 'an easy set, hard to pin down' : 'give or take 1'),
    fig('Estimated 1RM', String(round(M.one)), S.unit, easy(M) ? `likely ${round(M.low)} or more` : `likely ${round(M.low)} to ${round(M.high)}`),
    timed.length ? fig('Pauses held', `${hit.length} of ${timed.length}`, '', `at least ${S.pauseT} s`) : fig('Peak speed', fmt(Math.max(...R.map(q => q.pcv))), 'm/s', 'fastest moment of the set'));
  const warns = [...res.warn]; if (!res.pose && !isSample) warns.push('No body was found, so there is no body position analysis.');
  if (res.pose?.skew) warns.push(`At this scale the lifter would be about ${fmt(res.pose.height, 1)} m tall. Either the circle or plate diameter is off, which would make every speed wrong, or the phone is very close to the plate. Bar-to-foot distance is left out.`);
  if (M.rough && !o.rpe) warns.push('This set moved fast, well short of failure. Maxes from easy sets are rough. A set at RPE 7 or harder gives a better estimate.');
  $('warn').className = warns.length ? 'warn' : ''; $('warn').replaceChildren(...warns.map(t => el('p', {text: t})));
  // rep table
  const top = Math.max(...R.map(q => q.mcv)), head = ['Rep', 'Mean speed', 'Peak', 'Lost', 'Up', 'Down', 'Pause', 'Range', 'RPE'];
  $('reps').replaceChildren(el('thead', {}, el('tr', {}, ...head.map(h => el('th', {text: h})))), el('tbody', {}, ...R.map((q, i) => { const tr = el('tr', {'aria-selected': i === rep}, el('td', {}, el('button', {text: '▶ ' + q.n, 'aria-label': 'Replay rep ' + q.n, onclick: () => { pick(i); cv.scrollIntoView({block: 'nearest'}); }})),
    ...[fmt(q.mcv) + ' m/s', fmt(q.pcv) + ' m/s', Math.round(q.loss * 100) + '%', fmt(q.tUp) + ' s', q.tDown == null ? '–' : fmt(q.tDown) + ' s', q.pause == null ? '–' : fmt(q.pause) + ' s', Math.round(q.rom * 100) + ' cm', q.rpe <= 5 ? '≤5' : q.rpe].map(t => el('td', {text: t}))); return tr; })));
  speedChart(); pathChart(); pauseRows(timed, hit); body(r, o); maxRows(M); logView(o);
  $('repSeg').replaceChildren(...R.map((q, i) => el('button', {text: 'Rep ' + q.n, 'aria-pressed': i === rep, onclick: () => pick(i, false)}))); $('repSeg').hidden = R.length < 2;
}
const win = () => { const R = res.reps; return [Math.max(0, Math.min(...R.map(q => q.d0 ?? q.s)) - Math.round(res.fs * .6)), Math.min(res.n - 1, R.at(-1).e + Math.round(res.fs * .6))]; };
const nice = (a, b, n) => { const raw = (b - a) / n, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 5, 10].map(k => k * p).find(k => k >= raw), out = []; for (let v = Math.ceil(a / s) * s; v <= b + 1e-9; v += s) out.push(Math.round(v * 1e6) / 1e6); return out; };
function timeChart(id, series, o) {
  const s = $(id), W = s.clientWidth || 600, H = +s.getAttribute('height'), l = 42, r = 8, t = 12, b = 26, [i0, i1] = win(); s.replaceChildren();
  const X = i => l + (i - i0) / (i1 - i0) * (W - l - r), Y = v => t + (o.max - v) / (o.max - o.min) * (H - t - b);
  for (const q of res.reps) { const box = (a, c, fill, op) => sv(s, 'rect', {x: X(a), y: t, width: Math.max(0, X(c) - X(a)), height: H - t - b, fill, opacity: op}); box(q.s, q.e, 'var(--up)', .1); if (q.pause > 0) box(q.d1, q.s, 'var(--dim)', .2); for (const h of q.holds) box(h.i0, h.i1, 'var(--dim)', .2); sv(s, 'text', {x: X((q.s + q.e) / 2), y: t + 12, 'text-anchor': 'middle'}, W / res.reps.length > 90 ? 'Rep ' + q.n : q.n); }
  for (const v of nice(o.min, o.max, o.deg ? 4 : 7)) { sv(s, 'line', {x1: l, x2: W - r, y1: Y(v), y2: Y(v), stroke: 'var(--line)', 'stroke-width': v === 0 ? 1.5 : 1}); sv(s, 'text', {x: l - 7, y: Y(v) + 4, 'text-anchor': 'end'}, v + (o.deg ? '°' : '')); }
  const T = i => i / res.fs; for (const v of nice(0, (i1 - i0) / res.fs, Math.max(3, W / 110))) sv(s, 'text', {x: X(i0 + v * res.fs), y: H - 6, 'text-anchor': 'middle'}, v + ' s');
  for (const q of series) { let d = ''; for (let i = i0; i <= i1; i++) d += (i > i0 ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(Math.max(o.min, Math.min(o.max, q.v[i]))).toFixed(1); sv(s, 'path', {d, fill: 'none', stroke: q.c, 'stroke-width': 2, 'stroke-linejoin': 'round'}); }
  const hl = sv(s, 'line', {class: 'head-line', y1: t, y2: H - b, stroke: 'var(--ink)', 'stroke-width': 1.5}); hl._x = tt => { const i = (tt - res.t0) * res.fs; return i < i0 || i > i1 ? null : X(i); };
  const cr = sv(s, 'line', {y1: t, y2: H - b, stroke: 'var(--dim)', visibility: 'hidden'}), hit = sv(s, 'rect', {x: l, y: 0, width: W - l - r, height: H, fill: 'transparent', class: 'hit'});
  const ix = e => Math.round(i0 + Math.min(1, Math.max(0, (e.clientX - s.getBoundingClientRect().left - l) / (W - l - r))) * (i1 - i0));
  hit.addEventListener('pointermove', e => { const i = ix(e); cr.setAttribute('visibility', 'visible'); cr.setAttribute('x1', X(i)); cr.setAttribute('x2', X(i)); showTip(e, series.map(q => `${o.deg ? Math.round(q.v[i]) + '°' : fmt(q.v[i]) + ' m/s'}  ${q.name}`).join('\n') + `\n${fmt(T(i - i0), 1)} s`); });
  hit.addEventListener('pointerleave', () => { cr.setAttribute('visibility', 'hidden'); hideTip(); }); hit.addEventListener('click', e => jump(ix(e)));
}
function speedChart() { const [a, b] = win(); let lo = 0, hi = 0; for (let i = a; i <= b; i++) { lo = Math.min(lo, res.v[i]); hi = Math.max(hi, res.v[i]); } timeChart('speed', [{name: 'bar speed, up is positive', v: res.v, c: 'var(--up)'}], {min: lo * 1.08, max: hi * 1.18}); }
function pathChart() {
  const s = $('path'), W = s.clientWidth || 500, H = 360, R = res.reps, n = R.length, show = R.slice(Math.max(0, Math.min(rep - 2, n - Math.floor(W / 78)))).slice(0, Math.max(1, Math.floor(W / 78))), cw = W / show.length; s.replaceChildren();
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
    h.addEventListener('pointermove', e => showTip(e, `Rep ${q.n}\n${fmt(q.xRange * 100, 1)} cm side-to-side range\nfinishes ${fmt(Math.abs(q.xNet) * 100, 1)} cm ${q.xNet * 1 >= 0 ? 'forward' : 'back'}` + (q.stick ? `\nslowest at ${Math.round(q.stick.height * 100)}% of the way up, ${fmt(q.stick.v)} m/s` : ''))); h.addEventListener('pointerleave', hideTip);
  }
  const q = R[rep], fb = S.lift === 'bench' ? ['toward the head', 'toward the feet'] : ['forward', 'back'];
  $('pathNote').textContent = `Rep ${q.n}: the bar moves within ${fmt(q.xRange * 100, 1)} cm front to back and finishes ${fmt(Math.abs(q.xNet) * 100, 1)} cm ${q.xNet >= 0 ? fb[0] : fb[1]} of where the drive began.` + (q.stick ? ` The dot marks the sticking point, ${Math.round(q.stick.height * 100)}% of the way up at ${fmt(q.stick.v)} m/s.` : ' No clear sticking point.') + (show.length < n ? ` Showing ${show.length} of ${n} reps.` : '');
}
function pauseRows(timed, hit) {
  const P = S.pauseT, max = Math.max(P * 1.4, .5, ...timed.map(q => q.pause)), where = {squat: 'at the bottom', bench: 'on the chest', deadlift: 'on the floor'}[S.lift];
  const holds = res.reps.flatMap(q => q.holds.map(h => [q, h]));
  $('pauseNote').textContent = !timed.length ? `No stops ${where} to time in this set.` : `Time the bar stays still ${where}. ` + (hit.length === timed.length ? `Every rep reached ${P} s.` : hit.length ? `${timed.length - hit.length} ${timed.length - hit.length === 1 ? 'rep was' : 'reps were'} cut short of ${P} s.` : `No rep reached ${P} s.`);
  const kids = timed.map(q => el('div', {class: 'row'}, el('span', {text: 'Rep ' + q.n}), (() => { const t = el('div', {class: 'trk'}), b = el('b'), u = el('u'); b.style.width = q.pause / max * 100 + '%'; u.style.left = P / max * 100 + '%'; t.append(b, u); return t; })(),
    el('div', {}, el('strong', {text: fmt(q.pause) + ' s'}), el('span', {class: 'r', text: pauseKind(q.pause)}))));
  if (timed.length) kids.push(el('p', {class: 'note', text: `Dashed line: your ${P} s target.`}));
  const moved = timed.filter(q => q.pause >= .3 && q.drift > .015); if (S.lift !== 'deadlift' && timed.some(q => q.pause >= .3)) kids.push(el('p', {class: 'note', style: 'margin-top:10px', text: moved.length ? `The bar drifted during the pause on rep ${moved.map(q => `${q.n} (${fmt(q.drift * 100, 1)} cm)`).join(', ')}. Sinking or heaving there can cost the lift.` : 'The bar stayed still through the pauses, moving 1.5 cm or less.'}));
  for (const [q, h] of holds) kids.push(el('p', {class: 'note', style: 'margin-top:10px', text: `Rep ${q.n} also stopped for ${fmt(h.dur)} s on the way up, ${Math.round(h.height * 100)}% of the way to lockout.`}));
  $('pauses').replaceChildren(...kids);
}
function body(r, o) {
  const P = res.pose, list = checks(res, r, o), word = {good: 'Good', close: 'Borderline', fix: 'Work on this'};
  $('bodyNote').textContent = !P ? 'No body points for this set.' : P.view === 'front' ? 'Film from the side for joint angles and position checks.' : `Rep ${r.n}, measured on the ${P.side} side` + (P.view === 'angled' ? '. The camera is at an angle, so joint angles are approximate.' : '.');
  $('checks').replaceChildren(...list.map(c => el('div', {class: 'check'}, el('strong', {text: c.name}), el('button', {text: 'See it', 'aria-label': 'See ' + c.name + ' in the video', onclick: () => jump(c.i)}), el('div', {style: 'grid-column:1/-1'}, c.value, c.state !== 'info' ? el('span', {class: 'tag ' + c.state, text: '  ' + word[c.state]}) : ''), el('p', {text: c.note}))));
  const A = P && P.view !== 'front'; $('angles').style.display = A ? '' : 'none'; if (!A) return $('angKey').replaceChildren();
  const ser = S.lift === 'bench' ? [{name: 'elbow', v: P.elbow, c: 'var(--down)'}] : [{name: 'knee', v: P.knee, c: 'var(--down)'}, {name: 'hip', v: P.hip, c: 'var(--up)'}];
  $('angKey').replaceChildren(...ser.map(q => { const i = el('i'); i.style.background = q.c; return el('span', {}, i, q.name[0].toUpperCase() + q.name.slice(1) + ' angle'); })); timeChart('angles', ser, {min: 20, max: 190, deg: true});
}
function maxRows(M) {
  const T = +$('target').value, rows = M.table.map(q => { const f = pctOfMax(q.reps + 10 - T); return {n: q.reps, v: M.one * f, lo: M.low * f, hi: M.high * f}; }), top = rows[0].hi;
  $('maxNote').textContent = T === 10 ? 'The most you would expect for each rep count today, rounded to loadable plates.' : `Working weights that should feel like RPE ${T} today.`;
  $('maxes').replaceChildren(...rows.map(q => { const t = el('div', {class: 'trk'}), b = el('b'); b.style.width = q.v / top * 100 + '%'; t.append(b); return el('div', {class: 'row'}, el('span', {text: q.n + (q.n === 1 ? ' rep' : ' reps')}), t, el('div', {}, el('strong', {text: wt(q.v)}), el('span', {class: 'r', text: easy(M) ? `${round(q.lo)} or more` : `${round(q.lo)} to ${round(q.hi)}`}))); }));
}
$('target').oninput = () => maxRows(res.maxes);

// ---------- log ----------
let col = null, localOnly = true;
const sortSets = a => a.sort((p, q) => q.at < p.at ? -1 : 1);
const storeLocal = () => { try { localStorage.setItem('lift-log', JSON.stringify(sets)); } catch {} };
try { sets = JSON.parse(localStorage.getItem('lift-log') || '[]'); } catch {}
const put = s => col ? col.doc(s.id).set(s) : Promise.resolve(storeLocal()), drop = s => col ? col.doc(s.id).delete() : Promise.resolve(storeLocal());
$('save').onclick = async () => {
  if (isSample || saved || !res?.reps?.length) return; const b = $('save'); b.disabled = true; const o = opts();
  const s = {id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date().toISOString(), lift: S.lift, kg: +inKg(S.load).toFixed(2), reps: res.reps.length, lastV: +res.last.mcv.toFixed(3), bestV: +res.best.toFixed(3), rpe: res.last.rpe, myRpe: o.rpe, oneKg: +inKg(res.maxes.one).toFixed(1), pauses: res.reps.map(q => q.pause == null ? null : +q.pause.toFixed(2))};
  sets = sortSets([...sets, s]); try { await put(s); saved = true; } catch { sets = sets.filter(q => q.id !== s.id); say('The set was not saved. Try again.', true); } recompute();
};
let removed = null; const remove = async s => { sets = sets.filter(q => q.id !== s.id); try { await drop(s); removed = s; $('undo').hidden = false; } catch { sets = sortSets([...sets, s]); say('The set was not removed. Try again.', true); } recompute(); };
$('undoBtn').onclick = async () => { const s = removed; if (!s) return; $('undo').hidden = true; removed = null; sets = sortSets([...sets, s]); try { await put(s); } catch { sets = sets.filter(q => q.id !== s.id); say('The set could not be put back.', true); } recompute(); };
function logView(o) {
  const b = $('save'), v1 = o.v1 ?? LIFTS[S.lift].v1, p = profile(sets, S.lift, v1), mine = sets.filter(s => s.lift === S.lift), w = kg => (Math.round((S.unit === 'kg' ? kg : kg / KG) * 2) / 2) + ' ' + S.unit;
  b.disabled = isSample || saved; b.textContent = saved ? 'Saved' : 'Save this set';
  const cals = mine.filter(s => s.myRpe >= 6).length;
  $('logNote').textContent = isSample && !sets.length ? 'Sets from your own videos are saved here. With your own RPE on four or more, the estimates switch to your personal speeds.' : o.cal ? `RPE now uses your own speeds: ${fmt(o.cal.v1)} m/s at a max, ${fmt(o.cal.perRep, 3)} m/s more per rep left.` : `Set “Your RPE” before saving. ${cals} of the 4 ${LIFTS[S.lift].name.toLowerCase()} sets needed for personal estimates${cals >= 4 ? ', but they need a wider spread of RPEs' : ''}.`;
  $('profile').replaceChildren(p ? el('p', {style: 'margin-bottom:14px', text: `Load and speed across ${p.n} ${LIFTS[S.lift].name.toLowerCase()} sets point to a 1RM of ${w(p.one)}.`}) : '');
  $('log').replaceChildren(...(mine.length ? [el('thead', {}, el('tr', {}, ...['Date', 'Set', 'Last rep', 'RPE', '1RM', ''].map(t => el('th', {text: t})))), el('tbody', {}, ...mine.slice(0, 40).map(s => el('tr', {}, ...[new Date(s.at).toLocaleDateString(undefined, {day: 'numeric', month: 'short'}), `${w(s.kg)} × ${s.reps}`, fmt(s.lastV) + ' m/s', s.myRpe ? s.myRpe + ' (yours)' : s.rpe, w(s.oneKg)].map(t => el('td', {text: t})), el('td', {}, el('button', {text: 'Remove', onclick: () => remove(s)})))))] : []));
}
$('csv').onclick = async () => {
  const rows = [['time_s', 'height_m', 'forward_m', 'speed_m_s', 'rep', ...(res.pose ? ['knee_deg', 'hip_deg', 'elbow_deg', 'torso_lean_deg'] : [])]], P = res.pose, d = P?.face || 1;
  for (let i = 0; i < res.n; i++) rows.push([(i / res.fs).toFixed(3), (res.y[i] - res.y[0]).toFixed(4), ((res.x[i] - res.x[0]) * d).toFixed(4), res.v[i].toFixed(4), res.reps.find(q => i >= (q.d0 ?? q.s) && i <= q.e)?.n ?? '', ...(P ? [P.knee, P.hip, P.elbow, P.lean].map(a => a[i].toFixed(1)) : [])]);
  try { await dl.save({filename: `${S.lift}-${S.load}${S.unit}.csv`, data: new Blob([rows.map(r => r.join(',')).join('\n')], {type: 'text/csv'})}); } catch {}
};
let dl = null;
window.claude?.use?.('downloads').then(d => { dl = d; $('csv').hidden = !d; }).catch(() => {});
(async () => {
  const u = await window.claude?.use?.('user'), db = await window.claude?.use?.('db'); if (!u || !db) return; const id = await u.id(); if (!id) return;
  const c = db.collection('data/users/' + id), here = sets; let first = true;
  c.onSnapshot(s => { if (s.metadata?.fromCache && !s.docs.length) return; col = c; sets = sortSets(s.docs.map(d => ({...d.data()})).filter(d => d.lift && d.at));
    if (first) { first = false; for (const q of here) if (!sets.some(z => z.id === q.id)) c.doc(q.id).set(q).catch(() => {}); try { localStorage.removeItem('lift-log'); } catch {} }
    recompute(); }, () => {});
})().catch(() => {});

function showSample() { pause(); guessNo++; setup = null; isSample = true; raw = sampleSet(); rep = 0; saved = false; Object.assign(S, {lift: 'squat', unit: 'kg', load: 160, pauseT: .8, barW: 20, collars: true, plateMm: 450, slow: 1}); $('myRpe').value = ''; fitCanvas(raw.W, raw.H); showSettings(); mode('results'); recompute(); go(vtOf(res.reps[0].iLow)); }
$('sampleBtn').onclick = async () => { if (busy) { stopRun = true; await runDone; } showSample(); };
let wid = 0; const ro = new ResizeObserver(() => { const w = $('speed').clientWidth + $('barbell').clientWidth; if (w !== wid) { wid = w; drawBarbell(); if (res?.reps?.length && !$('results').hidden) { speedChart(); pathChart(); body(res.reps[rep], opts()); paint(); } } }); ro.observe(document.body);
showSample(); document.fonts?.ready.then(paint);
