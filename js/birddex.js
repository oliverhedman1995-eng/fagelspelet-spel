// Birddex: spelarens lokala bildarkiv. Bilderna (JPEG-blobbar) ligger i webbläsarens IndexedDB på telefonen, utan konto (N15).
// En post: { id, t (ms), art, namn, lat, stj (0–3), s (m längs leden), blob }. Alla anrop ger löften och kastar vid fel,
// så att anroparen kan säga till i stället för att tappa en bild (t.ex. privat surfning eller fullt lagringsutrymme).
const DB = 'fagelspelet', ST = 'birddex';
let dbp = null;
const open = () => dbp ||= new Promise((ok, no) => {
  if (!window.indexedDB) return no(new Error('IndexedDB saknas'));
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id', autoIncrement: true });
  r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; no(r.error) };
});
async function tx(mode, fn) {
  const db = await open();
  return new Promise((ok, no) => { const t = db.transaction(ST, mode), r = fn(t.objectStore(ST)); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error || new Error('lagringen avbröts')) });
}
export const addPhoto = p => tx('readwrite', s => s.add(p));
export const allPhotos = () => tx('readonly', s => s.getAll()).then(a => a.sort((x, y) => y.t - x.t)); // nyast först
export const delPhoto = id => tx('readwrite', s => s.delete(id));
// be webbläsaren att inte rensa bilderna när det blir ont om plats (Safari kan annars tömma lagringen efter en tid utan besök)
export const persist = () => navigator.storage?.persist?.().catch(() => false);
