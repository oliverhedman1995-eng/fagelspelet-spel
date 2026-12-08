// Samling: achievements, skins och gubbens val (E3 i specs/beta_plan.md). Ren logik + en versionerad sparpost `fagel_samling` i localStorage.
// {v:1, tid:{achId:tid}, sas:{var:1,..}, dag:{morgon:1,..}, gomslet:0|1, vald:{stil,jacka,hatt,har,hud,hatt_dekor,hals,glas,kamera}}
// Fågelboken (fagel_bok) är källan för arter/bilder/stjärnor; här sparas bara det som inte går att läsa ur den (årstid vid fynd, upplåsningstid, val).
// Synkas via js/konto.js (data.samling). Skins låses upp av ett achievement (`ach`) eller, i beta 2, av IRL-fynd (`irl`: antal arter med både spel- och verkligt fynd).
export const KEY = 'fagel_samling';
export const SASONGER = ['var', 'sommar', 'host', 'vinter'], SAS_NAMN = { var: 'Vår', sommar: 'Sommar', host: 'Höst', vinter: 'Vinter' };

// Regler som data: stat >= min. Statistiken räknas av stats().
export const ACH = [
  { id: 'forsta', namn: 'Första fyndet', text: 'Hitta din första fågel.', stat: 'arter', min: 1 },
  { id: 'arter5', namn: 'Fem arter', text: 'Hitta 5 olika arter.', stat: 'arter', min: 5 },
  { id: 'arter10', namn: 'Tio arter', text: 'Hitta 10 olika arter.', stat: 'arter', min: 10 },
  { id: 'arter20', namn: 'Tjugo arter', text: 'Hitta 20 olika arter.', stat: 'arter', min: 20 },
  { id: 'arter50', namn: 'Femtio arter', text: 'Hitta 50 olika arter.', stat: 'arter', min: 50 },
  { id: 'bild', namn: 'Första bilden', text: 'Ta din första bild med 📷.', stat: 'bilder', min: 1 },
  { id: 'bilder5', namn: 'Fotograf', text: 'Ta bilder på 5 olika arter.', stat: 'bilder', min: 5 },
  { id: 'stj3', namn: 'Tre stjärnor', text: 'Ta en bild med 3 stjärnor.', stat: 'stj3', min: 1 },
  { id: 'sallsynt', namn: 'Sällsynt gäst', text: 'Hitta en sällsynt art.', stat: 'sallsynta', min: 1 },
  { id: 'sas_var', namn: 'Vårfynd', text: 'Hitta en fågel på våren.', stat: 'sas_var', min: 1 },
  { id: 'sas_sommar', namn: 'Sommarfynd', text: 'Hitta en fågel på sommaren.', stat: 'sas_sommar', min: 1 },
  { id: 'sas_host', namn: 'Höstfynd', text: 'Hitta en fågel på hösten.', stat: 'sas_host', min: 1 },
  { id: 'sas_vinter', namn: 'Vinterfynd', text: 'Hitta en fågel på vintern.', stat: 'sas_vinter', min: 1 },
  { id: 'ar', namn: 'Året runt', text: 'Hitta fåglar under alla fyra årstider.', stat: 'sasonger', min: 4 },
  { id: 'morgon', namn: 'Morgonfågel', text: 'Hitta en fågel på morgonen.', stat: 'dag_morgon', min: 1 },
  { id: 'kvall', namn: 'Kvällsskådare', text: 'Hitta en fågel på kvällen.', stat: 'dag_kvall', min: 1 },
  { id: 'gomslet', namn: 'Hela vägen', text: 'Gå ända fram till gömslet.', stat: 'gomslet', min: 1 },
];
// Skins: slot = vilken plats på gubben. ach = achievement som ger den. irl = tröskel för IRL+spel-arter (beta 2, låst tills dess).
export const SLOTS = [['hatt_dekor', 'Hatt'], ['hals', 'Hals'], ['glas', 'Glasögon'], ['kamera', 'Kamera']];
export const SKINS = [
  { id: 'fjader', namn: 'Fjäder i hatten', slot: 'hatt_dekor', ach: 'forsta' },
  { id: 'marke', namn: 'Fågelmärke', slot: 'hatt_dekor', ach: 'arter5' },
  { id: 'blomma', namn: 'Vårblomma', slot: 'hatt_dekor', ach: 'sas_var' },
  { id: 'orn', namn: 'Örnfjäder', slot: 'hatt_dekor', ach: 'gomslet' },
  { id: 'halsduk_rod', namn: 'Röd halsduk', slot: 'hals', ach: 'arter10' },
  { id: 'halsduk_gul', namn: 'Gul halsduk', slot: 'hals', ach: 'stj3' },
  { id: 'halsduk_bla', namn: 'Blå halsduk', slot: 'hals', ach: 'sas_host' },
  { id: 'halsduk_vit', namn: 'Vit vinterhalsduk', slot: 'hals', ach: 'sas_vinter' },
  { id: 'glas_runda', namn: 'Runda glasögon', slot: 'glas', ach: 'bild' },
  { id: 'glas_sol', namn: 'Solglasögon', slot: 'glas', ach: 'sas_sommar' },
  { id: 'guldmarke', namn: 'Guldmärke', slot: 'hatt_dekor', irl: 5 },
  { id: 'glas_guld', namn: 'Guldglasögon', slot: 'glas', irl: 10 },
  { id: 'kamera', namn: 'Kamera', slot: 'kamera', irl: 20 },
  { id: 'halsduk_guld', namn: 'Guldhalsduk', slot: 'hals', irl: 50 },
  { id: 'guldfjader', namn: 'Guldfjädern', slot: 'hatt_dekor', irl: 100 },
];
export const IRL_TEXT = 'Låses upp i beta 2: ta en bild på fågeln på plats vid Tuvan.';
// Skin-id som är bild-ritade men inte har egen skin-post (färgval) finns inte; alla skins ritas av js/gubbval.js.

const j = s => { try { return JSON.parse(s) } catch (e) { return null } };
export const tom = () => ({ v: 1, tid: {}, sas: {}, dag: {}, gomslet: 0, vald: {} });
export function las(ls = localStorage) { let o; try { o = j(ls.getItem(KEY)) } catch (e) { } return o && o.v === 1 ? { ...tom(), ...o, vald: { ...(o.vald || {}) } } : tom() }
export function spara(s, ls = localStorage) { try { ls.setItem(KEY, JSON.stringify(s)); return true } catch (e) { return false } }

// Statistik ur fågelboken ({art-id: {stjarnor, antal, bild}}) + samlingens egna fält. arter = artlistan (för raritet).
export function stats(bok, arter, s) {
  const rar = new Set(arter.filter(a => /ällsynt/.test(a.raritet || '')).map(a => a.id)), ids = Object.keys(bok || {}).filter(k => bok[k] && bok[k].stjarnor);
  const o = { arter: ids.length, bilder: ids.filter(k => bok[k].bild).length, stj3: ids.filter(k => bok[k].stjarnor >= 3).length, sallsynta: ids.filter(k => rar.has(k)).length,
    sasonger: SASONGER.filter(x => s.sas[x]).length, gomslet: s.gomslet ? 1 : 0 };
  for (const x of SASONGER) o['sas_' + x] = s.sas[x] ? 1 : 0; for (const x of ['morgon', 'middag', 'kvall']) o['dag_' + x] = s.dag[x] ? 1 : 0;
  return o }
// Ger nya achievements (och sparar tiden). Returnerar de som just blev klara.
export function utvardera(s, st, nu = Date.now()) { const nya = ACH.filter(a => !s.tid[a.id] && (st[a.stat] || 0) >= a.min); for (const a of nya) s.tid[a.id] = nu; return nya }
export const skinLast = (sk, s) => sk.ach ? !!s.tid[sk.ach] : false; // IRL-skins är låsta tills beta 2
export const skinHos = (id, s) => skinLast(SKINS.find(x => x.id === id) || {}, s);
export const nyaSkins = ach => SKINS.filter(sk => ach.some(a => a.id === sk.ach));
// Giltigt val: skins som inte är upplåsta tas bort (t.ex. efter synk från ett annat konto).
export function rensaVal(s) { for (const [slot] of SLOTS) { const id = s.vald[slot]; if (id && !skinHos(id, s)) s.vald[slot] = null } return s }
// Slår ihop två samlingar (gäst + konto): upplåsningar och årstider läggs ihop, val hämtas från molnet först.
export function slaIhop(a = {}, b = {}) { const o = tom(); for (const k of ['tid', 'sas', 'dag']) { o[k] = { ...(a[k] || {}), ...(b[k] || {}) }; for (const x in o[k]) if (a[k]?.[x] && b[k]?.[x]) o[k][x] = Math.min(a[k][x], b[k][x]) }
  o.gomslet = (a.gomslet || b.gomslet) ? 1 : 0; o.vald = { ...(a.vald || {}), ...(b.vald || {}) }; return o }
