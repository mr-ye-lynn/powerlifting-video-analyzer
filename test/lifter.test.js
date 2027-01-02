import test from 'node:test';
import assert from 'node:assert/strict';
import {findBencher, fromModel, lies, onBench, oneEach, otherEnd, reach, wrongEnd} from '../site/lifter.js';

// The model's 17 points for a body with its neck at x, y and the head pointing dir degrees clockwise from up. Trunk 100 px. hands: px above the neck.
const person = (x, y, dir, hands, sure = .8, off = 0) => {
  const a = dir * Math.PI / 180, at = (u, v) => [x + u * Math.cos(a) - v * Math.sin(a) + off, y + u * Math.sin(a) + v * Math.cos(a) + off, .9], k = Array.from({length: 17}, () => at(0, -30));
  k[5] = at(14, 0); k[6] = at(-14, 0); k[7] = [x + off, y - hands / 2, .9]; k[8] = k[7]; k[9] = [x + off, y - hands, .9]; k[10] = k[9]; k[11] = at(10, 100); k[12] = at(-10, 100); k[13] = at(10, 150); k[14] = at(-10, 150); k[15] = at(10, 200); k[16] = at(-10, 200); return fromModel(k, sure);
};
const lifter = (off, sure) => person(300, 300, -90, 60, sure, off), spotter = (off = 0) => person(330, 200, 0, -80, .95, off), clip = make => Array.from({length: 8}, (_, i) => ({t: i, cam: {x: 0, y: 0}, people: oneEach(make(i))}));

test('the model’s points become the app’s 35', () => {
  const lm = lifter(0); assert.equal(lm.length, 35); assert.ok(Math.abs(lm[33].x - 300) < 1e-6 && Math.abs(lm[34].x - 400) < 1e-6); assert.equal(lm[31].v, 0, 'toes are not seen by this model'); assert.ok(Math.abs(reach(lm) - .6) < .01);
});
test('the one lying down is the lifter, even when the spotter is far clearer', () => {
  const w = findBencher(clip(i => [spotter(i), lifter(i, .35)])); assert.ok(w.sure && w.flat); assert.ok(Math.abs(w.lm[33].y - 300) < 15); assert.equal(onBench(spotter()), 0);
});
test('with only spotters in sight nobody is chosen', () => assert.equal(findBencher(clip(i => [spotter(i), person(500, 200, 5, -70)])), null));
test('a tapped spotter is not taken for the lifter, and the tapped lifter is', () => {
  const F = clip(i => [spotter(), lifter(0, .35)]), s = findBencher(F, {t: 2, lm: spotter()}), l = findBencher(F, {t: 2, lm: lifter(0, .35)}); assert.equal(s.worth, 0); assert.equal(s.flat, false); assert.ok(l.flat && l.worth > .1);
});
test('bent over a bar on the floor is not a bench press', () => { const w = findBencher(clip(() => [person(300, 300, -80, -95)])); assert.equal(w.sure, false); assert.ok(w.up < -.45); });
test('a moving camera is allowed for', () => {
  const F = Array.from({length: 8}, (_, i) => ({t: i, cam: {x: 60 * i, y: 0}, people: [person(300 + 60 * i, 300, -90, 60)]})), w = findBencher(F); assert.equal(w.share, 1); assert.ok(Math.abs(w.lm[33].x - 300 - 60 * w.t) < 2);
});
test('seen from the end of the bench, a short trunk with the hands up is lying', () => { const k = person(300, 300, 0, 60); k[34] = {...k[34], y: 318}; assert.ok(lies(k)); assert.ok(!lies(person(300, 300, 0, 60))); });
test('a body drawn hips first is turned round by the plate', () => {
  const lm = person(300, 300, -90, 60); assert.ok(wrongEnd(lm, {x: 390, y: 250})); assert.ok(!wrongEnd(lm, {x: 310, y: 240})); const q = otherEnd(lm); assert.equal(q[33].x, lm[34].x); assert.equal(q[11].x, lm[23].x); assert.equal(q[25].v, 0); assert.equal(q[15].x, lm[15].x);
});
