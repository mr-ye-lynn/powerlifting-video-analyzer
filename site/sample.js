// A simulated paused squat set, so the page opens on a working analysis.
export function sampleSet() {
  const W = 960, H = 720, px = 300, fps = 30, ground = 660, heelX = 440; // px per metre
  const shank = .43, thigh = .44, torso = .50, midX = .10;
  const body = d => { // d: 0 standing, 1 bottom
    const a = d * 33 * Math.PI / 180, b = d * 97 * Math.PI / 180;
    const ank = [0, .08], kn = [shank * Math.sin(a), .08 + shank * Math.cos(a)], hp = [kn[0] - thigh * Math.sin(b), kn[1] + thigh * Math.cos(b)];
    const sx = midX + .01 * d + .01, l = Math.asin(Math.max(-1, Math.min(1, (sx - hp[0]) / torso))), sh = [hp[0] + torso * Math.sin(l), hp[1] + torso * Math.cos(l)];
    return {ank, kn, hp, sh, l};
  };
  const top = body(0).sh[1], low = body(1).sh[1], ROM = top - low;
  const depthFor = drop => { let a = 0, b = 1; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (top - body(m).sh[1] < drop) a = m; else b = m; } return (a + b) / 2; };
  const shape = f => { const c = [0]; for (let i = 1; i <= 400; i++) c.push(c[i - 1] + f((i - .5) / 400)); return u => { const k = Math.min(399, Math.max(0, u * 400)), i = k | 0; return (c[i] + (c[i + 1] - c[i]) * (k - i)) / c[400]; }; };
  const down = shape(u => Math.sin(Math.PI * u) ** .8);
  const specs = [{dn: 1.55, hold: 1.05, v: .41, dip: .30}, {dn: 1.6, hold: .9, v: .37, dip: .42}, {dn: 1.7, hold: .45, v: .31, dip: .58}];
  const seg = []; let t = .8;
  for (const q of specs) { const up = shape(u => Math.sin(Math.PI * u) ** .7 * (1 - q.dip * Math.exp(-(((u - .46) / .13) ** 2)))), T = ROM / q.v; seg.push({...q, t, up, T}); t += q.dn + q.hold + T + 1.1; }
  const dur = t + .2; let seed = 7; const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - .5);
  const frames = [];
  for (let k = 0; k < dur * fps; k++) {
    const tt = k / fps; let drop = 0, up = 0;
    for (const q of seg) { const u = tt - q.t; if (u < 0) break; drop = u < q.dn ? ROM * down(u / q.dn) : u < q.dn + q.hold ? ROM : u < q.dn + q.hold + q.T ? ROM * (1 - q.up((u - q.dn - q.hold) / q.T)) : 0; up = u > q.dn + q.hold && drop > 0 ? 1 : 0; }
    const d = depthFor(drop), b = body(d), h = drop / ROM, sway = up * .035 * Math.sin(Math.PI * h) - (1 - up) * .008 * Math.sin(Math.PI * h);
    const bar = [b.sh[0] - .03 + sway, b.sh[1] - .01], sh = [b.sh[0] + sway, b.sh[1]], head = [sh[0] + .06 + .05 * Math.sin(b.l), sh[1] + .2];
    const wr = [bar[0] + .05, bar[1] - .03], el = [bar[0] - .1, bar[1] - .24];
    const P = (p, dx = 0, dy = 0) => ({x: heelX + (p[0] + dx) * px + rnd() * 1.1, y: ground - (p[1] + dy) * px + rnd() * 1.1, v: .95});
    const lm = []; const both = (i, p, o = .018) => { lm[i] = P(p); lm[i + 1] = P(p, o, .006); };
    lm[0] = P(head, .1, 0);
    [[1, .075, .035], [2, .065, .035], [3, .055, .035], [4, .078, .037], [5, .07, .037], [6, .06, .037], [7, .0, .015], [8, .01, .017], [9, .08, -.045], [10, .085, -.043]].forEach(([i, x, y]) => lm[i] = P(head, x, y));
    both(11, sh); both(13, el); both(15, wr); both(17, [wr[0] + .05, wr[1] + .03]); both(19, [wr[0] + .06, wr[1] + .05]); both(21, [wr[0] + .03, wr[1] + .05]);
    both(23, b.hp); both(25, b.kn); both(27, b.ank); both(29, [-.05, .025]); both(31, [.2, .02]);
    const mid = (a, c) => ({x: (a.x + c.x) / 2, y: (a.y + c.y) / 2, v: .95}); lm[33] = mid(lm[11], lm[12]); lm[34] = mid(lm[23], lm[24]);
    frames.push({vt: tt, bar: {x: heelX + bar[0] * px + rnd() * .5, y: ground - bar[1] * px + rnd() * .5, c: 1}, lm});
  }
  return {W, H, plateR: .225 * px, frames, start: 0, end: dur, ground, sample: true, truth: {rom: ROM, specs}};
}
