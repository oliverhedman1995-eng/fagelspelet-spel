// Om spelet: version, integritet, feedback, samtycke för GPS/kamera, offline (service worker). Egen modul, rör inget i spelkoden.
// Öppnas av ⓘ-knappen (#bOm) och av länken på startsidan (visaOm). Menyn (E1) kan återanvända visaOm().
export const VERSION = 'beta 0.1 · 2026-12-08';
// Skicka feedback: sätt adressen här (en rad) så öppnas e-postappen. Tom = rapporten kopieras eller delas i stället.
export const FEEDBACK_MAIL = '';
const q = new URLSearchParams(location.search);
const get = (k, d) => { try { return localStorage.getItem(k) ?? d } catch (e) { return d } };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const INTEGRITET = [
  ['Det här sparas på din telefon', 'Namn och frisyr du valde, din fågelbok, bilderna du tar i spelet (Birddex), årstid och inställningar. Det stannar på telefonen och försvinner om du rensar webbläsarens data.'],
  ['Om du loggar in med Google (valfritt)', 'Då sparas din e-postadress och ditt namn hos inloggningstjänsten Supabase, och din fågelbok (utan bilder), gubbe, speltid och årstid synkas till ditt konto. Du kan alltid spela som gäst. "Radera mitt konto" tar bort kontot och allt som sparats i molnet.'],
  ['Plats (GPS), när funktionen kommer', 'Spelet frågar först. GPS används bara för att kolla att du står i naturreservatet när du tar en fågelbild på riktigt. Vi sparar bara ja eller nej, art och datum, inte var du var.'],
  ['Kamera, när funktionen kommer', 'Spelet frågar först. Bilden tas i spelet och skickas för att bestämma art. Vi sparar den inte hos oss.'],
  ['Det här gör vi inte', 'Ingen reklam, ingen spårning, ingen försäljning av data, inga kakor för analys.'],
  ['Externa tjänster', 'Teckensnitt hämtas från Google Fonts och 3D-biblioteket från cdnjs. De ser din IP-adress när spelet laddas. Inloggning går via Google och Supabase.'],
];

let sheet;
function bygg() {
  const css = document.createElement('style');
  css.textContent = `#om{position:fixed;inset:0;z-index:40;background:var(--panel,#fffdf6);color:var(--ink,#2a2235);display:flex;flex-direction:column;padding:calc(12px + env(safe-area-inset-top,0px)) 12px calc(12px + env(safe-area-inset-bottom,0px));box-sizing:border-box}
#om header{display:flex;align-items:center;gap:8px;margin-bottom:10px}#om h2{flex:1;margin:0;font:800 22px var(--display)}#om h3{margin:14px 0 2px;font:800 17px var(--display)}
#om .in{flex:1;overflow:auto;touch-action:pan-y;-webkit-user-select:text;user-select:text;font:700 15px/1.45 var(--body)}#om p{margin:0 0 6px}
#om button{font:800 16px var(--display);min-height:44px;padding:4px 14px;color:var(--ink,#2a2235);background:var(--panel,#fffdf6);border:3px solid var(--ink,#2a2235);border-radius:16px;box-shadow:0 3px 0 var(--ink,#2a2235)}
#om textarea{width:100%;min-height:90px;box-sizing:border-box;font:700 15px var(--body);border:3px solid var(--ink,#2a2235);border-radius:12px;padding:8px;color:var(--ink,#2a2235);background:#fff;-webkit-user-select:text;user-select:text}
#om button:focus-visible,#om textarea:focus-visible{outline:4px solid #2f6fdb;outline-offset:2px}#om .rad{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}#om .mute{color:var(--mute,#6c6478);font-size:13px}`;
  document.head.appendChild(css);
  sheet = document.createElement('section'); sheet.id = 'om'; sheet.hidden = true; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', 'Om spelet, integritet och feedback');
  document.body.appendChild(sheet);
  sheet.addEventListener('keydown', e => { if (e.key === 'Escape') stang() });
  sheet.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'omX') stang(); else if (b.id === 'omSkicka') skicka(); else if (b.id === 'omTaBort') { try { localStorage.removeItem('fagel_samtycke') } catch (er) { } visaOm() }
  });
}
let fore = null;
function stang() { sheet.hidden = true; if (fore && fore.focus) fore.focus() }
export async function visaOm() {
  if (!sheet) bygg();
  fore = document.activeElement;
  const sam = samtyckeNu(), lagring = await navigator.storage?.estimate?.().catch(() => null);
  const mb = lagring && lagring.usage ? Math.round(lagring.usage / 1048576) + ' MB sparat för offline' : '';
  sheet.innerHTML = `<header><h2>Om Fågelspelet</h2><button id="omX">Stäng</button></header><div class="in">
    <p class="mute">Version ${esc(VERSION)}${mb ? ' · ' + mb : ''}${navigator.onLine === false ? ' · offline' : ''}</p>
    <h3>Integritet</h3>${INTEGRITET.map(([h, t]) => `<p><b>${esc(h)}.</b> ${esc(t)}</p>`).join('')}
    <p class="mute">Ditt samtycke: GPS ${sam.gps ? 'ja' : 'inte givet'}, kamera ${sam.kamera ? 'ja' : 'inte givet'}. ${sam.gps || sam.kamera ? '<button id="omTaBort">Dra tillbaka samtycke</button>' : ''}</p>
    <h3>Hittade du en bugg eller har en idé?</h3><label for="omTxt" class="mute">Beskriv vad som hände. Version och enhet bifogas, inget annat.</label>
    <textarea id="omTxt" maxlength="1000"></textarea><div class="rad"><button id="omSkicka">${FEEDBACK_MAIL ? 'Skicka feedback' : 'Kopiera feedback'}</button></div><p id="omSt" role="status" class="mute"></p></div>`;
  sheet.hidden = false; sheet.querySelector('#omX').focus();
}
const rapport = txt => `${txt}\n\n---\nVersion: ${VERSION}\nEnhet: ${navigator.userAgent}\nSkärm: ${innerWidth}x${innerHeight} @${devicePixelRatio}\nÅrstid: ${get('fagel_sasong', 'auto')}\nOnline: ${navigator.onLine}`;
async function skicka() {
  const txt = sheet.querySelector('#omTxt').value.trim(), st = sheet.querySelector('#omSt');
  if (!txt) { st.textContent = 'Skriv först några ord.'; return }
  const r = rapport(txt);
  if (FEEDBACK_MAIL) { location.href = `mailto:${FEEDBACK_MAIL}?subject=${encodeURIComponent('Fågelspelet feedback ' + VERSION)}&body=${encodeURIComponent(r)}`; return }
  try { if (navigator.share) { await navigator.share({ title: 'Fågelspelet feedback', text: r }); st.textContent = 'Delad.'; return } } catch (e) { if (e.name === 'AbortError') return }
  try { await navigator.clipboard.writeText(r); st.textContent = 'Kopierad. Klistra in i ett meddelande till den som bjöd in dig.' } catch (e) { sheet.querySelector('#omTxt').value = r; st.textContent = 'Markera texten och kopiera den.' }
}

// Samtycke för GPS/kamera. Funktioner som använder dem anropar: if (await samtycke('gps')) navigator.geolocation...
export function samtyckeNu() { try { return JSON.parse(get('fagel_samtycke', '{}')) || {} } catch (e) { return {} } }
export function samtycke(typ) {
  const nu = samtyckeNu(); if (nu[typ]) return Promise.resolve(true);
  if (!sheet) bygg();
  const namn = typ === 'gps' ? 'din plats' : 'kameran', sak = INTEGRITET[typ === 'gps' ? 2 : 3];
  fore = document.activeElement;
  sheet.innerHTML = `<header><h2>Får spelet använda ${namn}?</h2></header><div class="in"><p>${esc(sak[1])}</p><p class="mute">Du kan ändra dig när som helst under ⓘ. Webbläsaren frågar också.</p>
    <div class="rad"><button id="smJa">Ja, det är okej</button><button id="smNej">Nej tack</button></div></div>`;
  sheet.hidden = false; sheet.querySelector('#smJa').focus();
  return new Promise(res => { sheet.onclick = e => { const b = e.target.closest('button'); if (!b || !/^sm(Ja|Nej)$/.test(b.id)) return;
    sheet.onclick = null; const ja = b.id === 'smJa';
    if (ja) { try { localStorage.setItem('fagel_samtycke', JSON.stringify({ ...samtyckeNu(), [typ]: true, v: 1, t: Date.now() })) } catch (er) { } }
    stang(); res(ja) } });
}

document.getElementById('bOm')?.addEventListener('click', visaOm);
if ('serviceWorker' in navigator && (location.protocol === 'https:' || q.has('sw'))) navigator.serviceWorker.register(new URL('sw.js', location.href)).catch(() => { });
