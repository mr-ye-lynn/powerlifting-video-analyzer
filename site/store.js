// Where lifts are kept. On claude.ai: the person's own private part of the artifact's database, with videos among its files.
// Anywhere else: this browser.
const PART = 180000; // the database takes at most 256 KB per document
const again = async f => { try { return await f(); } catch (e) { if (e?.code !== 'unavailable' && e?.code !== 'store_unavailable') throw e; await new Promise(r => setTimeout(r, 600 + Math.random() * 900)); return f(); } };
async function cloud(onSets, onLost) {
  const [user, db] = await Promise.all([window.claude.use('user'), window.claude.use('db')]), id = user && db && await user.id(); if (!id) return null;
  const sets = db.collection('data/users/' + id), tracks = db.collection(`data/users/${id}/lists/tracks`), parts = s => Array.from({length: s.parts || 0}, (_, i) => tracks.doc(`${s.id}-${i}`));
  let files = null; window.claude.use('assets').then(a => { files = a; me.canKeep = !!a; me.onchange?.(); }).catch(() => {});
  const me = {kind: 'account', canKeep: false,
    put: s => again(() => sets.doc(s.id).set(s)), drop: s => again(() => sets.doc(s.id).delete()), purge: s => Promise.allSettled([...parts(s).map(d => d.delete()), ...(s.video && files ? [files.delete(s.video)] : [])]),
    async putTrack(s, str) { const n = Math.ceil(str.length / PART); for (let i = 0; i < n; i++) await again(() => tracks.doc(`${s.id}-${i}`).set({d: str.slice(i * PART, (i + 1) * PART)})); await Promise.allSettled(parts(s).slice(n).map(d => d.delete())); return n; },
    async getTrack(s) { const q = await Promise.all(parts(s).map(d => again(() => d.get()))); if (q.some(p => !p.exists)) throw Error('The tracking for this lift could not be found.'); return q.map(p => p.data().d).join(''); },
    putVideo: async blob => (await again(() => files.upload(blob, {type: blob.type.split(';')[0]}))).id, getVideo: async s => { const url = '/_blob/' + s.video; try { const r = await fetch(url); if (r.ok) return {blob: await r.blob()}; } catch {} return {url}; }, dropVideo: async s => { await files?.delete(s.video); }};
  await new Promise((ok, no) => { let first = true; const slow = setTimeout(() => onLost('Your history is taking a while to load.'), 10000);
    sets.onSnapshot(q => { if (q.metadata?.fromCache && first && !q.docs.length) return; if (!q.metadata?.fromCache) { clearTimeout(slow); onLost(''); } onSets(q.docs.map(d => ({...d.data(), id: d.id})).filter(d => d.lift && d.at)); if (first && !q.metadata?.fromCache) { first = false; ok(); } },
      e => { clearTimeout(slow); onLost('Your history can’t be reached right now. New lifts may not be saved.'); if (first) no(e); }); });
  return me;
}
async function local(onSets) {
  let db = null; const all = new Map(), mem = new Map();
  try { db = await new Promise((ok, no) => { const q = indexedDB.open('lift-history', 1); q.onupgradeneeded = () => { q.result.createObjectStore('sets', {keyPath: 'id'}); q.result.createObjectStore('files'); }; q.onsuccess = () => ok(q.result); q.onerror = q.onblocked = () => no(q.error); }); } catch {}
  const run = (store, mode, f) => new Promise((ok, no) => { const t = db.transaction(store, mode), q = f(t.objectStore(store)); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || Error('full')); });
  const file = {put: (k, v) => db ? run('files', 'readwrite', s => s.put(v, k)) : void mem.set(k, v), get: k => db ? run('files', 'readonly', s => s.get(k)) : mem.get(k), drop: k => db ? run('files', 'readwrite', s => s.delete(k)) : mem.delete(k)};
  if (db) for (const s of await run('sets', 'readonly', s => s.getAll())) all.set(s.id, s); const tell = () => onSets([...all.values()]); tell();
  return {kind: db ? 'browser' : 'memory', canKeep: !!db,
    put: async s => { if (db) await run('sets', 'readwrite', q => q.put(s)); all.set(s.id, s); tell(); }, drop: async s => { if (db) await run('sets', 'readwrite', q => q.delete(s.id)); all.delete(s.id); tell(); }, purge: async s => { await file.drop('t-' + s.id); if (s.video) await file.drop(s.video); },
    putTrack: async (s, str) => { await file.put('t-' + s.id, str); return 1; }, getTrack: async s => { const t = await file.get('t-' + s.id); if (!t) throw Error('The tracking for this lift could not be found.'); return t; },
    putVideo: async blob => { const k = 'v-' + Date.now().toString(36); await file.put(k, blob); return k; }, getVideo: async s => { const b = await file.get(s.video); if (!b) throw Error('missing'); return {blob: b}; }, dropVideo: s => file.drop(s.video)};
}
/* A store has: kind, canKeep (can hold videos), put, drop and purge (a lift's summary, then its tracking and video), putTrack,
   getTrack, putVideo, getVideo ({blob} or {url}), dropVideo.
   onSets gets the full list whenever it changes. onLost gets a message when the store is slow or gone, '' when it is fine.
   Lifts logged by earlier versions of this page are carried over. */
export async function openStore(onSets, onLost) {
  let have = []; const keep = a => { have = a; onSets(a); }; let s = null; if (window.claude?.use) s = await cloud(keep, onLost); s ||= await local(keep);
  try { const old = JSON.parse(localStorage.getItem('lift-log') || '[]'); for (const q of old) if (q.id && !have.some(z => z.id === q.id)) await s.put(q); if (old.length) localStorage.removeItem('lift-log'); } catch {}
  return s;
}
