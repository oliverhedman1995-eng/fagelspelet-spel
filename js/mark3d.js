// Skogsgolvets detaljer som ren data (ingen Three.js här): lågor (liggande stockar) med mossa och grenstumpar, stubbar, rotvältor,
// fallna grenar, mossiga stenblock, mosskuddar, tickor och svampar samt markfläckar (mossa, löv, blöta svackor).
// Förlagan är Tuvan: blöt blandskog med mycket död ved, ormbunkar och lövförna.
// Ut: wood [{a,b,r,bark,col,moss:[ovansida, höjd från marken],geo}] (geo 0 = stam, 1 = gren, 2 = kvist), caps [{p,n,r}] (ändträ),
// blobs [{p,s,rot,col,moss}] (tillplattade klot), decals [{x,y,z,sx,sz,rot,kind}] (0 skugga, 1 mossa, 2 löv, 3 blött), solid [[x,z,r]] (går inte att gå igenom).
import { rng } from './trad.js';

// o = { k, spot(R, near) → [x, z] }: en bit av en större skog (js/skog3d.js). k skalar antalen (1 = demots 90 × 90 m), spot ger en slumpad punkt i biten.
export function forestFloor(trees, seed, free, pond, deckY, o = null) {
  const R = rng(seed), rr = (a, b) => a + R() * (b - a), pick = a => a[Math.floor(R() * a.length)];
  const wood = [], caps = [], blobs = [], decals = [], solid = [], N = n => o ? Math.floor(n * o.k + R()) : n;
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const blob = (p, s, col, moss = 0, rot = R() * 6.283) => blobs.push({ p, s, col, moss, rot });
  const pad = (x, y, z, k = 1) => { const g = rr(.8, 1.15); blob([x, y, z], [rr(.16, .34) * k, rr(.05, .1) * k, rr(.14, .28) * k], [.36 * g, .5 * g, .15 * g]) }; // mosskudde
  const decal = (kind, x, z, sx, sz, rot = R() * 6.283, y = 0) => decals.push({ kind, x, y, z, sx, sz, rot });
  const roots = (x, z, r, bark, col) => { for (let i = 0, n = 4 + Math.floor(R() * 2), a0 = R() * 6.283; i < n; i++) { const a = a0 + i * 6.283 / n + rr(-.3, .3), k = rr(2, 3);
    wood.push({ a: [x + Math.cos(a) * r * .4, r * rr(1.2, 2), z + Math.sin(a) * r * .4], b: [x + Math.cos(a) * r * k, -.04, z + Math.sin(a) * r * k], r: r * .42, bark, col, moss: [.4, .35], geo: 0 }) } };

  // en låga: 1–2 delar (bruten på mitten), ändträ i båda ändar, mossa ovanpå, grenstumpar, ibland svampar; ena änden kan vila upphöjd
  function log(x, z, az, L, r, bark, y0 = 0, lift = R() < .25 ? rr(.15, .5) : 0) {
    if (bark === 'tall' || bark === 'gran') bark = 'al'; // barrträdens döda ved grånar: alens mörka bark i stället för den orange
    const n = L > 5 && R() < .6 ? 2 : 1, g = rr(.6, .85), col = [g, g, g * .96], mo = rr(.2, .95);
    let p = [x, r * .7 + y0, z], rad = r, d = [Math.cos(az), 0, Math.sin(az)];
    decal(0, x + d[0] * L / 2, z + d[2] * L / 2, L * .55, r * 2.5 + .25, -az);
    for (let i = 0; i < n; i++) { const l = L / n * rr(.85, 1), r2 = rad * .7, q = [p[0] + d[0] * l, r2 * .7 + lift * (i + 1) / n, p[2] + d[2] * l];
      wood.push({ a: p, b: q, r: rad, bark, col, moss: [mo, 0], geo: 0 });
      caps.push({ p, n: [-d[0], 0, -d[2]], r: rad }, { p: q, n: d, r: r2 });
      for (let j = 0, m = Math.round(l * mo * 1.1); j < m; j++) { const t = rr(.05, .95), c = lerp(p, q, t), rt = rad * (1 - .3 * t); pad(c[0] + rr(-.4, .4) * rt, c[1] + rt * .8, c[2] + rr(-.4, .4) * rt, .5 + rt * 2.5) }
      for (let j = 0, m = Math.floor(R() * 3); j < m; j++) { const t = rr(.1, .9), c = lerp(p, q, t), s = R() < .5 ? 1 : -1, len = rr(.25, 1);
        wood.push({ a: c, b: [c[0] - d[2] * s * len * .6 + rr(-.2, .2), c[1] + len * rr(.3, .9), c[2] + d[0] * s * len * .6 + rr(-.2, .2)], r: rad * rr(.18, .3), bark, col, moss: [0, 0], geo: 1 }) }
      if (R() < .35) for (let j = 0, m = 2 + Math.floor(R() * 4), t0 = rr(.1, .7), s = R() < .5 ? 1 : -1; j < m; j++) { const t = t0 + j * .04, c = lerp(p, q, t), rt = rad * (1 - .3 * t), k = rr(.7, 1.3); // tickor/svampar på sidan
        blob([c[0] - d[2] * s * rt * .95, c[1] + rr(-.3, .5) * rt, c[2] + d[0] * s * rt * .95], [.07 * k, .03 * k, .07 * k], bark === 'bjork' ? [.8, .74, .64] : [1.05, .62, .28]) }
      const t = rr(-.3, .3); d = [d[0] * Math.cos(t) - d[2] * Math.sin(t), 0, d[0] * Math.sin(t) + d[2] * Math.cos(t)]; const gap = rr(.1, .5); p = [q[0] + d[0] * gap, r2 * .7, q[2] + d[2] * gap]; rad = r2 * rr(.9, 1) }
  }
  const spot = (pd, x0 = 44) => { for (let k = 0; k < 40; k++) { const [x, z] = o ? o.spot(R, x0 < 20) : [rr(-x0, x0), rr(-x0, x0)]; if (free(x, z, pd)) return [x, z] } return null };
  const BARKS = ['bjork', 'bjork', 'bjork', 'gran', 'gran', 'al', 'al', 'tall'];

  // högstubbar: den avbrutna toppen ligger kvar bredvid
  for (const t of trees) if (t.dead && t.dead < .5 && t.h > 6) { const az = R() * 6.283, r = t.m.trunk.r0 * (1 - .7 * t.dead);
    log(t.x + Math.cos(az) * (r + .5), t.z + Math.sin(az) * (r + .5), az + rr(-.5, .5), Math.min(9, t.h * (1 - t.dead) * rr(.45, .7)), r, t.name, 0, 0) }
  // lågor: tätare nära spången så att de syns, annars utspridda
  for (let i = 0, n = N(34); i < n; i++) { const s = spot(.6, i < n * .35 ? 9 : 44); if (!s) continue; const L = rr(2.5, 10);
    for (let k = 0; k < 8; k++) { const az = R() * 6.283, ok = t => free(s[0] + Math.cos(az) * L * t, s[1] + Math.sin(az) * L * t, .5); if (ok(.35) && ok(.7) && ok(1.1)) { log(s[0], s[1], az, L, rr(.09, .16) + L * .012, pick(BARKS)); break } } } // aldrig tvärs över spången
  // rotvältor: stam som ligger med rotkakan på högkant
  for (let i = 0, n = N(4); i < n; i++) { const s = spot(1.2, 30); if (!s) continue; const az = s[0] > 0 ? rr(-1.2, 1.2) : Math.PI + rr(-1.2, 1.2), // faller bort från spången
      r = rr(.16, .24), bark = pick(BARKS), d = [Math.cos(az), Math.sin(az)], k = rr(.9, 1.3);
    log(s[0] + d[0] * .25, s[1] + d[1] * .25, az, rr(6, 11), r, bark, .35 * k, 0);
    blob([s[0], .55 * k, s[1]], [.16, .8 * k, .95 * k], [.36, .28, .2], .5, -az); solid.push([s[0], s[1], .7]);
    for (let j = 0; j < 7; j++) { const a = j * .9 + rr(-.3, .3), len = rr(.6, 1.1) * k, o = [s[0] - d[0] * .1, .55 * k, s[1] - d[1] * .1];
      wood.push({ a: o, b: [o[0] - d[0] * rr(.1, .4) - d[1] * Math.cos(a) * len, Math.max(.02, o[1] + Math.sin(a) * len), o[2] - d[1] * rr(.1, .4) + d[0] * Math.cos(a) * len], r: r * rr(.2, .35), bark, col: [.5, .42, .36], moss: [0, 0], geo: 1 }) }
    decal(3, s[0] - d[0] * .9, s[1] - d[1] * .9, 1.3, 1) }
  // stubbar
  for (let i = 0, n = N(26); i < n; i++) { const s = spot(.5, i < n * .3 ? 10 : 44); if (!s) continue; const r = rr(.12, .3), hh = rr(.2, .75), bark = pick(BARKS), g = rr(.6, .85), col = [g, g, g];
    wood.push({ a: [s[0], 0, s[1]], b: [s[0], hh, s[1]], r: r * 1.2, bark, col, moss: [.8, hh * .7], geo: 0 }); caps.push({ p: [s[0], hh, s[1]], n: [0, 1, 0], r: r * 1.2 * .7 });
    roots(s[0], s[1], r, bark, col); if (R() < .7) pad(s[0] + rr(-.5, .5) * r, hh + .01, s[1] + rr(-.5, .5) * r, .9); decal(0, s[0], s[1], r * 3 + .2, r * 3 + .2) }
  // fallna grenar och pinnar under träden
  for (let i = 0, n = N(460); i < n; i++) { const t = pick(trees); if (t.h < 5) continue; const a = R() * 6.283, d0 = rr(.5, 5), x = t.x + Math.cos(a) * d0, z = t.z + Math.sin(a) * d0; if (!free(x, z, .2)) continue;
    const L = rr(.5, 2.4), r = rr(.012, .034), az = R() * 6.283, A = [x, r, z], B = [x + Math.cos(az) * L, r + rr(0, .1), z + Math.sin(az) * L], g = rr(.45, .75), col = t.name === 'bjork' && r > .022 ? [g + .2, g + .2, g + .2] : [g, g * .92, g * .85];
    wood.push({ a: A, b: B, r, bark: t.name, col, moss: [rr(0, .7), 0], geo: 1 });
    for (let j = 0, m = Math.floor(R() * 3); j < m; j++) { const c = lerp(A, B, rr(.3, .8)), a2 = az + (R() < .5 ? 1 : -1) * rr(.4, .9), l2 = L * rr(.25, .5); wood.push({ a: c, b: [c[0] + Math.cos(a2) * l2, c[1] + rr(0, .08), c[2] + Math.sin(a2) * l2], r: r * .5, bark: t.name, col, moss: [0, 0], geo: 2 }) } }
  // mossiga stenblock i grupper
  for (let i = 0, n = N(20); i < n; i++) { const s = spot(1.1); if (!s) continue; const n = 1 + Math.floor(R() * 3);
    for (let j = 0; j < n; j++) { const k = rr(.35, 1.05) * (j ? .55 : 1), x = s[0] + (j ? rr(-1.2, 1.2) : 0), z = s[1] + (j ? rr(-1.2, 1.2) : 0), g = rr(.55, .72);
      blob([x, k * .3, z], [k, k * rr(.6, .85), k * rr(.75, 1)], [g, g, g * .97], rr(.5, 1.4)); if (k > .6) solid.push([x, z, k * .8]); decal(0, x, z, k * 1.5, k * 1.3); if (R() < .6) pad(x + rr(-1, 1) * k, .03, z + rr(-1, 1) * k) } }
  // mossa och tickor på och runt träden
  for (const t of trees) { if (t.h < 5) continue; const r = t.m.trunk.r0;
    for (let j = 0, n = Math.floor(R() * 3); j < n; j++) { const a = R() * 6.283, d = r + rr(.05, .4); pad(t.x + Math.cos(a) * d, .03, t.z + Math.sin(a) * d) }
    if (t.dead && (t.name === 'bjork' || t.name === 'al')) for (let j = 0, n = 3 + Math.floor(R() * 4); j < n; j++) { const y = rr(.7, Math.max(1, t.h * t.dead * .8)), a = R() * 6.283, rt = r * (1 - .7 * y / t.h), k = rr(.8, 1.5), [lx, lz] = t.lean || [0, 0];
      blob([t.x + lx * y + Math.cos(a) * rt, y, t.z + lz * y + Math.sin(a) * rt], [.08 * k, .035 * k, .08 * k], [.8, .74, .64]) } }
  // flugsvampar under björkarna
  for (let i = 0, n = N(14); i < n; i++) { const t = pick(trees); if (t.name !== 'bjork' || t.dead) continue; const a = R() * 6.283, d = rr(.6, 2.5);
    for (let j = 0, n = 1 + Math.floor(R() * 3); j < n; j++) { const x = t.x + Math.cos(a) * d + rr(-.25, .25), z = t.z + Math.sin(a) * d + rr(-.25, .25), k = rr(.7, 1.3); if (!free(x, z, .1)) continue;
      blob([x, .05 * k, z], [.016 * k, .06 * k, .016 * k], [1.5, 1.45, 1.3]); blob([x, .11 * k, z], [.06 * k, .028 * k, .06 * k], [1.5, .22, .14]) } }
  // markfläckar: mossmattor, lövförna (även på spången), blöta svackor (flest nära gölen)
  for (let i = 0, n = N(130); i < n; i++) { const s = spot(.3); if (s) decal(1, s[0], s[1], rr(.5, 1.8), rr(.5, 1.8)) }
  for (let i = 0, n = N(170); i < n; i++) { const t = pick(trees); if (t.name === 'gran' || t.name === 'tall') continue; const a = R() * 6.283, d = rr(.3, 4), x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d; if (free(x, z, .3)) decal(2, x, z, rr(.6, 1.6), rr(.6, 1.6)) }
  if (o) return { wood, caps, blobs, decals, solid }; // löv på spången och gölens svackor hör till demot
  for (let i = 0; i < 46; i++) decal(2, rr(-.25, .25), rr(-42, 42), rr(.3, .5), rr(.4, .8), rr(-.3, .3), deckY + .004);
  for (let i = 0; i < 60; i++) decal(2, rr(-.4, .4), rr(-42, 42), rr(.12, .3), rr(.12, .3), 0, deckY + .004);
  for (let i = 0; i < 44; i++) { const near = i < 26, a = R() * 6.283, d = pond.r + rr(1.5, 13), x = near ? pond.x + Math.cos(a) * d : rr(-40, 40), z = near ? pond.z + Math.sin(a) * d : rr(-40, 40); if (free(x, z, .6)) decal(3, x, z, rr(.8, 2.6), rr(.4, 1.1)) }
  return { wood, caps, blobs, decals, solid };
}
