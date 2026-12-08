// Huvudmeny (overlay, laddar inte om banan) + sparläge med 20-minutersregeln (E1 i specs/beta_plan.md).
// Läge i localStorage `fagel_lage` {v,lage,s,yaw,t_sist}: yngre än 20 min → spelet återupptas, annars börjar banan om.
// Profil, fågelbok och Birddex rörs aldrig av en omstart. Gubbe, Skins, Achievements och Arter ritas av js/menyvy.js.
export const LAGE = 'fagel_lage', MAX_MS = 20 * 60e3, VERSION = 'beta 0.1';
const lget = k => { try { return localStorage.getItem(k) } catch (e) { return null } };
export function lasLage(nu = Date.now()) {
  try { const l = JSON.parse(lget(LAGE)); if (l && l.v === 1 && Number.isFinite(l.s) && nu - l.t_sist >= 0 && nu - l.t_sist < MAX_MS) return l } catch (e) { }
  return null }
export const glomLage = () => { try { localStorage.removeItem(LAGE); sessionStorage.removeItem('fagel_ater') } catch (e) { } };

// vyer: {gubbe, skins, ach, arter}(container) ritar respektive skärm (js/menyvy.js) inne i menyn.
// hamta() → {lage:'map'|'hunt', s, yaw}; pausa(b); ljud: {av, satt(av)}; bok() öppnar fågelboken
export function skapaMeny({ hamta, pausa, ljud, bok, vyer = {}, tutorial = () => { } }) {
  let tSist = Date.now(), slut = false;
  const spara = () => { if (slut) return; try { localStorage.setItem(LAGE, JSON.stringify({ v: 1, ...hamta(), t_sist: tSist })) } catch (e) { } };
  const aktiv = () => { const nu = Date.now(); if (nu - tSist >= MAX_MS) return omstart(); tSist = nu };
  const omstart = () => { slut = true; glomLage(); location.reload() };
  for (const ev of ['pointerdown', 'keydown', 'wheel']) addEventListener(ev, aktiv, { capture: true, passive: true });
  addEventListener('pointermove', () => { if (Date.now() - tSist > 5000) aktiv() }, { passive: true });
  setInterval(spara, 5000);
  addEventListener('pagehide', spara);
  document.addEventListener('visibilitychange', () => { if (document.hidden) spara(); else aktiv() });

  const css = document.createElement('style');
  css.textContent = `#meny{position:fixed;inset:0;z-index:25;background:rgba(42,34,53,.55);display:flex;align-items:center;justify-content:center;padding:calc(12px + env(safe-area-inset-top,0px)) 12px calc(12px + env(safe-area-inset-bottom,0px));box-sizing:border-box;touch-action:pan-y}
#meny .box{width:100%;max-width:420px;max-height:100%;overflow:auto;padding:14px;box-sizing:border-box;display:flex;flex-direction:column;gap:8px}
#meny h2{margin:0 0 2px;font:800 24px var(--display)}#meny p{margin:0;font:700 13px/1.35 var(--body);color:var(--mute)}
#meny button{font:800 17px var(--display);min-height:48px;border-radius:14px;border:3px solid var(--ink);box-sizing:border-box;padding:6px 14px;color:var(--ink);background:var(--panel);box-shadow:0 3px 0 var(--ink);text-align:left;display:flex;justify-content:space-between;align-items:center;gap:8px}
#meny button small{font:700 12px var(--body);color:var(--mute)}#meny button.go{background:var(--leaf);color:#fff;justify-content:center}
#meny button[aria-disabled=true]{opacity:.8;box-shadow:none}#meny button.fara[data-sa=ja]{background:#f4b9a8}
#meny button:focus-visible{outline:4px solid #2f6fdb;outline-offset:2px}`;
  document.head.appendChild(css);
  const el = document.createElement('section'); el.id = 'meny'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Huvudmeny');
  const kommer = [['gubbe', 'Gubbe', 'Utseende och färger'], ['skins', 'Skins', 'Hattar, halsdukar, kameror'], ['ach', 'Achievements', 'Utmärkelser'], ['arter', 'Arter på Tuvan', 'Vilka du kan hitta']];
  el.innerHTML = `<div class="box pill"><h2>Meny</h2>
    <button class="go" id="mFort">Fortsätt spela</button>
    ${kommer.map(([id, n, u]) => `<button data-k="${id}">${n}<small>${u}</small></button>`).join('')}
    <button id="mTut">Så här spelar du<small>Visa guiden igen</small></button>
    <button id="mBok">Fågelbok<small>Dina fynd</small></button>
    <button id="mLjud" aria-pressed="true">Ljud<small id="mLjudT"></small></button>
    <button id="mOm" class="fara" data-sa="nej">Börja om banan<small>Du behåller allt du samlat</small></button>
    <p id="mMsg" role="status"></p><p>Fågelspelet ${VERSION}. Banan sparas när du lämnar spelet och återupptas inom 20 minuter.</p></div>`;
  document.body.appendChild(el);
  const box = el.querySelector('.box'), HUVUD = box.innerHTML, $ = id => el.querySelector('#' + id), msg = t => $('mMsg').textContent = t;
  const visaLjud = () => { $('mLjud').setAttribute('aria-pressed', !ljud.av()); $('mLjud').setAttribute('aria-label', 'Ljud ' + (ljud.av() ? 'av' : 'på')); $('mLjudT').textContent = ljud.av() ? 'Av' : 'På' };
  const fokus = document.activeElement;
  const hem = () => { box.innerHTML = HUVUD; visaLjud(); msg('') };
  const oppna = () => { el.hidden = false; pausa(true); if (!$('mFort')) box.innerHTML = HUVUD; visaLjud(); msg(''); $('mOm').dataset.sa = 'nej'; $('mFort').focus() };
  const stang = () => { if (el.hidden) return; el.hidden = true; pausa(false); (document.getElementById('bMenu') || fokus)?.focus?.() };
  el.addEventListener('click', e => {
    if (e.target === el) return stang();
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'mFort') stang();
    else if (b.dataset.k && vyer[b.dataset.k]) { const n = b.firstChild.textContent; box.innerHTML = `<h2>${n}</h2><div id="mVy"></div><button class="go" id="mTill">Tillbaka till menyn</button>`; box.scrollTop = 0; vyer[b.dataset.k]($('mVy')); $('mTill').focus() }
    else if (b.id === 'mTill') hem()
    else if (b.id === 'mTut') tutorial()
    else if (b.id === 'mBok') { stang(); bok() }
    else if (b.id === 'mLjud') { ljud.satt(!ljud.av()); visaLjud() }
    else if (b.id === 'mOm') { if (b.dataset.sa !== 'ja') { b.dataset.sa = 'ja'; msg('Tryck igen för att börja om från banans start.') } else omstart() } });
  addEventListener('keydown', e => { if (e.key === 'Escape') stang() });
  const k = document.createElement('button'); k.id = 'bMenu'; k.className = 'pill'; k.textContent = '☰'; k.setAttribute('aria-label', 'Meny'); k.title = 'Meny'; k.onclick = oppna;
  document.getElementById('top')?.prepend(k);
  return { oppna, stang, spara }
}
