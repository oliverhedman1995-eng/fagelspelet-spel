// Gubbens utseende: färgval (omfärgning av jacka, hatt, hår, hud) och skins (hattdekor, halsduk, glasögon, kamera) ritas ovanpå
// frisyrens atlas (assets/gubbe/gubbe_<frisyr>.webp, 8×3 rutor à 128 px: rad 0 fram, 1 höger, 2 bak) i en canvas.
// Inga extra bildfiler: skins är ritade former med mörk kontur i atlasens stil (inget OpenArt-krav). Allt skalar med gubben.
const C = 128, K = '#2a2235';
// val: [nyans°, mättnad×, ljusstyrka×]; null = som ritat. Första alternativet i varje grupp är standard.
export const FARG = {
  jacka: [['orange', 'Orange', null], ['rod', 'Röd', [2, 1, .8]], ['bla', 'Blå', [212, .9, .9]], ['gron', 'Grön', [125, .8, .75]], ['lila', 'Lila', [280, .65, .85]], ['gul', 'Gul', [48, 1, 1.05]]],
  hatt: [['oliv', 'Oliv', null], ['sand', 'Sand', [38, .55, 1.35]], ['bla', 'Blå', [212, .8, 1]], ['rod', 'Röd', [4, 1.1, .95]], ['svart', 'Svart', [41, .12, .5]], ['vit', 'Vit', [41, .12, 1.7]]],
  har: [['brun', 'Brun', null], ['svart', 'Svart', [25, .35, .42]], ['blond', 'Blond', [45, .75, 1.8]], ['rod', 'Rödhårig', [12, 1.2, 1.35]], ['gra', 'Grå', [30, .08, 1.5]], ['lila', 'Lila', [285, .8, 1.2]]],
  hud: [['ljus', 'Ljus', null], ['ljusbeige', 'Ljusbeige', [30, 0.90, 0.95]], ['beige', 'Beige', [34, 1.32, 0.94]], ['gyllene', 'Gyllene', [34, 1.79, 0.88]], ['karamell', 'Karamell', [30, 2.01, 0.78]], ['brun', 'Brun', [28, 2.25, 0.61]], ['djupbrun', 'Djupbrun', [25, 2.18, 0.44]], ['mork', 'Mörkbrun', [22, 2.16, 0.29]]],
};
export const FRISYR = [['kort', 'Kort'], ['keps', 'Keps'], ['lockar', 'Lockar'], ['flator', 'Flätor']];
export const STANDARD = { stil: 'kort', jacka: 'orange', hatt: 'oliv', har: 'brun', hud: 'ljus', hatt_dekor: null, hals: null, glas: null, kamera: null };

function hsv(r, g, b) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
  if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, mx ? d / mx : 0, mx / 255] }
function rgb(h, s, v) { const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)) }; return [f(5) * 255, f(3) * 255, f(1) * 255] }
const fv = (grupp, id) => (FARG[grupp].find(f => f[0] === id) || FARG[grupp][0])[2];

// Rutans mått (ur alfa): överkant, hattens bredd och mittpunkt. Skins placeras relativt dessa.
function ankare(d, cell) { const ox = (cell % 8) * C, oy = Math.floor(cell / 8) * C; let y0 = -1, y1 = 0;
  for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) if (d.data[((oy + y) * d.width + ox + x) * 4 + 3] > 128) { if (y0 < 0) y0 = y; y1 = y; break }
  if (y0 < 0) return null; const h = y1 - y0 + 1; let x0 = C, x1 = 0;
  for (let y = y0; y < y0 + h * .28; y++) for (let x = 0; x < C; x++) if (d.data[((oy + y) * d.width + ox + x) * 4 + 3] > 128) { x0 = Math.min(x0, x); x1 = Math.max(x1, x) }
  return { y0, h, cx: (x0 + x1) / 2, hw: x1 - x0 + 1, ox, oy, vy: Math.floor(cell / 8) } }

function omfarga(d, A, val) { // jacka/hatt/hår/hud efter färgnyckel i pixelns nyans, mättnad och ljus
  const mal = { jacka: fv('jacka', val.jacka), hatt: fv('hatt', val.hatt), har: fv('har', val.har), hud: fv('hud', val.hud) };
  if (!mal.jacka && !mal.hatt && !mal.har && !mal.hud) return;
  const px = d.data, w = d.width;
  for (let i = 0; i < px.length; i += 4) { if (px[i + 3] < 8) continue; const p = i / 4, x = p % w, y = (p / w) | 0, a = A[(x >> 7) + 8 * (y >> 7)]; if (!a) continue;
    const [h, s, v] = hsv(px[i], px[i + 1], px[i + 2]); let m = null;
    if (h >= 36 && h <= 70 && s >= .2 && s <= .7) m = mal.hatt;
    else if (h >= 8 && h <= 40) { if (s >= .7 && v >= .6) m = mal.jacka; else if (s >= .12 && s < .68 && v >= .62) m = mal.hud; else if (s >= .4 && v >= .2 && v <= .6 && (y & 127) < a.y0 + a.h * .5) m = mal.har }
    if (!m) continue; const [r, g, b] = rgb(m[0], Math.min(1, m === mal.hud ? Math.min(s * m[1], .36 * m[1]) : s * m[1]), Math.min(1, v * m[2])); px[i] = r; px[i + 1] = g; px[i + 2] = b } }

// ---- skins: små ritade former. a = rutans mått, vy = 0 fram, 1 höger, 2 bak ----
const strok = (g, fyll, bred = 1.4) => { g.fillStyle = fyll; g.strokeStyle = K; g.lineWidth = bred; g.lineJoin = 'round'; g.fill(); g.stroke() };
function fjader(g, x, y, l, f1, f2, rot) { g.save(); g.translate(x, y); g.rotate(rot); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * .35, -l * .42, l * .95, -l * .3, l, 0); g.bezierCurveTo(l * .8, l * .3, l * .3, l * .35, 0, 0); strok(g, f1);
  g.beginPath(); g.moveTo(0, 0); g.lineTo(l * .92, -l * .02); g.strokeStyle = f2; g.lineWidth = 1.2; g.stroke(); g.restore() }
function stjarna(g, x, y, r, f) { g.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * .45 : r, t = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr) } g.closePath(); strok(g, f) }
function hals(g, a, f, f2) { const y = a.y0 + a.h * .43, bred = a.vy === 1 ? a.hw * .44 : a.hw * .6, cx = a.vy === 1 ? a.cx - a.hw * .02 : a.cx;
  g.beginPath(); g.ellipse(cx, y, bred / 2, a.h * .045, 0, 0, Math.PI * 2); strok(g, f);
  if (a.vy !== 2) { g.beginPath(); const tx = a.vy === 1 ? cx + bred * .12 : cx + bred * .22; g.moveTo(tx - 4, y + 1); g.lineTo(tx + 5, y + 1); g.lineTo(tx + 6, y + a.h * .17); g.lineTo(tx - 3, y + a.h * .15); g.closePath(); strok(g, f2 || f) } }
function glas(g, a, f, fyll) { const r = a.hw * .13, y = a.y0 + a.h * .34; g.lineWidth = 1.6; g.strokeStyle = f;
  const lins = (x) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = fyll; g.fill(); g.stroke() };
  if (a.vy === 0) { lins(a.cx - a.hw * .2); lins(a.cx + a.hw * .2); g.beginPath(); g.moveTo(a.cx - a.hw * .2 + r, y); g.lineTo(a.cx + a.hw * .2 - r, y); g.stroke() }
  else if (a.vy === 1) { lins(a.cx + a.hw * .24); g.beginPath(); g.moveTo(a.cx + a.hw * .24 - r, y); g.lineTo(a.cx - a.hw * .22, y - 1); g.stroke() }
  else { g.beginPath(); g.moveTo(a.cx - a.hw * .3, y); g.lineTo(a.cx + a.hw * .3, y); g.stroke() } }
function kamera(g, a) { if (a.vy === 2) return; const w = a.hw * .3, h = w * .66, x = a.vy === 0 ? a.cx + a.hw * .2 : a.cx + a.hw * .02, y = a.y0 + a.h * .66;
  g.beginPath(); g.moveTo(x - w * .3, y - h / 2); g.lineTo(x - w * .1, y - h * 1.9); g.lineTo(a.vy === 0 ? a.cx : x - w * .55, y - a.h * .22); g.strokeStyle = K; g.lineWidth = 1.2; g.stroke(); // rem
  g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 2.5); strok(g, '#3a3f4a'); g.beginPath(); g.rect(x - w / 2 + 1.5, y - h / 2 - 2.2, w * .35, 2.4); strok(g, '#9aa1ad', 1);
  g.beginPath(); g.arc(x, y + .5, h * .3, 0, Math.PI * 2); strok(g, '#cfe6ff', 1.2); g.beginPath(); g.arc(x - h * .08, y - h * .02, h * .1, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill() }
const hatfram = a => a.vy === 0 ? [a.cx, a.y0 + a.h * .2] : a.vy === 1 ? [a.cx + a.hw * .2, a.y0 + a.h * .2] : null; // där märke/blomma sitter
const RITA = {
  fjader: (g, a) => { const p = a.vy === 2 ? [a.cx + a.hw * .1, a.y0 + a.h * .12] : a.vy === 1 ? [a.cx - a.hw * .08, a.y0 + a.h * .13] : [a.cx + a.hw * .18, a.y0 + a.h * .12]; fjader(g, p[0], p[1], a.h * .3, '#e8514a', '#8d2420', -.9) },
  orn: (g, a) => { const p = a.vy === 2 ? [a.cx + a.hw * .1, a.y0 + a.h * .12] : a.vy === 1 ? [a.cx - a.hw * .08, a.y0 + a.h * .13] : [a.cx + a.hw * .18, a.y0 + a.h * .12]; fjader(g, p[0], p[1], a.h * .32, '#8a5a32', '#f4ecd8', -.9) },
  guldfjader: (g, a) => { const p = a.vy === 2 ? [a.cx + a.hw * .1, a.y0 + a.h * .12] : a.vy === 1 ? [a.cx - a.hw * .08, a.y0 + a.h * .13] : [a.cx + a.hw * .18, a.y0 + a.h * .12]; fjader(g, p[0], p[1], a.h * .36, '#ffd24a', '#b8860b', -.95) },
  marke: (g, a) => { const p = hatfram(a); if (p) stjarna(g, p[0], p[1], a.hw * .11, '#ffd24a') },
  guldmarke: (g, a) => { const p = hatfram(a); if (p) { stjarna(g, p[0], p[1], a.hw * .14, '#ffe27a'); g.beginPath(); g.arc(p[0], p[1], a.hw * .045, 0, 7); strok(g, '#e5a800', 1) } },
  blomma: (g, a) => { const p = hatfram(a); if (!p) return; const r = a.hw * .06; for (let i = 0; i < 5; i++) { const t = i * Math.PI * 2 / 5; g.beginPath(); g.arc(p[0] + Math.cos(t) * r * 1.2, p[1] + Math.sin(t) * r * 1.2, r, 0, 7); strok(g, '#fff6f0', 1) } g.beginPath(); g.arc(p[0], p[1], r * .8, 0, 7); strok(g, '#ffc83a', 1) },
  halsduk_rod: (g, a) => hals(g, a, '#d8392f', '#b52b23'), halsduk_bla: (g, a) => hals(g, a, '#3a78d6', '#2b5fb0'), halsduk_gul: (g, a) => hals(g, a, '#f2c230', '#d6a31a'),
  halsduk_vit: (g, a) => hals(g, a, '#f1f4f8', '#c9d4e2'), halsduk_guld: (g, a) => hals(g, a, '#ffd24a', '#e0a800'),
  glas_runda: (g, a) => glas(g, a, K, 'rgba(210,235,255,.35)'), glas_sol: (g, a) => glas(g, a, K, 'rgba(30,30,40,.88)'), glas_guld: (g, a) => glas(g, a, '#e0a800', 'rgba(255,230,140,.35)'),
  kamera: kamera,
};

export function arDekor(id) { return id in RITA }
// Bygger gubbens atlas som canvas. val = { stil, jacka, hatt, har, hud, hatt_dekor, hals, glas, kamera } (se STANDARD).
const bild = {};
const las = stil => bild[stil] ??= new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('gubbe saknas: ' + stil)); im.src = `assets/gubbe/gubbe_${stil}.webp` });
export async function bygg(val = {}) {
  val = { ...STANDARD, ...val }; if (!FRISYR.some(f => f[0] === val.stil)) val.stil = 'kort';
  const im = await las(val.stil).catch(() => las('kort')), c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), A = []; for (let i = 0; i < 24; i++) A.push(ankare(d, i));
  omfarga(d, A, val); g.putImageData(d, 0, 0);
  const lager = ['hals', 'glas', 'kamera', 'hatt_dekor'].map(k => val[k]).filter(id => id && RITA[id]); // halsduk bakom hatt-dekor
  if (lager.length) for (let i = 0; i < 24; i++) { const a = A[i]; if (!a) continue; g.save(); g.beginPath(); g.rect(a.ox, a.oy, C, C); g.clip(); g.translate(a.ox, a.oy);
    for (const id of lager) { g.save(); RITA[id](g, { ...a, ox: 0, oy: 0 }); g.restore() } g.restore() }
  return c }
// Förhandsvisning: ruta (fram = rad 0, höger = rad 1) ur atlasen som egen canvas.
export function ruta(atlas, rad = 0, kol = 6, px = 96) { const c = document.createElement('canvas'); c.width = c.height = px; c.getContext('2d').drawImage(atlas, kol * C, rad * C, C, C, 0, 0, px, px); return c }
// Färgruta för en färgalternativ (för valknapparna): grundfärgen i atlasen med alternativets justering.
const BAS = { jacka: [26, .85, .91], hatt: [41, .47, .56], har: [25, .73, .38], hud: [25, .3, .99] };
export function swatch(grupp, id) { const b = BAS[grupp], m = fv(grupp, id) || [b[0], 1, 1], [r, g, bl] = rgb(m[0], Math.min(1, b[1] * m[1]), Math.min(1, b[2] * m[2])); return `rgb(${r | 0},${g | 0},${bl | 0})` }
