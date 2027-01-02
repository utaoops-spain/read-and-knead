import { db, uid } from './db.js';
import { lookup, verbOf, DICT } from './dict.js';
import { settings, PROVIDERS, aiName, activeName, pickModel, fileToPart, readPage, readText, readMissing, translatePage, setBookNotes, notesOf, geminiOut, summarizeBook, ocrPage, shrink, thumbnail, explain, translateSentence, otherMeanings, GeminiError } from './gemini.js';
import * as sync from './sync.js';
import { readEpub, paginate } from './epub.js';
import { wordText, setText, wordCard, setCard, shareImage, shareText } from './share.js';
import { cakeSVG, layersSVG, boxSVG, candySVG } from './art.js';

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
const go = (h) => { location.hash = h; };
const plural = (n, one, few, many) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many; };
const hashStr = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const COVERS = [['#C4185C', '#E8B964'], ['#3D1A14', '#F4B6C9'], ['#E8B964', '#6B2E22'], ['#8E0F42', '#FFF4E6'], ['#F4B6C9', '#8E0F42']];

const I = {
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.28 5.44 L9.63 5.31 L9.95 2.83 L14.05 2.83 L14.37 5.31 L14.72 5.44 L15.06 5.59 L17.04 4.06 L19.94 6.96 L18.41 8.94 L18.56 9.28 L18.69 9.63 L21.17 9.95 L21.17 14.05 L18.69 14.37 L18.56 14.72 L18.41 15.06 L19.94 17.04 L17.04 19.94 L15.06 18.41 L14.72 18.56 L14.37 18.69 L14.05 21.17 L9.95 21.17 L9.63 18.69 L9.28 18.56 L8.94 18.41 L6.96 19.94 L4.06 17.04 L5.59 15.06 L5.44 14.72 L5.31 14.37 L2.83 14.05 L2.83 9.95 L5.31 9.63 L5.44 9.28 L5.59 8.94 L4.06 6.96 L6.96 4.06 L8.94 5.59 Z"/><circle cx="12" cy="12" r="3"/></svg>',
  shelf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3h4v18H3zM9.5 3h4v18h-4zM15.7 4.1l3.7-.9 3.2 16.9-3.7.9z"/></svg>',
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.4 5.1a5.2 5.2 0 0 0-7.4 0L12 6.2l-1-1.1a5.2 5.2 0 0 0-7.4 7.4l1 1.1L12 21l7.4-7.4 1-1.1a5.2 5.2 0 0 0 0-7.4z"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  gallery: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 6"/></svg>',
  speak: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
  cherry: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.3 9.2Q12.7 4.6 17.6 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M12.3 9.6C10.8 8 6.4 8.3 6.5 13.2c.1 4.2 3 6.3 5.8 6.1 2.8.2 5.7-1.9 5.8-6.1.1-4.9-4.3-5.2-5.8-3.6z" fill="currentColor"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  cherryO: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.3 9.2Q12.7 4.6 17.6 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M12.3 9.6C10.8 8 6.4 8.3 6.5 13.2c.1 4.2 3 6.3 5.8 6.1 2.8.2 5.7-1.9 5.8-6.1.1-4.9-4.3-5.2-5.8-3.6z" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.6 1.5A3.3 3.3 0 0 0 7 18z"/></svg>'
};

let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}
function confirmBox(title, text, okLabel = 'Удалить') {
  return new Promise((resolve) => {
    const o = document.createElement('div');
    o.className = 'overlay';
    o.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-t"><h2 id="dlg-t">${esc(title)}</h2><p class="muted" style="margin:0">${esc(text)}</p><div class="grid2"><button class="btn ghost" data-v="0">Отмена</button><button class="btn" data-v="1">${esc(okLabel)}</button></div></div>`;
    o.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b || e.target === o) { o.remove(); resolve(b ? b.dataset.v === '1' : false); } });
    document.body.appendChild(o); $('[data-v="0"]', o).focus();
  });
}
function tabbar(cur) {
  const t = (h, k, icon, label) => `<a href="${h}" ${cur === k ? 'aria-current="page"' : ''}>${icon}${label}</a>`;
  return `<nav class="tabbar" aria-label="Разделы">${t('#/', 'shelf', I.shelf, 'Полка')}${t('#/words', 'words', I.box, 'Коробка слов')}${t('#/settings', 'settings', I.gear, 'Настройки')}</nav>`;
}
const logo = (small) => `<h1 class="logo${small === 'line' ? ' line' : small ? ' small' : ''}" aria-label="Read&amp;Knead"><span class="mil" aria-hidden="true">READ &amp;</span><span class="bar"></span><span class="hojas" aria-hidden="true">KNEAD</span><span class="bar"></span></h1>`;
function errMsg(e) { return e instanceof GeminiError ? e.message : (e && e.message) || 'Что-то пошло не так'; }

/* ---------- book math ---------- */
const isAdvent = (b) => b.mode === 'advent';
function plan(b) {
  if (isAdvent(b)) return { per: 0, count: b.days };
  const len = Math.max(1, b.totalPages - b.startPage + 1);
  const per = b.per > 0 ? b.per : Math.max(1, Math.ceil(len / b.days));
  const count = Math.ceil(len / per);
  return { per, count };
}
function range(b, n) {
  if (isAdvent(b)) return { from: null, to: null };
  const { per } = plan(b);
  const from = b.startPage + (n - 1) * per;
  return { from, to: Math.min(b.totalPages, from + per - 1) };
}
const label = (b, n) => isAdvent(b) ? `день ${n}` : `стр. ${range(b, n).from}–${range(b, n).to}`;
const unit = (b, n, cap) => (isAdvent(b) ? (cap ? 'День ' : 'день ') : (cap ? 'Кусочек ' : 'кусочек ')) + n;
const readIn = (st, g) => { let k = 0; for (let n = g.from; n <= g.to; n++) { const s = st.byN.get(n); if (s && s.status === 'read') k++; } return k; };
// reading rhythm: every N days (1 = daily) or once a month ('m')
const everyOf = (b) => (b && b.every) || 1;
function addEvery(d, every, k) { const x = new Date(d); x.setHours(0, 0, 0, 0); if (every === 'm') x.setMonth(x.getMonth() + k); else x.setDate(x.getDate() + k * every); return x; }
const everyText = (e) => e === 'm' ? 'раз в месяц' : e === 1 ? 'каждый день' : e === 7 ? 'раз в неделю' : `раз в ${e} ${plural(e, 'день', 'дня', 'дней')}`;
const shortDate = (d) => d.toLocaleDateString('ru', { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '');
function sliceDate(b, n) { return addEvery(b.startDate, everyOf(b), n - 1); }
// when a slice is due: counted from the last slice read, so a late slice moves the plan instead of piling up
function dueDate(b, st, n) {
  const e = everyOf(b);
  // daily books: the current slice is always today's, as in the book card
  if (e === 1) return addEvery(today0(), 1, n - st.cur);
  let last = null;
  st.byN.forEach((s) => { if (s.status === 'read' && !s.skipped && s.readAt && s.n < st.cur && (!last || s.n > last.n)) last = s; });
  const base = last ? addEvery(last.readAt, e, 1) : sliceDate(b, st.cur);
  return addEvery(base, e, n - st.cur);
}
const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
// Big books: one small cake per calendar month.
function groups(b) {
  const { count } = plan(b);
  if (count <= 31) return [{ name: '', from: 1, to: count }];
  const out = [];
  for (let n = 1; n <= count; n++) {
    const d = sliceDate(b, n), name = MONTHS[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '');
    if (!out.length || out[out.length - 1].name !== name) out.push({ name, from: n, to: n });
    else out[out.length - 1].to = n;
  }
  return out;
}
async function bookState(b) {
  const slices = await db.byBook('slices', b.id);
  const byN = new Map(slices.map((s) => [s.n, s]));
  const { count } = plan(b);
  let cur = count + 1;
  for (let n = 1; n <= count; n++) { const s = byN.get(n); if (!s || s.status !== 'read') { cur = n; break; } }
  const read = slices.filter((s) => s.status === 'read').length;
  return { byN, count, cur, read, done: cur > count };
}
function coverHTML(b, i) {
  if (b.cover) return `<div class="cover" style="padding:0;border-color:var(--gold)"><img src="${esc(b.cover)}" alt="" style="width:100%;height:100%;object-fit:cover"></div>`;
  const [bg, fg] = COVERS[i % COVERS.length];
  return `<div class="cover" style="background:${bg};color:${fg};border-color:${fg}">${esc(b.title)}</div>`;
}
async function imageToDataURL(file, max = 420) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}
async function nextAction(b) {
  const st = await bookState(b);
  if (st.done) return { st, label: 'Книга съедена — открыть торт', href: `#/book/${b.id}` };
  const s = st.byN.get(st.cur);
  if (b.source === 'epub') return { st, label: 'Читать кусочек', href: `#/read/${b.id}/${st.cur}` };
  if (isShot(s)) return { st, label: 'Читать кусочек', sub: shotText(s), href: `#/upload/${b.id}/${st.cur}` };
  if (isPaper(b) && !(s && s.status === 'ready')) return { st, label: 'Читать кусочек', href: `#/paper/${b.id}/${st.cur}` };
  if (s && s.status === 'ready') return { st, label: 'Читать кусочек', href: `#/read/${b.id}/${st.cur}` };
  return { st, label: 'Отрезать кусочек', sub: isAdvent(b) ? `сфотографировать главу дня ${st.cur}` : `сфотографировать ${label(b, st.cur)}`, href: `#/upload/${b.id}/${st.cur}` };
}

/* ---------- electronic book: the text is on the device (or in Drive); a slice is cut from it when opened ---------- */
async function epubText(b) {
  let t = await db.get('photos', 'epub:' + b.id);
  if (!t && b.textDrive) { try { const blob = await sync.downloadPhoto(b.textDrive); if (blob) { t = { id: 'epub:' + b.id, pages: JSON.parse(await blob.text()) }; await db.put('photos', t); } } catch {} }
  return t;
}
async function epubSlice(b, n) {
  const t = await epubText(b);
  if (!t) { toast(sync.signedIn() ? 'Текст книги не найден' : 'Текст книги на другом устройстве — войди через Google в настройках'); return null; }
  const r = range(b, n);
  const pages = t.pages.slice(r.from - 1, r.to).map((ps, i) => ({ number: r.from + i, paragraphs: ps, tr: [], words: [] }));
  return db.put('slices', { id: `${b.id}:${n}`, bookId: b.id, n, status: 'ready', pages, pos: 0, createdAt: Date.now() });
}

/* ---------- paper book: she reads her own copy, the app keeps the plan, the words and the stats ---------- */
// photographed, but not opened for reading yet: more photos can still be added
const isShot = (s) => !!(s && s.status === 'photos');
const pageReady = (p) => !!(p && (p.empty || (p.words || []).length));
const shotText = (s) => s.pages.every(pageReady) ? 'Готов к чтению' : `Сфотографирован · ${s.pages.length} ${plural(s.pages.length, 'страница', 'страницы', 'страниц')}`;
const isPaper = (b) => b.mode === 'paper' || !!b.paper;
async function paperScreen(id, n) {
  n = +n;
  const b = await db.get('books', id); if (!b) return go('#/');
  useBook(b);
  const { count } = plan(b), r = range(b, n), sid = `${id}:${n}`;
  let s = (await db.get('slices', sid)) || await db.put('slices', { id: sid, bookId: id, n, status: 'paper', pages: [], looked: [], pagesRead: {}, createdAt: Date.now() });
  db.put('books', Object.assign({}, b, { lastOpenedAt: Date.now() }));
  let shown = null; // the breakdown on screen: { word, sentence, d }
  const wid = (word, d) => id + ':' + hashStr(boxWord(word, d)).toString(36);
  const readCount = () => Object.keys(s.pagesRead || {}).length;
  const draw = async () => {
    const allW = await db.all('words'), box = new Set(allW.map((w) => w.id)), boxKeys = new Set(allW.map((w) => String(w.word || w.phrase || '').toLowerCase()));
    const looked = s.looked || [];
    app.innerHTML = `<div class="screen">
      <header class="top band"><a class="icon-btn" href="#/book/${id}" aria-label="К книге">${I.back}</a><div class="grow"><div class="sub">${esc(b.title)} · ${unit(b, n)} из ${count}</div><h1>${isAdvent(b) ? 'День ' + n : `Стр. ${r.from}–${r.to}`}</h1></div></header>
      <div class="scallop" aria-hidden="true"></div>
      <main class="wrap stack" style="padding-top:16px;padding-bottom:40px">
        <section class="card stack" style="gap:10px">
          <label class="label" for="pw">Незнакомое слово</label>
          <input id="pw" lang="en" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="например, bewildered" style="font-family:var(--book);font-size:20px">
          <textarea id="ps" lang="en" rows="2" placeholder="Предложение из книги — по желанию, для точного перевода" style="font-family:var(--book)"></textarea>
          <div class="grid2"><label class="btn ghost" style="white-space:nowrap">${I.camera}Фото строчки<input type="file" accept="image/*" capture="environment" id="pph" class="sr"></label><button class="btn" id="pgo" style="white-space:nowrap">Разобрать</button></div>
          <div id="pline"></div>
          <div id="pres"></div>
        </section>
        ${looked.length ? `<section class="stack" style="gap:8px"><div class="small muted" style="font-weight:700">Смотрела в этом кусочке</div><div class="chips">${looked.map((x, i) => `<button class="chip" data-l="${i}">${box.has(wid(x.word, x.d)) || boxKeys.has(boxWord(x.word, x.d)) ? I.check : ''}${esc(x.word)}</button>`).join('')}</div></section>` : ''}
        <section class="card stack" style="gap:10px">
 ${isAdvent(b) ? '' : `<div class="small muted">${readCount() ? `Прочитано ${readCount()} из ${r.to - r.from + 1} стр. этого кусочка` : 'Читаешь в своей книге — слова добавляй сюда'}</div>`}
          ${isAdvent(b) ? '' : `<div class="row" style="gap:8px;align-items:stretch"><input id="pto" type="number" inputmode="numeric" min="${r.from}" max="${b.totalPages}" placeholder="Дочитала до стр." style="flex:1;min-width:0"><button class="btn ghost" id="psave" style="flex:none">Записать</button></div>`}
          <button class="btn dark block big" id="pdone">${I.check}Кусочек съеден</button>
        </section>
      </main></div>`;
    const res = $('#pres');
    const showRes = () => {
      if (!shown) { res.innerHTML = ''; return; }
      const { word, d } = shown, w2 = wid(word, d), inBox = box.has(w2) || boxKeys.has(boxWord(word, d));
      res.innerHTML = `<div class="paper-res stack" style="gap:8px">
        <div class="phrase" lang="en">${esc(d.phrase || word)}</div>
        ${d.lemma && d.lemma.toLowerCase() !== String(d.phrase || word).toLowerCase() ? `<div class="lemma">от <b lang="en">${esc(d.lemma)}</b>${d.lemma_ru ? ' — ' + esc(d.lemma_ru) : ''}${d.kind ? ' · ' + esc(d.kind) : ''}</div>` : d.kind ? `<div class="lemma">${esc(d.kind)}${d.lemma_ru && d.lemma_ru !== d.meaning ? ' · ' + esc(d.lemma_ru) : ''}</div>` : ''}
        <div class="meaning"><small>${shown.sentence ? 'Здесь значит' : 'Значит'}</small><div>${esc(d.meaning || '—')}</div></div>
        ${d.literal ? `<div class="tip"><small>Буквально</small>${esc(d.literal)}</div>` : ''}
        ${d.grammar ? `<div class="tip"><small>Форма</small>${esc(d.grammar)}</div>` : ''}
        <div class="box-row"><button class="btn dark" id="pbx"${inBox ? ' disabled' : ''}>${inBox ? I.check + 'В коробке' : I.plus + 'В коробку'}</button><button class="cool-sq" id="pcool" aria-label="Прикольное слово">${I.cherryO || I.cherry}</button></div>
      </div>`;
      const add = async (cool) => {
        const bw = boxWord(word, d), verb = bw !== word.toLowerCase(), cur = await db.get('words', w2);
        const rec = cur || await db.put('words', { id: w2, bookId: id, sliceN: n, word: verb ? bw : word, form: verb ? (/\s/.test(bw) ? d.phrase || word : word) : '', formMeaning: verb ? d.meaning || '' : '', phrase: verb ? bw : d.phrase || word, kind: d.kind || 'слово', lemma: d.lemma || '', meaning: verb ? d.lemma_ru || d.meaning || '' : d.meaning || '', sentence: shown.sentence || '', data: d, level: 0, due: Date.now(), createdAt: Date.now() });
        if (cool) await db.put('words', Object.assign({}, rec, { cool: true }));
        box.add(w2); toast(cool ? 'Прикольное слово — в коробке' : verb ? `Положили в коробку: ${bw}` : 'Положили в коробку'); draw();
      };
      $('#pbx').addEventListener('click', () => add(false));
      $('#pcool').addEventListener('click', () => add(true));
    };
    const ask = async (word, sentence) => {
      word = word.trim(); sentence = sentence.trim();
      if (!word) return toast('Впиши слово');
      res.innerHTML = `<div class="loading"><div class="spin" aria-hidden="true"></div><span id="lt">Разбираем…</span></div>`;
      try {
        const d = await explain({ word, phrase: /\s/.test(word) ? word : '', sentence: sentence || word, book: b.title }, { priority: true, onWait: (sec) => { const l = $('#lt'); if (l) l.textContent = `Лимит ${aiName()}: ждём ${sec} сек…`; } });
        shown = { word, sentence, d };
        // remember it in this slice, newest first, one entry per word
        const looked = [{ word, sentence, d }].concat((s.looked || []).filter((x) => x.word.toLowerCase() !== word.toLowerCase())).slice(0, 60);
        s = await db.put('slices', Object.assign({}, (await db.get('slices', sid)) || s, { looked }));
        await draw(); $('#pw').value = ''; $('#ps').value = '';
      } catch (e) { res.innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; }
    };
    showRes();
    $('#pgo').addEventListener('click', () => ask($('#pw').value, $('#ps').value));
    $('#pw').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ask($('#pw').value, $('#ps').value); } });
    $$('[data-l]').forEach((c) => c.addEventListener('click', () => { shown = (s.looked || [])[+c.dataset.l]; showRes(); res.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }));
    // a photo of a line or two: recognise it, then tap the word
    $('#pph').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const pl = $('#pline'); pl.innerHTML = `<div class="loading"><div class="spin" aria-hidden="true"></div><span>Читаем строчку…</span></div>`;
      try {
        const o = await ocrPage(await fileToPart(f, 1600), b.title, { priority: true });
        const text = (o.paragraphs || []).join(' ').trim();
        if (!text) { pl.innerHTML = '<div class="err">Не получилось прочитать текст. Попробуй снять поближе и ровнее.</div>'; return; }
        const sents = text.match(/[^.!?…]+[.!?…»"]*/g) || [text];
        pl.innerHTML = `<div class="small muted">Нажми на незнакомое слово</div><div class="paper-line" lang="en">${sents.map((st, si) => st.split(/(\s+)/).map((t) => /\S/.test(t) ? `<span class="w" data-si="${si}">${esc(t)}</span>` : t).join('')).join(' ')}</div>`;
        $$('.paper-line .w').forEach((w) => w.addEventListener('click', () => {
          const word = w.textContent.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
          $('#pw').value = word; $('#ps').value = sents[+w.dataset.si].trim();
          $$('.paper-line .w').forEach((x) => x.classList.toggle('on', x === w));
          ask(word, sents[+w.dataset.si]);
        }));
      } catch (er) { pl.innerHTML = `<div class="err">${esc(errMsg(er))}</div>`; }
      e.target.value = '';
    });
    // pages: up to any page, this slice and the next ones are counted as far as she got
    const readUpTo = async (to) => {
      const today = dayKey(Date.now());
      for (let k = n; k <= count; k++) {
        const rk = range(b, k); if (rk.from > to) break;
        const cur = (await db.get('slices', `${id}:${k}`)) || { id: `${id}:${k}`, bookId: id, n: k, status: 'paper', pages: [], looked: [], pagesRead: {}, createdAt: Date.now() };
        const pr = Object.assign({}, cur.pagesRead || {});
        for (let p = rk.from; p <= Math.min(to, rk.to); p++) if (!pr[p - rk.from]) pr[p - rk.from] = today;
        const full = to >= rk.to;
        const next = await db.put('slices', Object.assign({}, cur, { pagesRead: pr }, full ? { status: 'read', readAt: cur.readAt || Date.now() } : {}));
        if (k === n) s = next;
      }
    };
    if ($('#psave')) $('#psave').addEventListener('click', async () => {
      const to = parseInt($('#pto').value, 10);
      if (!(to >= r.from)) return toast(`Страница от ${r.from}`);
      await readUpTo(Math.min(to, b.totalPages));
      const ate = to >= r.to;
      toast(ate ? 'Записано — кусочек съеден' : 'Записано');
      if (ate) { sync.flush(); go('#/book/' + id); } else draw();
    });
    $('#pdone').addEventListener('click', async () => {
      if (isAdvent(b)) s = await db.put('slices', Object.assign({}, (await db.get('slices', sid)) || s, { status: 'read', readAt: Date.now(), pagesRead: Object.assign({}, s.pagesRead || {}, { 0: dayKey(Date.now()) }) }));
      else await readUpTo(r.to);
      toast('Кусочек съеден!'); sync.flush(); go('#/book/' + id); });
  };
  await draw();
}

/* ---------- screens ---------- */
const KEY_STEPS = {
  gemini: `<li><div>Открой <a href="${PROVIDERS.gemini.keyUrl}" target="_blank" rel="noopener">aistudio.google.com/apikey</a> и войди своим Google-аккаунтом.</div></li><li><div>Нажми <b>Create API key</b> («Создать ключ») и скопируй его.</div></li>`,
  openai: `<li><div>Открой <a href="${PROVIDERS.openai.keyUrl}" target="_blank" rel="noopener">platform.openai.com/api-keys</a> и войди.</div></li><li><div>Пополни баланс в разделе <b>Billing</b> — подписка ChatGPT Plus сюда не входит.</div></li><li><div>Нажми <b>Create new secret key</b> и скопируй его.</div></li>`,
  anthropic: `<li><div>Открой <a href="${PROVIDERS.anthropic.keyUrl}" target="_blank" rel="noopener">console.anthropic.com</a> и войди.</div></li><li><div>Пополни баланс в разделе <b>Billing</b> — подписка Claude Pro сюда не входит.</div></li><li><div>Нажми <b>Create Key</b> и скопируй его.</div></li>`,
};
async function welcome(changing) {
  app.innerHTML = `<div class="screen">
    <header class="band hero">${changing ? `<a class="icon-btn corner" href="#/settings" aria-label="Назад">${I.close}</a>` : ''}${logo()}<p>Читаем книги на английском — слой за слоем</p></header>
    <div class="scallop" aria-hidden="true"></div>
    <main class="wrap stack" style="padding-top:12px;padding-bottom:40px">
      ${changing ? '' : `<p style="margin:0;font-size:17px;line-height:1.55">Фотографируешь страницы, читаешь английский текст, а на незнакомое слово нажимаешь — и видишь перевод именно в этом предложении, разбор формы и сленга.</p>`}
      <section class="card stack" id="aicard"></section>
    </main></div>`;
  let prov = settings.provider;
  const draw = () => {
    const P = PROVIDERS[prov];
    $('#aicard').innerHTML = `<h2>${changing ? 'Нейросеть' : 'Выбери нейросеть'}</h2>
      <div class="chips" role="radiogroup" aria-label="Нейросеть">${Object.entries(PROVIDERS).map(([k, v]) => `<button type="button" class="chip${k === prov ? ' on' : ''}" role="radio" aria-checked="${k === prov}" data-p="${k}">${v.name}${v.free ? ' · бесплатно' : ''}</button>`).join('')}</div>
      <p class="muted" style="margin:0">${P.free ? 'Распознаёт страницы и объясняет слова ИИ Google. Ему нужен твой личный ключ — это бесплатно, но число запросов в день ограничено.' : `Платно: ${P.company} списывает деньги с твоего баланса за каждую страницу, обычно это доли цента. Нужен ключ API — это не то же самое, что подписка.`}</p>
      <ol class="steps">${KEY_STEPS[prov]}<li><div>Вставь ключ сюда:</div></li></ol>
      <form id="kf" class="stack" autocomplete="off">
        <div class="field"><label class="label" for="key">Ключ ${P.name}</label>
          <input id="key" name="key" inputmode="text" autocapitalize="off" spellcheck="false" placeholder="${P.keyHint}" value="${esc(settings.keyFor(prov))}" required>
        </div>
        <div id="kerr" class="err" hidden></div>
        <button class="btn block big" id="kgo">Проверить и начать</button>
      </form>
      <p class="small muted" style="margin:0">Ключ хранится только на этом устройстве и отправляется только в ${P.company}.${P.free ? ' На бесплатном тарифе Google может использовать запросы для улучшения своих сервисов — не фотографируй личные документы.' : ''} <a href="privacy.html">Подробнее</a></p>`;
    app.querySelectorAll('[data-p]').forEach((c) => c.addEventListener('click', () => { prov = c.dataset.p; draw(); }));
    $('#kf').addEventListener('submit', async (e) => {
      e.preventDefault();
      const key = $('#key').value.trim(), btn = $('#kgo'), er = $('#kerr');
      er.hidden = true;
      if (!/^[\w.\-]{20,}$/.test(key)) { er.textContent = 'Похоже, это не ключ: он длинный. Скопируй его целиком, кнопкой копирования.'; er.hidden = false; return; }
      btn.disabled = true; btn.textContent = 'Проверяю…';
      try {
        const model = await pickModel(key, prov);
        settings.setFor(prov, key, model); settings.provider = prov;
        toast(`${P.name} подключён`);
        go(changing ? '#/settings' : '#/');
      } catch (err) {
        er.textContent = errMsg(err); er.hidden = false;
        btn.disabled = false; btn.textContent = 'Проверить и начать';
      }
    });
  };
  draw();
}

const myName = () => { try { return localStorage.getItem('readknead.name') || ''; } catch { return ''; } };
function greeting() {
  const h = new Date().getHours();
  const g = h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : h < 23 ? 'Добрый вечер' : 'Доброй ночи';
  return myName() ? `${g}, ${esc(myName())}` : g;
}
async function shelf() {
  const books = (await db.all('books')).sort((a, b) => (b.lastOpenedAt || b.createdAt) - (a.lastOpenedAt || a.createdAt));
  // every book's next slice and when it is due: all the ones due today get a card
  const plans = await Promise.all(books.map(async (b) => { const act = await nextAction(b); return { b, a: act, due: act.st.done ? null : dueDate(b, act.st, act.st.cur) }; }));
  const t0 = today0();
  const dueNow = plans.filter((p) => p.due && p.due <= t0).sort((x, y) => x.due - y.due);
  const ahead = plans.filter((p) => p.due && p.due > t0).sort((x, y) => x.due - y.due);
  const card = ({ b, a, due }) => {
    const g = groups(b), gi = Math.max(0, g.findIndex((x) => a.st.cur >= x.from && a.st.cur <= x.to));
    const grp = a.st.done ? g[g.length - 1] : g[gi];
    const tag = a.st.done ? 'Книга прочитана' : !due ? '' : due > t0 ? 'Следующий · ' + shortDate(due) : +due === +t0 ? 'Сегодня' : 'Ждёт с ' + due.toLocaleDateString('ru', { day: 'numeric', month: 'short' }).replace('.', '');
    return `<section class="card stack today-card">
      <div class="label">${tag}</div>
      <div class="today">
        <div class="cake">${cakeSVG({ n: grp.to - grp.from + 1, done: readIn(a.st, grp), label: `Торт книги: съедено ${a.st.read} из ${a.st.count}` })}</div>
        <div class="stack" style="gap:3px">
          <a class="t" href="#/book/${b.id}">${esc(b.title)}</a>
          ${b.author ? `<div style="font:italic 14px var(--book);color:var(--muted)">${esc(b.author)}</div>` : ''}
          <div style="margin-top:6px">${a.st.done ? 'Все кусочки съедены' : `${unit(b, a.st.cur, true)} из ${a.st.count}`}</div>
          ${a.st.done || isAdvent(b) ? '' : `<div class="small muted">${label(b, a.st.cur)}</div>`}
        </div>
      </div>
      <a class="btn block" href="${a.href}">${a.label}</a>
      <div class="small muted center sub" style="margin-top:-6px">${a.sub || ''}</div>
    </section>`;
  };
  let today = '';
  const allDone = plans.length && plans.every((p) => p.a.st.done);
  const todayTitle = dueNow.length ? `${dueNow.length} ${plural(dueNow.length, 'кусочек', 'кусочка', 'кусочков')} на сегодня` : allDone ? 'Все торты съедены' : 'Сегодня отдыхаем';
  if (books.length) {
    // nothing due: the nearest slice, which can be read early; with no plans at all, the last opened book
    const shown = dueNow.concat(ahead);
    if (!shown.length) shown.push(plans[0]);
    const withSub = shown.some((p) => p.a.sub);
    today = `<section class="home-sec" aria-labelledby="today-h">
      <div class="todays${shown.length > 1 ? ' many' : ''}${withSub ? '' : ' nosub'}" id="todays" data-n="${Math.min(shown.length, 3)}">${shown.map(card).join('')}</div>
      ${shown.length > 1 ? `<div class="tdots" aria-hidden="true">${shown.map((_, k) => `<i${k ? '' : ' class="on"'}></i>`).join('')}</div>` : ''}
    </section>`;
  }
  const covers = await Promise.all(books.map(async (b, i) => {
    const st = await bookState(b), pct = Math.round(st.read / st.count * 100);
    return `<a class="book" href="#/book/${b.id}">${coverHTML(b, i)}<div class="meter" role="img" aria-label="Прочитано ${pct}%"><i style="width:${pct}%"></i></div><div class="small muted">${st.done ? 'Съедена целиком' : pct + '%'}</div></a>`;
  }));
  let week = '', streak = 0;
  if (books.length) {
    const log = readingLog(await db.all('slices')), { pages, done, max } = log;
    streak = log.streak;
    const now = new Date(), mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const cells = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map((w, i) => {
      const d = new Date(mon); d.setDate(mon.getDate() + i); const k = dayKey(d), p = pages.get(k) || 0;
      return `<span class="wk"><small>${w}</small>${calCell(k, d.getDate(), p, done.get(k) || 0, max, now)}</span>`;
    }).join('');
    week = `<button class="card week" id="calb" aria-label="Открыть календарь чтения">
      <div class="row" style="justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:2px 8px"><h2 style="margin:0">Календарь чтения</h2><span class="small muted cal-streak">${streak ? `${streak} ${plural(streak, 'день', 'дня', 'дней')} подряд` : 'Сегодня ещё не читали'}</span></div>
      <div class="wk-row">${cells}</div></button>`;
  }
  const ss = sync.state, offline = sync.available() && sync.needsHelp();
  const syncChip = offline && ss.dirty
    ? `<div class="syncbar warn" role="status"><span>${I.cloud}Не сохранено в Google Drive</span><button class="btn" id="syncb">Сохранить</button></div>`
    : offline ? `<button class="btn ghost block" id="syncb">${I.cloud}Синхронизировать с Google Drive</button>` : '';
  app.innerHTML = `<div class="screen">
    ${books.length ? `<header class="band greet"><div class="wrap home-w"><div><p>${greeting()}</p><h1 id="today-h">${todayTitle}</h1></div>${streak ? `<span class="streak">${streak} ${plural(streak, 'день', 'дня', 'дней')} подряд</span>` : ''}</div></header>` : `<header class="band hero"><a class="icon-btn ring corner" href="#/settings" aria-label="Настройки">${I.gear}</a>${logo()}<p>Читаем по-английски — слой за слоем</p></header>`}
    <div class="scallop" aria-hidden="true"></div>
    <main class="wrap home-w stack home" style="padding-top:16px">
      ${syncChip}
      ${today || `<section class="card stack center"><h2>Добавь первую книгу</h2><p class="muted" style="margin:0">Укажи, сколько в ней страниц и за сколько дней хочешь прочитать, — и торт сам разрежется на кусочки.</p><a class="btn block" href="#/new">Новая книга</a>${sync.available() && !sync.state.enabled ? `<p class="small muted" style="margin:4px 0 0">Уже читали на другом устройстве?</p><button class="btn ghost block" id="restore">${I.cloud}Восстановить из Google Drive</button>` : ''}</section>`}
      ${week}
      <section class="home-sec">
        <div class="sec-head"><h2>Моя полка</h2></div>
        <div class="shelf">${covers.join('')}
          <a class="book" href="#/new"><div class="cover add">${I.plus.replace('<svg', '<svg width="26" height="26"')}Новая книга</div></a>
        </div>
      </section>
    </main>${tabbar('shelf')}</div>`;
  const cb = $('#calb'); if (cb) cb.addEventListener('click', () => calendarDialog(null));
  const td = $('#todays.many');
  const dotsFit = () => { const d = $('.tdots'); if (td && d) d.hidden = td.scrollWidth <= td.clientWidth + 2; };
  dotsFit(); addEventListener('resize', dotsFit);
  if (td) td.addEventListener('scroll', () => { const k = Math.round(td.scrollLeft / (td.firstElementChild.offsetWidth + 12)); $$('.tdots i').forEach((d, j) => d.classList.toggle('on', j === k)); }, { passive: true });
  const rs = $('#restore');
  if (rs) rs.addEventListener('click', async () => { rs.disabled = true; try { await sync.connect(); render(); } catch (e) { toast(e.message); rs.disabled = false; } });
  const sb = $('#syncb');
  if (sb) sb.addEventListener('click', async () => { sb.disabled = true; try { if (await sync.connect()) render(); else render(); } catch (e) { toast(e.message); sb.disabled = false; } });
}

async function newBook() {
  let cover = '';
  app.innerHTML = `<div class="screen">
    <header class="top band"><a class="icon-btn" href="#/" aria-label="Назад">${I.back}</a><h1>Новая книга</h1></header><div class="scallop" aria-hidden="true"></div>
    <main class="wrap stack" style="padding-top:16px;padding-bottom:40px">
      <form id="nf" class="stack" novalidate>
        <div class="row" style="align-items:stretch;gap:14px">
          <label class="cover add" id="cv" style="width:104px;flex:none;cursor:pointer;aspect-ratio:auto">${I.camera.replace('<svg', '<svg width="28" height="28"')}<span>Фото обложки</span>
            <input type="file" accept="image/*" id="cvf" class="sr"></label>
          <div class="stack grow" style="gap:10px">
            <div class="field"><label class="label" for="t">Название</label><input id="t" required autocomplete="off" style="font-family:var(--book)"></div>
            <div class="field"><label class="label" for="a">Автор</label><input id="a" autocomplete="off" style="font-family:var(--book)"></div>
          </div>
        </div>
        <div class="field" id="howf"><span class="label">Как читаю</span><div class="howseg" role="radiogroup" aria-label="Как читаю"><button type="button" class="howopt" data-how="photo" aria-checked="true" role="radio"><b>Читаю в приложении</b><span>фотографирую страницы и читаю здесь: нажимаю на любое слово и вижу перевод</span></button><button type="button" class="howopt" data-how="epub" aria-checked="false" role="radio"><b>Электронная книга</b><span>загружаю файл EPUB и читаю здесь, любое слово переводится по нажатию</span></button><button type="button" class="howopt" data-how="paper" aria-checked="false" role="radio"><b>Читаю в книге</b><span>читаю бумажную книгу, а сюда записываю незнакомые слова</span></button></div></div>
        <div class="field" id="epf" hidden><label class="btn ghost block" style="cursor:pointer">${I.upload || I.plus}<span id="epl">Выбрать файл EPUB</span><input type="file" accept=".epub,application/epub+zip" id="epi" class="sr"></label><div class="hint" id="eph">Подойдут файлы без защиты (DRM): из бесплатных библиотек (например, Project Gutenberg, Standard Ebooks), многих магазинов или после Calibre. Книги из Kindle и Apple Books обычно защищены.</div></div>
        <label class="check" id="advl"><input type="checkbox" id="adv"><span><b>Адвент-книга</b><span class="small muted" style="display:block">Каждый день — своя глава, страницы не считаем</span></span></label>
        <div class="grid2">
          <div class="field" id="pf"><label class="label" for="p">Страниц в книге</label><input id="p" inputmode="numeric" type="number" min="1" max="5000" required placeholder="288"></div>
          <div class="field" id="df" hidden><label class="label" for="d" id="dl">Сколько дней</label><input id="d" inputmode="numeric" type="number" min="1" max="1000" required placeholder="24"></div>
          <div class="field" id="ppf"><label class="label" for="pp">Страниц за раз</label><input id="pp" inputmode="numeric" type="number" min="1" max="500" placeholder="10"></div>
          <div class="field" id="sdf" hidden><label class="label" for="sd">Начинаю с дня</label><input id="sd" inputmode="numeric" type="number" min="1" value="1"></div>
        </div>
        ${rhythmHTML(1)}
        <div class="field" id="finf"><label class="label" for="fin">Дочитаю примерно к</label><input id="fin" type="date"><div class="hint">Поменяй дату — страницы за раз пересчитаются, и наоборот</div></div>
        <div class="field" id="sf"><label class="label" for="s">Начинаю со страницы</label><input id="s" inputmode="numeric" type="number" min="1" value="1"><div class="hint">Если уже начала читать или в начале оглавление — укажи, с какой страницы продолжаешь.</div></div>
        <div class="hint small muted" id="sdh" hidden>Дни до этого отметятся как прочитанные. Потом любой день можно отметить или снять отметку.</div>
        <section class="band stack" style="border-radius:24px;padding:14px 16px" aria-live="polite">
          <div class="row" style="gap:12px"><div id="pc" style="width:130px;flex:none"></div><div id="pt" class="stack" style="gap:4px"></div></div>
          <div id="pm"></div>
        </section>
        <div id="nerr" class="err" hidden></div>
        <button class="btn dark block big">Поставить на полку</button>
      </form>
    </main></div>`;
  const val = (id) => parseInt($('#' + id).value, 10);
  const adv = () => $('#adv').checked;
  let how = 'photo';
  let epub = null; // { pages, title, author }
  const howUI = () => { const e = how === 'epub'; $('#epf').hidden = !e; $('#advl').hidden = e; if (e && $('#adv').checked) { $('#adv').checked = false; $('#adv').dispatchEvent(new Event('change')); } $('#pf').hidden = e || adv(); $('#sf').hidden = e || adv(); };
  $$('[data-how]').forEach((x) => x.addEventListener('click', () => { how = x.dataset.how; $$('[data-how]').forEach((y) => y.setAttribute('aria-checked', String(y === x))); howUI(); }));
  // an EPUB file: title, author, cover and pages come from the file itself
  $('#epi').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    $('#epl').textContent = 'Читаем файл…';
    try {
      const r = await readEpub(f), pages = paginate(r.chapters);
      epub = { pages, title: r.title, author: r.author };
      if (r.title && !$('#t').value.trim()) $('#t').value = r.title;
      if (r.author && !$('#a').value.trim()) $('#a').value = r.author;
      if (r.coverBlob && !cover) { try { cover = await imageToDataURL(r.coverBlob); $('#cv').innerHTML = `<img src="${cover}" alt="Обложка" style="width:100%;height:100%;object-fit:cover;border-radius:8px">`; $('#cv').style.padding = '0'; } catch {} }
      $('#p').value = pages.length; $('#s').value = 1;
      $('#epl').textContent = f.name.length > 34 ? f.name.slice(0, 31) + '…' : f.name;
      $('#eph').innerHTML = `<span style="color:#3B6D11;font-weight:700">✓ Файл прочитан · ${r.chapters.length} ${plural(r.chapters.length, 'глава', 'главы', 'глав')} · ≈ ${pages.length} ${plural(pages.length, 'страница', 'страницы', 'страниц')}</span> (страница — около 250 слов)`;
      preview();
    } catch (er) { epub = null; $('#epl').textContent = 'Выбрать другой файл'; $('#eph').innerHTML = `<span style="color:var(--rasp-deep);font-weight:700">${esc(er.message || 'Не получилось прочитать файл')}</span>`; }
    e.target.value = '';
  });
  $('#adv').addEventListener('change', () => {
    const a = adv();
    $('#pf').hidden = a; $('#sf').hidden = a; $('#sdf').hidden = !a; $('#sdh').hidden = !a;
    $('#df').hidden = !a; $('#ppf').hidden = a; $('#finf').hidden = a;
    if (a && !$('#d').value) $('#d').value = 24;
    preview();
  });
  const preview = () => {
    if (adv()) {
      const days = val('d'), from = Math.max(1, val('sd') || 1);
      if (!(days > 0)) { $('#pc').innerHTML = cakeSVG({ n: 24, done: 0 }); $('#pt').innerHTML = '<div style="font-size:15px;font-weight:700">Сколько дней в книге?</div>'; $('#pm').innerHTML = ''; return; }
      const eaten = Math.min(days, from - 1);
      $('#pc').innerHTML = cakeSVG({ n: Math.min(days, 31), done: Math.min(31, eaten), label: `Торт из ${days} дней` });
      $('#pt').innerHTML = `<div style="font:400 40px/1 var(--display)">${days}</div><div style="font-size:15px;font-weight:700">${plural(days, 'день', 'дня', 'дней')} — по главе в день</div>${eaten ? `<div class="small" style="color:var(--on-rasp)">${eaten} уже ${plural(eaten, 'прочитан', 'прочитано', 'прочитано')}</div>` : ''}`;
      $('#pm').innerHTML = ''; return;
    }
    const pages = val('p'), start = val('s') || 1;
    let pp = val('pp');
    // a suggestion, but not while the reader is typing her own number: the field must let itself be emptied
    if (pages > 0 && start <= pages && !(pp > 0) && document.activeElement !== $('#pp')) { pp = Math.min(10, pages - start + 1); $('#pp').value = pp; }
    if (pages > 0 && pp > 0 && start <= pages && document.activeElement !== $('#fin')) {
      const cnt = Math.ceil((pages - start + 1) / pp), end = addEvery(new Date(), rh.every, cnt - 1);
      $('#fin').value = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
    }
    const days = pp > 0 && pages > 0 ? Math.ceil((pages - start + 1) / pp) : 0;
    if (!(pages > 0 && pp > 0 && start <= pages)) {
      $('#pc').innerHTML = cakeSVG({ n: 12, done: 0, label: 'Торт' });
      $('#pt').innerHTML = '<div style="font-size:15px;font-weight:700">Укажи страницы и как часто читаешь</div><div class="small" style="color:var(--on-rasp)">и торт разрежется на кусочки</div>';
      $('#pm').innerHTML = ''; return;
    }
    const b = { totalPages: pages, startPage: start, days, per: pp, every: rh.every, startDate: new Date().toISOString() };
    const { per, count } = plan(b), g = groups(b);
    $('#pc').innerHTML = cakeSVG({ n: Math.min(count, 31), done: 0, label: `Торт из ${count} кусочков` });
    $('#pt').innerHTML = `<div style="font:400 40px/1 var(--display)">${count}</div><div style="font-size:15px;font-weight:700">${plural(count, 'кусочек', 'кусочка', 'кусочков')} по ${per} стр. · ${everyText(rh.every)}</div><div class="small" style="color:var(--on-rasp)">≈ ${Math.max(5, Math.round(per * 1.7))} минут за раз · доешь торт ${addEvery(new Date(), rh.every, count - 1).toLocaleDateString('ru', { day: 'numeric', month: 'long' })}</div>`;
    $('#pm').innerHTML = g.length > 1 ? `<div class="small" style="color:var(--on-rasp);margin-bottom:8px">Кусочков много — торт делится на месяцы:</div><div class="months">${g.map((x) => `<div style="flex:none;width:84px;text-align:center"><div style="background:var(--rasp-deep);border-radius:12px;padding:2px">${cakeSVG({ n: x.to - x.from + 1, done: 0 })}</div><div class="small" style="font-weight:700">${esc(x.name)}</div><div class="small" style="color:var(--on-rasp)">${x.to - x.from + 1} шт.</div></div>`).join('')}</div>` : '';
  };
  ['p', 'd', 's', 'sd', 'pp'].forEach((id) => $('#' + id).addEventListener('input', preview));
  $('#pp').addEventListener('blur', () => setTimeout(() => { if ($('#pp')) preview(); }));
  const rh = rhythmBind($('#nf'), 1, preview);
  // a finish date sets the pages per sitting
  $('#fin').addEventListener('change', () => {
    const pages = val('p'), start = val('s') || 1, end = new Date($('#fin').value + 'T00:00');
    if (!(pages > 0) || isNaN(end)) return;
    let times = 1; while (addEvery(new Date(), rh.every, times) <= end && times < 2000) times++;
    $('#pp').value = Math.max(1, Math.ceil((pages - start + 1) / times)); preview();
  });
  preview();
  $('#cvf').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { cover = await imageToDataURL(f); $('#cv').innerHTML = `<img src="${cover}" alt="Обложка" style="width:100%;height:100%;object-fit:cover;border-radius:8px">`; $('#cv').style.padding = '0'; $('#cv').style.borderStyle = 'solid'; }
    catch { toast('Не получилось открыть фото'); }
  });
  $('#nf').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = $('#t').value.trim(), pages = val('p'), days = val('d'), start = val('s') || 1, er = $('#nerr');
    const fail = (m, id) => { er.textContent = m; er.hidden = false; if (id) $('#' + id).focus(); };
    if (!title) return fail('Напиши название книги', 't');
    if (adv()) {
      if (!(days > 0)) return fail('Сколько дней в книге?', 'd');
      const from = Math.max(1, val('sd') || 1);
      if (from > days) return fail('День начала больше, чем дней в книге', 'sd');
      const now = Date.now(), bid = uid();
      for (let k = 1; k < from; k++) await db.put('slices', { id: `${bid}:${k}`, bookId: bid, n: k, status: 'read', skipped: true, pages: [], readAt: now });
      await db.put('books', { id: bid, mode: 'advent', paper: how === 'paper', every: rh.every, title, author: $('#a').value.trim(), days, totalPages: 0, startPage: 1, cover, startDate: new Date().toISOString(), createdAt: now, lastOpenedAt: now });
      return go('#/book/' + bid);
    }
    if (how === 'epub' && !epub) return fail('Выбери файл EPUB', 'epi');
    if (!(pages > 0)) return fail('Сколько страниц в книге?', 'p');
    const pp = val('pp');
    if (!(pp > 0)) return fail('Сколько страниц читать за раз?', 'pp');
    if (start > pages) return fail('Страница начала больше, чем страниц в книге', 's');
    const now = Date.now();
    const b = await db.put('books', { id: uid(), title, author: $('#a').value.trim(), totalPages: pages, startPage: start, days: Math.ceil((pages - start + 1) / pp), per: pp, every: rh.every, cover, paper: how === 'paper', source: how === 'epub' ? 'epub' : undefined, startDate: new Date().toISOString(), createdAt: now, lastOpenedAt: now });
    // the book's text stays on the device, and goes to Google Drive so the other device can open it too
    if (how === 'epub') {
      await db.put('photos', { id: 'epub:' + b.id, pages: epub.pages });
      sync.pushPhotos();
    }
    go('#/book/' + b.id);
  });
}

function rhythmHTML(every) {
  const kind = every === 'm' ? 'm' : every === 1 ? 'd' : every === 7 ? 'w' : 'n';
  const c = (k, t) => `<button type="button" class="chip" data-rk="${k}" aria-pressed="${kind === k}">${t}</button>`;
  return `<div class="field rhythm"><span class="label">Как часто читаю</span><div class="chips">${c('d', 'Каждый день')}${c('n', 'Раз в N дней')}${c('w', 'Раз в неделю')}${c('m', 'Раз в месяц')}</div>
    <label class="rn" ${kind === 'n' ? '' : 'hidden'}>раз в <input type="number" inputmode="numeric" min="2" max="60" value="${kind === 'n' ? every : 3}" class="rnv"> <span class="rnu">${plural(kind === 'n' ? every : 3, 'день', 'дня', 'дней')}</span></label></div>`;
}
function rhythmBind(root, every, onChange) {
  const st = { every };
  const sync = () => {
    const k = $('[data-rk][aria-pressed="true"]', root).dataset.rk, nv = Math.max(2, Math.min(60, parseInt($('.rnv', root).value, 10) || 3));
    $('.rn', root).hidden = k !== 'n'; $('.rnu', root).textContent = plural(nv, 'день', 'дня', 'дней');
    st.every = k === 'd' ? 1 : k === 'w' ? 7 : k === 'm' ? 'm' : nv; if (onChange) onChange(st.every);
  };
  $$('[data-rk]', root).forEach((bt) => bt.addEventListener('click', () => { $$('[data-rk]', root).forEach((x) => x.setAttribute('aria-pressed', x === bt)); sync(); }));
  $('.rnv', root).addEventListener('input', sync);
  return st;
}
// switching how a book is read: photographed slices stay as they are, the next ones follow the new way
function howDialog(b, done) {
  const o = document.createElement('div'); o.className = 'overlay';
  const cur = isPaper(b) ? 'paper' : 'photo';
  o.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="hw-t">
    <div class="row"><h2 class="grow" id="hw-t" style="margin:0">Как читаю</h2><button class="icon-btn" data-x aria-label="Закрыть">${I.close}</button></div>
    <div class="howseg"><button type="button" class="howopt" data-how="photo" role="radio" aria-checked="${cur === 'photo'}"><b>Читаю в приложении</b><span>фотографирую страницы и читаю здесь: нажимаю на любое слово и вижу перевод</span></button><button type="button" class="howopt" data-how="paper" role="radio" aria-checked="${cur === 'paper'}"><b>Читаю в книге</b><span>читаю бумажную книгу, а сюда записываю незнакомые слова</span></button></div>
    <p class="small muted" style="margin:0">Уже сфотографированные кусочки останутся как есть, слова в коробке тоже. По-новому пойдут следующие кусочки.</p>
    <button class="btn dark block" id="hw-s">Сохранить</button></div>`;
  document.body.appendChild(o);
  let how = cur;
  $$('[data-how]', o).forEach((x) => x.addEventListener('click', () => { how = x.dataset.how; $$('[data-how]', o).forEach((y) => y.setAttribute('aria-checked', String(y === x))); }));
  o.addEventListener('click', (e) => { if (e.target === o || e.target.closest('[data-x]')) o.remove(); });
  $('#hw-s', o).addEventListener('click', async () => {
    const base = (await db.get('books', b.id)) || b;
    const nb = await db.put('books', Object.assign({}, base, { paper: how === 'paper', mode: base.mode === 'paper' ? undefined : base.mode }));
    o.remove(); toast(how === 'paper' ? 'Дальше — читаю в книге' : 'Дальше — читаю в приложении'); done(nb);
  });
}
async function rhythmDialog(b, done) {
  const o = document.createElement('div'); o.className = 'overlay';
  o.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="rh-t">
    <div class="row"><h2 class="grow" id="rh-t" style="margin:0">Ритм чтения</h2><button class="icon-btn" data-x aria-label="Закрыть">${I.close}</button></div>
    ${rhythmHTML(everyOf(b))}
    <p class="small muted" style="margin:0">Это только подсказка: читать можно раньше или позже. Даты считаются от последнего прочитанного кусочка.</p>
    <button class="btn dark block" id="rh-s">Сохранить</button></div>`;
  document.body.appendChild(o);
  const rh = rhythmBind(o, everyOf(b));
  o.addEventListener('click', (e) => { if (e.target === o || e.target.closest('[data-x]')) o.remove(); });
  $('#rh-s', o).addEventListener('click', async () => { const nb = await db.put('books', Object.assign({}, (await db.get('books', b.id)) || b, { every: rh.every })); o.remove(); done(nb); });
}
// a book's setting: what it is, its current value, tap to change
const setTile = (id, name, value) => `<button type="button" id="${id}" aria-haspopup="dialog"><span class="grow"><small>${name}</small><b>${value[0].toUpperCase() + value.slice(1)}</b></span>${I.next}</button>`;
async function bookScreen(id) {
  const b = await db.get('books', id);
  if (!b) return go('#/');
  db.put('books', Object.assign({}, b, { lastOpenedAt: Date.now() }));
  const st = await bookState(b), g = groups(b), words = await db.byBook('words', id);
  let gi = Math.max(0, g.findIndex((x) => Math.min(st.cur, st.count) >= x.from && Math.min(st.cur, st.count) <= x.to));
  let showAll = false;
  const draw = () => {
    const grp = g[gi], n = grp.to - grp.from + 1;
    const done = readIn(st, grp);
    const pct = Math.round(st.read / st.count * 100);
    const rows = [];
    for (let k = 1; k <= st.count; k++) {
      const s = st.byN.get(k);
      const isNow = k === st.cur;
      if (!showAll && !isNow && !(s && ['read', 'ready', 'photos'].includes(s.status)) && k > st.cur + 2) continue;
      const status0 = b.source === 'epub' ? (s && s.status === 'read' ? 'Съеден' : isNow ? 'Готов к чтению' : 'Впереди') : isShot(s) ? shotText(s) : isPaper(b) && !(s && s.status === 'ready') ? (s && s.status === 'read' ? 'Съеден' : s && Object.keys(s.pagesRead || {}).length ? `Начат · ${Object.keys(s.pagesRead).length} стр.` : isNow ? 'Читаю в книге' : 'Впереди') : s && s.skipped ? 'Отмечен прочитанным' : isNow ? (s && s.status === 'ready' ? 'Готов к чтению' : 'Ещё не сфотографирован') : s && s.status === 'read' ? 'Съеден' : s && s.status === 'ready' ? 'Готов к чтению' : 'Впереди';
      const href = b.source === 'epub' ? `#/read/${id}/${k}` : isShot(s) ? `#/upload/${id}/${k}` : isPaper(b) && !(s && (s.status === 'ready' || (s.status === 'read' && (s.pages || []).some((p) => p && p.paragraphs)))) ? `#/paper/${id}/${k}` : s && !s.skipped && (s.status === 'ready' || s.status === 'read') ? `#/read/${id}/${k}` : `#/upload/${id}/${k}`;
      const daily = everyOf(b) === 1, due = daily ? null : dueDate(b, st, k), later = due && due > today0();
      const pre = isNow ? (later ? 'Следующий · ' : 'Сегодня · ') : '';
      const title = isAdvent(b) ? `${pre}День ${k}` : `${pre}${label(b, k)}`;
      const status = due && !(s && s.status === 'read') && k >= st.cur ? (isNow ? (later ? shortDate(due) + ' · можно и раньше' : status0) : shortDate(due) + (s && ['ready', 'photos'].includes(s.status) ? ' · ' + status0.toLowerCase() : '')) : status0;
      rows.push({ k, html: `<a class="slice-row${isNow ? ' now' : s && s.status === 'read' ? ' done' : ''}" href="${href}"><div class="n">${k}</div><div class="grow"><div style="font-weight:700">${title}</div><div class="small muted">${status}</div></div>${I.next.replace('<svg', '<svg width="20" height="20"')}</a>` });
    }
    rows.sort((x, y) => (x.k === st.cur ? -1 : y.k === st.cur ? 1 : x.k > st.cur && y.k > st.cur ? x.k - y.k : y.k - x.k));
    app.innerHTML = `<div class="screen">
      <header class="band">
        <div class="top"><a class="icon-btn" href="#/" aria-label="На полку">${I.back}</a><div class="grow center"><div class="title" style="font:400 26px/1.1 var(--display)">${esc(b.title)}</div>${b.author ? `<div style="font:italic 14px var(--book);color:var(--on-rasp)">${esc(b.author)}</div>` : ''}</div><button class="icon-btn" id="del" aria-label="Удалить книгу">${I.trash}</button></div>
        <div class="cake-hero">
          <div class="cake">${cakeSVG({ n, done, label: `Торт: съедено ${done} из ${n}` })}</div>
          <div style="font-weight:700">${grp.name ? esc(grp.name) + ' · ' : ''}${st.done ? 'Книга съедена целиком!' : isAdvent(b) ? `Прочитано ${st.read} ${plural(st.read, 'день', 'дня', 'дней')} из ${st.count}` : `Съедено ${st.read} ${plural(st.read, 'кусочек', 'кусочка', 'кусочков')} из ${st.count}`}</div>
        </div>
      </header>
      <div class="scallop" aria-hidden="true"></div>
      <main class="wrap stack" style="padding-top:10px;padding-bottom:40px">
        ${g.length > 1 ? `<div class="months" role="group" aria-label="Месяцы">${g.map((x, i) => `<button data-g="${i}" aria-pressed="${i === gi}">${cakeSVG({ n: x.to - x.from + 1, done: readIn(st, x) })}${esc(x.name)}</button>`).join('')}</div>` : ''}
        <div class="stats"><div><b>${pct}%</b><span>книги</span></div><a class="stat-link" href="#/words/${b.id}" aria-label="Открыть ${words.length} ${plural(words.length, 'слово', 'слова', 'слов')} этой книги в коробке"><b>${words.length}</b><span>слов в коробке</span></a><button class="stat-link" id="cal" aria-label="Календарь чтения">${everyOf(b) !== 1 && !st.done && dueDate(b, st, st.cur) > today0() ? `<b style="font-size:20px;line-height:30px">${shortDate(dueDate(b, st, st.cur))}</b><span>следующий кусочек</span>` : isAdvent(b) ? `<b>${st.count - st.read}</b><span>${plural(st.count - st.read, 'день остался', 'дня осталось', 'дней осталось')}</span>` : `<b>${st.count - st.read}</b><span>${plural(st.count - st.read, 'кусочек остался', 'кусочка осталось', 'кусочков осталось')}</span>`}</button></div>
        <div class="bookset">${setTile('rhy', 'Ритм чтения', everyText(everyOf(b)))}${b.source === 'epub' ? '' : setTile('howb', 'Как читаю', isPaper(b) ? 'в книге' : 'в приложении')}</div>
        <div class="stack" style="gap:8px">${rows.map((r) => r.html).join('')}</div>
        ${!showAll && st.count > st.cur + 2 ? `<button class="btn ghost block" id="all">Показать все ${st.count} ${isAdvent(b) ? plural(st.count, 'день', 'дня', 'дней') : plural(st.count, 'кусочек', 'кусочка', 'кусочков')}</button>` : ''}
      </main></div>`;
    $$('[data-g]').forEach((bt) => bt.addEventListener('click', () => { gi = +bt.dataset.g; draw(); }));
    const all = $('#all'); if (all) all.addEventListener('click', () => { showAll = true; draw(); });
    $('#cal').addEventListener('click', () => calendarDialog(b));
    $('#rhy').addEventListener('click', () => rhythmDialog(b, (nb) => { Object.assign(b, nb); draw(); }));
    if ($('#howb')) $('#howb').addEventListener('click', () => howDialog(b, (nb) => { Object.assign(b, nb); draw(); }));
    $('#del').addEventListener('click', async () => {
      if (await confirmBox('Удалить книгу?', `«${b.title}», её страницы и слова из коробки удалятся с этого устройства${sync.state.enabled ? ' и из Google Drive' : ''}.`)) { await db.deleteBook(id); toast('Книга удалена'); go('#/'); }
    });
  };
  draw();
}

/* upload: every photo is saved to the book as soon as it is taken, so any number of days can be photographed ahead.
   Order of work: shrink → this device → Google Drive (when signed in) → recognition.
   The day being read goes to the AI first, right here; everything else is done by the oven (see below), chapter by chapter. */
const pending = new Map(); // photos still being saved: slice id → job
let saveChain = Promise.resolve(); // one photo at a time: shrinking many at once freezes the screen
// what a recognised photo puts into its page; chat marks messages, notes and tables among the paragraphs
const pageText = (o, number) => ({ number: o.number ?? number ?? null, paragraphs: o.paragraphs, chat: o.chat, empty: !o.paragraphs.length });
const photoPage = (pid, old, ph) => {
  const o = ph && ph.ocr, p = Object.assign({ number: null, paragraphs: [], words: [], tr: [] }, old || {}, { photo: pid });
  if (ph && ph.driveId) p.photoDrive = ph.driveId;
  if (o && !p.paragraphs.length) Object.assign(p, pageText(o));
  if (ph && ph.words && !(p.words || []).length) p.words = ph.words;
  return p;
};
// write the photos of a job into its slice, in the order shown on the screen
let shotChain = Promise.resolve(); // in turn, so an older order never lands after a newer one
function saveShots(job, status) { const r = shotChain.then(() => writeShots(job, status)); shotChain = r.catch(() => {}); return r; }
async function writeShots(job, status = 'photos') {
  const kept = job.files.filter((f) => f.saved);
  const phs = new Map();
  for (const f of kept) phs.set(f.pid, await db.get('photos', f.pid));
  if (!kept.length) { const s = await db.get('slices', job.sid); if (isShot(s)) await db.remove('slices', job.sid, job.bookId); return; }
  await db.update('slices', job.sid, (cur) => {
    if (cur && !isShot(cur) && status === 'photos' && !cur.skipped && (cur.pages || []).length) return; // already being read
    const old = new Map(((cur && cur.pages) || []).map((p) => [p.photo, p]));
    const next = Object.assign({ createdAt: Date.now(), pos: 0 }, cur || {}, { id: job.sid, bookId: job.bookId, n: job.n, status, pages: kept.map((f) => photoPage(f.pid, old.get(f.pid), phs.get(f.pid))) });
    if (next.skipped) { delete next.skipped; delete next.readAt; }
    return next;
  });
}
// photos taken before days were saved right away: they stayed on the device without a day — give them back
async function recoverPhotos() {
  if (localStorage.getItem('readknead.shots') === '1') return 0;
  const books = new Set((await db.all('books')).map((b) => b.id)), have = new Set((await db.raw('slices')).map((s) => s.id));
  const lost = new Map();
  for (const key of await db.keys('photos')) {
    const m = /^([^:]+):(\d+):/.exec(key);
    if (!m || !books.has(m[1]) || have.has(m[1] + ':' + m[2])) continue;
    const ph = await db.get('photos', key), sid = m[1] + ':' + m[2];
    if (!ph || !ph.blob) continue;
    if (!lost.has(sid)) lost.set(sid, { id: sid, bookId: m[1], n: +m[2], status: 'photos', pos: 0, createdAt: Date.now(), updatedAt: 1, pages: [] });
    lost.get(sid).pages.push(photoPage(key, null, ph));
  }
  for (const s of lost.values()) {
    if (s.pages.every((p) => +p.number)) s.pages.sort((x, y) => x.number - y.number);
    await db.putAsIs('slices', s);
  }
  localStorage.setItem('readknead.shots', '1');
  return lost.size;
}
async function upload(id, n) {
  const b = await db.get('books', id);
  if (!b) return go('#/');
  useBook(b);
  n = +n;
  const sid = `${id}:${n}`, here = `#/upload/${id}/${n}`;
  const existing = await db.get('slices', sid);
  if (existing && !existing.skipped && !isShot(existing) && existing.pages && existing.pages.length) return go(`#/read/${id}/${n}`);
  const st = await bookState(b);
  const now = n <= st.cur; // the day being read; later days only keep their photos
  let nextFree = 0;
  for (let k = n + 1; k <= st.count; k++) { const s = st.byN.get(k); if (!s || !(s.status === 'read' || (s.pages || []).length)) { nextFree = k; break; } }
  let job = pending.get(sid);
  if (!job) {
    job = { sid, bookId: id, n, sel: -1, running: false, error: '', files: [] };
    if (isShot(existing)) job.files = existing.pages.map((p) => ({ pid: p.photo, saved: true, drive: p.photoDrive || null, done: !!(p.paragraphs || []).length, ready: !!(p.words || []).length, tr: !!p.empty || (p.tr || []).some(Boolean) }));
  }
  const urls = new Map(); // previews of this visit
  const shown = () => location.hash === here && !!$('#shots');
  const left = () => job.files.filter((f) => !f.saved && !f.bad).length;

  // the preview: from the device, or from Google Drive on another device
  async function loadThumb(f) {
    if (urls.has(f.pid)) return;
    let ph = await db.get('photos', f.pid);
    if (!ph && f.drive) {
      const blob = await sync.downloadPhoto(f.drive).catch(() => null);
      if (blob) { ph = { id: f.pid, sliceId: sid, blob, driveId: f.drive }; await db.put('photos', ph); }
    }
    if (ph && ph.blob && !ph.thumb) { const thumb = await thumbnail(ph.blob).catch(() => null); if (thumb) ph = (await db.update('photos', f.pid, (c) => c && Object.assign({}, c, { thumb }))) || ph; }
    if (ph && ph.driveId) f.drive = ph.driveId;
    if (ph && ph.ocr) f.done = true;
    if (ph && ph.words) f.ready = true;
    if (ph && ph.thumb && !urls.has(f.pid)) urls.set(f.pid, URL.createObjectURL(ph.thumb));
    patch();
  }
  function prepare(f, first) {
    if (!now || f.ready || f.asked) return;
    f.asked = true; f.err = null; ahead++;
    preparePhoto(f, b.title, first).then(async () => {
      patch();
      // the recognised text goes into the day too, so it reaches Drive and the other device
      const ph = await db.get('photos', f.pid);
      await db.update('slices', sid, (s) => isShot(s) ? Object.assign({}, s, { pages: s.pages.map((p) => (p.photo === f.pid ? photoPage(f.pid, p, ph) : p)) }) : undefined);
    }, (e) => { f.err = e; f.asked = false; patch(); }).finally(() => { ahead--; bakeSoon(); });
  }
  function save(f) {
    f.bad = false; pending.set(sid, job);
    saveChain = saveChain.then(async () => {
      if (!job.files.includes(f)) return;
      try {
        const blob = await shrink(f.file), thumb = await thumbnail(blob);
        if (!blob) throw new Error('Не получилось прочитать фото');
        await db.put('photos', { id: f.pid, sliceId: sid, blob, thumb });
        if (!job.files.includes(f)) { await db.drop('photos', f.pid); return; } // removed meanwhile
        f.saved = true; f.file = null;
        urls.set(f.pid, URL.createObjectURL(thumb));
        await saveShots(job);
        sync.pushPhotos();
        prepare(f, job.files[0] === f);
      } catch (e) { f.saved = false; f.bad = true; job.error = e && e.name === 'QuotaExceededError' ? 'На устройстве не хватает места для фото.' : 'Часть фото не сохранилась. Нажми на фото с «!» и повтори или убери его.'; }
      if (!left() && pending.get(sid) === job && !job.files.some((x) => x.bad)) pending.delete(sid);
      patch(); bakeSoon();
    });
  }
  function add(list) {
    picking(false);
    const t = Date.now().toString(36);
    const fresh = [...list].map((file, i) => ({ file, pid: `${sid}:${t}${String(i).padStart(3, '0')}${Math.random().toString(36).slice(2, 6)}`, saved: false, drive: null }));
    if (!fresh.length) return;
    // ask the browser not to clear the photos when the device is short of space
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    job.files.push(...fresh); job.error = ''; draw();
    fresh.forEach(save);
  }
  // after choosing, the phone may take several seconds to hand the photos over (HEIC, iCloud): show that something is going on
  let pickT;
  function picking(on) {
    clearTimeout(pickT);
    const el = $('#picking'); if (el) el.hidden = !on;
    if (on) pickT = setTimeout(() => picking(false), 60000);
  }

  function tile(f) {
    if (f.bad) return ['bad', '!', 'не сохранилось'];
    if (!f.saved) return ['saving', '<i class="spin"></i>', 'сохраняется'];
    if (f.up) return ['up', I.cloud, 'отправляется в Google Drive'];
    if (f.done) return ['', I.check, 'распознано'];
    if (f.drive) return ['', I.cloud, 'в Google Drive'];
    return ['', '', 'сохранено на устройстве'];
  }
  function panel() {
    const total = job.files.length, saved = job.files.filter((f) => f.saved).length, inDrive = job.files.filter((f) => f.drive).length;
    const done = job.files.filter((f) => f.done).length, ready = job.files.filter((f) => f.ready).length, first = job.files[0];
    const online = sync.state.enabled && sync.signedIn();
    const drive = online ? (inDrive < total ? `Отправляем в Google Drive: ${inDrive} из ${total}.` : 'Копии лежат в Google Drive.') : 'Фото сохранены на этом устройстве.';
    const busy = left();
    let title, k, text;
    if (busy) { title = 'Сохраняем фото'; k = saved; text = 'Пока не закрывай приложение — это несколько секунд.'; }
    else if (!now && ready === total) { title = 'Кусочек готов'; k = total; text = `${job.files.every((f) => f.tr) ? 'Текст распознан, слова разобраны, абзацы переведены.' : 'Текст распознан, слова разобраны. ' + (oven.why ? bakeText(b, n) : 'Переводим абзацы.')} ${drive}`; }
    else if (!now) { title = 'Собираем наполеон'; k = ready; text = `${bakeText(b, n)} ${drive}`; }
    else {
      title = 'Собираем наполеон'; k = done;
      text = (first.err ? 'Не получилось подготовить первую страницу: ' + esc(errMsg(first.err)) + ' ' : first.ready ? 'Первая страница готова. Остальные доготовятся, пока ты читаешь.' : first.done ? 'Текст первой страницы есть, разбираем слова…' : 'Распознаём текст…') + ` Разобрано ${ready} из ${total}. ${drive}`;
    }
    const live = busy || (now ? job.files.some((f) => f.asked && !f.ready) : oven.sid === sid);
    return `${layersSVG(total, k)}
      <div class="row" style="justify-content:space-between"><b>${title}</b><span style="color:var(--gold);font-weight:700;white-space:nowrap">${k} из ${total}</span></div>
      <div class="bar${live ? ' live' : ''}"><i style="width:${Math.round(k / total * 100)}%"></i></div>
      <div class="small muted">${text}</div>`;
  }
  // refresh states in place: the pictures and the buttons are not rebuilt, so nothing blinks or hangs
  let panelHTML = '';
  function patch() {
    if (!shown()) return;
    job.files.forEach((f, i) => {
      const el = $(`.thumb[data-i="${i}"]`); if (!el) return;
      const [cls, icon, say] = tile(f), img = $('img', el), url = urls.get(f.pid);
      if (el.dataset.st !== cls + say) { el.dataset.st = cls + say; el.className = 'thumb ' + cls; $('.st', el).innerHTML = icon; el.setAttribute('aria-label', `Фото ${i + 1}, ${say}`); }
      if (url && img.getAttribute('src') !== url) img.src = url;
    });
    const ov = $('#oven');
    if (ov) { const h = panel(); if (h !== panelHTML) { panelHTML = h; ov.innerHTML = h; } }
    const er = $('#uerr'); if (er) { er.hidden = !job.error; er.textContent = job.error; }
    const busy = left() > 0, g = $('#go');
    if (g) { g.disabled = busy || job.running; g.textContent = job.running ? 'Открываем…' : busy ? 'Сохраняем фото…' : now ? 'Читать' : 'Читать этот кусочек сейчас'; }
    const c = $('#gd');
    if (c) $('span', c).textContent = sync.state.enabled ? 'Синхронизировать с Google Drive' : 'Подключить Google Drive';
    if (c) c.hidden = busy || !sync.available() || (sync.state.enabled && sync.signedIn());
  }
  function draw() {
    if (location.hash !== here) return;
    const total = job.files.length, sel = job.files[job.sel];
    panelHTML = '';
    app.innerHTML = `<div class="screen" id="shots">
      <header class="top band"><a class="icon-btn" href="#/book/${id}" aria-label="Назад">${I.back}</a><div class="grow"><h1>${unit(b, n, true)}</h1><div class="sub">${esc(b.title)}${isAdvent(b) ? '' : ' · ' + label(b, n)}</div></div></header><div class="scallop" aria-hidden="true"></div>
      <main class="wrap stack" style="padding-top:16px;padding-bottom:40px">
        ${existing && existing.skipped && !total ? `<div class="card stack"><b>${unit(b, n, true)} отмечен прочитанным</b><span class="muted small">Ты пропустила его или прочитала без приложения. Можно снять отметку или всё-таки сфотографировать страницы.</span><button class="btn ghost block" id="unmark">Снять отметку</button></div>` : ''}
        <p style="margin:0">Сфотографируй ${isAdvent(b) ? `страницы главы дня ${n}` : `страницы ${range(b, n).from}–${range(b, n).to}`} по порядку — по одной странице на фото, ровно и при хорошем свете.</p>
        ${total ? `<div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:2px 10px"><b>Страницы</b><span class="small muted">${total} фото · нажми, чтобы переставить</span></div>
        <div class="thumbs">${job.files.map((f, i) => `<button class="thumb" data-i="${i}" aria-pressed="${job.sel === i}"><img alt="" decoding="async"><span class="num">${i + 1}</span><span class="st"></span></button>`).join('')}</div>
        ${sel ? `<div class="thumb-tools">${sel.bad ? '<button class="btn" id="again">Повторить</button>' : ''}<button class="btn ghost" id="ml" aria-label="Переставить раньше">${I.left}Раньше</button><button class="btn ghost" id="mr" aria-label="Переставить позже">Позже${I.right}</button><button class="btn ghost" id="rm">${I.trash}Убрать</button></div>` : ''}` : ''}
        <div class="picking" id="picking" role="status" hidden><i class="spin" aria-hidden="true"></i>Ждём фото от устройства…</div>
        <div class="grid2">
          <label class="btn">${I.camera}Снять<input type="file" accept="image/*" capture="environment" class="sr" id="cam"></label>
          <label class="btn ghost">${I.gallery}Из галереи<input type="file" accept="image/*" multiple class="sr" id="gal"></label>
        </div>
        ${total ? '<section class="oven" id="oven" aria-live="polite"></section>' : ''}
        <div class="err" id="uerr" hidden></div>
        ${total ? `<button class="btn ghost block" id="gd" hidden>${I.cloud}<span></span></button>` : ''}
        ${!total && !(existing && existing.skipped) ? `<button class="btn ghost block" id="mark">${I.check}Уже прочитано — отметить</button>` : ''}
        ${total && nextFree && !now ? `<a class="btn block big" href="#/upload/${id}/${nextFree}">Сфотографировать ${unit(b, nextFree)}</a>` : ''}
        ${total ? `<button class="btn block${now ? ' big' : ' ghost'}" id="go"></button>` : ''}
        ${total && nextFree && now ? `<a class="btn ghost block" href="#/upload/${id}/${nextFree}">Сфотографировать ${unit(b, nextFree)}</a>` : ''}
      </main></div>`;
    ['#cam', '#gal'].forEach((q) => {
      const el = $(q);
      el.addEventListener('click', () => picking(true));
      el.addEventListener('cancel', () => picking(false));
      el.addEventListener('change', (e) => add(e.target.files));
    });
    $$('.thumb').forEach((t) => t.addEventListener('click', () => { if (job.running) return; const i = +t.dataset.i; job.sel = job.sel === i ? -1 : i; draw(); }));
    const swap = (d) => { const i = job.sel, j = i + d; if (j < 0 || j >= job.files.length) return; [job.files[i], job.files[j]] = [job.files[j], job.files[i]]; job.sel = j; draw(); saveShots(job); };
    const on = (q, f) => { const el = $(q); if (el) el.addEventListener('click', f); };
    on('#ml', () => swap(-1));
    on('#mr', () => swap(1));
    on('#again', () => { job.sel = -1; job.error = ''; save(sel); draw(); });
    on('#rm', async () => {
      job.files.splice(job.sel, 1); job.sel = -1;
      if (!job.files.some((f) => f.bad)) { job.error = ''; if (!left()) pending.delete(sid); }
      draw();
      await saveShots(job);
      const ph = await db.get('photos', sel.pid);
      await db.drop('photos', sel.pid);
      sync.deletePhoto((ph && ph.driveId) || sel.drive).catch(() => {});
    });
    on('#gd', async () => { $('#gd').disabled = true; try { await sync.connect(); } catch (e) { toast(e.message); } if ($('#gd')) $('#gd').disabled = false; patch(); });
    on('#mark', async () => { await db.put('slices', { id: sid, bookId: id, n, status: 'read', skipped: true, pages: [], readAt: Date.now() }); toast(`${unit(b, n, true)} отмечен прочитанным`); go('#/book/' + id); });
    on('#unmark', async () => { await db.remove('slices', sid, id); toast('Отметка снята'); go('#/book/' + id); });
    on('#go', run);
    patch();
  }
  // open the slice: the reader recognises and explains what isn't ready yet, page by page
  async function run() {
    if (job.files.some((f) => f.bad)) { job.error = 'Одно из фото не сохранилось: нажми на него и повтори или убери.'; return patch(); }
    job.running = true; job.error = ''; patch();
    try { await saveShots(job, 'ready'); pending.delete(sid); go(`#/read/${id}/${n}`); }
    catch (e) { job.running = false; job.error = errMsg(e); patch(); }
  }
  const off = sync.onPhoto((pid, state) => {
    const f = job.files.find((x) => x.pid === pid); if (!f) return;
    f.up = state === 'up'; if (state === 'ok') f.drive = f.drive || true;
    patch();
  });
  sync.onState(patch);
  const offBake = onBake((pid, what) => { const f = pid && job.files.find((x) => x.pid === pid); if (f) { f.done = true; f.err = null; if (what === 'words') f.ready = true; if (what === 'tr') f.tr = true; } patch(); });
  addEventListener('hashchange', () => { off(); offBake(); clearTimeout(pickT); urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); }, { once: true });
  draw();
  sync.pushPhotos();
  (async () => { for (const f of job.files.filter((x) => x.saved)) { if (location.hash !== here) return; await loadThumb(f); prepare(f, job.files[0] === f); } })();
}

/* recognition of page photos: shared by the upload screen and the reader */
const ocrJobs = new Map(), ocrQueue = [];
let ocrActive = 0;
const OCR_PARALLEL = 3;
function ocrNext() { while (ocrActive < OCR_PARALLEL && ocrQueue.length) ocrQueue.shift()(); }
function ocrPhoto(photoId, title, opts = {}) {
  const same = ocrJobs.get(photoId);
  if (same) {
    if (opts.priority) same.bump();
    // the oven gave up on it (free limit), but now someone is waiting: ask again the usual way
    return same.quiet && !opts.quiet ? same.catch(() => ocrPhoto(photoId, title, opts)) : same;
  }
  const ask = opts.quiet ? { free: true, notes: opts.notes, onWait: opts.onWait } : { priority: true, onWait: opts.onWait };
  let bump = () => {};
  const p = new Promise((resolve, reject) => {
    const run = async () => {
      ocrActive++;
      try {
        const ph = await db.get('photos', photoId);
        if (ph && ph.ocr && !opts.again) return resolve(ph.ocr);
        if (!ph || !ph.blob) throw new GeminiError('Фото не найдено на устройстве.', 'photo');
        let res = await ocrPage(await fileToPart(ph.blob, 1400), title, ask);
        // nothing found is usually a failed reading (busy model, a backup AI that can't see photos): try once more, bigger
        if (!res.paragraphs.length) res = await ocrPage(await fileToPart(ph.blob, 2000), title, Object.assign({ retry: true }, ask));
        // a messenger chat, a note or a table: easy to mix up, so read the page once more, carefully. The first reading stays if this one fails or loses text
        if (res.chat) {
          const size = (x) => x.paragraphs.join(' ').length;
          try { const fine = await ocrPage(await fileToPart(ph.blob, 2000), title, Object.assign({ chat: true }, ask)); if (size(fine) > size(res) * .6) res = fine; } catch {}
        }
        if (res.paragraphs.length) await db.update('photos', photoId, (cur) => cur && Object.assign({}, cur, { ocr: res }, opts.again ? { words: null } : {}));
        resolve(res);
      } catch (e) { reject(e); } finally { ocrActive--; ocrNext(); }
    };
    bump = () => { const k = ocrQueue.indexOf(run); if (k > 0) { ocrQueue.splice(k, 1); ocrQueue.unshift(run); } };
    if (opts.priority) ocrQueue.unshift(run); else ocrQueue.push(run);
    ocrNext();
  });
  p.bump = () => bump(); p.quiet = !!opts.quiet;
  ocrJobs.set(photoId, p);
  // the result is kept on the photo itself: drop the job once done, so a page can be read again
  p.then(() => ocrJobs.delete(photoId), () => ocrJobs.delete(photoId));
  return p;
}

const wordJobs = new Map();
const GV = 6;
let curVer = String(GV); // rules version + the reader's notes: a change in either redoes the pages once
const verOf = (b) => GV + '.' + hashStr(((b && b.notes) || '') + (b && b.summary ? '|s' : ''));
const useBook = (b) => { setBookNotes(b); curVer = verOf(b); }; // version of the breakdown rules: older pages are redone once in the background
function wordsPhoto(photoId, title, paragraphs, opts = {}) {
  const same = wordJobs.get(photoId), ver = opts.ver || curVer;
  if (same) return same.quiet && !opts.quiet ? same.catch(() => wordsPhoto(photoId, title, paragraphs, opts)) : same;
  const p = (async () => {
    const ph = await db.get('photos', photoId);
    if (ph && ph.words && ph.gv === ver) return ph.words;
    const res = await readText(paragraphs, title, { priority: !!opts.priority, onWait: opts.onWait, context: opts.context, free: !!opts.quiet, notes: opts.notes });
    const words = (res && Array.isArray(res.words) ? res.words : []).filter((x) => x && x.phrase);
    await db.update('photos', photoId, (cur) => cur && Object.assign({}, cur, { words, gv: ver }));
    return words;
  })();
  p.quiet = !!opts.quiet;
  wordJobs.set(photoId, p);
  p.catch(() => wordJobs.delete(photoId));
  return p;
}
// photo → text → words, in a row (upload screen)
function preparePhoto(item, title, first) {
  return ocrPhoto(item.pid, title, { priority: first }).then((o) => { item.done = true; return o.paragraphs.length ? wordsPhoto(item.pid, title, o.paragraphs, { priority: first }) : []; }).then(() => { item.ready = true; });
}

const wordsOf = (t) => (String(t || '').toLowerCase().match(/[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu) || []);
// words of a page that have neither a breakdown nor a dictionary entry
function missingWords(paragraphs, got) {
  const have = new Set();
  got.forEach((w) => wordsOf(w.phrase).forEach((x) => have.add(x)));
  const out = new Set();
  paragraphs.forEach((p) => wordsOf(p).forEach((x) => { const a = x.replace(/’/g, "'"); if (!have.has(x) && !DICT.has(a) && !DICT.has(a.replace(/'(s|ll|re|ve|d|m)$/, '')) && !/^\d+$/.test(x)) out.add(x); }));
  paragraphs.forEach((p) => { for (const m of p.matchAll(/([^\s«"“”‘’—–-])?\s+(\p{Lu}[\p{L}\p{M}]+)/gu)) { const x = m[2].toLowerCase(); if (m[1] && !/[.!?…:]/.test(m[1]) && x !== 'i' && !have.has(x)) out.add(x); } });
  return [...out];
}

/* the oven: gets every photographed slice ready by itself, on any screen, while the app is open.
   One order for everything: the slice being read now, then the next ones chapter by chapter (photo → text → summary so far → words → paragraph translations).
   Results go into the slice, so they reach Google Drive and the other device. The paid backup AI is never used here. */
const oven = { sid: '', why: '' }; // slice in work; why it waits: '' | drive | other | net | key | daily
const bakeSubs = new Set(), bakeFails = new Map(), sumFails = new Set();
const onBake = (f) => { bakeSubs.add(f); return () => bakeSubs.delete(f); };
const baked = (pid, what) => bakeSubs.forEach((f) => f(pid, what)); // what: 'text' | 'words' | 'slice' | 'state'
let ahead = 0; // pages the upload screen is preparing right now: they go first
let reading = null; // the open reader prepares its own slice
const openReader = () => (reading && location.hash.startsWith(reading.hash) ? reading : null);
let baking = false, bakeMore = false, bakeT = null;
const DEVICE = (() => { try { let d = localStorage.getItem('readknead.device'); if (!d) localStorage.setItem('readknead.device', d = uid()); return d; } catch { return uid(); } })();
function bakeSoon(ms = 300) { if (baking) { bakeMore = true; return; } clearTimeout(bakeT); bakeT = setTimeout(bake, ms); }

const failed3 = (p) => (bakeFails.get(p.photo || p.photoDrive) || 0) >= 3;
const noText = (p) => !!(p && !(p.paragraphs || []).length && !p.empty && (p.photo || p.photoDrive));
const noWords = (p) => !!(p && (p.paragraphs || []).length && !(p.words || []).length && (p.photo || p.photoDrive));
const noTr = (p) => !!(p && (p.paragraphs || []).length && !(p.tr || []).some(Boolean) && (p.photo || p.photoDrive) && (bakeFails.get('tr:' + (p.photo || p.photoDrive)) || 0) < 3);
const toBake = (s) => (s.pages || []).some((p) => ((noText(p) || noWords(p)) && !failed3(p)) || noTr(p));
// new names and terms of the book join its list; the ones found ahead wait in their page until the reader gets there
const addGloss = (old, add) => { const key = (x) => x.split(/\s[—-]\s/)[0].trim().toLowerCase(), have = new Set((old || []).map(key)); return (old || []).concat((add || []).filter((x) => !have.has(key(x)) && have.add(key(x)))).slice(-60); };
async function nextToBake() {
  const books = (await db.all('books')).filter((b) => b.source !== 'epub').sort((x, y) => (y.lastOpenedAt || y.createdAt) - (x.lastOpenedAt || x.createdAt));
  const first = [], later = [];
  for (const b of books) {
    const st = await bookState(b);
    [...st.byN.values()].filter((s) => s.status !== 'read' && !s.skipped && !pending.has(s.id) && !(openReader() && reading.sid === s.id) && toBake(s))
      .sort((x, y) => x.n - y.n).forEach((s) => (s.n <= st.cur ? first : later).push({ b, s }));
  }
  return first[0] || later[0] || null;
}
async function bake() {
  if (baking) return;
  clearTimeout(bakeT); baking = true; bakeMore = false;
  let wait = 0, last = null;
  const state = (sid, why) => { if (oven.sid !== sid || oven.why !== why) { oven.sid = sid; oven.why = why; baked('', 'state'); } };
  try {
    while (settings.key) {
      if (ahead || (openReader() && reading.busy())) { state('', ''); break; } // they call bakeSoon() when done
      const job = await nextToBake();
      if (last && (!job || job.s.id !== last)) { last = null; baked('', 'slice'); }
      if (!job) { state('', ''); break; }
      // Drive first: the other device may have done it already
      if (sync.available() && sync.state.enabled && !sync.state.pulled) { state('', 'drive'); break; }
      if (settings.provider === 'gemini' && geminiOut()) { state('', 'daily'); wait = 600000; break; }
      if (last !== job.s.id && sync.signedIn() && Date.now() - sync.state.lastSync > 60000) {
        last = job.s.id;
        await sync.syncNow(); continue;
      }
      const lock = job.s.oven;
      if (lock && lock.dev !== DEVICE && Date.now() - lock.at < 300000) { state('', 'other'); wait = 120000; break; }
      last = job.s.id;
      state(job.s.id, '');
      const e = await bakeStep(job.b, job.s);
      if (!e) continue;
      if (e.kind === 'daily' || e.kind === 'key') { state('', e.kind); wait = e.kind === 'daily' ? 600000 : 0; break; }
      if (e.kind === 'network' || !navigator.onLine) { state('', 'net'); wait = 60000; break; }
      if (e.kind === 'rate') { wait = 60000; break; }
      if (e.kind !== 'photo') { wait = 15000; break; } // a hiccup: the same page again in a moment, up to 3 times
    }
    if (!settings.key) state('', 'key');
  } catch (e) { console.error(e); wait = 60000; }
  baking = false;
  if (bakeMore && !wait) bakeSoon(); else if (wait) bakeT = setTimeout(bake, wait);
}
// one small step, so that the order is checked again after each: up to two photos, or the summary, or the words of one page
async function bakeStep(b, s) {
  const mine = () => ({ dev: DEVICE, at: Date.now() });
  const write = (page, patch) => openReader() && reading.sid === s.id ? null // just opened: the reader takes it from the photo
    : db.update('slices', s.id, (cur) => cur && Object.assign({}, cur, { oven: mine(), pages: (cur.pages || []).map((p) => ((page.photo ? p.photo === page.photo : p.photoDrive === page.photoDrive) ? Object.assign({}, p, patch(p)) : p)) }));
  const count = (page, e, kind = '') => { const k = kind + (page.photo || page.photoDrive); if (!['daily', 'key', 'network', 'rate'].includes(e.kind) && navigator.onLine) bakeFails.set(k, e.kind === 'photo' ? 3 : (bakeFails.get(k) || 0) + 1); return e; };
  if (!s.oven || s.oven.dev !== DEVICE || Date.now() - s.oven.at > 120000) await db.update('slices', s.id, (cur) => cur && Object.assign({}, cur, { oven: mine() }));

  // 1. text of the photos; two at a time, so there is always room for a page the reader is waiting for
  const shots = s.pages.filter((p) => noText(p) && !failed3(p)).slice(0, 2);
  if (shots.length) {
    const errs = await Promise.all(shots.map(async (page) => {
      try {
        const pid = page.photo || 'd:' + page.photoDrive;
        const ph = await db.get('photos', pid);
        if (!ph || !ph.blob) {
          const blob = page.photoDrive ? await sync.downloadPhoto(page.photoDrive).catch(() => null) : null;
          if (!blob) throw new GeminiError('Фото этой страницы нет на этом устройстве.', 'photo');
          await db.put('photos', { id: pid, sliceId: s.id, blob, driveId: page.photoDrive });
        }
        const res = await ocrPhoto(pid, b.title, { quiet: true, notes: notesOf(b) });
        await write(page, (p) => ((p.paragraphs || []).length ? {} : pageText(res, p.number)));
        baked(page.photo, res.paragraphs.length ? 'text' : 'words');
      } catch (e) { return count(page, e); }
    }));
    return errs.find((e) => e && ['daily', 'key', 'network', 'rate'].includes(e.kind)) || errs.find(Boolean);
  }

  // 2. the story up to this slice. Kept in the slice: the book's own summary must not run ahead of the reader
  let ctx = s.ctx;
  if (ctx === undefined) {
    const before = (await db.byBook('slices', b.id)).filter((x) => x.n <= s.n && x.pages).sort((x, y) => x.n - y.n);
    let base = { n: b.sumN || 0, text: b.summary || '' };
    before.forEach((x) => { if (x.n < s.n && x.ctx && x.n > base.n) base = { n: x.n, text: x.ctx }; });
    ctx = base.text;
    const words = before.filter((x) => x.n > base.n).flatMap((x) => x.pages.flatMap((p) => p.paragraphs || [])).join('\n\n').split(/\s+/);
    if (words.length > 150 && !sumFails.has(s.id)) {
      try { ctx = (await summarizeBook(words.slice(-30000).join(' '), base.text, b.title, { free: true, notes: notesOf(Object.assign({}, b, { summary: base.text })) })) || ctx; }
      catch (e) { if (!['daily', 'key', 'network', 'rate'].includes(e.kind)) sumFails.add(s.id); return e; }
    }
    await db.update('slices', s.id, (cur) => cur && Object.assign({}, cur, { ctx, oven: mine() }));
    return null;
  }

  // 3. words, page by page
  const found = (await db.byBook('slices', b.id)).filter((x) => x.n <= s.n).sort((x, y) => x.n - y.n).flatMap((x) => (x.pages || []).flatMap((p) => p.gl || []));
  const bk = Object.assign({}, b, { summary: ctx, gloss: addGloss(b.gloss, found) }), ver = verOf(bk);
  const prevOf = (k) => (k > 0 ? (s.pages[k - 1].paragraphs || []).join('\n\n').split(/\s+/).slice(-220).join(' ') : '');
  const i = s.pages.findIndex((p) => noWords(p) && !failed3(p)), page = s.pages[i];
  // 4. paragraph translations, when all the words of the slice are ready
  if (!page) {
    const k = s.pages.findIndex(noTr), pg = s.pages[k];
    if (!pg) return null;
    try {
      const tr = await translatePage(pg.paragraphs, b.title, { free: true, notes: notesOf(bk), context: prevOf(k) });
      if (![...tr].some(Boolean)) throw new GeminiError('Нейросеть вернула пустой перевод.', 'empty');
      await write(pg, (p) => {
        if ((p.tr || []).some(Boolean)) return {};
        const have = new Set((p.words || []).map((w) => w.phrase.toLowerCase())), ex = (tr.ex || []).filter((x) => !have.has(x.phrase.toLowerCase()));
        return Object.assign({ tr: [...tr], tv: 2 }, tr.gl && tr.gl.length ? { gl: tr.gl } : {}, ex.length && (p.words || []).length ? { words: p.words.concat(ex) } : {});
      });
      baked(pg.photo, 'tr');
      return null;
    } catch (e) { return count(pg, e, 'tr:'); }
  }
  try {
    const opts = { quiet: true, free: true, notes: notesOf(bk), ver, context: prevOf(i) };
    let got = await wordsPhoto(page.photo || 'd:' + page.photoDrive, b.title, page.paragraphs, opts);
    if (!got.length) { wordJobs.delete(page.photo || 'd:' + page.photoDrive); throw new GeminiError('Нейросеть вернула пустой разбор.', 'empty'); }
    const miss = missingWords(page.paragraphs, got);
    if (miss.length) { try { got = got.concat(await readMissing(miss.slice(0, 60), page.paragraphs, b.title, opts)); } catch {} }
    await write(page, (p) => ((p.words || []).length ? {} : { words: got, gv: ver, fv: 4, filled: true }));
    baked(page.photo, 'words');
    return null;
  } catch (e) { return count(page, e); }
}
// what the upload screen says about a slice that isn't being read yet
function bakeText(b, n) {
  if (oven.why === 'daily') return 'Дневной лимит Gemini закончился. Продолжим сами, когда он обновится.';
  if (oven.why === 'drive') return sync.needsHelp() ? 'Продолжим, когда снова войдёшь в Google.' : 'Проверяем, что уже готово в Google Drive.';
  if (oven.why === 'other') return 'Страницы сейчас готовит другое твоё устройство.';
  if (oven.why === 'net') return 'Нет связи. Продолжим, когда появится интернет.';
  if (oven.why === 'key') return 'Нейросеть не приняла ключ. Проверь его в настройках.';
  if (oven.sid === `${b.id}:${n}`) return 'Распознаём и разбираем слова, пока приложение открыто.';
  return 'Готовим кусочки по порядку, этот в очереди.';
}

/* reader */
const tokenRe = /([\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*)|([^\p{L}\p{M}]+)/gu;
function sentencesOf(text) { return text.match(/[^.!?…]+(?:[.!?…]+[»"”’)]*)?\s*|[.!?…]+\s*/g) || [text]; }
let fs = 19; try { fs = +localStorage.getItem('readknead.fs') || 19; } catch {}

async function reader(id, n) {
  useBook(await db.get('books', id));
  n = +n;
  const b = await db.get('books', id);
  let s = await db.get('slices', `${id}:${n}`);
  if (b && b.source === 'epub' && (!s || !s.pages || !s.pages.length)) s = await epubSlice(b, n);
  if (!b || !s || !s.pages || !s.pages.length) return go(b ? (b.source === 'epub' ? `#/book/${id}` : `#/upload/${id}/${n}`) : '#/');
  db.put('books', Object.assign({}, b, { lastOpenedAt: Date.now() }));
  let pos = Math.min(s.pos || 0, s.pages.length - 1);
  let words = await db.all('words'); // the box is shared: a word boxed in any book is underlined here too
  let sentences = [], active = null;
  const r = range(b, n);
  // boxed words of the page on screen are underlined in any form: a verb lies in the box as an base form (go), and the text has went, gone, had gone.
  // The form is told by the page's breakdown, by the same rule that puts a word in the box; common verbs — by the built-in dictionary
  let painted = null;
  function paintSeen() {
    const items = (s.pages[pos] && s.pages[pos].words) || [], keys = new Set(), one = new Set(), many = [];
    painted = items;
    words.forEach((w) => { const k = String(w.word || w.phrase || '').toLowerCase(), f = String(w.form || '').toLowerCase(); if (k) keys.add(k); if (f && !/\s/.test(f)) one.add(f); });
    if (keys.size) items.forEach((it) => {
      if (!it || !it.phrase) return;
      const ws = wordsOf(it.phrase);
      if (ws.length && keys.has(boxWord(it.phrase, it))) { if (ws.length === 1) one.add(ws[0]); else many.push(ws); }
    });
    sentences.forEach((st, si) => {
      const toks = st.toks.map((t) => t.toLowerCase());
      const on = new Set(toks.map((t, ti) => (keys.has(t) || one.has(t) || keys.has(verbOf(t)) ? ti : -1)));
      many.forEach((ws) => toks.forEach((t, ti) => { if (t === ws[0]) { const hit = findHits(si, ti, ws.join(' ')); if (hit.length === ws.length) hit.forEach((h) => on.add(h)); } }));
      toks.forEach((_, ti) => { const e = $(`#page .w[data-s="${si}"][data-t="${ti}"]`); if (e) e.classList.toggle('seen', on.has(ti)); });
    });
  }

  app.innerHTML = `<div class="reader">
    <div class="reader-main">
      <header class="rhead">
        <a class="icon-btn" href="#/book/${id}" aria-label="К торту" style="color:var(--rasp-deep)">${I.back}</a>
        <div class="rh-mid">
          <div class="rtitle">${esc(b.title)}</div>
          <div class="rsub"><span id="ptitle"></span><span class="rstate" id="gstate" hidden></span></div>
        </div>
        <button class="icon-btn" id="aa" aria-label="Размер шрифта" style="color:var(--rasp-deep);font:700 17px var(--book)">Aa</button>
        <div class="dots rdots" id="dots" aria-hidden="true"></div>
      </header>
      <div id="syncbar"></div>
      <div id="errbar"></div>
      <div class="pagebox" id="pbox"><article class="page" id="page" lang="en" style="--fs:${fs}px"></article></div>
      <div class="pager" id="pager"></div>
    </div>
    <aside class="sheet" id="sheet" aria-label="Разбор слова"><div class="sheet-in" id="sheetin"></div></aside>
  </div>`;
  const sheet = $('#sheet'), sheetIn = $('#sheetin');
  const wide = () => matchMedia('(min-width: 1000px) and (orientation: landscape)').matches;
  const emptyAside = () => { sheetIn.innerHTML = `<div class="label">Разбор</div><div class="aside-empty">Нажми на незнакомое слово в тексте — здесь появится перевод в контексте, разбор формы и пояснение сленга.</div>`; };
  if (wide()) emptyAside();

  // the app screen never scrolls: a long book page is split into screens, like an e-reader
  let scr = 0, scrN = 1, startAtEnd = false;
  const paged = () => matchMedia('(min-width: 700px)').matches;
  function layout(keepWord) {
    const box = $('#pbox'), pg = $('#page'); if (!box || !pg) return;
    if (!paged()) { scr = 0; scrN = 1; startAtEnd = false; pg.style.transform = ''; drawPager(); return; }
    const w = pg.clientWidth, gap = 48;
    pg.style.setProperty('--colw', w + 'px'); pg.style.setProperty('--gap', gap + 'px');
    pg.style.transform = 'none';
    scrN = Math.max(1, Math.round((pg.scrollWidth + gap) / (w + gap)));
    if (keepWord) { const r = keepWord.getBoundingClientRect(), b0 = box.getBoundingClientRect(); scr = Math.floor((r.left - b0.left) / (w + gap)); }
    if (startAtEnd) { scr = scrN - 1; startAtEnd = false; }
    scr = Math.max(0, Math.min(scrN - 1, scr));
    pg.style.transform = `translateX(${-scr * (w + gap)}px)`;
    drawPager();
  }
  function drawPager() {
    const lastPage = pos === s.pages.length - 1, lastScr = scr === scrN - 1;
    $('#ptitle').textContent = `${unit(b, n, true)} · ${paged() ? '' : 'стр. '}${pos + 1} из ${s.pages.length}` + (scrN > 1 ? ` · часть ${scr + 1}/${scrN}` : '');
    $('#pager').innerHTML = `<button class="btn ghost" id="prev" ${pos === 0 && scr === 0 ? 'disabled' : ''}>${I.left}Назад</button>${lastPage && lastScr ? `<button class="btn" id="fin">${s.status === 'read' ? 'К торту' : 'Кусочек съеден'}${I.check}</button>` : `<button class="btn" id="nxt">Дальше${I.right}</button>`}`;
    $('#prev').addEventListener('click', () => step(-1));
    if ($('#nxt')) $('#nxt').addEventListener('click', () => step(1));
    if ($('#fin')) $('#fin').addEventListener('click', finish);
  }
  // remember the day each book page was read (once per page) — for the reading calendar
  async function markRead(i) {
    const fresh = (await db.get('slices', s.id)) || s;
    if ((fresh.pagesRead || {})[i]) return;
    s = await db.put('slices', Object.assign({}, fresh, { pos, pagesRead: Object.assign({}, fresh.pagesRead || {}, { [i]: dayKey(Date.now()) }) }));
  }
  async function step(d) {
    closeSheet(); sync.flush();
    if (d > 0 && scr === scrN - 1) await markRead(pos);
    if (d > 0 && scr < scrN - 1) { scr++; layout(); return; }
    if (d < 0 && scr > 0) { scr--; layout(); return; }
    if (d < 0 && pos === 0) return;
    if (d > 0 && pos === s.pages.length - 1) return;
    startAtEnd = d < 0 && paged(); scr = 0; turn(d); if (!paged()) scrollTo(0, 0);
  }
  let photoUrl = null;
  const againBusy = new Set(); // pages being recognised again at the reader's request
  // progress dots: read / current / ahead; pages not prepared yet are faded
  function drawDots() { const el = $('#dots'); if (el) el.innerHTML = s.pages.map((_, i) => `<i class="${i < pos ? 'on' : i === pos ? 'cur' : ''}${hasWords(i) ? '' : ' wait'}"></i>`).join(''); }
  function drawPage() {
    const page = s.pages[pos];
    sentences = [];
    if (photoUrl) { URL.revokeObjectURL(photoUrl); photoUrl = null; }
    if (!(page.paragraphs && page.paragraphs.length)) {
      const err = ocrErr.get(pos);
      $('#page').innerHTML = `<div class="ocr-wait">${page.empty ? `<div class="ocr-note">На этой странице не нашлось текста. Если текст там есть — <button class="btn ghost" id="ocragain">Распознать ещё раз</button></div>` : err ? `<div class="ocr-note">Не получилось распознать: ${esc(errMsg(err))} <button class="btn ghost" id="ocrre">Ещё раз</button></div>` : '<div class="ocr-note"><i class="dot-spin" aria-hidden="true"></i>Распознаём страницу — обычно несколько секунд</div><div class="skel" aria-hidden="true">' + '<i></i>'.repeat(12) + '</div>'}</div>`;
      const re = $('#ocrre'); if (re) re.addEventListener('click', () => { ocrErr.delete(pos); drawPage(); prefetch(); });
      const ag = $('#ocragain');
      if (ag) ag.addEventListener('click', async () => {
        const fresh = (await db.get('slices', s.id)) || s, pages = fresh.pages.slice();
        pages[pos] = Object.assign({}, pages[pos], { empty: false, paragraphs: [], chat: undefined, words: [], tr: [] });
        if (pages[pos].photo) { const ph = await db.get('photos', pages[pos].photo); if (ph) await db.put('photos', Object.assign({}, ph, { ocr: null, words: null })); }
        s = await db.put('slices', Object.assign({}, fresh, { pages, pos }));
        ocrWait.delete(pos); drawPage(); ocrFor(pos, true).catch((e) => { ocrErr.set(pos, e); drawPage(); });
      });
      drawDots();
      layout();
      return;
    }
    let html = `<div class="pno">${page.number ? 'стр. ' + page.number : r.from ? 'стр. ' + (r.from + pos) : ''}</div>`;
    const tappable = (text, pi) => sentencesOf(text).map((sent) => {
      const si = sentences.length, toks = []; let out = '';
      sentences.push({ text: sent.trim(), toks, pi });
      for (const m of sent.matchAll(tokenRe)) {
        if (m[1]) { const ti = toks.length; toks.push(m[1]); out += `<span class="w" data-s="${si}" data-t="${ti}">${esc(m[1])}</span>`; }
        else out += esc(m[2]);
      }
      return out;
    }).join('');
    page.paragraphs.forEach((para, pi) => {
      const x = page.chat && page.chat[pi], prev = x && page.chat[pi - 1];
      if (!x) html += `<p>${tappable(para, pi)}</p>`;
      else if (x.kind === 'note') html += `<div class="slip">${para.split('\n').map((l) => (l.trim() ? `<p>${tappable(l, pi)}</p>` : '')).join('')}</div>`;
      else if (x.kind === 'table') html += `<div class="slip tbl"><table>${para.split('\n').map((r) => `<tr>${r.split(' | ').map((c) => `<td>${c.trim() ? tappable(c, pi) : ''}</td>`).join('')}</tr>`).join('')}</table></div>`;
      else html += `<p class="msg ${x.side === 'r' ? 'r' : 'l'}">${x.from && !(prev && prev.from === x.from && prev.side === x.side) ? `<span class="from">${esc(x.from)}</span>` : ''}${tappable(para, pi)}</p>`;
    });
    if (page.photo || page.photoDrive) html += `<div class="again"><button class="linkish" id="again" ${againBusy.has(pos) ? 'disabled' : ''}>${againBusy.has(pos) ? 'Распознаём заново…' : 'Текст с ошибками? Распознать страницу заново'}</button></div>`;
    $('#page').innerHTML = html;
    paintSeen();
    const ag = $('#again'); if (ag) ag.addEventListener('click', () => readAgain(pos));
    $('#ptitle').textContent = `${unit(b, n, true)} · стр. ${pos + 1} из ${s.pages.length}`;
    drawDots();
    layout();
    if (active) highlight(active.si, active.hits);
  }
  // ---- breakdown prepared in advance, page by page ----
  const norm = (t) => t.toLowerCase();
  const glossWait = new Map(), glossStart = new Map();
  let glossBusy = false, alive = true; const glossErr = new Map();
  const hasWords = (i) => !!(s.pages[i] && ((Array.isArray(s.pages[i].words) && s.pages[i].words.length) || s.pages[i].empty));
  const needsOcr = (i) => { const p = s.pages[i]; return !!(p && !(p.paragraphs && p.paragraphs.length) && !p.empty && (p.photo || p.photoDrive)); };
  // the photo of a page: from this device, or from Google Drive
  async function photoBlob(i) {
    const p = s.pages[i];
    const ph = p.photo ? await db.get('photos', p.photo) : null;
    if (ph && ph.blob) return ph.blob;
    if (p.photoDrive) {
      const blob = await sync.downloadPhoto(p.photoDrive);
      if (blob) { await db.put('photos', { id: p.photo || 'd:' + p.photoDrive, sliceId: s.id, blob, driveId: p.photoDrive }); return blob; }
    }
    return null;
  }
  const ocrWait = new Map(), ocrErr = new Map(), tries = new Map();
  function ocrFor(i, priority) {
    if (!needsOcr(i)) return Promise.resolve();
    if (ocrWait.has(i)) return ocrWait.get(i);
    glossStart.set(i, Date.now());
    const pr = (async () => {
      const p = s.pages[i];
      if (!p.photo || !(await db.get('photos', p.photo))) { const blob = await photoBlob(i); if (!blob) throw new GeminiError(sync.state.enabled ? 'Фото этой страницы лежит в Google Drive — войди в Google, чтобы его загрузить.' : 'Фото этой страницы нет на этом устройстве.', 'photo'); }
      const res = await ocrPhoto(p.photo || 'd:' + p.photoDrive, b.title, { priority: !!priority, onWait: (sec) => { waitTill.set(i, Date.now() + sec * 1000); if (i === pos) markReady(); } });
      const fresh = (await db.get('slices', s.id)) || s;
      const pages = fresh.pages.slice();
      pages[i] = Object.assign({}, pages[i], pageText(res, pages[i].number));
      s = await db.put('slices', Object.assign({}, fresh, { pages, pos }));
      glossStart.delete(i);
      if (i === pos && alive) { drawPage(); markReady(); }
    })();
    ocrWait.set(i, pr);
    pr.then(() => { ocrWait.delete(i); ocrErr.delete(i); }, (e) => {
      ocrWait.delete(i); ocrErr.set(i, e);
      // a hiccup (network, busy AI): quietly try again a bit later, up to 3 times
      const n2 = (tries.get('o' + i) || 0) + 1; tries.set('o' + i, n2);
      if (n2 < 3 && !['key', 'daily', 'photo'].includes(e.kind)) setTimeout(() => { if (alive) { ocrErr.delete(i); if (i === pos) drawPage(); prefetch(); } }, 15000 * n2);
      if (i === pos && alive) { drawPage(); markReady(); }
    });
    return pr;
  }
  // the reader sees that the text is wrong: read the photo again. The old text stays until the new one is here
  async function readAgain(i) {
    if (againBusy.has(i)) return;
    againBusy.add(i); drawPage();
    try {
      const p = s.pages[i], blob = await photoBlob(i);
      if (!blob) throw new GeminiError(sync.state.enabled ? 'Фото этой страницы лежит в Google Drive — войди в Google, чтобы его загрузить.' : 'Фото этой страницы нет на этом устройстве.', 'photo');
      const pid = p.photo || 'd:' + p.photoDrive;
      const res = await ocrPhoto(pid, b.title, { priority: true, again: true });
      if (!res.paragraphs.length) throw new GeminiError('Нейросеть не нашла текста на фото. Оставили прежний.', 'empty');
      // words and translations of the old text may still be on their way: let them land first, then replace everything
      await Promise.allSettled([glossWait.get(i), trWait.get(i)]);
      const fresh = (await db.get('slices', s.id)) || s, pages = fresh.pages.slice();
      pages[i] = Object.assign({}, pages[i], pageText(res, pages[i].number), { words: [], tr: [], gl: [], gv: null, fv: null, filled: false });
      s = await db.put('slices', Object.assign({}, fresh, { pages, pos }));
      await db.update('photos', pid, (cur) => cur && Object.assign({}, cur, { words: null }));
      wordJobs.delete(pid); trWait.delete(i); trErr.delete(i); glossErr.delete(i); fillErr.delete(i); tries.delete('g' + i);
      if (alive) { if (i === pos) closeSheet(); toast('Страница распознана заново'); }
    } catch (e) { if (alive) toast(errMsg(e)); }
    againBusy.delete(i);
    if (alive) { if (i === pos) { scr = 0; drawPage(); markReady(); } prefetch(); }
  }
  const waitTill = new Map();
  // the end of the previous page: the story the model needs to pick the right sense
  const prevText = (i) => { const p = i > 0 && s.pages[i - 1] && s.pages[i - 1].paragraphs; if (!p || !p.length) return ''; return p.join('\n\n').split(/\s+/).slice(-220).join(' '); };
  const pageCtx = (i) => [prevText(i), ((s.pages[i] && s.pages[i].paragraphs) || []).join('\n\n')].filter(Boolean).join('\n\n');
  async function glossFor(i, priority, redo) {
    if (hasWords(i) && !redo) return s.pages[i].words;
    if (glossWait.has(i)) return glossWait.get(i);
    glossStart.set(i, Date.now());
    const onWait = (sec) => { waitTill.set(i, Date.now() + sec * 1000); if (i === pos) markReady(); };
    const src = s.pages[i].photo ? wordsPhoto(s.pages[i].photo, b.title, s.pages[i].paragraphs, { priority: !!priority, onWait, context: prevText(i) }).then((words) => ({ words }))
                                 : readText(s.pages[i].paragraphs, b.title, { priority: !!priority, onWait, context: prevText(i) });
    const pr = src.then(async (res) => {
      let got = (res && Array.isArray(res.words) ? res.words : []).filter((x) => x && x.phrase);
      // every word of the page should be covered: ask once more only for the ones that were skipped
      const miss = missingWords(s.pages[i].paragraphs, got);
      if (miss.length) {
        try { got = got.concat(await readMissing(miss.slice(0, 60), s.pages[i].paragraphs, b.title, { priority: !!priority, onWait, context: prevText(i) })); } catch {}
      }
      const fresh = (await db.get('slices', s.id)) || s;
      const pages = fresh.pages.slice();
      pages[i] = Object.assign({}, pages[i], { fv: 4, gv: curVer, words: got.filter((x) => !chosenBefore(pages[i]).some((w) => same(w, x))).concat(chosenBefore(pages[i]), (pages[i].words || []).filter((w) => w && w.mine && !w.picked && !got.some((x) => x.phrase === w.phrase))), filled: true });
      s = await db.put('slices', Object.assign({}, fresh, { pages, pos }));
      return pages[i].words;
    });
    glossWait.set(i, pr);
    // forget the promise once it settles: a later redo must start a new request
    pr.then(() => { if (glossWait.get(i) === pr) glossWait.delete(i); bakeSoon(); }, () => { if (glossWait.get(i) === pr) glossWait.delete(i); bakeSoon(); });
    return pr;
  }
  // older pages (read before words were stored together): prepare only the page being read and the next one
  // paragraph translations: made quietly in the background, page by page, after the words
  const hasTr = (i) => !!(s.pages[i] && ((Array.isArray(s.pages[i].tr) && s.pages[i].tr.some(Boolean)) || s.pages[i].empty));
  const trWait = new Map();
  // made before translations were tied to their paragraphs: some may stand in a wrong place, redo once
  const oldTr = (i) => hasTr(i) && !s.pages[i].empty && s.pages[i].tv !== 2 && (s.pages[i].paragraphs || []).length > 1;
  function trFor(i) {
    if (hasTr(i) && !oldTr(i)) return Promise.resolve(s.pages[i].tr);
    if (trWait.has(i)) return trWait.get(i);
    const pr = translatePage(s.pages[i].paragraphs, b.title, { context: prevText(i) }).then(async (tr) => {
      const fresh = (await db.get('slices', s.id)) || s;
      const pages = fresh.pages.slice();
      if (tr.gl && tr.gl.length) {
        const bk = await db.get('books', id);
        if (bk) { const have = new Set((bk.gloss || []).map((x) => x.split(/\s[—-]\s/)[0].trim().toLowerCase())); const add = tr.gl.filter((x) => !have.has(x.split(/\s[—-]\s/)[0].trim().toLowerCase()));
          if (add.length) { const nb = await db.put('books', Object.assign({}, bk, { gloss: (bk.gloss || []).concat(add).slice(-60) })); setBookNotes(nb); } }
      }
      const ex = (tr.ex || []).filter((x) => !(pages[i].words || []).some((w) => w && w.phrase.toLowerCase() === x.phrase.toLowerCase()));
      pages[i] = Object.assign({}, pages[i], { tr: [...tr], tv: 2 }, ex.length && hasWords(i) ? { words: pages[i].words.concat(ex) } : {});
      s = await db.put('slices', Object.assign({}, fresh, { pages, pos }));
      return tr;
    });
    trWait.set(i, pr); pr.catch(() => trWait.delete(i));
    return pr;
  }
  // Drive first: if this page has no breakdown yet but Drive hasn't been checked since the app opened, offer that before spending AI requests
  let skipPull = false;
  const needPull = () => sync.available() && sync.state.enabled && !sync.state.pulled && !skipPull && !hasWords(pos);
  function syncBar() {
    const el = $('#syncbar'); if (!el || !alive) return;
    const st = sync.state;
    if (needPull() && st.status === 'syncing') {
      pulling = true;
      el.innerHTML = `<div class="syncbar" role="status"><span><i class="dot-spin" aria-hidden="true"></i> Загружаем из Google Drive…</span></div>`;
    } else if (needPull()) {
      el.innerHTML = `<div class="syncbar"><span>${I.cloud}Разбор этой страницы может уже быть в Google Drive</span><span class="row" style="gap:8px"><button class="btn" id="pull">Подтянуть</button><button class="btn ghost" id="fresh">Разобрать заново</button></span></div>`;
      $('#pull').addEventListener('click', async () => {
        $('#pull').disabled = true;
        try { await sync.connect(); } catch (e) { toast(e.message); }
        s = (await db.get('slices', s.id)) || s;
        if (!sync.state.pulled) skipPull = true;
        drawPage(); markReady(); syncBar(); prefetch();
      });
      $('#fresh').addEventListener('click', () => { skipPull = true; syncBar(); markReady(); prefetch(); });
    } else if (sync.available() && st.dirty && sync.needsHelp()) {
      el.innerHTML = `<div class="syncbar warn" role="status"><span>${I.cloud}Не сохранено в Google Drive</span><button class="btn" id="push">Сохранить</button></div>`;
      $('#push').addEventListener('click', async () => { $('#push').disabled = true; try { await sync.connect(); } catch (e) { toast(e.message); } syncBar(); });
    } else el.innerHTML = '';
  }
  // the app has just opened and is checking Drive by itself: continue as soon as the answer is here
  let pulling = false;
  sync.onState(async () => {
    if (!alive) return;
    if (pulling && sync.state.status !== 'syncing') {
      pulling = false;
      s = (await db.get('slices', s.id)) || s;
      if (!alive) return;
      drawPage(); markReady(); syncBar(); prefetch();
    } else syncBar();
  });
  // background: while you read, every page of this slice gets ready — words first (nearest pages first), then translations
  let pfRunning = false;
  const here = { sid: s.id, hash: `#/read/${id}/${n}`, busy: () => pfRunning || glossWait.size > 0 || ocrWait.size > 0 };
  reading = here;
  const trErr = new Set(), fillErr = new Set();
  const fatal = (e) => e && (e.kind === 'key' || e.kind === 'daily');
  const order = () => { const n = s.pages.length, out = []; for (let k = pos; k < n; k++) out.push(k); for (let k = 0; k < pos; k++) out.push(k); return out; };
  // the page on screen never waits behind the others
  function current() {
    if (needPull()) return;
    if (needsOcr(pos)) { if (!ocrWait.has(pos) && !ocrErr.has(pos)) ocrFor(pos, true).then(() => current(), () => {}); markReady(); return; }
    if (hasWords(pos) || glossWait.has(pos)) return;
    glossFor(pos, true).then(() => { glossErr.delete(pos); markReady(); }, (e) => { glossErr.set(pos, e); markReady(); });
    markReady();
  }
  let sumTried = false;
  // names and terms the oven found on these pages
  async function takeGloss() {
    const add = s.pages.flatMap((p) => p.gl || []); if (!add.length) return;
    const bk = await db.get('books', id), gloss = bk && addGloss(bk.gloss, add);
    if (bk && gloss.length !== (bk.gloss || []).length) useBook(await db.put('books', Object.assign({}, bk, { gloss })));
  }
  async function prefetch() {
    if (needPull()) { syncBar(); markReady(); return; }
    current();
    if (pfRunning) return; pfRunning = true;
    try {
      if (alive && !sumTried) {
        sumTried = true;
        await takeGloss();
        try {
          const bk = (await db.get('books', id)) || b;
          if ((bk.sumN || 0) < n && s.ctx) { // the oven has already made the summary up to this slice
            useBook(await db.put('books', Object.assign({}, bk, { summary: s.ctx, sumN: n })));
          } else if ((bk.sumN || 0) < n) {
            // everything recognised up to here that the summary hasn't seen yet
            const all = (await db.byBook('slices', id)).filter((x) => x.n > (bk.sumN || 0) && x.n <= n && x.pages).sort((x, y) => x.n - y.n);
            const words = all.flatMap((x) => x.pages.flatMap((p) => p.paragraphs || [])).join('\n\n').split(/\s+/);
            if (words.length > 150) {
              const summary = await summarizeBook(words.slice(-30000).join(' '), bk.summary || '', b.title);
              if (summary) { const nb = await db.put('books', Object.assign({}, (await db.get('books', id)) || bk, { summary, sumN: s.pages.every((p) => p.empty || (p.paragraphs && p.paragraphs.length)) ? n : n - 1 })); useBook(nb); }
            }
          }
        } catch (e) { if (fatal(e)) return; }
      }
      while (alive) {
        const ord = order();
        let i = ord.find((k) => (needsOcr(k) && !ocrErr.has(k)) || (!needsOcr(k) && !hasWords(k) && !glossErr.has(k) && !ocrErr.has(k)));
        if (i !== undefined && needsOcr(i)) {
          // queue every unrecognised page at once — they run 3 at a time, nearest first
          const batch = ord.filter((k) => needsOcr(k) && !ocrErr.has(k));
          const first = ocrFor(batch[0], batch[0] === pos);
          batch.slice(1).forEach((k) => ocrFor(k, false).catch(() => {}));
          try { await first; } catch (e) { if (fatal(e)) return; }
          continue;
        }
        if (i !== undefined) {
          try { await glossFor(i, i === pos); if (!hasWords(i)) { wordJobs.delete(s.pages[i].photo); throw new GeminiError('Нейросеть вернула пустой разбор.', 'empty'); } glossErr.delete(i); drawDots(); } catch (e) {
            glossErr.set(i, e); if (i === pos) markReady(); if (fatal(e)) return;
            const n2 = (tries.get('g' + i) || 0) + 1; tries.set('g' + i, n2);
            if (n2 < 3) setTimeout(() => { if (alive) { glossErr.delete(i); prefetch(); } }, 15000 * n2);
          }
          if (i === pos) markReady();
          continue;
        }
        // pages explained by older rules (dictionary over context, idioms skipped): redo once, quietly
        i = ord.find((k) => !needsOcr(k) && !s.pages[k].empty && s.pages[k].paragraphs && s.pages[k].paragraphs.length && s.pages[k].gv !== curVer && k >= pos && !fillErr.has(k));
        if (i !== undefined) {
          try { await glossFor(i, false, true); } catch (e) { fillErr.add(i); if (fatal(e)) return; }
          continue;
        }
        i = ord.find((k) => !needsOcr(k) && !s.pages[k].empty && s.pages[k].gv === curVer && s.pages[k].fv !== 4 && !fillErr.has(k));
        if (i !== undefined) {
          try {
            const pg = s.pages[i], miss = missingWords(pg.paragraphs, pg.words || []);
            const extra = miss.length ? await readMissing(miss.slice(0, 60), pg.paragraphs, b.title, { context: prevText(i) }) : [];
            const fresh = (await db.get('slices', s.id)) || s;
            const pages = fresh.pages.slice();
            pages[i] = Object.assign({}, pages[i], { words: (pages[i].words || []).concat(extra), fv: 4 });
            s = await db.put('slices', Object.assign({}, fresh, { pages, pos }));
          } catch (e) { fillErr.add(i); if (fatal(e)) return; }
          continue;
        }
        i = ord.find((k) => (!hasTr(k) || (oldTr(k) && k >= pos)) && !trErr.has(k));
        if (i !== undefined) { try { await trFor(i); if (!hasTr(i) || oldTr(i)) trErr.add(i); } catch (e) { trErr.add(i); if (fatal(e)) return; } continue; } // an empty answer counts as a failure, otherwise this loop never ends and freezes the screen
        break;
      }
    } finally { pfRunning = false; bakeSoon(); }
  }
  function markReady() {
    if (hasWords(pos) && sentences.length && painted !== s.pages[pos].words) paintSeen(); // the breakdown has just come
    const d = $('#gstate'); if (!d) return;
    const err = !hasWords(pos) && glossErr.has(pos) && !glossWait.has(pos);
    if (!hasWords(pos) && needPull()) { d.hidden = false; d.className = 'rstate'; d.textContent = 'разбор не загружен'; return; }
    d.hidden = hasWords(pos);
    d.className = 'rstate' + (err ? ' err' : '');
    const t0 = glossStart.get(pos);
    if (needsOcr(pos) && !ocrErr.has(pos)) { d.hidden = false; d.className = 'rstate'; d.innerHTML = `<i class="dot-spin" aria-hidden="true"></i>распознаём · ${activeName()}${t0 ? ' · ' + Math.round((Date.now() - t0) / 1000) + ' с' : ''}`; return; }
    const wt = Math.round(((waitTill.get(pos) || 0) - Date.now()) / 1000);
    const eb = $('#errbar');
    if (err) {
      // a short mark in the header, the reason and the button in a bar that wraps
      const e = glossErr.get(pos);
      d.hidden = true;
      if (eb) {
        eb.innerHTML = `<div class="syncbar warn" role="status"><span>Эта страница не разобралась${e ? ': ' + esc(errMsg(e)) : ''}</span><button class="btn" id="regloss">Ещё раз</button></div>`;
        $('#regloss').addEventListener('click', () => { glossErr.delete(pos); tries.delete('g' + pos); eb.innerHTML = ''; prefetch(); markReady(); });
      }
      drawDots(); return;
    }
    if (eb) eb.innerHTML = '';
    drawDots();
    d.innerHTML = err ? 'разбор не готов' : wt > 0 ? `<i class="dot-spin" aria-hidden="true"></i>лимит ${activeName()} в минуту · ждём ${wt} с` : `<i class="dot-spin" aria-hidden="true"></i>готовим разбор · ${activeName()}${t0 ? ' · ' + Math.round((Date.now() - t0) / 1000) + ' с' : ''}`;
  }
  const tick = setInterval(() => { if (!alive) return clearInterval(tick); if (glossWait.has(pos) || ocrWait.has(pos)) markReady(); }, 1000);
  function fromGloss(si, ti, alone) {
    const items = hasWords(pos) ? s.pages[pos].words : null;
    if (!items) return null;
    const toks = sentences[si].toks.map(norm), t = toks[ti];
    const single = items.find((it) => { const w = wordsOf(it.phrase); return w.length === 1 && w[0] === t; });
    let best = null;
    for (const it of items) {
      const w = wordsOf(it.phrase);
      if (!w.includes(t)) continue;
      if (w.length > 1 && alone) continue;
      if (w.length > 1 && single && !['идиома', 'сленг', 'выражение'].includes(it.kind) && !/глагол/.test(it.kind || '')) continue;
      // the phrase must occur in this sentence around the tapped word (an expression may have a word or two inside)
      if (w.length === 1) { if (t === w[0] && !best) best = { it, n: 1 }; continue; }
      const hit = findHits(si, ti, it.phrase);
      if (hit.length === w.length && (!best || w.length > best.n)) best = { it, n: w.length };
    }
    return best ? best.it : null;
  }
  async function turn(d) {
    pos = Math.max(0, Math.min(s.pages.length - 1, pos + d));
    closeSheet(); drawPage(); markReady(); prefetch();
    const fresh = (await db.get('slices', s.id)) || s;
    s = await db.put('slices', Object.assign({}, fresh, { pos }));
  }
  async function finish() {
    await markRead(pos);
    if (s.status !== 'read') { const fresh = (await db.get('slices', s.id)) || s; s = await db.put('slices', Object.assign({}, fresh, { status: 'read', readAt: Date.now(), pos })); toast(`${unit(b, n, true)} — съеден!`); }
    go('#/book/' + id);
  }
  function highlight(si, hits) {
    $$('.w.hit').forEach((e) => e.classList.remove('hit'));
    hits.forEach((ti) => { const e = $(`.w[data-s="${si}"][data-t="${ti}"]`); if (e) e.classList.add('hit'); });
  }
  function closeSheet() {
    if (picking) stopPick();
    active = null; $$('.w.hit').forEach((e) => e.classList.remove('hit'));
    $('.reader').classList.remove('sheet-open'); const pb = $('#pbox'); if (pb) pb.style.setProperty('--lift', '0px');
    if (wide()) emptyAside(); else sheet.classList.remove('open');
  }
  function findHits(si, ti, phrase) {
    const toks = sentences[si].toks.map((t) => t.toLowerCase());
    const want = String(phrase || '').toLowerCase().match(/[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu) || [];
    if (want.length < 2) return [ti];
    for (let start = Math.max(0, ti - want.length - 3); start <= Math.min(toks.length - 1, ti + 3); start++) {
      let k = 0, j = start; const hit = [];
      while (j < toks.length && k < want.length) { if (toks[j] === want[k]) { hit.push(j); k++; j++; } else if (k > 0 && hit.length && j - hit[hit.length - 1] <= 3) j++; else break; }
      if (k === want.length && hit.includes(ti)) return hit;
    }
    return [ti];
  }
  const canSpeak = 'speechSynthesis' in window;
  const pickVoice = () => { const v = speechSynthesis.getVoices(); return v.find((x) => x.lang === 'en-GB') || v.find((x) => x.lang === 'en-US') || v.find((x) => /^en/i.test(x.lang)) || null; };
  if (canSpeak) { try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => {}; } catch {} }
  const speak = (text) => {
    try {
      const u = new SpeechSynthesisUtterance(text);
      const v = pickVoice(); if (v) u.voice = v;
      u.lang = v ? v.lang : 'en-GB'; u.rate = .9; u.volume = 1;
      u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled') toast('Не получилось озвучить. Проверь, что iPhone не на беззвучном'); };
      if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
      speechSynthesis.resume();
      speechSynthesis.speak(u);
    } catch { toast('Озвучка недоступна в этом браузере'); }
  };

  async function open(si, ti, opts = {}) {
    const word = sentences[si].toks[ti], sentence = sentences[si].text;
    active = { si, ti, hits: [ti] }; highlight(si, [ti]);
    sheet.classList.add('open'); $('.reader').classList.add('sheet-open');
    if (!wide()) { const el = $(`.w[data-s="${si}"][data-t="${ti}"]`); if (el) {
      if (!paged()) requestAnimationFrame(() => { const r = el.getBoundingClientRect(), room = innerHeight * .28; if (r.bottom > innerHeight * .3) scrollBy({ top: r.top - room, behavior: 'smooth' }); });
      else setTimeout(() => { const r = el.getBoundingClientRect(), top = sheet.getBoundingClientRect().top; const sh = Math.max(0, r.bottom + 16 - top); $('#pbox').style.setProperty('--lift', sh + 'px'); }, 260);
    } }
    sheetIn.innerHTML = `<div class="sheet-head"><span class="label">Разбор</span><button class="icon-btn close" id="xs" aria-label="Закрыть разбор">${I.close}</button></div><div class="phrase">${esc(word)}</div><div class="loading"><div class="spin" aria-hidden="true"></div><span id="lt">Разрезаем слово на слои…</span></div>`;
    $('#xs').addEventListener('click', closeSheet);
    const ck = 'x2|' + word.toLowerCase() + '|' + sentence;
    let data = fromGloss(si, ti, opts.alone) || await db.cacheGet(ck);
    const isName = /^\p{Lu}/u.test(word) && !/^I(?:['’]\p{L}+)?$/u.test(word) && sentences[si].toks.slice(0, ti).some((x) => /\p{L}/u.test(x)); // mid-sentence capital: a name, not a dictionary word (not "I", not the first word after a quote mark)
    if (!data && !opts.ask && !isName && lookup(word)) data = { phrase: word, kind: verbOf(word.toLowerCase()) ? 'глагол' : 'слово', lemma: verbOf(word.toLowerCase()), lemma_ru: lookup(verbOf(word.toLowerCase())), meaning: lookup(word), literal: '', grammar: '', register: '', parts: [], dict: true };
    if (!data && glossWait.has(pos) && !hasWords(pos)) {
      const l = $('#lt'); if (l) l.textContent = 'Страница ещё разбирается, это один запрос на всю страницу…';
      try { await glossWait.get(pos); } catch {}
      data = fromGloss(si, ti, opts.alone);
    }
    // the breakdown is ready but lacks this word: just ask for it, no extra button
    if (!data && !opts.ask && hasWords(pos)) return open(si, ti, { ask: true, alone: opts.alone });
    if (!data && !opts.ask) {
      if (!active || active.si !== si || active.ti !== ti) return;
      const noPage = !hasWords(pos), err = glossErr.get(pos);
      sheetIn.innerHTML = `<div class="sheet-head"><span class="label">Разбор</span><button class="icon-btn close" id="xs" aria-label="Закрыть разбор">${I.close}</button></div><div class="phrase" lang="en">${esc(word)}</div>
        <p class="note" style="margin:0">${noPage ? (err ? 'Разбор этой страницы не получился: ' + esc(errMsg(err)) : 'Разбор этой страницы ещё не сделан.') : 'Этого слова нет в разборе страницы.'}</p>
        ${noPage ? `<button class="btn block" id="gp">Разобрать страницу · 1 запрос</button>` : ''}
        <button class="btn ${noPage ? 'ghost ' : ''}block" id="ask">Спросить только это слово · 1 запрос</button>`;
      $('#xs').addEventListener('click', closeSheet); $('#ask').addEventListener('click', () => open(si, ti, { ask: true }));
      if (noPage) $('#gp').addEventListener('click', async () => { glossErr.delete(pos); markReady(); const p = glossFor(pos); markReady(); try { await p; } catch (e) { glossErr.set(pos, e); } markReady(); open(si, ti); });
      return;
    }
    if (!data) {
      try { data = await explain({ word, sentence, book: b.title, context: pageCtx(pos) }, { priority: true, onWait: (sec) => { const l = $('#lt'); if (l) l.textContent = `Лимит ${aiName()}: ждём ${sec} сек…`; } }); await db.cachePut(ck, data); }
      catch (e) {
        if (!active || active.si !== si || active.ti !== ti) return;
        sheetIn.innerHTML = `<div class="sheet-head"><span class="label">Разбор</span><button class="icon-btn close" id="xs" aria-label="Закрыть разбор">${I.close}</button></div><div class="phrase">${esc(word)}</div><div class="err">${esc(errMsg(e))}</div><button class="btn block" id="again">Попробовать ещё раз</button>`;
        $('#xs').addEventListener('click', closeSheet); $('#again').addEventListener('click', () => open(si, ti, { ask: true }));
        if (e.kind === 'key') sheetIn.insertAdjacentHTML('beforeend', '<a class="btn ghost block" href="#/settings">Открыть настройки</a>');
        return;
      }
    }
    if (!active || active.si !== si || active.ti !== ti) return;
    const phrase = data.phrase || word;
    const multi = /\s/.test(phrase.trim()) && (['идиома', 'сленг', 'выражение'].includes(data.kind) || /глагол/.test(data.kind || ''));
    active.hits = multi ? findHits(si, ti, phrase) : [ti]; highlight(si, active.hits);
    // the box gets a word only when the reader taps «В коробку»
    const key = boxWord(word, data);
    let wid = id + ':' + hashStr(key).toString(36);
    // already boxed from another book: use that record
    if (!(await db.get('words', wid))) { const other = words.find((w) => String(w.word || w.phrase || '').toLowerCase() === key); if (other) wid = other.id; }
    let inBox = !!(await db.get('words', wid));

    renderData(multi ? phrase : word, data, sentence, wid, inBox, word);
  }
  function renderData(phrase, d, sentence, wid, inBox, word) {
    const parts = Array.isArray(d.parts) ? d.parts.filter((p) => p && p.text) : [];
    const lemma = `${d.lemma && d.lemma.toLowerCase() !== phrase.toLowerCase() ? `от <b lang="en">${esc(d.lemma)}</b>${d.lemma_ru ? ' — ' + esc(d.lemma_ru) : ''}` : esc(d.lemma_ru || '')}${d.register ? ' · ' + esc(d.register) : ''}`;
    const formText = [parts.map((p) => `<i lang="en">${esc(p.text)}</i> — ${esc(p.note || '')}`).join('; '), esc(d.grammar || '')].filter(Boolean).join('. ');
    const tiles = [d.literal ? `<div class="tip"><small>Буквально</small>${esc(d.literal)}</div>` : '', formText ? `<div class="tip"><small>Форма</small>${formText}</div>` : ''].filter(Boolean);
    sheetIn.innerHTML = `<div class="sheet-head"><span class="label">Разбор</span><button class="icon-btn close" id="xs" aria-label="Закрыть разбор">${I.close}</button></div>
      <div class="sheet-body cols">
        <div class="stack" style="gap:12px">
          <div class="row" style="align-items:flex-start"><div class="grow"><div class="phrase" lang="en">${esc(phrase)}</div>
            ${lemma ? `<div class="lemma">${lemma}</div>` : ''}</div>
            ${canSpeak ? `<button class="icon-btn" id="sp" aria-label="Произнести" style="background:var(--rasp-soft);color:var(--rasp)">${I.speak}</button>` : ''}</div>
          <div class="meaning"><small>${d.picked ? 'Здесь значит · твой выбор' : d.dict ? 'Перевод' : 'Здесь значит'}</small><div>${esc(d.meaning || '—')}</div></div>
          <button class="linkish other-m" id="om">${d.picked ? 'Другие значения' : 'Не подходит? Другие значения'}</button>
          ${tiles.length ? `<div class="tiles phone-only${tiles.length === 1 || (d.literal || '').length + formText.replace(/<[^>]+>/g, '').length > 70 ? ' one' : ''}">${tiles.join('')}</div>` : ''}
          ${d.similar ? `<div class="sim phone-only">Похоже: <span lang="en">${esc(d.similar)}</span></div>` : ''}
          ${d.literal ? `<div class="tip wide-only"><small>Буквально</small>${esc(d.literal)}</div>` : ''}
        </div>
        <div class="stack" style="gap:12px">
          ${parts.length || d.grammar ? `<div class="layers-tbl wide-only">${parts.map((p) => `<div><b lang="en">${esc(p.text)}</b><span>${esc(p.note || '')}</span></div>`).join('')}${d.grammar ? `<div class="note">${esc(d.grammar)}</div>` : ''}</div>` : ''}
          ${d.similar ? `<div class="tip wide-only"><small>Похоже</small>${esc(d.similar)}</div>` : ''}
          <div id="trans"></div>
          <button class="btn ghost block" id="tr">Всё предложение</button>
          ${/\s/.test(String(phrase).trim()) ? `<button class="btn ghost block" id="split">Разбить на слова</button>` : `<button class="btn ghost block" id="ex">Часть выражения</button>`}
          <div class="box-row"><button class="btn dark" id="bx">${inBox ? I.check + 'В коробке' : I.plus + 'В коробку'}</button><button class="cool-sq" id="cool" aria-pressed="false" aria-label="Прикольное слово">${I.cherryO}</button></div>
          ${tipSeen('cool') ? '' : `<div class="coach" id="coach" role="note"><div><b>Прикольные слова</b><br>Нажми на вишенку, если слово тебе понравилось: оно попадёт в коробку с отметкой, а потом им можно поделиться с друзьями.</div><button class="btn ghost" id="coachok">Понятно</button></div>`}
        </div>
      </div>`;
    $('#xs').addEventListener('click', closeSheet);
    if ($('#sp')) $('#sp').addEventListener('click', () => speak(phrase));
    const coolBtn = $('#cool');
    const paint = (rec) => { const on = !!(rec && rec.cool); coolBtn.setAttribute('aria-pressed', String(on)); coolBtn.setAttribute('aria-label', on ? 'Прикольное слово — отмечено' : 'Отметить как прикольное'); coolBtn.innerHTML = on ? I.cherry : I.cherryO; };
    const coach = $('#coach'); if (coach) $('#coachok').addEventListener('click', () => { markTip('cool'); coach.remove(); });
    db.get('words', wid).then(paint);
    const addToBox = async (cool) => {
        const bw = boxWord(word, d), verb = bw !== word.toLowerCase();
        // verbs: the infinitive goes in the box, the form from the book is kept next to it
        const rec = await db.put('words', { id: wid, bookId: id, sliceN: n, word: verb ? bw : word, form: verb ? (/\s/.test(bw) ? phrase : word) : '', formMeaning: verb ? d.meaning || '' : '', phrase: verb ? bw : phrase, kind: d.kind || 'слово', lemma: d.lemma || '', meaning: verb ? d.lemma_ru || d.meaning || '' : d.meaning || '', sentence, data: d, level: 0, due: Date.now(), createdAt: Date.now() });
        words.push(rec); inBox = true;
        if (cool) { const r2 = await db.put('words', Object.assign({}, rec, { cool: true })); words[words.length - 1] = r2; paint(r2); }
        toast(cool ? `Прикольное слово — в коробке${verb ? ': ' + bw : ''}` : verb ? `Положили в коробку: ${bw}` : 'Положили в коробку');
        $('#bx').innerHTML = I.check + 'В коробке'; paintSeen();
    };
    $('#bx').addEventListener('click', async () => {
      if (inBox) { const own = words.find((w) => w.id === wid); await db.remove('words', wid, own ? own.bookId : id); words = words.filter((w) => w.id !== wid); inBox = false; toast('Убрано из коробки'); paint(null); $('#bx').innerHTML = I.plus + 'В коробку'; paintSeen(); }
      else await addToBox(false);
    });
    // «Прикольное»: words to share with friends; marking one also puts it in the box
    coolBtn.addEventListener('click', async () => {
      if ($('#coach')) { markTip('cool'); $('#coach').remove(); }
      const rec = await db.get('words', wid);
      if (!rec) return addToBox(true);
      const r2 = await db.put('words', Object.assign({}, rec, { cool: !rec.cool }));
      words = words.map((w) => (w.id === wid ? r2 : w)); paint(r2);
      toast(r2.cool ? 'Отмечено как прикольное' : 'Отметка снята');
    });
    $('#om').addEventListener('click', () => pickMeaning(phrase, d, sentence, wid, word));
    if ($('#ex')) $('#ex').addEventListener('click', () => pickPhrase(active.si, active.ti));
    // back to single words: an expression the reader joined herself is removed, the AI's one just steps aside
    if ($('#split')) $('#split').addEventListener('click', async () => {
      const { si: a1, ti: a2 } = active;
      if (d && d.mine) {
        const fresh = (await db.get('slices', s.id)) || s, pages = fresh.pages.slice();
        pages[pos] = Object.assign({}, pages[pos], { words: (pages[pos].words || []).filter((w) => !(w && w.mine && w.phrase === d.phrase)) });
        s = await db.put('slices', Object.assign({}, fresh, { pages }));
      }
      open(a1, a2, { alone: true });
    });
    $('#tr').addEventListener('click', async () => {
      const box = $('#trans'), btn = $('#tr'); btn.disabled = true;
      box.innerHTML = '<div class="loading"><div class="spin" aria-hidden="true"></div>Переводим предложение…</div>';
      const ck = 't|' + sentence;
      const pi = active && sentences[active.si] ? sentences[active.si].pi : -1;
      if (pi >= 0 && (!hasTr(pos) || (oldTr(pos) && !trErr.has(pos)))) { box.innerHTML = '<div class="tip"><small>Перевод абзаца</small>переводится…</div>'; try { await trFor(pos); } catch {} }
      const para = pi >= 0 && s.pages[pos].tr ? s.pages[pos].tr[pi] : '';
      if (para) { box.innerHTML = `<div class="tip"><small>Перевод абзаца</small>${esc(para)}</div>`; return; }
      try {
        let t = await db.cacheGet(ck);
        if (!t) { t = await translateSentence(sentence, { priority: true }); await db.cachePut(ck, t); }
        box.innerHTML = `<div class="tip"><small>Всё предложение</small>${esc(t.translation || '')}${t.note ? `<div style="margin-top:6px" class="small">${esc(t.note)}</div>` : ''}</div>`;
      } catch (e) { box.innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; btn.disabled = false; }
    });
  }

  // the meaning doesn't fit: other senses of the word, one or several to tick, or her own. They replace the meaning on this page and go in the box
  const same = (a, b) => a.phrase.toLowerCase() === b.phrase.toLowerCase();
  const chosenBefore = (page) => (page.words || []).filter((w) => w && w.picked); // a new breakdown of the page doesn't undo her choice
  async function pickMeaning(phrase, d, sentence, wid, word) {
    const at = active, here = () => active && at && active.si === at.si && active.ti === at.ti && !picking, page = pos;
    const back = async () => { const rec = await db.get('words', wid); if (here()) renderData(phrase, d, sentence, wid, !!rec, word); };
    const head = `<div class="sheet-head"><span class="label">Другие значения</span><button class="icon-btn close" id="xs" aria-label="Назад к разбору">${I.close}</button></div><div class="om-head"><span class="phrase" lang="en">${esc(d.lemma || phrase)}</span>`;
    sheetIn.innerHTML = head + `</div><div class="loading"><div class="spin" aria-hidden="true"></div><span id="lt">Ищем другие значения…</span></div>`;
    $('#xs').addEventListener('click', back);
    const ck = 'om|' + String(d.lemma || phrase).toLowerCase() + '|' + sentence;
    let list = await db.cacheGet(ck);
    try {
      if (!list) {
        list = await otherMeanings({ word: phrase, lemma: d.lemma, sentence, meaning: d.meaning, book: b.title, context: pageCtx(page) }, { priority: true, onWait: (sec) => { const l = $('#lt'); if (l && here()) l.textContent = `Лимит ${aiName()}: ждём ${sec} сек…`; } });
        if (!list.length) throw new GeminiError('Нейросеть не нашла других значений. Попробуй ещё раз.', 'empty');
        await db.cachePut(ck, list);
      }
    } catch (e) {
      if (!here()) return;
      sheetIn.innerHTML = head + `</div><div class="err">${esc(errMsg(e))}</div><button class="btn block" id="again">Попробовать ещё раз</button>`;
      $('#xs').addEventListener('click', back); $('#again').addEventListener('click', () => pickMeaning(phrase, d, sentence, wid, word));
      return;
    }
    const old = await db.get('words', wid);
    if (!here()) return;
    const was = d.picked || [], items = was.filter((m) => !list.some((x) => x.m === m)).map((m) => ({ m, ex: '' })).concat(list), on = new Set(was);
    sheetIn.innerHTML = head + `<span class="small muted">отметь одно или несколько</span></div>
      <div class="om-list" role="group" aria-label="Значения">${items.map((x, i) => `<button type="button" class="om-item" data-i="${i}" aria-pressed="${on.has(x.m)}"><span class="ck" aria-hidden="true">${I.check}</span><span class="grow"><b>${esc(x.m)}</b>${x.ex ? `<i lang="en">${esc(x.ex)}</i>` : ''}</span></button>`).join('')}
        <input id="omy" aria-label="Свой вариант" placeholder="Свой вариант" autocomplete="off" maxlength="80"></div>
      <button class="btn dark block" id="oms">${old ? 'Сохранить' : I.plus + 'В коробку'}</button>`;
    const own = () => $('#omy').value.trim(), ready = () => { $('#oms').disabled = !on.size && !own(); };
    ready(); $('#xs').addEventListener('click', back); $('#omy').addEventListener('input', ready);
    $$('.om-item').forEach((el) => el.addEventListener('click', () => { const m = items[+el.dataset.i].m; if (on.has(m)) on.delete(m); else on.add(m); el.setAttribute('aria-pressed', String(on.has(m))); ready(); }));
    $('#oms').addEventListener('click', async () => {
      const picked = items.map((x) => x.m).filter((m) => on.has(m)); if (own() && !picked.includes(own())) picked.push(own());
      const nd = Object.assign({}, d, { phrase: d.phrase || phrase, meaning: picked.join('; '), picked, literal: '', dict: undefined });
      $('#oms').disabled = true;
      const fresh = (await db.get('slices', s.id)) || s, pages = fresh.pages.slice();
      pages[page] = Object.assign({}, pages[page], { words: (pages[page].words || []).filter((w) => w && !same(w, nd)).concat([nd]) });
      s = await db.put('slices', Object.assign({}, fresh, { pages }));
      const bw = boxWord(word, d), verb = bw !== word.toLowerCase();
      const rec = await db.put('words', Object.assign({ id: wid, bookId: id, sliceN: n, word: verb ? bw : word, form: verb ? (/\s/.test(bw) ? phrase : word) : '', phrase: verb ? bw : phrase, kind: d.kind || 'слово', lemma: d.lemma || '', sentence, level: 0, due: Date.now(), createdAt: Date.now() }, old || {}, { meaning: nd.meaning, formMeaning: '', data: nd }));
      words = words.filter((w) => w.id !== wid).concat([rec]); paintSeen();
      toast(old ? 'Значение сохранено' : 'Положили в коробку' + (verb ? ': ' + bw : ''));
      if (here()) renderData(phrase, nd, sentence, wid, true, word);
    });
  }

  // a set expression the AI missed: the reader marks its words herself
  let picking = null;
  function pickPhrase(si, ti) {
    picking = { si, set: new Set([ti]) };
    $('.reader').classList.add('picking');
    drawPick();
  }
  function stopPick() { picking = null; $('.reader').classList.remove('picking'); $$('.w.dim').forEach((e) => e.classList.remove('dim')); }
  function drawPick() {
    const { si, set } = picking, idx = [...set].sort((x, y) => x - y);
    highlight(si, idx);
    $$('#page .w').forEach((e) => e.classList.toggle('dim', +e.dataset.s !== si));
    const text = idx.map((t) => sentences[si].toks[t]).join(' ');
    sheetIn.innerHTML = `<div class="sheet-head"><span class="label">Выражение</span><button class="icon-btn close" id="xs" aria-label="Отменить">${I.close}</button></div>
      <div class="phrase" lang="en">${esc(text)}</div>
      <p class="note" style="margin:0">Нажимай на слова этого предложения, чтобы добавить или убрать</p>
      <button class="btn dark block" id="pk"${idx.length < 2 ? ' disabled' : ''}>Разобрать вместе · 1 запрос</button>
      <button class="btn ghost block" id="pc">Отмена</button>`;
    const cancel = () => { const { si: a1 } = picking; const first = idx[0]; stopPick(); open(a1, first); };
    $('#xs').addEventListener('click', cancel); $('#pc').addEventListener('click', cancel);
    $('#pk').addEventListener('click', async () => {
      if (idx.length < 2) return;
      const sentence = sentences[si].text, page = pos;
      const want = wordsOf(text).join(' ');
      if ((s.pages[page].words || []).some((w) => w && wordsOf(w.phrase).join(' ') === want)) { stopPick(); return open(si, idx[0]); }
      sheetIn.innerHTML = `<div class="sheet-head"><span class="label">Выражение</span></div><div class="phrase" lang="en">${esc(text)}</div><div class="loading"><div class="spin" aria-hidden="true"></div><span id="lt">Разбираем выражение…</span></div>`;
      try {
        const d = await explain({ word: text, phrase: text, sentence, book: b.title, whole: true, context: pageCtx(page) }, { priority: true, onWait: (sec) => { const l = $('#lt'); if (l) l.textContent = `Лимит ${aiName()}: ждём ${sec} сек…`; } });
        const item = Object.assign({}, d, { phrase: text, kind: d && d.kind === 'выражение' ? 'выражение' : 'идиома', mine: true });
        const fresh = (await db.get('slices', s.id)) || s;
        const pages = fresh.pages.slice();
        pages[page] = Object.assign({}, pages[page], { words: (pages[page].words || []).filter((w) => !(w && w.phrase === text)).concat([item]) });
        s = await db.put('slices', Object.assign({}, fresh, { pages }));
        stopPick(); open(si, idx[0]);
      } catch (e) {
        sheetIn.innerHTML = `<div class="sheet-head"><span class="label">Выражение</span><button class="icon-btn close" id="xs" aria-label="Закрыть">${I.close}</button></div><div class="phrase">${esc(text)}</div><div class="err">${esc(errMsg(e))}</div><button class="btn block" id="again">Попробовать ещё раз</button>`;
        $('#xs').addEventListener('click', () => { stopPick(); closeSheet(); }); $('#again').addEventListener('click', drawPick);
      }
    });
  }
  let penAt = 0; // a pencil tap is handled by the lasso code; the click Safari may still send is ignored
  const tapWord = (w) => {
    if (picking) {
      const si = +w.dataset.s, ti = +w.dataset.t;
      if (si !== picking.si) return;
      if (picking.set.has(ti)) { if (picking.set.size > 1) picking.set.delete(ti); } else picking.set.add(ti);
      return drawPick();
    }
    open(+w.dataset.s, +w.dataset.t);
  };
  $('#page').addEventListener('click', (e) => {
    const w = e.target.closest('.w'); if (!w || Date.now() - penAt < 500) return;
    tapWord(w);
  });

  // Apple Pencil: circle words (or strike through them) to pick a word or a whole expression; a finger still taps and scrolls
  $$('svg.ink').forEach((x) => x.remove());
  const ink = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ink.setAttribute('class', 'ink'); ink.setAttribute('aria-hidden', 'true');
  ink.innerHTML = '<path/>';
  document.body.appendChild(ink);
  addEventListener('hashchange', () => ink.remove(), { once: true });
  const inkPath = ink.firstChild;
  let pen = null;
  const isStylus = (e) => [...e.touches].some((t) => t.touchType === 'stylus');
  // stop Safari from scrolling or selecting text while the pencil draws
  $('#page').addEventListener('touchstart', (e) => { if (isStylus(e)) { e.preventDefault(); } }, { passive: false });
  $('#page').addEventListener('touchmove', (e) => { if (pen && isStylus(e)) e.preventDefault(); }, { passive: false });
  const drawInk = () => { inkPath.setAttribute('d', pen.pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('')); };
  $('#page').addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'pen') return;
    e.preventDefault();
    pen = { id: e.pointerId, pts: [[e.clientX, e.clientY]] };
    try { $('#page').setPointerCapture(e.pointerId); } catch {}
    ink.classList.remove('fade'); drawInk();
  });
  $('#page').addEventListener('pointermove', (e) => {
    if (!pen || e.pointerId !== pen.id) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    (evs.length ? evs : [e]).forEach((p) => pen.pts.push([p.clientX, p.clientY]));
    drawInk();
  });
  const inside = (x, y, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const endPen = (e) => {
    if (!pen || e.pointerId !== pen.id) return;
    const pts = pen.pts; pen = null; penAt = Date.now();
    ink.classList.add('fade');
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys);
    if (bw < 10 && bh < 10) { // a tap with the pencil
      const el = document.elementFromPoint(pts[0][0], pts[0][1]), w = el && el.closest('#page .w');
      if (w) tapWord(w);
      return;
    }
    const [sx, sy] = pts[0], [ex, ey] = pts[pts.length - 1];
    const loop = Math.hypot(ex - sx, ey - sy) < Math.max(bw, bh) * 0.4; // a circle; otherwise a line through the words
    const hits = $$('#page .w').filter((w) => {
      const r = w.getBoundingClientRect(); if (!r.width) return false;
      if (loop) return inside(r.left + r.width / 2, r.top + r.height / 2, pts);
      return pts.some(([x, y]) => x >= r.left - 2 && x <= r.right + 2 && y >= r.top && y <= r.bottom);
    });
    if (!hits.length) return;
    // one sentence at a time: the one with the most words picked
    const by = new Map();
    hits.forEach((w) => { const si = +w.dataset.s; if (!by.has(si)) by.set(si, []); by.get(si).push(+w.dataset.t); });
    const [si, tis] = [...by.entries()].sort((a, b) => b[1].length - a[1].length)[0];
    if (by.size > 1) toast('Взяли слова из одного предложения');
    if (tis.length === 1) { if (picking) stopPick(); return open(si, tis[0]); }
    picking = { si, set: new Set(tis) };
    $('.reader').classList.add('picking');
    drawPick();
  };
  $('#page').addEventListener('pointerup', endPen);
  $('#page').addEventListener('pointercancel', (e) => { if (pen && e.pointerId === pen.id) { pen = null; ink.classList.add('fade'); } });
  $('#aa').addEventListener('click', () => { fs = fs >= 23 ? 17 : fs + 2; try { localStorage.setItem('readknead.fs', fs); } catch {} const keep = $('#page .w'); $('#page').style.setProperty('--fs', fs + 'px'); layout(); });
  // swipe left/right to turn, re-split the page when the screen turns
  let tx = null, ty = 0;
  $('#pbox').addEventListener('touchstart', (e) => { if (isStylus(e)) { tx = null; return; } tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  $('#pbox').addEventListener('touchend', (e) => { if (tx === null || !paged()) return; const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1); });
  const relayout = () => { if (alive) layout(); };
  addEventListener('resize', relayout);
  if (document.fonts) document.fonts.ready.then(relayout);
  document.onkeydown = (e) => { if (e.key === 'Escape') closeSheet(); };
  addEventListener('hashchange', () => { alive = false; if (reading === here) reading = null; }, { once: true });
  drawPage(); markReady(); syncBar(); prefetch();
}

/* word box */
const KINDS = [['all', 'Все'], ['cool', 'Прикольные'], ['сленг', 'Сленг'], ['идиома', 'Идиомы'], ['глагол', 'Глаголы'], ['learned', 'Выученные']];
// choosing a book for the box filter: a list that stays usable with hundreds of books
function bookPicker(anchor, { books, all, bookIds, current }, pick) {
  const count = new Map(); all.forEach((w) => count.set(w.bookId, (count.get(w.bookId) || 0) + 1));
  const byId = new Map(books.map((b) => [b.id, b]));
  const recent = bookIds.slice(0, 3), rest = bookIds.slice(3).sort((x, y) => (byId.get(x).title || '').localeCompare(byId.get(y).title || '', 'en'));
  const n = (k) => `${k} ${plural(k, 'слово', 'слова', 'слов')}`;
  const row = (id) => { const b = byId.get(id); return `<button class="bp-item" data-id="${id}" aria-pressed="${current === id}"><span class="bp-cov" style="background:${b.cover ? `url(${esc(b.cover)}) center/cover` : 'var(--rasp)'}"></span><span class="bp-t"><b>${esc(b.title)}</b><small>${n(count.get(id) || 0)}</small></span>${current === id ? I.check : ''}</button>`; };
  const o = document.createElement('div'); o.className = 'overlay bp-ov';
  o.innerHTML = `<div class="dialog bp" role="dialog" aria-modal="true" aria-label="Выбор книги">
    ${bookIds.length > 6 ? `<input class="bp-search" type="search" placeholder="Найти книгу" aria-label="Найти книгу">` : ''}
    <div class="bp-list">
      <button class="bp-item" data-id="all" aria-pressed="${current === 'all'}"><span class="bp-cov all"></span><span class="bp-t"><b>Все книги</b><small>${n(all.length)}</small></span>${current === 'all' ? I.check : ''}</button>
      ${rest.length ? `<p class="bp-h">Недавние</p>` : ''}${recent.map(row).join('')}
      ${rest.length ? `<p class="bp-h">Все по алфавиту</p>${rest.map(row).join('')}` : ''}
    </div></div>`;
  document.body.appendChild(o);
  // iPad: a small window under the chip; phone: a sheet from the bottom
  if (innerWidth >= 700) { const r = anchor.getBoundingClientRect(), d = $('.bp', o); d.style.position = 'absolute'; d.style.left = Math.min(r.left, innerWidth - 380) + 'px'; d.style.top = (r.bottom + 8) + 'px'; o.classList.add('pop'); }
  const close = () => o.remove();
  o.addEventListener('click', (e) => { const it = e.target.closest('.bp-item'); if (it) { close(); pick(it.dataset.id); } else if (e.target === o) close(); });
  const sr = $('.bp-search', o);
  if (sr) sr.addEventListener('input', () => { const q = sr.value.trim().toLowerCase(); $$('.bp-item', o).forEach((it) => { it.hidden = !!q && it.dataset.id !== 'all' && !(byId.get(it.dataset.id).title || '').toLowerCase().includes(q); }); $$('.bp-h', o).forEach((h) => { h.hidden = !!q; }); });
}
async function wordsScreen(only) {
  await migrateVerbs();
  const [all, books] = await Promise.all([db.all('words'), db.all('books')]);
  const titles = new Map(books.map((b) => [b.id, b.title]));
  // books that have words in the box, newest first
  const bookIds = books.filter((b) => all.some((w) => w.bookId === b.id)).sort((x, y) => (y.lastOpenedAt || y.createdAt) - (x.lastOpenedAt || x.createdAt)).map((b) => b.id);
  let kind = 'all', book = only && titles.has(only) ? only : 'all', chosen = null;
  const from = book !== 'all' ? book : ''; // came from a book card: a way back to it
  const draw = () => {
    const keepX = $('.frow') ? $('.frow').scrollLeft : 0; // the chip row stays where it was scrolled to
    const due = all.filter((w) => !w.learned && (w.due || 0) <= Date.now() && (book === 'all' || w.bookId === book) && kindMatch(w, kind)).length;
    const nLearned = all.filter((w) => w.learned).length;
    const list = all.filter((w) => kindMatch(w, kind) && (book === 'all' || w.bookId === book)).sort((a, b) => b.createdAt - a.createdAt);
    const revHref = '#/review' + (kind !== 'all' ? `/${book}/${encodeURIComponent(kind)}` : book === 'all' ? '' : '/' + book);
    app.innerHTML = `<div class="screen">
      <header class="band" style="padding:calc(18px + var(--safe-t)) 20px 16px"><div class="wrap stack" style="padding:0;gap:12px">
        ${from ? `<a class="back-link" href="#/book/${from}" aria-label="Назад к книге">${I.back}<span>${esc(titles.get(from))}</span></a>` : ''}
        <div class="row" style="justify-content:space-between;align-items:baseline"><h1 style="margin:0;font:400 30px/1.05 var(--display);white-space:nowrap">Коробка слов</h1><span class="box-count">${all.length} ${plural(all.length, 'слово', 'слова', 'слов')}${nLearned ? `<br>${nLearned} выучено` : ''}</span></div>
        <div class="boxart" id="boxart"></div></div></header>
      <div class="scallop" aria-hidden="true"></div>
      <main class="wrap stack" style="padding-top:8px">
        <div class="frow" role="toolbar" aria-label="Фильтры">${bookIds.length > 1 ? `<button class="chip bookchip" id="bookpick" aria-haspopup="dialog">${esc(book === 'all' ? 'Все книги' : titles.get(book))}<span aria-hidden="true">▾</span></button>` : ''}${KINDS.map(([k, l]) => `<button class="chip" data-k="${k}" aria-pressed="${kind === k}">${l}</button>`).join('')}</div>
        ${kind === 'cool' && list.length ? (chosen ? `<div class="pick-top"><span>Выбрано ${chosen.size} из ${list.length}</span><button class="linkish" id="pickall">${chosen.size === list.length ? 'Снять все' : 'Выбрать все'}</button></div>` : `<button class="btn ghost block" id="shareset">${I.share}Выбрать и поделиться</button>`) : ''}
        ${all.length && kind !== 'learned' ? ` <a class="btn block big" href="${revHref}" ${due ? '' : 'aria-disabled="true" style="opacity:.5;pointer-events:none"'}>${due ? `Повторить ${due} ${plural(due, 'слово', 'слова', 'слов')}` : 'Всё повторено — загляни завтра'}</a>` : ''}
        <div class="stack" style="gap:10px">${list.length ? list.map((w) => `<button class="word-card${chosen && chosen.has(w.id) ? ' on' : ''}" data-id="${w.id}"${chosen ? ` aria-pressed="${chosen.has(w.id)}"` : ''}>${chosen ? `<span class="ck" aria-hidden="true">${chosen.has(w.id) ? I.check : ''}</span>` : ''}${candySVG(hashStr(w.word || w.phrase), 36)}<div class="grow stack" style="gap:3px"><div class="row" style="justify-content:space-between;align-items:baseline;gap:4px 8px;flex-wrap:wrap"><span class="ph" lang="en">${esc(w.word || w.phrase)}${w.cool ? `<span class="cool-mark" title="Прикольное">${I.cherry}</span>` : ''}${w.learned ? `<span class="learned-mark" title="Выучено">${I.check}</span>` : ''}</span><span class="tag">${esc(w.kind || 'слово')}</span></div>${w.form ? `<span class="small muted">в книге: <i lang="en" style="font-family:var(--book)">${esc(w.form)}</i>${w.formMeaning ? ' — ' + esc(w.formMeaning) : ''}</span>` : ''}${!w.form && w.word && w.phrase && w.phrase.toLowerCase() !== w.word.toLowerCase() ? `<span class="small muted">в выражении <i lang="en" style="font-family:var(--book)">${esc(w.phrase)}</i></span>` : ''}<b style="font-size:15px">${esc(w.meaning)}</b><span class="ctx" lang="en">${esc(w.sentence)}</span>${books.length > 1 ? `<span class="small muted">${esc(titles.get(w.bookId) || '')}</span>` : ''}</div></button>`).join('') : `<div class="card center muted">${all.length ? 'Здесь пока пусто.' : 'Коробка пустая. Нажми на незнакомое слово в книге, а потом «В коробку» — оно появится здесь.'}</div>`}</div>
        ${chosen ? `<div class="pickbar" role="toolbar"><button class="linkish" id="pickx">Отмена</button><button class="btn" id="pickgo"${chosen.size ? '' : ' disabled'}>${I.share}Поделиться${chosen.size ? ` (${chosen.size})` : ''}</button></div>` : ''}
      </main>${tabbar('words')}</div>`;
    drawBox();
    $$('[data-k]').forEach((c) => c.addEventListener('click', () => { kind = c.dataset.k; chosen = null; draw(); }));
    // pick some cool words and share just those
    const ss = $('#shareset'); if (ss) ss.addEventListener('click', () => { chosen = new Set(); draw(); });
    if (chosen) {
      $('#pickall').addEventListener('click', () => { chosen = chosen.size === list.length ? new Set() : new Set(list.map((w) => w.id)); draw(); });
      $('#pickx').addEventListener('click', () => { chosen = null; draw(); });
      $('#pickgo').addEventListener('click', () => { const sel = list.filter((w) => chosen.has(w.id)); if (sel.length) shareDialog(sel); });
      $$('.word-card').forEach((c) => c.addEventListener('click', () => { const id = c.dataset.id; if (chosen.has(id)) chosen.delete(id); else chosen.add(id); const y = scrollY; draw(); scrollTo(0, y); }));
    }
    const fr = $('.frow'); if (fr) { fr.scrollLeft = keepX; const on = $('.frow [aria-pressed="true"]'); if (on) { const r = on.getBoundingClientRect(), fb = fr.getBoundingClientRect(); if (r.right > fb.right || r.left < fb.left) on.scrollIntoView({ inline: 'nearest', block: 'nearest' }); } }
    const bp = $('#bookpick');
    if (bp) bp.addEventListener('click', () => bookPicker(bp, { books, all, bookIds, current: book }, (id) => { book = id; chosen = null; history.replaceState(null, '', book === 'all' ? '#/words' : '#/words/' + book); draw(); }));
    if (!chosen) $$('.word-card').forEach((c) => c.addEventListener('click', () => wordDialog(all.find((w) => w.id === c.dataset.id), async () => { all.splice(all.findIndex((w) => w.id === c.dataset.id), 1); draw(); }, (r2) => { all[all.findIndex((w) => w.id === r2.id)] = r2; draw(); })));
  };
  draw();
}
// candy box as wide as the screen: more columns of candies on a wider screen
let boxCols = 0;
function drawBox(force) {
  const el = document.getElementById('boxart'); if (!el) return;
  const w = Math.max(280, Math.round(el.getBoundingClientRect().width));
  const cols = Math.max(5, Math.round(w / 74));
  if (!force && cols === boxCols && el.firstChild) return;
  boxCols = cols; el.innerHTML = boxSVG(w, cols);
}
addEventListener('resize', () => { boxCols = 0; drawBox(); });
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// reading calendar: how many book pages were read on each day, and the days a slice was finished
function readingLog(slices) {
  const pages = new Map(), done = new Map();
  const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
  slices.forEach((s) => {
    const pr = s.pagesRead || {};
    if (Object.keys(pr).length) Object.values(pr).forEach((k) => add(pages, k, 1));
    else if (s.status === 'read' && s.readAt) add(pages, dayKey(s.readAt), (s.pages || []).length || 1);
    if (s.status === 'read' && s.readAt) add(done, dayKey(s.readAt), 1);
  });
  const today = new Date();
  let streak = 0; { const d = new Date(today); if (!pages.has(dayKey(d))) d.setDate(d.getDate() - 1); while (pages.has(dayKey(d))) { streak++; d.setDate(d.getDate() - 1); } }
  return { pages, done, streak, max: Math.max(1, ...pages.values()) };
}
// a day = a slice of cake: every page read adds a layer from the bottom, a finished slice gets a gold top
function calCell(k, day, p, f, max, now) {
  const n = p ? Math.max(1, Math.round((p / Math.max(max, 5)) * 5)) : 0;
  let lay = '';
  for (let i = 0; i < n; i++) lay += `<span class="${i % 2 ? 'l2' : 'l1'}"></span>`;
  if (f) lay += '<span class="cap"></span>';
  const tip = [p ? `${p} ${plural(p, 'страница', 'страницы', 'страниц')}` : '', f ? 'кусочек съеден' : ''].filter(Boolean).join(', ');
  return `<span class="cal-d${k === dayKey(now) ? ' today' : ''}${k > dayKey(now) ? ' future' : ''}"${tip ? ` title="${tip}" aria-label="${day}: ${tip}"` : ''}>${lay ? `<span class="lay" aria-hidden="true">${lay}</span>` : ''}<b>${day}</b></span>`;
}
// reading statistics by week, month and year, drawn as cake: every layer is a piece of reading
// (a book read on a day); thickness = pages; a gold top = a slice eaten that day
async function calendarDialog(b) {
  const [slices, words, books] = await Promise.all([b ? db.byBook('slices', b.id) : db.all('slices'), db.all('words'), db.all('books')]);
  const titles = new Map(books.map((x) => [x.id, x.title]));
  const myWords = b ? words.filter((w) => w.bookId === b.id) : words;
  // reading events: pages per (day, book), slices eaten per day, books finished per day
  const ev = new Map(), eaten = new Map(), finished = new Map();
  const addEv = (k, bid, n) => { const m = ev.get(k) || new Map(); m.set(bid, (m.get(bid) || 0) + n); ev.set(k, m); };
  slices.forEach((s) => {
    const pr = s.pagesRead || {};
    if (Object.keys(pr).length) Object.values(pr).forEach((k) => addEv(k, s.bookId, 1));
    else if (s.status === 'read' && s.readAt && !s.skipped) addEv(dayKey(s.readAt), s.bookId, (s.pages || []).length || 1);
    if (s.status === 'read' && s.readAt && !s.skipped) eaten.set(dayKey(s.readAt), (eaten.get(dayKey(s.readAt)) || 0) + 1);
  });
  // older reading has no page log: a day with an eaten slice or new words still gets a thin layer
  slices.forEach((s) => { if (s.status === 'read' && s.readAt && !s.skipped && !ev.has(dayKey(s.readAt))) addEv(dayKey(s.readAt), s.bookId, 0); });
  myWords.forEach((w) => { const k = dayKey(w.createdAt || 0); if (w.createdAt && !ev.has(k)) addEv(k, w.bookId, 0); });
  for (const bk of b ? [b] : books) {
    const ss = slices.filter((s) => s.bookId === bk.id);
    const count = bk.days || ss.length;
    if (count && ss.filter((s) => s.status === 'read').length >= count) {
      const last = Math.max(...ss.map((s) => s.readAt || 0)); if (last) finished.set(dayKey(last), (finished.get(dayKey(last)) || 0) + 1);
    }
  }
  const { streak } = readingLog(slices);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  let period = 'week', anchor = new Date(today), focus = null, picked = '';
  const o = document.createElement('div'); o.className = 'overlay';
  const pad = (n) => String(n).padStart(2, '0');
  const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // the days of the current period, and the same span before it (for "+N")
  const range = () => {
    const a = new Date(anchor);
    if (period === 'week') { const s = new Date(a); s.setDate(a.getDate() - ((a.getDay() + 6) % 7)); const e = new Date(s); e.setDate(s.getDate() + 6); return [s, e]; }
    if (period === 'month') return [new Date(a.getFullYear(), a.getMonth(), 1), new Date(a.getFullYear(), a.getMonth() + 1, 0)];
    return [new Date(a.getFullYear(), 0, 1), new Date(a.getFullYear(), 11, 31)];
  };
  const shift = (k) => { const a = new Date(anchor); if (period === 'week') a.setDate(a.getDate() + 7 * k); else if (period === 'month') a.setMonth(a.getMonth() + k, 1); else a.setFullYear(a.getFullYear() + k, 0, 1); return a; };
  const days = (s, e) => { const out = []; for (const d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) out.push(keyOf(d)); return out; };
  const sum = (ks) => {
    let pages = 0, slicesN = 0, read = 0, fin = 0; const perBook = new Map();
    ks.forEach((k) => { const m = ev.get(k); if (m) { read++; m.forEach((n, bid) => { pages += n; perBook.set(bid, (perBook.get(bid) || 0) + n); }); } slicesN += eaten.get(k) || 0; fin += finished.get(k) || 0; });
    const set = new Set(ks), added = myWords.filter((w) => set.has(dayKey(w.createdAt || 0))).length, learned = myWords.filter((w) => w.learned && set.has(dayKey(w.learned))).length;
    return { pages, slicesN, read, fin, added, learned, perBook };
  };
  const CAKE = ['st-l1', 'st-l2', 'st-l3']; // cream, pink, chocolate: the layers alternate, whatever the number of books
  // one cake slice: layers from a list of [bookId, pages], scaled to the tallest column
  // a layer is ~3 pages, so a long reading day is a tall striped slice, not one thick block
  const PER = 3, nLayers = (parts) => parts.reduce((s, [, n]) => s + Math.max(1, Math.round(n / PER)), 0);
  const slice = (parts, th, cap, label, key, cherry) => {
    let li = 0;
    const lay = parts.map(([bid, n]) => Array.from({ length: Math.max(1, Math.round(n / PER)) }, () => `<i class="${CAKE[li++ % 3]}${focus && focus !== bid ? ' dim' : ''}" style="height:${th}px"></i>`).join('')).join('');
    return `<button class="st-col${picked === key ? ' on' : ''}" data-day="${key}" aria-label="${esc(label)}">${cherry ? `<span class="st-cherry" aria-hidden="true">${I.cherry}</span>` : ''}<span class="st-sl">${lay}${parts.length && cap ? '<i class="st-cap"></i>' : ''}</span><span class="st-plate"></span><span class="st-lb">${label}</span></button>`;
  };
  const draw = () => {
    const [s, e] = range(), ks = days(s, e), cur = sum(ks);
    const [ps, pe] = (() => { const keep = anchor; anchor = shift(-1); const r = range(); anchor = keep; return r; })(), prev = sum(days(ps, pe));
    const label = period === 'week' ? `${s.getDate()} ${s.getMonth() !== e.getMonth() ? s.toLocaleDateString('ru', { month: 'short' }).replace('.', '') + ' ' : ''}– ${e.toLocaleDateString('ru', { day: 'numeric', month: 'long' })}` : period === 'month' ? s.toLocaleDateString('ru', { month: 'long', year: 'numeric' }) : String(s.getFullYear());
    // growth only: a drop is not shown, the stats shouldn't scold
    const nextOk = shift(1) <= today, than = { week: 'прошлой неделе', month: 'прошлому месяцу', year: 'прошлому году' }[period];
    const up = (x, p) => (p > 0 && x > p ? `<small class="up">+${x - p} к ${than}</small>` : '');
    const card = (n, t, extra = '') => `<div><b>${n}</b><span>${t}</span>${extra}</div>`;
    const stats = [
      card(cur.pages, plural(cur.pages, 'страница', 'страницы', 'страниц'), up(cur.pages, prev.pages)),
      card(cur.slicesN, plural(cur.slicesN, 'кусочек съеден', 'кусочка съедено', 'кусочков съедено')),
      card(cur.added, plural(cur.added, 'слово в коробку', 'слова в коробку', 'слов в коробку')),
      period === 'year' ? card(cur.fin, plural(cur.fin, 'книга дочитана', 'книги дочитаны', 'книг дочитано')) : card(cur.read, plural(cur.read, 'день с чтением', 'дня с чтением', 'дней с чтением'))
    ].join('');
    let chart = '';
    if (period === 'week') {
      const cols = ks.map((k) => [k, [...(ev.get(k) || new Map())]]);
      const th = Math.max(2, Math.min(9, Math.floor(110 / Math.max(1, ...cols.map(([, p]) => nLayers(p)))) - 2));
      chart = `<div class="st-row">${cols.map(([k, p], i) => slice(p, th, eaten.has(k), ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'][i], k, finished.has(k))).join('')}</div>`;
    } else if (period === 'month') {
      const y = s.getFullYear(), m = s.getMonth(), lead = (s.getDay() + 6) % 7, mx = Math.max(1, ...ks.map((k) => [...(ev.get(k) || new Map()).values()].reduce((a, n) => a + n, 0)));
      let cells = ''; for (let i = 0; i < lead; i++) cells += '<span></span>';
      ks.forEach((k, i) => { const p = [...(ev.get(k) || new Map()).values()].reduce((a, n) => a + n, 0); cells += calCell(k, i + 1, p, eaten.get(k) || 0, mx, new Date()); });
      chart = `<div class="cal-grid">${['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map((w) => `<span class="cal-w">${w}</span>`).join('')}${cells}</div>`;
    } else {
      const months = Array.from({ length: 12 }, (_, mi) => { const mk = days(new Date(s.getFullYear(), mi, 1), new Date(s.getFullYear(), mi + 1, 0)); const per = new Map(); mk.forEach((k) => (ev.get(k) || new Map()).forEach((n, bid) => per.set(bid, (per.get(bid) || 0) + n))); return [mk, [...per]]; });
      const th = Math.max(1, Math.min(9, Math.floor(110 / Math.max(1, ...months.map(([, p]) => nLayers(p)))) - 2));
      chart = `<div class="st-row year">${months.map(([mk, p], mi) => slice(p, th, mk.some((k) => eaten.has(k)), 'яфмамииасонд'[mi], 'm' + mi, mk.some((k) => finished.has(k)))).join('')}</div>`;
    }
    // what a tapped day (or month) held
    let tip = '';
    if (picked) {
      const ks2 = picked[0] === 'm' ? days(new Date(s.getFullYear(), +picked.slice(1), 1), new Date(s.getFullYear(), +picked.slice(1) + 1, 0)) : [picked], t = sum(ks2);
      const when = picked[0] === 'm' ? new Date(s.getFullYear(), +picked.slice(1), 1).toLocaleDateString('ru', { month: 'long' }) : shortDate(new Date(picked + 'T00:00'));
      tip = `<div class="st-tip">${when} · ${t.read ? `${t.pages ? `${t.pages} ${plural(t.pages, 'страница', 'страницы', 'страниц')}` : 'страницы не записаны'}${b ? '' : ' · ' + [...t.perBook.keys()].map((id) => esc(titles.get(id) || '')).join(', ')}` : 'без чтения'}${t.added ? ` · +${t.added} ${plural(t.added, 'слово', 'слова', 'слов')}` : ''}</div>`;
    }
    const byBook = !b ? [...cur.perBook].filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1]) : [];
    const top = byBook.length ? byBook[0][1] : 1;
    o.innerHTML = `<div class="dialog cal statsdlg" role="dialog" aria-modal="true" aria-labelledby="cal-t">
      <div class="row"><div class="grow"><h2 id="cal-t" style="margin:0">Календарь чтения</h2><div class="small muted">${b ? esc(b.title) : 'Все книги'}${streak ? ` · ${streak} ${plural(streak, 'день', 'дня', 'дней')} подряд` : ''}</div></div><button class="icon-btn" data-x aria-label="Закрыть">${I.close}</button></div>
      <div class="seg" role="tablist">${[['week', 'Неделя'], ['month', 'Месяц'], ['year', 'Год']].map(([k, t]) => `<button role="tab" data-p="${k}" aria-selected="${period === k}">${t}</button>`).join('')}</div>
      <div class="row cal-nav"><button class="icon-btn" id="cp" aria-label="Раньше">${I.left}</button><div class="grow center cal-m">${label}</div><button class="icon-btn" id="cn" ${nextOk ? '' : 'disabled'} aria-label="Позже">${I.next}</button></div>
      <div class="st-cards">${stats}</div>
      ${chart}${tip}
      ${byBook.length ? `<div class="st-books"><div class="small muted" style="font-weight:700">По книгам${focus ? ' · <button class="linkish" id="unfocus">показать все</button>' : ''}</div>${byBook.map(([id, n]) => `<button class="st-book${focus === id ? ' on' : ''}" data-book="${id}"><span class="t">${esc(titles.get(id) || '')}</span><span class="bar"><i style="width:${Math.round((n / top) * 100)}%"></i></span><span class="n">${n} стр.</span></button>`).join('')}</div>` : ''}
    </div>`;
    $$('[data-p]', o).forEach((x) => x.addEventListener('click', () => { period = x.dataset.p; anchor = new Date(today); picked = ''; draw(); }));
    $('#cp', o).addEventListener('click', () => { anchor = shift(-1); picked = ''; draw(); });
    $('#cn', o).addEventListener('click', () => { if (nextOk) { anchor = shift(1); picked = ''; draw(); } });
    $$('.st-col', o).forEach((x) => x.addEventListener('click', () => { picked = picked === x.dataset.day ? '' : x.dataset.day; draw(); }));
    $$('[data-book]', o).forEach((x) => x.addEventListener('click', () => { focus = focus === x.dataset.book ? null : x.dataset.book; draw(); }));
    const uf = $('#unfocus', o); if (uf) uf.addEventListener('click', () => { focus = null; draw(); });
  };
  o.addEventListener('click', (e) => { if (e.target === o || e.target.closest('[data-x]')) o.remove(); });
  draw(); document.body.appendChild(o);
}
// one-time hints
const tipSeen = (k) => { try { return localStorage.getItem('readknead.tip.' + k) === '1'; } catch { return true; } };
const markTip = (k) => { try { localStorage.setItem('readknead.tip.' + k, '1'); } catch {} };
// what goes in the box: a verb in its base form (went → go), a phrasal verb as one unit (gave up → give up), everything else as tapped
function boxWord(word, d) {
  const l = String((d && d.lemma) || '').trim().toLowerCase().replace(/^to\s+/, '').replace(/’/g, "'");
  // a set expression goes in the box whole, in its dictionary form (pull somebody's leg)
  if (d && /идиома|выражение|сленг/.test(d.kind || '') && /\s/.test(String(d.phrase || '').trim())) return (/\s/.test(l) ? l : String(d.phrase).trim().toLowerCase());
  return d && /глагол/.test(d.kind || '') && l && /^[a-z']+(?: [a-z']+){0,2}$/.test(l) ? l : String(word).toLowerCase();
}
// older boxes: turn verb forms into infinitives once
async function migrateVerbs() {
  const all = await db.all('words');
  for (const w of all) {
    if (w.form || !w.data) continue;
    const bw = boxWord(w.word || '', w.data);
    if (bw === String(w.word || '').toLowerCase()) continue;
    const nid = w.bookId + ':' + hashStr(bw).toString(36);
    if (!(await db.get('words', nid))) await db.put('words', Object.assign({}, w, { id: nid, word: bw, phrase: bw, form: w.word, formMeaning: w.meaning || '', meaning: w.data.lemma_ru || w.meaning }));
    await db.remove('words', w.id, w.bookId);
  }
}
// share one word or a set: as a picture card or as text
function shareDialog(target) {
  const many = Array.isArray(target), list = many ? target : [target];
  const o = document.createElement('div'); o.className = 'overlay';
  o.innerHTML = `<div class="dialog stack" role="dialog" aria-modal="true" aria-labelledby="sh-t">
    <div class="row"><h2 class="grow" id="sh-t" style="margin:0">${many ? `Поделиться подборкой · ${list.length}` : 'Поделиться словом'}</h2><button class="icon-btn" data-x aria-label="Закрыть">${I.close}</button></div>
    <p class="small muted" style="margin:0">${many && list.length > 9 ? 'На картинку поместятся первые 9 слов, текстом уйдут все.' : 'Картинка — для мессенджеров и сторис, текст — обычным сообщением.'}</p>
    <button class="btn block" data-img>${I.share}Картинкой</button>
    <button class="btn ghost block" data-txt>Текстом</button></div>`;
  o.addEventListener('click', async (e) => {
    if (e.target === o || e.target.closest('[data-x]')) return o.remove();
    const img = e.target.closest('[data-img]'), txt = e.target.closest('[data-txt]');
    if (!img && !txt) return;
    (img || txt).disabled = true;
    try {
      const res = img ? await shareImage(await (many ? setCard(list) : wordCard(list[0])), many ? 'readknead-podborka.png' : `readknead-${(list[0].word || 'slovo').replace(/[^\wáéíóúñü-]/gi, '')}.png`)
                      : await shareText(many ? setText(list) : wordText(list[0]));
      if (res === 'saved') toast('Картинка сохранена'); else if (res === 'copied') toast('Текст скопирован'); else if (res === 'fail') toast('Не получилось поделиться');
      if (res !== 'cancel') o.remove();
    } catch (err) { toast('Не получилось: ' + (err.message || err)); }
    (img || txt).disabled = false;
  });
  document.body.appendChild(o);
}
function wordDialog(w, onDelete, onChange) {
  const d = w.data || {};
  const o = document.createElement('div'); o.className = 'overlay';
  o.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="wd-t" style="max-height:85vh;overflow:auto">
    <div class="row"><div class="grow phrase" id="wd-t" lang="en">${esc(w.word || w.phrase)}</div><button class="icon-btn" data-x aria-label="Закрыть">${I.close}</button></div>
    ${d.lemma && !w.form ? `<div class="lemma">${esc(w.kind)} · от <b lang="en">${esc(d.lemma)}</b>${d.lemma_ru ? ' — ' + esc(d.lemma_ru) : ''}</div>` : ''}
    <div class="meaning"><small>Значит</small><div>${esc(w.meaning)}</div></div>
    ${w.form ? `<div class="tip"><small>Форма в книге</small><b lang="en">${esc(w.form)}</b>${w.formMeaning ? ' — ' + esc(w.formMeaning) : ''}</div>` : ''}
    ${d.literal ? `<div class="tip"><small>Буквально</small>${esc(d.literal)}</div>` : ''}
    ${(d.parts || []).length || d.grammar ? `<div class="layers-tbl">${(d.parts || []).map((p) => `<div><b lang="en">${esc(p.text)}</b><span>${esc(p.note || '')}</span></div>`).join('')}${d.grammar ? `<div class="note">${esc(d.grammar)}</div>` : ''}</div>` : ''}
    <div class="tip"><small>В книге</small><span lang="en" style="font-family:var(--book);font-style:italic">${esc(w.sentence)}</span></div>
    <div class="grid2"><button class="btn ghost cool-btn" data-cool aria-pressed="${!!w.cool}">${I.cherry}${w.cool ? 'Прикольное ✓' : 'Прикольное'}</button><button class="btn ghost" data-share>${I.share}Поделиться</button></div>
    <button class="btn ghost block" data-learn>${w.learned ? 'Вернуть в повторение' : `${I.check}Я это знаю`}</button>
    <button class="btn ghost block" data-del>${I.trash}Убрать из коробки</button></div>`;
  o.addEventListener('click', async (e) => {
    if (e.target === o || e.target.closest('[data-x]')) o.remove();
    if (e.target.closest('[data-del]')) { await db.remove('words', w.id, w.bookId); o.remove(); toast('Убрано из коробки'); onDelete(); }
    if (e.target.closest('[data-share]')) shareDialog(w);
    const lb = e.target.closest('[data-learn]');
    if (lb) {
      w = await db.put('words', Object.assign({}, w, w.learned ? { learned: 0, level: 0, due: 0 } : { learned: Date.now() }));
      lb.innerHTML = w.learned ? 'Вернуть в повторение' : `${I.check}Я это знаю`;
      toast(w.learned ? 'Выучено — в повторение не попадёт' : 'Снова в повторении');
      if (onChange) onChange(w);
    }
    const cb = e.target.closest('[data-cool]');
    if (cb) {
      w = await db.put('words', Object.assign({}, w, { cool: !w.cool }));
      cb.setAttribute('aria-pressed', String(!!w.cool)); cb.innerHTML = I.cherry + (w.cool ? 'Прикольное ✓' : 'Прикольное');
      if (onChange) onChange(w);
    }
  });
  document.body.appendChild(o); $('[data-x]', o).focus();
}

const STEPS = [1, 3, 7, 14, 30, 60];
// the box filters: which words a filter chip keeps
const kindMatch = (w, kind) => !kind || kind === 'all' || (kind === 'learned' && !!w.learned) || (kind === 'cool' && w.cool) || w.kind === kind || (kind === 'идиома' && w.kind === 'выражение') || (kind === 'глагол' && w.kind === 'фразовый глагол');
async function review(only, kind) {
  if (only === 'all') only = '';
  kind = kind ? decodeURIComponent(kind) : 'all';
  const due = (await db.all('words')).filter((w) => !w.learned && (w.due || 0) <= Date.now() && (!only || w.bookId === only) && kindMatch(w, kind)).sort(() => Math.random() - .5).slice(0, 20);
  let i = 0, shown = false, good = 0;
  const draw = () => {
    if (i >= due.length) {
      app.innerHTML = `<div class="screen"><header class="top"><a class="icon-btn" href="#/words" aria-label="К коробке" style="color:var(--rasp-deep)">${I.back}</a><h1>Повторение</h1></header>
        <main class="wrap stack center"><div class="flash"><div class="phrase">Well done!</div><p style="margin:0">Повторено ${due.length} ${plural(due.length, 'слово', 'слова', 'слов')}, ${good} — с первого раза.</p></div><a class="btn block big" href="#/words">К коробке</a></main></div>`;
      return;
    }
    const w = due[i];
    const ctx = esc(w.sentence).replace(new RegExp(esc(w.word || w.phrase).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), (m) => `<b style="color:var(--rasp)">${m}</b>`);
    app.innerHTML = `<div class="screen"><header class="top"><a class="icon-btn" href="#/words" aria-label="Закончить" style="color:var(--rasp-deep)">${I.close}</a><h1>Повторение</h1><span class="sub">${i + 1} из ${due.length}</span></header>
      <main class="wrap stack">
        <div class="flash"><div class="phrase" lang="en">${esc(w.word || w.phrase)}</div><div class="ctx" lang="en" style="font-size:16px">${ctx}</div>
          ${shown ? `<div class="meaning" style="text-align:left"><small>Значит</small><div>${esc(w.meaning)}</div></div>${w.lemma ? `<div class="lemma">от <b lang="en">${esc(w.lemma)}</b></div>` : ''}` : ''}</div>
        ${shown ? `<div class="grid2"><button class="btn ghost big" id="no">Ещё не помню</button><button class="btn big" id="yes">Помню</button></div><button class="linkish" id="known" style="align-self:center">Уже знаю — больше не повторять</button>` : `<button class="btn block big dark" id="show">Показать перевод</button>`}
      </main></div>`;
    if (!shown) $('#show').addEventListener('click', () => { shown = true; draw(); });
    else {
      $('#no').addEventListener('click', async () => { await db.put('words', Object.assign({}, w, { level: 0, learned: 0, due: Date.now() + 10 * 60e3 })); i++; shown = false; draw(); });
      $('#known').addEventListener('click', async () => { await db.put('words', Object.assign({}, w, { learned: Date.now() })); good++; i++; shown = false; toast('Выучено — слово остаётся в коробке'); draw(); });
      $('#yes').addEventListener('click', async () => { const lv = Math.min((w.level || 0) + 1, STEPS.length); await db.put('words', Object.assign({}, w, { level: lv, learned: lv >= 6 ? Date.now() : 0, due: Date.now() + STEPS[lv - 1] * 864e5 })); good++; i++; shown = false; draw(); });
    }
  };
  draw();
}

const syncText = () => {
  const s = sync.state;
  if (s.status === 'syncing') return 'Синхронизируем…';
  if (s.status === 'error') return `Ошибка: ${s.error}. Попробуем ещё раз сами, или нажми кнопку.`;
  if (s.status === 'needs-tap') return 'Нужно войти в Google: нажми «Синхронизировать».';
  return (s.auto ? 'Всё сохраняется само. ' : '') + (s.lastSync ? 'Последняя синхронизация: ' + new Date(s.lastSync).toLocaleString('ru') : '');
};
// the file with everything: besides the records, the texts of EPUB books and the photos of pages that aren't recognised yet
// (the other photos stay out: they are big, and their text is already in the records)
async function exportFile() {
  const out = await db.snapshot(); out.texts = {}; out.photos = {};
  for (const b of out.books) if (b && !b.deleted && b.source === 'epub') { const t = await epubText(b).catch(() => null); if (t && t.pages) out.texts[b.id] = t.pages; }
  for (const p of out.slices.filter((s) => s && !s.deleted).flatMap((s) => s.pages || [])) {
    const key = p && (p.photo || (p.photoDrive && 'd:' + p.photoDrive));
    if (!key || p.empty || (p.paragraphs || []).length) continue;
    const ph = await db.get('photos', key), blob = (ph && ph.blob) || (p.photoDrive ? await sync.downloadPhoto(p.photoDrive).catch(() => null) : null);
    if (blob) out.photos[key] = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = () => r(''); fr.readAsDataURL(blob); });
  }
  return new Blob([JSON.stringify(out)], { type: 'application/json' });
}
async function settingsScreen() {
  const key = settings.key, s = sync.state;
  const syncBlock = sync.available() ? `<section class="card stack">
      <h2>Синхронизация</h2>
      <p class="muted" style="margin:0">Войди через Google, и книги со словами будут одинаковыми на телефоне и iPad. Данные лежат в скрытой папке приложения в твоём Google Drive — у автора Read&amp;Knead их нет.</p>
      ${s.enabled ? `<div class="small" id="syncst" role="status">${esc(syncText())}</div>
        <div class="grid2"><button class="btn" id="sn">${I.cloud}Синхронизировать</button><button class="btn ghost" id="so">Выйти</button></div>`
      : `<button class="btn block" id="si">${I.cloud}Войти через Google</button>`}
    </section>` : '';
  app.innerHTML = `<div class="screen">
    <header class="band" style="padding:calc(18px + var(--safe-t)) 20px 16px"><div class="wrap" style="padding:0"><h1 style="margin:0;font:400 30px/1.05 var(--display)">Настройки</h1></div></header>
    <div class="scallop" aria-hidden="true"></div>
    <main class="wrap stack" style="padding-top:16px">
      <section class="card stack">
        <h2>Как тебя зовут</h2>
        <input id="myname" autocomplete="given-name" placeholder="Имя для приветствия" value="${esc(myName())}" aria-label="Имя">
        <p class="small muted" style="margin:0">Для «Добрый вечер, …» на полке. ${sync.available() ? 'Если войти через Google, имя подставится само.' : ''}</p>
      </section>
      <section class="card stack">
        <h2>Нейросеть</h2>
        <div class="set-row"><div class="grow"><div class="label">${aiName()}${PROVIDERS[settings.provider].free ? ' · бесплатно' : ' · платно'}</div><div class="small muted">Ключ ${key ? '•••• ' + esc(key.slice(-4)) : 'не подключён'}</div></div><a class="btn ghost" href="#/key">Сменить</a></div>
        <div class="set-row"><div class="grow"><div class="label">Модель</div><div class="small muted">${esc((settings.model || 'выберется сама').replace('models/', ''))}</div></div><button class="btn ghost" id="rm">Обновить</button></div>
      ${settings.provider === 'gemini' ? `<div class="stack" style="gap:8px;padding-top:4px">
          <div class="label">Если лимит Gemini закончится</div>
          <div class="small muted">Приложение само переключится на запасную платную нейросеть, а на следующий день вернётся к бесплатной.</div>
          <div class="chips" role="radiogroup" aria-label="Запасная нейросеть">${['', 'openai', 'anthropic'].map((k) => `<button type="button" class="chip" role="radio" aria-checked="${settings.backup === k}" data-bk="${k}">${k ? PROVIDERS[k].name : 'Нет'}</button>`).join('')}</div>
          <form id="bkf" class="stack" hidden autocomplete="off"><p class="small muted" id="bkinfo" style="margin:0"></p><ol class="steps" id="bksteps"></ol><div class="field"><label class="label" for="bkey" id="bkl">Ключ</label><input id="bkey" autocapitalize="off" spellcheck="false" required></div><div id="bkerr" class="err" hidden></div><button class="btn block" id="bkgo">Проверить ключ</button></form>
        </div>` : ''}
      </section>
      ${syncBlock}
      <section class="card stack">
        <h2>Мои данные</h2>
        <p class="muted" style="margin:0">Всё хранится на этом устройстве. Можно сохранить файл и перенести на другое устройство.</p>
        <div class="grid2"><button class="btn ghost" id="ex">Сохранить файл</button><label class="btn ghost">Загрузить файл<input type="file" accept="application/json,.json" class="sr" id="im"></label></div>
        <button class="btn ghost block" id="wipe" style="border-color:var(--choc);color:var(--choc)">${I.trash}Удалить все данные</button>
      </section>
      <p class="small muted center" style="margin:0 0 8px">Read&amp;Knead · фото страниц и разбор хранятся на этом устройстве и, если вошла через Google, в твоём Google Drive · <a href="privacy.html">Конфиденциальность</a></p>
    </main>${tabbar('settings')}</div>`;
  let bkWant = '';
  app.querySelectorAll('[data-bk]').forEach((c) => c.addEventListener('click', () => {
    const k = c.dataset.bk;
    if (!k || settings.keyFor(k)) { settings.backup = k; toast(k ? `Запасная: ${PROVIDERS[k].name}` : 'Без запасной нейросети'); settingsScreen(); return; }
    bkWant = k; $('#bkf').hidden = false;
    app.querySelectorAll('[data-bk]').forEach((x) => x.setAttribute('aria-checked', String(x === c)));
    $('#bkinfo').textContent = `Платно: ${PROVIDERS[k].company} списывает деньги с твоего баланса, только когда кончился бесплатный лимит Gemini. Нужен ключ API — это не то же самое, что подписка.`;
    $('#bksteps').innerHTML = KEY_STEPS[k] + '<li><div>Вставь ключ сюда:</div></li>'; $('#bkl').textContent = `Ключ ${PROVIDERS[k].name}`; $('#bkey').placeholder = PROVIDERS[k].keyHint; requestAnimationFrame(() => $('#bkf').scrollIntoView({ block: 'end', behavior: 'smooth' }));
  }));
  const bkf = $('#bkf');
  if (bkf) bkf.addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = $('#bkey').value.trim(), er = $('#bkerr'), btn = $('#bkgo'); er.hidden = true;
    btn.disabled = true; btn.textContent = 'Проверяю…';
    try { const m = await pickModel(key, bkWant); settings.setFor(bkWant, key, m); settings.backup = bkWant; toast(`Запасная: ${PROVIDERS[bkWant].name}`); settingsScreen(); }
    catch (err) { er.textContent = errMsg(err); er.hidden = false; btn.disabled = false; btn.textContent = 'Проверить ключ'; }
  });
  $('#myname').addEventListener('change', (e) => { const v = e.target.value.trim(); localStorage.setItem('readknead.name', v); localStorage.setItem('readknead.nameSet', '1'); toast(v ? 'Привет, ' + v + '!' : 'Имя убрано'); });
  $('#rm').addEventListener('click', async () => { try { settings.model = await pickModel(settings.key); toast('Модель: ' + settings.model.replace('models/', '')); settingsScreen(); } catch (e) { toast(errMsg(e)); } });
  $('#ex').addEventListener('click', async () => {
    const bt = $('#ex'); bt.disabled = true;
    let blob; try { blob = await exportFile(); } finally { bt.disabled = false; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `readknead-${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  $('#im').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    
    try { await db.merge(JSON.parse(await f.text())); toast('Данные загружены'); } catch (err) { toast(err.message || 'Не получилось прочитать файл'); }
    e.target.value = ''; // the same file may be chosen again
  });
  $('#wipe').addEventListener('click', async () => {
    if (await confirmBox('Удалить всё?', `Книги, страницы и коробка слов удалятся с этого устройства. Ключ нейросети останется.${sync.state.enabled ? ' Копия в Google Drive сохранится, а это устройство выйдет из Google.' : ''}`, 'Удалить всё')) { if (sync.state.enabled) await sync.disconnect(); await db.wipe(); toast('Данные удалены'); go('#/'); }
  });
  const bind = (id, fn) => { const el = $('#' + id); if (el) el.addEventListener('click', async () => { el.disabled = true; try { await fn(); } catch (e) { toast(e.message); } settingsScreen(); }); };
  bind('si', () => sync.connect());
  bind('sn', () => (sync.state.status === 'needs-tap' ? sync.connect() : sync.syncNow()));
  bind('so', () => sync.disconnect());
}

/* ---------- router ---------- */
async function render() {
  sync.flush();
  document.querySelectorAll(".overlay").forEach((o) => o.remove());
  const h = location.hash.replace(/^#\/?/, '');
  const [a, b, c] = h.split('/');
  document.onkeydown = null;
  if (!settings.key && a !== 'settings') return welcome(false);
  try {
    if (!a) await shelf();
    else if (a === 'key') await welcome(true);
    else if (a === 'new') await newBook();
    else if (a === 'book' && b) await bookScreen(b);
    else if (a === 'upload' && b && c) await upload(b, c);
    else if (a === 'read' && b && c) await reader(b, c);
    else if (a === 'paper' && b && c) await paperScreen(b, c);
    else if (a === 'words') await wordsScreen(b);
    else if (a === 'review') await review(b, c);
    else if (a === 'settings') await settingsScreen();
    else go('#/');
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="screen"><main class="wrap stack" style="padding-top:60px"><h2>Что-то пошло не так</h2><p class="muted">${esc(e.message || e)}</p><a class="btn" href="#/">На полку</a></main></div>`;
  }
  if (a !== 'read') window.scrollTo(0, 0);
  bakeSoon();
}
addEventListener('hashchange', render);
migrateVerbs().catch(() => {});
recoverPhotos().then((k) => { if (k && /^#\/book\//.test(location.hash)) render(); }).catch(() => {});
// syncing goes on all the time: touch the screen only when there is something to show, and keep the place
async function refresh() { if ($('.overlay')) return; const y = scrollY; await render(); scrollTo(0, y); }
const onShelf = () => /^#?\/?$/.test(location.hash);
let helpWas = false;
sync.onState(() => {
  const el = $('#syncst'); if (el) el.textContent = syncText();
  const help = sync.needsHelp(); if (help !== helpWas) { helpWas = help; if (onShelf()) refresh(); }
});
sync.onData(() => { if (onShelf() || /^#\/book\//.test(location.hash)) refresh(); });
// the oven starts again when there is a reason to: Drive has answered, the internet is back, the app is on the screen
let pulledWas = false;
sync.onState(() => { if (sync.state.pulled !== pulledWas) { pulledWas = sync.state.pulled; bakeSoon(); } });
sync.onData(() => bakeSoon());
addEventListener('online', () => bakeSoon());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') bakeSoon(); });
onBake((pid, what) => { if (what === 'slice' && (onShelf() || /^#\/book\//.test(location.hash))) refresh(); });
const hello = sync.start(); if (hello) toast(hello);
render();

// real height of the bottom menu (it grows with big system text), so pages can scroll past it
function measureTabbar() { const t = document.querySelector('.tabbar'); if (t) document.documentElement.style.setProperty('--tabbar-h', Math.ceil(t.getBoundingClientRect().height) + 'px'); }
new MutationObserver(measureTabbar).observe(document.getElementById('app'), { childList: true });
addEventListener('resize', measureTabbar);
