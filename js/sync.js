// Optional sync through the user's own Google Drive, in the hidden app-data folder (scope drive.appdata).
// The app's author never receives the data: the browser talks to Google directly.
import { GOOGLE_CLIENT_ID } from './config.js';
import { db } from './db.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const SCOPES = SCOPE + ' profile'; // profile: only the first name, for the greeting
const FILE = 'readknead-data.json';
const LS = 'readknead.googleSync';
let token = null, tokenExp = 0, tokenClient = null, fileId = null, timer = null, busy = false;
const subs = new Set();
// dirty: there are local changes that aren't in Drive yet (kept across restarts)
// pulled: Drive has been checked at least once since the app was opened
// auto: the sign-in is permanent (see functions/api/google), so everything syncs by itself
export const state = { enabled: false, auto: false, status: 'off', lastSync: 0, error: '', dirty: false, pulled: false };

export const available = () => !!GOOGLE_CLIENT_ID;
const set = (patch) => { Object.assign(state, patch); subs.forEach((f) => f(state)); };
export const onState = (f) => subs.add(f);

try { const s = JSON.parse(localStorage.getItem(LS) || '{}'); state.enabled = !!s.enabled; state.lastSync = s.lastSync || 0; state.dirty = !!s.dirty; state.auto = !!s.auto; } catch {}
const save = () => { try { localStorage.setItem(LS, JSON.stringify({ enabled: state.enabled, lastSync: state.lastSync, dirty: state.dirty, auto: state.auto })); } catch {} };
// something is wrong and the reader has to press the button
export const needsHelp = () => state.enabled && (state.status === 'needs-tap' || state.status === 'error');
export const signedIn = () => state.enabled && !needsHelp() && (hasToken() || state.auto);
// data that came from the other device
const dataSubs = new Set();
export const onData = (f) => dataSubs.add(f);

// A fresh one-hour token from the permanent sign-in, without any window.
// server: true — the site supports it, false — it isn't set up (then only the one-hour sign-in from a tap)
let server = null, renewing = null;
function renew() {
  if (renewing) return renewing;
  renewing = (async () => {
    let r;
    try { r = await fetch('/api/google/token', { method: 'POST', headers: { 'X-Requested-With': 'XMLHttpRequest' } }); } catch { throw new Error('Нет связи с интернетом'); }
    if (r.ok) {
      const t = await r.json();
      server = true; token = t.access_token; tokenExp = Date.now() + (t.expires_in - 60) * 1000;
      state.auto = true; save(); fillName();
      return true;
    }
    if ([401, 404, 405, 501].includes(r.status)) { server = r.status === 401; state.auto = false; save(); return false; }
    throw new Error('Google сейчас не отвечает');
  })().finally(() => { renewing = null; });
  return renewing;
}
const ensureToken = async () => !!hasToken() || (server !== false && await renew());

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
      scope: SCOPES,
      callback: (r) => {
        if (r.error) return reject(new Error(r.error === 'access_denied' ? 'Доступ не разрешён' : 'Вход не удался'));
        if (!window.google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return reject(new Error('Нужно разрешить доступ к папке приложения в Google Drive'));
        token = r.access_token; tokenExp = Date.now() + (r.expires_in - 60) * 1000; resolve();
        fillName();
      },
      error_callback: (e) => reject(new Error(e && e.type === 'popup_closed' ? 'Окно входа закрыто' : 'Вход не удался'))
    });
    tokenClient.requestAccessToken({ prompt });
  });
}

const hasToken = () => token && Date.now() < tokenExp;
// the greeting's name from the Google account, unless the reader typed her own
async function fillName() {
  try {
    if (localStorage.getItem('readknead.nameSet') || localStorage.getItem('readknead.name')) return;
    const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + token } });
    if (!r.ok) return;
    const u = await r.json(), n = (u.given_name || (u.name || '').split(' ')[0] || '').trim();
    if (n) localStorage.setItem('readknead.name', n);
  } catch {}
}

async function api(url, opts = {}, again) {
  if (!(await ensureToken())) throw Object.assign(new Error('Нужно войти в Google'), { expired: true });
  let res;
  try { res = await fetch(url, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + token }, opts.headers || {}) })); } catch { throw new Error('Нет связи с Google Drive'); }
  if (res.status === 401) { token = null; if (!again) return api(url, opts, true); throw Object.assign(new Error('Сессия Google истекла'), { expired: true }); }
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

// After a failure try again by itself: 15 s, 30 s, 1, 2, then every 5 minutes
let fails = 0, retryT = null, again = false;
function failed(e) {
  save();
  set({ status: e.expired ? 'needs-tap' : 'error', error: e.message });
  clearTimeout(retryT);
  if (!e.expired) retryT = setTimeout(syncNow, [15, 30, 60, 120, 300][Math.min(fails++, 4)] * 1000);
}

// Pull remote, merge into local, push the merged result. Returns true if local data changed.
export async function syncNow() {
  if (!state.enabled) return false;
  if (busy) { again = true; return false; }
  busy = true; clearTimeout(retryT); set({ status: 'syncing', error: '' });
  const wasDirty = state.dirty; state.dirty = false;
  let changed = false;
  try {
    const id = await findFile();
    if (id) {
      const remote = await (await api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`)).json().catch(() => null);
      if (remote) changed = await db.merge(remote);
    }
    if (!id || wasDirty || state.dirty || changed || !state.lastSync) await upload(await db.snapshot());
    state.lastSync = Date.now(); state.pulled = true; save();
    set({ status: 'ok' });
    setTimeout(pushPhotos, 0);
  } catch (e) {
    if (wasDirty) state.dirty = true;
    failed(e);
  } finally {
    busy = false;
    if (again) { again = false; clearTimeout(timer); timer = setTimeout(syncNow, 2000); } // changed while syncing
  }
  if (changed) dataSubs.forEach((f) => f());
  return changed;
}

// Must run from a tap. The first time it goes to Google's page and comes back to the same screen.
export async function connect() {
  if (server !== false && await renew()) { state.enabled = true; save(); return syncNow(); }
  if (server) {
    location.href = '/api/google/login?to=' + encodeURIComponent(location.hash || '#/');
    return new Promise(() => {}); // the page is leaving
  }
  await loadGis();
  await getToken(state.enabled ? '' : 'consent');
  state.enabled = true; save();
  return syncNow();
}

// Only this device signs out: revoking the access in Google would also cut off the other devices
export async function disconnect() {
  if (server) await fetch('/api/google/logout', { method: 'POST', headers: { 'X-Requested-With': 'XMLHttpRequest' } }).catch(() => {});
  clearTimeout(timer); clearTimeout(retryT);
  token = null; fileId = null; state.enabled = false; state.auto = false; state.dirty = false; state.lastSync = 0; state.pulled = false; save();
  set({ status: 'off' });
}

// After any local change, push a few seconds later.
db.onChange(() => {
  if (!state.enabled) return;
  if (!state.dirty) { state.dirty = true; save(); set({}); }
  clearTimeout(timer);
  timer = setTimeout(syncNow, 4000);
});

// Send changes right away (page turned, book closed, app hidden)
export function flush() {
  if (!state.enabled || !state.dirty || needsHelp()) return;
  clearTimeout(timer); syncNow();
}
// By itself: when the app opens, comes back to the screen or gets the internet back, and every 5 minutes for news from the other device
const fresh = () => { if (state.enabled && state.status !== 'needs-tap' && document.visibilityState === 'visible') syncNow(); };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); else if (Date.now() - state.lastSync > 30000) fresh(); });
addEventListener('online', fresh);
setInterval(fresh, 300000);
// back from Google with the browser's Back button: the page is restored with its buttons still disabled
addEventListener('pageshow', (e) => { if (e.persisted && server) location.reload(); });

// Called once at start; returns a message when we've just come back from Google's page
export function start() {
  if (!available()) return '';
  const back = new URLSearchParams(location.search).get('google');
  if (back) {
    history.replaceState(null, '', location.pathname + location.hash);
    if (back === 'ok') { state.enabled = true; state.auto = true; save(); }
  }
  if (state.enabled) syncNow(); else renew().catch(() => {}); // only to learn which sign-in this site has
  return { ok: 'Google Drive подключён', denied: 'Доступ не разрешён', scope: 'Нужно разрешить доступ к папке приложения в Google Drive', error: 'Вход не удался, попробуй ещё раз' }[back] || '';
}

// Page photos: each is its own file in the app's hidden Drive folder, so they survive and reach the other device.
export async function uploadPhoto(blob, name) {
  const boundary = 'mhph' + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name, parents: ['appDataFolder'], mimeType: 'image/jpeg' });
  const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: image/jpeg\r\n\r\n`, blob, `\r\n--${boundary}--`]);
  const r = await (await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body })).json();
  return r.id || null;
}
export async function downloadPhoto(driveId) {
  if (!state.enabled || !driveId) return null;
  return (await api(`https://www.googleapis.com/drive/v3/files/${driveId}?alt=media`)).blob();
}
export async function deletePhoto(driveId) {
  if (!state.enabled || !driveId) return;
  await api(`https://www.googleapis.com/drive/v3/files/${driveId}`, { method: 'DELETE' });
}
// progress of single photos for the upload screen: fn(photoId, 'up' | 'ok' | 'err')
const photoSubs = new Set();
export const onPhoto = (f) => { photoSubs.add(f); return () => photoSubs.delete(f); };
const photoState = (id, st) => photoSubs.forEach((f) => f(id, st));
// send photos that are only on this device yet, one by one
let photoBusy = false, photoAgain = false;
export async function pushPhotos() {
  if (!state.enabled || state.status === 'needs-tap') return;
  if (photoBusy) { photoAgain = true; return; } // photos added meanwhile get their own round
  photoBusy = true;
  let id = null;
  try {
    do {
      photoAgain = false;
      for (id of await db.keys('photos')) {
        const ph = await db.get('photos', id);
        if (!ph || ph.driveId || !ph.blob || !(await db.get('slices', ph.sliceId))) continue; // no slice: its book was deleted
        photoState(id, 'up');
        const driveId = await uploadPhoto(ph.blob, id.replace(/[^\w-]/g, '_') + '.jpg');
        if (!driveId) throw new Error('Google Drive не принял фото');
        const kept = await db.update('photos', id, (cur) => cur && Object.assign({}, cur, { driveId }));
        if (!kept) { await deletePhoto(driveId).catch(() => {}); continue; } // removed while it was uploading
        // remember the Drive copy in the page too, so the other device can fetch it
        await db.update('slices', ph.sliceId, (sl) => sl && (sl.pages || []).some((p) => p.photo === id) ? Object.assign({}, sl, { pages: sl.pages.map((p) => (p.photo === id ? Object.assign({}, p, { photoDrive: driveId }) : p)) }) : undefined);
        photoState(id, 'ok');
      }
      id = null;
      // the text of electronic books
      for (const b of await db.all('books')) {
        if (b.source !== 'epub' || b.textDrive) continue;
        const text = await db.get('photos', 'epub:' + b.id);
        if (!text || !text.pages) continue;
        const textDrive = await uploadPhoto(new Blob([JSON.stringify(text.pages)], { type: 'application/json' }), 'epub-' + b.id + '.json');
        if (textDrive) await db.update('books', b.id, (cur) => cur && Object.assign({}, cur, { textDrive }));
      }
    } while (photoAgain);
    fails = 0;
  } catch (e) { if (id) photoState(id, 'err'); failed(e); } finally { photoBusy = false; }
}
