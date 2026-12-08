// Pappersdioramat (N17): världens plantering. Ren logik utan WebGL – kartkameran och jaktkameran läser samma lista.
// Deterministisk per plats (fast frö + gitterhash), så en bit av leden ger samma växter oavsett i vilken ordning bitarna byggs.
import { T as GT } from './rutnat.js';

export const SEED = 1317;
export const CHUNK = 50;                    // m av ledens längd per bit (bitar byggs och ritas runt gubben → hela leden skalar)
export const REACH = 36;                    // plantering så här långt från spången (m); bortom det tar dimman vid
export const SMAK = { s0: 600, s1: 750 };   // smakprovet: ~150 m av avsnitt 4, spången genom den gamla lövskogen
export const CLEAR = { trad: 2.0, sma: 0.45 }; // fritt mellan spångens kant och en fotpunkt (m)
export const DECK = 0.3, EYE = 1.6;         // spångens höjd över marken och ögonhöjd över spången (m)
const GT_ = 2.4, GS_ = 1.6;                 // gitter för träd respektive undervegetation (m)

// Hängbron över Rinneln (OSM bridge=yes, ~81 m): däcket lyfts av landfästena och hänger i en båge mellan pylonerna.
// R.bridge = [s0, s1] (rutnat.js). u = 0..1 över spannet; gungningen (sw, m) är störst mitt på (första egenmoden).
export const BRIDGE = { LIFT: 0.7, SAG: 0.45, RAMP: 12 };   // m: lyft vid landfästena, båge mitt på, ramplängd (≤ 1:10, tillgänglighetsanpassad)
export const bridgeU = (R, s) => { const b = R.bridge; return b ? (s - b[0]) / (b[1] - b[0]) : -1 };
export function deckAt(R, s, sw = 0) {
  const b = R.bridge; if (!b || s < b[0] - BRIDGE.RAMP - 1 || s > b[1] + BRIDGE.RAMP + 1) return DECK;
  const u = bridgeU(R, s), lift = BRIDGE.LIFT * sm((s - b[0] + BRIDGE.RAMP) / BRIDGE.RAMP) * sm((b[1] + BRIDGE.RAMP - s) / BRIDGE.RAMP);
  const m = u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0;
  return DECK + lift - BRIDGE.SAG * m + sw * m;
}

const sm = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x) };
export function hash(i, j, k = 0) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k + 1, 2246822519) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }

// Zonmask längs leden: björk dominerar, gran och tall är inslag, al/sälg/hägg/rönn ökar mot gömslet (ledens slut).
export function mix(s, L) {
  const g = sm((s / L - .5) / .5);
  return { bjork: .58 - .30 * g, gran: .12 - .04 * g, tall: .09 - .05 * g, al: .06 + .14 * g, salg: .06 + .10 * g, hagg: .05 + .08 * g, ronn: .04 + .07 * g };
}
const pick = (w, r) => { let x = r; for (const k in w) if ((x -= w[k]) < 0) return k; return 'bjork' };

// En bit av leden: alla växter vars närmaste punkt på leden ligger i [ci·CHUNK, (ci+1)·CHUNK). Sorterad närmast spången först.
// Byggs i skivor: p = plantBegin(grid, ci); p.slice(rader) → true när p.out är klar. Ett helt gitter i en bildruta kostade 13 ms.
export function plantBegin(grid, ci, seed = SEED) {
  const R = grid.route, sa = ci * CHUNK, sb = Math.min(R.L, sa + CHUNK), hw = grid.spangW / 2, out = [];
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let s = sa; ; s = Math.min(sb, s + 5)) { const p = R.at(s); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); if (s >= sb) break }
  const last = sb >= R.L;
  // ponytail: en hash-closure och ett nearest-objekt per BIT, inte per gittercell – 8 000 av varje per bit blev GC-ryck
  let hi = 0, hj = 0, hb = 0; const h = k => hash(hi, hj, hb + k), n = { s: 0, d: 0 };
  const add = (art, x, z, k, tree) => out.push({ art, x, z, k, flip: h(8) < .5 ? -1 : 1, v: h(9), sh: h(10), s: n.s, d: n.d, tree });
  // träd: tätt runt leden (kartan: marken ska bara skymta mellan kronorna), något glesare närmast spången (sikt in i skogen) och
  // utglesat bortom ~20 m där dimman tar över i jaktläget. Aldrig med foten på eller intill spången.
  const trad = (x, z, gt) => {
    if (n.d < hw + CLEAR.trad || grid.walkable(x, z)) return;
    if (gt === GT.SKOG) { if (h(3) < (n.d < hw + 4 ? .7 : .9 - .45 * sm((n.d - 20) / 14))) add(pick(mix(n.s, R.L), h(4)), x, z, .8 + h(5) * .35, true) }
    else if (gt === GT.VASS && h(3) < .1 && grid.fieldAt(GT.VATTEN, x, z) < .1) add(h(4) < .6 ? 'al' : 'salg', x, z, .7 + h(5) * .25, true);
  };
  // undervegetation: buskar, sten, vass
  const sma = (x, z, gt) => {
    if (n.d < hw + CLEAR.sma || grid.walkable(x, z)) return;
    const r = h(3);
    if (gt === GT.SKOG) { if (r < .42) add('buske', x, z, .7 + h(5) * .6, false); else if (r < .48) add('sten', x, z, .7 + h(5) * .6, false) }
    else if (gt === GT.VASS) { if (r < .5) add('vass', x, z, .8 + h(5) * .4, false); else if (r < .58) add('buske', x, z, .8 + h(5) * .4, false) }
    else if (gt === GT.ANG) { if (r < .12) add('buske', x, z, .7 + h(5) * .4, false) }
    else if (gt === GT.VATTEN && r < .35 && grid.fieldAt(GT.VASS, x, z) > .25) add('vass', x, z, .8 + h(5) * .4, false);
  };
  const LAT = [[GT_, 0, trad], [GS_, 100, sma]];
  let ph = 0, i = null;
  // En skiva: högst `rows` gitterrader (x-index) av det pågående gittret, i oförändrad ordning.
  function slice(rows = 1e9) {
    if (ph >= LAT.length) return true;                 // redan klar: fler anrop är harmlösa
    const [G, K, fn] = LAT[ph], i1 = Math.ceil((x1 + REACH) / G), j0 = Math.floor((z0 - REACH) / G), j1 = Math.ceil((z1 + REACH) / G);
    if (i === null) i = Math.floor((x0 - REACH) / G);
    for (const end = Math.min(i1, i + rows - 1); i <= end; i++) for (hj = j0; hj <= j1; hj++) {
      hi = i; hb = seed + K;
      const x = (i + .5 + (h(1) - .5) * .8) * G, z = (hj + .5 + (h(2) - .5) * .8) * G;
      R.nearest(x, z, n);
      if (n.d > REACH || n.s < sa || (n.s >= sb && !last)) continue;
      fn(x, z, grid.groundAt(x, z));
    }
    if (i <= i1) return false;
    if (++ph < LAT.length) { i = null; return false }
    out.sort((a, b) => a.d - b.d || a.x - b.x || a.z - b.z); return true;
  }
  return { ci, out, slice };
}
export function plantChunk(grid, ci, seed = SEED) { const p = plantBegin(grid, ci, seed); while (!p.slice()); return p.out }

export function makeWorld(grid, seed = SEED) {
  const cache = new Map(), R = grid.route, n = Math.ceil(R.L / CHUNK);
  const chunk = ci => { let c = cache.get(ci); if (!c) cache.set(ci, c = plantChunk(grid, ci, seed)); return c };
  // samma bit, men i skivor: begin(ci).slice(rader) → true när biten är klar och cachad (en färdig bit svarar direkt)
  const begin = ci => { const c = cache.get(ci); if (c) return { ci, out: c, slice: () => true };
    const p = plantBegin(grid, ci, seed), s0 = p.slice; p.slice = r => { if (!s0(r)) return false; cache.set(ci, p.out); return true }; return p };
  // bitarna som rör [s-r, s+r]
  const span = (s, r) => { const a = Math.max(0, Math.floor((s - r) / CHUNK)), b = Math.min(n - 1, Math.floor((s + r) / CHUNK)), o = []; for (let i = a; i <= b; i++) o.push(i); return o };
  const near = (s, r, out = []) => { for (const ci of span(s, r)) for (const o of chunk(ci)) if (Math.abs(o.s - s) <= r) out.push(o); return out };
  return { grid, route: R, seed, n, chunk, begin, span, near, drop: ci => cache.delete(ci), get cached() { return cache.size } }; // drop: frigör en bit (den byggs om likadan vid behov)
}
