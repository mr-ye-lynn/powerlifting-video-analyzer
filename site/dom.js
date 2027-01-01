// Small helpers shared by the page's screens.
export const $ = i => document.getElementById(i), NS = 'http://www.w3.org/2000/svg', KG = 0.45359237;
export const el = (t, a = {}, ...kids) => { const e = document.createElement(t); for (const k in a) k === 'text' ? e.textContent = a[k] : k.startsWith('on') ? e.addEventListener(k.slice(2), a[k]) : a[k] != null && e.setAttribute(k, a[k]); e.append(...kids); return e; };
export const sv = (p, t, a = {}, text) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; p.append(e); return e; };
export const fmt = (v, d = 2) => v == null || !isFinite(v) ? '–' : v.toFixed(d);
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const NAME = {squat: 'Squat', bench: 'Bench press', deadlift: 'Deadlift'};
const tip = $('tip');
export const showTip = (e, t) => { tip.textContent = t; tip.hidden = false; const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.min(innerWidth - w - 8, Math.max(8, e.clientX + 14)) + 'px'; tip.style.top = Math.max(8, e.clientY - h - 12) + 'px'; };
export const hideTip = () => { tip.hidden = true; };
export const nice = (a, b, n) => { const raw = (b - a) / n, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 5, 10].map(k => k * p).find(k => k >= raw), out = []; for (let v = Math.ceil(a / s) * s; v <= b + 1e-9; v += s) out.push(Math.round(v * 1e6) / 1e6); return out; };
