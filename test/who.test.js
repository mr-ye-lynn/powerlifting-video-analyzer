import test from 'node:test';
import assert from 'node:assert/strict';
import {followOne, looks, steady, unlike} from '../site/who.js';
import {hasCompany} from '../site/people.js';

const RED = [40, 90, 20], BLUE = [40, -60, -30], GREY = [40, 0, 0];
// A standing person whose neck is at x, y: 35 points, torso 100 px, wearing one colour.
let seed = 0;
const body = (x, y, colour, noise = 0) => {
  const at = (dx, dy, v = .9) => ({x: x + dx, y: y + dy, v}), lm = Array.from({length: 35}, () => at(0, -30));
  lm[7] = at(8, -32); lm[8] = at(-8, -32); lm[11] = at(25, 0); lm[12] = at(-25, 0); lm[13] = at(35, 30); lm[14] = at(-35, 30); lm[15] = at(30, 0); lm[16] = at(-30, 0);
  lm[23] = at(18, 100); lm[24] = at(-18, 100); lm[25] = at(18, 150); lm[26] = at(-18, 150); for (let i = 27; i < 33; i++) lm[i] = at(i % 2 ? 18 : -18, 200); lm[33] = at(0, 0); lm[34] = at(0, 100);
  lm.look = Array.from({length: 20}, (_, i) => colour && colour.map((c, k) => c + noise * Math.sin(i * 3 + k + 7 * seed++))); return lm;
};
const clip = (n, make) => Array.from({length: n}, (_, i) => ({t: i / 10, people: make(i).filter(Boolean)}));

test('the lifter is kept when a spotter steps across them', () => {
  const me = [], F = clip(80, i => { me.push(body(300, 200 + 40 * Math.sin(i / 8), RED, 5)); return [body(100 + 5 * i, 190, BLUE, 5), me[i]]; });
  const got = followOne(F, [{t: .5, lm: me[5]}]); assert.ok(got.filter((q, i) => q === me[i]).length > 76); assert.ok(!got.some((q, i) => q && q !== me[i]));
});
test('when only the spotter is found for a while, those frames are left empty', () => {
  const me = [], F = clip(80, i => { me.push(body(300, 200, RED, 5)); return [i > 30 && i < 50 ? null : me[i], body(345, 180, BLUE, 5)]; });
  const got = followOne(F, [{t: 1, lm: me[10]}]); for (let i = 31; i < 50; i++) assert.equal(got[i], null, `frame ${i}`);
  assert.equal(got[25], me[25]); assert.equal(got[60], me[60]);
});
test('a moving camera does not hand the lifter to whoever is now in their place', () => {
  const me = [], F = clip(60, i => { const pan = i > 25 ? -Math.min(160, (i - 25) * 40) : 0; me.push(body(300 + pan, 200, GREY, 5)); return [body(460 + pan, 200, GREY, 5), me[i]]; }).map((f, i) => ({...f, cam: {x: i > 25 ? -Math.min(160, (i - 25) * 40) : 0, y: 0}}));
  const got = followOne(F, [{t: 1, lm: me[10]}]); assert.ok(got.every((q, i) => !q || q === me[i])); assert.ok(got.filter(Boolean).length > 55);
});
test('the bar helps tell apart two people dressed alike', () => {
  const me = [], F = clip(80, i => { const y = 200 + 50 * Math.sin(i / 6); me.push(body(300, y, GREY, 5)); return [i > 40 && i < 52 ? null : me[i], body(355, 160, GREY, 5)]; }).map((f, i) => ({...f, bar: {x: 420, y: me[i][33].y + 5}}));
  const got = followOne(F, [{t: 1, lm: me[10]}]); assert.ok(got.filter((q, i) => q && q !== me[i]).length <= 2, String(got.filter((q, i) => q && q !== me[i]).length)); assert.ok(got.filter((q, i) => q === me[i]).length > 60);
});
test('nobody found, nobody pointed out, or no colours: no crash', () => {
  assert.deepEqual(followOne([], []), []); assert.deepEqual(followOne([{t: 0, people: []}], [{t: 0, lm: body(1, 1, RED)}]), [null]); assert.deepEqual(followOne(clip(3, () => [body(1, 1, RED)]), []), [null, null, null]);
  const me = body(300, 200); delete me.look; const F = clip(20, () => { const b = body(300, 200); delete b.look; return [b]; }); assert.ok(followOne(F, [{t: 0, lm: me}]).filter(Boolean).length > 15);
});
test('looks reads the shirt, and leaves out what is out of the picture', () => {
  const img = (r, g, b) => { const data = new Uint8ClampedArray(200 * 200 * 4); for (let i = 0; i < data.length; i += 4) data.set([r, g, b, 255], i); return {data, width: 200, height: 200}; }, lm = body(100, 60);
  const red = looks(img(200, 30, 30), lm), blue = looks(img(30, 30, 200), lm), dim = looks(img(160, 24, 24), lm);
  assert.ok(unlike(red, blue) > .9); assert.ok(unlike(red, dim) < .7 * unlike(red, blue)); assert.equal(unlike(red, red), 0); assert.equal(red.at(-1), null); assert.ok(red[3]);
});
test('a head that leaps to the spotter for one frame is put back', () => {
  const B = Array.from({length: 12}, (_, i) => ({t: i / 10, lm: body(300, 200 + 4 * i, RED)})); B[6].lm[0] = {x: 380, y: 120, v: .9};
  const out = steady(B); assert.ok(Math.hypot(out[6].lm[0].x - 300, out[6].lm[0].y - 194) < 6); assert.equal(out[3].lm, B[3].lm); assert.equal(B[6].lm[0].x, 380);
});
test('company means somebody close by, not across the room', () => {
  const me = Array.from({length: 20}, (_, i) => ({t: i / 5, lm: body(300, 200, RED)})), F = x => me.map(q => ({t: q.t, people: [q.lm, body(x, 200, BLUE)]}));
  assert.equal(hasCompany(F(360), me, -1, 9), true); assert.equal(hasCompany(F(900), me, -1, 9), false); assert.equal(hasCompany(me.map(q => ({t: q.t, people: [q.lm]})), me, -1, 9), false);
});
