// Volymträd i jaktläget (jaktvarv 2): trädmodell (stammar, grenar, kronklot, sittkvistar), lövkort och siktlinjer.
// Ren logik utan WebGL, så att tests/trad.html kan testa den. Används av jaktprov.html. Allt i världskoordinater (m), y uppåt.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// Arter. crown0 = där kronan börjar (andel av höjden), wide = kronans bredd mot bildens, rT = stammens radie (andel av höjden),
// stems = antal stammar, blobs = antal kronklot, tile = lager i lövatlasen (assets/trad/lov_<art>.webp, ordning som i trad.json),
// bl = barklager (0 al, 1 björk, 2 gran, 3 tall; assets/trad/bark_*.webp), bark = barkens toning (multipliceras), tint = lövens toning.
export const VOL = {
  al:      { crown0: .2,  wide: .9,  rT: .02, stems: [1, 2], blobs: [5, 6], tile: 0, bl: 0, bark: [1, 1, 1],         tint: [1, 1, 1] },
  bjork:   { crown0: .38, wide: .85, rT: .014, stems: [1, 1], blobs: [4, 5], tile: 1, bl: 1, bark: [1, 1, 1],        tint: [1, 1, 1] },
  salg:    { crown0: .14, wide: .9,  rT: .013, stems: [3, 3], blobs: [5, 6], tile: 2, bl: 0, bark: [1.15, 1.15, 1.12], tint: [1, 1, 1] },
  ronn:    { crown0: .28, wide: .85, rT: .016, stems: [1, 1], blobs: [4, 5], tile: 3, bl: 2, bark: [.85, 1.2, 1.5],   tint: [1, 1, 1] }, // granbark tonad grå
  hagg:    { crown0: .1,  wide: .95, rT: .016, stems: [3, 3], blobs: [3, 4], tile: 4, bl: 3, bark: [.55, .9, 1.2],    tint: [1, 1, 1] }, // tallbark tonad mörkt gråbrun
  gran:    { crown0: .07, wide: .8,  rT: .018, stems: [1, 1], cone: true,    tile: 5, bl: 2, bark: [1, 1, 1],         tint: [1, 1, 1] },
  tall:    { crown0: .62, wide: .95, rT: .016, stems: [1, 1], blobs: [4, 5], tile: 6, bl: 3, bark: [1, 1, 1],         tint: [1, 1, 1], flat: true },
  torraka: { crown0: 1,   wide: 0,   rT: .022, stems: [1, 1], blobs: [0, 0], tile: -1, bl: 0, bark: [1.45, 1.45, 1.5], tint: null, dead: true },
};
export const TWIG_R = .018;          // sittkvistens radie (m)
export const POLY = 5;               // stammens sidor; fågeln sitter på den inskrivna radien (aldrig i luften)
export const SUN = norm([.4, .8, .2]); // samma riktning som DirectionalLight i jaktprov.html

export function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function hash2(x, z, k = 0) { let h = Math.imul(Math.round(x * 100) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(Math.round(z * 100) + k * 7919, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return h >>> 0 }
export function rng(seed) { let s = seed | 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

// ---------- trädmodellen ----------
// it: {name,x,z,h,w}. Deterministisk per plats. Returnerar stammar, grenar, kronklot (ellipsoid 's' eller kon 'c') och sittplatser.
export function treeModel(it) {
  const P = VOL[it.name], R = rng(hash2(it.x, it.z, 1)), rr = (a, b) => a + R() * (b - a), h = it.h, x = it.x, z = it.z;
  const hc0 = P.crown0 * h, m = { name: it.name, x, z, h, hc0, stems: [], limbs: [], blobs: [], sites: { edge: [], inside: [], under: [] } };
  const r0 = P.rT * h, Rx = it.w / 2 * P.wide, a0 = rr(0, 6.283);
  // huvudstammen är lodrät (hackspetten klättrar på den)
  const topY = P.dead ? h : P.cone ? h * .97 : Math.min(h * .9, hc0 + (h - hc0) * .55);
  m.stems.push({ a: [x, 0, z], b: [x, topY, z], r0, r1: P.dead ? r0 * .45 : r0 * .55 });
  m.trunk = m.stems[0];
  if (P.dead) { // torraka: kala grenstumpar
    for (let i = 0; i < 3; i++) { const az = a0 + i * 2.1 + rr(-.4, .4), y = h * rr(.45, .85), l = rr(.6, 1.3);
      m.limbs.push({ a: [x, y, z], b: [x + Math.cos(az) * l, y + l * rr(.3, .7), z + Math.sin(az) * l], r: r0 * .35 }) }
    return m }
  if (P.cone) { // gran: en kon från kronans bas till toppen
    const H = h - hc0, Rc = Rx;
    m.blobs.push({ shape: 'c', c: [x, hc0, z], r: [Rc, H, Rc] });
    for (let y = hc0 + 1.1, k = 0; y < h * .86; y += rr(.8, 1.2), k++) { const ry = Rc * (1 - (y - hc0) / H), az = a0 + k * 2.4;
      m.limbs.push({ a: [x, y, z], b: [x + Math.cos(az) * ry * .8, y - .15, z + Math.sin(az) * ry * .8], r: r0 * .25 });
      site(m, 'edge', [x, y, z], az, ry * .97, 0, 0);
      if (k % 2) site(m, 'inside', [x, y, z], az + 1.3, ry * .74, 0, 0) }
    return m }
  // lövträd och tall: kluster av ellipsoider
  const hy = (h - hc0) / 2, Cy = hc0 + hy, nb = Math.round(rr(P.blobs[0], P.blobs[1] + .99) - .49);
  const flat = P.flat ? .55 : 1;
  m.blobs.push({ shape: 's', c: [x, Cy + hy * .1, z], r: [Rx * .62, hy * .7 * flat, Rx * .62] });
  for (let i = 1; i < nb; i++) { const az = a0 + i * 6.283 / (nb - 1) + rr(-.35, .35), rx = Rx * rr(.48, .6), ry = Math.max(.5, hy * rr(.45, .58) * flat);
    let y = Cy + hy * rr(-.6, .1); y = Math.max(y, hc0 + ry * .5);
    m.blobs.push({ shape: 's', c: [x + Math.cos(az) * Rx * .42, y, z + Math.sin(az) * Rx * .42], r: [rx, ry, rx * rr(.85, 1.05)], az }) }
  // fler stammar (sälg, hägg, ibland al) lutar ut mot ett klot
  const ns = Math.round(rr(P.stems[0], P.stems[1] + .99) - .49);
  for (let i = 1; i < ns; i++) { const b = m.blobs[1 + (i * 2) % (nb - 1)].c, off = rr(.15, .3);
    m.stems.push({ a: [x + Math.cos(a0 + i * 2.2) * off, 0, z + Math.sin(a0 + i * 2.2) * off], b: [lerpN(x, b[0], .7), b[1], lerpN(z, b[2], .7)], r0: r0 * .7, r1: r0 * .35 }) }
  // grenar från stammen ut i varje klot, sittkvistar på klotens yta
  for (let i = 1; i < m.blobs.length; i++) { const B = m.blobs[i], y = clamp(B.c[1] - B.r[1] * .3, hc0 * .9 + .3, topY);
    m.limbs.push({ a: [x, y, z], b: [B.c[0] + Math.cos(B.az) * B.r[0] * .3, B.c[1], B.c[2] + Math.sin(B.az) * B.r[2] * .3], r: r0 * .38 });
    for (const s of [-1, 1]) site(m, 'edge', B.c, B.az + s * rr(.25, .8), null, rr(-.05, .5), i, B);
    site(m, 'inside', B.c, B.az + rr(-.5, .5), null, rr(0, .3), i, B, .78);
    site(m, 'under', B.c, B.az + rr(-.4, .4), null, rr(-.45, -.1), i, B, .88) }
  const C = m.blobs[0]; for (let k = 0; k < 2; k++) site(m, 'edge', C.c, a0 + k * 3.1 + rr(-.5, .5), null, rr(.7, 1), 0, C);
  return m;
}
const lerpN = (a, b, k) => a + (b - a) * k;
// en sittplats: fot på (eller under) en vågrät kvist som pekar utåt i riktningen az. Kvistens axel ligger TWIG_R under foten.
// För klot: punkten ligger på ellipsoiden skalad med k i riktningen (az, elevation el). För granen: radien rad ut från stammen på höjden c[1].
function site(m, type, c, az, rad, el, blob, B, k = .92) {
  const u = [Math.cos(az), 0, Math.sin(az)]; let foot;
  if (B) { const d = [Math.cos(el) * u[0], Math.sin(el), Math.cos(el) * u[2]]; foot = [c[0] + d[0] * B.r[0] * k, c[1] + d[1] * B.r[1] * k, c[2] + d[2] * B.r[2] * k] }
  else foot = [c[0] + u[0] * rad, c[1], c[2] + u[2] * rad];
  const dy = type === 'under' ? TWIG_R : -TWIG_R, ax = [foot[0], foot[1] + dy, foot[2]];
  m.sites[type].push({ type, foot, a: add(ax, u, -.55), b: add(ax, u, .1), r: TWIG_R, out: u, az, blob, k });
}
// stammens radie på höjden y (inskriven i POLY-hörningen, så att klorna alltid rör barken)
export function trunkR(st, y) { const H = st.b[1] - st.a[1]; return (st.r0 + (st.r1 - st.r0) * clamp((y - st.a[1]) / H)) * Math.cos(Math.PI / POLY) }
export function trunkPos(m, y, ang) { const s = m.trunk, r = trunkR(s, y); return [s.a[0] + Math.cos(ang) * r, y, s.a[2] + Math.sin(ang) * r] }
// hackspettens höjdintervall på stammen: under kronan, där den syns
export function trunkSpan(m) { return m.name === 'torraka' ? [m.h * .12, m.h * .7] : [Math.max(.9, m.h * .1), Math.max(1.3, Math.min(m.h * .42, m.hc0 + .6))] }

// ---------- avstånd för självtester ----------
// fotens avstånd (m) till kvistens yta: över kvisten (edge/inside) eller under (under). 9 om foten ligger utanför kvisten.
export function twigErr(s, p) { const ab = sub(s.b, s.a), t = dot(sub(p, s.a), ab) / dot(ab, ab); if (t < 0 || t > 1) return 9;
  const q = add(s.a, ab, t), d = sub(p, q), side = s.type === 'under' ? -d[1] : d[1]; return side < 0 ? 9 : Math.abs(Math.hypot(d[0], d[1], d[2]) - s.r) }
export function trunkErr(m, p) { const s = m.trunk; if (p[1] < s.a[1] || p[1] > s.b[1]) return 9; return Math.abs(Math.hypot(p[0] - s.a[0], p[2] - s.a[2]) - trunkR(s, p[1])) }

// ---------- kronklot: inuti, siktlinjer ----------
// inuti klotet skalat med k och utvidgat med pad meter (pad ≈ lövkortens halva storlek utanför klotet)
export function inside(B, p, k = 1, pad = 0) {
  if (B.shape === 'c') { const y = (p[1] - B.c[1]) / B.r[1]; if (y < -pad / B.r[1] || y > 1) return false; return Math.hypot(p[0] - B.c[0], p[2] - B.c[2]) <= B.r[0] * (1 - Math.max(0, y)) * k + pad }
  const dx = (p[0] - B.c[0]) / (B.r[0] * k + pad), dy = (p[1] - B.c[1]) / (B.r[1] * k + pad), dz = (p[2] - B.c[2]) / (B.r[2] * k + pad); return dx * dx + dy * dy + dz * dz <= 1 }
// längden (m) av sträckan o + d*t, t∈[t0,t1] (|d|=1) som ligger inuti klotet (skalat med k, utvidgat med pad)
export function lenInside(B, o, d, t0, t1, k = 1, pad = 0) {
  if (B.shape === 'c') { let n = 0; const st = .1; for (let t = t0 + st / 2; t < t1; t += st)if (inside(B, add(o, d, t), k, pad)) n++; return n * st }
  const r = [B.r[0] * k + pad, B.r[1] * k + pad, B.r[2] * k + pad], oc = [(o[0] - B.c[0]) / r[0], (o[1] - B.c[1]) / r[1], (o[2] - B.c[2]) / r[2]], dd = [d[0] / r[0], d[1] / r[1], d[2] / r[2]];
  const a = dot(dd, dd), b = 2 * dot(oc, dd), c = dot(oc, oc) - 1, D = b * b - 4 * a * c; if (D <= 0) return 0;
  const q = Math.sqrt(D), e0 = (-b - q) / (2 * a), e1 = (-b + q) / (2 * a); return Math.max(0, Math.min(t1, e1) - Math.max(t0, e0)) }
// skymmer trädets täta inre (kronklot skalade med k, stammar, grenar) sträckan from→to? Lövkorten utanför prövas exakt med cardsHit.
// Sittklotet (host) prövas bara mot kärnan (hostK, mindre än sittplatsens radie; 0 = hoppa över): kortnischen öppnar resten.
export function blocks(m, from, to, host = -1, k = .85, hostK = 0, own = false) {
  const d = sub(to, from), L = Math.hypot(d[0], d[1], d[2]); if (L < 1e-3) return false; const u = [d[0] / L, d[1] / L, d[2] / L], t0 = L * .04, t1 = L - .02; // ända fram till fågeln: grannträdets kort kan ligga en decimeter framför den
  for (let i = 0; i < m.blobs.length; i++) { const h = i === host; if ((!h || hostK) && lenInside(m.blobs[i], from, u, h ? .02 : t0, t1, h ? hostK : k) > .05) return true } // sittklotets kärna prövas ända in till fågeln
  // stammar och grenar: närmaste avstånd mellan siktlinjen och cylinderns axel (+ 4 cm, fågelns kropp är bredare än en punkt)
  const p0 = add(from, u, t0), p1 = add(from, u, own ? L - .3 : t1); // egna stammen/grenen som fågeln sitter vid räknas inte
  for (const c of m.stems) if (segDist(p0, p1, c.a, c.b) < c.r0 + .04) return true;
  for (const c of m.limbs) if (segDist(p0, p1, c.a, c.b) < c.r + .04) return true;
  return false;
}
// träffar siktlinjen from→to något lövkort? Korten vänds mot kameran, så ett kort skymmer punkten när dess mitt ligger närmare
// siktlinjen än lumparnas radie (≈ 0,5 × kortet). Exakt för LOD 0-korten som ritas.
export function cardsHit(list, from, to, f0 = .04) {
  const d = sub(to, from), L = Math.hypot(d[0], d[1], d[2]); if (L < 1e-3) return false; const u = [d[0] / L, d[1] / L, d[2] / L], t0 = L * f0, t1 = L - .02;
  for (const c of list) { const w = sub(c.c, from), t = dot(w, u); if (t < t0 || t > t1) continue; const p = sub(w, u.map(v => v * t)); if (dot(p, p) < (c.s * .52) ** 2) return true }
  return false;
}
// kortaste avståndet mellan sträckorna p0–p1 och q0–q1
export function segDist(p0, p1, q0, q1) {
  const d1 = sub(p1, p0), d2 = sub(q1, q0), r = sub(p0, q0), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r), c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b;
  let s = den > 1e-9 ? clamp((b * f - c * e) / den) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a) } else if (t > 1) { t = 1; s = clamp((b - c) / a) }
  const x = sub(add(p0, d1, s), add(q0, d2, t)); return Math.hypot(x[0], x[1], x[2]);
}

// ---------- lövkort ----------
// Lövkorten är klungor som vänds mot kameran (i shadern) men ligger på fasta 3D-punkter i kronan: kronans form, siluett och
// parallax kommer från punkterna, så den ser rund ut från alla håll utan kantställda plan. Ett kort: mitt c, storlek s,
// bakad belysning L (solsidan ljusare, inåt mörkare), ruta tile. lod 0: tätt (nära). lod 1: få stora kort per klot (långt bort).
export function cards(m, lod) {
  const P = VOL[m.name]; if (P.dead) return [];
  if (lod === 2) { // mycket långt bort (>~120 m): ett kort för hela kronan; granen fyra staplade (korten är runda klungor, konen ska synas)
    const C = m.blobs[0]; if (C.shape === 'c') return [.2, .48, .74, .9].map(f => ({ c: [C.c[0], C.c[1] + C.r[1] * f, C.c[2]], s: Math.max(.6, 2.1 * C.r[0] * (1 - f)), L: 1, tile: P.tile }));
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const B of m.blobs) { const yb = B.shape === 'c' ? B.c[1] : B.c[1] - B.r[1], yt = B.shape === 'c' ? B.c[1] + B.r[1] : B.c[1] + B.r[1];
      x0 = Math.min(x0, B.c[0] - B.r[0]); x1 = Math.max(x1, B.c[0] + B.r[0]); y0 = Math.min(y0, yb); y1 = Math.max(y1, yt) }
    return [{ c: [m.x, (y0 + y1) / 2, m.z], s: Math.max(x1 - x0, y1 - y0) * 1.1, L: 1, tile: P.tile }] } const R = rng(hash2(m.x, m.z, 2 + lod)), rr = (a, b) => a + R() * (b - a), out = [];
  const push = (c, s, L) => out.push({ c, s, L: L * rr(.93, 1.07), tile: P.tile });
  const shell = () => R() < .85 ? rr(.86, 1) : rr(.6, .86); // granen: de flesta korten i ytan, resten strax utanför kärnan (djup genom gluggarna)
  for (const B of m.blobs) {
    if (B.shape === 'c') { // granen: våningar av kort längs konen, ljusare upptill
      const H = B.r[1], Rc = B.r[0], step = lod ? 1.8 : .42;
      for (let y = B.c[1] + .2; y < B.c[1] + H - .2; y += step) { const ry = Rc * (1 - (y - B.c[1]) / H), n0 = lod ? Math.max(1, Math.round(ry * 1.1)) : Math.max(3, Math.round(6.283 * ry / .7));
        for (let i = 0; i < n0; i++) { const az = i * 6.283 / n0 + rr(-.3, .3), o = [Math.cos(az), 0, Math.sin(az)], k = lod ? .5 : shell(), rad = ry * k, yy = (y - B.c[1]) / H;
          push([B.c[0] + o[0] * rad, y + rr(-.1, .1), B.c[2] + o[2] * rad], lod ? ry * 1.5 + .7 : clamp(ry * .5 + .45, .5, 1.1), lod ? .95 : light(o, .2 * yy, .82 + .18 * k, R)) } }
      continue }
    const rm = (B.r[0] + B.r[1] + B.r[2]) / 3, s0 = clamp(.45 * rm + .4, .6, 1.3);
    const n = lod ? 2 : Math.round(clamp(2.8 * Math.PI * rm * rm / (.75 * s0 * s0), 8, 60)); // ~2 lager på den synliga sidan
    const ns = Math.round(n * .85), rot = R() * 6.283; // ytkorten jämnt fördelade (Fibonacci-spiral + lite brus): inga slumphål i skalet
    for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) { const f = !lod && tries < ns, yy = 1 - 2 * (tries + .5) / ns, rr0 = Math.sqrt(Math.max(0, 1 - yy * yy)), ph = tries * 2.39996 + rot;
      const d = f ? norm([Math.cos(ph) * rr0 + (R() - .5) * .25, yy + (R() - .5) * .25, Math.sin(ph) * rr0 + (R() - .5) * .25]) : norm([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1]), k = lod ? .45 : f ? rr(.88, 1) : rr(.6, .86);
      const c = [B.c[0] + d[0] * B.r[0] * k, B.c[1] + d[1] * B.r[1] * k, B.c[2] + d[2] * B.r[2] * k];
      if (!lod && k > .86 && m.blobs.some(o => o !== B && inside(o, c, .72))) continue; // ytkort som ligger inne i ett annat klot syns aldrig
      push(c, lod ? 1.45 * rm : s0 * rr(.85, 1.15), lod ? 1 : light(d, d[1], .8 + .2 * k, R)); i++ }
  }
  return out;
}
// bakad belysning: sol + himmel ovanifrån, mörkare inåt
function light(o, up, depth) { return (.84 + .28 * Math.max(0, dot(o, SUN)) + .1 * up) * depth }
// nisch: lövkort i en tunnel från en ockuperad sittplats mot spelarens sida (s.eye, punkten på spången) plockas bort i lod 0,
// så att kronan aldrig döljer fågeln därifrån. inside: mitten av tunneln är öppen och vartannat kort i kanten står kvar, så fågeln syns delvis genom lövverket.
export function notch(list, sites) {
  if (!sites.length) return list;
  const T = sites.map(s => { const f = [s.foot[0], s.foot[1] + (s.type === 'under' ? -.08 : .08), s.foot[2]], e = s.eye || add(f, s.out, 5); return { s, f, u: norm(sub(e, f)) } });
  return list.filter((c, i) => { for (const { s, f, u } of T) { const w = sub(c.c, f), t = dot(w, u), p = sub(w, u.map(v => v * t)), dp = Math.hypot(p[0], p[1], p[2]);
    if (t > -.12 && t < 3 && (dp < .06 + c.s * .35 || dp < .06 + c.s * .52 && (s.type !== 'inside' || i % 2))) return false } return true }); // kort framför (och i jämnhöjd med) fågeln som når siktlinjen (lumparna når ≈ 0,5 × kortet)
}
