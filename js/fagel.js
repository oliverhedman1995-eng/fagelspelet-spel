// Fåglar i pappersdioramat (N17). Atlasspelaren och Bird-logiken är utbrutna ur jaktprov.html (jaktvarv 1–2) och anpassade:
// sittplatserna kommer ur utklippens pixelkoordinater (sprites.json) och följer utklippets vridning via perchWorld().
// Borttaget jämfört med jaktprov: sjöfåglar, havsörn (v1), hänga/mark – de kommer med hela leden.
import { SPECIES, ANCHOR_CLIP, clipsOf, pickW, frameUV, clipFrame, SEQ_STEP, hitSteps, flightPlan, flightAt, flipStep, viewOf, bbox, clawPoint, topPoint } from './jakt.js';
import { perchWorld, birdPlace, seenFrac, alphaAt, dress, BIRD_OFF } from './diorama.js';
import { DECK, EYE } from './varld.js';

export const TYP = { gren: 'edge', topp: 'edge', vass: 'edge', krona: 'inside', stam: 'trunk' }; // sittplatstyp i sprites.json → beteendetabell i SPECIES.perch
export const SEEN_MIN = { inside: .4, edge: .6, trunk: .6 }; // minsta synliga andel från spången för att en sittplats ska få användas
const LO = .5, CLIMB = .05, CLIMB_MAX = 1.0;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x) }, lerp = (a, b, k) => a + (b - a) * k, rr = (a, b) => a + Math.random() * (b - a);
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a)), pickA = a => a[Math.floor(Math.random() * a.length)];
const loadImg = async src => { const i = new Image(); i.src = src; await i.decode(); return i };

// Siktkontroll från spången: fågeln på sittplatsen sp ska synas (≥ min av kroppen) från minst `need` av ståplatserna runt trädets
// närmaste spångpunkt (±9 m). En enda punkt räckte inte: speltestet 2026-12-05 fann 8 av 8 fåglar helt skymda där man stod.
export const SIKT_DS = [0, -3, 3, -6, 6, -9, 9], SIKT_N = 3;
export function perchSeen(world, t, sp, h = .14, min = SEEN_MIN[TYP[sp.typ]] ?? .6, need = SIKT_N) {
  const R = world.route, trees = world.near(t.s, 30).filter(o => o.lib), eye = {}, p = {}; let n = 0;
  for (let i = 0; i < SIKT_DS.length; i++) { if (n + SIKT_DS.length - i < need) return false; // går inte längre att nå need
    const s = clamp(t.s + SIKT_DS[i], 0, R.L), a = R.at(s); eye.x = a.x; eye.y = DECK + EYE; eye.z = a.z;
    perchWorld(t, sp, eye, 0, p); p.y += h * .5; if (seenFrac(eye, p, h * .3, trees, 0, BIRD_OFF[sp.typ]) >= min && ++n >= need) return true }
  return false;
}

// Vattenplats för sjöfåglar: öppet vatten (inte vass) på lagom avstånd från spången, med fri sikt från spången (inget utklipp i vägen).
// Avståndet följer skyggheten, så att man kan smyga fram utan att skrämma (scare: närmast shy·0,6).
export function waterSpot(world, sp, center, far = false) {
  const R = world.route, G = world.grid, d0 = Math.max(6, sp.shy * .7), d1 = far ? 70 : Math.max(d0 + 8, 40), eye = { y: DECK + EYE }, q = {};
  for (let k = 0; k < 40; k++) { const s = clamp(center + rr(-25, 25), 0, R.L), a = R.at(s), n = R.tangent(s), side = Math.random() < .5 ? 1 : -1, d = rr(d0, d1);
    q.x = a.x + n.nx * side * d; q.z = a.z + n.nz * side * d;
    if (G.groundAt(q.x, q.z) !== 3 || G.fieldAt(3, q.x, q.z) < .95 || G.fieldAt(2, q.x, q.z) > .05) continue; // T.VATTEN = 3, T.VASS = 2
    if (!far) { eye.x = a.x; eye.z = a.z; q.y = sp.len * .3; if (seenFrac(eye, q, sp.len * .3, world.near(s, d1).filter(o => o.lib)) < .8) continue }
    return { x: q.x, z: q.z, s } }
  return null;
}
// Strandplats för grågås och trana (Oliver 2026-12-07): på land intill vatten (strand eller ö), aldrig ute på öppet vatten. vad = får också stå i vattnet, men högst 1,5 m från land.
const RING = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
export function shoreSpot(world, sp, center, far = false) {
  const R = world.route, G = world.grid, d0 = Math.max(6, sp.shy * .7), d1 = far ? 70 : Math.max(d0 + 8, 40), eye = { y: DECK + EYE }, q = {}, wet = (x, z) => G.groundAt(x, z) === 3, runt = (r, f) => RING.some(([a, b]) => f(q.x + a * r, q.z + b * r));
  for (let k = 0; k < 120; k++) { const s = clamp(center + rr(-25, 25), 0, R.L), a = R.at(s), n = R.tangent(s), side = Math.random() < .5 ? 1 : -1, d = rr(d0, d1);
    q.x = a.x + n.nx * side * d; q.z = a.z + n.nz * side * d; const g = G.groundAt(q.x, q.z), i = wet(q.x, q.z);
    if (g === 4 || R.nearest(q.x, q.z).d < d0 || (i ? !(sp.vad && Math.random() < sp.vad && runt(1.5, (x, z) => !wet(x, z))) : !runt(3, wet))) continue;
    if (!far) { eye.x = a.x; eye.z = a.z; q.y = sp.len * .3; if (seenFrac(eye, q, sp.len * .3, world.near(s, d1).filter(o => o.lib)) < .8) continue }
    return { x: q.x, z: q.z, s, i } }
  return null;
}
const isWater = (G, x, z) => G.groundAt(x, z) === 3 && G.fieldAt(2, x, z) < .1;

// Fågelplatser längs leden (N3/N10): en plats var `m` meter. Arten lottas efter sin täthet på Tuvan (arter.json: vikt, ur Artportalen)
// bland arterna som har grafik (SPECIES, ej platshållare) och vars miljö finns vid platsen; bara rutnätet läses, ingen plantering.
// Flockarter kommer i grupp (flock = [min, max], högst 8). Förut: var 45:e meter, en fågel, fyra skogsarter i fast ordning.
// Säsong och tid på dygnet (Oliver 2026-12-08): arter.json kan ge varje art `sasong: { var, sommar, host, vinter }` och `tid: { morgon, middag, kvall }`,
// tal 0–1 som multipliceras med vikten (0 = finns inte då; fält som saknas = 1). Tabellerna tas fram av Arvid.
export const SASONGER = ['var', 'sommar', 'host', 'vinter'], SASONGNAMN = { var: 'Vår', sommar: 'Sommar', host: 'Höst', vinter: 'Vinter' };
export const sasongNu = (d = new Date()) => SASONGER[Math.floor(((d.getMonth() + 10) % 12) / 3)]; // mars–maj vår … december–februari vinter
export const tidsvikt = (a, sasong, tid) => { const f = (o, k) => Math.max(0, Math.min(1, Number(o?.[k] ?? 1) || 0)); return f(a.sasong, sasong) * f(a.tid, tid) };
export const SLOT_M = 32, GOMSLE_M = 150;
const FLYGKLIPP = new Set(['flaxa', 'glida', 'fiska', 'bar']); // ritade i sidled: vänds mot kameran
export function planSlots({ route, grid, arter, SPECIES, m = SLOT_M, rnd = Math.random, sasong = null, tid = null }) {
  const tv = new Map(arter.map(a => [a, tidsvikt(a, sasong, tid)])), spelbar = arter.filter(a => SPECIES[a.id] && !SPECIES[a.id].placeholder && a.vikt * tv.get(a) > 0), out = [];
  for (let s = 30; s < route.L - 10; s += m) {
    const p = route.at(s), n = route.tangent(s), runt = (ds, t) => ds.some(d => [1, -1].some(side => grid.groundAt(p.x + n.nx * side * d, p.z + n.nz * side * d) === t));
    const miljo = { skog: runt([4, 10, 16], 0), vass: runt([4, 10, 16], 2), vatten: runt([10, 18, 26, 34], 3) }; miljo.luft = miljo.vatten; // T.SKOG, T.VASS, T.VATTEN; luft = kretsar över vattnet
    const nara = s > route.L - GOMSLE_M, w = a => (nara && a.gomsle_vikt != null ? a.gomsle_vikt : a.vikt) * tv.get(a); // inom GOMSLE_M från gömslet gäller artens gomsle_vikt (vadare, änder, havsörn ×10)
    const ok = spelbar.filter(a => miljo[a.miljo] && w(a) > 0); if (!ok.length) continue;
    let r = rnd() * ok.reduce((t, a) => t + w(a), 0), a = ok[ok.length - 1]; for (const x of ok) if ((r -= w(x)) < 0) { a = x; break }
    const air = SPECIES[a.id].air, over = air?.andel && rnd() < air.andel, [f0, f1] = over ? air.flock : Array.isArray(a.flock) ? a.flock : [1, 1]; out.push({ id: a.id, s, ...(over && { force: 'air' }), n: Math.max(1, Math.min(8, f0 + Math.floor(rnd() * (f1 - f0 + 1)))) }) }
  return out;
}

// Inne i kronan: sittplatsen ur sprites.json ligger ofta mitt bakom en lövklump i det främre lagret (fågeln helt dold i alla vinklar).
// Då flyttas den högst ~4 kroppshöjder till klumpens kant, där 20–60 % av kroppen skyms: fågeln sitter inne bland löven men går att hitta.
export function kronaSpot(world, t, sp, h = .14) {
  const L = t.lib, r = h / t.m, cover = (x, y) => { let n = 0; for (const [a, b] of [[0, 0], [.3, 0], [-.3, 0], [0, .3], [0, -.3]]) if (alphaAt(L, 'fram', x + a * r, y - r * .5 + b * r)) n++; return n / 5 };
  for (let k = 0; k <= 5; k++) for (let a = 0; a < (k ? 8 : 1); a++) { const x = sp.x + Math.cos(a * Math.PI / 4) * k * r * .8, y = sp.y + Math.sin(a * Math.PI / 4) * k * r * .8; if (!alphaAt(L, 'bak', x, y)) continue;
    const c = cover(x, y); if (c >= .2 && c <= .6) { const q = { ...sp, x, y }; if (perchSeen(world, t, q, h)) return q } }
  return null;
}

export function createBirds(ctx) {
  const { THREE, scene, renderer, world, lib, base = '' } = ctx, V = THREE.Vector3;
  const ANIMJ = {}, ANIMP = {}, CT = {}, HI = new Map(), STILL = {}, birds = [], Y = new V(0, 1, 0), QA = new THREE.Quaternion(), HACK = [1, 2, 3].map(i => `${base}assets/ljud/sfx/hackspett_hack_${i}.mp3`);
  const up = t => { try { renderer.initTexture(t) } catch (e) { } return t }; // ladda upp direkt: ingen hackig första ruta
  // duken släpps när texturen ligger på grafikkortet: iOS har ett tak för samlat dukminne (~256 MB) och varje klipp är 4 MB – med 15 arter kraschade sidan
  const free = r => { if (renderer.properties.get(r.t).__webglTexture) r.c.width = r.c.height = 0; return r };
  function canvasTex(img, k) { const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
    const t = new THREE.CanvasTexture(c); t.premultiplyAlpha = true; t.anisotropy = 4; return { t, c, g } }
  function species(id) { const sp = SPECIES[id];
    return ANIMP[id] || (ANIMP[id] = (async () => { const J = await (await fetch(`${base}anim/${id}.json`)).json(); J.rows = {}; J.anchor = {}; J.ctr = {}; for (const [k, n] of Object.entries(J.clips)) J.rows[k] = Math.ceil(n / J.cols);
      CT[id] = {}; const bb = (await clipLoad(id, sp.ref, J)).bb;
      J.fm = sp.len / (sp.refAxis === 'h' ? bb.y1 - bb.y0 : bb.x1 - bb.x0); sp.h = (bb.y1 - bb.y0) * J.fm; ANIMJ[id] = J;
      (async () => { for (const c of clipsOf(sp)) if (J.clips[c]) await clipLoad(id, c, J).catch(e => console.warn(e.message)); for (const v of ['fram', 'bak']) if (sp.stills !== false) await stillLoad(id, v).catch(() => { }); J.klar = true })();
      return J })()) }
  function clipLoad(id, name, J) { const e = CT[id][name]; if (e) return e.p; const o = CT[id][name] = { v: null };
    return o.p = loadImg(`${base}anim/${id}_${name}.webp`).then(img => { const r = canvasTex(img, LO), S = J.size * LO, d = r.g.getImageData(0, 0, S, S).data, bb = bbox(d, S, S);
      if (bb) J.ctr[name] = [(bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2]; if (ANCHOR_CLIP[name] === 'claw') J.anchor[name] = clawPoint(d, S, S); if (ANCHOR_CLIP[name] === 'top') J.anchor[name] = topPoint(d, S, S);
      r.bb = bb; up(r.t); o.v = free(r); return r }) }
  const clipNow = (id, name) => CT[id]?.[name]?.v || null;
  async function stillLoad(id, view) { const img = await loadImg(`${base}anim/still/${id}_${view}.webp`), r = canvasTex(img, .5), S = r.c.width, bb = bbox(r.g.getImageData(0, 0, S, S).data, S, S);
    const sp = SPECIES[id]; r.m = sp.h / (bb.y1 - bb.y0); r.ax = (bb.x0 + bb.x1) / 2; r.ay = bb.y1; up(r.t); free(r); STILL[id + '_' + view] = r; return r }
  // fullupplöst klipp i kikaren (högst 2 åt gången, LRU)
  const hiImg = async src => { try { return await createImageBitmap(await (await fetch(src)).blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' }) } catch (e) { return loadImg(src) } };
  function hiTex(id, clip) { const k = id + '_' + clip; let o = HI.get(k); if (!o) { o = { t: null }; HI.set(k, o); hiImg(`${base}anim/${k}.webp`).then(img => { const t = new THREE.Texture(img); t.premultiplyAlpha = !img.close; t.flipY = !img.close; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; up(t); o.t = t });
      while (HI.size > 2) { const [k0, o0] = HI.entries().next().value; HI.delete(k0); o0.t && o0.t.dispose() } } else { HI.delete(k); HI.set(k, o) } return o.t }
  // fågelmaterial (F1): transparent:false, alphaTest:0.5 – aldrig blending på kroppen. Dimma som utklippen: efter avståndet till kameran (scene.fog)
  const birdFrag = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#ifdef USE_MAP\n vec4 texelColor=texture2D(map,vUv);texelColor.rgb/=max(texelColor.a,1e-3);diffuseColor*=texelColor;\n#endif');
    if (!ctx.skog) sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', '#ifdef USE_FOG\n fogDepth = length(mvPosition.xyz);\n#endif') }; // 3D-skogen har sitt eget dis (js/skog3d.js)
  const BLANK = new THREE.DataTexture(new Uint8Array(4), 1, 1); BLANK.needsUpdate = true;
  function birdMat() { const m = new THREE.MeshBasicMaterial({ map: BLANK, alphaTest: .5, transparent: false, side: THREE.DoubleSide, fog: true }); m.onBeforeCompile = birdFrag; return m }
  const bez = (a, c, b, k) => new V((1 - k) * (1 - k) * a.x + 2 * (1 - k) * k * c.x + k * k * b.x, (1 - k) * (1 - k) * a.y + 2 * (1 - k) * k * c.y + k * k * b.y, (1 - k) * (1 - k) * a.z + 2 * (1 - k) * k * c.z + k * k * b.z);
  const taken = () => new Set(birds.flatMap(b => [b.P, b.state === 'fly' && b.path.P2]).filter(P => P && (P.t || P.at || ctx.skog)).map(P => P.key));

  const FLOCK = new Map();
  class Bird {
    constructor(sp, slot, force) { this.sp = sp; this.slot = slot; this.force = force; this.state = 'perch'; this.st = 0; this.pos = new V(); this.hd = rr(0, 6.28); this.flip = false; this.view = 'sida'; this.tilt = 0; this.relocT = rr(25, 50); this.callT = rr(2, 12);
      this.g = new THREE.Group(); scene.add(this.g); this.lastD = 99; this.appr = 0; this.dist = 99; this.pin = false;
      this.geo = new THREE.PlaneGeometry(1, 1); this.mat = birdMat(); this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.g.add(this.mesh) }
    dispose() { ctx.fram?.(this.framT, -1); this.framT = null; scene.remove(this.g); this.mat.dispose(); this.geo.dispose() }
    posOf(P, o = new V()) { return P.t ? perchWorld(P.t, P.sp, ctx.cam().position, ctx.k(), o) : P.at ? P.at(ctx.cam().position, o) : o.copy(P.pos) } // sittplatsen följer utklippets vridning; i 3D-skogen ligger den fast (stam och vass: at)
    anchorOf(clip, J) { return ANCHOR_CLIP[clip] && J.anchor[clip] || [.5, J.feet] }
    flyAnchor(J) { const Pa = this.path, F = Pa.F, ft = [.5, J.feet], mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
      return this.clip === 'lyft' ? mix(Pa.an0, ft, smooth(this.ct / F.tL)) : this.clip === 'landa' ? mix(ft, Pa.an1, smooth(this.ct / (.6 * F.tA))) : ft }
    center() { const J = ANIMJ[this.sp.id]; if (!J) return this.pos.clone().add(new V(0, (this.sp.h || this.sp.len) * .5, 0)); const c = J.ctr[this.clip] || J.ctr[this.sp.ref] || [.5, .5]; return this.pos.clone().add(new V(0, (this.anchorOf(this.clip, J)[1] - c[1]) * J.fm, 0)) }
    perchType() { const w = this.sp.perch; if (this.force && this.force !== 'air') return this.force; if (w.water) return 'water'; if (w.trunk) return 'trunk'; return w.inside && Math.random() < .45 ? 'inside' : 'edge' }
    // sittplats i ett träd nära platsen (far = flykt: längre bort, utan siktkrav)
    choose(far) { const sp = this.sp, R = world.route, center = far ? clamp(ctx.player.s + rr(-60, 60), 0, R.L) : this.slot, win = far ? 90 : 28, used = taken();
      if (sp.air && (!sp.air.andel || this.force === 'air')) { // kretsar: flyger hela tiden, skräms inte. Flocken på samma plats delar bana och flyger i plog (FLOCK)
        const fw = sp.air.fiska && this.slot > R.L - GOMSLE_M && ctx.fiske?.() || null, fiskar = !!fw; // fiskeplatsen: öppet vatten vid gömslet (buildPlatser), null när fjärden är isbelagd
        let F = FLOCK.get(this.slot); if (!F) FLOCK.set(this.slot, F = { w: fw || waterSpot(world, sp, center, true) || R.at(center), r: rr(...sp.air.r), h: rr(...sp.air.h), dir: Math.random() < .5 ? 1 : -1, ph: rr(0, 6.28), a: rr(0, 6.28), n: 0 });
        const i = sp.air.plog ? F.n++ : 0, led = Math.ceil(i / 2), r = sp.air.plog ? F.r + (i % 2 ? 1 : -1) * led * sp.span * .7 : rr(...sp.air.r), h = sp.air.plog ? F.h : rr(...sp.air.h), { w, dir, ph } = F;
        const P = { type: 'air', a: sp.air.plog ? F.a - dir * led * sp.len * 1.6 / F.r : rr(0, 6.28), key: 'luft' + Math.random() }, om = sp.speed / (sp.air.plog ? F.r : r);
        const circ = o => o.set(w.x + Math.cos(P.a) * r, DECK + h + Math.sin(P.a * 2 + ph) * h * .12, w.z + Math.sin(P.a) * r), runt = dt => { P.a += dir * om * dt; return P.a + dir * Math.PI / 2 };
        P.at = (cam, o) => circ(o); P.fly = runt; this.pin = true;
        // Fiskjakt (Oliver 2026-12-08, havsörn vid gömslet när vattnet är öppet): kretsar → glider ner mot vattnet (1) → griper fisken i ytan, ringar på vattnet (2, klippet fiska)
        // → stiger med fisken i klorna tillbaka upp i banan (3, klippet bar) → kretsar en stund med bytet (4) → som vanligt igen.
        if (fiskar && fw) { const q = new V(), a0 = new V(), b0 = new V(), d = new V(), T1 = 5, T2 = (ANIMJ[sp.id]?.clips.fiska || 61) / (ANIMJ[sp.id]?.fps || 12), T3 = 9, HALV = 9;
          let fas = 0, u = 0, T = rr(...sp.air.fiska) * .4, hd = 0, ring = false; const sm = x => x * x * (3 - 2 * x);
          P.fas = () => fas; P.dyk = () => { T = 0 }; P.clip = () => fas === 1 ? 'glida' : fas === 2 ? 'fiska' : fas > 2 ? 'bar' : null;
          P.at = (cam, o) => fas ? o.copy(q) : circ(o);
          P.fly = dt => { if (!fas) { const k = runt(dt); if ((T -= dt) < 0) { fas = 1; u = 0; ring = false; circ(a0); d.set(w.x - a0.x, 0, w.z - a0.z).normalize(); hd = Math.atan2(d.z, d.x); q.copy(a0); this.startClip('glida') } return k }
            u += dt / [0, T1, T2, T3, 22][fas];
            if (fas === 1) { const e = sm(Math.min(1, u)); q.set(a0.x + (w.x - d.x * HALV - a0.x) * e, a0.y + (1.3 - a0.y) * e, a0.z + (w.z - d.z * HALV - a0.z) * e); if (u >= 1) { fas = 2; u = 0; this.startClip('fiska') } }
            else if (fas === 2) { const e = Math.min(1, u), l = (e * 2 - 1) * HALV; q.set(w.x + d.x * l, .35 + .95 * Math.abs(e * 2 - 1) ** 1.5, w.z + d.z * l); if (!ring && e >= .5) { ring = true; ctx.ring?.(q.x, q.z) }
              if (u >= 1) { fas = 3; u = 0; b0.copy(q); this.startClip('bar') } }
            else if (fas === 3) { runt(dt * .3); const e = sm(Math.min(1, u)), px = q.x, pz = q.z; circ(a0); q.lerpVectors(b0, a0, e); if (Math.hypot(q.x - px, q.z - pz) > .01) hd = Math.atan2(q.z - pz, q.x - px); if (u >= 1) { fas = 4; u = 0 } }
            else { hd = runt(dt); circ(q); if (u >= 1) { fas = 0; T = rr(...sp.air.fiska) } }
            return hd } }
        return P }
      if (sp.shore) { const w = shoreSpot(world, sp, center, far); if (!w) return null; return { type: 'water', pos: new V(w.x, w.i ? -(sp.sink || 0) : 0, w.z), key: 'v' + w.x.toFixed(1) + ':' + w.z.toFixed(1) } }
      if (sp.water) { const w = waterSpot(world, sp, center, far); if (!w) return null; const sink = sp.sink || Math.min(.04, .02 * sp.len);
        return { type: 'water', pos: new V(w.x, -sink, w.z), key: 'v' + w.x.toFixed(1) + ':' + w.z.toFixed(1) } }
      if (ctx.skog) return ctx.skog.perch(sp, center, far, used, this.perchType()); // 3D-skogen: grenar, stammar och vass ur trädens form
      const c = world.near(center, win).filter(t => t.tree && dress(t, lib) && sp.trees.includes(t.lib.art) && t.d > 1.8 && t.d < (far ? 30 : 20)); if (!c.length) return null;
      const nara = far ? c : c.filter(t => t.d < 12); // närmast spången först (där syns de), sedan resten
      for (let k = 0; k < 60; k++) { const type = this.perchType(), t = pickA(k < 30 && nara.length ? nara : c), S = t.lib.sittplatser.map((s, i) => [s, i]).filter(([s, i]) => TYP[s.typ] === type && !used.has(t.x + ':' + t.z + ':' + i)); if (!S.length) continue;
        let [s, i] = pickA(S); if (type === 'inside') { s = kronaSpot(world, t, s, sp.h || sp.len); if (!s) continue } else if (!far && !perchSeen(world, t, s, sp.h || sp.len)) continue;
        return { type, t, i, key: t.x + ':' + t.z + ':' + i, sp: { x: s.x, y: s.y, typ: s.typ, lutning: s.lutning || 0 }, y0: s.y, face: s.x <= t.lib.fot[0] + 2 ? 1 : -1 } }
      return null }
    spawn() { species(this.sp.id); this.P = this.choose(false); if (!this.P) return false; this.state = 'perch'; this.posOf(this.P, this.pos); this.startClip(pickW(this.sp.perch[this.P.type])); this.lastD = 99; this.fs = null; return true }
    startClip(name) { const J = ANIMJ[this.sp.id]; if (J && !J.clips[name]) name = this.sp.ref; this.clip = name; this.ct = 0; this.lastStep = -1; this.drumT = 0; this.loops = name === 'vila' || name === 'simma' ? 1 + Math.floor(Math.random() * 2) : 1;
      if (name === 'hacka') { this.reps = 2 + Math.floor(Math.random() * 3); this.hitSet = new Set(J ? hitSteps(J.seq.hacka, J.hits.hacka) : []) } }
    endClip() { const P = this.P; if (this.relocT < 0 && !this.pin) { this.relocT = P.type === 'inside' ? rr(10, 18) : rr(25, 50); const P2 = this.choose(false); if (P2) { this.flyTo(P2); return } }
      if (this.clip === 'titta' && P.type !== 'trunk' && Math.random() < .4) this.hd += Math.PI; // vänder sig
      this.startClip(P.clip?.() || pickW(this.sp.perch[P.type])) }
    flyTo(P2, after = null) { const sp = this.sp, J = ANIMJ[sp.id], a = this.pos.clone(), b = this.posOf(P2), D = Math.max(.05, a.distanceTo(b) * 1.08 + .5);
      if (Math.hypot(b.x - a.x, b.z - a.z) > .05) this.hd = Math.atan2(b.z - a.z, b.x - a.x); // vänd mot målet redan under lyftet (annars gammal riktning tills farten kommer)
      const fc = { trunk: 'klattra' }[P2.type]; this.path = { a, P2, F: flightPlan(D, sp.speed, J.clips.lyft / J.fps, J.clips.landa / J.fps), an0: this.an || [.5, J.feet], an1: fc ? this.anchorOf(fc, J) : [.5, J.feet] }; this.after = after; this.state = 'fly'; this.ft = 0; this.clip = 'lyft'; this.ct = 0 }
    flee() { this.scared = true; const P = this.choose(true); if (P) this.flyTo(P);
      else { const d = new V(Math.cos(this.hd), 0, Math.sin(this.hd)).multiplyScalar(80); this.flyTo({ type: 'air', pos: this.pos.clone().add(d).setY(this.pos.y + 25) }, 'gone') } }
    // hackspetten klättrar uppåt längs stammen (lutning = stammens vinkel från vågrätt i bilden, 90 = lodrät)
    climb(dt) { const P = this.P, t = P.t; if (P.climb) { if (!P.climb(dt * CLIMB)) this.relocT = Math.min(this.relocT, -1); return } const dpx = dt * CLIMB / t.m, a = (P.sp.lutning || 90) * Math.PI / 180, ny = P.sp.y - dpx, nx = P.sp.x + (Math.abs(Math.sin(a)) > .3 ? Math.cos(a) / Math.sin(a) * dpx : 0);
      if ((P.y0 - ny) * t.m < CLIMB_MAX && alphaAt(t.lib, 'bak', nx, ny - .05 / t.m)) { P.sp.y = ny; P.sp.x = nx } else this.relocT = Math.min(this.relocT, -1) } // överst: flyg vidare när klippet är slut
    // sjöfågeln simmar långsamt framåt och vänder vid strandkanten (vass eller land en kroppslängd fram)
    swim(dt) { const P = this.P, sp = this.sp, hx = Math.cos(this.hd), hz = Math.sin(this.hd), nx = P.pos.x + hx * dt * sp.swim, nz = P.pos.z + hz * dt * sp.swim;
      if (isWater(world.grid, nx + hx * sp.len, nz + hz * sp.len)) { P.pos.x = nx; P.pos.z = nz } else this.hd += Math.PI * rr(.6, 1.2) }
    update(dt, t) { const sp = this.sp; this.st += dt; const J = ANIMJ[sp.id]; if (!J) { this.g.visible = false; return }
      if (this.state === 'perch') { this.ct += dt; this.relocT -= dt; if (this.P.fly) this.hd = this.P.fly(dt); else if (this.clip === 'klattra') this.climb(dt); else if (this.clip === 'simma') this.swim(dt);
        this.posOf(this.P, this.pos);
        this.callT -= dt; if (this.callT < 0) { this.callT = rr(9, 26); if (sp.call) ctx.sfx(`${base}assets/ljud/${sp.call}.mp3`, this.pos, .9, sp.hear) }
        if (this.clip === 'hacka') { const step = Math.floor(this.ct / SEQ_STEP), n = J.seq.hacka.length; if (step !== this.lastStep) { this.lastStep = step; if (this.hitSet.has(step)) ctx.sfx(pickA(HACK), this.pos, 1.78, 60) }
          if (step >= n) { if (--this.reps > 0) { this.ct = 0; this.lastStep = -1 } else this.endClip() } }
        else if (this.ct >= J.clips[this.clip] / J.fps) { if (--this.loops > 0) this.ct = 0; else this.endClip() } }
      if (this.state === 'fly') { const Pa = this.path, F = Pa.F; this.ft += dt; const f = flightAt(F, this.ft), b = this.posOf(Pa.P2), prev = this.pos.clone(), k = f.s / F.D, c = Pa.a.clone().lerp(b, .5); c.y = Math.max(Pa.a.y, b.y) + Math.min(8, Pa.a.distanceTo(b) * .22 + .6);
        this.pos.copy(bez(Pa.a, c, b, k)); if (sp.id === 'storre_hackspett') this.pos.y += Math.sin(this.ft * 7) * .25 * Math.sin(Math.PI * k); // bågflykt
        this.clip = f.phase; this.ct = f.pt; const vx = this.pos.x - prev.x, vz = this.pos.z - prev.z; if (Math.hypot(vx, vz) > .3 * dt) this.hd = Math.atan2(vz, vx);
        if (f.done) { if (this.after === 'gone') this.state = 'gone'; else { this.P = Pa.P2; this.state = 'perch'; this.scared = false; this.posOf(this.P, this.pos); this.startClip(pickW(sp.perch[this.P.type])) } } }
      // inne i kronan (eller på väg dit): trädets främre lövlager ska ritas så länge fågeln är där
      const Pn = this.state === 'fly' ? this.path.P2 : this.P, ft = Pn && Pn.t && Pn.sp.typ === 'krona' ? Pn.t : null; if (ft !== this.framT) { ctx.fram?.(this.framT, -1); ctx.fram?.(ft, 1); this.framT = ft }
      this.flying = this.state === 'fly'; this.render(dt, J); this.scare(dt) }
    frameNow(J) { if (this.clip === 'hacka') { const s = J.seq.hacka; return s[Math.min(s.length - 1, Math.floor(this.ct / SEQ_STEP))] }
      return clipFrame(this.ct, J.clips[this.clip], J.fps, this.state === 'perch' || this.clip === 'flaxa') }
    render(dt, J) { const sp = this.sp, camera = ctx.cam(), cam = camera.position, P = this.P, perched = this.state === 'perch', tcx = cam.x - this.pos.x, tcz = cam.z - this.pos.z, tl = Math.hypot(tcx, tcz) || 1;
      // på stammen ses fågeln alltid i profil, vänd mot stammen (utklippet vänds ju mot kameran): riktningen följer utklippets högervektor
      const TP = perched ? P : this.clip === 'landa' ? this.path.P2 : null; // även under landningen på stam, så att riktningen inte snäpper vid sättning
      if (TP && TP.type === 'trunk') this.hd = Math.atan2(-tcx / tl, tcz / tl) + (TP.face * (TP.t ? TP.t.flip : 1) < 0 ? Math.PI : 0);
      const hx = Math.cos(this.hd), hz = Math.sin(this.hd);
      // sidovy är huvudvyn; fram/bak som stillbild när kameran står framför/bakom fågeln (bara i vanliga sittställningar)
      const plain = perched && P.type !== 'trunk' && !ANCHOR_CLIP[this.clip] && sp.stills !== false;
      this.view = plain ? viewOf(this.view, (hx * tcx + hz * tcz) / tl) : 'sida';
      let tex = null, uv = null, W = J.fm, H = J.fm, an = this.an = this.state === 'fly' ? this.flyAnchor(J) : this.anchorOf(this.clip, J);
      if (this.view !== 'sida') { const S = STILL[sp.id + '_' + this.view]; if (S) { tex = S.t; W = H = S.m; an = [S.ax, S.ay]; uv = [0, 1, 1, 0] } else this.view = 'sida' }
      if (!tex) { const e = clipNow(sp.id, this.clip); if (e) { tex = e.t; uv = frameUV(this.frameNow(J), J.cols, J.rows[this.clip]);
        if (ctx.zoomed(this)) { const px = J.fm * renderer.domElement.height / (2 * Math.max(.5, this.dist) * Math.tan(camera.fov * Math.PI / 360)); if (px > J.size * LO * 1.3) { const h = hiTex(sp.id, this.clip); if (h) tex = h } } } }
      if (!tex && !this.shown) { this.g.visible = false; return } // första bilden är inte laddad än
      this.g.visible = this.state !== 'gone' && ctx.k() < .5; // på kartan syns småfåglar inte som figurer (N10)
      // sittande: flyttas mot kameran längs siktlinjen till sin plats mellan/framför lövlagren (samma plats på skärmen, samma skenbara storlek)
      let sc = 1; if (perched && P.t) { const o = birdPlace(this.pos, cam, P.sp.typ); this.g.position.set(o.x, o.y, o.z); sc = o.scale } else this.g.position.copy(this.pos);
      if (tex) { this.shown = true; const pa = this.geo.attributes.position.array, ua = this.geo.attributes.uv.array, x0 = -an[0] * W, x1 = (1 - an[0]) * W, fl = this.view === 'sida' && sp.flyg, fb = fl ? lerp(1, an[1] - fl.legs, this.tilt) : 1, y1 = an[1] * H, y0 = (an[1] - fb) * H, vb = lerp(uv[1], uv[3], fb); // flyg: benen klipps bort i flykten
        pa[0] = x0; pa[1] = y1; pa[3] = x1; pa[4] = y1; pa[6] = x0; pa[7] = y0; pa[9] = x1; pa[10] = y0; ua[0] = uv[0]; ua[1] = uv[1]; ua[2] = uv[2]; ua[3] = uv[1]; ua[4] = uv[0]; ua[5] = vb; ua[6] = uv[2]; ua[7] = vb;
        this.geo.attributes.position.needsUpdate = true; this.geo.attributes.uv.needsUpdate = true; if (this.mat.map !== tex) this.mat.map = tex }
      // spegling efter riktningen i världen med tidshysteres (flipStep)
      const sx = (hx * tcz - hz * tcx) / tl; if (!this.fs) this.fs = { flip: sx < 0, t: 0 }; this.flip = flipStep(this.fs, sx, dt); this.mesh.scale.set((this.flip && this.view === 'sida' ? -1 : 1) * sc, sc, 1);
      this.tilt += ((FLYGKLIPP.has(this.clip) ? 1 : 0) - this.tilt) * Math.min(1, dt * 3); QA.setFromAxisAngle(Y, Math.atan2(tcx, tcz)); this.mesh.quaternion.copy(QA).slerp(camera.quaternion, this.tilt);
      if (sp.flyg) this.mesh.rotateZ((this.flip ? 1 : -1) * sp.flyg.rot * Math.PI / 180 * this.tilt) } // flaxklippet är ritat stående: kroppen lutas framåt i flykten
    scare(dt) { const sp = this.sp, d = ctx.cam().position.distanceTo(this.pos), ap0 = (this.lastD - d) / Math.max(dt, 1e-3), ap = Math.abs(ap0) > 15 ? 0 : ap0; // >15 m/s = förflyttning (karta, fall), inte att man smyger fram
      this.lastD = d; this.appr = lerp(this.appr, ap, Math.min(1, dt * 4)); this.dist = d;
      const perched = this.state === 'perch', shy = sp.shy; this.nerv = perched && (d < shy * 1.6 || (this.appr > 1.3 && d < shy * 3));
      const close = shy * (ctx.player.v < .9 ? .6 : 1); // smyger man långsamt kommer man närmare
      if (perched && !this.pin && ctx.hunting() && (d < close || (this.appr > 1.9 && d < shy * 2.2))) { this.flee(); ctx.onFlee?.(this) } }
    // andel av kroppen som syns från kameran just nu (eller från punkten cam) (löv i det främre lagret och andra utklipp skymmer)
    seen(cam = ctx.cam().position, k = ctx.k()) { const c = this.center(), P = this.P, perched = this.state === 'perch' && P.t; if (ctx.skog) return ctx.skog.seenFrac(cam, c, (this.sp.h || this.sp.len) * .3);
      return seenFrac(cam, c, (this.sp.h || this.sp.len) * .3, world.near(perched ? P.t.s : world.route.nearest(c.x, c.z).s, 30).filter(o => o.lib), k, perched ? BIRD_OFF[P.sp.typ] : 0) }
  }
  // en ny fågel väljer sittplats i update(), högst en per bildruta: en flock på fem kostade annars ~5 siktkontroller (upp till 15 ms st) i samma ruta
  const due = [];
  function add(id, s, force) { const b = new Bird(SPECIES[id], s, force); birds.push(b); b.pending = true; species(id).then(() => due.push(b)); return b }
  // en fågel på en bestämd sittplats (film och självtest); pin = flyttar sig inte och skräms inte
  function place(id, t, sp, pin = true) { const b = new Bird(SPECIES[id], t.s); birds.push(b); b.pending = true; b.pin = pin;
    return species(id).then(() => { const type = TYP[sp.typ]; b.pending = false; b.P = { type, t, i: -1, key: 'fast' + birds.length, sp: { ...sp }, y0: sp.y, face: sp.x <= t.lib.fot[0] + 2 ? 1 : -1 }; b.state = 'perch'; b.posOf(b.P, b.pos); b.startClip(pickW(b.sp.perch[type])); return b }) }
  function update(dt, t) { let b0; while ((b0 = due.shift()) && !birds.includes(b0)); // borttagen innan den hann sätta sig
    if (b0) { b0.pending = false; if (!b0.spawn()) { b0.state = 'gone'; console.warn('diorama: ingen synlig sittplats för ' + b0.sp.id + ' vid s=' + b0.slot) } }
    for (const b of birds) if (!b.pending && b.state !== 'gone') b.update(dt, t); else if (b.state === 'gone') b.g.visible = false }
  // ponytail: högst ARTER arter med uppladdade klipp – alla klipp samtidigt blev 47 atlaser (~200 MB textur), för mycket för iPhone 12.
  // En art utan levande fågel frigörs och laddas om nästa gång man möter den (samma mönster som bitarna av leden). Bara färdigladdade arter frigörs.
  const ARTER = 4;
  const dropSpecies = id => { for (const o of Object.values(CT[id] || {})) o.v?.t.dispose(); delete CT[id]; delete ANIMP[id]; delete ANIMJ[id];
    for (const v of ['fram', 'bak']) { const r = STILL[id + '_' + v]; if (r) { r.t.dispose(); delete STILL[id + '_' + v] } } };
  function prune() { const live = new Set(birds.map(b => b.sp.id));
    const loss = Object.keys(CT).filter(id => !live.has(id) && ANIMJ[id]?.klar);
    while (Object.keys(CT).length > ARTER && loss.length) dropSpecies(loss.shift()) }
  const remove = b => { FLOCK.delete(b.slot); const i = birds.indexOf(b); if (i >= 0) birds.splice(i, 1); b.dispose(); prune() }; // fågeln är långt bakom gubben: frigör den
  return { Bird, birds, add, place, remove, update, species, ANIMJ, STILL, CT };
}
