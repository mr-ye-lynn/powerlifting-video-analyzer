import test from 'node:test';
import assert from 'node:assert/strict';
import {effort, pctFromSpeed, calibrate, maxes} from '../site/core.js';
const r = (v, l, k) => effort(v, l, k).rir;
test('a rep at max speed leaves nothing, a fast one leaves plenty', () => {
  for (const [l, v] of [['squat', .23], ['bench', .1], ['deadlift', .14]]) { assert.ok(r([v], l) < .1); assert.equal(pctFromSpeed(v, l), 100); }
  assert.ok(r([.8], 'squat') > 5);
});
test('reps left falls as the set slows, and the 1RM stays steady across the set', () => {
  const v = [.55, .52, .48, .43, .37, .31, .25], left = v.map((_, i) => effort(v.slice(0, i + 1), 'squat').rir);
  for (let i = 1; i < v.length; i++) assert.ok(left[i] < left[i - 1] + .3); // the slowdown clue only joins in at rep 3
  assert.ok(left.at(-1) < 1); const one = left.map((q, i) => maxes(100, i + 1, q).one); assert.ok(Math.max(...one) / Math.min(...one) < 1.1, one.map(Math.round).join());
});
test('the range never claims better than about a rep, and the log narrows it', () => {
  const v = [.5, .47, .44]; assert.ok(effort(v, 'squat').sd >= 1); assert.ok(effort(v, 'squat', {n: 6, one: 120, load: 100}).sd <= effort(v, 'squat').sd);
});
test('logged sets pull the speeds toward the lifter', () => {
  assert.equal(calibrate([], 'squat'), null); const mk = (n) => Array.from({length: n}, (_, i) => ({lift: 'squat', myRpe: 10 - i % 4, lastV: .32 + .07 * (i % 4)}));
  const one = calibrate(mk(1), 'squat'), many = calibrate(mk(16), 'squat'); assert.ok(one.v1 > .23 && one.v1 < .32); assert.ok(Math.abs(many.v1 - .32) < .02 && Math.abs(many.perRep - .07) < .015);
});
