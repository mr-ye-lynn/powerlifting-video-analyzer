// Draws the coach panel on a canvas. The page and the saved video share it, so what you see is what you save.
export const C = {good: '#a8f02c', close: '#ffae1f', fix: '#ff3d8b', info: '#b9a2ff', wait: '#6b6779', up: '#1fe0f2', down: '#ff3d8b', ink: '#ffffff', dim: '#c3c0cf', line: '#6a6678'};
const BIG = '"Barlow Condensed","Arial Narrow",Arial,sans-serif', TXT = 'Barlow,"Helvetica Neue",Arial,sans-serif';
export const FONTS = ['700 40px "Barlow Condensed"', '600 16px Barlow', '500 16px Barlow'];
// Side: one column. Top: two columns. Sizes are in design units and scale to fit.
export const SIDE = {w: 400, h: 1120}, TOP = {w: 920, h: 610};

export function drawPanel(g, D, X, Y, W, top) {
  const k = W / (top ? TOP.w : SIDE.w), w = top ? TOP.w : SIDE.w, h = top ? TOP.h : SIDE.h, hits = [];
  g.save(); g.translate(X, Y); g.scale(k, k);
  const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#33313f'); bg.addColorStop(.6, '#413d4e'); bg.addColorStop(1, '#4b3a50'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.textBaseline = 'alphabetic';
  const t = (s, x, y, size, c = C.ink, o = {}) => { g.font = `${o.big ? 700 : o.w || 600} ${size}px ${o.big ? BIG : TXT}`; g.fillStyle = c; g.textAlign = o.a || 'left'; g.fillText(s, x, y, o.max); const m = g.measureText(s).width; g.textAlign = 'left'; return o.max ? Math.min(m, o.max) : m; };
  const box = (x, y, a, b, c) => { g.fillStyle = c; g.fillRect(x, y, a, b); };
  const head = (x, y, a, s, right) => { t(s, x, y, 17); if (right) t(right, x + a, y, 14, C.dim, {a: 'right', w: 500}); box(x, y + 7, a, 1, C.line); box(x, y + 6, 34, 2.5, C.up); return y + 12; };
  const col = s => C[s] || C.wait;

  const header = (x, y, a) => {
    const sc = D.score == null ? '–' : String(D.score), q = t('/100', x + a, y + 46, 18, C.up, {a: 'right'}), m = t(sc, x + a - q - 4, y + 46, 62, C.ink, {big: 1, a: 'right'});
    t(D.title.toUpperCase(), x, y + 38, 42, C.ink, {big: 1, max: a - q - m - 22}); t(D.sub, x, y + 62, 15, C.dim, {w: 500, max: a - 90});
    const lw = t(D.load, x, y + 97, 27, C.ink, {big: 1}); g.save(); g.translate(x + lw + 14, y + 72); for (const [c, bx, by, bw, bh] of D.bar(a - lw - 14, 32)) { box(bx, by, bw, bh, c); } g.restore();
    return y + 112;
  };
  const phases = (x, y, a) => { const n = D.phases.length, s = (a - 6 * (n - 1)) / n; D.phases.forEach((p, j) => { const on = j === D.phase; box(x + j * (s + 6), y, s, 29, on ? C.up : '#ffffff24'); t(p, x + j * (s + 6) + s / 2, y + 20, 15, on ? '#12202a' : C.ink, {a: 'center', max: s - 6}); }); return y + 38; };
  const reps = (x, y, a) => {
    const max = 5, n = Math.min(max, D.reps.length), from = Math.max(0, Math.min(D.cur - 2, D.reps.length - n)), s = (a - 6 * (Math.max(3, n) - 1)) / Math.max(3, n);
    for (let j = 0; j < n; j++) { const q = D.reps[from + j], x0 = x + j * (s + 6), on = from + j === D.cur; g.strokeStyle = on ? C.up : C.line; g.lineWidth = on ? 2.5 : 1; g.strokeRect(x0 + 1, y + 1, s - 2, 56);
      t('rep ' + (from + j + 1), x0 + 8, y + 19, 14, C.dim); t(q.score == null ? '–' : String(q.score), x0 + s - 8, y + 41, 31, C.ink, {big: 1, a: 'right'});
      const m = q.states.length, u = (s - 16) / (m || 1); q.states.forEach((c, z) => box(x0 + 8 + z * u, y + 47, u - 1.5, 5, col(c))); hits.push({i: from + j, x: X + x0 * k, y: Y + y * k, w: s * k, h: 58 * k}); }
    return y + 84;
  };
  const chart = (x, y, a) => {
    y = head(x, y, a, D.lift === 'deadlift' ? 'Bar height off the floor' : 'Bar height above the bottom', `${D.now.toFixed(1)} of ${D.total.toFixed(1)} s`) + 8;
    const l = x + 34, r = x + a, H = 104, {y: Ys, v, n, i, marks, top: hi, lo} = D.chart, step = Math.max(1, Math.floor(n / 260)), px = q => l + q / (n - 1) * (r - l), py = q => y + H - Math.max(0, (Ys[q] - lo) / (hi - lo)) * (H - 20);
    box(l, y, r - l, H, '#ffffff12'); t('cm', x, y + 12, 13, C.dim, {w: 500}); t(String(Math.round((hi - lo) * 100)), x, y + 26, 13, C.dim, {w: 500}); t('0', x, y + H, 13, C.dim, {w: 500});
    marks.forEach((m, j) => { if (j) box(px(m), y, 1, H, '#ffffff33'); t(String(j + 1), px(m) + 4, y + 14, 13, C.ink); });
    const trace = b => { g.beginPath(); for (let q = 0; q <= b; q += step) g.lineTo(px(q), py(q)); g.lineTo(px(b), py(b)); };
    g.lineJoin = 'round'; trace(n - 1); g.strokeStyle = '#8d899b'; g.lineWidth = 1.5; g.stroke();
    trace(i); g.lineTo(px(i), y + H); g.lineTo(l, y + H); g.fillStyle = C.up + '55'; g.fill(); trace(i); g.strokeStyle = C.up; g.lineWidth = 2.5; g.stroke();
    const b = y + H + 32, vm = D.chart.vm; t('m/s', x, b, 13, C.dim, {w: 500}); for (let q = 0; q <= i; q += step) { const z = Math.min(1, Math.abs(v[q]) / vm) * 24; box(px(q), b - z, Math.max(1, (r - l) * step / n + .4), z, v[q] >= 0 ? C.up : C.down); } box(l, b, r - l, 1, C.line);
    box(px(i) - 1, y, 2, H + 32, C.ink); g.beginPath(); g.arc(px(i), py(i), 5, 0, 7); g.fillStyle = C.up; g.fill(); g.lineWidth = 1.5; g.strokeStyle = C.ink; g.stroke();
    return b + 12;
  };
  const speed = (x, y, a) => {
    const s = Math.abs(D.speed), still = s < .03, m = t((still ? 0 : s).toFixed(2), x, y + 56, 70, C.ink, {big: 1}), x1 = x + m + 14, up = D.speed > 0; t('m/s', x1, y + 56, 18);
    if (!still) { g.beginPath(); const c = y + 22, d = up ? -1 : 1; g.moveTo(x1, c - d * 9); g.lineTo(x1 + 26, c - d * 9); g.lineTo(x1 + 13, c + d * 11); g.fillStyle = up ? C.up : C.down; g.fill(); }
    t('bar speed now', x1 + 44, y + 25, 16, C.dim, {max: x + a - x1 - 44}); t(still ? 'bar still' : up ? 'bar rising' : 'bar lowering', x1 + 44, y + 47, 17, still || up ? C.up : C.down); return y + 84;
  };
  const nums = (x, y, a, cols) => { y = head(x, y, a, `Rep ${D.cur + 1} numbers`) + 2; const s = a / cols; D.nums.forEach(([n, v], j) => { const xx = x + j % cols * s, yy = y + Math.floor(j / cols) * 43; t(n, xx, yy + 14, 13.5, C.dim, {w: 500, max: s - 6}); t(v, xx, yy + 35, 22, C.ink, {big: 1, max: s - 6}); }); return y + Math.ceil(D.nums.length / cols) * 43 + 18; };
  const liveRows = (x, y, a) => {
    if (!D.live.length) { t(D.hint, x, y + 12, 15, C.dim, {w: 500, max: a}); return y + 42; } y = head(x, y, a, 'Live', 'now') + 4; let n = 0;
    for (const q of D.live) { if (q.at) { g.beginPath(); g.arc(x + 10, y + 12, 9.5, 0, 7); g.fillStyle = col(q.state); g.fill(); t(String(++n), x + 10, y + 17.5, 16, '#15151c', {big: 1, a: 'center'}); } else { g.beginPath(); g.arc(x + 10, y + 12, 3.5, 0, 7); g.fillStyle = col(q.state); g.fill(); } t(q.name, x + 29, y + 18, 16.5); t(q.value, x + a, y + 19, 23, col(q.state), {big: 1, a: 'right'}); y += 26; }
    return y + 18;
  };
  const checkRows = (x, y, a) => { if (!D.checks.length) return y; y = head(x, y, a, `Rep ${D.cur + 1} checks`, 'scored') + 4; for (const q of D.checks) { const wait = q.state === 'wait'; box(x, y + 6, 11, 11, col(q.state)); t(q.name, x + 20, y + 17, 15.5, wait ? '#a5a1b3' : C.ink, {w: 500, max: a - 125}); t(wait ? 'waiting' : q.value, x + a, y + 17, 15.5, wait ? '#a5a1b3' : col(q.state), {a: 'right', max: 105}); y += 23; } return y + 8; };
  const tip = (x, y, a) => { if (!D.tip) return y; box(x, y, a, 38, col(D.tip.state)); t(D.tip.text, x + 12, y + 25, 16, '#15151c', {max: a - 24}); return y + 62; };

  if (top) {
    let y = reps(18, phases(18, header(18, 10, 420), 420), 420); y = chart(18, y, 420); y = tip(18, y + 2, 420); nums(18, y + (D.tip ? 0 : 20), 420, 4);
    y = speed(474, 10, 428); y = liveRows(474, y + 18, 428); checkRows(474, y, 428);
  } else {
    let y = reps(18, phases(18, header(18, 10, 364), 364), 364); y = chart(18, y, 364); y = speed(18, y, 364); y = tip(18, y, 364); y = nums(18, y + (D.tip ? 0 : 20), 364, 4); y = liveRows(18, y, 364); checkRows(18, y, 364);
  }
  g.restore(); return hits;
}
