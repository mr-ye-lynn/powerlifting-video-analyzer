import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze, checks, score, gradable, biggestGap, moment, indexAt} from '../site/core.js';
import {sampleSet} from '../site/sample.js';
const o = {lift: 'squat', load: 160, plateM: .45, slow: 1}, r = analyze(sampleSet(), o);

test('the pause check only exists when the set is marked as paused', () => {
  assert.ok(!checks(r, r.reps[0], o).some(c => c.name.startsWith('Pause')));
  const p = r.reps.map(q => checks(r, q, {...o, paused: true, count: 1}).find(c => c.name.startsWith('Pause')).state);
  assert.deepEqual(p, ['good', 'good', 'fix']); // held 1.05, 0.90 and 0.45 s, with 0.15 s allowed
});
test('scores count passes, halves and misses, and leave out info', () => {
  const s = (...a) => a.map(state => ({state}));
  assert.equal(score(s('good', 'good', 'close', 'fix', 'info')), 63); assert.equal(gradable(s('good', 'good', 'good', 'info')), false);
  const all = checks(r, r.reps[0], o); assert.ok(gradable(all));
});
test('reps are compared at the same moment', () => {
  const [a, , b] = r.reps; for (const u of [0, .5, 1.5, 2]) assert.ok(Math.abs(moment(r, a, indexAt(r, a, u), 'squat') - u) < .03);
  const g = biggestGap(r, b, a, 'squat'); assert.ok(g.d < .12); assert.equal(biggestGap(r, a, a, 'squat'), null);
});
