// Optional sync through the user's own Google Drive, in the hidden app-data folder (scope drive.appdata).
// The app's author never receives the data: the browser talks to Google directly.
import { GOOGLE_CLIENT_ID } from './config.js';
import { db } from './db.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const FILE = 'readknead-data.json';
const LS = 'readknead.googleSync';
let token = null, tokenExp = 0, tokenClient = null, fileId = null, timer = null, busy = false;
const subs = new Set();
// dirty: there are local changes that aren't in Drive yet (kept across restarts)
// pulled: Drive has been checked at least once since the app was opened
export const state = { enabled: false, status: 'off', lastSync: 0, error: '', dirty: false, pulled: false };

export const available = () => !!GOOGLE_CLIENT_ID;
const set = (patch) => { Object.assign(state, patch); subs.forEach((f) => f(state)); };
export const onState = (f) => subs.add(f);

try { const s = JSON.parse(localStorage.getItem(LS) || '{}'); state.enabled = !!s.enabled; state.lastSync = s.lastSync || 0; state.dirty = !!s.dirty; } catch {}
const save = () => { try { localStorage.setItem(LS, JSON.stringify({ enabled: state.enabled, lastSync: state.lastSync, dirty: state.dirty })); } catch {} };
export const signedIn = () => hasToken();

function loadGis() {
  if (window.google && window.google.accounts) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = resolve; s.onerror = () => reject(new Error('Не удалось загрузить вход Google'));
    document.head.appendChild(s);
  });
}

function getToken(prompt) {
  return new Promise((resolve, reject) => {
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        if (r.error) return reject(new Error(r.error === 'access_denied' ? 'Доступ не разрешён' : 'Вход не удался'));
        if (!window.google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return reject(new Error('Нужно разрешить доступ к папке приложения в Google Drive'));
        token = r.access_token; tokenExp = Date.now() + (r.expires_in - 60) * 1000; resolve();
      },
      error_callback: (e) => reject(new Error(e && e.type === 'popup_closed' ? 'Окно входа закрыто' : 'Вход не удался'))
    });
    tokenClient.requestAccessToken({ prompt });
  });
}

const hasToken = () => token && Date.now() < tokenExp;

async function api(url, opts = {}) {
  const res = await fetch(url, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + token }, opts.headers || {}) }));
  if (res.status === 401) { token = null; throw Object.assign(new Error('Сессия Google истекла'), { expired: true }); }
  if (!res.ok) throw new Error('Google Drive ответил ошибкой ' + res.status);
  return res;
}

async function findFile() {
  if (fileId) return fileId;
  const q = encodeURIComponent(`name='${FILE}'`);
  const r = await (await api(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)`)).json();
  fileId = r.files && r.files[0] ? r.files[0].id : null;
  return fileId;
}

async function upload(data) {
  const body = JSON.stringify(data);
  const id = await findFile();
  if (id) {
    await api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
    return;
  }
  const boundary = 'readknead' + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name: FILE, parents: ['appDataFolder'], mimeType: 'application/json' });
  const multipart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
  const r = await (await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body: multipart })).json();
  fileId = r.id;
}

// Pull remote, merge into local, push the merged result. Returns true if local data changed.
export async function syncNow() {
  if (!state.enabled || busy) return false;
  if (!hasToken()) { set({ status: 'needs-tap' }); return false; }
  busy = true; set({ status: 'syncing', error: '' });
  const wasDirty = state.dirty; state.dirty = false;
  try {
    let changed = false;
    const id = await findFile();
    if (id) {
      const remote = await (await api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`)).json().catch(() => null);
      if (remote) changed = await db.merge(remote);
    }
    await upload(await db.snapshot());
    state.lastSync = Date.now(); state.pulled = true; save();
    set({ status: 'ok' });
    return changed;
  } catch (e) {
    if (wasDirty) state.dirty = true; save();
    set({ status: e.expired ? 'needs-tap' : 'error', error: e.message });
    return false;
  } finally { busy = false; }
}

// Must run from a tap: Google opens its window.
export async function connect() {
  await loadGis();
  await getToken(state.enabled ? '' : 'consent');
  state.enabled = true; save();
  return syncNow();
}

export async function disconnect() {
  try { if (token && window.google) window.google.accounts.oauth2.revoke(token, () => {}); } catch {}
  token = null; fileId = null; state.enabled = false; save();
  set({ status: 'off' });
}

// After any local change, push a few seconds later while the session is valid.
db.onChange(() => {
  if (!state.enabled) return;
  if (!state.dirty) { state.dirty = true; save(); set({}); }
  clearTimeout(timer);
  timer = setTimeout(() => { if (hasToken()) syncNow(); else set({ status: 'needs-tap' }); }, 4000);
});

if (state.enabled) set({ status: 'needs-tap' });

// Send changes right away (page turned, book closed, app hidden) — only while the Google session is valid.
export function flush() {
  if (!state.enabled || !state.dirty || !hasToken()) return;
  clearTimeout(timer); syncNow();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
