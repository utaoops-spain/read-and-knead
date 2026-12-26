// Permanent Google sign-in (Cloudflare Pages Function). Nothing is stored here:
// the long-lived Google key goes back to the reader's own browser as an encrypted cookie that page scripts can't read.
// Needs the GOOGLE_CLIENT_SECRET secret in Cloudflare (see SETUP.md). Without it the app keeps the old one-hour sign-in.
import { GOOGLE_CLIENT_ID } from '../../../js/config.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const PATH = 'Path=/api/google; HttpOnly; Secure';
const YEAR = 60 * 60 * 24 * 365;
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function cookieKey(secret) {
  const raw = await crypto.subtle.importKey('raw', enc.encode(secret), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('readknead'), info: enc.encode('google-session') }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function seal(text, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cookieKey(secret), enc.encode(text)));
  return b64(iv) + '.' + b64(data);
}
async function unseal(value, secret) {
  try {
    const [iv, data] = value.split('.').map(unb64);
    return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await cookieKey(secret), data));
  } catch { return null; }
}
const cookie = (request, name) => {
  const m = (request.headers.get('Cookie') || '').split(/;\s*/).find((c) => c.startsWith(name + '='));
  return m ? m.slice(name.length + 1) : '';
};
const session = (value, age = YEAR) => `mh_google=${value}; Max-Age=${age}; SameSite=Strict; ${PATH}`;
const state = (value, age = 600) => `mh_state=${value}; Max-Age=${age}; SameSite=Lax; ${PATH}`; // Lax: must come back with Google's redirect

function reply(status, body, cookies = [], headers = {}) {
  const h = new Headers({ 'Cache-Control': 'no-store', ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers });
  cookies.forEach((c) => h.append('Set-Cookie', c));
  return new Response(body ? JSON.stringify(body) : null, { status, headers: h });
}
const google = (params) => fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams(params) });
// only screens of this app, never an outside address; 'kindle' is the light version for e-readers
const screen = (v) => (v === 'kindle' || /^#\/[\w:/-]*$/.test(v || '') ? v : '#/');
// Sign-in by a code typed on the phone, for e-readers where Google's own page doesn't open (optional, see SETUP.md).
// It needs its own Google client, so its keys are marked with 'tv|' and renewed with that client.
const TV = 'tv|';
const tvClient = (env) => (env.GOOGLE_TV_CLIENT_ID && env.GOOGLE_TV_CLIENT_SECRET ? { client_id: env.GOOGLE_TV_CLIENT_ID, client_secret: env.GOOGLE_TV_CLIENT_SECRET } : null);
const device = (value, age) => `mh_device=${value}; Max-Age=${age}; SameSite=Strict; ${PATH}`;

export async function onRequestGet({ request, env, params }) {
  const url = new URL(request.url), secret = env.GOOGLE_CLIENT_SECRET;
  const redirect_uri = url.origin + '/api/google/callback';
  const back = (result, to) => reply(302, null, [state('', 0)], { Location: screen(to) === 'kindle' ? `/kindle/?google=${result}` : `/?google=${result}${screen(to)}` });
  if (!secret) return back('error');

  if (params.action === 'login') {
    const nonce = b64(crypto.getRandomValues(new Uint8Array(18)));
    const q = new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, redirect_uri, response_type: 'code', scope: SCOPE + ' profile', access_type: 'offline', prompt: 'consent', state: nonce });
    return reply(302, null, [state(nonce + '.' + encodeURIComponent(screen(url.searchParams.get('to'))))], { Location: 'https://accounts.google.com/o/oauth2/v2/auth?' + q });
  }

  if (params.action === 'callback') {
    const saved = cookie(request, 'mh_state'), dot = saved.indexOf('.');
    let to = '#/'; try { to = decodeURIComponent(saved.slice(dot + 1)); } catch {}
    if (dot < 1 || url.searchParams.get('state') !== saved.slice(0, dot)) return back('error');
    if (!url.searchParams.get('code')) return back('denied', to);
    const r = await google({ client_id: GOOGLE_CLIENT_ID, client_secret: secret, code: url.searchParams.get('code'), grant_type: 'authorization_code', redirect_uri });
    const t = await r.json().catch(() => ({}));
    if (!r.ok || !t.refresh_token) return back('error', to);
    if (!String(t.scope || '').split(' ').includes(SCOPE)) return back('scope', to);
    const res = back('ok', to);
    res.headers.append('Set-Cookie', session(await seal(t.refresh_token, secret)));
    return res;
  }
  return reply(404, { error: 'not_found' });
}

export async function onRequestPost({ request, env, params }) {
  const secret = env.GOOGLE_CLIENT_SECRET;
  if (!secret) return reply(501, { error: 'not_configured' });
  // only this site's own pages may ask
  if (request.headers.get('Origin') !== new URL(request.url).origin || request.headers.get('X-Requested-With') !== 'XMLHttpRequest') return reply(403, { error: 'forbidden' });
  if (params.action === 'logout') return reply(200, { ok: true }, [session('', 0)]);
  const tv = tvClient(env);
  if (params.action === 'device' && tv) {
    const r = await fetch('https://oauth2.googleapis.com/device/code', { method: 'POST', body: new URLSearchParams({ client_id: tv.client_id, scope: SCOPE + ' profile' }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.device_code) return reply(502, { error: 'google' });
    return reply(200, { user_code: d.user_code, verification_url: d.verification_url, expires_in: d.expires_in, interval: d.interval }, [device(await seal(d.device_code, secret), d.expires_in)]);
  }
  if (params.action === 'poll' && tv) {
    const saved = cookie(request, 'mh_device'), device_code = saved && await unseal(saved, secret);
    if (!device_code) return reply(400, { error: 'expired' });
    const r = await google({ ...tv, device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' });
    const t = await r.json().catch(() => ({}));
    if (t.error === 'authorization_pending') return reply(200, { wait: true });
    if (t.error === 'slow_down') return reply(200, { wait: true, slow: true });
    if (t.error === 'access_denied') return reply(403, { error: 'denied' }, [device('', 0)]);
    if (!r.ok || !t.refresh_token) return reply(r.status >= 500 ? 502 : 400, { error: 'google' });
    if (!String(t.scope || '').split(' ').includes(SCOPE)) return reply(403, { error: 'scope' }, [device('', 0)]);
    return reply(200, { ok: true }, [device('', 0), session(await seal(TV + t.refresh_token, secret))]);
  }
  if (params.action !== 'token') return reply(404, { error: 'not_found' });

  const value = cookie(request, 'mh_google');
  const key = value && await unseal(value, secret), byTv = !!key && key.startsWith(TV);
  if (!key || (byTv && !tv)) return reply(401, { error: 'signed_out', code: !!tv });
  const r = await google({ ...(byTv ? tv : { client_id: GOOGLE_CLIENT_ID, client_secret: secret }), refresh_token: byTv ? key.slice(TV.length) : key, grant_type: 'refresh_token' });
  const t = await r.json().catch(() => ({}));
  if (t.error === 'invalid_grant') return reply(401, { error: 'signed_out', code: !!tv }, [session('', 0)]);
  if (!r.ok || !t.access_token) return reply(502, { error: 'google' });
  return reply(200, { access_token: t.access_token, expires_in: t.expires_in }, [session(value)]);
}
