import { lasLage } from './meny.js';
// Startsida: välkommen/inloggning → karaktär → naturreservat → spel. Egen modul, rör inget i spelkoden.
// Profil i localStorage (fagel_profil, fagel_av = frisyr som spelet redan läser, fagel_reservat). Inga hemligheter här.
// Visas en gång per session (sessionStorage fagel_start); aldrig i automattest (navigator.webdriver) utom med ?start.
// Inloggning: Google via Supabase (js/konto.js). Google nekar inloggning i en inbäddad artefakt (iframe); där kör spelet som gäst.
import * as konto from './konto.js';
import { visaOm } from './om.js';
const iram = (() => { try { return window.top !== window } catch (e) { return true } })();
// LÄGG IN RESERVAT: en rad i RESERVAT. Spelet har än så länge bara Stora Tuvan (tuvan_m.json).
export const RESERVAT = [{ id: 'stora_tuvan', namn: 'Stora Tuvan', plats: 'Naturreservat', text: 'Spång, hängbro och gömsle genom lövskog och vass. Tidig morgon, rastande tranor och talgoxar.', klart: true }];
const FRISYR = [['kort', 'Kort'], ['keps', 'Keps'], ['lockar', 'Lockar'], ['flator', 'Flätor']];

const q = new URLSearchParams(location.search), get = (k, d) => { try { return localStorage.getItem(k) ?? d } catch (e) { return d } }, set = (k, v) => { try { localStorage.setItem(k, v) } catch (e) { } };
const prof = () => { try { return JSON.parse(get('fagel_profil', '{}')) || {} } catch (e) { return {} } };
const KONTO = konto.starta().catch(e => ({ inloggad: false })); // alltid, även när startsidan hoppas över: tar emot retur från Google och synkar
let seen = false; try { seen = !!sessionStorage.getItem('fagel_start') } catch (e) { }
if (!q.has('start') && (seen || navigator.webdriver || (lasLage() && prof().namn !== undefined))) { /* ingen startsida */ } else {
  const css = document.createElement('style');
  css.textContent = `#start{position:fixed;inset:0;z-index:30;background:#e9d9a8 url(assets/start/bakgrund.webp) center/cover;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;padding:calc(16px + env(safe-area-inset-top,0px)) 14px calc(18px + env(safe-area-inset-bottom,0px));box-sizing:border-box;touch-action:pan-y;overflow:auto}
#start h1{position:absolute;top:calc(8% + env(safe-area-inset-top,0px));left:0;right:0;margin:0;text-align:center;font:800 clamp(42px,13vw,72px)/.95 var(--display);color:#fffdf6;-webkit-text-stroke:3px var(--ink);paint-order:stroke fill;text-shadow:0 5px 0 var(--ink)}
#start h1 small{display:block;font:800 clamp(15px,4.4vw,20px) var(--display);-webkit-text-stroke:0;text-shadow:none;color:var(--ink);background:#ffe08a;border:3px solid var(--ink);border-radius:14px;width:max-content;margin:12px auto 0;padding:2px 14px}
#start .box{width:100%;max-width:440px;padding:14px;box-sizing:border-box;display:flex;flex-direction:column;gap:10px}
#start h2{margin:0;font:800 22px var(--display)}#start p{margin:0;font:700 14px/1.35 var(--body);color:var(--mute)}
#start button,#start input{font:800 17px var(--display);min-height:48px;border-radius:14px;border:3px solid var(--ink);box-sizing:border-box;padding:6px 14px;color:var(--ink);background:var(--panel);box-shadow:0 3px 0 var(--ink)}
#start input{width:100%;box-shadow:none;font-family:var(--body)}#start button.go{background:var(--leaf);color:#fff}#start button[disabled],#start button[aria-disabled=true]{opacity:.6;box-shadow:none}
#start button:focus-visible,#start input:focus-visible{outline:4px solid #2f6fdb;outline-offset:2px}
#start .opts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}#start .opts button{padding:4px 2px;font-size:14px;display:flex;flex-direction:column;align-items:center;gap:2px}
#start .opts button[aria-pressed=true]{background:#ffe08a}#start .av{width:64px;height:64px;background-size:800% 300%;image-rendering:auto}
#start .kort{display:flex;gap:12px;text-align:left;align-items:center;min-height:0;width:100%}#start .kort span{display:block;font:700 13px/1.3 var(--body)}#start .kort b{display:block;font:800 20px var(--display)}
#start .steg{display:flex;gap:6px;justify-content:center}#start .steg i{width:26px;height:8px;border-radius:4px;border:2px solid var(--ink);background:var(--panel)}#start .steg i.p{background:var(--leaf)}
#start .lank{background:none;border:0;box-shadow:none;text-decoration:underline;min-height:44px;font-size:15px}`;
  document.head.appendChild(css);
  const el = document.createElement('section'); el.id = 'start'; el.setAttribute('aria-label', 'Startsida');
  document.body.appendChild(el);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const av0 = get('fagel_av') ? (() => { try { return JSON.parse(get('fagel_av')).style } catch (e) { return null } })() : null, st0 = FRISYR.some(f => f[0] === av0) ? av0 : 'kort';
  const P = { namn: prof().namn || '', style: st0, konto: prof().konto || null, reservat: get('fagel_reservat', RESERVAT[0].id) };
  const stegPrick = n => `<div class="steg" aria-hidden="true">${[1, 2, 3].map(i => `<i class="${i <= n ? 'p' : ''}"></i>`).join('')}</div>`;
  const vy = (n, html) => { el.innerHTML = `<h1>Fågelspelet<small>Tuvan väntar</small></h1><div class="box pill" role="group">${stegPrick(n)}${html}</div>`; const f = el.querySelector('input,button.go'); if (f && n > 1) f.focus({ preventScroll: true }) };
  const klar = () => {
    set('fagel_profil', JSON.stringify({ namn: P.namn, konto: P.konto })); set('fagel_reservat', P.reservat);
    const gammal = av0 || 'kort'; set('fagel_av', JSON.stringify({ ...JSON.parse(get('fagel_av', '{}') || '{}'), style: P.style }));
    try { sessionStorage.setItem('fagel_start', '1') } catch (e) { }
    if (gammal !== P.style) location.reload(); else el.remove() };
  const steg1 = () => vy(1, `<h2>${P.namn ? 'Välkommen tillbaka, ' + esc(P.namn) : 'Välkommen'}</h2>${konto.inloggad()
    ? `<p>Inloggad som ${esc(konto.epost())}. Dina fynd sparas på kontot.</p><button class="lank" id="ut">Logga ut</button><button class="lank" id="rad">Radera mitt konto</button>`
    : `<p>Logga in för att spara dina fynd, eller fortsätt som gäst. Det går bra att logga in senare.</p><button id="google" ${iram ? 'aria-disabled="true"' : ''}>Logga in med Google${iram ? ' (öppna spelet i egen flik)' : ''}</button>`}
    <button class="go" id="gast">${P.namn || konto.inloggad() ? 'Fortsätt' : 'Fortsätt som gäst'}</button><button class="lank" id="integ">Integritet och feedback</button><p id="lm" role="status"></p>`);
  const steg2 = () => vy(2, `<h2>Skapa din fågelskådare</h2><label for="nm"><p>Namn (visas i fågelboken)</p></label><input id="nm" maxlength="20" autocomplete="nickname" value="${esc(P.namn)}" placeholder="Ditt namn">
    <p>Frisyr</p><div class="opts">${FRISYR.map(([id, n]) => `<button data-s="${id}" aria-pressed="${id === P.style}"><div class="av" role="img" aria-label="${n}" style="background-image:url(assets/gubbe/gubbe_${id}.webp);background-position:${6 / 7 * 100}% 0"></div>${n}</button>`).join('')}</div>
    <button class="go" id="vidare">Vidare</button><button class="lank" id="tillb">Tillbaka</button>`);
  const steg3 = () => vy(3, `<h2>Välj naturreservat</h2>${RESERVAT.map(r => `<button class="kort" data-r="${r.id}" aria-pressed="${r.id === P.reservat}"><div><b>${esc(r.namn)}</b><span>${esc(r.plats)}. ${esc(r.text)}</span></div></button>`).join('')}<p>Fler reservat kommer.</p>
    <button class="go" id="spela">Spela i ${esc((RESERVAT.find(r => r.id === P.reservat) || RESERVAT[0]).namn)}</button><button class="lank" id="tillb">Tillbaka</button>`);
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'google') { if (iram) el.querySelector('#lm').textContent = 'Google tillåter inte inloggning här. Öppna spelet på dess egen adress, eller spela som gäst.'; else konto.loggaIn().catch(() => { el.querySelector('#lm').textContent = 'Inloggningen kunde inte startas. Du kan spela som gäst.' }); return }
    if (b.id === 'integ') { visaOm(); return }
    if (b.id === 'ut') { konto.loggaUt(); steg1(); return }
    if (b.id === 'rad') { b.id = 'rad2'; b.textContent = 'Säker? Tryck igen: kontot och moln-sparningen raderas'; return }
    if (b.id === 'rad2') { b.disabled = true; konto.radera().then(ok => { steg1(); el.querySelector('#lm').textContent = ok ? 'Kontot är raderat. Fynd på den här telefonen finns kvar.' : 'Kunde inte radera just nu. Försök igen.' }); return }
    if (b.dataset.s) { P.style = b.dataset.s; el.querySelectorAll('[data-s]').forEach(x => x.setAttribute('aria-pressed', x === b)); return }
    if (b.dataset.r) { P.reservat = b.dataset.r; steg3(); return }
    if (b.id === 'gast') steg2(); else if (b.id === 'vidare') { P.namn = el.querySelector('#nm').value.trim().slice(0, 20); steg3() } else if (b.id === 'tillb') (el.querySelector('#nm') ? steg1 : steg2)(); else if (b.id === 'spela') klar() });
  KONTO.then(steg1);
}
