import test from 'node:test';
import assert from 'node:assert/strict';
import {alike, bridge, differ, fits, settleBody, shiftBy} from '../site/bench.js';

// A body with its neck at x, y and the head pointing dir degrees clockwise from up. Torso 100 px. hands: how far they are held out to the front.
const body = (x, y, dir, hands = 80, off = 0) => {
  const a = dir * Math.PI / 180, at = (u, v) => ({x: x + u * Math.cos(a) - v * Math.sin(a) + off, y: y + u * Math.sin(a) + v * Math.cos(a) + off, v: .9}), lm = Array.from({length: 35}, () => at(0, -30));
  lm[11] = at(12, 0); lm[12] = at(-12, 0); lm[23] = at(9, 100); lm[24] = at(-9, 100); lm[25] = at(9, 150); lm[26] = at(-9, 150); for (let i = 27; i < 33; i++) lm[i] = at(0, 200); lm[33] = at(0, 0); lm[34] = at(0, 100);
  for (const i of [13, 14]) lm[i] = {x: lm[i - 2].x, y: lm[i - 2].y - hands / 2, v: .9}; for (let i = 15; i < 23; i++) lm[i] = {x: lm[11].x, y: lm[11].y - hands, v: .9}; return lm;
};
const LYING = -90, many = (n, make) => Array.from({length: n}, (_, i) => make(i));

test('somebody standing over the bench never fits', () => {
  const want = body(300, 300, LYING), me = body(306, 303, LYING); assert.equal(fits([body(330, 210, 0)], want), null); assert.ok(differ(fits([body(330, 210, 0), me], want).lm, me) < 1e-9);
});
test('a small person behind the bench never fits, however close they stand', () => {
  const want = body(300, 300, LYING), behind = body(330, 290, 0).map(p => ({x: 330 + (p.x - 330) * .35, y: 300 + (p.y - 290) * .35, v: .9})); assert.ok(differ(behind, want) < .6); assert.equal(alike(behind, want), false); assert.equal(fits([behind], want, 9), null);
});
test('arms are kept when they move with the bar, and dropped when they do not', () => {
  const F = own => many(60, i => { const h = 60 + 40 * Math.cos(i / 5); return {t: i / 10, lm: body(300, 300, LYING, own ? h : 90), bar: {x: 300, y: 300 - h, c: 1}}; });
  assert.ok(settleBody(F(true)).every(q => q.lm[15].v > .3)); const out = settleBody(F(false)); assert.ok(out.every(q => q.lm[15].v === 0 && q.lm[13].v === 0)); assert.ok(out.every(q => q.lm[33].v > .3));
});
test('short gaps are filled without arms, following the camera, and long ones stay blank', () => {
  const at = (t, x) => ({t, x, y: 0, lm: shiftBy(body(300, 300, LYING), x, 0)}), F = [at(0, 0), at(1, 20), at(4, 20)], got = bridge(F, [{t: .5, x: 10, y: 0}, {t: 2.5, x: 20, y: 0}]);
  assert.equal(got.length, 1); assert.ok(Math.abs(got[0].lm[33].x - 310) < 1e-6); assert.equal(got[0].lm[15].v, 0);
});
