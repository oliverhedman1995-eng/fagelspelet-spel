// Träd som riktiga träd: stam → huvudgrenar → kvistar → lövknippen (små kort på kvistarna). Grenarnas form följer arten:
// björk med uppåtriktade huvudgrenar som böjer ut och hängande smågrenar, gran med grenvåningar som hänger och vänder upp i spetsen
// och hängande skott, tall med kal stam och platta barrtofsar ytterst på krokiga grenar, al/sälg/hägg med täta, runda kronor.
// lod 0 = full detalj (kvistar, små kort), lod 1 = bara huvudgrenar och färre, större kort, lod 2 = stam och ett fåtal stora klungor (långt bort, i diset).
// Ålder och skick per träd: it.thick (stammens grovlek, gamla träd > 1), it.c0k (hur högt kronan börjar), it.lean [x, z] (lutning per höjdmeter),
// it.dead (0 = levande; annars andel av höjden som står kvar: < .5 högstubbe, upp till 1 torraka utan löv). Små träd får kortare kvistar och mindre lövkort.
import { rng, hash2 } from './trad.js';

export const ART = {
  //        krona börjar, bredd (andel av höjd), stam (radie/höjd), huvudgrenar, vinkel från lodlinjen nere→uppe, hängning, kvistar: längd, riktning, kort: storlek, täthet
  bjork: { c0: .3, wide: .2, rT: .014, mains: 1.6, ang: [1.0, .45], droop: .5, env: u => Math.pow(1 - u, .6) * (.55 + .45 * Math.min(1, u * 3)), twig: [.6, 1.3], hang: 1.25, leaf: .42, step: .17, tw: 'bjork' },
  al:    { c0: .2, wide: .22, rT: .02, mains: 2.6, ang: [1.15, .6], droop: .2, env: u => Math.sin(Math.PI * (.15 + .85 * u)) * (1 - .3 * u), twig: [.5, 1.1], hang: .1, leaf: .7, step: .14, tw: 'spray', dense: 1.6 },
  salg:  { c0: .12, wide: .38, rT: .013, mains: 1.6, ang: [1.0, .55], droop: .15, env: u => Math.sin(Math.PI * (.2 + .8 * u)), twig: [.35, .8], hang: .05, leaf: .58, step: .15, tw: 'spray', stems: 3, dense: 1.6 },
  hagg:  { c0: .1, wide: .4, rT: .016, mains: 1.6, ang: [1.1, .6], droop: .35, env: u => Math.sin(Math.PI * (.2 + .8 * u)), twig: [.35, .8], hang: .3, leaf: .58, step: .15, tw: 'spray', stems: 3, dense: 1.6 },
  gran:  { c0: .06, wide: .2, rT: .018, whorl: [.32, .45], per: [5, 7], ang: [1.85, 1.15], droop: .75, env: u => Math.pow(1 - u, 1.3) * 1.1, twig: [.3, .6], hang: .3, leaf: .5, step: .13, tw: 'gran', core: true, inner: .4 },
  ronn:  { c0: .3, wide: .3, rT: .014, mains: 1.8, ang: [.9, .5], droop: .2, env: u => Math.sin(Math.PI * (.2 + .8 * u)), twig: [.35, .8], hang: .1, leaf: .6, step: .15, tw: 'spray', dense: 1.4 },
  tall:  { c0: .64, wide: .2, rT: .016, mains: 1.3, ang: [1.35, .8], droop: .05, env: u => .75 + .25 * Math.sin(Math.PI * u), twig: [.3, .6], hang: -.3, leaf: .7, step: .14, tw: 'tall', pads: true },
};
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], nrm = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] };
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Gran som på Tuvan (variant A): gles och luftig, stammen syns, grenarna sveper ut och ner med uppåtvänd spets och skotten hänger som gardiner under dem.
function spruce(it, lod) {
  const R = rng(hash2(it.x, it.z, 11)), rr = (a, b) => a + R() * (b - a), h = it.h, x = it.x, z = it.z, dead = it.dead || 0, sk = Math.min(1, .35 + h / 9), pf = it.puff || 1;
  const m = { name: it.name, x, z, h, dead, segs: [], twigs: [], leaves: [], sites: [], roots: [] }, Rm = (it.w || h * .34) / 2 * 1.5;
  const c0 = Math.min(.5, .06 * (it.c0k || 1)) * h, top = h * .985 * (dead || 1), r0 = .018 * h * (it.thick || 1), u0 = Math.max(1, Math.round(6.2832 * r0 / .7));
  m.crown = { c: [x, (c0 + h) / 2, z], r: dead ? [.4, .4, .4] : [Rm * .7, (h - c0) / 2, Rm * .7] }; m.hc0 = c0; m.trunk = { a: [x, 0, z], r0 };
  for (let i = 0; i < 6; i++) m.segs.push({ a: [x, top * i / 6, z], b: [x, top * (i + 1) / 6, z], r: r0 * (dead ? 1 - .8 * dead * i / 6 : 1 - .95 * Math.pow(i / 6, 1.5)), r1: r0 * (dead ? 1 - .8 * dead * (i + 1) / 6 : 1 - .95 * Math.pow((i + 1) / 6, 1.5)), v: top * i / 6 / .9, u: u0, k: 0 });
  for (let y = 1.2; !lod && y < c0 - .2; y += rr(.25, .6)) { const az = R() * 6.283, L = rr(.3, 1); m.twigs.push({ a: [x, y, z], b: [x + Math.cos(az) * L, y - L * rr(.1, .4), z + Math.sin(az) * L], r: .01 }) }
  const step = [1, 1.5, 2.6][lod], sp = [.3, .55, 1][lod] * pf / (it.dens || 1);
  for (let yw = c0 + rr(0, .4); yw < top - .3; yw += rr(.4, .75) * sk * step) { const u = (yw - c0) / (top - c0), n = Math.round(rr(3, 5.4)) - (lod ? 1 : 0), a0 = R() * 6.283;
    for (let i = 0; i < n; i++) { if (R() < .12 || dead && R() < .6) continue; const az = a0 + i * 6.283 / n + rr(-.5, .5), L = (Rm * Math.pow(1 - u, .75) * rr(.4, 1.2) + .2) * (dead ? .4 : 1), sag = (1.5 - u) * rr(.7, 1.4), y = yw + rr(-.3, .3) * sk; // ojämna våningar: grenarna sitter inte i plana skivor
      const cx = Math.cos(az), cz = Math.sin(az), path = t => [x + cx * L * t, y + L * (.12 * t - .55 * sag * t * t + .32 * sag * t * t * t), z + cz * L * t], rB = Math.max(.012, r0 * .2 * Math.pow(L / Rm, .8));
      if (lod < 2) for (let k = 0; k < 3; k++) m.segs.push({ a: path(k / 3), b: path((k + 1) / 3), r: rB * (1 - .3 * k), r1: rB * (1 - .3 * (k + 1)), k: 1 });
      if (!lod && L > 1) { const f = path(.5), g = path(.62); if (f[1] > 1.8) m.sites.push({ type: 'edge', foot: [f[0], f[1] + rB * .6, f[2]], out: [cx, 0, cz], a: f, b: g }) }
      if (dead) continue;
      for (let t = .22 + rr(0, .1); t < 1.02; t += sp / L * rr(.8, 1.2)) { const p = path(Math.min(1, t)), s = rr(.55, .85) * (.55 + .6 * (1 - u)) * sk * (lod ? 1.5 + .4 * lod : 1) * pf * (.6 + .4 * Math.sin(Math.PI * Math.min(1, t)));
        m.leaves.push({ c: [p[0] + rr(-.08, .08), p[1] - s * .3, p[2] + rr(-.08, .08)], s, rot: rr(-.3, .3), tile: Math.floor(R() * 4) }) } } }
  if (!dead) for (let j = 0; j < 4; j++) m.leaves.push({ c: [x + rr(-.08, .08), top - .15 - j * .28 * sk, z + rr(-.08, .08)], s: rr(.35, .5) * sk * (1 + j * .2), rot: rr(-.2, .2), tile: Math.floor(R() * 4) });
  return m;
}

export function grow(it, lod = 0) {
  if (it.name === 'gran' && it.real) return spruce(it, lod);
  const A = ART[it.name], R = rng(hash2(it.x, it.z, 11)), rr = (a, b) => a + R() * (b - a), h = it.h, x = it.x, z = it.z;
  const dead = it.dead || 0, sk = Math.min(1, .35 + h / 9), pf = it.puff || 1; // pf > 1: färre och större lövklungor (målad stil)
  const m = { name: it.name, x, z, h, dead, segs: [], twigs: [], leaves: [], sites: [], roots: [] }, Rm = (it.w || h * A.wide * 2) / 2;
  const c0 = Math.min(.8, A.c0 * (it.c0k || 1)) * h, top = h * (A.whorl ? .985 : .93) * (dead || 1), r0 = A.rT * h * (it.thick || 1);
  m.crown = { c: [x, (c0 + h) / 2, z], r: dead ? [.4, .4, .4] : [Rm, (h - c0) / 2, Rm] }; m.hc0 = c0;
  // stam: lätt slingrande, avsmalnande; flera stammar för buskträd
  const stems = A.stems ? 2 + Math.floor(R() * A.stems) : 1, trunks = [];
  for (let s = 0; s < stems; s++) { const lean = s ? [rr(-.25, .25), 0, rr(-.25, .25)] : [0, 0, 0], hh = s ? top * rr(.75, .95) : top, pts = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6, w = s || A.whorl ? 0 : .06 * h * .1; pts.push([x + lean[0] * hh * t + rr(-w, w) + (s ? rr(-.15, .15) : 0), hh * t, z + lean[2] * hh * t + rr(-w, w) + (s ? rr(-.15, .15) : 0)]) }
    pts[0] = [x + (s ? rr(-.25, .25) : 0), 0, z + (s ? rr(-.25, .25) : 0)];
    const rs = s ? r0 * .65 : r0, rad = i => rs * (dead ? 1 - .8 * dead * i / 6 : 1 - .95 * Math.pow(i / 6, 1.5)), u = Math.max(1, Math.round(6.2832 * rs / .7)); // stammen i ett stycke: delarna möts med samma radie och barken löper vidare
    for (let i = 0, v = 0; i < 6; i++) { m.segs.push({ a: pts[i], b: pts[i + 1], r: rad(i), r1: rad(i + 1), v, u, k: 0 }); v += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]) / .9 } trunks.push(pts) }
  m.trunk = { a: [x, 0, z], r0 };
  // rotben på grova träd: korta, avsmalnande rötter snett ner i marken
  if (r0 > .13) for (let i = 0, n = 4 + Math.floor(R() * 3), a0 = R() * 6.283; i < n; i++) { const a = a0 + i * 6.283 / n + rr(-.3, .3), cx = Math.cos(a), sz = Math.sin(a), k = rr(1.7, 2.4);
    m.segs.push({ a: [x + cx * r0 * .45, r0 * rr(1.1, 1.7), z + sz * r0 * .45], b: [x + cx * r0 * k, -.05, z + sz * r0 * k], r: r0 * rr(.42, .55), k: 0, root: 1 }) }
  // avbruten topp: några flisor som sticker upp
  if (dead && dead < .95) { const t = trunks[0][6], rt = r0 * (1 - .8 * dead); for (let i = 0; i < 4; i++) { const o = [t[0] + rr(-.6, .6) * rt, t[1] - .05, t[2] + rr(-.6, .6) * rt]; m.segs.push({ a: o, b: add(o, [rr(-.05, .05), rr(.15, .5), rr(-.05, .05)]), r: rt * rr(.25, .45), k: 1 }) } }
  const at = (pts, y) => { const t = Math.min(.999, Math.max(0, y / pts[6][1])) * 6, i = Math.floor(t); return lerp3(pts[i], pts[i + 1], t - i) };
  // huvudgrenar
  const mains = [];
  if (A.whorl) { for (let y = c0 + rr(0, .3); y < top - .25; y += rr(...A.whorl) * sk * (lod === 2 ? 2 : 1)) { const n = Math.round(rr(...A.per)), a0 = R() * 6.283; for (let i = 0; i < n; i++) mains.push([y, a0 + i * 6.283 / n + rr(-.3, .3)]) } }
  else { const n = Math.round((h - c0) * A.mains * (lod === 2 ? .45 : lod ? .8 : 1) + 3); for (let i = 0; i < n; i++) mains.push([c0 + (top - c0) * Math.pow((i + rr(.1, .9)) / n, .9), i * 2.39996 + rr(-.3, .3)]) }
  for (const [y, az] of mains) {
    if (dead && (y > top - .2 || R() < .55)) continue; // döda träd: få, korta, kala grenstumpar
    const u = (y - c0) / Math.max(.1, (dead ? h * .95 : top) - c0), L = Math.max(.25, Rm * A.env(Math.min(1, u)) * rr(.8, 1.1)) * (dead ? rr(.2, .55) : 1), th = A.ang[0] + (A.ang[1] - A.ang[0]) * u + rr(-.12, .12);
    const tp = trunks[Math.floor(R() * trunks.length)], o = at(tp, Math.min(y, tp[6][1] - .2));
    let d = [Math.cos(az) * Math.sin(th), Math.cos(th), Math.sin(az) * Math.sin(th)], p = o; const K = lod || A.whorl ? 2 : 4, br = [p], rB = Math.max(.012, r0 * (A.whorl ? .22 : .45) * Math.pow(L / Rm, .8));
    for (let k = 0; k < K; k++) { const q = add(p, d, L / K); if (!(lod === 2 || lod && A.whorl)) m.segs.push({ a: p, b: q, r: rB * (1 - .9 * k / K), r1: rB * (1 - .9 * (k + 1) / K), k: 1 }); p = q; br.push(p);
      d = nrm(add(d, [rr(-.15, .15), -A.droop * (.4 + .6 * k / K) * (A.whorl && k === K - 1 ? -.6 : 1), rr(-.15, .15)])) } // granens spets vänder upp
    const hz = nrm([d[0], 0, d[2]]), side = [-hz[2], 0, hz[0]];
    // sittplats: mitt på en flack grendel, foten ovanpå grenen
    if (!lod) for (const t of [.45, .75]) { const k = Math.floor(t * K), a = br[k], b = br[k + 1], f = lerp3(a, b, t * K - k), dir = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      if (Math.abs(dir[1]) < .55 && f[1] > 1.8) m.sites.push({ type: 'edge', foot: [f[0], f[1] + rB * .6, f[2]], out: nrm([dir[0], 0, dir[2]]), a, b }) }
    // kvistar och löv
    const onPath = t => { const k = Math.min(K - 1, Math.floor(t * K)); return lerp3(br[k], br[k + 1], t * K - k) };
    const nTw = Math.max(2, Math.round(L / (lod ? (A.whorl ? .6 : .9) * lod : .3) * (A.dense || 1) * (it.dens || 1) / Math.pow(pf, 1.5))), card = (c, s, rot) => { const tile = Math.floor(R() * 4); if (!dead) m.leaves.push({ c, s: s * sk * pf, rot, tile }) };
    for (let i = 0; i < nTw; i++) {
      const t0 = A.inner || .25, t = t0 + (1 - t0) * (i + rr(0, 1)) / nTw, p0 = onPath(t), sd = i % 2 ? 1 : -1, sc = A.whorl ? Math.min(1, .25 + L / Rm) : 1, tl = (rr(...A.twig) * (1 - .4 * t) + .15) * sc * sk; // granens toppskott korta: spetsig topp
      let td = nrm(add(add(hz, side, sd * rr(.6, 1.1)), [0, -A.hang * rr(.7, 1.3) + .25, 0]));
      if (A.tw === 'bjork') td = nrm([td[0] * .45, -1, td[2] * .45]); // hängande smågrenar
      else if (A.tw === 'spray') td = nrm(add(td, [rr(-.4, .4), rr(-.5, .9), rr(-.4, .4)])); // lövträdens kvistar åt alla håll: rund, fyllig krona
      const p1 = add(p0, td, tl);
      if (lod) { card(lerp3(p0, p1, .6), A.leaf * (lod === 2 ? 3.4 : 2.4) * (.4 + .6 * sc), rr(-.3, .3)); continue }
      if (dead && i % 3) continue; m.twigs.push({ a: p0, b: p1, r: .007 });
      const n = Math.max(2, Math.round(tl / A.step / sk / 1.4 / pf));
      for (let j = 0; j < n; j++) { const c = add(lerp3(p0, p1, (j + .7) / n), [rr(-.06, .06), rr(-.06, .06), rr(-.06, .06)]);
        card(c, A.leaf * rr(.8, 1.2) * (.6 + .4 * sc), A.tw === 'gran' ? Math.atan2(-td[1], 1) * .5 + rr(-.3, .3) : rr(-.35, .35)) } } // klungorna är målade med ljuset uppifrån: vrid dem bara lite
    // löv längs grenens yttre del och en tät tofs i spetsen (tallen: platt barrkudde)
    const nT = lod === 2 ? 1 : lod ? 2 : A.pads ? 16 : Math.round(5 * (A.dense || 1));
    for (let j = 0; j < nT; j++) { const c = A.pads ? add(lod ? p : onPath(rr(.55, 1)), [rr(-.4, .4), rr(.1, .45), rr(-.4, .4)].map(v => v * sk)) : add(onPath(rr(.55, 1)), [rr(-.15, .15), rr(-.15, .15), rr(-.15, .15)]); if (A.pads && !lod) { const o = onPath(Math.min(1, .55 + j / nT * .45)); m.twigs.push({ a: o, b: [c[0], c[1] - A.leaf * sk * .3, c[2]], r: .012 }) }
      card(c, A.leaf * (lod ? 2.2 : rr(.9, 1.3)) * (A.whorl ? Math.min(1, .3 + L / Rm) : 1), A.pads ? rr(-.15, .15) : rr(-.3, .3)) }
  }
  // granens kala stam under kronan: korta döda kvistar
  if (A.whorl && !lod) for (let y = 1.2; y < c0 - .2; y += rr(.2, .5)) { const az = R() * 6.283, L = rr(.25, .9), o = at(trunks[0], y); m.twigs.push({ a: o, b: [o[0] + Math.cos(az) * L, o[1] - L * rr(.1, .4), o[2] + Math.sin(az) * L], r: .01 }) }
  // granens hängande skott direkt på stammen nertill och lite topp
  if (A.tw === 'gran' || A.tw === 'tall') for (let j = 0; j < (lod || dead ? 0 : 6); j++) m.leaves.push({ c: [x + rr(-.1, .1), top - rr(0, A.tw === 'gran' ? 1.2 : .6), z + rr(-.1, .1)], s: A.leaf * rr(.5, .8), rot: rr(-.3, .3) + (A.tw === 'gran' ? 1.57 : 0), tile: Math.floor(R() * 4) });
  // lutning: skjuvar hela trädet (varje punkt en gång; punkterna delas mellan grendelar och sittplatser)
  const [lx, lz] = it.lean || [0, 0];
  if (lx || lz) { const seen = new Set(), sh = p => { if (seen.has(p)) return; seen.add(p); p[0] += lx * p[1]; p[2] += lz * p[1] };
    for (const g of m.segs) if (!g.root) { sh(g.a); sh(g.b) } for (const g of m.twigs) { sh(g.a); sh(g.b) } for (const l of m.leaves) sh(l.c); for (const s of m.sites) { sh(s.foot); sh(s.a); sh(s.b) } sh(m.crown.c) }
  return m;
}
