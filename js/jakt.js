// Jaktläget: artdata och ren logik utan WebGL, så att tests/jakt.html kan testa den. Används av jaktprov.html.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// Arter (N3, godkända enligt N4). len = spellängd (×1,3 verklig, artbladen), span = vingbredd i spelet.
// flyg: flaxklippet är ritat stående (småfåglarna bland de nya arterna; trana, grågås, skrattmås och havsörn har riktiga flygklipp) – i flykten lutas kroppen rot grader framåt och benen (legs = andel av rutan) klipps bort. sink: står i vattnet med benen under ytan (m).
// perch: sittplatstyp -> beteende(klipp) -> vikt. Klippnamnen skiljer sig per art (picka/fodosok), så allt går via den här tabellen.
export const FLIGHT = ['lyft', 'flaxa', 'landa'];
export const SPECIES = {
  talgoxe: { id: 'talgoxe', name: 'Talgoxe', lat: 'Parus major', rar: 'Vanlig', rc: '--r-vanlig', len: .18, span: .31, ref: 'vila', shy: 4, speed: 6, hear: 40,
    trees: ['al', 'bjork', 'salg', 'ronn', 'hagg'], call: 'talgoxe_sang',
    perch: { edge: { vila: 3, titta: 3, picka: 3, hoppa: 1, rufsa: 1 }, inside: { vila: 2, titta: 3, picka: 2, rufsa: 1 } } },
  blames: { id: 'blames', name: 'Blåmes', lat: 'Cyanistes caeruleus', rar: 'Vanlig', rc: '--r-vanlig', len: .16, span: .25, ref: 'vila', shy: 4, speed: 6, hear: 35,
    trees: ['bjork', 'salg', 'al'], call: 'blames_sang',
    perch: { edge: { vila: 2, titta: 3, fodosok: 3, rufsa: 1 }, inside: { vila: 2, titta: 2, fodosok: 2 }, under: { hanga: 1 } } },
  bofink: { id: 'bofink', name: 'Bofink', lat: 'Fringilla coelebs', rar: 'Vanlig', rc: '--r-vanlig', len: .20, span: .34, ref: 'vila', shy: 5, speed: 7, hear: 50,
    trees: ['gran', 'bjork', 'al'], call: 'bofink_sang', sing: 'sjunga',
    perch: { edge: { vila: 2, titta: 2, fodosok: 1, rufsa: 1, sjunga: 2 }, ground: { fodosok: 4, titta: 2, vila: 1 } } },
  grasand: { id: 'grasand', name: 'Gräsand', lat: 'Anas platyrhynchos', rar: 'Vanlig', rc: '--r-vanlig', len: .75, span: 1.17, ref: 'simma', shy: 12, speed: 12, hear: 70,
    water: true, call: 'grasand_lock', swim: .18,
    perch: { water: { simma: 4, vila: 2, titta: 2, fodosok: 2, rufsa: 1 } } },
  sangsvan: { id: 'sangsvan', name: 'Sångsvan', lat: 'Cygnus cygnus', rar: 'Vanlig', rc: '--r-vanlig', len: 1.95, span: 3.0, ref: 'simma', shy: 25, speed: 14, hear: 160,
    water: true, call: 'sangsvan_lock', swim: .3,
    perch: { water: { simma: 4, vila: 2, titta: 2, fodosok: 2, rufsa: 1 } } },
  storre_hackspett: { id: 'storre_hackspett', name: 'Större hackspett', lat: 'Dendrocopos major', rar: 'Ovanlig', rc: '--r-ovanlig', len: .31, span: .52, ref: 'klattra', refAxis: 'h', shy: 5, speed: 7, hear: 60,
    trees: ['gran', 'bjork', 'al', 'torraka'], drum: ['storre_hackspett_trumning', 'sfx/hackspett_trumning_lang'], stills: false,
    perch: { trunk: { klattra: 2, hacka: 3 } } },
  // 9 nya arter (atlaser i anim/, vikt/flock/miljö i species/arter.json). Inga fram/bak-stillbilder än → stills:false. len/span = verklig storlek ×1,3.
  notvacka: { id: 'notvacka', flyg: { rot: 35, legs: .07 }, name: 'Nötväcka', lat: 'Sitta europaea', rar: 'Vanlig', rc: '--r-vanlig', len: .18, span: .33, ref: 'vila', shy: 5, speed: 7, hear: 40, stills: false,
    trees: ['gran', 'bjork', 'al'], call: 'notvacka_sang',
    perch: { edge: { vila: 2, titta: 3, fodosok: 3, rufsa: 1 }, inside: { vila: 2, titta: 2, fodosok: 2 } } },
  rodhake: { id: 'rodhake', flyg: { rot: 35, legs: .07 }, name: 'Rödhake', lat: 'Erithacus rubecula', rar: 'Vanlig', rc: '--r-vanlig', len: .18, span: .28, ref: 'vila', shy: 4, speed: 6, hear: 35, stills: false,
    trees: ['gran', 'bjork', 'al', 'hagg'], call: 'rodhake_sang',
    perch: { edge: { vila: 3, titta: 3, fodosok: 2, rufsa: 1 }, inside: { vila: 2, titta: 2 } } },
  lovsangare: { id: 'lovsangare', flyg: { rot: 35, legs: .07 }, name: 'Lövsångare', lat: 'Phylloscopus trochilus', rar: 'Vanlig', rc: '--r-vanlig', len: .14, span: .22, ref: 'vila', shy: 4, speed: 6, hear: 35, stills: false,
    trees: ['bjork', 'salg', 'al'], call: 'lovsangare_sang',
    perch: { edge: { vila: 2, titta: 3, fodosok: 3, rufsa: 1 }, inside: { vila: 2, titta: 2, fodosok: 2 } } },
  savsparv: { id: 'savsparv', flyg: { rot: 35, legs: .07 }, name: 'Sävsparv', lat: 'Emberiza schoeniclus', rar: 'Vanlig', rc: '--r-vanlig', len: .20, span: .29, ref: 'vila', shy: 5, speed: 6, hear: 40, stills: false,
    trees: ['vass', 'salg'], call: 'savsparv_sang',
    perch: { edge: { vila: 3, titta: 3, fodosok: 2, rufsa: 1 } } },
  gragas: { id: 'gragas', sink: .17, name: 'Grågås', lat: 'Anser anser', rar: 'Vanlig', rc: '--r-vanlig', len: 1.0, span: 2.1, ref: 'vila', shy: 14, speed: 12, hear: 80, stills: false,
    shore: true, vad: .25, call: 'gragas_lock', // står på stranden eller en ö; ibland i vattnet alldeles intill land
    perch: { water: { vila: 3, titta: 3, fodosok: 3, rufsa: 1 } } },
  skrattmas: { id: 'skrattmas', name: 'Skrattmås', lat: 'Chroicocephalus ridibundus', rar: 'Vanlig', rc: '--r-vanlig', len: .47, span: 1.25, ref: 'vila', shy: 10, speed: 10, hear: 70, stills: false,
    air: { h: [7, 16], r: [9, 22] }, call: 'skrattmas_lock', // miljö luft: kretsar över vatten och vass (höjd och radie i meter)
    perch: { air: { flaxa: 1 } } },
  trana: { id: 'trana', sink: .2, name: 'Trana', lat: 'Grus grus', rar: 'Ovanlig', rc: '--r-ovanlig', len: 1.4, span: 2.9, ref: 'vila', shy: 30, speed: 12, hear: 120, stills: false,
    shore: true, call: 'trana_lock', air: { h: [30, 45], r: [50, 100], andel: .5, flock: [4, 8], plog: true }, // står på land vid vattnet (aldrig i det); varannan gång flyger en flock över i plog
    perch: { water: { vila: 2, titta: 3, fodosok: 3, rufsa: 1 }, air: { flaxa: 1 } } },
  rosenfink: { id: 'rosenfink', flyg: { rot: 35, legs: .07 }, name: 'Rosenfink', lat: 'Carpodacus erythrinus', rar: 'Sällsynt', rc: '--r-sallsynt', len: .20, span: .33, ref: 'vila', shy: 5, speed: 7, hear: 45, stills: false,
    trees: ['salg', 'hagg', 'bjork'], call: 'rosenfink_sang',
    perch: { edge: { vila: 2, titta: 3, fodosok: 1, rufsa: 1 }, inside: { vila: 2, titta: 2 } } },
  // Våg 1 (Arvids lista 2026-12-08, Veras atlaser): sex småfåglar. Lägen: vila, titta, födosök, rufsa, flaxa, lyft, landa. Trädkryparen sitter lodrätt på stammen.
  talltita: { id: 'talltita', flyg: { rot: 35, legs: .07 }, name: 'Talltita', lat: 'Poecile montanus', rar: 'Vanlig', rc: '--r-vanlig', len: 0.16, span: 0.25, ref: 'vila', shy: 4, speed: 6, hear: 35, stills: false,
    trees: ['gran', 'tall', 'bjork', 'al', 'salg'],
    perch: { edge: { vila: 2, titta: 3, fodosok: 3, rufsa: 1 }, inside: { vila: 2, titta: 2, fodosok: 2 } } },
  svartmes: { id: 'svartmes', flyg: { rot: 35, legs: .07 }, name: 'Svartmes', lat: 'Periparus ater', rar: 'Vanlig', rc: '--r-vanlig', len: 0.15, span: 0.23, ref: 'vila', shy: 4, speed: 6, hear: 35, stills: false,
    trees: ['gran', 'tall'],
    perch: { edge: { vila: 2, titta: 3, fodosok: 3, rufsa: 1 }, inside: { vila: 2, titta: 2, fodosok: 2 } } },
  tradkrypare: { id: 'tradkrypare', flyg: { rot: 80, legs: .07 }, name: 'Trädkrypare', lat: 'Certhia familiaris', rar: 'Vanlig', rc: '--r-vanlig', len: 0.16, span: 0.25, ref: 'vila', refAxis: 'h', shy: 4, speed: 6, hear: 35, stills: false,
    trees: ['gran', 'tall', 'bjork', 'al', 'torraka'],
    perch: { trunk: { vila: 1, titta: 2, fodosok: 4, rufsa: 1 } } },
  kungsfagel: { id: 'kungsfagel', flyg: { rot: 35, legs: .07 }, name: 'Kungsfågel', lat: 'Regulus regulus', rar: 'Vanlig', rc: '--r-vanlig', len: 0.12, span: 0.19, ref: 'vila', shy: 3, speed: 6, hear: 30, stills: false,
    trees: ['gran', 'tall'],
    perch: { edge: { vila: 1, titta: 3, fodosok: 4, rufsa: 1 }, inside: { vila: 2, titta: 2, fodosok: 3 } } },
  domherre: { id: 'domherre', flyg: { rot: 35, legs: .07 }, name: 'Domherre', lat: 'Pyrrhula pyrrhula', rar: 'Vanlig', rc: '--r-vanlig', len: 0.21, span: 0.34, ref: 'vila', call: 'domherre_lock', shy: 5, speed: 7, hear: 45, stills: false,
    trees: ['gran', 'ronn', 'bjork', 'hagg'],
    perch: { edge: { vila: 3, titta: 3, fodosok: 3, rufsa: 1 }, inside: { vila: 2, titta: 2 } } },
  koltrast: { id: 'koltrast', flyg: { rot: 35, legs: .07 }, name: 'Koltrast', lat: 'Turdus merula', rar: 'Vanlig', rc: '--r-vanlig', len: 0.32, span: 0.48, ref: 'vila', shy: 6, speed: 8, hear: 60, stills: false,
    trees: ['gran', 'bjork', 'al', 'hagg', 'ronn'],
    perch: { edge: { vila: 3, titta: 3, fodosok: 2, rufsa: 1 }, inside: { vila: 2, titta: 2 } } },
  havsorn: { id: 'havsorn', name: 'Havsörn', lat: 'Haliaeetus albicilla', rar: 'Mycket sällsynt', rc: '--r-episk', len: 1.1, span: 3.0, ref: 'vila', shy: 40, speed: 9, hear: 150, stills: false, style: 'soar',
    air: { h: [28, 45], r: [30, 48], fiska: [45, 100] }, call: 'havsorn_lat', // miljö luft: kretsar högt över sjön, glider mest och flaxar ibland
    perch: { air: { glida: 4, flaxa: 1 } } },
};
// klipp med eget ankare (inte fötterna): klätterställning på stam och upp och ned under en kvist
export const ANCHOR_CLIP = { klattra: 'claw', hacka: 'claw', hanga: 'top' };

export const behaviours = sp => [...new Set(Object.values(sp.perch || {}).flatMap(o => Object.keys(o)))];
export const clipsOf = sp => sp.v1 ? [] : [...new Set([...behaviours(sp), ...FLIGHT])];

export function pickW(w, r = Math.random()) { // viktad slump
  const e = Object.entries(w), tot = e.reduce((a, [, v]) => a + v, 0); let x = r * tot;
  for (const [k, v] of e) { if ((x -= v) < 0) return k } return e[e.length - 1][0];
}

// atlasruta: index i -> uv [u0,vTopp,u1,vBotten] (texturen har flipY, v=1 överst)
export function frameUV(i, cols, rows) {
  const c = i % cols, r = Math.floor(i / cols);
  return [c / cols, 1 - r / rows, (c + 1) / cols, 1 - (r + 1) / rows];
}
// ruta i ett klipp vid tiden t (klippets egen bildfrekvens, ingen sin-växling)
export const clipFrame = (t, n, fps, loop = true) => { const i = Math.floor(t * fps); return loop ? i % n : Math.min(n - 1, i) };
export const clipLen = (n, fps) => n / fps;
// hackspettens hacka: seq spelas med ~50 ms per steg; ljud när en träffruta (hits) börjar
export const SEQ_STEP = .05;
export const hitSteps = (seq, hits) => seq.map((f, i) => hits.includes(f) && (i === 0 || !hits.includes(seq[i - 1])) ? i : -1).filter(i => i >= 0);

// Flygprofil: lyft (startar i stillhet och accelererar efter 35 %) → flaxa (konstant fart) → landa (bromsar under 60 %, sedan still).
// Ger sträckan s(t) längs banan; fötterna är kontinuerliga eftersom s är kontinuerlig och alla tre klippen har samma fotankare.
// Korta flygningar sänker farten så att flaxfasen alltid varar minst tcMin s (annars bara lyft+landa, jaktvarv 1).
export const TC_MIN = .5;
export function flightPlan(D, v, tL, tA, tcMin = TC_MIN) {
  const k0 = .35 * tL, kA = .6 * tA; let dL = .5 * v * (tL - k0), dA = .5 * v * kA;
  if (dL + dA + v * tcMin > D) { v = D / (.5 * (tL - k0) + .5 * kA + tcMin); dL = .5 * v * (tL - k0); dA = .5 * v * kA }
  const tc = (D - dL - dA) / v;
  return { D, v, tL, tA, k0, kA, dL, dA, tc, T: tL + tc + tA };
}
export function flightAt(F, t) {
  const { v, tL, tA, k0, kA, dL, tc, D } = F;
  if (t < tL) { const u = Math.max(0, t - k0), a = v / (tL - k0); return { s: .5 * a * u * u, phase: 'lyft', pt: t } }
  if (t < tL + tc) return { s: dL + v * (t - tL), phase: 'flaxa', pt: t - tL };
  const u = Math.min(t - tL - tc, tA), w = Math.min(u, kA), a = v / kA;
  return { s: Math.min(D, dL + v * tc + v * w - .5 * a * w * w), phase: 'landa', pt: u, done: t - tL - tc >= tA };
}

// Gång (N7): linjär acceleration – målfarten nås på T s (0,15); inbromsning lika hård som från full springfart, så stopp tar ≤T s utan glidning
export function approach(v, tgt, dt, T = .15, vmax = 3.4) { const up = Math.abs(tgt) > Math.abs(v) && tgt * v >= 0, a = (up ? Math.abs(tgt) : vmax) / T; return v + clamp(tgt - v, -a * dt, a * dt) }
export const GAIT = { walk: { v: 1.4, stride: .7, bob: .03, roll: .012 }, run: { v: 3.4, stride: 1.05, bob: .05, roll: .02 }, sneak: { v: .56, stride: .45, bob: .012, roll: .006 } };
// huvudgung styrs av stegfasen ph (+= sträcka/steglängd), inte av tiden: lägst vid varje fotisättning (ph heltal), rullning växlar per steg
export function gait(ph) { return { y: -.5 * Math.cos(2 * Math.PI * ph), roll: Math.sin(Math.PI * ph), step: Math.floor(ph) } }

// Sidovy/fram/bak och spegling i världen med hysteres. h = fågelns riktning, cr = kamerans högervektor, tc = riktning mot kameran (horisontellt).
export function flipOf(prev, hDotRight, th = .15) { return hDotRight > th ? false : hDotRight < -th ? true : prev }
// spegling med tidshysteres: byter först när riktningen pekat åt andra hållet (|x|>th) i hold s. Rakt mot/från kameran (|x|≤th) behålls bilden.
// st = {flip, t}. Ger högst ett byte per riktningsbyte och inga byten när fågeln står still (riktningen ändras inte).
export function flipStep(st, x, dt, th = .01, hold = .08) {
  const want = x > th ? false : x < -th ? true : st.flip;
  if (want !== st.flip) { st.t += dt; if (st.t >= hold - 1e-9) { st.flip = want; st.t = 0 } } else st.t = 0;
  return st.flip;
}
export function viewOf(prev, hDotCam) {
  if (hDotCam > .8 || (prev === 'fram' && hDotCam > .65)) return 'fram';
  if (hDotCam < -.8 || (prev === 'bak' && hDotCam < -.65)) return 'bak';
  return 'sida';
}

// Bildanalys av en ruta (RGBA, w×h): avgränsning av ogenomskinliga pixlar och klätterankare
export function bbox(d, w, h, x0 = 0, y0 = 0, W = w) {
  let a = w, b = -1, c = h, e = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[((y0 + y) * W + x0 + x) * 4 + 3] > 127) { if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > e) e = y }
  return b < 0 ? null : { x0: a / w, x1: (b + 1) / w, y0: c / h, y1: (e + 1) / h };
}
// klor: mest högra ogenomskinliga punkten i mittbandet (fågeln är vänd åt höger mot stammen)
export function clawPoint(d, w, h, x0 = 0, y0 = 0, W = w) {
  let bx = -1, by = 0;
  for (let y = Math.floor(h * .35); y < h * .8; y++) for (let x = w - 1; x > bx; x--) if (d[((y0 + y) * W + x0 + x) * 4 + 3] > 127) { bx = x; by = y; break }
  return [(bx + 1) / w, by / h];
}
// kvisten för upp-och-ned-hängning: översta ogenomskinliga punkten
export function topPoint(d, w, h, x0 = 0, y0 = 0, W = w) {
  for (let y = 0; y < h; y++) { let s = 0, n = 0; for (let x = 0; x < w; x++) if (d[((y0 + y) * W + x0 + x) * 4 + 3] > 127) { s += x; n++ } if (n) return [(s / n + .5) / w, y / h] }
  return [.5, 0];
}
