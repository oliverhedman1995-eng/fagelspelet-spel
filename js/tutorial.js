// "Så här spelar du" (E4): fyra korta, skippbara kort. Visas en gång (localStorage fagel_tut), efter startsidan; kan öppnas igen från menyn.
// Ett kort = en handling, som i andra mobilspels första minut. Texterna ligger här så de kan översättas senare.
export const TUT = 'fagel_tut';
export const STEG = [
  ['🧭', 'Du är på kartan', 'Tryck och dra på skärmen för att styra gubben längs spången. 🏃 Spring går fortare.'],
  ['🌲', 'Gå in i skogen', 'Tryck på "In i skogen". Där ser du med egna ögon: ▶ Gå följer leden, Smyg gör dig tystare och fåglarna blir lugnare.'],
  ['🔭', 'Hitta fåglar', 'Dra för att titta dig omkring. Hör du ett läte eller ser en rörelse: tryck på Kikare, och därefter 📷 för att ta bild. Ju bättre bild, desto fler stjärnor.'],
  ['📖', 'Samla i fågelboken', 'Varje ny art hamnar i 📖 fågelboken. Under ☰ Meny hittar du "Arter på Tuvan" med vad som finns, när och hur sällsynt. Du kan alltid pausa där utan att tappa din bana.']];
const lget = k => { try { return localStorage.getItem(k) } catch (e) { return null } };

export function skapaTutorial() {
  const css = document.createElement('style');
  css.textContent = `#tut{position:fixed;inset:0;z-index:27;background:rgba(42,34,53,.6);display:flex;align-items:flex-end;justify-content:center;padding:12px 12px calc(14px + env(safe-area-inset-bottom,0px));box-sizing:border-box;touch-action:pan-y}
#tut .box{width:100%;max-width:420px;padding:16px;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;text-align:center}
#tut .ic{font-size:44px;line-height:1}#tut h2{margin:0;font:800 24px var(--display)}#tut p{margin:0;font:700 15px/1.4 var(--body);color:var(--ink)}
#tut .steg{display:flex;gap:6px;justify-content:center}#tut .steg i{width:26px;height:8px;border-radius:4px;border:2px solid var(--ink);background:var(--panel)}#tut .steg i.p{background:var(--leaf)}
#tut .rad{display:flex;gap:8px}#tut button{flex:1;font:800 17px var(--display);min-height:48px;border-radius:14px;border:3px solid var(--ink);padding:6px 14px;color:var(--ink);background:var(--panel);box-shadow:0 3px 0 var(--ink)}
#tut button.go{background:var(--leaf);color:#fff;flex:2}#tut button:focus-visible{outline:4px solid #2f6fdb;outline-offset:2px}`;
  document.head.appendChild(css);
  const el = document.createElement('section'); el.id = 'tut'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Så här spelar du');
  document.body.appendChild(el);
  let i = 0, fokus = null;
  const klar = () => { el.hidden = true; try { localStorage.setItem(TUT, '1') } catch (e) { } fokus?.focus?.() };
  function rita() {
    const [ic, h, t] = STEG[i], sist = i === STEG.length - 1;
    el.innerHTML = `<div class="box pill"><div class="steg" aria-hidden="true">${STEG.map((_, k) => `<i class="${k <= i ? 'p' : ''}"></i>`).join('')}</div>
      <div class="ic" aria-hidden="true">${ic}</div><h2>${h}</h2><p>${t}</p><p aria-live="polite" style="font-size:12px;color:var(--mute)">${i + 1} av ${STEG.length}</p>
      <div class="rad">${sist ? '' : '<button id="tHopp">Hoppa över</button>'}<button class="go" id="tNasta">${sist ? 'Börja spela' : 'Nästa'}</button></div></div>`;
    el.querySelector('#tNasta').focus();
  }
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'tHopp') klar(); else if (b.id === 'tNasta') { if (i >= STEG.length - 1) klar(); else { i++; rita() } } });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !el.hidden) { e.stopPropagation(); klar() } }, true);
  const oppna = () => { i = 0; fokus = document.activeElement; rita(); el.hidden = false };
  // Första gången: vänta tills startsidan (konto, namn, gubbe) är klar. Hoppas över i automattest utom med ?tut.
  const q = new URLSearchParams(location.search);
  if (q.has('tut') || (!lget(TUT) && !navigator.webdriver)) { const v = setInterval(() => { if (!document.getElementById('start')) { clearInterval(v); if (q.has('tut') || !lget(TUT)) oppna() } }, 400) }
  return { oppna };
}
