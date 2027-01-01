import test from 'node:test';
import assert from 'node:assert/strict';
import {pack, unpack} from '../site/pack.js';
import {sampleSet} from '../site/sample.js';
import {analyze, checks, bests, firm} from '../site/core.js';
const o = {lift: 'squat', load: 160, slow: 1, plateM: .45};

test('a saved lift reopens with the same reps, speeds and body', async () => {
  const raw = sampleSet(), str = await pack(raw), back = await unpack(str), a = analyze(raw, o), b = analyze(back, o);
  assert.ok(str.length < 200000, `${str.length} characters`); assert.equal(back.frames.length, raw.frames.length); assert.equal(b.reps.length, a.reps.length);
  a.reps.forEach((r, i) => { assert.ok(Math.abs(r.mcv - b.reps[i].mcv) < .005); assert.ok(Math.abs(r.rom - b.reps[i].rom) < .005); });
  assert.equal(back.frames[40].lm.length, 35); assert.ok(Math.abs(back.frames[40].lm[25].x - raw.frames[40].lm[25].x) < .5);
});
test('gaps, both plates and height scaling survive saving', async () => {
  const raw = sampleSet(); raw.by = 'height'; raw.k = .3; raw.frames[5].bar = null; raw.frames[6].lm = null; raw.frames.forEach((f, i) => { if (i !== 9) f.ends = [{x: 10 + i, y: 20, r: 50, k: .3}, {x: 400 + i, y: 22, r: 51, k: .31}]; });
  const q = await unpack(await pack(raw)); assert.equal(q.by, 'height'); assert.equal(q.k, .3); assert.equal(q.frames[5].bar, null); assert.ok(q.frames[6].lm); assert.equal(q.frames[9].ends, undefined); assert.deepEqual(q.frames[30].ends, raw.frames[30].ends);
});
test('only sets taken near failure count as a new best', () => {
  const s = (id, at, oneKg, more = {}) => ({id, at, lift: 'squat', oneKg, rir: 2, ...more});
  const q = [s('c', '2026-03-01', 205), s('a', '2026-01-01', 200), s('b', '2026-02-01', 230, {rir: 6}), s('d', '2026-04-01', 204), s('e', '2026-05-01', 150, {lift: 'bench'})];
  assert.deepEqual([...bests(q)], ['c']); assert.equal(firm({oneKg: 100}), false); assert.equal(firm({oneKg: 100, rpe: 8}), true); assert.equal(firm({oneKg: null, myRpe: 9}), false);
});
test('a bar that tips is reported from behind', () => {
  const raw = sampleSet(); raw.k = .3; raw.frames.forEach((f, i) => { const d = f.bar.y > raw.frames[0].bar.y + 60 ? 25 : 0; f.ends = [{x: f.bar.x - 250, y: f.bar.y - d, r: 60, k: .3}, {x: f.bar.x + 250, y: f.bar.y + d, r: 60, k: .3}]; });
  const r = analyze(raw, o); assert.ok(r.pose.across); assert.ok(Math.max(...r.tilt) > 4 && Math.max(...r.tilt) < 7, String(Math.max(...r.tilt)));
  const c = checks(r, r.reps[0], o).find(q => q.name === 'Bar stays level'); assert.equal(c.state, 'fix'); assert.match(c.tip, /left side/);
});
