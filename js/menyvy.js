// Menyvyer för samlingen (E3): Gubbe (frisyr + färger), Skins, Achievements och Arter på Tuvan. Äger också samlingens tillstånd (js/profil.js)
// och krokarna: fynd från kameran (årstid/tid), gömslet nått, ny-utmärkelse-toast, uppdatering av gubbens textur utan omladdning.
import * as P from './profil.js';
import { FARG, FRISYR, STANDARD, bygg, ruta, swatch, arDekor } from './gubbval.js';
const AV = 'fagel_av', j = s => { try { return JSON.parse(s) } catch (e) { return null } };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function skapaSamling({ bok, arter, sasong, tid, tillampa }) {
  const s = P.rensaVal(P.las()), stil = () => { const a = j(localStorage.getItem(AV)) || {}; return FRISYR.some(f => f[0] === a.style) ? a.style : 'kort' };
  const val = () => ({ ...STANDARD, ...s.vald, stil: stil() }), st = () => P.stats(bok.bok, arter, s), spar = () => P.spara(s);
  const css = document.createElement('style');
  css.textContent = `#sToast{position:fixed;left:50%;transform:translateX(-50%);top:calc(120px + env(safe-area-inset-top,0px));z-index:40;max-width:calc(100% - 24px);padding:8px 16px;text-align:center;font:800 15px/1.25 var(--display);pointer-events:none}
#sToast small{display:block;font:700 12px var(--body);color:var(--mute)}
.sv{flex:none}.sv canvas{position:static;inset:auto;display:block;touch-action:auto}.sv h3{margin:6px 0 2px;font:800 15px var(--display)}.sv .rad{display:flex;flex-wrap:wrap;gap:8px}
.sv button{min-height:44px;min-width:44px}.sv .val{padding:2px 10px;font-size:14px;display:flex;align-items:center;gap:6px}.sv .val[aria-pressed=true]{background:#ffe08a}
.sv .sw{width:22px;height:22px;border-radius:50%;border:2px solid var(--ink);flex:none}
.sv .forh{display:flex;justify-content:center;position:sticky;top:-14px;z-index:2;background:var(--panel);padding:4px 0;border-bottom:2px solid #0002}.sv .forh canvas{width:120px;height:120px}
.sv .tile{display:flex;justify-content:flex-start !important;gap:8px;align-items:center;text-align:left;padding:4px 8px;width:100%}.sv .tile canvas{width:64px;height:64px;flex:none}.sv .tile[aria-pressed=true]{background:#ffe08a}.sv .tile.las{opacity:.62}
.sv .tile b{display:block;font:800 14px var(--display)}.sv .tile small{display:block;font:700 12px/1.25 var(--body);color:var(--mute)}
.sv .ach{display:flex;gap:10px;align-items:center;padding:6px 8px;border:2px solid var(--ink);border-radius:12px;background:var(--panel)}.sv .ach.klar{background:#e3f3d6}
.sv .ach i{font-style:normal;font-size:24px;width:30px;text-align:center}.sv .ach b{display:block;font:800 14px var(--display)}.sv .ach small{display:block;font:700 12px/1.25 var(--body);color:var(--mute)}
.sv .bar{height:6px;border-radius:3px;border:1px solid var(--ink);background:#fff;overflow:hidden;margin-top:3px}.sv .bar span{display:block;height:100%;background:var(--leaf)}
.sv .art{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:6px 8px;border:2px solid var(--ink);border-radius:12px;background:var(--panel)}.sv .art.ej{opacity:.7}.sv .art b{display:block;font:800 14px var(--display)}.sv .art small{font:700 12px var(--body);color:var(--mute)}`;
  document.head.appendChild(css);
  const tst = document.createElement('div'); tst.id = 'sToast'; tst.className = 'pill'; tst.hidden = true; tst.setAttribute('role', 'status'); document.body.appendChild(tst);
  let tT = 0; const toast = (a, b) => { tst.innerHTML = `${a}${b ? `<small>${b}</small>` : ''}`; tst.hidden = false; clearTimeout(tT); tT = setTimeout(() => tst.hidden = true, 4500) };

  let atlas = null; const bygga = () => bygg(val()).then(c => { atlas = c; tillampa(c); return c });
  const kolla = (tyst) => { const nya = P.utvardera(s, st()); if (nya.length) { spar(); if (!tyst) { const sk = P.nyaSkins(nya); toast('🏆 ' + nya.map(a => esc(a.namn)).join(' · '), sk.length ? 'Ny skin: ' + sk.map(x => esc(x.namn)).join(', ') : '') } } return nya };
  // krokar
  const orig = bok.fynd; bok.fynd = (id, stj, bild) => { const r = orig(id, stj, bild); if (r) { s.sas[sasong] = 1; s.dag[tid] = 1; spar(); kolla() } return r };
  const tick = sMax => { if (!s.gomslet && sMax != null && sMax >= tick.slut) { s.gomslet = 1; spar(); kolla() } }; tick.slut = 1e9;
  kolla(true); bygga().catch(e => console.warn('gubbval', e));

  const val_ = (el, grupp) => FARG[grupp].map(([id, n]) => `<button class="pill val" data-f="${grupp}:${id}" aria-pressed="${(s.vald[grupp] || FARG[grupp][0][0]) === id}" aria-label="${n}"><i class="sw" style="background:${swatch(grupp, id)}"></i>${n}</button>`).join('');
  function gubbe(el) {
    const rita = () => { const f = el.querySelector('.forh'); f.replaceChildren(ruta(atlas, 0, 6, 192)) };
    el.innerHTML = `<div class="sv"><div class="forh" role="img" aria-label="Din gubbe"></div>
      <h3>Frisyr</h3><div class="rad">${FRISYR.map(([id, n]) => `<button class="pill val" data-st="${id}" aria-pressed="${stil() === id}">${n}</button>`).join('')}</div>
      ${[['jacka', 'Jacka'], ['hatt', 'Hatt'], ['har', 'Hår'], ['hud', 'Hud']].map(([g, n]) => `<h3>${n}</h3><div class="rad" data-g="${g}">${val_(el, g)}</div>`).join('')}</div>`;
    (atlas ? Promise.resolve(atlas) : bygga()).then(rita);
    el.onclick = e => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.st) { const a = j(localStorage.getItem(AV)) || {}; try { localStorage.setItem(AV, JSON.stringify({ ...a, style: b.dataset.st })) } catch (x) { } el.querySelectorAll('[data-st]').forEach(x => x.setAttribute('aria-pressed', x === b)) }
      else if (b.dataset.f) { const [g, id] = b.dataset.f.split(':'); s.vald[g] = id; spar(); b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)) } else return;
      bygga().then(rita) } }
  const tileCache = new Map();
  async function skins(el) {
    const vy = () => P.SLOTS.map(([slot, namn]) => `<h3>${namn}</h3><div class="rad" style="flex-direction:column">${[{ id: null, namn: 'Ingen' }, ...P.SKINS.filter(x => x.slot === slot)].map(sk => {
      const las = sk.id && !P.skinLast(sk, s), pa = (s.vald[slot] || null) === sk.id, ach = sk.ach && P.ACH.find(a => a.id === sk.ach);
      return `<button class="pill tile${las ? ' las' : ''}" data-sk="${sk.id || ''}" data-slot="${slot}" aria-pressed="${pa}" ${las ? 'aria-disabled="true"' : ''}><canvas width="64" height="64" data-i="${sk.id || ''}" role="img" aria-label="${esc(sk.namn)}"></canvas><span><b>${las ? '🔒 ' : ''}${esc(sk.namn)}</b>${sk.id ? `<small>${las ? (ach ? 'Utmärkelse: ' + esc(ach.namn) + ' – ' + esc(ach.text) : `${sk.irl} arter på plats och i spelet. ${P.IRL_TEXT}`) : ach ? 'Från: ' + esc(ach.namn) : ''}</small>` : ''}</span></button>` }).join('')}</div>`).join('');
    el.innerHTML = `<div class="sv"><p id="sMsg" role="status">Tryck på en skin för att ta på eller av den.</p>${vy()}</div>`; const msg = t => el.querySelector('#sMsg').textContent = t;
    const fyll = async () => { for (const c of el.querySelectorAll('canvas[data-i]')) { const id = c.dataset.i, slot = c.closest('button').dataset.slot; const v = { ...val(), hatt_dekor: null, hals: null, glas: null, kamera: null, ...(id ? { [slot]: id } : {}) }, nyckel = JSON.stringify(v);
      if (!tileCache.has(nyckel)) tileCache.set(nyckel, await bygg(v)); const t = ruta(tileCache.get(nyckel), 0, 6, 64); c.getContext('2d').drawImage(t, 0, 0); await new Promise(r => setTimeout(r)) } }; fyll();
    el.onclick = e => { const b = e.target.closest('button.tile'); if (!b) return; const sk = P.SKINS.find(x => x.id === b.dataset.sk), slot = b.dataset.slot;
      if (sk && !P.skinLast(sk, s)) return msg(sk.irl ? P.IRL_TEXT : 'Låses upp av utmärkelsen ' + P.ACH.find(a => a.id === sk.ach).namn + '.');
      const nytt = sk ? (s.vald[slot] === sk.id ? null : sk.id) : null; s.vald[slot] = nytt; spar();
      el.querySelectorAll(`button.tile[data-slot="${slot}"]`).forEach(x => x.setAttribute('aria-pressed', (x.dataset.sk || null) === nytt)); msg(nytt ? sk.namn + ' på.' : 'Av.'); bygga() } }
  function ach(el) { const S = st(), klara = P.ACH.filter(a => s.tid[a.id]).length;
    el.innerHTML = `<div class="sv"><p>${klara} av ${P.ACH.length} utmärkelser</p><div class="rad" style="flex-direction:column">${P.ACH.map(a => { const n = Math.min(a.min, S[a.stat] || 0), k = !!s.tid[a.id], sk = P.SKINS.find(x => x.ach === a.id);
      return `<div class="ach${k ? ' klar' : ''}"><i aria-hidden="true">${k ? '🏆' : '🔒'}</i><div style="flex:1"><b>${esc(a.namn)}</b><small>${esc(a.text)}${sk ? ` Ger skin: ${esc(sk.namn)}.` : ''}</small>${k ? `<small>Klar ${new Date(s.tid[a.id]).toLocaleDateString('sv-SE')}</small>` : a.min > 1 ? `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${a.min}" aria-valuenow="${n}"><span style="width:${n / a.min * 100}%"></span></div><small>${n} / ${a.min}</small>` : ''}</div></div>` }).join('')}</div></div>` }
  function artervy(el) { let sas = sasong; const B = bok.bok;
    const rita = () => { const lista = arter.filter(a => (a.sasong?.[sas] ?? 1) > 0), n = lista.filter(a => B[a.id]).length;
      el.innerHTML = `<div class="sv"><div class="rad">${P.SASONGER.map(x => `<button class="pill val" data-sa="${x}" aria-pressed="${x === sas}">${P.SAS_NAMN[x]}</button>`).join('')}</div><p>${n} av ${lista.length} arter funna på ${P.SAS_NAMN[sas].toLowerCase()}en</p><div class="rad" style="flex-direction:column">${lista.map(a => `<div class="art${B[a.id] ? '' : ' ej'}"><div><b>${B[a.id] ? esc(a.namn) : '? ' + esc(a.namn)}</b><small>${esc(a.lat || '')} · ${esc(a.raritet || '')}</small></div><span>${B[a.id] ? '✓ funnen' : 'ej sedd'}</span></div>`).join('')}</div></div>` };
    rita(); el.onclick = e => { const b = e.target.closest('[data-sa]'); if (b) { sas = b.dataset.sa; rita() } } }
  return { vyer: { gubbe, skins, ach, arter: artervy }, tick, kolla, state: s, val, bygga, get atlas() { return atlas } } }
