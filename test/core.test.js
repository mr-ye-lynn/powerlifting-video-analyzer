// Lifts with known answers, run through the analysis.
import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze, loadPlates} from '../site/core.js';
import {sampleSet} from '../site/sample.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: got ${a}, expected ${b} ± ${tol}`);
const opts = (lift, more) => ({lift, load: 100, plateM: 0.45, slow: 1, ...more});
// legs: [target bar height in m, seconds]. pan: camera drift in px per frame.
function bar(y0, legs, {fps = 30, slow = 1, pan = 0} = {}) {
  const px = 300, seg = [], frames = []; let t = 0, y = y0;
  for (const [h, d] of legs) { seg.push([t, d, y, h]); t += d; y = h; }
  for (let k = 0; k < t * fps * slow; k++) {
    const T = k / fps / slow, q = seg.findLast(s => T >= s[0]), u = Math.min(1, (T - q[0]) / q[1]), e = u * u * (3 - 2 * u), c = pan * k;
    frames.push({vt: k / fps, cam: {x: 0, y: c}, bar: {x: 300, y: -(q[2] + (q[3] - q[2]) * e) * px + c, c: 1}, lm: null});
  }
  return {frames, plateR: 0.225 * px};
}

test('sample paused squats: reps, speed and pauses', () => {
  const s = sampleSet(), r = analyze(s, opts('squat'));
  assert.equal(r.reps.length, 3);
  r.reps.forEach((q, i) => { near(q.mcv, s.truth.specs[i].v, 0.015, 'speed'); near(q.pause, s.truth.specs[i].hold, 0.08, 'pause'); near(q.rom, s.truth.rom, 0.01, 'range'); });
});
test('bench: unrack and re-rack are not reps, pause is told from touch and go', () => {
  const r = analyze(bar(1.25, [[1.25, 1], [1.3, .5], [1.3, 1], [.95, 1.2], [.95, 1], [1.3, 1.5], [1.3, .6], [.95, 1], [1.3, 1.6], [1.3, .5], [1.25, .5], [1.25, 1]]), opts('bench'));
  assert.equal(r.reps.length, 2); near(r.reps[0].pause, 1, 0.1, 'pause'); near(r.reps[1].pause, 0, 0.1, 'touch and go');
});
test('deadlift: a floor bounce is not the start of the pull', () => {
  const r = analyze(bar(.225, [[.225, 1], [.725, 1.4], [.725, .6], [.225, .6], [.285, .13], [.226, .13], [.245, .08], [.226, .08], [.226, 1], [.725, 1.4], [.725, .8]]), opts('deadlift'));
  assert.equal(r.reps.length, 2); near(r.reps[1].mcv, 0.357, 0.02, 'speed'); near(r.reps[1].pause, 1, 0.12, 'time on the floor');
});
test('pause deadlift: the hold is timed and left out of mean speed', () => {
  const r = analyze(bar(.225, [[.225, 1], [.425, .8], [.425, 1], [.725, 1], [.725, .6], [.225, 1], [.225, 1]]), opts('deadlift'));
  assert.equal(r.reps.length, 1); assert.equal(r.reps[0].holds.length, 1); near(r.reps[0].holds[0].dur, 1, 0.12, 'hold'); near(r.reps[0].mcv, .5 / 1.8, 0.02, 'speed');
});
test('slow motion and camera drift do not change the speed', () => {
  const legs = [[1.46, 1], [.8, 1.5], [1.46, 1.7], [1.46, 1]], a = analyze(bar(1.46, legs), opts('squat')).reps[0].mcv;
  near(analyze(bar(1.46, legs, {slow: 4}), opts('squat', {slow: 4})).reps[0].mcv, a, 0.02, 'slow motion');
  near(analyze(bar(1.46, legs, {pan: 1.5}), opts('squat')).reps[0].mcv, a, 0.001, 'camera drift');
});
test('plates for a loaded bar', () => {
  assert.deepEqual(loadPlates(160, 20, 5, 'kg'), {out: [25, 25, 15, 2.5], rest: 0});
});
