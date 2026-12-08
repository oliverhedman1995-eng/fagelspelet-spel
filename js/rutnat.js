// Osynligt 1×1 m-rutnät (N2) i världskoordinater (x = öster, z = söder, meter) byggt från tuvan_m.json.
// Varje cell: marktyp (ground), flaggor (spång/gångbar) och objekt. Används för placering, kollision och Y-sortering.
export const T = { SKOG: 0, ANG: 1, VASS: 2, VATTEN: 3, SPANG: 4 };
const PAL = [[0, 255, 0], [255, 255, 0], [255, 0, 0], [0, 0, 255]]; // rasterfärger för skog/äng/vass/vatten
const WALK = 1;

// Leden som rena tal (samma formler som jaktprov.html: routeAt/smoothT/nearestS).
export function makeRoute(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum[cum.length - 1];
  function at(s) {
    s = Math.min(L, Math.max(0, s)); let i = 1; while (i < pts.length - 1 && cum[i] < s) i++;
    const a = pts[i - 1], b = pts[i], l = (cum[i] - cum[i - 1]) || 1, t = Math.min(1, Math.max(0, (s - cum[i - 1]) / l));
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l };
  }
  function tangent(s) { // utjämnad tangent ±1,2 m, normal N = (-tz, tx)
    const a = at(s - 1.2), b = at(s + 1.2); let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    return { tx, tz, nx: -tz, nz: tx };
  }
  function nearest(x, z, o = {}) {   // o = valfritt målobjekt, så anroparen slipper allokera per cell
    let best = 1e18, bs = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
      const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (l2 || 1)));
      const qx = a[0] + dx * t - x, qz = a[1] + dz * t - z, d = qx * qx + qz * qz;
      if (d < best) { best = d; bs = cum[i - 1] + t * Math.sqrt(l2) }
    }
    o.s = bs; o.d = Math.sqrt(best); return o;
  }
  // position för (s, lat) – lat längs normalen, som playerPos() i jaktläget
  const pos = (s, lat) => { const p = at(s), n = tangent(s); return { x: p.x + n.nx * lat, z: p.z + n.nz * lat } };
  return { pts, cum, L, at, tangent, nearest, pos };
}

// extra = fler gångbara stråk (t.ex. grenen till fågeltornet), som punktlistor
export function buildGrid(D, { margin = 60, spangW = 1.5, extra = [] } = {}) {
  const route = makeRoute(D.route), paths = [route, ...extra.map(makeRoute)];
  if (D.bridge) route.bridge = D.bridge.map(p => route.nearest(p[0], p[1]).s).sort((a, b) => a - b); // hängbrons [s0, s1] längs leden
  let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9;
  for (const [x, z] of D.route) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z) }
  const x0 = Math.floor(bx0 - margin), z0 = Math.floor(bz0 - margin), w = Math.ceil(bx1 + margin) - x0, h = Math.ceil(bz1 + margin) - z0;

  // 1) marktyp: rita OSM-polygonerna 1 px/m (samma ordning som 3D-markens mask) och klassa varje pixel mot närmaste färg
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  const col = t => `rgb(${PAL[t].join(',')})`;
  const path = (pts, close = true) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0] - x0, p[1] - z0) : g.moveTo(p[0] - x0, p[1] - z0)); if (close) g.closePath() };
  g.fillStyle = col(T.SKOG); g.fillRect(0, 0, w, h);
  path(D.bay); g.fillStyle = col(T.VATTEN); g.fill();
  const lands = [D.island, ...D.islets];
  g.fillStyle = col(T.SKOG); for (const l of lands) { path(l); g.fill() }
  g.lineJoin = 'round'; g.strokeStyle = col(T.VASS); g.lineWidth = 26; // starrbård längs stränderna
  for (const l of lands) { path(l); g.stroke() } for (const cl of D.mainland_coast) { path(cl, false); g.stroke() }
  g.fillStyle = col(T.VASS); for (const p of D.wetland) if (p.length > 2) { path(p); g.fill() }
  g.fillStyle = col(T.ANG); for (const p of D.grass || []) { path(p); g.fill() }
  g.fillStyle = col(T.VATTEN); for (const p of D.water || []) { path(p); g.fill() }
  const px = g.getImageData(0, 0, w, h).data, ground = new Uint8Array(w * h);
  for (let i = 0, o = 0; i < w * h; i++, o += 4) { // färgerna skiljer sig per kanal: blå = vatten, röd+grön = äng, röd = vass, annars skog
    const r = px[o] > 127, gg = px[o + 1] > 127; ground[i] = px[o + 2] > 127 && !r && !gg ? T.VATTEN : r ? (gg ? T.ANG : T.VASS) : T.SKOG;
  }

  // 2) spång: celler som rör spångens remsa (avstånd till mittlinjen ≤ halva bredden + 0,5) är gångbara – inget annat är det
  const flags = new Uint8Array(w * h), reach = spangW / 2 + 0.5;
  for (const P of [D.route, ...extra]) for (let k = 1; k < P.length; k++) {
    const a = P[k - 1], b = P[k], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
    const ia = Math.floor(Math.min(a[0], b[0]) - reach - 1 - x0), ib = Math.ceil(Math.max(a[0], b[0]) + reach + 1 - x0);
    const ja = Math.floor(Math.min(a[1], b[1]) - reach - 1 - z0), jb = Math.ceil(Math.max(a[1], b[1]) + reach + 1 - z0);
    for (let j = Math.max(0, ja); j <= Math.min(h - 1, jb); j++) for (let i = Math.max(0, ia); i <= Math.min(w - 1, ib); i++) {
      const cx = x0 + i + 0.5, cz = z0 + j + 0.5, t = Math.min(1, Math.max(0, ((cx - a[0]) * dx + (cz - a[1]) * dz) / (l2 || 1)));
      if (Math.hypot(a[0] + dx * t - cx, a[1] + dz * t - cz) <= reach) flags[j * w + i] |= WALK;
    }
  }

  // 3) mjuka fält per marktyp (box-oskärpa r=2) för texturblandningen längs gränserna
  const field = {};
  for (const t of [T.ANG, T.VASS, T.VATTEN]) {
    // separabel box-oskärpa med löpande summa (kanter klampas)
    const a = new Uint8Array(w * h), b = new Uint8Array(w * h), out = new Uint8Array(w * h), r = 2, W1 = w - 1, H1 = h - 1, k255 = 255 / 25;
    for (let i = 0; i < w * h; i++) a[i] = ground[i] === t ? 1 : 0;
    for (let j = 0; j < h; j++) { const row = j * w; let s = a[row] * 2 + a[row] + a[row + 1] + a[row + 2];
      for (let i = 0; i < w; i++) { b[row + i] = s; const ia = i + r + 1, ib = i - r; s += a[row + (ia > W1 ? W1 : ia)] - a[row + (ib < 0 ? 0 : ib)] } }
    for (let i = 0; i < w; i++) { let s = b[i] * 3 + b[w + i] + b[2 * w + i];
      for (let j = 0; j < h; j++) { out[j * w + i] = s * k255 + .5; const ja = j + r + 1, jb = j - r; s += b[(ja > H1 ? H1 : ja) * w + i] - b[(jb < 0 ? 0 : jb) * w + i] } }
    field[t] = out;
  }

  const idx = (x, z) => { const i = Math.floor(x - x0), j = Math.floor(z - z0); return i < 0 || j < 0 || i >= w || j >= h ? -1 : j * w + i };
  const groundAt = (x, z) => { const k = idx(x, z); return k < 0 ? T.SKOG : ground[k] };
  const walkable = (x, z) => { const k = idx(x, z); return k >= 0 && (flags[k] & WALK) > 0 };
  const typeAt = (x, z) => walkable(x, z) ? T.SPANG : groundAt(x, z);
  function fieldAt(t, x, z) { // bilinjär på cellmittpunkter, 0..1
    const f = field[t]; if (!f) return 0; const fx = x - x0 - 0.5, fz = z - z0 - 0.5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const s = (ii, jj) => ii < 0 || jj < 0 || ii >= w || jj >= h ? 0 : f[jj * w + ii];
    return ((s(i, j) * (1 - u) + s(i + 1, j) * u) * (1 - v) + (s(i, j + 1) * (1 - u) + s(i + 1, j + 1) * u) * v) / 255;
  }
  // objekt per cell (fotpunktens cell). Spångceller hålls fria.
  const objs = new Map();
  function addObj(o) { const k = idx(o.x, o.z); if (k < 0 || flags[k] & WALK) return false; let a = objs.get(k); if (!a) objs.set(k, a = []); a.push(o); return true }
  function anyObj(xa, za, xb, zb, pred) { // utan allokering, för täthetskontroller
    const i0 = Math.max(0, Math.floor(xa - x0)), i1 = Math.min(w - 1, Math.floor(xb - x0)), j0 = Math.max(0, Math.floor(za - z0)), j1 = Math.min(h - 1, Math.floor(zb - z0));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const a = objs.get(j * w + i); if (a) for (const o of a) if (pred(o)) return true }
    return false;
  }
  function objsIn(xa, za, xb, zb, out) {
    const i0 = Math.max(0, Math.floor(xa - x0)), i1 = Math.min(w - 1, Math.floor(xb - x0)), j0 = Math.max(0, Math.floor(za - z0)), j1 = Math.min(h - 1, Math.floor(zb - z0));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const a = objs.get(j * w + i); if (a) for (const o of a) out.push(o) }
    return out;
  }
  return { x0, z0, w, h, ground, flags, field, route, paths, spangW, idx, groundAt, typeAt, walkable, fieldAt, addObj, objsIn, anyObj };
}
