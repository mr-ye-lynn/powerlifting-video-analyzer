// Turns a tracked set into a short string and back, so an old lift can be opened and replayed. No browser-only code.
const near = v => Math.round(v);
// Body points are measured on some frames; the ones between are filled in, in a straight line.
export function fillBodies(F) { let a = -1; F.forEach((f, i) => { if (!f.lm) return; if (a >= 0 && i - a > 1 && f.vt - F[a].vt < .2) for (let j = a + 1; j < i; j++) { const u = (F[j].vt - F[a].vt) / (f.vt - F[a].vt); F[j].lm = F[a].lm.map((p, n) => ({x: p.x + (f.lm[n].x - p.x) * u, y: p.y + (f.lm[n].y - p.y) * u, v: Math.min(p.v, f.lm[n].v)})); F[j].filled = true; } a = i; }); return F; }
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export async function pack(raw) {
  const F = raw.frames, q = 4, o = {v: 1, n: F.length}; for (const k of ['W', 'H', 'plateR', 'k', 'by', 'scaleBy', 'start', 'end']) if (raw[k] != null) o[k] = typeof raw[k] === 'number' ? +raw[k].toFixed(4) : raw[k];
  let t = 0; o.t = F.map(f => { const v = near(f.vt * 1e4) - t; t += v; return v; });
  // differences from the last value kept: small numbers squeeze well
  const run = (list, n) => { const was = Array(n).fill(0); return list.map(r => r && r.map((v, i) => { const d = v - was[i]; was[i] = v; return d; })); };
  o.bar = run(F.map(f => f.bar ? [near(f.bar.x * q), near(f.bar.y * q), near(f.bar.c * 100)] : null), 3); if (F.some(f => f.cam)) o.cam = run(F.map(f => f.cam ? [near(f.cam.x * q), near(f.cam.y * q)] : null), 2);
  const e = F.find(f => f.ends); if (e) { o.size = e.ends.map(z => [+z.r.toFixed(1), +z.k.toFixed(3)]); o.ends = run(F.map(f => f.ends ? f.ends.flatMap(z => [near(z.x * q), near(z.y * q)]) : null), 4); }
  o.lm = run(F.map(f => f.lm && !f.filled ? f.lm.flatMap(p => [near(p.x * 2), near(p.y * 2), near(p.v * 20)]) : null), 105);
  const z = await pipe(new TextEncoder().encode(JSON.stringify(o)), new CompressionStream('gzip')); let s = ''; for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192)); return btoa(s);
}
export async function unpack(str) {
  const o = JSON.parse(new TextDecoder().decode(await pipe(Uint8Array.from(atob(str), c => c.charCodeAt(0)), new DecompressionStream('gzip')))); if (o.v !== 1) throw Error('This lift was saved by a newer version of the app.');
  const sum = (list, n) => { const was = Array(n).fill(0); return list.map(r => r && r.map((d, i) => was[i] += d)); }, bar = sum(o.bar, 3), cam = o.cam && sum(o.cam, 2), ends = o.ends && sum(o.ends, 4), lm = sum(o.lm, 105); let t = 0;
  const frames = o.t.map((d, i) => { t += d; const b = bar[i], f = {vt: t / 1e4, bar: b ? {x: b[0] / 4, y: b[1] / 4, c: b[2] / 100} : null, lm: null}; if (cam) f.cam = cam[i] ? {x: cam[i][0] / 4, y: cam[i][1] / 4} : {x: 0, y: 0};
    if (ends?.[i]) f.ends = o.size.map(([r, k], j) => ({x: ends[i][2 * j] / 4, y: ends[i][2 * j + 1] / 4, r, k})); const p = lm[i]; if (p) f.lm = Array.from({length: 35}, (_, j) => ({x: p[3 * j] / 2, y: p[3 * j + 1] / 2, v: p[3 * j + 2] / 20})); return f; });
  const raw = {frames: fillBodies(frames)}; for (const k of ['W', 'H', 'plateR', 'k', 'by', 'scaleBy', 'start', 'end']) if (o[k] != null) raw[k] = o[k]; return raw;
}
