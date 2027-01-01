// A made-up gym: a deadlifter in the middle, a bigger person moving on one side, and circles that are not plates.
import test from 'node:test';
import assert from 'node:assert/strict';
import {findLift, setSpan, pickLifter, cropFor, closeUps, bodyAt, followPerson} from '../site/people.js';
const body = (x, neck, hip, hand, w = 8) => { const lm = Array.from({length: 35}, () => ({x, y: hip, v: .9})); const put = (i, X, y) => { lm[i] = {x: X, y, v: .9}; }; put(11, x - w, neck); put(12, x + w, neck); put(33, x, neck); put(15, x - 30, hand); put(16, x - 30, hand); put(23, x, hip); put(24, x, hip); put(34, x, hip); return lm; };
const T = Array.from({length: 120}, (_, i) => i * .2), up = t => { const p = (t - 5) % 5; return t < 5 || t > 20 ? 0 : p < 1.5 ? p / 1.5 : p < 2.2 ? 1 : p < 3 ? 1 - (p - 2.2) / .8 : 0; }; // three reps, 5 to 20 s
function gym({pan = 0, lifter = true} = {}) {
  const path = f => T.map((t, i) => ({t, ...f(t), c: .92})).map((p, i) => ({...p, y: p.y + pan * i})), bars = [{r: 40, sc: .4, path: path(t => ({x: 270, y: 400 - 110 * up(t)}))}];
  for (let k = 0; k < 6; k++) bars.push({r: 35, sc: .36, path: path(() => ({x: 60 + 90 * k, y: 120}))}); // still circles
  bars.push({r: 60, sc: .42, path: T.map((t, i) => ({t, x: 520, y: 200 + 70 * Math.sin(t * 1.7) + pan * i, c: .8}))}); // a shirt on the big one
  const frames = T.map((t, i) => { const u = up(t), d = pan * i, s = 70 * Math.sin(t * 1.7); return {t, people: [...(lifter ? [body(300, 260 - 60 * u + d, 340 - 20 * u + d, 400 - 110 * u + d)] : []), body(520, 120 + s + d, 290 + s + d, 260 + s + d, 50)]}; });
  return {frames, bars};
}
for (const pan of [0, 1.5]) test(`finds the lifter, the lift and the set beside a bigger moving person, camera drift ${pan}`, () => {
  const {frames, bars} = gym({pan}), f = findLift(frames, bars), s = setSpan(f, 24);
  assert.equal(f.bar.r, 40); assert.equal(f.lifter[0].lm[33].x, 300); assert.equal(f.lift, 'deadlift'); assert.ok(f.sure); assert.equal(s.reps, 3); assert.ok(s.from > 3 && s.from < 5.2 && s.to > 16 && s.to < 19);
});
test('a lifter the body model missed is not swapped for the bystander, and is searched for around the bar', () => {
  const {frames, bars} = gym({lifter: false}), f = findLift(frames, bars); assert.equal(f.bar.r, 40); assert.equal(f.lifter, null); assert.ok(!f.sure);
  const c = closeUps(f, 640, 480)[0].box; assert.ok(c.x < 270 && c.x + c.w > 300 && c.y < 260);
});
test('tracking stays on the lifter when someone else is nearer the plate for a moment', () => {
  const me = body(300, 200, 300, 380), other = body(240, 180, 300, 390), want = {L: 100, prev: me, plan: me, bar: {x: 240, y: 380}, r: 40};
  assert.equal(pickLifter([other, me], want), me); assert.equal(pickLifter([body(600, 100, 320, 200)], want), null);
  const c = cropFor(me, 640, 480); assert.ok(c.x < 270 && c.x + c.w > 308 && c.w < 640);
});

test('a tap picks the body it lands on, and nobody when it lands on empty floor', () => {
  const a = body(300, 260, 380, 400), b = body(520, 100, 340, 300);
  assert.equal(bodyAt([a, b], 305, 300), a); assert.equal(bodyAt([a, b], 515, 120), b); assert.equal(bodyAt([a, b], 60, 60), null);
  const small = body(700, 300, 330, 320); assert.equal(bodyAt([a, small], 722, 310), null); assert.equal(bodyAt([a, small], 722, 310, .35, 25), small);
});
test('a tapped person is followed both ways, even with no bar and with someone crossing', () => {
  const frames = T.map(t => ({t, people: [body(600 - 40 * t / 2, 100, 320, 200), ...(t > 8 && t < 9 ? [] : [body(300, 260 - 30 * up(t), 380, 400 - 60 * up(t))])]})), pick = {t: 12, lm: frames[60].people[1]};
  const k = followPerson(frames, pick); assert.ok(k.length > 105, String(k.length)); assert.ok(k.every(q => Math.abs(q.lm[34].x - 300) < 1)); assert.ok(k[0].t < .1 && k.at(-1).t > 23);
});

test('one garbled body along the way does not end the following', () => {
  const frames = T.map(t => ({t, people: [Math.abs(t - 12) < .11 ? body(300, 300, 330, 320) : body(300, 260, 380, 400)]}));
  const k = followPerson(frames, {t: 6, lm: frames[30].people[0]}); assert.ok(k.at(-1).t > 23 && k[0].t < .1, `${k[0].t} to ${k.at(-1).t}`);
});
