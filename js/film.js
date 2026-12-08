// Iscensatt smakprovsfilm för pappersdioramat (diorama.html?film). Laddas bara då.
// Fast tidssteg (30 rutor/s); varje ruta skickas som JPEG till en lokal mottagare (POST url/<nr>.jpg) och sätts ihop med ffmpeg.
// Iscensatt: talgoxen och hackspetten ställs på utvalda sittplatser som syns från stoppet och skräms inte. Inget ljud.
import { perchWorld, seenFrac, BIRD_OFF } from './diorama.js';
import { kronaSpot } from './fagel.js';
import { DECK, EYE } from './varld.js';

export async function film(d, { W = 562, H = 1000, fps = 30, url = 'http://localhost:8770/f/' } = {}) {
  const dt = 1 / fps, { route, world, hw, mp, look } = d, A = d.lim[0], camEye = d.cams.camEye, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), sleep = ms => new Promise(r => setTimeout(r, ms));
  d.setSize(W, H, 2);
  const out = document.createElement('canvas'); out.width = W * 2; out.height = H * 2; const g = out.getContext('2d'), bino = document.createElement('canvas'); bino.width = out.width; bino.height = out.height; d.binoPaint(bino.getContext('2d'), W, H, 2);
  let n = 0, label = '';
  const post = (name, type, q) => new Promise(ok => out.toBlob(b => fetch(url + name, { method: 'POST', body: b }).then(ok, ok), type, q));
  function caption() { if (!label) return; g.font = '800 40px "Baloo 2", system-ui, sans-serif'; const w = g.measureText(label).width + 56; g.fillStyle = 'rgba(42,34,53,.88)'; g.beginPath(); g.roundRect ? g.roundRect(24, 24, w, 68, 34) : g.rect(24, 24, w, 68); g.fill(); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(label, 52, 60) }
  async function shot(still) { d.run(dt, dt); g.drawImage(d.renderer.domElement, 0, 0, out.width, out.height); if (d.kik && !d.fall) g.drawImage(bino, 0, 0); caption(); await post(String(n++).padStart(5, '0') + '.jpg', 'image/jpeg', .9); if (still) await post('diorama_' + still + '.png', 'image/png') }
  async function seq(sec, fn, still) { const N = Math.round(sec * fps); for (let i = 0; i < N; i++) { fn && fn(i / N); await shot(still && i === Math.floor(N * .6) ? still : null) } }

  const S0 = A + 8, S1 = A + 22, S2 = S1 + 1.4 * 6;                 // kartan: S0 → S1, jaktläget: S1 → S2
  mp.s = hw.s = S0; for (const ci of world.span(S2, 85)) d.dio.build(ci);
  // sittplatser som syns från stoppet S2: en kronplats (delvis bakom löv) för talgoxen och en stamplats för hackspetten
  const pe = route.pos(S2, 0), eye = { x: pe.x, y: DECK + EYE, z: pe.z }, o = {}; let tb = null, hb = null;
  for (const t of world.near(S2, 25).filter(t => t.tree && t.lib)) { const near = world.near(t.s, 30).filter(x => x.lib);
    for (const sp of t.lib.sittplatser) { const q = sp.typ === 'krona' ? kronaSpot(world, t, sp, .14) : sp.typ === 'stam' ? sp : null; if (!q) continue;
      perchWorld(t, q, eye, 0, o); const dist = Math.hypot(o.x - eye.x, o.y - eye.y, o.z - eye.z), el = Math.asin((o.y - eye.y) / dist); if (dist < 5 || dist > 11 || el > .55) continue;
      const f = seenFrac(eye, { x: o.x, y: o.y + .07, z: o.z }, .042, near, 0, BIRD_OFF[sp.typ]);
      if (sp.typ === 'krona' && t.s > S2 && f >= .4 && f <= .8 && (!tb || dist < tb.dist)) tb = { t, q, dist };
      if (sp.typ === 'stam' && f === 1 && (!hb || dist < hb.dist)) hb = { t, q, dist } } }
  if (!tb || !hb || tb.t === hb.t) { document.title = 'FILM: hittade inga sittplatser'; console.error('film: inga sittplatser', tb, hb); return }
  const tal = await d.birds.place('talgoxe', tb.t, tb.q), hack = await d.birds.place('storre_hackspett', hb.t, hb.q);
  for (let i = 0; i < 200 && !['talgoxe', 'storre_hackspett'].every(id => Object.values(d.birds.CT[id]).length >= 5 && Object.values(d.birds.CT[id]).every(c => c.v)); i++) { d.run(dt, dt); await sleep(100) }
  const along = () => { const tg = route.tangent(hw.s); return Math.atan2(-tg.tx, -tg.tz) };
  const aimAt = (b, k = 1) => { const c = b.center().sub(camEye.position); look.yaw += wrap(Math.atan2(-c.x, -c.z) - look.yaw) * k; look.pitch += (Math.asin(c.y / c.length()) - look.pitch) * k };

  label = 'Kartan · tryck på spången för att gå dit'; mp.goal = { p: 0, s: S1 }; await seq(4.9, null, 'karta'); await seq(.4);
  label = 'Gå in i skogen · kameran faller ner i gubben'; d.enterHunt(); look.yaw = along(); look.pitch = .04; await seq(.8, () => { look.yaw = along() }, 'fall'); await seq(.3);
  label = 'Jaktläget · ▶ Gå 1,4 m/s'; hw.goal = S2; await seq(6.2, k => { look.yaw = along() + Math.sin(k * 5) * .22; look.pitch = .06 + Math.sin(k * 3.3) * .05 }, 'gang');
  label = 'Stanna · en talgoxe inne i kronan'; await seq(1, () => aimAt(tal, .12));
  label = 'Kikare 3×'; d.setKik(true); d.zSel = 3; await seq(2.5, () => aimAt(tal, .25));
  label = 'Kikare 5× · talgoxe bland löven'; d.zSel = 5; await seq(3.5, () => aimAt(tal, .25), 'talgoxe_kikare');
  label = 'Större hackspett på stammen'; d.setKik(false); await seq(1.2, () => aimAt(hack, .12));
  label = 'Kikare 3×'; d.setKik(true); d.zSel = 3; hack.startClip('hacka'); await seq(2, () => aimAt(hack, .25));
  label = 'Kikare 5× · större hackspett'; d.zSel = 5; await seq(3.5, () => { if (hack.clip !== 'hacka' && hack.clip !== 'klattra') hack.startClip('hacka'); aimAt(hack, .25) }, 'hackspett_kikare');
  await fetch(url + 'klar.txt', { method: 'POST', body: `${n} rutor, ${fps} fps, talgoxe: ${tb.t.lib.id} ${tb.dist.toFixed(1)} m, hackspett: ${hb.t.lib.id} ${hb.dist.toFixed(1)} m` }).catch(() => { });
  document.title = 'FILM KLAR ' + n; window._filmDone = n;
}
