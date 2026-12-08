// Fågelboken (N15): en plats per art i species/arter.json (ordningen där = ordningen i boken). Siluett tills arten är funnen,
// sedan bästa bild (högst antal stjärnor), stjärnor 1–3, fakta och läte. Sparas i localStorage (FAGELBOK).
// Kameraknappen (js/birddex.js) anropar fynd(id, stjärnor, dataURL) när en fågel är i siktet; boken äger bara lagring och vy.
export const FAGELBOK = 'fagel_bok';
export const RAR = { 'Vanlig': '#8b95a1', 'Ovanlig': '#3fa34d', 'Sällsynt': '#2f7de1', 'Mycket sällsynt': '#9b4de0' };

// Ren logik (testbar utan DOM): nytt fynd mot sparad post → ny post. Bilden byts bara mot en med fler stjärnor (eller om ingen finns).
export function merge(rec, stjarnor, bild, tid = Date.now()) {
  const st = Math.min(3, Math.max(1, Math.round(+stjarnor) || 1)), ok = typeof bild === 'string' && bild.startsWith('data:image/');
  if (!rec) return { rec: { stjarnor: st, bild: ok ? bild : null, bildSt: ok ? st : 0, forst: tid, antal: 1 }, ny: true, battre: true };
  const battre = ok && (st > (rec.bildSt || 0) || !rec.bild);
  return { rec: { ...rec, stjarnor: Math.max(rec.stjarnor, st), antal: (rec.antal || 0) + 1, ...(battre ? { bild, bildSt: st } : {}) }, ny: false, battre };
}

export function createFagelbok({ arter, base = '', ljud = null, grafik = () => true }) {
  const ids = new Set(arter.map(a => a.id));
  let bok = {}; try { const o = JSON.parse(localStorage.getItem(FAGELBOK) || '{}'); for (const k in o) if (ids.has(k) && o[k] && o[k].stjarnor) bok[k] = o[k] } catch (e) { bok = {} }
  // spara utan att tappa fynd: blir det fullt tas den nya bilden bort (den gamla posten finns kvar i minnet och sparas igen)
  function save(id, old) { try { localStorage.setItem(FAGELBOK, JSON.stringify(bok)); return true } catch (e) {
    if (old) bok[id] = { ...bok[id], bild: old.bild, bildSt: old.bildSt }; else if (bok[id]) bok[id] = { ...bok[id], bild: null, bildSt: 0 };
    try { localStorage.setItem(FAGELBOK, JSON.stringify(bok)) } catch (e2) { console.warn('fågelboken kunde inte sparas', e2) } return false } }

  // ---- vy ----
  const css = document.createElement('style'); css.textContent = `
#bok{position:fixed;inset:0;z-index:30;background:#f4ecd8f5;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;padding:calc(12px + env(safe-area-inset-top,0px)) 12px calc(20px + env(safe-area-inset-bottom,0px))}
#bok header{display:flex;align-items:center;gap:10px;max-width:760px;margin:0 auto 10px}#bok h2{flex:1;margin:0;font:800 24px var(--display)}#bok h2 small{font:700 14px var(--body);color:var(--mute);margin-left:8px}
#bok header button{padding:4px 16px;min-height:44px}
#bokG{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;max-width:760px;margin:0 auto}
.bk{position:relative;padding:8px 8px 10px;text-align:left;font:inherit;min-height:44px;cursor:pointer}.bk.ok{background:#fffdf6}.bk:not(.ok){background:#e9e1cc;cursor:default}
.bk .im{display:block;width:100%;aspect-ratio:4/3;border-radius:10px;background:#d9cfb5 center/contain no-repeat;margin-bottom:6px;object-fit:cover}
.bk:not(.ok) .im{background-color:transparent;filter:brightness(0) opacity(.5)}.bk .nr{position:absolute;left:14px;top:12px;font:800 12px var(--display);color:var(--mute)}
.bk b{display:block;font:800 16px/1.1 var(--display)}.bk i{display:block;font:italic 500 12px var(--body);color:var(--mute)}
.bk .rt{display:inline-block;color:#fff;border-radius:8px;padding:0 7px;font:800 10px var(--display);letter-spacing:.06em;text-transform:uppercase;margin-top:4px}
.bk .st{float:right;color:#e2a400;font-size:15px;letter-spacing:1px;margin-top:2px}
#bokD{position:fixed;inset:0;z-index:31;background:#0d0b12cc;display:grid;place-items:center;padding:16px}#bokD>div{max-width:440px;width:100%;padding:12px 14px 14px;max-height:100%;overflow-y:auto}
#bokD img{width:100%;border-radius:12px;display:block;background:#d9cfb5}#bokD p{font:500 15px/1.4 var(--body);margin:8px 0}#bokD .row{margin-top:8px}
#bokT{position:fixed;left:50%;transform:translateX(-50%);top:calc(30% + env(safe-area-inset-top,0px));z-index:29;padding:6px 14px;white-space:nowrap;pointer-events:none;transition:opacity .4s}`;
  document.head.appendChild(css);
  const el = (tag, attrs = {}, kids = []) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) k === 'text' ? e.textContent = v : e.setAttribute(k, v); for (const c of kids) e.append(c); return e };
  const view = el('div', { id: 'bok', hidden: '', role: 'dialog', 'aria-label': 'Fågelbok' }), grid = el('div', { id: 'bokG' }), titel = el('h2'), stang = el('button', { class: 'pill', text: 'Stäng' });
  view.append(el('header', {}, [titel, stang]), grid); document.body.appendChild(view);
  const toast = el('div', { id: 'bokT', class: 'pill', hidden: '' }); document.body.appendChild(toast);
  const knapp = el('button', { id: 'bBok', class: 'pill', text: '📖', 'aria-label': 'Fågelbok', title: 'Fågelbok' }); document.getElementById('top')?.append(knapp);

  // siluett/bild: första rutan i artens vila-atlas (bara arter med grafik); annars tom ruta
  const sil = {};
  function silhouette(id) { if (id in sil) return sil[id]; if (!grafik(id)) return sil[id] = null;
    sil[id] = fetch(`${base}anim/${id}.json`).then(r => r.ok ? r.json() : Promise.reject()).then(J => new Promise((ok, no) => { const im = new Image(), clip = J.clips.vila ? 'vila' : Object.keys(J.clips)[0];
      im.onload = () => { const s = im.width / J.cols, c = document.createElement('canvas'); c.width = c.height = 160; c.getContext('2d').drawImage(im, 0, 0, s, s, 0, 0, 160, 160); ok(c.toDataURL('image/png')) }; im.onerror = no; im.src = `${base}anim/${id}_${clip}.webp` })).catch(() => null);
    return sil[id] }
  const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);
  function render() {
    const n = arter.filter(a => bok[a.id]).length; titel.replaceChildren('Fågelbok', el('small', { text: `${n} / ${arter.length} arter` })); grid.replaceChildren();
    arter.forEach((a, i) => { const r = bok[a.id], im = el('span', { class: 'im' }), card = el('button', { class: 'bk pill' + (r ? ' ok' : ''), 'aria-label': r ? `${a.namn}, ${r.stjarnor} stjärnor` : `Plats ${i + 1}, inte hittad än` });
      if (r && r.bild) im.style.backgroundImage = `url("${r.bild}")`; else silhouette(a.id)?.then(u => { if (u) im.style.backgroundImage = `url("${u}")` });
      card.append(im, el('span', { class: 'nr', text: String(i + 1) }));
      if (r) card.append(el('span', { class: 'st', text: stars(r.stjarnor) }), el('b', { text: a.namn }), el('i', { text: a.lat }));
      else card.append(el('b', { text: '?' }), el('i', { text: 'Inte hittad än' }));
      const rt = el('span', { class: 'rt', text: a.raritet }); rt.style.background = RAR[a.raritet] || RAR.Vanlig; card.append(rt);
      if (r) card.onclick = () => detalj(a, r); grid.append(card) }) }
  function detalj(a, r) { const d = el('div', { id: 'bokD' }), box = el('div', { class: 'pill' }), img = el('img', { alt: a.namn });
    if (r.bild) img.src = r.bild; else silhouette(a.id)?.then(u => { if (u) img.src = u });
    const rad = el('div', { class: 'row' }), lat = el('button', { class: 'pill', text: '🔊 Läte' }), ok = el('button', { class: 'pill', text: 'Tillbaka' });
    lat.disabled = !a.ljud; lat.onclick = () => { try { new Audio(`${base}assets/ljud/${a.ljud}.mp3`).play() } catch (e) { } }; ok.onclick = () => d.remove(); rad.append(lat, ok);
    box.append(img, el('b', { text: a.namn, style: 'display:block;font:800 22px var(--display);margin-top:8px' }), el('i', { text: `${a.lat} · ${a.raritet} · ${stars(r.stjarnor)}` }), el('p', { text: a.fakta || '' }),
      el('i', { text: `Sedd ${r.antal || 1} ${r.antal > 1 ? 'gånger' : 'gång'}, först ${new Date(r.forst).toLocaleDateString('sv-SE')}` }), rad);
    d.append(box); d.onclick = e => { if (e.target === d) d.remove() }; view.append(d) }
  const open = () => { render(); view.hidden = false }, close = () => { view.hidden = true; view.querySelector('#bokD')?.remove() };
  knapp.onclick = open; stang.onclick = close;
  let tt = 0; function say(t) { toast.textContent = t; toast.hidden = false; toast.style.opacity = 1; clearTimeout(tt); tt = setTimeout(() => { toast.style.opacity = 0; tt = setTimeout(() => toast.hidden = true, 450) }, 2600) }

  // fynd från kameran: id = art-id, stjarnor 1–3, bild = dataURL (jpeg). Svarar { ny, battre }; okänd art ger null.
  function fynd(id, stjarnor, bild) { if (!ids.has(id)) return null; const old = bok[id], m = merge(old, stjarnor, bild); bok[id] = m.rec; save(id, old);
    const a = arter.find(x => x.id === id);
    if (m.ny) { say(`Ny art i fågelboken: ${a.namn} ${stars(m.rec.stjarnor)}`); ljud?.('assets/ljud/sfx/ui_fagel_hittad.mp3') } else if (m.battre) say(`Bättre bild av ${a.namn.toLowerCase()} ${stars(m.rec.bildSt)}`);
    if (!view.hidden) render(); return { ny: m.ny, battre: m.battre } }
  return { fynd, open, close, silhouette, get bok() { return bok }, arter, merge };
}
