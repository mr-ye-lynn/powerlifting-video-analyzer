// The History and Progress screens.
import {$, el, sv, fmt, plural, nice, NAME, KG, showTip, hideTip} from './dom.js';
import {calibrate, profile, firm, leftOf, bests, LIFTS} from './core.js';
const ALL = ['squat', 'bench', 'deadlift'], DAY = 864e5, day = d => { d = new Date(d); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
let lift = 'all', order = 'new', shown = 30, range = 365, app;
const w = kg => { const v = app.unit() === 'kg' ? kg : kg / KG; return `${Math.round(v * 2) / 2} ${app.unit()}`; }, one = kg => { const u = app.unit(), q = u === 'kg' ? 2.5 : 5; return Math.round((u === 'kg' ? kg : kg / KG) / q) * q; };
const when = (s, o = {weekday: 'short', day: 'numeric', month: 'short'}) => new Date(s.at).toLocaleDateString(undefined, o);
const press = (id, v) => { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === v); };
export function start(a) {
  app = a; $('hLift').onclick = e => { const v = e.target.dataset.v; if (v) { lift = v; shown = 30; showHistory(); } }; $('hSort').onchange = e => { order = e.target.value; showHistory(); }; $('pRange').onclick = e => { const v = e.target.dataset.v; if (v) { range = +v; showProgress(); } };
  $('hCsv').onclick = () => app.saveCsv([['date', 'lift', 'weight_kg', 'reps', 'last_rep_m_s', 'fastest_rep_m_s', 'reps_left', 'reps_left_from', 'estimated_1rm_kg', 'score', 'note'], ...app.sets().map(s => [s.at, s.lift, s.kg, s.reps, s.lastV ?? '', s.bestV ?? '', leftOf(s) == null ? '' : +leftOf(s).toFixed(1), s.myRpe ? 'you' : s.lastV ? 'bar speed' : '', s.oneKg ?? '', s.score ?? '', '"' + String(s.note || '').replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"'])]);
  for (const b of document.querySelectorAll('.addSet')) b.onclick = () => app.edit();
  new ResizeObserver(() => { if (!$('vProgress').hidden && $('vProgress').clientWidth !== lastW) showProgress(); }).observe($('vProgress'));
}
let lastW = 0;
export function showHistory() {
  const sets = app.sets(), pb = bests(sets), list = sets.filter(s => lift === 'all' || s.lift === lift); press('hLift', lift);
  if (order !== 'new') { const key = {heavy: s => s.kg, one: s => firm(s) ? s.oneKg : 0, score: s => s.score ?? -1}[order]; list.sort((a, b) => key(b) - key(a) || (a.at < b.at ? 1 : -1)); }
  $('hBar').hidden = $('hCsv').hidden = !sets.length; const box = $('hList'), note = app.state();
  if (!sets.length) return void box.replaceChildren(note.loading ? el('p', {class: 'note', text: 'Loading your lifts…'}) : el('div', {class: 'card empty'}, el('h2', {text: 'No lifts yet'}), el('p', {text: 'Analyze a video and the lift is saved here by itself, with its tracking, so you can open and replay it any time.'}), el('div', {class: 'ctl'}, el('button', {class: 'go', text: 'Choose a video', onclick: () => $('file').click()}), el('button', {text: 'Add a set by hand', onclick: () => document.querySelector('.addSet').click()}))));
  const out = []; let month = '', rows;
  for (const s of list.slice(0, shown)) {
    const m = order === 'new' ? when(s, {month: 'long', year: 'numeric'}) : ''; if (!rows || m !== month) { month = m; if (m) out.push(el('h3', {text: m})); rows = el('div', {class: 'lifts'}); out.push(rows); }
    const left = leftOf(s), bits = [when(s), s.lastV ? `${fmt(s.lastV)} m/s last rep` : 'added by hand', s.score != null ? `score ${s.score}` : '', left == null ? '' : left > 5 ? '5+ reps left' : `${plural(Math.round(left), 'rep')} left`].filter(Boolean);
    rows.append(el('button', {class: 'lift', onclick: () => app.open(s.id)}, s.thumb?.startsWith('data:image/') ? el('img', {src: s.thumb, alt: '', loading: 'lazy'}) : el('span', {class: 'pic', 'aria-hidden': 'true', text: NAME[s.lift][0]}),
      el('span', {class: 'what'}, el('strong', {text: `${NAME[s.lift]}, ${w(s.kg)} × ${s.reps}`}), el('span', {class: 'note', text: bits.join(' · ')}), ...(s.note ? [el('span', {class: 'note quote', text: s.note})] : []), ...(pb.has(s.id) ? [el('span', {class: 'pb', text: 'New best 1RM'})] : [])),
      el('span', {class: 'end'}, el('span', {class: 'big', text: s.oneKg ? one(s.oneKg) : '–'}), el('span', {class: 'note', text: !s.oneKg ? 'no estimate' : firm(s) ? 'est. 1RM' : 'rough 1RM'}))));
  }
  if (!list.length) out.push(el('p', {class: 'note', text: `No ${NAME[lift].toLowerCase()} sets yet.`})); if (list.length > shown) out.push(el('button', {text: `Show more, ${list.length - shown} older`, onclick: () => { shown += 60; showHistory(); }})); box.replaceChildren(...out);
}
export function showProgress() {
  const sets = app.sets(), from = range ? Date.now() - range * DAY : 0; lastW = $('vProgress').clientWidth; press('pRange', String(range)); $('pBody').hidden = !sets.length; $('pNone').hidden = !!sets.length; if (!sets.length) return;
  $('pLifts').replaceChildren(...ALL.filter(l => sets.some(s => s.lift === l)).map(l => {
    const mine = sets.filter(s => s.lift === l && s.oneKg > 0 && +new Date(s.at) >= from).sort((a, b) => a.at < b.at ? -1 : 1), good = mine.filter(firm), top = good.length ? good.reduce((a, b) => b.oneKg > a.oneKg ? b : a) : null, c = el('div', {class: 'card'}), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const cal = calibrate(sets, l), p = profile(sets, l, cal?.v1 ?? LIFTS[l].v1), know = [cal ? `Learned from ${plural(cal.n, 'set')} where you said how many reps were left: about ${fmt(cal.v1)} m/s at your max and ${fmt(cal.perRep, 3)} m/s more for each rep left.` : 'Say how many reps you had left on a few sets, in the Maxes tab, and the estimates learn your own speeds.', p ? `Weight against speed across ${p.n} sets points to a 1RM of ${w(one(p.one) * (app.unit() === 'kg' ? 1 : KG))}.` : ''];
    c.append(el('h2', {text: top ? `${NAME[l]}: ${one(top.oneKg)} ${app.unit()}` : NAME[l]}), el('p', {class: 'note', text: top ? `Best estimated 1RM, from ${w(top.kg)} × ${top.reps} on ${when(top, {day: 'numeric', month: 'short', year: 'numeric'})}` : mine.length ? 'Every set here stopped well short of failure, so there is no firm 1RM yet.' : 'No sets in this time.'}), svg, el('p', {class: 'note', text: know.filter(Boolean).join(' ')}));
    svg.setAttribute('height', 190); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', `${NAME[l]} estimated 1RM over time`); if (mine.length) requestAnimationFrame(() => trend(svg, mine)); else svg.remove(); return c;
  }));
  // heaviest weight lifted for at least this many reps
  const cols = ALL.filter(l => sets.some(s => s.lift === l)); $('pBests').replaceChildren(el('thead', {}, el('tr', {}, el('th', {text: 'Reps'}), ...cols.map(l => el('th', {text: NAME[l].replace(' press', '')})))), el('tbody', {}, ...[1, 2, 3, 4, 5, 8, 10].map(n => el('tr', {}, el('td', {text: n}), ...cols.map(l => { const q = sets.filter(s => s.lift === l && s.reps >= n).reduce((a, b) => !a || b.kg > a.kg ? b : a, null); return el('td', {}, q ? el('button', {class: 'plain', text: w(q.kg), 'aria-label': `${w(q.kg)} for ${q.reps}, ${when(q)}. Open it`, onclick: () => app.open(q.id)}) : '–'); })))));
  const now = day(Date.now()), monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7), weeks = Array.from({length: 10}, (_, i) => { const a = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7 * i), b = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 7); return {a, n: sets.filter(s => { const t = new Date(s.at); return t >= a && t < b; }).length}; }), most = Math.max(1, ...weeks.map(q => q.n));
  $('pWeeks').replaceChildren(...weeks.map((q, i) => { const t = el('div', {class: 'trk'}), b = el('b'); b.style.width = q.n / most * 100 + '%'; t.append(b); return el('div', {class: 'row week'}, el('span', {text: i ? q.a.toLocaleDateString(undefined, {day: 'numeric', month: 'short'}) : 'This week'}), t, el('strong', {text: q.n})); }));
}
// Estimated 1RM by date. A line through each day's best firm estimate; hollow dots are rough ones.
function trend(s, mine) {
  const W = s.clientWidth || 320, H = 190, l = 42, r = 12, t = 12, b = 26, val = q => app.unit() === 'kg' ? q.oneKg : q.oneKg / KG, T = mine.map(q => +new Date(q.at)), a = Math.min(...T), z = Math.max(...T), lo0 = Math.min(...mine.map(val)), hi0 = Math.max(...mine.map(val)), pad = Math.max(5, (hi0 - lo0) * .15), lo = lo0 - pad, hi = hi0 + pad; s.replaceChildren();
  const X = v => z === a ? (l + W - r) / 2 : l + 6 + (v - a) / (z - a) * (W - l - r - 12), Y = v => t + (hi - v) / (hi - lo) * (H - t - b); for (const v of nice(lo, hi, 4)) { sv(s, 'line', {x1: l, x2: W - r, y1: Y(v), y2: Y(v), stroke: 'var(--line)'}); sv(s, 'text', {x: l - 7, y: Y(v) + 4, 'text-anchor': 'end'}, v); }
  const d = v => new Date(v).toLocaleDateString(undefined, {day: 'numeric', month: 'short'}); if (z === a) sv(s, 'text', {x: X(a), y: H - 6, 'text-anchor': 'middle'}, d(a)); else { sv(s, 'text', {x: l, y: H - 6}, d(a)); sv(s, 'text', {x: W - r, y: H - 6, 'text-anchor': 'end'}, d(z)); }
  const byDay = new Map(); for (const q of mine) if (firm(q)) { const k = +day(q.at); if (!byDay.has(k) || byDay.get(k).oneKg < q.oneKg) byDay.set(k, q); } const pts = [...byDay.values()]; if (pts.length > 1) sv(s, 'path', {d: pts.map((q, i) => (i ? 'L' : 'M') + X(+new Date(q.at)).toFixed(1) + ' ' + Y(val(q)).toFixed(1)).join(''), fill: 'none', stroke: 'var(--up)', 'stroke-width': 2, 'stroke-linejoin': 'round'});
  for (const q of mine) { const x = X(+new Date(q.at)), y = Y(val(q)), f = firm(q); sv(s, 'circle', {cx: x, cy: y, r: 4.5, fill: f ? 'var(--up)' : 'var(--card)', stroke: f ? 'var(--card)' : 'var(--dim)', 'stroke-width': 2}); const h = sv(s, 'circle', {cx: x, cy: y, r: 14, fill: 'transparent', class: 'hit'}); h.addEventListener('pointermove', e => showTip(e, `${one(q.oneKg)} ${app.unit()} estimated 1RM${f ? '' : ', rough'}\n${w(q.kg)} × ${q.reps}, ${when(q)}`)); h.addEventListener('pointerleave', hideTip); h.addEventListener('click', () => { hideTip(); app.open(q.id); }); }
}
