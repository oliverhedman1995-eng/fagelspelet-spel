// "Arter du kan hitta på Tuvan" (E4): spelets arter ur species/arter.json med raritet, säsong, tid på dygnet och fågelbokens fynd.
// Ritas inne i huvudmenyn (vyer.arter). Siffrorna sasong/tid (0–1, saknas = 1) visas som tre nivåer.
import { RAR } from './fagelbok.js';
const SAS = [['var', 'Vår'], ['sommar', 'Sommar'], ['host', 'Höst'], ['vinter', 'Vinter']], TID = [['morgon', 'Morgon'], ['middag', 'Middag'], ['kvall', 'Kväll']];
const niva = v => v == null ? 3 : v >= .6 ? 3 : v >= .25 ? 2 : v > 0 ? 1 : 0; // 3 = ofta, 2 = ibland, 1 = sällan, 0 = aldrig
const NIVA = ['aldrig', 'sällan', 'ibland', 'ofta'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// bok = createFagelbok(...) (arter, bok, silhouette); nu = { sasong, tid } för att markera det som gäller just nu
export function skapaArter({ bok, nu = () => ({}) }) {
  const css = document.createElement('style');
  css.textContent = `#mVy .av{display:block}
#mVy .av .sub{margin:0 0 8px;font:700 13px var(--body);color:var(--mute)}
#mVy .av button{font:800 15px var(--display);min-height:44px;border-radius:14px;border:3px solid var(--ink);padding:4px 14px;color:var(--ink);background:var(--panel);box-shadow:0 3px 0 var(--ink)}
#mVy .av button:focus-visible{outline:4px solid #2f6fdb;outline-offset:2px}
#mVy .av .filt{display:flex;gap:8px;margin:0 0 10px}#mVy .av .filt button{flex:1;padding:4px 6px}#mVy .av .filt button[aria-pressed=true]{background:#ffe08a}
#mVy .av ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
#mVy .av li{display:flex;gap:10px;padding:8px;background:#fffdf6;border:3px solid var(--ink);border-radius:16px;box-shadow:0 3px 0 var(--ink)}#mVy .av li.ej{background:#e9e1cc}
#mVy .av .im{flex:none;width:76px;height:76px;border-radius:10px;background:#d9cfb5 center/contain no-repeat}#mVy .av li.ej .im{background-color:transparent;filter:brightness(0) opacity(.5)}
#mVy .av .tx{min-width:0;flex:1}#mVy .av b{display:block;font:800 17px/1.15 var(--display)}#mVy .av i{display:block;font:italic 500 12px var(--body);color:var(--mute)}
#mVy .av .rt{display:inline-block;color:#fff;border-radius:8px;padding:0 7px;font:800 10px var(--display);letter-spacing:.06em;text-transform:uppercase;margin:3px 6px 0 0}
#mVy .av .fynd{font:800 12px var(--display);color:#2f7a3a}#mVy .av li.ej .fynd{color:var(--mute)}
#mVy .av .chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px;font:700 11px var(--body)}#mVy .av .chips span{border:2px solid var(--ink);border-radius:9px;padding:0 6px;background:#fffdf6}
#mVy .av .chips .n3{background:#b9e0b4}#mVy .av .chips .n2{background:#e4efc4}#mVy .av .chips .n1{background:#f3ecd2;color:var(--mute)}#mVy .av .chips .n0{border-color:#bbb;color:#aaa;background:#f3f1ea;text-decoration:line-through}
#mVy .av .chips .nu{outline:3px solid #2f6fdb;outline-offset:1px}#mVy .av p{margin:6px 0 0;font:500 13px/1.35 var(--body)}#mVy .av .tom{text-align:center;font:700 14px var(--body);color:var(--mute);padding:20px}`;
  document.head.appendChild(css);
  let filt = 'alla';
  const chips = (tab, d, nuId) => tab.map(([id, n]) => { const v = niva(d?.[id]); return `<span class="n${v}${id === nuId ? ' nu' : ''}" title="${n}: ${NIVA[v]}" aria-label="${n}: ${NIVA[v]}${id === nuId ? ' (just nu)' : ''}">${n}</span>` }).join('');
  const sil = {}; // siluett/bild laddas bara för det som syns
  let el;
  function rita() {
    const n = nu(), A = bok.arter, B = bok.bok, hittade = A.filter(a => B[a.id]).length;
    const lista = A.filter(a => filt === 'alla' || (filt === 'hittade') === !!B[a.id]);
    el.innerHTML = `<div class="av"><p class="sub">${hittade} av ${A.length} hittade. Blå ram = gäller just nu.</p>
      <div class="filt" role="group" aria-label="Visa">${[['alla', 'Alla'], ['hittade', 'Hittade'], ['saknas', 'Saknas']].map(([k, t]) => `<button data-f="${k}" aria-pressed="${k === filt}">${t}</button>`).join('')}</div>
      <ul>${lista.map(a => { const r = B[a.id]; return `<li class="${r ? '' : 'ej'}"><span class="im" data-id="${esc(a.id)}"></span><div class="tx"><b>${esc(a.namn)}</b><i>${esc(a.lat)}</i>
        <span class="rt" style="background:${RAR[a.raritet] || RAR.Vanlig}">${esc(a.raritet)}</span><span class="fynd">${r ? '✓ Hittad ' + '★'.repeat(r.stjarnor) : 'Inte hittad än'}</span>
        <div class="chips" aria-label="Säsong">${chips(SAS, a.sasong, n.sasong)}</div><div class="chips" aria-label="Tid på dygnet">${chips(TID, a.tid, n.tid)}</div>
        <p>${esc(a.fakta)}</p></div></li>` }).join('') || '<li class="tom">Inget här än.</li>'}</ul></div>`;
    el.querySelectorAll('.im').forEach(s => { const id = s.dataset.id, r = B[id]; if (r?.bild) s.style.backgroundImage = `url("${r.bild}")`; else bok.silhouette(id)?.then(u => { if (u) s.style.backgroundImage = `url("${u}")` }) });
  }
  // vy(container): ritas inne i menyn (menyn har egen Tillbaka-knapp och stänger med Escape)
  return { vy(c) { el = c; rita(); c.onclick = e => { const b = e.target.closest('[data-f]'); if (b) { filt = b.dataset.f; rita(); c.querySelector(`[data-f="${filt}"]`).focus() } } } };
}
