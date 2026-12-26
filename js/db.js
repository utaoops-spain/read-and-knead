// Local storage in the browser (IndexedDB). Records carry updatedAt so two devices can be merged through Google Drive.
// Deleted records stay as small tombstones ({id, deleted: true}) so a deletion also reaches the other device.
const DB_NAME = 'readknead';
const VERSION = 2;
export const SYNCED = ['books', 'slices', 'words'];
let dbp;
const listeners = new Set();

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('books')) d.createObjectStore('books', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('slices')) d.createObjectStore('slices', { keyPath: 'id' }).createIndex('bookId', 'bookId');
      if (!d.objectStoreNames.contains('words')) d.createObjectStore('words', { keyPath: 'id' }).createIndex('bookId', 'bookId');
      if (!d.objectStoreNames.contains('cache')) d.createObjectStore('cache', { keyPath: 'key' });
      // page photos (not in the sync snapshot — they go to Drive as separate files)
      if (!d.objectStoreNames.contains('photos')) d.createObjectStore('photos', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then((d) => new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then((v) => { out = v; });
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}
const p = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const changed = (store) => { if (SYNCED.includes(store)) listeners.forEach((f) => f(store)); };
const live = (rows) => rows.filter((r) => r && !r.deleted);

export const db = {
  onChange(fn) { listeners.add(fn); },
  async get(store, key) { const r = await tx(store, 'readonly', (s) => p(s.get(key))); return r && !r.deleted ? r : undefined; },
  async put(store, value) {
    const v = SYNCED.includes(store) ? Object.assign({}, value, { updatedAt: Date.now() }) : value;
    await tx(store, 'readwrite', (s) => { s.put(v); });
    changed(store);
    return v;
  },
  // read-modify-write in one transaction, so parallel jobs (upload, recognition) don't overwrite each other.
  // fn gets the current record (or undefined) and returns the new one, or nothing to leave it as is
  async update(store, key, fn) {
    let v;
    await tx(store, 'readwrite', async (s) => {
      const cur = await p(s.get(key)), next = fn(cur && !cur.deleted ? cur : undefined);
      if (next) { v = SYNCED.includes(store) ? Object.assign({}, next, { updatedAt: Date.now() }) : next; s.put(v); }
    });
    if (v) changed(store);
    return v;
  },
  async keys(store) { return tx(store, 'readonly', (s) => p(s.getAllKeys())); },
  // keeps the given updatedAt: a restored record must not win over a newer one from Drive
  async putAsIs(store, value) { await tx(store, 'readwrite', (s) => { s.put(value); }); changed(store); },
  async drop(store, key) { await tx(store, 'readwrite', (s) => { s.delete(key); }); },
  async all(store) { return live(await tx(store, 'readonly', (s) => p(s.getAll()))); },
  async raw(store) { return tx(store, 'readonly', (s) => p(s.getAll())); },
  async byBook(store, bookId) { return live(await tx(store, 'readonly', (s) => p(s.index('bookId').getAll(bookId)))); },
  async remove(store, id, bookId) {
    await tx(store, 'readwrite', (s) => { s.put({ id, bookId, deleted: true, updatedAt: Date.now() }); });
    changed(store);
  },
  async deleteBook(bookId) {
    const now = Date.now();
    const [slices, words] = await Promise.all([this.byBook('slices', bookId), this.byBook('words', bookId)]);
    await tx('slices', 'readwrite', (s) => slices.forEach((x) => s.put({ id: x.id, bookId, deleted: true, updatedAt: now })));
    await tx('words', 'readwrite', (s) => words.forEach((x) => s.put({ id: x.id, bookId, deleted: true, updatedAt: now })));
    await tx('books', 'readwrite', (s) => { s.put({ id: bookId, deleted: true, updatedAt: now }); });
    changed('books');
  },
  async cacheGet(key) { const r = await tx('cache', 'readonly', (s) => p(s.get(key))); return r ? r.data : undefined; },
  async cachePut(key, data) { await tx('cache', 'readwrite', (s) => { s.put({ key, data }); }); },
  async snapshot() {
    const out = { app: 'readknead', version: 1, savedAt: new Date().toISOString() };
    for (const s of SYNCED) out[s] = await this.raw(s);
    return out;
  },
  // Merge another snapshot in: for each record the newer updatedAt wins. Returns true if anything local changed.
  async merge(data) {
    if (!data || data.app !== 'readknead') throw new Error('Это не файл Read&Knead');
    let any = false;
    for (const store of SYNCED) {
      const incoming = Array.isArray(data[store]) ? data[store] : [];
      if (!incoming.length) continue;
      const mine = new Map((await this.raw(store)).map((r) => [r.id, r]));
      const take = incoming.filter((r) => r && r.id && (!mine.has(r.id) || (r.updatedAt || 0) > (mine.get(r.id).updatedAt || 0)));
      if (take.length) { any = true; await tx(store, 'readwrite', (s) => take.forEach((r) => s.put(r))); }
    }
    return any;
  },
  async wipe() {
    for (const s of [...SYNCED, 'cache', 'photos']) await tx(s, 'readwrite', (st) => { st.clear(); });
  }
};

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
