// Pappersdioramat (N17): utklippsrenderare. Målade utklipp står upprätt i 3D och vänds mot kameran runt den lodräta axeln.
// En värld, två kameror: uK = 0 är jaktkameran i ögonhöjd, uK = 1 är kartkameran snett ovanifrån (utklippen trycks ihop till kartans
// proportioner och sträcks på höjden så att de ser ut att vara vända mot kameran, men står lodrätt: då blir djupsorteringen rätt av sig själv).
// Allt som sitter på ett utklipp (sittplatser) räknas med samma formler i perchWorld().
// three r128 som global THREE (som jaktprov.html). Inga beroenden, inget byggsteg.
import { GAIT, approach } from './jakt.js';
import { hash, CHUNK, DECK, EYE, deckAt, bridgeU } from './varld.js';

export const FRAM_OFF = 0.3;                 // främre lövlagret ritas så här mycket närmare kameran (m längs siktlinjen)
export const BIRD_OFF = { krona: FRAM_OFF / 2, gren: FRAM_OFF * 1.5, topp: FRAM_OFF * 1.5, stam: FRAM_OFF * 1.5, vass: FRAM_OFF * 1.5 }; // krona = mellan lagren
export const MAP_EL = 0.70;                  // rad: kartkamerans höjdvinkel (40°, Oliver 2026-12-02: 35–45° så att träden står upp som i målbilden)
// På kartan står utklippen kvar lodrätt (ingen lutning: lutade kort skär in i träden bakom och sorteras fel) och sträcks i stället
// 1/cos(höjdvinkeln) på höjden. På skärmen ser de då ut precis som om de vore vända mot kameran, i bildens egna proportioner.
export const MAP_STRETCH = 1 / Math.cos(MAP_EL);
export const MAP_WIDE = 1.6;                 // kartans proportioner: utklippen görs så här mycket bredare (målbildens träd är runda och fylliga, inte resliga)
export const FOG_D = 1 / 42;                 // djupdimma i jaktläget: 1 − exp(−(d·FOG_D)²)
export const FOG_COL = '#e6cf9c', SKY_COL = '#9fcdea';   // FOG_COL = dimman i målbilden (gyllene morgondis); samma färg ligger under horisonten i assets/himmel_pano.webp
export const GROUND_COL = '#967930', FOT_H = 0.35, FOT_K = 0.7; // GROUND_COL = medelfärgen i assets/karta/mark_skogsmark.webp (målbildens stil); fötterna tonas FOT_K mot markfärgen vid marken, avtar till 0 vid FOT_H m (rattar)
// kartans proportioner: höga träd trycks ihop mest (14 m → ~4,3 m), småväxter nästan inte alls. Samma regel för gubben.
export const mapScale = h => Math.min(1, 1.0 * Math.pow(Math.max(h, .1), -.45));
// ---------- ljus och färg (grafikrevidering 2026-12-06): allt i de shaders som redan fanns, inga nya ritanrop eller texturer ----------
// Solen står lågt i norr (−z), där den är målad i himmelspanoramat. Diset drar mot FOG_SUN när man ser mot solen och ligger tätare längs marken.
export const SUN_XZ = [0, -1], FOG_SUN = '#f8c877';
export const MIST = 0.7, MIST_H = 3.5;       // morgondis: så mycket tätare dimma vid marken, avtar till 0 på MIST_H m höjd
export const LJUS = [0.90, 1.07, 9];         // utklippens ljus efter höjd: skugga vid marken, sol i kronan, full sol på så här många meter
// Äldre utklipp (målade mättat gröna, före målbildens stil) tonas i shadern mot gyllene morgon: grönt dras mot olivgult, blått dämpas.
// Värdet är styrkan per art; arter som inte står här är redan i målbildens stil. Ta bort arten härifrån när den får en ny plåt.
export const GRADE = { al: .6, salg: .95, hagg: .95, buske: .8, gran: .5, tall: .5 };
// Vattnet: ingen egen färgplåt. Det speglar himmelspanoramat (mer ju flackare man ser på det) över en dämpad blågrön djupton,
// med vattentexturens vågmönster som krusning. WATER = [djupton, ljus strandkant, himlens ton i speglingen sedd från kartkameran].
export const WATER = ['#497a8d', '#ead9a6', '#f3dba0'], WATER_F0 = 0.14, RIPPLE = 0.16;
const PANO = { value: null }, HAS_PANO = { value: 0 };   // himmelspanoramat delas med vattnets spegling (sätts i buildSky)
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), glv = h => `vec3(${rgb(h).map(x => x.toFixed(3)).join(', ')})`;
const MASK_K = .25;                          // alfamasker för siktkontroll sparas i kvartsupplösning

// ---------- utklippets läge i världen (speglar vertexshadern) ----------
// f = vågrät riktning mot kameran, r = höger sett från kameran, uy/wx = utklippets höjd- och breddskala (lodrätt; sträckt och breddat med k på kartan)
export function basis(x, z, cam, k = 0, o = {}) {
  let fx = cam.x - x, fz = cam.z - z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
  o.fx = fx; o.fz = fz; o.rx = fz; o.rz = -fx; o.uy = 1 + (MAP_STRETCH - 1) * k; o.wx = 1 + (MAP_WIDE - 1) * k; return o;
}
const B_ = {};
export const scaleOf = (t, k) => t.m * (1 + (t.ms - 1) * k); // meter per bildpixel för planteringsposten t
// Sittplatsen sp = {x, y} (pixlar i _bak) på utklippet t → världen. Följer utklippets vridning, så fötterna står kvar på grenen.
export function perchWorld(t, sp, cam, k = 0, o = {}) {
  const b = basis(t.x, t.z, cam, k, B_), L = t.lib, sc = scaleOf(t, k), dx = (sp.x - L.fot[0]) * t.flip * sc * b.wx, h = (L.fot[1] - sp.y) * sc;
  o.x = t.x + b.rx * dx; o.y = (t.y || 0) + b.uy * h; o.z = t.z + b.rz * dx; return o;
}
// Var fågeln ritas: flyttad off meter mot kameran längs siktlinjen (samma plats på skärmen) och förminskad lika mycket, så att
// den hamnar mellan lagren (krona) eller framför båda (gren, stam, topp) utan att fötterna lämnar sittpunkten i bilden.
export function birdPlace(p, cam, typ, o = {}) {
  const dx = cam.x - p.x, dy = cam.y - p.y, dz = cam.z - p.z, d = Math.hypot(dx, dy, dz) || 1, off = Math.min(BIRD_OFF[typ] ?? BIRD_OFF.gren, d * .5);
  o.x = p.x + dx / d * off; o.y = p.y + dy / d * off; o.z = p.z + dz / d * off; o.scale = (d - off) / d; return o;
}

// Planteringsposten o får sitt utklipp och sina mått: m = meter per bildpixel, ms = kartskala. Renderaren och fåglarna delar posten.
export function dress(o, lib) { if (o.lib !== undefined) return o.lib; const L = o.lib = lib.pick(o.art, o.v); if (L) { o.m = o.k / L.ppm; o.ms = mapScale(L.hojd_m * o.k); o.y = 0 } return L }

// ---------- siktkontroll mot utklippen ----------
export function alphaAt(L, lay, px, py) { const M = L.mask[lay]; if (!M) return false; const x = Math.floor(px * M.w / L.W), y = Math.floor(py * M.h / L.H); return x >= 0 && y >= 0 && x < M.w && y < M.h && M.d[y * M.w + x] > 127 }
// Skyms punkten q (ritad birdOff m närmare kameran) från eye av något utklipp i trees? Varje lager prövas mot sin alfamask.
export function blocked(eye, q, trees, k = 0, birdOff = 0) {
  const dx = q.x - eye.x, dy = q.y - eye.y, dz = q.z - eye.z, D = Math.hypot(dx, dy, dz), h2 = dx * dx + dz * dz || 1e-9;
  for (const t of trees) {
    const L = t.lib; if (!L) continue;
    const ex = t.x - eye.x, ez = t.z - eye.z, u = (ex * dx + ez * dz) / h2; if (u < -.3 || u > 1.3) continue;
    const qx = ex - dx * u, qz = ez - dz * u, wid = L.W * t.m * MAP_WIDE; if (qx * qx + qz * qz > wid * wid) continue;
    const b = basis(t.x, t.z, eye, k, B_), den = b.fx * dx + b.fz * dz; // utklippet är ett lodrätt plan med normalen f
    if (Math.abs(den) < 1e-9) continue;
    const tau = (b.fx * ex + b.fz * ez) / den; if (tau <= 0.02) continue;
    const X = eye.x + dx * tau - t.x, Y = eye.y + dy * tau - (t.y || 0), Z = eye.z + dz * tau - t.z, sc = scaleOf(t, k);
    const px = L.fot[0] + (X * b.rx + Z * b.rz) / (sc * t.flip * b.wx), py = L.fot[1] - Y / (b.uy * sc), lim = D - birdOff - 1e-4;
    if (tau * D < lim && alphaAt(L, 'bak', px, py)) return true;
    if (tau * D - FRAM_OFF < lim && alphaAt(L, 'fram', px, py)) return true;
  }
  return false;
}
// Andel av fågelkroppen (mitt c, radie rad) som syns från eye: mitten + fyra punkter runt om.
export function seenFrac(eye, c, rad, trees, k = 0, birdOff = 0) {
  let fx = eye.x - c.x, fz = eye.z - c.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; let n = 0; const q = {};
  for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { q.x = c.x + fz * a * rad; q.y = c.y + b * rad; q.z = c.z - fx * a * rad; if (!blocked(eye, q, trees, k, birdOff)) n++ }
  return n / 5;
}

// ---------- styrning i jaktläget (demo v2), ren logik ----------
// st = { s, v, dir, on, sneak, goal, ph }. Gå/Stanna: man går själv längs spången i 1,4 m/s, smyg (eller kikaren uppe) 0,56 m/s.
// goal = tryckt punkt på spången: gå dit och stanna exakt där. Full fart på ~0,15 s (N7), ingen glidning. [a, b] = gångbar del av leden.
export function stepWalk(st, dt, a, b, kik = false) {
  const G = st.sneak || kik ? GAIT.sneak : GAIT.walk; let tgt = 0, gd = null;
  if (st.goal != null) { st.goal = Math.min(b, Math.max(a, st.goal)); gd = st.goal - st.s; if (gd) st.dir = Math.sign(gd); tgt = Math.min(G.v, Math.abs(gd) / Math.max(dt, 1e-4)) }
  else if (st.on) tgt = G.v;
  st.v = approach(st.v, tgt, dt);
  const s0 = st.s; st.s += st.dir * st.v * dt;
  if (gd != null && (st.goal - s0) * (st.goal - st.s) <= 0) { st.s = st.goal; st.v = 0; st.goal = null; st.on = false }
  if (st.s <= a || st.s >= b) { st.s = Math.min(b, Math.max(a, st.s)); if ((st.s <= a) === (st.dir < 0)) { st.v = 0; st.on = false; st.goal = null } } // framme vid ledens (eller smakprovets) ände
  st.gait = G; st.ph = (st.ph || 0) + st.v * dt / G.stride; return st;
}
// Kikarens zoom: kritiskt dämpad fjäder mot målet (mjuk, inget överslag). z = { x, v }.
export const ZOOMS = [2, 3, 5], ZOOM_DEF = 3, ZOOM_MIN = 2, ZOOM_MAX = 6;
export function spring(z, target, dt, w = 11) { const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n; for (let i = 0; i < n; i++) { z.v += ((target - z.x) * w * w - 2 * w * z.v) * h; z.x += z.v * h } return z.x }
export const pinchZoom = (z0, ratio) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z0 * ratio));
// Tröghet när man släpper efter att ha dragit: vinkelfarten klingar av (halveras på ~0,12 s)
export const coast = (v, dt) => v * Math.exp(-dt / .17);

// ---------- övergången karta ↔ jaktläge (N7) ----------
// w: 0 = kartkameran (pM), 1 = ögat (pE). Banan sveper aldrig genom en krona: en båge från kartkameran ner över spången bakom gubben
// (s − dir·u) och sedan framåt längs spången in i ögonen. Världen står kvar i kartskala (k = 1, låga smala träd som inte når in över spången)
// tills kameran är nere i stamhöjd (w ≥ FALL_K); först då växer träden upp runt den.
export const FALL_K = .8, fallK = w => { const x = Math.min(1, Math.max(0, (w - FALL_K) / (1 - FALL_K))); return 1 - x * x * (3 - 2 * x) };
// Banans form: svängen bakom gubben (uB, uC m), bågens höjd där (yB, yC m) och ett steg åt sidan (lat m).
// Lutande och hängande kronor sticker ut över spången, så en enda fast båge sveper genom en krona i ~0,3 % av lägena:
// fallPlan() väljer i stället den första formen som är fri. Den första i listan är standardbågen (duger i 95 % av lägena).
export const FALL_CAND = []; for (const lat of [0, -1.6, 1.6, -2.6, 2.6]) for (const [uB, uC] of [[9, 5], [6, 3], [4, 2], [12, 7], [2.5, 1.5]]) for (const [yB, yC] of [[13, DECK + EYE + 1], [10, 2.2], [16, 3.5]]) FALL_CAND.push({ uB, uC, yB, yC, lat });
export function fallPath(route, s, dir, pM, pE, w, o = {}, c = FALL_CAND[0]) {
  const B = route.pos(s - dir * c.uB, c.lat), C = route.pos(s - dir * c.uC, c.lat), a = (1 - w) ** 3, b = 3 * w * (1 - w) ** 2, d = 3 * w * w * (1 - w), e = w ** 3;
  o.x = a * pM.x + b * B.x + d * C.x + e * pE.x; o.y = a * pM.y + b * c.yB + d * c.yC + e * pE.y; o.z = a * pM.z + b * B.z + d * C.z + e * pE.z; return o;
}
// Banan för det här fallet: första kandidaten som inte sveper genom någon krona, prövad i 61 steg (kronorna gubben
// redan står i räknas inte – dem går han igenom ändå). trees = trädposter med utklipp (dress) i korridoren banan håller sig i:
// ~30 m längs leden bakom gubben och ~20 m ut. Längre bort är kameran över 20 m hög, ovanför alla kronor i kartskala (max 7,7 m).
// ponytail: listan filtreras av anroparen – 600 träd × 75 kandidater × 61 steg blev ett ryck på 50 ms i bildrutan.
export function fallPlan(route, s, dir, pM, pE, trees) {
  const p = {}, T = trees.filter(t => t.lib), inne = T.filter(t => inCrown(pE, t, 0));
  for (const c of FALL_CAND) { let fri = true;
    for (let i = 0; i <= 60 && fri; i++) { const w = i / 60, k = fallK(w); fallPath(route, s, dir, pM, pE, w, p, c);
      for (const t of T) if (!inne.includes(t) && inCrown(p, t, k)) { fri = false; break } }
    if (fri) return c }
  return FALL_CAND[0];
}

// ---------- kronans silhuett: ligger punkten inne i ett utklipps krona? (fallbanan, och siktkontroll uppåt) ----------
const REACH_ = new Map();   // utklipp + maskrad → hur långt ut från foten kronan når (bildpixlar), räknat en gång per rad
export function crownReach(L, py) { const M = L.mask.bak, y = Math.floor(py * M.h / L.H), key = L.id + ':' + y; let e = REACH_.get(key);
  if (e === undefined) { e = 0; if (y >= 0 && y < M.h) for (let x = 0; x < M.w; x++) if (M.d[y * M.w + x] > 127) e = Math.max(e, Math.abs((x + .5) * L.W / M.w - L.fot[0])); REACH_.set(key, e) } return e }
export function inCrown(p, t, k = 0, mar = .25) { const L = t.lib, sc = scaleOf(t, k) * (1 + (MAP_WIDE - 1) * k), hd = Math.hypot(p.x - t.x, p.z - t.z);
  if (hd > L.W * sc + mar) return false;
  const py = L.fot[1] - (p.y - (t.y || 0)) / ((1 + (MAP_STRETCH - 1) * k) * scaleOf(t, k));
  return py >= 0 && py <= L.fot[1] && hd < crownReach(L, py) * sc + mar }

// ---------- utklippsbiblioteket: assets/diorama/sprites.json, annars platshållare ur assets/karta ----------
// createImageBitmap avkodar utanför bildrutetakten (img.decode() kan vänta i minuter i en flik som inte visas)
const loadImg = async src => { const r = await fetch(src); if (!r.ok) throw new Error(r.status + ' ' + src); const b = await r.blob(); try { return await createImageBitmap(b) } catch (e) { const i = new Image(); i.src = URL.createObjectURL(b); await i.decode(); return i } };
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c };
function noise(x, y, k) { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = hash(i, j, k), b = hash(i + 1, j, k), c = hash(i, j + 1, k), d = hash(i + 1, j + 1, k); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v }
const TREES = ['bjork', 'al', 'salg', 'hagg', 'gran', 'tall'];
const FALLBACK = { ronn: 'hagg', hagg: 'salg', salg: 'al', al: 'bjork', tall: 'gran', gran: 'bjork', vass: 'buske', buske: 'vass' };
// platshållare: kartans trädutklipp uppförstorade till jaktlägets höjder [art i kontraktet, förstoring]
const PH = { al: ['al', 2.5], bjork: ['bjork', 3], salg: ['salg', 2.4], hagg: ['hagg', 2.2], gran: ['gran', 3.4], tall: ['tall', 2.8], vide: ['buske', 1.2], vass: ['vass', 1.3], kaveldun: ['vass', 1.4], starrtuva: ['vass', 1], sten: ['sten', 1], sten_stor: ['sten', 1], stenar: ['sten', 1] };

export async function placeholderJson(base = '') {
  const S = await (await fetch(base + 'assets/karta/sprites.json')).json(), J = {};
  for (const [id, s] of Object.entries(S.sprites)) { const p = PH[s.kind]; if (!p) continue;
    J[id] = { art: p[0], bak: id + '.webp', fram: null, hojd_m: s.foot[1] / S.ppm * p[1], fot: s.foot, px_per_m: S.ppm / p[1], sittplatser: [], _src: base + s.src, _sway: s.sway_y } }
  return J;
}
// påhittade sittplatser ur alfamasken (platshållare): topp, tre i kronan, två på kronans kant (gren) och en på stammen
function inventPerches(d, W, H, fot, sway) {
  const a = (x, y) => x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] > 127, row = y => { let p = -1, q = -1; for (let x = 0; x < W; x++) if (a(x, y)) { if (p < 0) p = x; q = x } return p < 0 ? null : [p, q] };
  let top = 0; while (top < H && !row(top)) top++; const out = [], yc = t => Math.round(top + (sway - top) * t);
  const r0 = row(top + 3); if (r0) out.push({ x: Math.round((r0[0] + r0[1]) / 2), y: top + 3, typ: 'topp', lutning: 0 });
  [.3, .45, .6].forEach((t, i) => { const y = yc(t), r = row(y); if (!r) return; let x = Math.round(r[0] + (r[1] - r[0]) * [.38, .6, .45][i]); while (x < r[1] && !a(x, y)) x++; out.push({ x, y, typ: 'krona', lutning: 0 }) });
  [.72, .84].forEach((t, i) => { const y = yc(t), r = row(y); if (r && r[1] - r[0] > 20) out.push({ x: i ? r[1] - 6 : r[0] + 6, y, typ: 'gren', lutning: 0 }) });
  const ys = Math.round((sway + fot[1]) / 2 - (fot[1] - sway) * .15); let x0 = fot[0]; if (!a(x0, ys)) for (let k = 1; k < 30 && !a(x0, ys); k++) x0 = a(fot[0] + k, ys) ? fot[0] + k : a(fot[0] - k, ys) ? fot[0] - k : x0;
  if (a(x0, ys)) { let l = x0, r = x0; while (a(l - 1, ys)) l--; while (a(r + 1, ys)) r++; out.push({ x: l + Math.round((r - l) * .3), y: ys, typ: 'stam', lutning: 0 }) }
  return out;
}
// påhittat främre lövlager (platshållare): klumpar av kronans egna pixlar, så att en fågel i kronan kan skymmas av löv
function inventFram(img, d, W, H, sway, k) {
  const c = cv(W, H), g = c.getContext('2d'), o = g.createImageData(W, H);
  for (let y = 0; y < Math.min(H, sway); y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (d[i + 3] > 127 && noise(x / 22, y / 22, k) > .56) { o.data[i] = d[i]; o.data[i + 1] = d[i + 1]; o.data[i + 2] = d[i + 2]; o.data[i + 3] = 255 } }
  g.putImageData(o, 0, 0); return c;
}

// Läser biblioteket. Riktiga utklipp (assets/diorama/sprites.json enligt kontraktet) tas automatiskt när de finns, annars platshållare.
// J kan ges direkt (tester). dir = mappen med sprites.json (assets/diorama/ = senaste utklippen, assets/diorama/v1/ = första omgången).
// Returnerar { real, sprites, byArt, pick, pages, atlasPpm, fill }.
// Alfatrimning: lagret delas i vågräta band, vart och ett så brett som sitt innehåll (masken, kvartsupplösning). Band som följer på varandra
// slås ihop så länge den gemensamma rektangeln slösar högst waste av lagrets yta: ett träd blir 3–5 rektanglar (krona, stam), en buske 1–2.
// ponytail: grov trimning med flit – varje rektangel kostar fyra hörn, och finare trimning (14 band) var långsammare än ingen alls på Macens Intel-GPU
function trimRects(d, w, x0, y0, x1, y1, bands = 12, waste = .06) {
  const bh = Math.max(2, Math.ceil((y1 - y0 + 1) / bands)), R = [], tot = (x1 - x0 + 1) * (y1 - y0 + 1);
  for (let ya = y0; ya <= y1; ya += bh) { const yb = Math.min(y1, ya + bh - 1); let a = 1e9, b = -1;
    for (let y = ya; y <= yb; y++) for (let x = x0; x <= x1; x++) if (d[y * w + x] > 8) { if (x < a) a = x; if (x > b) b = x }
    if (b < 0) continue; const r = [a, ya, b, yb, (b - a + 1) * (yb - ya + 1)], p = R[R.length - 1]; // [4] = bandens sammanlagda yta
    if (p && p[3] === ya - 1) { const m = [Math.min(p[0], a), p[1], Math.max(p[2], b), yb]; if ((m[2] - m[0] + 1) * (m[3] - m[1] + 1) - p[4] - r[4] <= waste * tot) { m[4] = p[4] + r[4]; R[R.length - 1] = m; continue } }
    R.push(r) }
  return R;
}
export async function loadLib(base = '', J = null, { maxPage = 2048, maxPages = 4, dir = base + 'assets/diorama/' } = {}) {
  let real = false;
  if (!J) { try { const r = await fetch(dir + 'sprites.json', { cache: 'no-cache' }); if (r.ok) { J = await r.json(); real = true } } catch (e) { } }
  if (!J) J = await placeholderJson(base);
  const sprites = {}, byArt = {};
  await Promise.all(Object.entries(J).map(async ([id, e]) => {
    try {
      const L = { id, art: e.art, hojd_m: e.hojd_m, fot: e.fot, ppm: e.px_per_m, sittplatser: e.sittplatser || [], img: {}, mask: {}, uv: {} };
      const bak = e._img || await loadImg(e._src || dir + e.bak); L.W = bak.width; L.H = bak.height; L.img.bak = bak;
      if (e.fram) { const f = e._imgFram || await loadImg(dir + e.fram); L.img.fram = f;
        if (f.width !== L.W || f.height !== L.H) { console.warn(`diorama: ${id}_fram har annan storlek än _bak – skalas om`); const c = cv(L.W, L.H); c.getContext('2d').drawImage(f, 0, 0, L.W, L.H); L.img.fram = c } }
      if (e._src) { // platshållare: hitta på sittplatser och främre lövlager
        const c = cv(L.W, L.H), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bak, 0, 0); const d = g.getImageData(0, 0, L.W, L.H).data;
        if (TREES.includes(L.art) && e._sway) { L.sittplatser = inventPerches(d, L.W, L.H, L.fot, e._sway); L.img.fram = inventFram(bak, d, L.W, L.H, e._sway, id.length * 31 + id.charCodeAt(id.length - 1)) }
      }
      if (!(L.ppm > 0) || !L.fot) throw new Error('saknar px_per_m/fot');
      sprites[id] = L; (byArt[L.art] ||= []).push(L);
    } catch (err) { console.warn('diorama: hoppar över utklipp ' + id + ': ' + err.message) }
  }));
  for (const a of Object.values(byArt)) a.sort((p, q) => p.id < q.id ? -1 : 1);
  // alfamasker i kvartsupplösning (siktkontroll) och varje lagers beskärning till sitt innehåll (sparar ~20 % atlasyta)
  const items = []; for (const L of Object.values(sprites)) { L.crop = {}; L.quads = {}; for (const lay of ['bak', 'fram']) if (L.img[lay]) items.push({ L, lay }) }
  for (const it of items) { const L = it.L, w = Math.max(1, Math.round(L.W * MASK_K)), h = Math.max(1, Math.round(L.H * MASK_K)), c = cv(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(L.img[it.lay], 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data, d = new Uint8Array(w * h); let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if ((d[i] = px[i * 4 + 3]) > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    L.mask[it.lay] = { d, w, h }; it.px = px; if (x1 < 0) { x0 = y0 = 0; x1 = y1 = 0 }
    const box = (xa, ya, xb, yb) => { const cx = Math.max(0, Math.floor((xa - 1) / MASK_K)), cy = Math.max(0, Math.floor((ya - 1) / MASK_K)); return { x: cx, y: cy, w: Math.min(L.W, Math.ceil((xb + 2) / MASK_K)) - cx, h: Math.min(L.H, Math.ceil((yb + 2) / MASK_K)) - cy } };
    it.c = L.crop[it.lay] = box(x0, y0, x1, y1); it.rects = L.hojd_m < 4 ? [it.c] : trimRects(d, w, x0, y0, x1, y1).map(r => box(r[0], r[1], r[2], r[3])); // småväxter (många, små) får en enda rektangel. 1 maskpixel större åt alla håll: rektanglarna överlappar utan glipor
    let op = 0; for (let i = 0; i < d.length; i++) if (d[i] > 127) op++; it.op = op / (MASK_K * MASK_K) }
  // Är det främre lövlagret bara en utskuren kopia av det bakre (samma pixlar)? Då syns det inte, och ritas bara i träd där en fågel sitter inne i kronan.
  for (const L of Object.values(sprites)) { const f = items.find(i => i.L === L && i.lay === 'fram'), b = items.find(i => i.L === L && i.lay === 'bak'); if (!f) continue; let n = 0, same = 0;
    for (let i = 0; i < f.px.length; i += 4) if (f.px[i + 3] > 127) { n++; if (b.px[i + 3] > 127 && Math.abs(f.px[i] - b.px[i]) + Math.abs(f.px[i + 1] - b.px[i + 1]) + Math.abs(f.px[i + 2] - b.px[i + 2]) < 48) same++ }
    L.framSame = same >= n * .98 }
  const fill = { opaque: 0, rect: 0, trim: 0 }; for (const it of items) { it.px = null; fill.opaque += it.op; fill.rect += it.c.w * it.c.h; for (const r of it.rects) fill.trim += r.w * r.h }
  // atlas: alla lager hyllpackas på sidor ≤ maxPage px. Blir sidorna fler än maxPages (minne på iPhone) sänks tätheten D (px per meter i världen)
  // lika för alla: buskar och stenar (450–700 px/m i källan) krymper först, de stora träden (85–165 px/m) sist.
  // ponytail: en enda täthet; egen närbildsatlas för kikaren om oskärpan stör
  let D = Math.max(...items.map(i => i.L.ppm)), n; const pad = 6;
  const pack = () => { for (const it of items) { const q = Math.min(1, D / it.L.ppm); it.w = Math.ceil(it.c.w * q); it.h = Math.ceil(it.c.h * q) }
    items.sort((a, b) => b.h - a.h || (a.L.id < b.L.id ? -1 : 1) || (a.lay < b.lay ? -1 : 1));
    let x = pad, y = pad, rh = 0, p = 0; for (const it of items) { const { w, h } = it; if (x + w + pad > maxPage) { x = pad; y += rh + pad; rh = 0 } if (y + h + pad > maxPage) { p++; x = pad; y = pad; rh = 0 } Object.assign(it, { p, x, y }); x += w + pad; rh = Math.max(rh, h) } return p + 1 };
  while ((n = pack()) > maxPages && D > 10) D *= .97;
  const pages = [];
  for (let p = 0; p < n; p++) { const mine = items.filter(i => i.p === p), ph = Math.max(...mine.map(i => i.y + i.h + pad)), PH_ = Math.min(maxPage, 2 ** Math.ceil(Math.log2(ph))), c = cv(maxPage, PH_), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    for (const it of mine) { const k = it.c, qx = it.w / k.w, qy = it.h / k.h; g.drawImage(it.L.img[it.lay], k.x, k.y, k.w, k.h, it.x, it.y, it.w, it.h);
      const uv = r => ({ ...r, p, u0: (it.x + (r.x - k.x) * qx) / maxPage, v0: 1 - (it.y + (r.y + r.h - k.y) * qy) / PH_, u1: (it.x + (r.x + r.w - k.x) * qx) / maxPage, v1: 1 - (it.y + (r.y - k.y) * qy) / PH_ });
      it.L.uv[it.lay] = uv(k); it.L.quads[it.lay] = it.rects.map(uv) } // uv = hela lagret (en rektangel), quads = alfatrimmade delrektanglar
    pages.push(c) }
  for (const L of Object.values(sprites)) L.img = null; // källbilderna behövs inte längre
  const pick = (art, v) => { let a = byArt[art]; for (let i = 0; !a && i < 4; i++) { art = FALLBACK[art]; a = byArt[art] } return a ? a[Math.min(a.length - 1, Math.floor(v * a.length))] : null };
  return { real, sprites, byArt, pick, pages, atlasPpm: D, fill };
}

// ---------- utklippen som instanser: ett ritanrop per atlassida och bit av leden ----------
const VERT = `
attribute vec3 iPos; attribute vec4 iSize; attribute vec4 iUv; attribute vec4 iMisc; attribute vec4 iGnd;
uniform vec3 uCam; uniform float uK, uStretch, uWide, uFogD;
varying vec2 vUv; varying float vShade, vFog, vH, vSun; varying vec3 vP; varying vec4 vGnd;
void main(){
  vec2 f = normalize(uCam.xz - iPos.xz);
  float sc = mix(1., iMisc.w, uK);
  vec3 wp = iPos + vec3(f.y, 0., -f.x) * ((position.x - iSize.z) * iSize.x * iSize.w * sc * mix(1., uWide, uK));
  wp.y += (position.y - iMisc.z) * iSize.y * sc * mix(1., uStretch, uK);   // lodrätt; på kartan sträckt (MAP_STRETCH) och breddat (MAP_WIDE)
  vec3 v = uCam - wp; float l = length(v);
  wp += v / l * min(iMisc.x, l * .5);            // lagret närmare kameran längs siktlinjen: samma plats på skärmen
  float d = (l * uFogD) * (1. - uK); vFog = 1. - exp(-d * d);
  float sn = max(0., dot(-v.xz / max(length(v.xz), .001), SUN_XZ)); vSun = sn * sn;   // 1 rakt mot solen: diset blir gyllene där
  vUv = mix(iUv.xy, iUv.zw, position.xy); vShade = iMisc.y; vH = (position.y - iMisc.z) * iSize.y; vGnd = vec4(iGnd.rgb, iGnd.a * 1.25); vP = wp;
  vec4 clip = projectionMatrix * viewMatrix * vec4(wp, 1.);
  // På kartan får hela utklippet fotens djup (samma ndc-z i alla fyra hörn): planet buktar bort från kameran ut mot kanterna,
  // och ett bortre utklipp kunde sticka fram där två överlappade. Nu ligger det med foten närmast kameran främst hela vägen.
  vec3 av = uCam - iPos; float al = length(av);
  vec3 ap = iPos + av / al * min(iMisc.x, al * .5);   // foten, flyttad samma bit mot kameran som lagret (iMisc.x), så lagren behåller sin ordning
  vec4 af = projectionMatrix * viewMatrix * vec4(ap, 1.);
  clip.z = mix(clip.z, af.z / af.w * clip.w, uK);
  gl_Position = clip;
}`;
const FRAG = `
uniform sampler2D map; uniform vec3 uFog, uFogSun, uCam; uniform float uFocus, uDof;
varying vec2 vUv; varying float vShade, vFog, vH, vSun; varying vec3 vP; varying vec4 vGnd;
void main(){
  // kikarens djupskärpa: mjukare (grövre mipnivå) ju längre från skärpeavståndet, mest i förgrunden. Ingen extra ritomgång.
  vec4 c = texture2D(map, vUv, uDof * min(DOF_MAX, DOF_K * abs(1. - uFocus / max(distance(uCam, vP), .3))));
  if (c.a < 0.5) discard;                         // alphaTest 0.5, aldrig blending
  // utklippens egen grästuva tonas mot markens färg på platsen (skogsmark, äng, vass, vatten) närmast foten, så att den inte blir en ö på marken (FOT_H m upp)
  vec3 col = c.rgb / c.a;
  // äldre utklipp tonas mot målbildens gyllene morgon (vGnd.a = styrkan, 0 för utklipp som redan är i stilen): grönt mot olivgult, blått dämpas
  float gx = max(col.g - col.r, 0.);
  col = mix(col, vec3(col.r + gx * .85, col.g * .98 + gx * .05, col.b * .62) * vec3(1.05, 1., .93), vGnd.a);
  // ljuset: skugga nere vid marken, morgonsol uppe i kronan
  col *= vShade * mix(LJUS_LO, LJUS_HI, clamp(vH * LJUS_INV, 0., 1.));
  col = mix(col, vGnd.rgb, FOT_K * (1. - smoothstep(0., FOT_H, vH)));
  // morgondis: tätare längs marken, gyllene mot solen
  float lo = clamp(1. - vP.y * MIST_INV, 0., 1.);
  gl_FragColor = vec4(mix(col, mix(uFog, uFogSun, vSun), min(1., vFog * (1. + MIST * lo * lo))), 1.);
}`;

// Markens ton vid en fot: samma blandning av marktyper som markens shader (buildGround), ur texturernas medelfärger C = { skog, ang, vass, vatten } ([r, g, b] 0–1).
export function groundTone(grid, C) {
  const ss = x => { x = Math.min(1, Math.max(0, (x - .25) / .5)); return x * x * (3 - 2 * x) }, o = [0, 0, 0];
  C = { ...C, vatten: rgb(WATER[0]) };   // vattnet målas i shadern (buildGround), inte ur plåten: fötter i vatten tonas mot dess djupton
  return (x, z) => { const a = ss(grid.fieldAt(1, x, z)), v = ss(grid.fieldAt(2, x, z)), w = ss(grid.fieldAt(3, x, z));
    for (let i = 0; i < 3; i++) { let c = C.skog[i]; c += (C.ang[i] - c) * a; c += (C.vass[i] - c) * v; c += (C.vatten[i] - c) * w; o[i] = c } return o };
}
const LJUS_DEF = { SUN_XZ: `vec2(${SUN_XZ.map(x => x.toFixed(3)).join(', ')})`, MIST: MIST.toFixed(3), MIST_INV: (1 / MIST_H).toFixed(4), LJUS_LO: LJUS[0].toFixed(3), LJUS_HI: LJUS[1].toFixed(3), LJUS_INV: (1 / LJUS[2]).toFixed(4) };
export const DOF_K = 2, DOF_MAX = 2.5;      // kikarens djupskärpa: mipnivåer per |1 − skärpeavstånd/avstånd|, och högst (atlasens marginaler tål ~2,5)

// ground(x, z) → [r, g, b]: markens ton på platsen, som fötterna tonas mot (groundTone). trim = alfatrimmade rektanglar i stället för en per lager.
// allFram = rita alltid det främre lövlagret (annars bara där det skiljer sig från det bakre, eller där fram(t, +1) har begärt det).
export function createDiorama({ THREE, scene, world, lib, anisotropy = 4, ground = null, trim = true, allFram = false }) {
  const G0 = new THREE.Color(GROUND_COL), tone = ground || (() => [G0.r, G0.g, G0.b]);
  const U = { uCam: { value: new THREE.Vector3() }, uK: { value: 0 }, uStretch: { value: MAP_STRETCH }, uWide: { value: MAP_WIDE }, uFogD: { value: FOG_D }, uFog: { value: new THREE.Color(FOG_COL) }, uFogSun: { value: new THREE.Color(FOG_SUN) }, uFocus: { value: 10 }, uDof: { value: 0 } };
  const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), 3)); quad.setIndex([0, 1, 2, 2, 1, 3]);
  const mats = lib.pages.map(c => { const t = new THREE.CanvasTexture(c); t.premultiplyAlpha = true; t.anisotropy = anisotropy; t.minFilter = THREE.LinearMipmapLinearFilter;
    return new THREE.ShaderMaterial({ uniforms: { ...U, map: { value: t } }, vertexShader: VERT, fragmentShader: FRAG, defines: { FOT_H: FOT_H.toFixed(3), FOT_K: FOT_K.toFixed(3), DOF_K: DOF_K.toFixed(2), DOF_MAX: DOF_MAX.toFixed(2), ...LJUS_DEF }, side: THREE.DoubleSide }) });
  const chunks = new Map(), framN = new Map(); let instances = 0, framM = [], job = null, lastS = 0, show = true;   // show = false: utklippen byggs men ritas inte (jaktläget ritar 3D-skogen, js/skog3d.js)   // job = biten som byggs just nu, ett steg per bildruta
  const Q = (L, lay) => trim ? L.quads[lay] : [L.uv[lay]];
  // en mesh per atlassida: a = [[planteringspost, lager], …]; varje (trimmad) rektangel är en instans av samma kvadrat
  function mesh(a, p) {
    let n = 0, i = 0; for (const [o, lay] of a) n += Q(o.lib, lay).length;
    const P = new Float32Array(n * 3), S = new Float32Array(n * 4), UV = new Float32Array(n * 4), M = new Float32Array(n * 4), Gd = new Uint8Array(n * 4);
    for (const [o, lay] of a) { const L = o.lib, g = tone(o.x, o.z), off = lay === 'fram' ? FRAM_OFF : 0, sh = .86 + .16 * o.sh, gr = (GRADE[L.art] || 0) * (.75 + .5 * (Math.abs(o.x * .731 + o.z * .317) % 1)) * 204; // toningen varierar per träd: några grönare, några gulare. 204 = 1,0 (rum för 1,25)
      for (const c of Q(L, lay)) { P.set([o.x, o.y, o.z], i * 3); S.set([c.w * o.m, c.h * o.m, (L.fot[0] - c.x) / c.w, o.flip], i * 4); UV.set([c.u0, c.v0, c.u1, c.v1], i * 4);
        M.set([off, sh, (c.y + c.h - L.fot[1]) / c.h, o.ms], i * 4); Gd.set([g[0] * 255 + .5, g[1] * 255 + .5, g[2] * 255 + .5, gr + .5], i * 4); i++ } }
    const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(P, 3)); g.setAttribute('iSize', new THREE.InstancedBufferAttribute(S, 4)); g.setAttribute('iUv', new THREE.InstancedBufferAttribute(UV, 4)); g.setAttribute('iMisc', new THREE.InstancedBufferAttribute(M, 4));
    g.setAttribute('iGnd', new THREE.InstancedBufferAttribute(Gd, 4, true));
    g.instanceCount = n; const m = new THREE.Mesh(g, mats[p]); m.frustumCulled = false; scene.add(m); instances += n; return m;
  }
  const unmesh = m => { scene.remove(m); instances -= m.geometry.instanceCount; m.geometry.dispose() };
  // En bit byggs i tre faser: planteringen (world.chunk), utklippsvalet (dress) och en mesh per atlassida.
  // ponytail: DRESS är en fast skiva, inte en millisekundbudget – taket är 33 ms/ruta och en skiva kostar ~10.
  const DRESS = 250, PLANT = 8;   // PLANT = gitterrader av planteringen per bildruta (hela gittret kostade 13 ms)
  const begin = ci => ({ ci, plant: null, list: null, per: null, n: 0, todo: null, i: 0, meshes: [] });
  // Sorterar nästa skiva av planteringen per atlassida. Returnerar true när hela listan är genomgången.
  function dressSlice(j) {
    const end = Math.min(j.list.length, j.n + DRESS);
    for (; j.n < end; j.n++) { const o = j.list[j.n], L = dress(o, lib); if (!L) continue;
      for (const lay of ['bak', 'fram']) if (L.uv[lay] && (lay === 'bak' || allFram || !L.framSame)) j.per[L.uv[lay].p].push([o, lay]) }
    if (j.n < j.list.length) return false;
    j.todo = j.per.map((a, p) => [a, p]).filter(([a]) => a.length); return true;
  }
  const commit = j => { const c = { ci: j.ci, meshes: j.meshes, list: j.list }; chunks.set(j.ci, c); return c };
  // Hela biten på en gång: för laddningen och för testerna, där ingen bildruta ska ritas emellan.
  function build(ci) {
    const j = begin(ci); j.list = world.chunk(ci); j.per = lib.pages.map(() => []);
    while (!dressSlice(j));
    while (j.i < j.todo.length) { const [a, p] = j.todo[j.i++]; j.meshes.push(mesh(a, p)) }
    return commit(j);
  }
  // Ett steg av det amorterade bygget, högst en fas per anrop. Biten syns först när den är hel.
  function step() {
    if (!job) return false;
    if (!job.list) { job.plant ||= world.begin(job.ci);
      if (job.plant.slice(PLANT)) { job.list = job.plant.out; job.per = lib.pages.map(() => []); job.plant = null } }
    else if (!job.todo) dressSlice(job);
    else { const [a, p] = job.todo[job.i++]; job.meshes.push(mesh(a, p)) }
    if (job.todo && job.i >= job.todo.length) { commit(job); job = null }
    return true;
  }
  // Främre lövlagret på begäran: en fågel inne i kronan på trädet t behöver det (d = +1 när den sätter sig, −1 när den lämnar)
  function fram(t, d) { if (!t || !t.lib || !t.lib.uv.fram || allFram || !t.lib.framSame) return; const n = (framN.get(t) || 0) + d; if (n > 0) framN.set(t, n); else framN.delete(t);
    framM.forEach(unmesh); framM = []; const per = lib.pages.map(() => []); for (const o of framN.keys()) per[o.lib.uv.fram.p].push([o, 'fram']);
    per.forEach((a, p) => { if (a.length) { const m = mesh(a, p); m.renderOrder = -1; framM.push(m) } }) }
  // rita bitarna inom reach m från s; högst ETT byggsteg per anrop (en plantering eller en mesh), resten nästa bildruta.
  // Är allt synligt byggt förbyggs biten längst fram i gångriktningen, så att den aldrig behöver byggas när man är framme.
  // Bitar längre bort än reach + en bitlängd frigörs (minnet följer gubben längs leden). Närmaste bit ritas först (mindre överritning).
  function update(cam, k, s, reach = 70) {
    U.uCam.value.copy(cam); U.uK.value = k;
    const want = new Set(world.span(s, reach)), kept = world.span(s, reach + CHUNK), keep = new Set(kept), here = Math.floor(s / CHUNK);
    const dir = s < lastS ? -1 : 1; lastS = s;
    if (job && !keep.has(job.ci)) { job.meshes.forEach(unmesh); world.drop?.(job.ci); job = null }   // vände om: släpp en bit som inte längre behövs
    if (!job) {
      let next = [...want].filter(ci => !chunks.has(ci)).sort((a, b) => Math.abs(a - here) - Math.abs(b - here))[0];
      if (next === undefined) { const ahead = dir > 0 ? kept[kept.length - 1] : kept[0]; if (!chunks.has(ahead)) next = ahead }
      if (next !== undefined) job = begin(next);
    }
    const built = step();
    for (const c of chunks.values()) { if (!keep.has(c.ci)) { c.meshes.forEach(unmesh); chunks.delete(c.ci); world.drop?.(c.ci); continue }
      const v = show && want.has(c.ci); for (const m of c.meshes) { m.visible = v; m.renderOrder = Math.abs(c.ci - here) } }
    for (const m of framM) m.visible = show;
    return !built;
  }
  const dispose = () => { for (const c of chunks.values()) c.meshes.forEach(unmesh); job?.meshes.forEach(unmesh); job = null; framM.forEach(unmesh); framM = []; framN.clear(); for (const m of mats) { m.uniforms.map.value.dispose(); m.dispose() } chunks.clear() };
  return { U, mats, chunks, update, build, fram, dispose, get instances() { return instances }, set show(v) { show = v } };
}

// ---------- mark, spång, himmel ----------
// Marken: ett plan över hela rutnätet. Marktyperna blandas mjukt i shadern ur rutnätets fält (1 px/m), ett ritanrop för hela leden.
// glsl + light (js/skog3d.js): i jaktläget får marken 3D-skogens dis, himlen i vattenspeglingen och ljuset efter tid på dygnet.
export function buildGround({ THREE, scene, grid, tex, U, glsl = null, light = [1, 1, 1], sasong = 'sommar', egna = new Set() }) {
  // årstidens platshållartoning (tills marken har eget OpenArt-ark i assets/skog3d/sasong.json): höstgul förna, snötäcke, is på vattnet, vårgrönt
  const SM = egna.has('karta/mark_skogsmark') ? '' : { host: 'c = mix(c, dot(c, vec3(.33)) * vec3(1.75, 1.2, .45), .45 * (1. - m.g));', vinter: 'c = mix(c, vec3(.9, .93, .98) * (.86 + .3 * c.g), .9);', var: 'c *= vec3(.97, 1.1, .88);' }[sasong] || '';
  const SI = sasong === 'vinter' && !egna.has('karta/mark_vatten') ? 'wc = mix(wc, vec3(.78, .86, .93) * (.95 + lum * .12), .82);' : '';
  const { w, h, x0, z0, field } = grid, d = new Uint8Array(w * h * 4), F = [field[1], field[2], field[3]]; // äng, vass, vatten (rutnat.js T)
  for (let i = 0; i < w * h; i++) { d[i * 4] = F[0][i]; d[i * 4 + 1] = F[1][i]; d[i * 4 + 2] = F[2][i]; d[i * 4 + 3] = 255 }
  const mask = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); mask.magFilter = mask.minFilter = THREE.LinearFilter; mask.needsUpdate = true;
  for (const t of Object.values(tex)) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4 }
  const uT = { value: 0 }, uRing = { value: new THREE.Vector4(0, 0, 1e3, 0) }; let ringT = -1e3; // ringar på vattnet (havsörnens fiskgrepp): plats x, z och ålder i sekunder
  const mat = new THREE.ShaderMaterial({
    uniforms: { uCam: U.uCam, uK: U.uK, uFogD: U.uFogD, uFog: U.uFog, uFogSun: U.uFogSun, uT, uRing, tPano: PANO, uPano: HAS_PANO, tMask: { value: mask }, tSkog: { value: tex.skog }, tAng: { value: tex.ang }, tVass: { value: tex.vass }, tVatten: { value: tex.vatten }, uRect: { value: new THREE.Vector4(x0, z0, w, h) } },
    vertexShader: `varying vec3 vW; void main(){ vec4 p = modelMatrix * vec4(position, 1.); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `uniform sampler2D tMask, tSkog, tAng, tVass, tVatten, tPano; uniform vec4 uRect; uniform vec3 uCam, uFog, uFogSun; uniform float uK, uFogD, uT, uPano; uniform vec4 uRing; varying vec3 vW;
      ${glsl ? glsl.sky + '\n' + glsl.fog('(uFogD * (1. - uK))') : ''}
      void main(){ vec2 p = vW.xz; vec3 m = smoothstep(.25, .75, texture2D(tMask, (p - uRect.xy) / uRect.zw).rgb);
        vec3 c = texture2D(tSkog, p / 6.).rgb; c = mix(c, texture2D(tAng, p / 6.).rgb, m.r); c = mix(c, texture2D(tVass, p / 5.).rgb, m.g); ${SM}
        c *= mix(GND_LIGHT, vec3(1.), uK);
        vec3 v = vW - uCam; float l = length(v); v /= l;
        // Vattnet: två lager av vattenplåtens vågmönster driver sakta åt var sitt håll och kröker speglingen av himmelspanoramat.
        // Rakt uppifrån (kartan) syns mest djuptonen, flackt (jaktläget, långt ut) blir sjön en spegel av morgonhimlen och åsarna.
        vec3 w1 = texture2D(tVatten, p / 9. + uT * vec2(.011, .006)).rgb, w2 = texture2D(tVatten, p.yx / 5.5 - uT * vec2(.008, -.010)).rgb;
        if (m.b > .004) {
          float lum = dot(w1 + w2, vec3(.5)) - 1.25;                       // vågmönstret kring 0 (plåten är jämnt blå med ljusa vågtoppar)
          vec2 n = (w1.gb - w2.bg) * RIPPLE;
          if (uRing.z < 12.) { vec2 rv = p - uRing.xy; float rd = length(rv), fr0 = uRing.z * 1.6 + .4, rg = sin((rd - fr0) * 5.) * smoothstep(fr0 + .6, fr0 - .2, rd) * smoothstep(fr0 - 5., fr0 - 1., rd) * exp(-uRing.z * .28) * min(1., uRing.z * 4.);
            lum += rg * .55; n += rv / max(rd, .01) * rg * .5; } // ringar som breder ut sig från greppet och klingar av
          float fr = 1. - clamp(-v.y, 0., 1.); vec3 sky = WATER_MAP;   // kartan ser vattnet uppifrån i en enda vinkel: en fast himmelston räcker (ingen panoramaläsning)
          if (uK < .999 && uPano > .5) { vec3 r = normalize(vec3(v.x + n.x, max(.02, -v.y + n.y * .35), v.z + n.y));
            sky = mix(${glsl ? 'skyCol(r)' : 'texture2D(tPano, vec2(atan(r.x, r.z) / 6.2831853 + .5, 1. - (.9425 - asin(r.y)) / 1.0472)).rgb'}, sky, uK); }
          vec3 wc = mix(WATER_DEEP * (1. + lum * .45), sky, mix(WATER_F0, 1., fr * fr * fr));
          wc += max(lum - .2, 0.) * 1.1 * (.2 + fr) * vec3(1., .93, .74);       // vågtopparnas blänk, varmt som solen
          wc = mix(wc, WATER_EDGE, .45 * (1. - smoothstep(.1, .7, m.b)));         // ljus strandkant
          ${SI}
          c = mix(c, wc, m.b); }
        float sn = max(0., dot(v.xz / max(length(v.xz), .001), SUN_XZ));
        float d = l * uFogD * (1. - uK); gl_FragColor = vec4(${glsl ? 'fogApply(c, vW)' : 'mix(c, mix(uFog, uFogSun, sn * sn), min(1., (1. - exp(-d * d)) * (1. + MIST)))'}, 1.); }`,
    defines: { GND_LIGHT: `vec3(${light.map(x => x.toFixed(3)).join(', ')})`, SUN_XZ: LJUS_DEF.SUN_XZ, MIST: LJUS_DEF.MIST, WATER_DEEP: glv(WATER[0]), WATER_EDGE: glv(WATER[1]), WATER_MAP: glv(WATER[2]), WATER_F0: WATER_F0.toFixed(3), RIPPLE: RIPPLE.toFixed(3) } });
  const g = new THREE.PlaneGeometry(w + 400, h + 400); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, mat); m.position.set(x0 + w / 2, 0, z0 + h / 2); m.frustumCulled = false; m.renderOrder = 900; m.onBeforeRender = () => { uT.value = performance.now() / 1000 % 3600; uRing.value.z = performance.now() / 1000 - ringT }; m.ring = (x, z) => { uRing.value.x = x; uRing.value.y = z; ringT = performance.now() / 1000 }; scene.add(m); return m; // efter utklippen: marken bakom dem behöver aldrig fyllas
}
// Hängbrons gungning: aSw (0..1, störst mitt på spannet) × SWAY.value (m) lyfter däck, kablar och räcken i takt (sätts i huvudloopen)
export const SWAY = { value: 0 };
function swayMat(m) { m.onBeforeCompile = sh => { sh.uniforms.uSw = SWAY; sh.vertexShader = 'attribute float aSw; uniform float uSw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed.y += aSw * uSw;') }; return m }
const swayW = (route, s) => { const u = bridgeU(route, s); return u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0 };
// Spången: ett band längs hela leden (plankor tvärs gångriktningen) med mörka sidor ner till marken. Över hängbron hänger däcket i en båge (deckAt).
export function buildSpang({ THREE, scene, route, tex, width = 1.5, step = 0.5, uv = (s, v) => [s, v] }) {
  const n = Math.ceil(route.L / step) + 1, P = [], UV = [], C = [], SW = [], I = [], hw = width / 2;
  for (let i = 0; i < n; i++) { const s = Math.min(route.L, i * step), p = route.at(s), t = route.tangent(s), y = deckAt(route, s), w = swayW(route, s), y0 = w > 0 ? y - .16 : 0; // över vattnet: ett tunt däck, inte en vägg ner i sjön
    for (const [k, yy, v, c] of [[-1, y0, 0, .35], [-1, y, 0, 1], [1, y, 1, 1], [1, y0, 1, .35]]) { P.push(p.x + t.nx * hw * k, yy, p.z + t.nz * hw * k); UV.push(...uv(s, v)); C.push(c, c, c); SW.push(w) }
    if (i) { const a = (i - 1) * 4, b = i * 4; for (const j of [0, 1, 2]) I.push(a + j, b + j, a + j + 1, a + j + 1, b + j, b + j + 1) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aSw', new THREE.Float32BufferAttribute(SW, 1)); g.setIndex(I);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8;
  const m = new THREE.Mesh(g, swayMat(new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, side: THREE.DoubleSide }))); m.frustumCulled = false; scene.add(m); return m;
}
// Hängbron: två träpyloner vid varje landfäste, bärkablar i en båge mellan pylontopparna, hängstag ner till däckkanten var 1,2 m,
// ledstång och bakstag till förankringar på land. Allt är tunna lådor i ett enda ritanrop, målat med plana toner (inget ljus).
export function buildBridge({ THREE, scene, route, width = 1.5 }) {
  const b = route.bridge; if (!b) return null;
  const [s0, s1] = b, L = s1 - s0, hw = width / 2 + .1, P = [], C = [], SW = [], I = [];
  const a0 = route.at(s0), a1 = route.at(s1), tx = (a1.x - a0.x) / L, tz = (a1.z - a0.z) / L, nx = -tz, nz = tx; // spannet är en rak OSM-sträcka
  const pt = (s, k, y) => new THREE.Vector3(a0.x + tx * (s - s0) + nx * hw * k, y, a0.z + tz * (s - s0) + nz * hw * k);
  const col = h => new THREE.Color(h), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(nx, 0, nz);
  // låda med kvadratiskt tvärsnitt (halvsida r) från p till q; tonerna per sida ger volym utan ljus
  function beam(p, q, r, c, wp = 0, wq = 0) {
    const d = q.clone().sub(p).normalize(), e1 = Math.abs(d.y) > .9 ? side.clone() : new THREE.Vector3().crossVectors(d, up).normalize(), e2 = new THREE.Vector3().crossVectors(e1, d).normalize();
    const k = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, bb]) => e1.clone().multiplyScalar(a * r).add(e2.clone().multiplyScalar(bb * r)));
    const quad = (v, ws, t) => { const o = P.length / 3; for (let i = 0; i < 4; i++) { P.push(v[i].x, v[i].y, v[i].z); C.push(c.r * t, c.g * t, c.b * t); SW.push(ws[i]) } I.push(o, o + 1, o + 2, o, o + 2, o + 3) };
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad([p.clone().add(k[i]), q.clone().add(k[i]), q.clone().add(k[j]), p.clone().add(k[j])], [wp, wq, wq, wp], [1.05, .85, .62, .8][i]) }
    quad(k.map(v => q.clone().add(v)), [wq, wq, wq, wq], 1.1); quad(k.map(v => p.clone().add(v)).reverse(), [wp, wp, wp, wp], .6);
  }
  const W = s => swayW(route, s), deck = s => deckAt(route, s), PY = 3.1, wood = col('#6b4a30'), dark = col('#3f3a36'), rope = col('#8a6a46');
  const top0 = deck(s0) + PY, top1 = deck(s1) + PY, mid = deck((s0 + s1) / 2) + 1.15;
  const cab = s => { const u = (s - s0) / L; return (top0 + (top1 - top0) * u) - ((top0 + top1) / 2 - mid) * 4 * u * (1 - u) }; // parabel mellan topparna
  // bakstaget går rakt ut ur spannets riktning; där leden svänger strax efter bron skulle det korsa spången, så det kortas (eller läggs längre ut) tills det är fritt
  const clear = (a, c) => { for (let t = .25; t <= 1; t += .125) { const x = a.x + (c.x - a.x) * t, z = a.z + (c.z - a.z) * t; if (route.nearest(x, z).d < width / 2 + .2) return false } return true };
  function stag(s, out, k) { for (const [len, lat] of [[6.5, 1.25], [5, 1.25], [3.8, 1.25], [2.8, 1.25], [3, 2.6], [2.2, 3.4]]) { const an = pt(s + out * len, k * lat, -.2); if (clear(pt(s, k, 0), an)) return an } return pt(s + out * 2.2, k * 3.4, -.2) }
  for (const [s, top, out] of [[s0 - .25, top0, -1], [s1 + .25, top1, 1]]) {
    for (const k of [-1, 1]) { beam(pt(s, k, -.4), pt(s, k, top + .25), .13, wood); // pylon
      const an = stag(s, out, k); beam(pt(s, k, top), an, .028, dark); beam(an.clone().setY(-.3), an.clone().setY(.35), .3, col('#7d7468')) } // bakstag + förankring
    beam(pt(s, -1.15, top + .12), pt(s, 1.15, top + .12), .11, wood); beam(pt(s, -1, top - 1.1), pt(s, 1, top - 1.1), .08, wood) // tvärbalkar
  }
  const N = Math.ceil(L / 2);
  for (const k of [-1, 1]) for (let i = 0; i < N; i++) { const sa = s0 + L * i / N, sb = s0 + L * (i + 1) / N;
    beam(pt(sa, k, cab(sa)), pt(sb, k, cab(sb)), .035, dark, W(sa), W(sb));                                // bärkabel
    beam(pt(sa, k * 1.02, deck(sa) + 1.0), pt(sb, k * 1.02, deck(sb) + 1.0), .03, rope, W(sa), W(sb)) }    // ledstång
  for (let s = s0 + 1.2; s < s1 - .6; s += 1.2) for (const k of [-1, 1]) beam(pt(s, k, deck(s) - .05), pt(s, k, cab(s)), .012, dark, W(s), W(s)); // hängstag
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aSw', new THREE.Float32BufferAttribute(SW, 1)); g.setIndex(I);
  const m = new THREE.Mesh(g, swayMat(new THREE.MeshBasicMaterial({ vertexColors: true }))); m.frustumCulled = false; scene.add(m); return m;
}
// Gömslet längst ut på udden (spångens slut, tuvan_m.json hide) och rastplatsen med två bänkbord ca 1 km in (Oliver 2026-12-07).
// Trälådor i ett ritanrop, klädda med målat virke ur ett eget OpenArt-ark (vägg, tak, bord, däck; fyra material i ett nät). Måtten i meter längs leden (a), åt sidan (b) och i höjd över marken (y0–y1). fri = ytor där skogen inte får växa (skog3d FRI).
export const RAST_S = 1000;
export function buildPlatser({ THREE, scene, route, grid }) {
  let fiske = null; const P = [], C = [], UV = [], I = [[], [], [], []], fri = [], KK = [1 / .9, 1, 1 / .76, 1 / .7], // en bildruta av virket i meter per sort: vägg, tak, bord, däck
    TON = [.8, .8, 1.08, .55, .95, .68]; // ±a, uppe, nere, ±b
  function plats(s, sgn = 1) { const o = route.at(s), t = route.tangent(s);
    return (a0, a1, b0, b1, y0, y1, sort, tvar = false) => { const K = KK[sort]; /* tvar: plankorna ligger tvärs över (tak, däck) */ const v = (a, b, y) => [o.x + t.tx * a + t.nx * b * sgn, y, o.z + t.tz * a + t.nz * b * sgn];
      const Q = [[[a1, b0, y0], [a1, b1, y0], [a1, b1, y1], [a1, b0, y1]], [[a0, b1, y0], [a0, b0, y0], [a0, b0, y1], [a0, b1, y1]], [[a0, b0, y1], [a1, b0, y1], [a1, b1, y1], [a0, b1, y1]], [[a0, b1, y0], [a1, b1, y0], [a1, b0, y0], [a0, b0, y0]], [[a1, b1, y0], [a0, b1, y0], [a0, b1, y1], [a1, b1, y1]], [[a0, b0, y0], [a1, b0, y0], [a1, b0, y1], [a0, b0, y1]]];
      Q.forEach((q, i) => { const n = P.length / 3; for (const k of q) { P.push(...v(...k)); { const c = TON[i] * (sort === 2 ? .86 : 1); C.push(c, c, c) } const [ka, kb, ky] = k, uv = i < 2 ? [kb, ky] : i > 3 ? [ka, ky] : tvar ? [ka, kb] : [kb, ka]; UV.push(uv[0] * K, uv[1] * K) } I[sort].push(n, n + 1, n + 2, n, n + 2, n + 3) }) } }
  const D = DECK, VAGG = 0, TAK = 1, BORD = 2, GOLV = 3; // virkessorterna i OpenArt-arket (assets/skog3d/virke_*.webp, tools: klippt ur 2×2-arket PuKSoHJxV8lU44Sh3uVJ)
  { // gömslet: golv, väggar med glugg i ögonhöjd på tre sidor, öppen dörr där spången kommer in, hylla under gluggen, pulpettak
    const L = route.L, b = plats(L), A0 = -2.6, A1 = 1.4, W = 1.9, G0 = D + 1.3, G1 = D + 1.9, H = D + 2.35, T = .07;
    b(A0, A1, -W, W, D - .12, D - .01, GOLV);
    b(A1 - T, A1, -W, W, D, G0, VAGG); b(A1 - T, A1, -W, W, G1, H, VAGG); for (const m of [-W, -.62, .62, W - T]) b(A1 - T, A1, m, m + T, G0, G1, VAGG);           // fram, mot deltat
    for (const k of [-1, 1]) { const b0 = k < 0 ? -W : W - T; b(A0, A1, b0, b0 + T, D, G0, VAGG); b(A0, A1, b0, b0 + T, G1, H, VAGG); for (const m of [A0, -.6]) b(m, m + T, b0, b0 + T, G0, G1, VAGG) } // sidor
    b(A0, A0 + T, -W, -.65, D, H, VAGG); b(A0, A0 + T, .65, W, D, H, VAGG); b(A0, A0 + T, -.65, .65, D + 2.05, H, VAGG);                                       // bak, med dörr
    b(A1 - .38, A1 - T, -W + T, W - T, G0 - .1, G0 - .05, BORD, true); b(A0 - .3, A1 + .45, -W - .3, W + .3, H, H + .09, TAK, true);
    for (const [x, y] of [[A0, -W], [A0, W - .1], [A1 - .1, -W], [A1 - .1, W - .1]]) b(x, x + .1, y, y + .1, -.5, D, VAGG);                                      // stolpar ner i marken
    const o = route.at(L), t = route.tangent(L); fri.push({ x: o.x - t.tx * .6, z: o.z - t.tz * .6, r: 4.2 });
    for (const [d, r] of [[6, 2.6], [11, 3.4], [17, 4.4], [25, 5.5]]) fri.push({ x: o.x + t.tx * d, z: o.z + t.tz * d, r }); // siktgata genom vassen ut mot deltat
    // havsörnens fiskeplats: närmaste öppna vatten (minst 25 m bort, vatten 10 m runt om), med en siktgata genom vassen dit från gluggen
    const vatten = (x, z) => grid.groundAt(x, z) === 3 && grid.fieldAt(2, x, z) < .1, oppet = (x, z) => [0, 1, 2, 3, 4, 5, 6, 7].every(i => vatten(x + Math.cos(i * .785) * 10, z + Math.sin(i * .785) * 10));
    if (grid) for (let d = 25; d < 120 && !fiske; d += 5) for (let a = 0; a < 6.28 && !fiske; a += 5 / d) { const x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d; if (oppet(x, z)) fiske = { x, z } }
    if (fiske) for (let k = .15; k < 1; k += .12) fri.push({ x: o.x + (fiske.x - o.x) * k, z: o.z + (fiske.z - o.z) * k, r: 1.8 + 5 * k }) }
  { // rastplatsen: trädäck vid sidan av spången med två bänkbord (bord och bänkar i ett stycke), på den sida som är land
    const o = route.at(RAST_S), t = route.tangent(RAST_S), sgn = grid && grid.groundAt(o.x + t.nx * 3, o.z + t.nz * 3) === 3 ? -1 : 1, b = plats(RAST_S, sgn), B0 = .7, B1 = 4.3;
    b(-1.6, 5.2, B0, B1, D - .12, D, GOLV, true); for (const a of [-1.5, 1.8, 5]) for (const y of [B0 + .1, B1 - .2]) b(a, a + .1, y, y + .1, -.5, D - .12, VAGG);
    for (const a of [-.9, 2.6]) { const m = 2.5; b(a, a + 1.9, m - .38, m + .38, D + .7, D + .75, BORD, true);                                                         // bordsskiva
      for (const k of [-1, 1]) { b(a, a + 1.9, m + k * .78 - .14, m + k * .78 + .14, D + .42, D + .46, BORD, true); for (const e of [.2, 1.62]) b(a + e, a + e + .08, m + k * .78 - .05, m + k * .78 + .05, D, D + .42, BORD) }
      for (const e of [.2, 1.62]) { b(a + e, a + e + .08, m - .9, m + .9, D + .34, D + .42, BORD); b(a + e, a + e + .08, m - .06, m + .06, D + .42, D + .7, BORD) } }
    fri.push({ x: o.x + t.tx * 1.8 + t.nx * 2.5 * sgn, z: o.z + t.tz * 1.8 + t.nz * 2.5 * sgn, r: 4.6 }) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I.flat()); let n0 = 0; I.forEach((q, i) => { g.addGroup(n0, q.length, i); n0 += q.length });
  const TL = new THREE.TextureLoader(), mats = ['vagg', 'tak', 'bord', 'dack'].map(n => { const t = TL.load(`assets/skog3d/virke_${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, map: t }) });
  const m = new THREE.Mesh(g, mats); m.frustumCulled = false; scene.add(m); return { mesh: m, fri, fiske };
}
// Bakgrundskupol: panorama (360° × 60°, −6…+54° höjd; assets/himmel_pano.webp: himmel, strålar, åsar, dis) längst bort. Utan tex den gamla gradienten.
export function buildSky({ THREE, scene, tex }) {
  if (tex) { tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; PANO.value = tex; HAS_PANO.value = 1 } // ingen mipmap: atan-sömmen ger annars en linje
  const m = new THREE.Mesh(new THREE.SphereGeometry(350, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: new THREE.Color(FOG_COL) }, b: { value: new THREE.Color(SKY_COL) }, t: { value: tex || null } },
    vertexShader: `varying vec3 vd; void main(){ vd = normalize(position); gl_Position = (projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.)).xyww; }`, // längst bort i djupled
    fragmentShader: `uniform vec3 a, b; uniform sampler2D t; varying vec3 vd;
      void main(){ ${tex ? 'float e = asin(clamp(vd.y, -1., 1.)); gl_FragColor = vec4(texture2D(t, vec2(atan(vd.x, vd.z) / 6.2831853 + .5, 1. - (.9425 - e) / 1.0472)).rgb, 1.);' : 'gl_FragColor = vec4(mix(a, b, smoothstep(.02, .5, vd.y)), 1.);'} }` }));
  m.renderOrder = 1000; m.frustumCulled = false; scene.add(m); return m; // sist: fyller bara de pixlar där himlen syns
}
export { CHUNK };
