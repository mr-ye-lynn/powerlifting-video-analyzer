// Finds everybody in a picture at once, whichever way up they are: RTMO, a people model that runs in the browser.
// The body model in app.js is made for one upright person and mixes up someone lying down with whoever stands over them.
import {fromModel, oneEach} from './lifter.js';
const SIDE = 640, BYTES = 2e7, c = document.createElement('canvas'), g = c.getContext('2d', {willReadFrequently: true}); c.width = c.height = SIDE;
let ready = null, loading = null;
export function loadFinder(on = () => {}) {
  return ready ? Promise.resolve(ready) : loading ||= (async () => {
    const ort = await import('./lib/ort.wasm.bundle.min.mjs'); ort.env.wasm.wasmPaths = {wasm: new URL('./lib/ort-wasm-simd-threaded.wasm', import.meta.url).href}; ort.env.wasm.numThreads = 1; // more would need workers the hosted page may not allow
    const r = await fetch(new URL('./lib/people.onnx', import.meta.url)); if (!r.ok) throw Error('The people model could not be loaded.'); const rd = r.body.getReader(), parts = []; let n = 0;
    for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); n += value.length; on(Math.min(1, n / BYTES)); }
    return ready = {ort, run: await ort.InferenceSession.create(new Uint8Array(await new Blob(parts).arrayBuffer()), {executionProviders: ['wasm']})};
  })().finally(() => { loading = null; });
}
// Everybody in this part of the picture, each once, as 35 points in picture pixels. draw: puts the whole picture on a canvas.
// turn: 1 or -1 looks with the picture turned a quarter clockwise or back, which helps with someone lying down who is half hidden.
export async function findPeople(draw, {x, y, w, h}, sure = .15, turn = 0) {
  const {ort, run} = await loadFinder(), k = SIDE / Math.max(w, h); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgb(114,114,114)'; g.fillRect(0, 0, SIDE, SIDE); g.save(); if (turn) { g.translate(SIDE / 2, SIDE / 2); g.rotate(turn * Math.PI / 2); g.translate(-SIDE / 2, -SIDE / 2); } g.beginPath(); g.rect(0, 0, w * k, h * k); g.clip(); g.transform(k, 0, 0, k, -x * k, -y * k); draw(g); g.restore();
  const px = g.getImageData(0, 0, SIDE, SIDE).data, n = SIDE * SIDE, v = new Float32Array(3 * n); for (let i = 0, j = 0; i < n; i++, j += 4) { v[i] = px[j + 2]; v[n + i] = px[j + 1]; v[2 * n + i] = px[j]; } // blue, green, red
  const C = SIDE / 2, back = (u, v) => turn ? [C + turn * (v - C), C - turn * (u - C)] : [u, v];
  const out = await run.run({[run.inputNames[0]]: new ort.Tensor('float32', v, [1, 3, SIDE, SIDE])}), D = out.dets, K = out.keypoints, list = [];
  for (let i = 0; i < D.dims[1]; i++) { const s = D.data[i * 5 + 4]; if (s > sure) list.push(fromModel(Array.from({length: 17}, (_, j) => { const o = (i * 17 + j) * 3, [u, v] = back(K.data[o], K.data[o + 1]); return [x + u / k, y + v / k, K.data[o + 2]]; }), s)); }
  return oneEach(list);
}
