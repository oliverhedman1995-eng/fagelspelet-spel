// 3D-skogen i jaktläget (Oliver 2026-12-07, demo 5): träden är riktiga 3D-objekt (js/trad3d.js) med lövklungor på fasta punkter, skogsgolv med
// död ved (js/mark3d.js), himmel med moln och sol efter tid på dygnet. Samma plantering som kartan (js/varld.js), så träden står där kartans utklipp står.
// Skogen byggs i bitar om TILE meter längs leden, ett litet steg per bildruta: nära gubben i full detalj, längre bort enklare, bortom REACH inget (diset).
// Kartan ritas som förut med utklippen (js/diorama.js); 3D-skogen visas när kameran är nere i ögonhöjd (k < .5).
import { rng, hash2 } from './trad.js';
import { grow } from './trad3d.js';
import { forestFloor } from './mark3d.js';
import { DECK, EYE, CHUNK, deckAt, bridgeU } from './varld.js';

export const MAP_SQ = .55;                       // kartan ritar samma 3D-skog, hoptryckt så här mycket på höjden (så att kronorna inte skymmer gubben)
export const TILE = 25, NEAR = 24, REACH = 62, FOG_D = 1 / 48;
export const TIDER = ['morgon', 'middag', 'kvall'], TIDNAMN = { morgon: 'Morgon', middag: 'Middag', kvall: 'Kväll' };
// Solens läge styr himlens färger, molnens ljusa sida, disets ton, ljusets färg och skuggornas riktning och längd. −z är norr: morgonsol i nordost, kvällssol i nordväst, middagssol i söder.
export const TOD = { morgon: { sun: [.34, .3, -.9], col: '#ffdc9a', k: 1.1, hemi: '#dfe8f2', hk: .78, fog: '#dbe6e4', glow: '#ffe9b0', top: '#5f9fd6', mid: '#b9d8ea', warm: .85 },
  middag: { sun: [.32, .86, .4], col: '#fff6e2', k: 1.05, hemi: '#eef4ff', hk: .95, fog: '#c6dcea', glow: '#fff4d6', top: '#3f8fdc', mid: '#9ccbee', warm: .3 },
  kvall: { sun: [-.62, .17, -.77], col: '#ffb46a', k: 1.15, hemi: '#cfd2ea', hk: .66, fog: '#e6d2c4', glow: '#ffc27a', top: '#6a86c4', mid: '#e8c8b4', warm: 1 } };
// höjd [min, max] och kronbredd (andel av höjden) per art; kortstorlek per art för OpenArt-arken; bark [lager, ljushet]
const SIZE = { bjork: [8.5, 13.5, .62], al: [9, 13, .55], gran: [13, 20, .34], tall: [15, 19, .42], salg: [6, 11, .75], hagg: [3, 5, .9], ronn: [5, 9, .6] };
const KS = { bjork: .78, salg: .8, ronn: 1.1, tall: 1.1 }, BARK = ['al', 'bjork_o', 'gran_o', 'tall_o'], BK = { al: [0, 1], bjork: [1, 1], gran: [2, 1], tall: [3, 1], salg: [0, 1.15], hagg: [0, .8], ronn: [0, 1.35] };
const LOV = ['al', 'bjork', 'gran', 'hagg', 'ronn', 'salg', 'tall'], PUFF = 1.25;
const PLANTS = ['grastuva.png', 'ormbunke.png', 'blabar.png', 'diorama/sten_bak.webp', 'diorama/buske_2_bak.webp', 'diorama/vass_bak.webp'], HS = [[.35, .6], [.45, 1.1], [.3, .45], [.7, 1.1], [1.6, 2.4], [1.3, 1.9]];
const VASS_SITT = [[360, 11], [327, 86], [150, 177], [436, 223]], VASS_WH = [667, 1200]; // sittplatserna på vassutklippet (assets/diorama/sprites.json)
const SKOG = 0, ANG = 1, VASS = 2, VATTEN = 3; // rutnat.js T
const SIKT_DS = [0, -3, 3, -6, 6, -9, 9];
const nz = (x, z, s) => .5 + .25 * (Math.sin(x * .13 + s) * Math.cos(z * .11 - s * 1.7) + Math.sin(x * .05 - z * .07 + s * 2.3));

// Trädet på planteringsposten o: art ur planteringen, ålder och skick slumpat per plats (unga smala, vuxna, enstaka gamla grova; var tionde död,
// en del lutar). Var tredje trädplats är återväxt (småträd), och en del buskplatser blir sälg-, rönn- eller häggbuskar. null = inget träd här.
export const FRI = []; // { x, z, r }: ytor där inget växer (gömslet, rastplatsen)
const fritt = (x, z) => FRI.some(f => (x - f.x) ** 2 + (z - f.z) ** 2 < f.r * f.r);
export function itemOf(o) {
  if (fritt(o.x, o.z)) return null;
  if (o._it !== undefined) return o._it;
  const R = rng(hash2(o.x, o.z, 3)), rr = (a, b) => a + R() * (b - a), { x, z } = o; let it = null;
  if (o.tree) { const name = SIZE[o.art] ? o.art : 'bjork', [h0, h1, wk] = SIZE[name];
    if (R() < .3) { const h = rr(1.2, 3.6); it = { name, x, z, h, w: Math.min(h * wk * rr(.9, 1.2), (o.d - 1) * 2), real: true, puff: PUFF, dens: 1, lean: [rr(-.08, .08), rr(-.08, .08)] } }
    else { const a = R(), old = a > .88, young = a < .4, hk = young ? rr(.4, .75) : old ? rr(1, 1.2) : 0, hm = R(), h = hk ? (young ? h0 : h1) * hk : h0 + hm * (h1 - h0);
      it = { name, x, z, h, dens: 1, real: true, puff: PUFF, w: h * wk * (name === 'bjork' ? rr(.85, 1.15) : rr(.6, .85)) * (old ? 1.2 : young ? .9 : 1),
        thick: old ? rr(1.2, 1.45) : young ? rr(.75, .95) : rr(.9, 1.15), c0k: name === 'gran' ? rr(2, 7) : name === 'tall' ? 1 : name === 'bjork' ? rr(.7, 1.3) : rr(1.2, 2.2),
        lean: R() < .22 ? [rr(-.13, .13), rr(-.13, .13)] : [rr(-.02, .02), rr(-.02, .02)], dead: R() < .1 ? (R() < .45 ? rr(.12, .4) : rr(.65, 1)) : 0 } } }
  else if (o.art === 'buske' && R() < .1) { const h = rr(2.5, 4.5), w = h * rr(.8, 1); if (o.d > 1.4 + w / 2) it = { name: R() < .5 ? 'salg' : R() < .5 ? 'ronn' : 'hagg', x, z, h, w, puff: PUFF, dens: 1 } }
  return o._it = it;
}
const lodOf = (o, it, near) => near ? (o.d < (it.h < 5 ? 5 : 7.5) ? 0 : o.d < 18 ? 1 : 2) : o.d < 7.5 ? 1 : 2;

// Årstid (Oliver 2026-12-08): filer som står i assets/skog3d/sasong.json för årstiden byts mot sin årstidsvariant (namn_<årstid>.webp, OpenArt).
// Det som saknar eget ark får en platshållartoning i shadern: höst = gula och orange lövträd, vinter = kala lövträd och snö på barr, vår = ljust späda löv och vit hägg.
const BARR = [2, 6]; // gran och tall i LOV
export function createSkog({ THREE, scene, world, tid = 'morgon', base = '', sasong = 'sommar', egna = new Set() }) {
  const sf = (p, ext = 'webp') => `assets/${p}${egna.has(p) ? '_' + sasong : ''}.${ext}`, lovFil = n => 'skog3d/lov_' + (n === 'gran' ? 'gran2' : n) + '_o';
  const ar = (xs, v = 'vI') => '(' + (xs.map(i => `abs(${v}-${i}.)<.5`).join('||') || 'false') + ')', ejEgen = (fil, n) => [...Array(n).keys()].filter(i => !egna.has(fil(i)));
  const TONL = ejEgen(i => lovFil(LOV[i]), LOV.length), TONV = ejEgen(i => PLANTS[i].replace(/\.\w+$/, ''), PLANTS.length);
  const SLOV = { host: `if(${ar(TONL.filter(i => !BARR.includes(i)))}){ float l=dot(c.rgb,vec3(.3,.6,.1)), t=fract(sin(dot(floor(vW.xz/4.),vec2(12.9,78.2)))*43758.5); c.rgb=mix(c.rgb,l*mix(vec3(2.2,1.55,.25),${'abs(vI-4.)<.5?vec3(2.3,.6,.15):vec3(2.2,1.,.2)'},t),.85); }`,
    vinter: `if(${ar(TONL.filter(i => BARR.includes(i)))}) c.rgb=mix(c.rgb,vec3(.93,.96,1.),.8*smoothstep(.45,.85,fract(vUv.y*2.)));`,
    var: `if(${ar(TONL.filter(i => !BARR.includes(i)))}){ c.rgb=mix(c.rgb,c.rgb*vec3(1.2,1.22,.55)+vec3(.05,.07,0.),.8); if(abs(vI-3.)<.5) c.rgb=mix(c.rgb,vec3(1.),.6*smoothstep(.25,.55,dot(c.rgb,vec3(.33)))); }` }[sasong] || '';
  const SVAXT = { host: `if(${ar(TONV.filter(i => [0, 1, 4].includes(i)))}){ float l=dot(c.rgb,vec3(.3,.6,.1)); c.rgb=mix(c.rgb,l*vec3(1.8,1.2,.4),.7); }`,
    vinter: `if(${ar(TONV)}) c.rgb=mix(c.rgb,vec3(.94,.96,1.),(vI>4.5?.3:.75)*smoothstep(.25,.85,vUv.y));`, var: `if(${ar(TONV.filter(i => i < 3))}) c.rgb*=vec3(1.08,1.15,.8);` }[sasong] || '';
  const grid = world.grid, route = world.route, T = TOD[tid] || TOD.morgon, SUN = new THREE.Vector3(...T.sun).normalize(), hw = grid.spangW / 2;
  const V3 = THREE.Vector3, f3 = c => new THREE.Color(c).toArray().map(v => v.toFixed(3)).join(','), S3 = SUN.toArray().map(v => v.toFixed(3)).join(',');
  // Dis som i en målad bakgrund: tätare nere vid marken, nära = varmt och mättat, långt bort = ljust och blekt, varmare mot solen.
  // Samma kod i trädens, markens och fåglarnas shaders; inbyggda material får den via ShaderChunk och följer scene.fog.density (0 på kartan).
  const FOGV = `vec3 fogW(vec4 mv){ mat3 m=mat3(viewMatrix); vec3 p=mv.xyz-viewMatrix[3].xyz; return vec3(dot(m[0],p),dot(m[1],p),dot(m[2],p)); }`;
  // Kamerans plats räknas ur viewMatrix: three.js fyller bara i cameraPosition för en del material (inte MeshBasic/Lambert).
  const fogF = D => `vec3 fogApply(vec3 c, vec3 w){ vec3 cp=-(viewMatrix[3].xyz*mat3(viewMatrix)), v=w-cp; float dist=length(v), k=.07, dy=w.y-cp.y, dn=${D}, on=min(1.,dn*48.);
  float hf=abs(dy)>.05?(exp(-k*cp.y)-exp(-k*w.y))/(k*dy):exp(-k*cp.y);
  float d=dist*dn, f=1.-exp(-d*d*hf*1.35);
  float near=1.-smoothstep(4.,30.,dist); c*=mix(vec3(1.),vec3(1.06,1.02,.93),near*on); float l=dot(c,vec3(.3,.59,.11)); c=mix(c,vec3(l),.3*on*smoothstep(12.,60.,dist));
  vec3 fc=mix(vec3(${f3('#e9e6c8')}),vec3(${f3(T.fog)}),smoothstep(6.,50.,dist)); float sun=max(0.,dot(normalize(v.xz+1e-4),normalize(vec2(${SUN.x.toFixed(3)},${SUN.z.toFixed(3)}))));
  fc=mix(fc,vec3(${f3(T.glow)}),${T.warm.toFixed(2)}*sun*sun*sun); return mix(c,fc,f); }`;
  const FOGF = fogF(`(${FOG_D.toFixed(5)}*uMapF)`); // uMapF: 1 i jaktläget, 0 på kartan (ingen dis där, som marken)
  const SKY = `vec3 skyCol(vec3 d){ const vec3 S=vec3(${S3}); float h=max(d.y,0.), s=max(dot(normalize(d),S),0.), sx=max(0.,dot(normalize(d.xz+1e-4),normalize(S.xz)));
  vec3 hor=mix(vec3(${f3(T.fog)}),vec3(${f3(T.glow)}),${T.warm.toFixed(2)}*sx*sx*sx), c=mix(vec3(${f3(T.mid)}),vec3(${f3(T.top)}),pow(h,.55)); c=mix(hor,c,smoothstep(0.,.24,h));
  c+=vec3(${f3(T.glow)})*(.3*pow(s,6.)+.55*pow(s,48.)); return mix(c,vec3(1.,.98,.9),smoothstep(.9990,.9996,s)); }`; // gradient efter solhöjd, varm horisont mot solen, halo och solskiva
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogW;\n' + FOGV + '\n#endif';
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogW=fogW(mvPosition);\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nvarying vec3 vFogW; uniform float fogDensity;\n' + fogF('fogDensity') + '\n#endif';
  THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb=fogApply(gl_FragColor.rgb,vFogW);\n#endif';
  // markens och spångens ljus (de ritas utan lampor): himmelsljuset + solen mot en vågrät yta, som demots belysta mark
  const hemi = new THREE.Color(T.hemi), sunC = new THREE.Color(T.col), light0 = [0, 1, 2].map(i => hemi.toArray()[i] * T.hk + sunC.toArray()[i] * T.k * SUN.y);
  // Spång och mark ska inte byta färg över dagen: tonen följer tiden på dygnet, men ljusstyrkan dämpas mot morgonens (middagssolen bleker annars träet)
  const lum = c => (c[0] + c[1] + c[2]) / 3, LREF = lum([.87, .91, .95].map((v, i) => v * TOD.morgon.hk + new THREE.Color(TOD.morgon.col).toArray()[i] * TOD.morgon.k * TOD.morgon.sun[1] / Math.hypot(...TOD.morgon.sun))), light = light0.map(v => v * (LREF + (lum(light0) - LREF) * .3) / lum(light0));

  const G = new THREE.Group(); G.visible = false; scene.add(G);
  G.add(new THREE.HemisphereLight(T.hemi, '#6f7d3c', T.hk)); const sun = new THREE.DirectionalLight(T.col, T.k); sun.position.copy(SUN); G.add(sun);
  const U = { uCam: { value: new V3() }, uFogD: { value: FOG_D }, uTime: { value: 0 }, uSY: { value: 1 }, uMapF: { value: 1 } };

  // ---------- kort: lövklungor (vända mot kameran runt sin fasta mittpunkt) och markväxter (stående, vrids runt lodaxeln) ----------
  // Alla lövarter ritas i ett anrop per bit och alla markväxter i ett: texturerna ligger som ett fält i materialet och kortet bär sitt index
  // (löv: aT.y = art·4 + ruta, växter: aT.z = växt).
  const VS = `attribute vec4 aC; attribute vec3 aT; uniform vec3 uCam; uniform float uTime, uSY; varying vec2 vUv; varying float vL, vI; varying vec3 vW;
${FOGV}
void main(){ vec3 c=aC.xyz; float ph=c.x*.37+c.z*.29;
#if CYL
  vec3 f=uCam-c; f.y=0.; f=normalize(f); vec3 r=vec3(f.z,0.,-f.x); float up=position.y+.5;
  vec3 p=c+r*position.x*aC.w*aT.y+vec3(0.,up*aC.w,0.); p.xz+=vec2(sin(uTime*.9+ph*2.),cos(uTime*.7+ph))*.008*up*up*aC.w*aC.w; // nära marken blåser det knappt: bara höga strån rör sig lite
  vec4 mv=modelViewMatrix*vec4(p,1.); vUv=uv; vI=aT.z;
#else
  float wk=smoothstep(.5,14.,c.y)*(.3+.7*(.5+.5*sin(uTime*.19+c.x*.045+c.z*.03))); // vinden: nästan noll vid marken, mest i topparna, i långsamma byar
  c.x+=(sin(uTime*.5+ph*.12)*.16+sin(uTime*1.3+ph*3.)*.03)*wk; c.z+=(cos(uTime*.4+ph*.12)*.12+cos(uTime*1.1+ph*2.)*.025)*wk;
  vec4 mv=modelViewMatrix*vec4(c,1.); float a=aT.z+sin(uTime*1.2+ph*5.)*.07*wk, cs=cos(a), sn=sin(a); mv.xy+=mat2(cs,sn,-sn,cs)*vec2(position.x,position.y*pow(uSY,.4))*aC.w; // kartan: skogen är hoptryckt på höjden (uSY), kronorna bredare i stället
  float ti=mod(aT.y,4.),col=mod(ti,2.),row=floor(ti/2.); vUv=vec2((col+uv.x)*.5,1.-(row+1.-uv.y)*.5); vI=floor(aT.y/4.);
#endif
  gl_Position=projectionMatrix*mv; vL=aT.x; vW=fogW(mv);
#if !CYL
  vL+=.75*pow(max(0.,dot(normalize(c-uCam),vec3(${S3}))),3.); // motljus: löven mot solen lyser igenom
#endif
}`;
  const FS = n => `uniform float uMapF; uniform sampler2D map[${n}]; varying vec2 vUv; varying float vL, vI; varying vec3 vW;
${FOGF}
void main(){
#if CYL
  float b=0.;
#else
  float b=1.6*smoothstep(12.,42.,length(vW-cameraPosition)); // långt bort: suddigare ruta i stället för grynig
#endif
  vec4 c; ${[...Array(n)].map((_, i) => (i < n - 1 ? `if(vI<${i}.5) ` : '') + `c=texture2D(map[${i}],vUv,b);`).join(' else ')}
  if(c.a<.2) discard;
#if CYL
  ${SVAXT}
  vec3 col=c.rgb*vL;
#else
  ${SLOV}
  vec3 col=c.rgb*mix(vec3(.5,.6,.7),vec3(${sunC.toArray().map((v, i) => (v * [1.2, 1.12, 1.02][i]).toFixed(3)).join(',')}),min(vL,1.5))*(1.+.45*(1.-uMapF)); // kronans ljus: solens färg på solsidan, sval skuggsida (kartan ser skogen uppifrån: lyft ljuset)
#endif
  gl_FragColor=vec4(fogApply(col,vW),smoothstep(.3,.7,c.a)); }`;
  const PLANE = new THREE.PlaneGeometry(1, 1);
  const cardMat = (maps, cyl) => new THREE.ShaderMaterial({ uniforms: { ...U, map: { value: maps } }, vertexShader: VS, fragmentShader: FS(maps.length), defines: { CYL: cyl ? 1 : 0 }, side: THREE.DoubleSide, alphaToCoverage: true });
  function cardMesh(mat, list) { // list: [cx,cy,cz,size, light, art·4+ruta | bredd/höjd, vridning | växt]
    const g = new THREE.InstancedBufferGeometry(); g.index = PLANE.index; g.setAttribute('position', PLANE.attributes.position); g.setAttribute('uv', PLANE.attributes.uv);
    const C = new Float32Array(list.length * 4), A = new Float32Array(list.length * 3);
    list.forEach((k, i) => { C[i * 4] = k[0]; C[i * 4 + 1] = k[1]; C[i * 4 + 2] = k[2]; C[i * 4 + 3] = k[3]; A[i * 3] = k[4]; A[i * 3 + 1] = k[5]; A[i * 3 + 2] = k[6] });
    g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 4)); g.setAttribute('aT', new THREE.InstancedBufferAttribute(A, 3)); g.instanceCount = list.length;
    return new THREE.Mesh(g, mat);
  }

  // ---------- trä: en cylinder per stam/gren/kvist, instansierad per barktyp; barken upprepas efter verklig längd och omkrets ----------
  const CYL = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, .5, 0), TWIG = new THREE.CylinderGeometry(1, 1, 1, 3, 1, true).translate(0, .5, 0), BRANCH = new THREE.CylinderGeometry(1, 1, 1, 4, 1, true).translate(0, .5, 0);
  // Mossa i shadern: aMoss.x = hur mycket på ovansidor (lågor, stenar, stubbar), aMoss.y = hur högt upp från marken stammen är mossig.
  function mossy(m, bark) { m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aMoss; attribute vec3 aSeg; varying float vMoss; varying vec3 vMP;').replace('#include <uv_vertex>', '#include <uv_vertex>\n' +
        (bark ? 'vUv=vec2(vUv.x*aSeg.z,vUv.y*length(instanceMatrix[1].xyz)/.9+aSeg.y);' : '') +
        'vec4 mw=instanceMatrix*vec4(position,1.); vec3 mn=normalize(mat3(instanceMatrix)*normal); vMP=mw.xyz; vMoss=aMoss.x*smoothstep(-.15,.75,mn.y)+(aMoss.y>0.?(1.-smoothstep(0.,aMoss.y,mw.y))*(.45+.3*mn.x):0.);');
      if (bark) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz*=mix(1.,aSeg.x,position.y);'); // avsmalning per del (aSeg.x = toppradie/basradie), barkens läge och varv (y, z)
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMoss; varying vec3 vMP;').replace('#include <color_fragment>', '#include <color_fragment>\n' +
        '{ float mq=sin(vMP.x*7.)*sin(vMP.z*8.+vMP.y*5.)*.5+.5, lum=dot(texelColor.rgb,vec3(.33)); float mk=smoothstep(.42,.62,vMoss+(mq-.5)*.45+(lum-.5)*.4); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.29,.09)*(.7+.5*mq)*(.6+.8*lum),mk); }') };
    m.customProgramCacheKey = () => 'mossa' + (bark ? 1 : 0); return m }
  // instansierat nät med färg och mossa per instans; L = [matris, färg, _, mossa, [avsmalning, barkens start, varv]]; taper = förvald avsmalning för trä
  function instMesh(geo, mat, L, taper) { const g = geo.clone(), im = new THREE.InstancedMesh(g, mat, L.length), M = new Float32Array(L.length * 2);
    if (taper) { const S = new Float32Array(L.length * 3); L.forEach(([m, , , , sg], k) => S.set(sg || [taper, 0, Math.max(1, Math.round(6.2832 * Math.hypot(m.elements[0], m.elements[1], m.elements[2]) / .7))], k * 3)); g.setAttribute('aSeg', new THREE.InstancedBufferAttribute(S, 3)) }
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(L.length * 3), 3);
    L.forEach(([m, c, , mo], k) => { im.setMatrixAt(k, m); im.instanceColor.setXYZ(k, ...c); if (mo) M.set(mo, k * 2) }); g.setAttribute('aMoss', new THREE.InstancedBufferAttribute(M, 2)); return im }
  const A_ = new V3(), B_ = new V3(), X_ = new V3(), Z_ = new V3();
  function segM(p, q, r) { const a = A_.set(p[0], p[1], p[2]), y = B_.set(q[0], q[1], q[2]).sub(a), l = y.length() || 1e-6; y.divideScalar(l);
    const x = Math.abs(y.y) < .95 ? X_.set(y.z, 0, -y.x).normalize() : X_.set(1, 0, 0), z = Z_.crossVectors(x, y);
    return new THREE.Matrix4().makeBasis(x.multiplyScalar(r), y.multiplyScalar(l), z.multiplyScalar(r)).setPosition(a) }
  // ljuset på ett lövkort ur kronans form: normalen från kronans mitt, solsidan ljus, undersidan och djupet mörkt (0–1)
  function crownL(m, c) { const C = m.crown, n = [0, 1, 2].map(i => (c[i] - C.c[i]) / C.r[i]), k = Math.hypot(...n) || 1, d = (n[0] * SUN.x + n[1] * SUN.y + n[2] * SUN.z) / k, up = (c[1] - m.hc0) / Math.max(1, m.h - m.hc0);
    return Math.min(1, Math.max(0, (.32 + .45 * Math.max(0, d) + .12 * n[1] / k + .18 * up) * (.45 + .55 * Math.min(1, k)))) }

  // ---------- texturer och delade material ----------
  const tl = new THREE.TextureLoader(), tex = url => new Promise((ok, no) => tl.load(base + url, ok, undefined, () => no(new Error('saknas: ' + url))));
  const wrap = (t, rx = 1, ry = 1) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t };
  const cv = (w, draw) => { const c = document.createElement('canvas'); c.width = c.height = w; draw(c.getContext('2d'), w); return new THREE.CanvasTexture(c) };
  let lovMat, plantMat, ASP, wood, railMat, capMat, blobMat, decalMat, shadowMat, rayMat, dome, clouds, sunGlow, spangTex;
  async function load() {
    const [spang, moln, ...rest] = await Promise.all([tex(sf('skog3d/spang_o')), tex('assets/skog3d/moln.webp'), ...BARK.map(b => tex(sf('skog3d/bark_' + b))), ...LOV.map(n => tex(sf(lovFil(n)))), ...PLANTS.map(n => tex(sf(n.replace(/\.\w+$/, ''), n.split('.').pop())))]);
    const bark = rest.slice(0, 4).map(t => wrap(t)); lovMat = cardMat(rest.slice(4, 4 + LOV.length), false); const plants = rest.slice(4 + LOV.length); plantMat = cardMat(plants, true); ASP = plants.map(p => p.image.width / p.image.height); spangTex = spang;
    const woodMat = map => mossy(new THREE.MeshLambertMaterial({ map }), true);
    wood = [...bark, ...bark, bark[0]].map(woodMat); // 0–3 stammar, 4–7 huvudgrenar (färre sidor), 8 kvistar
    const rt = wrap(spang.clone()); rt.needsUpdate = true; railMat = woodMat(rt);
    const Q = rng(5), q = (a, b) => a + Q() * (b - a);
    const soft = (g, w, f) => { g.globalCompositeOperation = 'destination-in'; const gr = g.createRadialGradient(w / 2, w / 2, w * f, w / 2, w / 2, w / 2); gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w) };
    // ändträ med årsringar
    capMat = mossy(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: cv(64, (g, w) => { g.fillStyle = '#c9a877'; g.fillRect(0, 0, w, w); g.strokeStyle = '#8a6a44'; for (let r = 3; r < 32; r += 3.5) { g.lineWidth = q(.6, 1.6); g.beginPath(); g.ellipse(32 + q(-1, 1), 32 + q(-1, 1), r, r * q(.92, 1), 0, 0, 7); g.stroke() } g.strokeStyle = '#3c2c1f'; g.lineWidth = 5; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.stroke() }) }));
    // stenblock, mosskuddar, tickor, svampar: tillplattade klot med fläckig yta
    blobMat = mossy(new THREE.MeshLambertMaterial({ map: wrap(cv(64, (g, w) => { g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, w, w); for (let i = 0; i < 140; i++) { const v = Math.round(q(120, 255)); g.fillStyle = `rgba(${v},${v},${v},.5)`; g.beginPath(); g.arc(q(0, w), q(0, w), q(1, 5), 0, 7); g.fill() } }), 2, 1) }));
    // markfläckar: mossmatta, lövförna, blöt svacka
    const leaf = (g, x, y, r, col) => { g.save(); g.translate(x, y); g.rotate(q(0, 6.3)); g.fillStyle = col; g.strokeStyle = 'rgba(60,40,20,.8)'; g.lineWidth = .8; g.beginPath(); g.ellipse(0, 0, r, r * .62, 0, 0, 7); g.fill(); g.stroke(); g.restore() };
    decalMat = [null, cv(128, (g, w) => { for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${Math.round(q(60, 100))},${Math.round(q(100, 135))},${Math.round(q(25, 55))},.4)`; g.beginPath(); g.arc(q(8, w - 8), q(8, w - 8), q(3, 9), 0, 7); g.fill() } soft(g, w, .2) }),
      cv(128, (g, w) => { const C = ['#b9772e', '#9a5a2a', '#c99a3c', '#7d4a26', '#a8703a', '#d0a850']; for (let i = 0; i < 45; i++) { const a = q(0, 6.3), d = Math.pow(Q(), .8) * 56; leaf(g, 64 + Math.cos(a) * d, 64 + Math.sin(a) * d, q(2.5, 4.5), C[Math.floor(Q() * C.length)]) } }),
      cv(64, (g, w) => { g.fillStyle = '#1d2a2c'; g.fillRect(0, 0, w, w); g.fillStyle = 'rgba(120,150,160,.18)'; g.beginPath(); g.ellipse(28, 28, 12, 6, .5, 0, 7); g.fill(); soft(g, w, .25) })]
      .map((t, k) => t && new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: k === 3 ? .8 : .9 }));
    // mjuka markskuggor
    shadowMat = new THREE.MeshBasicMaterial({ color: '#0e1c12', transparent: true, depthWrite: false, opacity: .62, map: cv(64, g => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.55, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64) }) });
    // ljusstrålar: mjuka, additiva band längs solriktningen, vridna runt sin egen axel mot kameran
    rayMat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aC; attribute vec3 aT; uniform vec3 uCam; uniform float uFogD; varying vec2 vUv; varying float vA;
        void main(){ vec3 ax=normalize(aT), c=aC.xyz, s=normalize(cross(ax,uCam-c)); vec3 w=c+s*position.x*aC.w+ax*position.y*18.;
          vec4 mv=modelViewMatrix*vec4(w,1.); gl_Position=projectionMatrix*mv; vUv=uv; float d=-mv.z*uFogD; vA=exp(-d*d*.3)*smoothstep(1.5,5.,-mv.z); }`,
      fragmentShader: `varying vec2 vUv; varying float vA; void main(){ float a=sin(vUv.x*3.1416)*smoothstep(0.,.5,vUv.y)*smoothstep(1.,.75,vUv.y); gl_FragColor=vec4(vec3(1.,.95,.8)*a*.1*vA,1.); }` });
    // himmel: kupol med gradient, halo och solskiva; molnkort som följer kameran (solsidan ljus och varm, undersidan mörkare, bleknar i diset vid horisonten)
    dome = new THREE.Mesh(new THREE.SphereGeometry(380, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec3 vD; ${SKY} void main(){ gl_FragColor=vec4(skyCol(normalize(vD)),1.); }` }));
    dome.renderOrder = -10; dome.frustumCulled = false; G.add(dome);
    { const g = new THREE.InstancedBufferGeometry(), Q = rng(11), n = 26, C = new Float32Array(n * 4); g.index = PLANE.index; g.setAttribute('position', PLANE.attributes.position); g.setAttribute('uv', PLANE.attributes.uv);
      for (let i = 0; i < n; i++) C.set([i / n * 6.283 + Q() * .3, .1 + Math.pow(Q(), 1.6) * .7, 45 + Q() * 60, Math.floor(Q() * 4)], i * 4); g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 4)); g.instanceCount = n;
      clouds = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, map: { value: moln } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `attribute vec4 aC; uniform vec3 uCam; uniform float uTime; varying vec2 vUv; varying vec2 vQ; varying vec3 vL; varying vec3 vDir;
          void main(){ const vec3 S=vec3(${S3}); float az=aC.x+uTime*.012, el=aC.y; vec3 d=vec3(cos(az)*cos(el),sin(el),sin(az)*cos(el)), r=normalize(cross(vec3(0.,1.,0.),d)), u=cross(d,r);
            vec3 w=uCam+d*330.+(r*position.x*1.25+u*position.y)*aC.z*(1.+el); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); float col=mod(aC.w,2.),row=floor(aC.w/2.); vUv=vec2((col+uv.x)*.5,1.-(row+1.-uv.y)*.5);
            vQ=position.xy*2.; vL=vec3(dot(S,r),dot(S,u),dot(S,d)); vDir=d; }`,
        fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec2 vQ; varying vec3 vL; varying vec3 vDir; ${SKY}
          void main(){ vec4 c=texture2D(map,vUv); if(c.a<.03) discard; float lit=.5+.5*dot(vQ,normalize(vL.xy+1e-4))*min(1.,length(vL.xy)*1.6); lit=mix(lit,1.,.35*max(vL.z,0.)); // molnets solsida
            vec3 shade=mix(vec3(${f3(T.top)}),vec3(.8,.82,.9),.55), sunc=mix(vec3(1.),vec3(${f3(T.col)}),.55)*1.06; vec3 col=c.rgb*mix(shade,sunc,smoothstep(.1,.9,lit))*mix(.8,1.,smoothstep(-.7,.2,vQ.y));
            col+=vec3(${f3(T.glow)})*.45*pow(max(vL.z,0.),5.)*(1.-smoothstep(.3,1.,c.a)*.6); float hz=1.-smoothstep(.03,.3,vDir.y); col=mix(col,skyCol(vDir),hz*.75); gl_FragColor=vec4(col,c.a*(1.-hz*.5)); }` }));
      clouds.frustumCulled = false; clouds.renderOrder = -9; G.add(clouds) }
    // solen syns som ett sken mellan stammarna
    sunGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: T.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: .7,
      map: cv(128, g => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(.08, 'rgba(255,255,255,.9)'); gr.addColorStop(.3, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128) }) }));
    sunGlow.scale.setScalar(110); sunGlow.renderOrder = 6; sunGlow.frustumCulled = false; G.add(sunGlow);
    return api;
  }

  // ---------- en bit av skogen: planteringsposterna med närmaste ledpunkt i [ti·TILE, (ti+1)·TILE) ----------
  const hx = SUN.x / Math.hypot(SUN.x, SUN.z), hz = SUN.z / Math.hypot(SUN.x, SUN.z), sa = -Math.atan2(SUN.z, SUN.x), flat = Math.hypot(SUN.x, SUN.z) / SUN.y, N_ = {};
  const UP = new V3(0, 1, 0), QY = a => new THREE.Quaternion().setFromAxisAngle(UP, a);
  const begin = (ti, near) => ({ ti, near, ph: 0, plant: null, posts: null, i: 0, trees: [], sma: [], segs: [0, 1, 2, 3, 4, 5, 6, 7, 8].map(() => []), lov: [], SH: [] });
  // Ett steg av bygget, tills klockan passerar `until` (performance.now). Returnerar den färdiga biten, annars null.
  function step(j, until) {
    if (j.ph === 0) { j.plant ||= world.begin(Math.floor(j.ti * TILE / CHUNK)); while (!j.plant.slice(8)) if (performance.now() > until) return null;
      j.posts = j.plant.out.filter(o => Math.floor(o.s / TILE) === j.ti); j.plant = null; j.ph = 1 }
    if (j.ph === 1) { for (; j.i < j.posts.length; j.i++) { if (performance.now() > until) return null; const o = j.posts[j.i], it = itemOf(o);
        if (it) { if (!j.near && o.d > 26) continue; const lod = lodOf(o, it, j.near), t = { o, it, lod, m: lod ? grow(it, lod) : model0(o) }; j.trees.push(t); treeLists(j, t) } else if (!o.tree) j.sma.push(o) } // långt bort syns bara träden närmast spången genom diset
      j.ph = 2; return null } // marken och näten i egna bildrutor
    if (j.ph === 2) { j.data = dress(j); j.ph = 3; return null }
    return meshes(j);
  }
  // full detalj (lod 0) per trädplats: delas av biten och fåglarnas sittplatser, så att fågeln sitter på den gren som ritas
  const M0 = new Map();
  function model0(o) { let m = M0.get(o); if (!m) { if (M0.size > 400) for (const [k, v] of M0) if (!v.keep) M0.delete(k); M0.set(o, m = grow(itemOf(o), 0)) } return m }

  const onWater = (x, z) => grid.groundAt(x, z) === VATTEN, gt = (x, z) => grid.walkable(x, z) ? -1 : grid.groundAt(x, z);
  // Ett träd till bitens listor: trä (stam, grenar, kvistar), löv och skuggor. Stammar långt bort och småträd får fyra sidor i stället för åtta.
  function treeLists(j, t) { const { it, m, o } = t, { near, segs, SH } = j, [i, k] = BK[it.name], c = [k, k, k], R = rng(hash2(it.x, it.z, 9)), thin = !near || t.lod === 2 || it.h < 5; if (it.dead && it.name !== 'bjork') c[0] = c[1] = c[2] = k * .72; // död ved grånar
    const ms = [0, it.h > 5 ? (.3 + 1.1 * R()) * (it.thick || 1) : 0];
    for (const g of m.segs) segs[g.k || thin ? 4 + i : i].push([segM(g.a, g.b, g.r), g.k && it.name === 'gran' ? [.5, .46, .42] : c, i, g.k ? 0 : g.root ? [.35, .4] : ms, g.r1 != null ? [g.r1 / g.r, g.v || 0, g.u || Math.max(1, Math.round(6.2832 * g.r / .7))] : 0]);
    const tc = it.name === 'bjork' ? [.62, .5, .46] : it.name === 'tall' ? [1.1, .8, .65] : [.85, .8, .75]; for (const w of m.twigs) segs[8].push([segM(w.a, w.b, w.r), tc]);
    const ks = KS[it.name] || 1, li = LOV.indexOf(it.name) * 4; for (const q of m.leaves) j.lov.push([q.c[0], q.c[1], q.c[2], q.s * ks, crownL(m, q.c), li + q.tile, q.rot]);
    // mjuka markskuggor: kronans skugga förskjuten bort från solen, mörk fläck vid stambasen, stammens långa skugga i det låga ljuset
    const Cy = m.crown.c[1], r = m.crown.r[0] * 1.1, kk = Cy * .5 / SUN.y, r0 = m.trunk.r0, len = Math.min(24, it.h * (it.dead || 1) * .55 * flat);
    if (!it.dead && (near || o.d < 18) && !onWater(it.x - SUN.x * kk, it.z - SUN.z * kk)) SH.push([it.x - SUN.x * kk, it.z - SUN.z * kk, r * 1.25, r, 0]);
    if (!near) return; SH.push([it.x, it.z, r0 * 6 + .5, r0 * 6 + .5, 0]);
    if (it.h > 5) { SH.push([it.x - hx * len * .5, it.z - hz * len * .5, len * .55, r0 * 1.8 + .1, sa]);
      if (o.d < len + 1) for (let q = .6; q < len; q += .4) { route.nearest(it.x - hx * q, it.z - hz * q, N_); if (N_.d < .3) { const p = route.at(N_.s), tg = route.tangent(N_.s); // skuggan faller över spången
          SH.push([p.x, p.z, Math.min(1.6, (hw + .05) / Math.max(.2, Math.abs(hx * tg.nx + hz * tg.nz))), r0 * 1.6 + .08, sa, deckAt(route, N_.s)]); break } } } }
  // Resten av biten som rena listor: markväxter, skogsgolv, räcke, strålar.
  function dress(j) {
    const { ti, near, trees, segs, SH } = j, s0 = ti * TILE, s1 = Math.min(route.L, s0 + TILE), R = rng(1317 + ti * 31), rr = (a, b) => a + R() * (b - a), pl = [], rail = [], rays = [];
    // markväxter där planteringen har buskar, sten och vass: ormbunkar och blåbärsris i sjok, gräs i gläntor, vass i vattenbrynet
    const blobs = [], caps = [], decals = [], put = (i, x, z) => pl.push([x, 0, z, rr(...HS[i]), i === 1 ? rr(.68, .95) : rr(.9, 1.05), ASP[i] * (R() < .5 ? -1 : 1), i]);
    for (const o of j.sma) {
      if (o.art === 'vass') { if (!fritt(o.x, o.z) && (near ? o.d < 30 : o.d < 30 && o.v < .5)) { pl.push([o.x, 0, o.z, 1.3 + .6 * o.v, .9 + .15 * o.sh, ASP[5] * o.flip, 5]); if (near && o.d < 16) put(5, o.x + rr(-.6, .6), o.z + rr(-.6, .6)) } continue }
      if (!near || o.d > 26) continue;
      if (o.art === 'sten') { const k = rr(.3, .8), g = rr(.55, .72); blobs.push({ p: [o.x, k * .3, o.z], s: [k, k * rr(.6, .85), k * rr(.75, 1)], col: [g, g, g * .97], moss: rr(.5, 1.4), rot: R() * 6.283 }); SH.push([o.x, o.z, k * 1.5, k * 1.3, 0]); continue }
      for (let n = 0; n < 3; n++) { const x = o.x + rr(-.8, .8), z = o.z + rr(-.8, .8), g = gt(x, z); if (g !== SKOG && g !== ANG || fritt(x, z)) continue; route.nearest(x, z, N_); if (N_.d < hw + .25) continue;
        const i = g === ANG ? 0 : R() < .04 ? 4 : nz(x, z, 7) > .5 ? 1 : nz(x, z, 11) > .48 ? 2 : nz(x, z, 3) > .36 ? 0 : 1; if (i === 4 && N_.d < hw + 1.3) continue; put(i, x, z);
        if (i === 4) { const q = pl[pl.length - 1]; SH.push([x - hx * q[3] * .3, z - hz * q[3] * .3, q[3] * 1.1, q[3] * .6, sa]) } } }
    if (near) for (let s = s0; s < s1; s += .7) { const lat = (R() < .5 ? -1 : 1) * rr(hw + .3, hw + 1.9), p = route.pos(s + rr(0, .7), lat); if (gt(p.x, p.z) === SKOG && !fritt(p.x, p.z)) put(1, p.x, p.z) } // ormbunkar tätt längs spången
    // skogsgolvets detaljer: lågor, stubbar, fallna grenar (samma instansierade nät som träden), ändträ, stenblock/mosskuddar/svampar, markfläckar
    const big = trees.filter(t => t.o.d < 26).map(t => ({ ...t.it, m: t.m }));
    if (near && big.length > 3) { const free = (x, z, pad) => gt(x, z) === SKOG && !fritt(x, z) && route.nearest(x, z, N_).d > hw + .2 + pad && !big.some(t => Math.hypot(t.x - x, t.z - z) < t.m.trunk.r0 + pad);
      const FL = forestFloor(big, 31 + ti, free, null, DECK, { k: TILE * 52 / 8100, spot: (Q, nr) => { const p = route.pos(s0 + Q() * (s1 - s0), (Q() < .5 ? -1 : 1) * (hw + Q() * (nr ? 8 : 25))); return [p.x, p.z] } });
      for (const w of FL.wood) { const i = BK[w.bark][0]; segs[w.geo === 2 ? 8 : w.geo ? 4 + i : i].push([segM(w.a, w.b, w.r), w.col, i, w.moss]) }
      blobs.push(...FL.blobs); caps.push(...FL.caps); for (const d of FL.decals) if (d.kind) decals.push(d); else SH.push([d.x - hx * .25, d.z - hz * .25, d.sx, d.sz, d.rot]) }
    // spångens räcke som på Tuvan: runda stolpar med rep på båda sidor och kantbrädor (inte på hängbron, som har sitt eget räcke)
    if (near) { const WOODC = [.8, .74, .62], ROPE = [1.5, 1.45, 1.3], EDGE = [.66, .59, .49], span = s => { const u = bridgeU(route, s); return u > -.01 && u < 1.01 }, dk = s => deckAt(route, s);
      for (const sd of [-1, 1]) { for (let s = Math.ceil(s0 / 3) * 3; s < s1; s += 3) { if (span(s)) continue; const p = route.pos(s, sd * (hw + .07)); rail.push([segM([p.x, 0, p.z], [p.x, dk(s) + .83, p.z], .065), WOODC, 0, 0]);
          if (!onWater(p.x, p.z)) { const L = Math.min(5, 1.05 * flat); SH.push([p.x - hx * L / 2, p.z - hz * L / 2, L * .55, .09, sa]) }
          if (s + 3 > route.L || span(s + 3)) continue; const q = route.pos(s + 3, sd * (hw + .07)), at = u => [p.x + (q.x - p.x) * u, dk(s) + (dk(s + 3) - dk(s)) * u + .73 - .22 * 4 * u * (1 - u), p.z + (q.z - p.z) * u];
          for (let n = 0; n < 5; n++) rail.push([segM(at(n / 5), at((n + 1) / 5), .017), ROPE, 0, 0]) }
        for (let s = s0; s < s1 - 1e-6; s += 1.25) { const e = Math.min(s1, s + 1.25); if (span(s) || span(e)) continue; const p = route.pos(s, sd * (hw - .04)), q = route.pos(e, sd * (hw - .04)); rail.push([segM([p.x, dk(s) + .035, p.z], [q.x, dk(e) + .035, q.z], .042), EDGE, 0, 0]) } }
      for (let n = 0; n < 5; n++) { const p = route.pos(rr(s0, s1), rr(-26, 26)); rays.push([p.x + SUN.x * 9, 9 * SUN.y, p.z + SUN.z * 9, rr(1.2, 3)]) } }
    return { pl, rail, rays, blobs, caps, decals };
  }
  function meshes(j) {
    const { pl, rail, rays, blobs, caps, decals } = j.data, { segs, SH } = j, g = new THREE.Group(), add = m => { g.add(m); return m };
    segs.forEach((L, i) => { if (L.length) add(instMesh(i === 8 ? TWIG : i > 3 ? BRANCH : CYL, wood[i], L, i === 8 ? .5 : i > 3 ? .6 : .7)) });
    if (rail.length) add(instMesh(BRANCH, railMat, rail, 1));
    if (caps.length) add(instMesh(new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2), capMat, caps.map(c => [segM(c.p, [c.p[0] + c.n[0] * .01, c.p[1] + c.n[1] * .01, c.p[2] + c.n[2] * .01], c.r), [1, 1, 1], 0, [c.n[1] > .5 ? .9 : 0, 0]])));
    if (blobs.length) add(instMesh(new THREE.SphereGeometry(1, 6, 4), blobMat, blobs.map(b => [new THREE.Matrix4().compose(new V3(...b.p), QY(b.rot), new V3(...b.s)), b.col, 0, [b.moss, 0]])));
    const lov = sasong === 'vinter' ? j.lov.filter(k => BARR.includes(Math.floor(k[5] / 4))) : j.lov, vx = sasong === 'vinter' ? pl.filter(k => k[6] !== 1 && k[6] !== 2) : pl; // vinter: kala lövträd, ormbunkar och blåbärsris under snön
    if (lov.length) add(cardMesh(lovMat, lov)); if (vx.length) add(cardMesh(plantMat, vx));
    const flatMesh = (geo, mat, n, at) => { const im = new THREE.InstancedMesh(geo, mat, n); for (let i = 0; i < n; i++) im.setMatrixAt(i, at(i)); im.renderOrder = 1; return add(im) };
    for (const k of [1, 2, 3]) { const L = decals.filter(d => d.kind === k); if (L.length) flatMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), decalMat[k], L.length, i => { const d = L[i]; return new THREE.Matrix4().compose(new V3(d.x, d.y + .012 + k * .002 + i * 1e-5, d.z), QY(d.rot), new V3(d.sx, 1, d.sz)) }) }
    if (SH.length) flatMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMat, SH.length, i => { const [x, z, sx, sz, rot, y = 0] = SH[i]; return new THREE.Matrix4().compose(new V3(x, y + .02 + i * 1e-5, z), QY(rot), new V3(sx * 2, 1, sz * 2)) });
    if (rays.length) { const q = new THREE.InstancedBufferGeometry(); q.index = PLANE.index; q.setAttribute('position', PLANE.attributes.position); q.setAttribute('uv', PLANE.attributes.uv);
      const C = new Float32Array(rays.length * 4), A = new Float32Array(rays.length * 3); rays.forEach((r, i) => { C.set(r, i * 4); A.set([SUN.x, SUN.y, SUN.z], i * 3) });
      q.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 4)); q.setAttribute('aT', new THREE.InstancedBufferAttribute(A, 3)); q.instanceCount = rays.length; add(new THREE.Mesh(q, rayMat)).renderOrder = 5 }
    // biten gallras mot synfältet som en helhet: en klotgräns runt alla dess träd
    const a = route.at(j.ti * TILE), b = route.at(Math.min(route.L, (j.ti + 1) * TILE)), sph = new THREE.Sphere(new V3((a.x + b.x) / 2, 10, (a.z + b.z) / 2), Math.hypot(a.x - b.x, a.z - b.z) / 2 + 52);
    let tris = 0; for (const m of g.children) { m.geometry.boundingSphere = sph; const n = m.geometry.instanceCount ?? m.count ?? 1; tris += n * (m.geometry.index ? m.geometry.index.count / 3 : m.geometry.attributes.position.count / 3) }
    if (j.near) for (const t of j.trees) t.o._m = t.m; // nära bitar behåller trädens form: siktkontrollen läser löven
    j.data = j.segs = j.lov = j.SH = null; g.visible = false; G.add(g); return { ti: j.ti, near: j.near, g, tris, calls: g.children.length, trees: j.near ? j.trees : null };
  }
  function drop(t) { if (!t) return; G.remove(t.g); for (const m of t.g.children) { m.geometry.dispose(); m.dispose?.() } if (t.trees) for (const q of t.trees) q.o._m = null }

  // ---------- bitarna följer gubben ----------
  const tiles = new Map(); let job = null, on = false; const nT = Math.ceil(route.L / TILE);
  const wantOf = s => { const o = new Map(); for (let ti = Math.max(0, Math.floor((s - REACH) / TILE)); ti <= Math.min(nT - 1, Math.floor((s + REACH) / TILE)); ti++) o.set(ti, Math.abs((ti + .5) * TILE - s) < NEAR + TILE / 2); return o };
  // Nästa bit att bygga: närmast gubben först, i den detalj den ska visas i; sist den enkla varianten av de nära bitarna (visas när man gått förbi).
  function next(s, want) { let best = null, bd = 1e9;
    for (const [ti, near] of want) { const e = tiles.get(ti), d = Math.abs((ti + .5) * TILE - s); if (!e || !(near ? e.near : e.far)) { if (d < bd) { bd = d; best = begin(ti, near) } } }
    if (!best) for (const [ti, near] of want) if (near && !tiles.get(ti).far) return begin(ti, false);
    return best }
  const store = t => { let e = tiles.get(t.ti); if (!e) tiles.set(t.ti, e = { near: null, far: null }); e[t.near ? 'near' : 'far'] = t };
  // Bygg allt runt s på en gång (laddningen, tester).
  function build(s) { const want = wantOf(s); for (let j; (j = next(s, want));) { let t; while (!(t = step(j, Infinity))); store(t) } }
  // k: 1 = karta (skogen dold, byggs i bakgrunden), 0 = ögonhöjd. ms = byggtid per bildruta.
  function update(cam, k, s, dt, ms = 4) {
    on = true; G.visible = true; G.scale.y = U.uSY.value = 1 - MAP_SQ * k; U.uMapF.value = 1 - k; U.uTime.value += dt; U.uCam.value.copy(cam);
    if (on) { dome.position.copy(cam); sunGlow.position.copy(cam).addScaledVector(SUN, 300); sunGlow.lookAt(cam) }
    const want = wantOf(s), until = performance.now() + ms;
    if (job && !want.has(job.ti)) job = null;
    if (!job) job = next(s, want);
    if (job) { const t = step(job, until); if (t) { store(t); job = null } }
    for (const [ti, e] of tiles) { if (Math.abs((ti + .5) * TILE - s) > REACH + TILE * 2) { drop(e.near); drop(e.far); tiles.delete(ti); continue }
      const w = want.get(ti), n = w === undefined ? null : w ? e.near || e.far : e.far || e.near; if (e.near) e.near.g.visible = e.near === n; if (e.far) e.far.g.visible = e.far === n }
  }

  // ---------- sikt: skyms en punkt av löv eller stammar? ----------
  // Träden kring siktlinjen: de med känd form (nära bitar, sittträd) prövas kort för kort (kortets täta mitt), övriga som kronans ellipsoid.
  const P_ = { s: 0, d: 0 };
  function occluders(a, b) { const s = route.nearest((a.x + b.x) / 2, (a.z + b.z) / 2, P_).s, dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-9, out = [];
    for (const o of world.near(s, 34)) { const it = itemOf(o); if (!it) continue; const u = Math.min(1, Math.max(0, ((o.x - a.x) * dx + (o.z - a.z) * dz) / l2)), qx = a.x + dx * u - o.x, qz = a.z + dz * u - o.z, r = it.w * .8 + 1 + it.h * .14;
      if (qx * qx + qz * qz < r * r) out.push(o) } return out }
  function blocked(a, b, occ) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz) || 1e-6, ux = dx / L, uy = dy / L, uz = dz / L;
    for (const o of occ) { const it = o._it, m = o._m || M0.get(o);
      { const wx = o.x - a.x, wz = o.z - a.z, h2 = ux * ux + uz * uz || 1e-9, t = Math.min(L - .2, Math.max(0, (wx * ux + wz * uz) / h2)), y = a.y + uy * t, top = it.h * (it.dead || 1); // stammen (med lutning)
        if (y > 0 && y < top && t > .3) { const lx = it.lean ? it.lean[0] * y : 0, lz = it.lean ? it.lean[1] * y : 0, r = (m ? m.trunk.r0 : .016 * it.h) * (1 - .9 * y / top) * .8; if (Math.hypot(a.x + ux * t - o.x - lx, a.z + uz * t - o.z - lz) < r) return true } }
      if (it.dead) continue;
      if (!m) { const rx = it.w / 2, c0 = it.h * .3, ry = (it.h - c0) / 2, cy = (it.h + c0) / 2, px = (a.x - o.x) / rx, py = (a.y - cy) / ry, pz = (a.z - o.z) / rx, vx = dx / rx, vy = dy / ry, vz = dz / rx, vv = vx * vx + vy * vy + vz * vz;
        const t = Math.min(1, Math.max(0, -(px * vx + py * vy + pz * vz) / vv)); if (t * L < L - .5 && Math.hypot(px + vx * t, py + vy * t, pz + vz * t) < .7) return true; continue }
      const ks = (KS[it.name] || 1) * .3;
      for (const q of m.leaves) { const wx = q.c[0] - a.x, wy = q.c[1] - a.y, wz = q.c[2] - a.z, t = wx * ux + wy * uy + wz * uz; if (t < .5 || t > L - .15) continue; const r = q.s * ks, px = wx - ux * t, py = wy - uy * t, pz = wz - uz * t; if (px * px + py * py + pz * pz < r * r) return true } }
    return false }
  // Andel av fågelkroppen (mitt c, radie rad) som syns från eye: mitten + fyra punkter runt om.
  const Q_ = {};
  function seenFrac(eye, c, rad, occ = occluders(eye, c)) { let fx = eye.x - c.x, fz = eye.z - c.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; let n = 0;
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { Q_.x = c.x + fz * a * rad; Q_.y = c.y + b * rad; Q_.z = c.z - fx * a * rad; if (!blocked(eye, Q_, occ)) n++ } return n / 5 }
  // Syns en fågel (höjd h) med fötterna i p från minst `need` av ståplatserna längs spången kring s?
  const E_ = {}, C_ = {};
  function perchSeen(s, p, h, min, need = 3) { let n = 0; C_.x = p.x; C_.y = p.y + h * .5; C_.z = p.z;
    for (let i = 0; i < SIKT_DS.length; i++) { if (n + SIKT_DS.length - i < need) return false; const se = Math.min(route.L, Math.max(0, s + SIKT_DS[i])), a = route.at(se); E_.x = a.x; E_.y = deckAt(route, se) + EYE; E_.z = a.z;
      if (seenFrac(E_, C_, h * .3) >= min && ++n >= need) return true } return false }

  // ---------- sittplatser för fåglarna (js/fagel.js) ----------
  // sp = arten, center = platsen längs leden, far = flykt (längre bort, utan siktkrav), used = upptagna nycklar, type = 'edge' | 'inside' | 'trunk'.
  // Grenplatserna kommer ur trädets form (mitt på en flack grendel, foten ovanpå grenen). På stammen sitter fågeln i profil på stammens kant sedd
  // från kameran, och i vassen på utklippets strån: de platserna räknas om efter kameran (at).
  function perch(sp, center, far, used, type, rnd = Math.random) {
    const h = sp.h || sp.len, pool = world.near(center, far ? 90 : 28).filter(o => o.d > 1.8 && o.d < (far ? 20 : 7.3)), pickA = a => a[Math.floor(rnd() * a.length)];
    const trad = pool.filter(o => { const it = itemOf(o); return it && it.h >= 5 && (sp.trees.includes(o.art) || it.dead && sp.trees.includes('torraka')) && (type === 'trunk' || !it.dead) });
    const vass = sp.trees.includes('vass') && type !== 'trunk' ? pool.filter(o => o.art === 'vass' && !fritt(o.x, o.z) && o.d < 12 && (o.v < .5 || o.d < 30)) : [];
    for (let n = 0; n < 40 && trad.length + vass.length; n++) {
      if (vass.length && (!trad.length || rnd() < .7)) { const o = pickA(vass), i = Math.floor(rnd() * VASS_SITT.length), key = o.x + ':' + o.z + ':v' + i; if (used.has(key)) continue;
        const size = 1.3 + .6 * o.v, dx = (VASS_SITT[i][0] / VASS_WH[0] - .5) * size * ASP[5] * o.flip, y = (1 - VASS_SITT[i][1] / VASS_WH[1]) * size;
        const at = (cam, out) => { let fx = cam.x - o.x, fz = cam.z - o.z; const l = Math.hypot(fx, fz) || 1; out.x = o.x + fz / l * dx; out.y = y; out.z = o.z - fx / l * dx; return out };
        if (!far && !perchSeen(o.s, { x: o.x, y, z: o.z }, h, .6)) continue; return { type, key, at, s: o.s } }
      if (!trad.length) continue; const o = pickA(trad), it = itemOf(o), m = model0(o);
      if (type === 'trunk') { const key = o.x + ':' + o.z + ':s'; if (used.has(key)) continue; const top = it.h * (it.dead || 1), y0 = Math.min(top * .7, 1.8 + rnd() * 3.2), face = rnd() < .5 ? 1 : -1, [lx, lz] = it.lean || [0, 0];
        const P = { type, key, s: o.s, face, y: y0, y0, top: Math.min(top * .85, y0 + 1), climb(dy) { if (P.y + dy > P.top) return false; P.y += dy; return true },
          at(cam, out) { let fx = cam.x - o.x, fz = cam.z - o.z; const l = Math.hypot(fx, fz) || 1, r = m.trunk.r0 * (1 - .9 * P.y / top) + .01; out.x = o.x + lx * P.y - fz / l * r * face; out.y = P.y; out.z = o.z + lz * P.y + fx / l * r * face; return out } };
        if (!far && !perchSeen(o.s, { x: o.x + lx * y0, y: y0, z: o.z + lz * y0 }, h, .6, 2)) continue; m.keep = true; return P }
      const S = m.sites.map((q, i) => [q, i]).filter(([, i]) => !used.has(o.x + ':' + o.z + ':' + i)); if (!S.length) continue;
      const [q, i] = pickA(S), pos = { x: q.foot[0], y: q.foot[1], z: q.foot[2] }; if (!far && !perchSeen(o.s, pos, h, type === 'inside' ? .4 : .6)) continue;
      m.keep = true; return { type, key: o.x + ':' + o.z + ':' + i, pos, s: o.s } }
    return null }

  const stats = () => { let tris = 0, calls = 0, n = 0; for (const e of tiles.values()) for (const t of [e.near, e.far]) if (t && t.g.visible) { tris += t.tris; calls += t.calls; n++ } return { bitar: n, tris, calls } };
  const api = { G, U, TOD: T, SUN, tid, light, glsl: { sky: SKY, fog: fogF }, FOG_D, load, build, update, perch, seenFrac, perchSeen, itemOf, model0, tiles, stats, get on() { return on }, get spangTex() { return spangTex } };
  return api;
}
