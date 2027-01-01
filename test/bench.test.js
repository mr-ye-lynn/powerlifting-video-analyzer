import test from 'node:test';
import assert from 'node:assert/strict';
import {agree, bridge, differ, fits, heading, isFlat, isLying, settleBody, shiftBy, strip} from '../site/bench.js';

// A body with its neck at x, y and the head pointing dir degrees clockwise from up. Torso 100 px. hands: how far they are held out to the front.
const body = (x, y, dir, hands = 80, off = 0) => {
  const a = dir * Math.PI / 180, at = (u, v) => ({x: x + u * Math.cos(a) - v * Math.sin(a) + off, y: y + u * Math.sin(a) + v * Math.cos(a) + off, v: .9}), lm = Array.from({length: 35}, () => at(0, -30));
  lm[11] = at(12, 0); lm[12] = at(-12, 0); lm[23] = at(9, 100); lm[24] = at(-9, 100); lm[25] = at(9, 150); lm[26] = at(-9, 150); for (let i = 27; i < 33; i++) lm[i] = at(0, 200); lm[33] = at(0, 0); lm[34] = at(0, 100);
  for (const i of [13, 14]) lm[i] = {x: lm[i - 2].x, y: lm[i - 2].y - hands / 2, v: .9}; for (let i = 15; i < 23; i++) lm[i] = {x: lm[11].x, y: lm[11].y - hands, v: .9}; return lm;
};
const LYING = -90, tap = {x: 330, y: 300}, many = (n, make) => Array.from({length: n}, (_, i) => make(i));

test('a strip of the picture maps back to the right place', () => {
  const s = strip({x: 300, y: 200}, 90, 50), chest = s.to(.5, .34), up = s.to(.5, 0); assert.ok(Math.hypot(chest.x - 300, chest.y - 200) < 1e-6); assert.ok(up.x > 300 && Math.abs(up.y - 200) < 1e-6); // head to the right
});
test('the body most looks agree on wins over the spotter drawn on the same legs', () => {
  const seen = [...many(6, i => body(300, 300, LYING, 80, i)), ...many(3, i => body(330 + 9 * i, 210, 10 * i))], got = agree(seen, tap);
  assert.ok(isFlat(got.lm)); assert.ok(differ(got.lm, seen[0]) < .1); assert.ok(got.votes > 3);
});
test('the near plate settles which end the head is', () => {
  const seen = [...many(3, i => body(300, 300, LYING, 80, i)), ...many(4, i => body(400, 300, 90, 80, i))]; // the second lot is the same trunk, head to foot
  assert.ok(heading(agree(seen, tap, {x: 250, y: 220}).lm) < 0); assert.ok(heading(agree(seen, tap, {x: 450, y: 220}).lm) > 0);
});
test('who counts as lying on a bench', () => {
  const lie = {lm: body(300, 300, LYING), votes: 6, up: 1, seen: []}, spotter = body(330, 210, 10), bent = {lm: body(300, 300, LYING, -80), votes: 9, up: 0, seen: many(9, () => body(300, 300, LYING, -80))};
  assert.equal(isLying(lie, spotter, false, false), true); assert.equal(isLying(lie, spotter, true, true), true);
  assert.equal(isLying(bent, bent.lm, false, false), false, 'bent over a deadlift'); assert.equal(isLying({...lie, votes: 1}, spotter, true, true), false); assert.equal(isLying(null, spotter, true, true), false);
  assert.equal(isLying({lm: body(300, 100, 5), votes: 9, up: 1, seen: []}, null, false, false), false, 'standing with the hands up');
});
test('somebody standing over the bench never fits', () => {
  const want = body(300, 300, LYING), me = body(306, 303, LYING); assert.equal(fits([body(330, 210, 0)], want), null); assert.ok(differ(fits([body(330, 210, 0), me], want).lm, me) < 1e-9);
});
test('arms are kept when they move with the bar, and dropped when they do not', () => {
  const F = own => many(60, i => { const h = 60 + 40 * Math.cos(i / 5); return {t: i / 10, lm: body(300, 300, LYING, own ? h : 90), bar: {x: 300, y: 300 - h, c: 1}}; });
  assert.ok(settleBody(F(true)).every(q => q.lm[15].v > .3)); const out = settleBody(F(false)); assert.ok(out.every(q => q.lm[15].v === 0 && q.lm[13].v === 0)); assert.ok(out.every(q => q.lm[33].v > .3)); assert.ok(out.every(q => q.lm[29].v === 0), 'feet are guesses');
});
test('short gaps are filled without arms, following the camera, and long ones stay blank', () => {
  const at = (t, x) => ({t, x, y: 0, lm: shiftBy(body(300, 300, LYING), x, 0)}), F = [at(0, 0), at(1, 20), at(4, 20)], got = bridge(F, [{t: .5, x: 10, y: 0}, {t: 2.5, x: 20, y: 0}]);
  assert.equal(got.length, 1); assert.ok(Math.abs(got[0].lm[33].x - 310) < 1e-6); assert.equal(got[0].lm[15].v, 0);
});
