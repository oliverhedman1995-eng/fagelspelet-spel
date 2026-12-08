// Konto och sparade framsteg: Google-inloggning via Supabase Auth (PKCE) + synk av fågelbok/gubbe/tid/säsong.
// Bara fetch, inga beroenden. Endast publishable key (publik, skyddas av RLS: varje spelare når bara sin egen rad).
// Spelet fungerar utan konto som gäst; allt här är frivilligt och sväljer nätverksfel.
export const SB = { url: 'https://eiixsjcqcmgcullkjjhp.supabase.co', key: 'sb_publishable_7SINdhqvs28vFJ799dJ9Kw_EqHEfoVL' };
import { slaIhop as slaSamling } from './profil.js';
const SESS = 'fagel_konto', VER = 'fagel_verifier', BOK = 'fagel_bok';
const ls = { get: k => { try { return localStorage.getItem(k) } catch (e) { return null } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch (e) { } }, del: k => { try { localStorage.removeItem(k) } catch (e) { } } };
const j = s => { try { return JSON.parse(s) } catch (e) { return null } };
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hdr = (tok, extra = {}) => ({ apikey: SB.key, Authorization: 'Bearer ' + (tok || SB.key), 'Content-Type': 'application/json', ...extra });
const back = () => location.origin + location.pathname; // måste finnas bland "Redirect URLs" i Supabase

let sess = j(ls.get(SESS)); // {access_token, refresh_token, expires_at, user:{id,email}}
export const inloggad = () => !!sess;
export const epost = () => sess?.user?.email || '';

const spara = t => { sess = { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at || Math.floor(Date.now() / 1e3) + (t.expires_in || 3600), user: { id: t.user?.id, email: t.user?.email } }; ls.set(SESS, JSON.stringify(sess)) };
async function token() { // giltig access-token, förnyas vid behov; null = utloggad
  if (!sess) return null;
  if (sess.expires_at - 60 > Date.now() / 1e3) return sess.access_token;
  try { const r = await fetch(`${SB.url}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: hdr(), body: JSON.stringify({ refresh_token: sess.refresh_token }) });
    if (r.ok) { spara(await r.json()); return sess.access_token }
    if (r.status >= 400 && r.status < 500) { sess = null; ls.del(SESS) } // förnyelsen nekad: logga ut lokalt
  } catch (e) { } return null }

export async function loggaIn() { // skickar iväg till Google; kommer tillbaka med ?code=…
  const v = b64(crypto.getRandomValues(new Uint8Array(48))); ls.set(VER, v);
  const ch = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  location.href = `${SB.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(back())}&code_challenge=${ch}&code_challenge_method=s256` }
export function loggaUt() { sess = null; ls.del(SESS); ls.del(SYNC) }

// ---- lokalt <-> molnet ----
const SYNC = 'fagel_synk'; // senast skickade JSON, så vi bara skriver när något ändrats
const lokalt = () => { const bok = j(ls.get(BOK)) || {}, o = {};
  for (const k in bok) if (bok[k]?.stjarnor) o[k] = { stjarnor: bok[k].stjarnor, antal: bok[k].antal || 1, forst: bok[k].forst || 0 }; // bilderna stannar på telefonen
  return { namn: (j(ls.get('fagel_profil')) || {}).namn || '', data: { bok: o, av: (j(ls.get('fagel_av')) || {}).style || null, tid: ls.get('fagel_tid'), sasong: ls.get('fagel_sasong'), samling: j(ls.get('fagel_samling')) } } };
export function slaIhop(lok, moln) { // gästdata + kontodata: arter slås ihop (högsta stjärnor), kontots val vinner annars
  const bok = { ...(lok.bok || {}) };
  for (const [k, m] of Object.entries(moln.bok || {})) { const l = bok[k]; bok[k] = !l ? m : { stjarnor: Math.max(l.stjarnor, m.stjarnor), antal: Math.max(l.antal || 1, m.antal || 1), forst: Math.min(l.forst || m.forst, m.forst || l.forst) } }
  return { bok, av: moln.av ?? lok.av, tid: moln.tid ?? lok.tid, sasong: moln.sasong ?? lok.sasong, samling: (lok.samling || moln.samling) ? slaSamling(lok.samling, moln.samling) : undefined } }
function skrivLokalt(namn, d) { // returnerar true om något ändrades
  let andrat = false; const put = (k, v) => { if (v == null || v === '') return; if (ls.get(k) !== v) { ls.set(k, v); andrat = true } };
  const bok = j(ls.get(BOK)) || {}; for (const [k, m] of Object.entries(d.bok || {})) { const l = bok[k]; if (!l || l.stjarnor !== m.stjarnor || (l.antal || 0) < m.antal) { bok[k] = { ...l, ...m, stjarnor: Math.max(m.stjarnor, l?.stjarnor || 0), antal: Math.max(m.antal, l?.antal || 0) }; andrat = true } }
  if (andrat) ls.set(BOK, JSON.stringify(bok));
  if (d.av) { const a = j(ls.get('fagel_av')) || {}; if (a.style !== d.av) { ls.set('fagel_av', JSON.stringify({ ...a, style: d.av })); andrat = true } }
  put('fagel_tid', d.tid); put('fagel_sasong', d.sasong);
  if (d.samling) put('fagel_samling', JSON.stringify(d.samling));
  if (namn) { const p = j(ls.get('fagel_profil')) || {}; if (p.namn !== namn) { ls.set('fagel_profil', JSON.stringify({ ...p, namn })); andrat = true } }
  return andrat }

export async function hamta() { const t = await token(); if (!t) return null;
  const r = await fetch(`${SB.url}/rest/v1/fagel_spelare?select=namn,data,version&user_id=eq.${sess.user.id}`, { headers: hdr(t) }); if (!r.ok) throw new Error('hamta ' + r.status);
  return (await r.json())[0] || null }
export async function skicka() { const t = await token(); if (!t) return false; const l = lokalt(), s = JSON.stringify(l); if (s === ls.get(SYNC)) return true;
  const r = await fetch(`${SB.url}/rest/v1/fagel_spelare?on_conflict=user_id`, { method: 'POST', headers: hdr(t, { Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ user_id: sess.user.id, namn: l.namn.slice(0, 20) || null, data: l.data, updated_at: new Date().toISOString() }) });
  if (r.ok) ls.set(SYNC, s); return r.ok }
export async function radera() { const t = await token(); if (!t) return false; // raderar kontot och alla rader i molnet; lokala fynd på telefonen behålls
  const r = await fetch(`${SB.url}/rest/v1/rpc/fagel_radera_konto`, { method: 'POST', headers: hdr(t), body: '{}' }); if (r.ok) loggaUt(); return r.ok }

// Start: tar emot ?code= från Google, hämtar molnet och slår ihop med det lokala (första inloggningen flyttar gästdatan till kontot).
// Laddar om sidan en gång om lokala data ändrades, så fågelboken visar det hopslagna.
export async function starta() {
  const q = new URLSearchParams(location.search), code = q.get('code');
  if (code && ls.get(VER)) { // PKCE-retur
    const v = ls.get(VER); ls.del(VER); history.replaceState(null, '', back());
    try { const r = await fetch(`${SB.url}/auth/v1/token?grant_type=pkce`, { method: 'POST', headers: hdr(), body: JSON.stringify({ auth_code: code, code_verifier: v }) });
      if (r.ok) spara(await r.json()); else console.warn('inloggning misslyckades', r.status) } catch (e) { console.warn('inloggning misslyckades', e) }
  } else if (code) history.replaceState(null, '', back());
  if (!sess) return { inloggad: false };
  try { const rad = await hamta(), l = lokalt();
    if (rad) { const andrat = skrivLokalt(rad.namn, slaIhop(l.data, rad.data)); await skicka(); if (andrat && !sessionStorage.getItem('fagel_synkomladdning')) { sessionStorage.setItem('fagel_synkomladdning', '1'); location.reload() } }
    else await skicka(); // första inloggningen: gästdatan blir kontots
  } catch (e) { console.warn('synk misslyckades (spelar vidare lokalt)', e) }
  const push = () => skicka().catch(() => { });
  addEventListener('pagehide', push); document.addEventListener('visibilitychange', () => document.hidden && push()); setInterval(push, 30000);
  return { inloggad: true, epost: epost() } }
