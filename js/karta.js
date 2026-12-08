// Kartläget nära (N1/N2/N6): 3/4 ovanifrån, kamera låst på gubben, osynligt rutnät, Y-sorterade sprites, magnetisk spång.
// Canvas 2D, inga beroenden. Marken cachas i 8×8 m-rutor ovanpå en lågupplöst bas; bara synliga celler/objekt ritas.
import { T as GT } from './rutnat.js';

export const YS = 0.82;                 // 3/4-vy: marken trycks ihop på höjden, sprites står upp
export const VMAX = 3.0, RUN = 3.5, LAT = 0.45;    // gångfart (m/s), hur långt från spångens mitt gubben får gå (m)
export const ACC_T = 0.08, STOP_T = 0.04; // tid till full fart / till stopp (s) – N6: ≤0,1 s och ingen glidning
export const VIEW_W = 12.5, ZMIN = 7, ZMAX = 20; // synbredd i meter över skärmens bredd (N2): standard 12,5, steglös nypzoom 7–20
const TS = 8, MR = 2, SRC_PPM = 96, ATLAS_PPM = 96, CYCLE_M = 1.0, TOWER_H = 8.5, HIDE_H = 3.2;

// 3D-växternas namn → kartans sprite-slag (assets/karta/sprites.json, "kind")
const KIND_OF = { al: 'al', ronn: 'al', bjork: 'bjork', salg: 'salg', gran: 'gran', tall: 'tall', hagg: 'hagg', vide: 'vide', vass: 'vass', grastuva: 'starrtuva', stock: 'stubbe', torraka: 'stubbe', stenar: 'stenar' };
const GROUND_KEY = { SKOG: GT.SKOG, ANG: GT.ANG, VASS: GT.VASS, VATTEN: GT.VATTEN, STEN: 'sten' };

// ---------- ren logik (självtestas i tests/karta.html) ----------
// Magnetisk spång: inmatningens riktning (världen, enhetsvektor) projiceras på spångens tangent.
// Inom ~72° från tangenten går gubben i full fart längs spången, så han följer den och fastnar aldrig mot kanten.
export function magnet(wx, wz, tg) {
  const a = wx * tg.tx + wz * tg.tz, b = wx * tg.nx + wz * tg.nz;
  return { along: Math.abs(a) >= 0.3 ? Math.sign(a) : a / 0.3, side: b };
}
// Fart mot mål: upp till vmax på ACC_T, ner till 0 på STOP_T
export function stepVel(v, tgt, dt, vmax) {
  const speeding = v === 0 || (Math.sign(tgt) === Math.sign(v) && Math.abs(tgt) > Math.abs(v));
  const rate = vmax / (speeding ? ACC_T : STOP_T) * dt, d = tgt - v;
  return Math.abs(d) <= rate ? tgt : v + Math.sign(d) * rate;
}
// Ett steg för gubben. net = { paths: [spången, grenen till tornet], J: grenens s på spången }.
// st = { p: stråk, s, lat, vs, vl, goal: {p, s} | null }. inp = skärmriktning {x,y} (y nedåt, |inp| ≤ 1).
export function stepPlayer(st, inp, dt, net) {
  const mag = Math.min(1, Math.hypot(inp.x, inp.y)); let wx = 0, wz = 0;
  if (mag > 0.05) { st.goal = null; wx = inp.x; wz = inp.y / YS; const l = Math.hypot(wx, wz); wx /= l; wz /= l }
  // byte av stråk i korsningen: välj grenen om inmatningen pekar mer längs den än längs spången
  if (net.paths.length > 1) {
    if (mag > 0.05 && st.p === 0 && Math.abs(st.s - net.J) < 1) {
      const t0 = net.paths[0].tangent(st.s), t1 = net.paths[1].tangent(0.6), a1 = wx * t1.tx + wz * t1.tz;
      if (a1 > 0.5 && a1 > Math.abs(wx * t0.tx + wz * t0.tz)) { st.p = 1; st.s = 0; st.lat = 0; st.vs = Math.abs(st.vs); st.vl = 0 }
    } else if (st.p === 1 && st.s <= 0.02) {
      const back = mag > 0.05 ? (wx * net.paths[1].tangent(0.6).tx + wz * net.paths[1].tangent(0.6).tz) < -0.3 : st.goal && st.goal.p === 0;
      if (back) { st.p = 0; st.s = net.J; st.lat = 0; st.vs = 0; st.vl = 0 }
    }
  }
  const R = net.paths[st.p], tg = R.tangent(st.s); let tvs = 0, tvl = 0, vmax = VMAX * (st.run ? RUN : 1), gs = null; // st.run = springa längs spången
  if (mag > 0.05) { const m = magnet(wx, wz, tg); tvs = m.along * mag * vmax; tvl = m.side * mag * VMAX * 0.5 }
  else if (st.goal) {
    gs = st.goal.p === st.p ? st.goal.s : st.p === 0 ? net.J : 0;        // annat stråk: gå först till korsningen
    const d = gs - st.s; vmax = Math.max(vmax, st.goal.v || VMAX);
    tvs = Math.sign(d) * Math.min(vmax, Math.abs(d) / Math.max(dt, 1e-3)); tvl = -st.lat * 3;
  }
  st.vs = stepVel(st.vs, tvs, dt, vmax); st.vl = stepVel(st.vl, tvl, dt, VMAX);
  const prev = st.s; st.s += st.vs * dt;
  if (gs != null && (gs - prev) * (gs - st.s) <= 0) {
    st.s = gs; st.vs = 0;
    if (st.goal.p === st.p) st.goal = null; else if (st.p === 0) { st.p = 1; st.s = 0 } else { st.p = 0; st.s = net.J }
  }
  if (st.s <= 0 || st.s >= R.L) { st.s = Math.min(R.L, Math.max(0, st.s)); st.vs = 0 }
  st.lat += st.vl * dt; if (Math.abs(st.lat) >= LAT) { st.lat = Math.sign(st.lat) * LAT; st.vl = 0 }
  st.speed = Math.hypot(st.vs, st.vl);
  return net.paths[st.p].tangent(st.s);
}
// Steglös zoom (N2). z = { w: synbredd, raw: önskad bredd, får gå förbi kanterna }. Tydligt förbi kanten byter vy: 'in' = skogen, 'out' = översikten.
export function zoomTo(z, raw) {
  if (raw < ZMIN * .8) return 'in'; if (raw > ZMAX * 1.15) return 'out';
  z.raw = raw; z.w = Math.min(ZMAX, Math.max(ZMIN, raw)); return null;
}
// scroll fortsätter från den önskade bredden när man redan är förbi kanten åt samma håll, annars från den synliga
export const wheelRaw = (z, dy) => ((z.raw - z.w) * dy > 0 ? z.raw : z.w) * Math.exp(dy * .0015);
// Skymmer objektet o (fot o.x/o.z, o.h, o.w, o.flip; ankare fx) en gubbe med fötterna i p? Det ritas efter gubben (fot längre ner)
// och dess rektangel når upp över hans fötter och överlappar hans bredd.
export function covers(o, fx, p, bw = .6) {
  if ((o.zs ?? o.z) <= p.z || o.h <= (o.z - p.z) * YS) return false;
  const l = o.x - (o.flip ? 1 - fx : fx) * o.w; return l < p.x + bw / 2 && l + o.w > p.x - bw / 2;
}
// Y-sortering: fotpunktens z (= skärmens y), längre ner ritas senare
// zs = egen sorteringspunkt (tornet: bakom sin fot, så att gubben vid trappan alltid står framför)
export const ysort = list => list.sort((a, b) => (a.zs ?? a.z) - (b.zs ?? b.z) || a.x - b.x);
// Dynamisk upplösning med hysteres: <50 fps i 2 s → ner; ≥58 fps i `wait` s → upp igen (väntan dubblas vid varje fall)
export function nextDpr(q, fps, dt, lo, hi) {
  if (fps < 50) { q.good = 0; q.bad += dt; if (q.bad > 2 && q.dpr > lo) { q.dpr = lo; q.bad = 0; q.wait = Math.min(60, (q.wait || 2.5) * 2) } }
  else { q.bad = 0; if (fps >= 58) { q.good += dt; if (q.good > (q.wait || 5) && q.dpr < hi) { q.dpr = hi; q.good = 0 } } }
  return q.dpr;
}
// Gömslet bredvid spångens slut på norra sidan (bakom gubben i Y-sorteringen), så att det aldrig täcker honom där spången slutar
export function placeHide(route, off = 2.7) { const e = route.at(route.L), n = route.tangent(route.L), sd = n.nz > 0 ? -1 : 1; return { x: e.x + n.nx * off * sd, z: e.z + n.nz * off * sd } }

// ---------- hjälp ----------
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c };
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('kunde inte ladda ' + src)); i.src = src });
const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) };
function hash(i, j) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
const hxz = (x, z, k = 0) => hash(Math.round(x * 13) + k * 7919, Math.round(z * 17) - k * 104729);
function noise(x, z) { const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz), a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v }
// nedskalning i halveringssteg (ingen mipmap i canvas) → skarp och utan flimmer
function scaled(img, w, h) {
  let c = img, cw = img.width, ch = img.height;
  while (cw / 2 >= w && ch / 2 >= h) { const n = cv(cw / 2, ch / 2); n.getContext('2d').drawImage(c, 0, 0, n.width, n.height); c = n; cw = n.width; ch = n.height }
  const out = cv(w, h); out.getContext('2d').drawImage(c, 0, 0, out.width, out.height); return out;
}

export async function createKarta(ctx) {
  const { canvas, grid, player, keys } = ctx, route = grid.route, g = canvas.getContext('2d');
  const T0 = performance.now(), tl = {}; const lap = k => tl[k] = Math.round(performance.now() - T0);
  // ---------- assets från miljögrafikern (sprites.json) ----------
  const SJ = await (await fetch(ctx.spritesUrl || 'assets/karta/sprites.json')).json(), SPR = SJ.sprites, VAR = {}, IMG = {};
  for (const [k, s] of Object.entries(SPR)) (VAR[s.kind] ||= []).push(k);
  const GROUND = {}; for (const [k, v] of Object.entries(SJ.ground)) GROUND[GROUND_KEY[k]] = v; GROUND.spang = { src: 'assets/spang.jpg', m: 1.5 };
  await Promise.all([...Object.entries(SPR).map(async ([k, s]) => { IMG[k] = await loadImg(s.src); s.ar = IMG[k].width / IMG[k].height }),
    ...Object.entries(GROUND).map(async ([k, s]) => { IMG['g' + k] = await loadImg(s.src) })]);
  lap('assets');
  const pick = (kind, x, z) => { const v = VAR[kind]; return v && v[Math.floor(hxz(x, z, 3) * v.length)] };

  // ---------- objekt i rutnätet ----------
  let nObj = 0; const hw = grid.spangW / 2;
  // där gubben står vid tornet (grenens sista meter, hela bredden) får inget skymma honom (N2)
  const B1 = grid.paths[1], towerSpots = B1 ? [[B1.L, 0], [B1.L, -LAT], [B1.L, LAT], [B1.L - 1, -LAT], [B1.L - 1, LAT]].map(([s, l]) => B1.pos(s, l)) : [];
  const add = (name, x, z, k = 1) => { const sp = SPR[name]; if (!sp) return false; const h = sp.h * k, o = { name, x, z, h, w: h * sp.ar, flip: hxz(x, z, 5) < .5 };
    if (towerSpots.some(p => covers(o, sp.fx, p)) || !grid.addObj(o)) return false; nObj++; return true };
  // 1) samma växter som jaktläget (N14)
  for (const it of ctx.trees) { const kind = KIND_OF[it.name]; if (!kind) continue; add(pick(kind, it.x, it.z), it.x, it.z, Math.min(1.2, Math.max(.85, (it.s || 1.3) / 1.35))) }
  lap('trees3d');
  // 2) ponytail: kartan fyller på till N1-täthet (kronor kant i kant) – bara på kartan, deterministiskt per plats
  const free = (x, z, r) => !grid.anyObj(x - r, z - r, x + r, z + r, o => SPR[o.name]?.blocks && (o.x - x) ** 2 + (o.z - z) ** 2 < r * r);
  const B = 10; // hoppa över hela 10 m-block långt från spången (snabb laddning)
  for (let bx = grid.x0; bx < grid.x0 + grid.w; bx += B) for (let bz = grid.z0; bz < grid.z0 + grid.h; bz += B) {
  if (grid.route.nearest(bx + B / 2, bz + B / 2).d > 34 + B) continue;
  for (let x = bx + .625; x < bx + B; x += 1.25) for (let z = bz + .625; z < bz + B; z += 1.25) {
    const h0 = hxz(x, z), px = x + (hxz(x, z, 1) - .5) * 1.1, pz = z + (hxz(x, z, 2) - .5) * 1.1, n = grid.route.nearest(px, pz);
    if (n.d < hw + .6 || n.d > 34 || grid.walkable(px, pz)) continue;
    const gt = grid.groundAt(px, pz), r = hxz(x, z, 4);
    if (gt === GT.SKOG) {
      if (n.d > 2 && r < .8 && free(px, pz, 1.5)) { const t = hxz(x, z, 6); add(pick(t < .34 ? 'al' : t < .58 ? 'bjork' : t < .76 ? 'salg' : t < .9 ? 'gran' : 'tall', px, pz), px, pz, .85 + hxz(x, z, 7) * .3) }
      else if (r < .95 && free(px, pz, .95)) add(pick(h0 < .7 ? (h0 < .35 ? 'vide' : 'hagg') : 'starrtuva', px, pz), px, pz, .7 + h0 * .5);
      else if (r > .985) add(pick(h0 < .6 ? 'stubbe' : 'sten', px, pz), px, pz);
    } else if (gt === GT.VASS) {
      const wet = grid.fieldAt(GT.VATTEN, px, pz);
      if (r < .62) add(pick(wet > .15 ? (h0 < .5 ? 'vass' : 'kaveldun') : (h0 < .6 ? 'starrtuva' : h0 < .8 ? 'vass' : 'kaveldun'), px, pz), px, pz, .8 + h0 * .4);
      else if (r < .66 && wet < .1 && free(px, pz, 1.6)) add(pick(h0 < .5 ? 'vide' : 'al', px, pz), px, pz, .8);
    } else if (gt === GT.ANG) { if (r < .18) add(pick(h0 < .5 ? 'starrtuva' : 'vide', px, pz), px, pz, .8) }
    else if (gt === GT.VATTEN && grid.fieldAt(GT.VASS, px, pz) > .25 && r < .35) add(pick(h0 < .5 ? 'vass' : 'kaveldun', px, pz), px, pz, .9);
  } }
  lap('fill');
  // 3) byggnader och skyltar
  const towerFoot = { x: ctx.D.tower[0], z: ctx.D.tower[1] };
  grid.addObj({ name: 'fageltorn_1', x: towerFoot.x, z: towerFoot.z, h: TOWER_H, w: TOWER_H * SPR.fageltorn_1.ar, flip: false, keep: true, zs: towerFoot.z - 1 });
  const hp = placeHide(route);
  grid.addObj({ name: 'gomsle_1', x: hp.x, z: hp.z, h: HIDE_H, w: HIDE_H * SPR.gomsle_1.ar, flip: false, keep: true });
  grid.addObj({ name: 'skylt_p_1', x: ctx.D.parking[0] + 1.6, z: ctx.D.parking[1] + 1.2, h: .95, w: .95 * SPR.skylt_p_1.ar });
  { const p = route.pos(6, 0), n = route.tangent(6); add('skylt_info_1', p.x + n.nx * 1.9, p.z + n.nz * 1.9) }
  { const p = route.pos(grid.paths[1] ? ctx.J : route.L - 30, 0), n = route.tangent(ctx.J || 0); add('skylt_vag_1', p.x - n.nx * 1.6, p.z - n.nz * 1.6) }
  const net = { paths: grid.paths, J: ctx.J || 0 }, BR = ctx.D.bridge.map(p => route.nearest(p[0], p[1]).s).sort((a, b) => a - b);

  // ---------- lågupplöst mark (1 px/m) under rutorna: inga platta rutor vid zoom/förhandsritning ----------
  const avg = k => { const c = cv(1, 1), x = c.getContext('2d'); x.drawImage(IMG['g' + k], 0, 0, 1, 1); return x.getImageData(0, 0, 1, 1).data };
  const low = cv(grid.w, grid.h), lg = low.getContext('2d'), lid = lg.createImageData(grid.w, grid.h), COL = [avg(GT.SKOG), avg(GT.ANG), avg(GT.VASS), avg(GT.VATTEN)], SP = [150, 128, 100];
  for (let i = 0, d = lid.data; i < grid.w * grid.h; i++) { const c = grid.flags[i] & 1 ? SP : COL[grid.ground[i]], o = i * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255 }
  lg.putImageData(lid, 0, 0); lap('low');

  // ---------- markrutor ----------
  const texC = new Map(), RS = [16, 24, 32, 48, 64, 96], resFor = q => RS.find(v => v >= q * .85) || 96; // q = skärm-px per meter
  // markens texturer skalas per upplösning första gången (15–45 ms). Görs i förväg, en per bildruta när tiden räcker, så zoom inte hackar.
  const texKeys = r => [...Object.keys(GROUND).map(k => k + '|' + r), GT.SKOG + '|' + r * 1.37];
  const texQ = [], warm = k => { if (!k) return; const [a, b] = k.split('|'); texAt(a, +b) };
  function texAt(k, r) { const key = k + '|' + r; let c = texC.get(key); if (!c) { const px = Math.round(GROUND[k].m * r); texC.set(key, c = scaled(IMG['g' + k], px, px)) } return c }
  const tiles = new Map(); const tmp = cv(TS * 96, TS * 96), tg2 = tmp.getContext('2d'), small = cv(TS * MR + 1, TS * MR + 1), sg = small.getContext('2d');
  const sid = sg.createImageData(small.width, small.height);
  function pattern(c2, k, r, X, Z, rot = 0, sc = 1) {
    const p = c2.createPattern(texAt(k, r * sc), 'repeat'); const m = new DOMMatrix().translateSelf(-X * r, -Z * r); if (rot) m.rotateSelf(rot); p.setTransform(m); return p;
  }
  function layer(gt, S, r, X, Z, k, alpha, rot, sc) {
    const n = TS * MR + 1, d = sid.data; let mn = 255, mx = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = Math.round(255 * alpha(X + i / MR, Z + j / MR)), o = (j * n + i) * 4; d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = a; if (a < mn) mn = a; if (a > mx) mx = a }
    if (mx === 0) return;
    if (mn === 255) { gt.fillStyle = pattern(gt, k, r, X, Z, rot, sc); gt.fillRect(0, 0, S, S); return }
    sg.putImageData(sid, 0, 0);
    tg2.globalCompositeOperation = 'copy'; tg2.imageSmoothingEnabled = true; const q = r / MR;
    tg2.drawImage(small, -q / 2, -q / 2, n * q, n * q);
    tg2.globalCompositeOperation = 'source-in'; tg2.fillStyle = pattern(tg2, k, r, X, Z, rot, sc); tg2.fillRect(0, 0, S, S);
    tg2.globalCompositeOperation = 'source-over'; gt.drawImage(tmp, 0, 0, S, S, 0, 0, S, S);
  }
  const wob = (x, z) => 0.7 * noise(x * .45, z * .45) + 0.3 * noise(x * 1.1 + 9, z * 1.1);
  // finns marktypen alls i rutan (+3 m)? Annars hoppas lagret över – de flesta rutor är bara skog
  const has = (t, X, Z) => { for (let z = Z - 3; z <= Z + TS + 3; z += 1) for (let x = X - 3; x <= X + TS + 3; x += 1) if (grid.fieldAt(t, x, z) > .05) return true; return false };
  const segsIn = (P, X, Z) => { const out = []; for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k]; if (Math.max(a[0], b[0]) < X - 3 || Math.min(a[0], b[0]) > X + TS + 3 || Math.max(a[1], b[1]) < Z - 3 || Math.min(a[1], b[1]) > Z + TS + 3) continue; out.push(k) } return out };
  function genTile(tx, tz, r) {
    const S = TS * r, c = cv(S, S), gt = c.getContext('2d'), X = tx * TS, Z = tz * TS;
    gt.fillStyle = pattern(gt, GT.SKOG, r, X, Z); gt.fillRect(0, 0, S, S);
    // ingen synlig upprepning: samma mark vriden/omskalad + ängsfläckar, styrt av lågfrekvent brus
    layer(gt, S, r, X, Z, GT.SKOG, (x, z) => sm(.45, .75, noise(x / 6.3 + 17, z / 6.3)), 63, 1.37);
    const ang = has(GT.ANG, X, Z);
    layer(gt, S, r, X, Z, GT.ANG, (x, z) => Math.max(ang ? sm(.4, .6, grid.fieldAt(GT.ANG, x, z) + (wob(x, z) - .5) * .35) : 0, .6 * sm(.8, .86, noise(x / 5 + 40, z / 5))), 0, 1);
    const P = route.pts, segs = segsIn(P, X, Z);
    if (segs.length) layer(gt, S, r, X, Z, 'sten', (x, z) => sm(.55, .75, noise(x / 2.2 + 3, z / 2.2)) * sm(hw + 1.6, hw + .3, grid.route.nearest(x, z).d), 0, 1); // upptrampat vid spången
    if (has(GT.VASS, X, Z)) layer(gt, S, r, X, Z, GT.VASS, (x, z) => sm(.38, .62, grid.fieldAt(GT.VASS, x, z) + (wob(x, z) - .5) * .4), 0, 1);
    if (has(GT.VATTEN, X, Z)) layer(gt, S, r, X, Z, GT.VATTEN, (x, z) => sm(.42, .58, grid.fieldAt(GT.VATTEN, x, z) + (wob(x + 50, z) - .5) * .3), 0, 1);
    // spång och gren: skugga, plankor tvärs gångriktningen, kantbalk med synlig sida, stolpar, räcke på hängbron
    const e = hw * .7;
    for (const [pi, Pp] of grid.paths.map((R, i) => [i, R.pts])) {
      const sg2 = segsIn(Pp, X, Z), cum = grid.paths[pi].cum;
      const seg = (k, fn) => { const a = Pp[k - 1], b = Pp[k], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]); gt.save(); gt.translate((a[0] - X) * r, (a[1] - Z) * r); gt.rotate(ang); fn(len, ang); gt.restore() };
      gt.fillStyle = 'rgba(18,28,12,.42)'; for (const k of sg2) { gt.save(); gt.translate(.18 * r, .36 * r); seg(k, len => gt.fillRect(-e * r, -hw * r, (len + 2 * e) * r, 2 * hw * r)); gt.restore() }
      for (const k of sg2) seg(k, (len, ang) => { // per bit, så att nästa bit täcker föregåendes överhäng i hörnen
        const south = Math.cos(ang) >= 0 ? 1 : -1; // vilken kant som vetter mot kameran (nedåt på skärmen)
        gt.fillStyle = '#5c4430'; gt.fillRect(-e * r, (south > 0 ? hw - .02 : -hw - .16) * r, (len + 2 * e) * r, .18 * r); // balkens sida
        const p = gt.createPattern(texAt('spang', r), 'repeat'); p.setTransform(new DOMMatrix().translateSelf(-cum[k - 1] * r, -hw * r)); gt.fillStyle = p; gt.fillRect(-e * r, -hw * r, (len + 2 * e) * r, 2 * hw * r);
        gt.fillStyle = 'rgba(70,50,30,.55)'; for (const y of [-hw, hw - .1]) gt.fillRect(-e * r, y * r, (len + 2 * e) * r, .1 * r);        // kantbalkar
        gt.strokeStyle = '#3d2c1e'; gt.lineWidth = .05 * r; gt.strokeRect(-e * r, -hw * r, (len + 2 * e) * r, 2 * hw * r);
        gt.fillStyle = '#4a3523'; for (let s = Math.ceil(cum[k - 1] / 2.4) * 2.4; s < cum[k]; s += 2.4) for (const y of [-hw - .06, hw - .08]) gt.fillRect((s - cum[k - 1] - .07) * r, y * r, .14 * r, .14 * r); // stolpar
      });
      if (pi === 0) for (const k of sg2) { const s0 = cum[k - 1], s1 = cum[k], a = Math.max(s0, BR[0] - 2), b = Math.min(s1, BR[1] + 2); if (a >= b) continue;
        seg(k, () => { for (const y of [-hw - .1, hw - .02]) { gt.fillStyle = '#a07c55'; gt.fillRect((a - s0) * r, y * r, (b - a) * r, .12 * r); gt.fillStyle = '#3d2c1e'; for (let s = a; s <= b; s += 1.5) gt.fillRect((s - s0 - .08) * r, (y - .05) * r, .2 * r, .22 * r) } }) }
    }
    // objektens skuggor bakas in i marken
    gt.fillStyle = 'rgba(20,36,14,.28)';
    for (const o of grid.objsIn(X - 5, Z - 5, X + TS + 5, Z + TS + 5, [])) { if (o.h < .9) continue; const rx = Math.min(o.w, 3.5) * .36 * r; gt.beginPath(); gt.ellipse((o.x - X + .12 * Math.min(o.h, 5)) * r, (o.z - Z + .1) * r, rx, rx * .55, 0, 0, 7); gt.fill() }
    return c;
  }

  // ---------- sprites: nedskalade EN gång (per skärmbredd) till en cache ----------
  const sprC = new Map(); let sprScale = 0, sprWarm = [], warmAtlas = null;
  function buildSprites(scale) { sprScale = scale; sprC.clear(); for (const [k, img] of Object.entries(IMG)) { if (k[0] === 'g' && GROUND[k.slice(1)]) continue; sprC.set(k, scaled(img, img.width * Math.min(1, scale), img.height * Math.min(1, scale))) } sprWarm = [...sprC.values()] } // alltid en kopia: avkodas och laddas upp här, inte första gången den syns (gav 30–60 ms ryck)

  // ---------- gubbens atlas (gubbe.json): rader fram/höger/bak × 6 gång + 2 stå ----------
  const GJ = await (await fetch('assets/gubbe/gubbe.json')).json();

  // ---------- tillstånd ----------
  const dprMax = Math.min(devicePixelRatio || 1, 2), dprMin = Math.min(1.5, dprMax), dq = { dpr: dprMax, bad: 0, good: 0 }; let fpsAcc = 0, fpsN = 0;
  const zs = { w: VIEW_W, raw: VIEW_W }; let cam = null, lead = { x: 0, z: 0 }, facing = 'front', phase = 0, idleT = 0, stickV = { x: 0, y: 0 };
  const st = { p: 0, s: player.s, lat: player.lat, vs: 0, vl: 0, goal: null, speed: 0 };
  let first = true; const stats = { load: tl, fps: 0, objs: 0, drawn: 0, cells: nObj, genMs: 0, tileCount: 0 };
  let W = 0, H = 0, ppm = 1, cx = 0, cy = 0, dpr = dprMax;
  const sx = x => cx + (x - cam.x) * ppm, sy = z => cy + (z - cam.z) * ppm * YS;

  // ---------- inmatning: styrspak (dra), tryck = gå dit, nyp/scroll = zoom ----------
  const pts = new Map(); let down = null, stickOn = false, pinch = null;
  const stick = ctx.stick, knob = ctx.knob;
  const stopStick = () => { stickOn = false; stick.hidden = true; stickV = { x: 0, y: 0 } };
  canvas.addEventListener('pointerdown', e => {
    try { canvas.setPointerCapture(e.pointerId) } catch (_) { }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const a = [...pts.values()]; pinch = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), w: zs.w }; stopStick(); down = null; return }
    if (pts.size === 1) down = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
  });
  canvas.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size >= 2) { const a = [...pts.values()]; zoom(pinch.w * pinch.d / Math.max(1, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y))); return }
    if (!down || e.pointerId !== down.id) return;
    let dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (!stickOn && Math.hypot(dx, dy) > 10) { stickOn = true; stick.hidden = false; stick.style.left = down.x + 'px'; stick.style.top = down.y + 'px'; st.goal = null }
    if (stickOn) { const l = Math.hypot(dx, dy), mx = 55; if (l > mx) { dx *= mx / l; dy *= mx / l } knob.style.transform = `translate(${dx}px,${dy}px)`; stickV = { x: dx / mx, y: dy / mx } }
  });
  const up = e => {
    pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
    if (down && e.pointerId === down.id) {
      if (!stickOn && performance.now() - down.t < 350 && e.type === 'pointerup') tapAt(e.clientX, e.clientY);
      stopStick(); knob.style.transform = ''; down = null;
    }
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(wheelRaw(zs, e.deltaY)) }, { passive: false });
  function zoom(w) { // zooma in förbi 7 m → in i skogen, ut förbi 20 m → översiktskartan (B25)
    const go = zoomTo(zs, w); if (!go) return;
    zs.w = zs.raw = VIEW_W; pinch = null; go === 'in' ? ctx.onZoomIn() : ctx.onZoomOut();
  }
  function tapAt(px, py) {
    if (!cam) return; const x = cam.x + (px - cx) / ppm, z = cam.z + (py - cy) / (ppm * YS);
    let best = null; net.paths.forEach((R, p) => { const n = R.nearest(x, z); if (!best || n.d < best.d) best = { p, s: n.s, d: n.d } });
    if (grid.walkable(x, z) || best.d < 1.8) walkTo(best.s, best.p); else ctx.say('Tryck på spången – det är förbjudet att lämna lederna i reservatet.', 2500);
  }
  function walkTo(s, p = 0) { const R = net.paths[p]; s = Math.min(R.L, Math.max(0, s)); const far = Math.abs((p ? net.J : s) - (st.p ? net.J : st.s)); st.goal = { p, s, v: far > 40 ? 6 : VMAX } }

  // ---------- rita ----------
  function drawObj(o) {
    const sp = SPR[o.name], h = o.h * ppm, w = h * sp.ar, x = sx(o.x), y = sy(o.z); if (x + w < 0 || x - w > W || y - h > H || y < 0) return;
    const img = sprC.get(o.name) || IMG[o.name]; stats.drawn++;
    if (o.flip) { g.setTransform(-dpr, 0, 0, dpr, x * dpr, y * dpr); g.drawImage(img, -sp.fx * w, -sp.fy * h, w, h); g.setTransform(dpr, 0, 0, dpr, 0, 0) }
    else g.drawImage(img, x - sp.fx * w, y - sp.fy * h, w, h);
  }
  function drawPlayer(o) {
    const A = ctx.avatar().atlas; if (!A) return;
    const moving = st.speed > .15, row = facing === 'front' ? 'fram' : facing === 'back' ? 'bak' : 'hoger';
    const fr = moving ? GJ.walk[Math.floor(phase * 6) % 6] : GJ.idle[Math.floor(idleT / .6) % 2];
    const img = A[row][fr], k = ppm / ATLAS_PPM, s = GJ.size * k, x = sx(o.x), y = sy(o.z);
    g.setTransform((facing === 'left' ? -1 : 1) * dpr, 0, 0, dpr, x * dpr, y * dpr); g.drawImage(img, -GJ.foot[0] * k, -GJ.foot[1] * k, s, s); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const rcCache = {};
  function frame(dt, t) {
    const F0 = performance.now();
    // dynamisk upplösning (N16) med hysteres
    fpsAcc += dt; fpsN++; if (fpsAcc > .5) { stats.fps = fpsN / fpsAcc; nextDpr(dq, stats.fps, fpsAcc, dprMin, dprMax); fpsAcc = 0; fpsN = 0 }
    dpr = dq.dpr; W = innerWidth; H = innerHeight; const bw = Math.round(W * dpr), bh = Math.round(H * dpr); if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh }
    ppm = W / zs.w; cx = W / 2; cy = H * .42;
    const want = Math.min(1, (W / ZMIN) * dprMax * 1.1 / SRC_PPM); if (Math.abs(want - sprScale) > .05 || !sprC.size) buildSprites(want); // bara vid ny skärmbredd

    // gång
    let ix = stickV.x, iy = stickV.y;
    if (keys.a || keys.arrowleft) ix -= 1; if (keys.d || keys.arrowright) ix += 1; if (keys.w || keys.arrowup) iy -= 1; if (keys.s || keys.arrowdown) iy += 1;
    const l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l }
    const tg = stepPlayer(st, { x: ix, y: iy }, dt, net);
    if (st.p === 0) { player.s = st.s; player.lat = st.lat } else { player.s = net.J; player.lat = 0 }
    player.speed = st.speed; player.running = false; player.goal = st.goal;
    const vx = st.vs * tg.tx + st.vl * tg.nx, vz = (st.vs * tg.tz + st.vl * tg.nz) * YS;
    if (Math.hypot(vx, vz) > .2) facing = Math.abs(vx) > Math.abs(vz) * 1.15 ? (vx < 0 ? 'left' : 'right') : (vz > 0 ? 'front' : 'back');
    const step0 = Math.floor(phase * 2); phase += st.speed * dt / CYCLE_M; if (Math.floor(phase * 2) !== step0 && st.speed > .15) ctx.onStep?.(); // TODO F3: plankljud vid fotisättning
    if (st.speed < .15) { phase = 0; idleT += dt } else idleT = 0;

    // kamera: låst på gubben + lätt framförhållning i gångriktningen
    const p = net.paths[st.p].pos(st.s, st.lat);
    lead.x += (vx * .45 - lead.x) * Math.min(1, dt * 3); lead.z += (vz / YS * .45 - lead.z) * Math.min(1, dt * 3);
    cam = { x: p.x + lead.x, z: p.z + lead.z };

    // mark: lågupplöst bas, sedan färdiga rutor ovanpå; högst 1 ny ruta per bildruta (synliga först, sedan ringen runt om)
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true;
    const r = resFor(ppm * dpr), ready = texKeys(r).every(k => texC.has(k));
    if (first) { const rs = new Set(); for (let w = ZMIN; w <= ZMAX; w += .5) for (const d of [dprMax, dprMin]) rs.add(resFor(W / w * d)); for (const q of rs) texQ.push(...texKeys(q)) // alla nåbara upplösningar 7–20 m
      texKeys(r).forEach(warm) }
    const xa = cam.x - cx / ppm, xb = cam.x + (W - cx) / ppm, za = cam.z - cy / (ppm * YS), zb = cam.z + (H - cy) / (ppm * YS);
    g.fillStyle = '#4f6a35'; g.fillRect(0, 0, bw, bh);
    // första nedskalade ritningen av varje bild är dyr (~20–30 ms sammanlagt vid första utzoomningen): görs i förväg, en bild per bildruta, under marken
    { const A = ctx.avatar().atlas; if (A && A !== warmAtlas) { warmAtlas = A; for (const row of Object.values(A)) sprWarm.push(...row) } }
    if (sprWarm.length && performance.now() - F0 < 5) { const im = sprWarm.pop(); g.drawImage(im, 0, 0, im.width * .6, im.height * .6) }
    { // källrektangeln klipps själv (äldre Safari ritar inget om den går utanför bilden)
      const u0 = Math.max(0, xa - grid.x0), v0 = Math.max(0, za - grid.z0), u1 = Math.min(grid.w, xb - grid.x0), v1 = Math.min(grid.h, zb - grid.z0), kx = bw / (xb - xa), kz = bh / (zb - za);
      if (u1 > u0 && v1 > v0) g.drawImage(low, u0, v0, u1 - u0, v1 - v0, (u0 + grid.x0 - xa) * kx, (v0 + grid.z0 - za) * kz, (u1 - u0) * kx, (v1 - v0) * kz);
    }
    const i0 = Math.floor(xa / TS), i1 = Math.floor(xb / TS), j0 = Math.floor(za / TS), j1 = Math.floor(zb / TS);
    let budget = first ? 99 : 1;
    stats.frameGen = 0; const gen = (i, j, key) => { const a = performance.now(), c = genTile(i, j, r); tiles.set(key, c); const d = performance.now() - a; stats.frameGen += d; stats.genMs = Math.max(stats.genMs * .95, d); return c };
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const key = i + ',' + j + ',' + r; let c = tiles.get(key); if (!c && (ready || first) && budget-- > 0) c = gen(i, j, key);
      if (!c) for (const rr of [96, 64, 48, 32, 24, 16]) if ((c = tiles.get(i + ',' + j + ',' + rr))) break; // annan upplösning under zoom
      if (!c) continue;
      const X0 = Math.round(sx(i * TS) * dpr), X1 = Math.round(sx((i + 1) * TS) * dpr), Y0 = Math.round(sy(j * TS) * dpr), Y1 = Math.round(sy((j + 1) * TS) * dpr);
      g.drawImage(c, X0, Y0, X1 - X0, Y1 - Y0);
    }
    // ≤ ~100 MB rutor (768 px-rutor vid 96 px/m är 2,4 MB st); ringen krymper till 1 när den annars inte ryms
    const S = TS * r, cap = Math.min(90, Math.max(30, Math.floor(1e8 / (S * S * 4)))), ring = (i1 - i0 + 5) * (j1 - j0 + 5) <= cap * .7 ? 2 : 1;
    if (budget > 0 && ready && performance.now() - F0 < 4) { // förrita ringen runt synfältet, närmast gångriktningen först
      const ci = (i0 + i1) / 2 + Math.sign(vx) * 1.5, cj = (j0 + j1) / 2 + Math.sign(vz) * 1.5; let bk = null, bd = 1e9;
      for (let j = j0 - ring; j <= j1 + ring; j++) for (let i = i0 - ring; i <= i1 + ring; i++) { const key = i + ',' + j + ',' + r; if (tiles.has(key)) continue; const d = Math.hypot(i - ci, j - cj); if (d < bd) { bd = d; bk = [i, j, key] } }
      if (bk) gen(...bk);
    }
    if (tiles.size > cap) { const ks = [...tiles.keys()].map(k => { const [i, j, rr] = k.split(',').map(Number); return [k, (rr !== r ? 1e6 : 0) + Math.hypot(i - (i0 + i1) / 2, j - (j0 + j1) / 2)] }).sort((a, b) => b[1] - a[1]); for (const [k] of ks.slice(0, tiles.size - Math.round(cap * .78))) tiles.delete(k) }
    stats.tileCount = tiles.size;
    // den upplösning som syns nu går först (en textur per bildruta även om tiden är slut, annars fastnar den); resten bara när tid finns över
    if (!ready) warm(texKeys(r).find(k => !texC.has(k)));
    else { while (texQ.length && texC.has(texQ[0])) texQ.shift(); if (texQ.length && performance.now() - F0 < 5) warm(texQ.shift()) }
    stats.texQ = texQ.length;

    // objekt + gubbe, Y-sorterade
    g.setTransform(dpr, 0, 0, dpr, 0, 0); first = false; stats.drawn = 0;
    g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(sx(p.x), sy(p.z), .26 * ppm, .1 * ppm, 0, 0, 7); g.fill();
    const list = grid.objsIn(xa - 4, za - 1, xb + 4, zb + 10, []); stats.objs = list.length;
    list.push({ x: p.x, z: p.z, player: true });
    for (const o of ysort(list)) o.player ? drawPlayer(o) : drawObj(o);

    // fågeltecken (N10): småfåglar som ♪, örn som liten figur
    g.textAlign = 'center'; g.font = `800 ${Math.round(Math.max(16, .55 * ppm))}px "Baloo 2",sans-serif`;
    for (const b of ctx.birds()) {
      if (!b.g.visible) continue; const soar = b.sp.style === 'soar'; if (!soar && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) > 45) continue;
      const x = sx(b.pos.x), y = sy(b.pos.z) - Math.min(b.pos.y, 6) * ppm; if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
      g.fillStyle = rcCache[b.sp.rc] ||= getComputedStyle(document.documentElement).getPropertyValue(b.sp.rc).trim() || '#fff';
      g.strokeStyle = 'rgba(42,34,53,.8)'; g.lineWidth = 3; const yy = y - 4 + Math.sin(t * 3 + b.slot) * 3, ch = soar ? '🦅' : '♪';
      g.strokeText(ch, x, yy); g.fillText(ch, x, yy);
    }
    // skalstock: största av 1/2/5/10/20 m som ryms på ≤120 px
    const m = [20, 10, 5, 2, 1].find(v => v * ppm <= 120) || 1, bx = 12, by = H * .56;
    g.fillStyle = 'rgba(255,253,246,.9)'; g.fillRect(bx, by, Math.max(m * ppm, 34) + 12, 24); g.fillStyle = '#2a2235'; g.fillRect(bx + 6, by + 16, m * ppm, 3);
    g.font = '700 11px Nunito,sans-serif'; g.textAlign = 'left'; g.fillText(m + ' m', bx + 6, by + 12);
  }

  return {
    frame, walkTo, stats, net, grid, sprites: SPR, get dpr() { return dpr }, get viewW() { return zs.w }, set viewW(v) { zs.w = zs.raw = Math.min(ZMAX, Math.max(ZMIN, v)) },
    get atTower() { return st.p === 1 && st.s > net.paths[1].L - 1 }, get state() { return st },
    reset(w = VIEW_W) { st.p = 0; st.s = player.s; st.lat = player.lat; st.vs = st.vl = 0; st.goal = null; lead = { x: 0, z: 0 }; zs.w = zs.raw = w; stopStick() },
    screenOf(x, z) { return cam ? [sx(x), sy(z)] : null },
  };
}
