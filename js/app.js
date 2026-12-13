import { db, uid } from './db.js';
import { lookup, DICT } from './dict.js';
import { settings, PROVIDERS, aiName, activeName, pickModel, fileToPart, readPage, readText, readMissing, translatePage, setBookNotes, ocrPage, shrink, explain, translateSentence, GeminiError } from './gemini.js';
import * as sync from './sync.js';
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
const logo = (small) => `<h1 class="logo${small ? ' small' : ''}" aria-label="Read&amp;Knead"><span class="mil" aria-hidden="true">READ &amp;</span><span class="bar"></span><span class="hojas" aria-hidden="true">KNEAD</span><span class="bar"></span></h1>`;
function errMsg(e) { return e instanceof GeminiError ? e.message : (e && e.message) || 'Что-то пошло не так'; }

/* ---------- book math ---------- */
const isAdvent = (b) => b.mode === 'advent';
function plan(b) {
  if (isAdvent(b)) return { per: 0, count: b.days };
  const len = Math.max(1, b.totalPages - b.startPage + 1);
  const per = Math.max(1, Math.ceil(len / b.days));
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
function sliceDate(b, n) { const d = new Date(b.startDate); d.setDate(d.getDate() + n - 1); return d; }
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
  if (s && s.status === 'ready') return { st, label: 'Читать кусочек', href: `#/read/${b.id}/${st.cur}` };
  return { st, label: 'Отрезать кусочек', sub: isAdvent(b) ? `сфотографировать главу дня ${st.cur}` : `сфотографировать ${label(b, st.cur)}`, href: `#/upload/${b.id}/${st.cur}` };
}

/* ---------- screens ---------- */
const KEY_STEPS = {
  gemini: `<li><div>Открой <a href="${PROVIDERS.gemini.keyUrl}" target="_blank" rel="noopener">aistudio.google.com/apikey</a> и войди своим Google-аккаунтом.</div></li><li><div>Нажми <b>Create API key</b> («Создать ключ») и скопируй его.</div></li>`,
  openai: `<li><div>Открой <a href="${PROVIDERS.openai.keyUrl}" target="_blank" rel="noopener">platform.openai.com/api-keys</a> и войди.</div></li><li><div>Пополни баланс в разделе <b>Billing</b> — подписка ChatGPT Plus сюда не входит.</div></li><li><div>Нажми <b>Create new secret key</b> и скопируй его.</div></li>`,
  anthropic: `<li><div>Открой <a href="${PROVIDERS.anthropic.keyUrl}" target="_blank" rel="noopener">console.anthropic.com</a> и войди.</div></li><li><div>Пополни баланс в разделе <b>Billing</b> — подписка Claude Pro сюда не входит.</div></li><li><div>Нажми <b>Create Key</b> и скопируй его.</div></li>`,
  deepseek: `<li><div>Открой <a href="${PROVIDERS.deepseek.keyUrl}" target="_blank" rel="noopener">platform.deepseek.com</a> и войди.</div></li><li><div>Пополни баланс в разделе <b>Top up</b>.</div></li><li><div>Нажми <b>Create new API key</b> и скопируй его.</div></li>`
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

async function shelf() {
  const books = (await db.all('books')).sort((a, b) => (b.lastOpenedAt || b.createdAt) - (a.lastOpenedAt || a.createdAt));
  let today = '';
  if (books.length) {
    const b = books[0], a = await nextAction(b);
    const g = groups(b), gi = Math.max(0, g.findIndex((x) => a.st.cur >= x.from && a.st.cur <= x.to));
    const grp = a.st.done ? g[g.length - 1] : g[gi];
    const doneIn = readIn(a.st, grp);
    today = `<section class="card stack" aria-labelledby="today-h">
      <div class="label" id="today-h">${a.st.done ? 'Книга прочитана' : 'Сегодняшний кусочек'}</div>
      <div class="today">
        <div class="cake">${cakeSVG({ n: grp.to - grp.from + 1, done: doneIn, label: `Торт книги: съедено ${a.st.read} из ${a.st.count}` })}</div>
        <div class="stack" style="gap:3px">
          <div class="t">${esc(b.title)}</div>
          ${b.author ? `<div style="font:italic 14px var(--book);color:var(--muted)">${esc(b.author)}</div>` : ''}
          <div style="margin-top:6px">${a.st.done ? 'Все кусочки съедены' : `${unit(b, a.st.cur, true)} из ${a.st.count}`}</div>
          ${a.st.done || isAdvent(b) ? '' : `<div class="small muted">${label(b, a.st.cur)}</div>`}
        </div>
      </div>
      <a class="btn block" href="${a.href}">${a.label}</a>
      ${a.sub ? `<div class="small muted center" style="margin-top:-6px">${a.sub}</div>` : ''}
    </section>`;
  }
  const covers = await Promise.all(books.map(async (b, i) => {
    const st = await bookState(b), pct = Math.round(st.read / st.count * 100);
    return `<a class="book" href="#/book/${b.id}">${coverHTML(b, i)}<div class="meter" role="img" aria-label="Прочитано ${pct}%"><i style="width:${pct}%"></i></div><div class="small muted">${st.done ? 'Съедена целиком' : pct + '%'}</div></a>`;
  }));
  let week = '';
  if (books.length) {
    const { pages, done, streak, max } = readingLog(await db.all('slices'));
    const now = new Date(), mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const cells = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map((w, i) => {
      const d = new Date(mon); d.setDate(mon.getDate() + i); const k = dayKey(d), p = pages.get(k) || 0;
      return `<span class="wk"><small>${w}</small>${calCell(k, d.getDate(), p, done.get(k) || 0, max, now)}</span>`;
    }).join('');
    week = `<button class="card week" id="calb" aria-label="Открыть календарь чтения">
      <div class="row" style="justify-content:space-between;align-items:baseline;gap:8px"><h2 style="margin:0">Календарь чтения</h2><span class="small muted">${streak ? `${streak} ${plural(streak, 'день', 'дня', 'дней')} подряд` : 'Сегодня ещё не читали'}</span></div>
      <div class="wk-row">${cells}</div></button>`;
  }
  const ss = sync.state, offline = sync.available() && ss.enabled && !sync.signedIn() && ss.status !== 'syncing';
  const syncChip = offline && ss.dirty
    ? `<div class="syncbar warn" role="status"><span>${I.cloud}Не сохранено в Google Drive</span><button class="btn" id="syncb">Сохранить</button></div>`
    : offline ? `<button class="btn ghost block" id="syncb">${I.cloud}Синхронизировать с Google Drive</button>` : '';
  app.innerHTML = `<div class="screen">
    <header class="band hero"><a class="icon-btn ring corner" href="#/settings" aria-label="Настройки">${I.gear}</a>${logo()}<p>Читаем по-английски — слой за слоем</p></header>
    <div class="scallop" aria-hidden="true"></div>
    <main class="wrap stack" style="padding-top:12px">
      ${syncChip}
      ${today || `<section class="card stack center"><h2>Добавь первую книгу</h2><p class="muted" style="margin:0">Укажи, сколько в ней страниц и за сколько дней хочешь прочитать, — и торт сам разрежется на кусочки.</p><a class="btn block" href="#/new">Новая книга</a>${sync.available() && !sync.state.enabled ? `<p class="small muted" style="margin:4px 0 0">Уже читали на другом устройстве?</p><button class="btn ghost block" id="restore">${I.cloud}Восстановить из Google Drive</button>` : ''}</section>`}
      ${week}
      <section class="stack" style="gap:10px">
        <h2>Моя полка</h2>
        <div class="shelf">${covers.join('')}
          <a class="book" href="#/new"><div class="cover add">${I.plus.replace('<svg', '<svg width="26" height="26"')}Новая книга</div></a>
        </div>
      </section>
    </main>${tabbar('shelf')}</div>`;
  const cb = $('#calb'); if (cb) cb.addEventListener('click', () => calendarDialog(null));
  const rs = $('#restore');
  if (rs) rs.addEventListener('click', async () => { rs.disabled = true; try { await sync.connect(); render(); } catch (e) { toast(e.message); rs.disabled = false; } });
  const sb = $('#syncb');
  if (sb) sb.addEventListener('click', async () => { sb.disabled = true; try { if (await sync.connect()) render(); else render(); } catch (e) { toast(e.message); sb.disabled = false; } });
}

async function newBook() {
  let cover = '';
  app.innerHTML = `<div class="screen">
    <header class="top"><a class="icon-btn" href="#/" aria-label="Назад" style="color:var(--rasp-deep)">${I.back}</a><h1>Новая книга</h1></header>
    <main class="wrap stack" style="padding-bottom:40px">
      <form id="nf" class="stack" novalidate>
        <div class="row" style="align-items:stretch;gap:14px">
          <label class="cover add" id="cv" style="width:104px;flex:none;cursor:pointer;aspect-ratio:auto">${I.camera.replace('<svg', '<svg width="28" height="28"')}<span>Фото обложки</span>
            <input type="file" accept="image/*" id="cvf" class="sr"></label>
          <div class="stack grow" style="gap:10px">
            <div class="field"><label class="label" for="t">Название</label><input id="t" required autocomplete="off" style="font-family:var(--book)"></div>
            <div class="field"><label class="label" for="a">Автор</label><input id="a" autocomplete="off" style="font-family:var(--book)"></div>
          </div>
        </div>
        <label class="check"><input type="checkbox" id="adv"><span><b>Адвент-книга</b><span class="small muted" style="display:block">Каждый день — своя глава, страницы не считаем</span></span></label>
        <div class="grid2">
          <div class="field" id="pf"><label class="label" for="p">Страниц в книге</label><input id="p" inputmode="numeric" type="number" min="1" max="5000" required placeholder="288"></div>
          <div class="field"><label class="label" for="d" id="dl">За сколько дней</label><input id="d" inputmode="numeric" type="number" min="1" max="1000" required placeholder="24"></div>
          <div class="field" id="sdf" hidden><label class="label" for="sd">Начинаю с дня</label><input id="sd" inputmode="numeric" type="number" min="1" value="1"></div>
        </div>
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
  $('#adv').addEventListener('change', () => {
    const a = adv();
    $('#pf').hidden = a; $('#sf').hidden = a; $('#sdf').hidden = !a; $('#sdh').hidden = !a;
    $('#dl').textContent = a ? 'Сколько дней' : 'За сколько дней';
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
    const pages = val('p'), days = val('d'), start = val('s') || 1;
    if (!(pages > 0 && days > 0 && start <= pages)) {
      $('#pc').innerHTML = cakeSVG({ n: 12, done: 0, label: 'Торт' });
      $('#pt').innerHTML = '<div style="font-size:15px;font-weight:700">Укажи страницы и дни</div><div class="small" style="color:var(--on-rasp)">и торт разрежется на кусочки</div>';
      $('#pm').innerHTML = ''; return;
    }
    const b = { totalPages: pages, startPage: start, days, startDate: new Date().toISOString() };
    const { per, count } = plan(b), g = groups(b);
    $('#pc').innerHTML = cakeSVG({ n: Math.min(count, 31), done: 0, label: `Торт из ${count} кусочков` });
    $('#pt').innerHTML = `<div style="font:400 40px/1 var(--display)">${count}</div><div style="font-size:15px;font-weight:700">${plural(count, 'кусочек', 'кусочка', 'кусочков')} по ${per} стр.</div><div class="small" style="color:var(--on-rasp)">≈ ${Math.max(5, Math.round(per * 1.7))} минут чтения в день</div>`;
    $('#pm').innerHTML = g.length > 1 ? `<div class="small" style="color:var(--on-rasp);margin-bottom:8px">Кусочков много — торт делится на месяцы:</div><div class="months">${g.map((x) => `<div style="flex:none;width:84px;text-align:center"><div style="background:var(--rasp-deep);border-radius:12px;padding:2px">${cakeSVG({ n: x.to - x.from + 1, done: 0 })}</div><div class="small" style="font-weight:700">${esc(x.name)}</div><div class="small" style="color:var(--on-rasp)">${x.to - x.from + 1} шт.</div></div>`).join('')}</div>` : '';
  };
  ['p', 'd', 's', 'sd'].forEach((id) => $('#' + id).addEventListener('input', preview));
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
      await db.put('books', { id: bid, mode: 'advent', title, author: $('#a').value.trim(), days, totalPages: 0, startPage: 1, cover, startDate: new Date().toISOString(), createdAt: now, lastOpenedAt: now });
      return go('#/book/' + bid);
    }
    if (!(pages > 0)) return fail('Сколько страниц в книге?', 'p');
    if (!(days > 0)) return fail('За сколько дней хочешь прочитать?', 'd');
    if (start > pages) return fail('Страница начала больше, чем страниц в книге', 's');
    const now = Date.now();
    const b = await db.put('books', { id: uid(), title, author: $('#a').value.trim(), totalPages: pages, startPage: start, days, cover, startDate: new Date().toISOString(), createdAt: now, lastOpenedAt: now });
    go('#/book/' + b.id);
  });
}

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
      if (!showAll && !isNow && !(s && s.status === 'read') && k > st.cur + 2) continue;
      const status = s && s.skipped ? 'Отмечен прочитанным' : isNow ? (s && s.status === 'ready' ? 'Готов к чтению' : 'Ещё не сфотографирован') : s && s.status === 'read' ? 'Съеден' : s && s.status === 'ready' ? 'Готов к чтению' : 'Впереди';
      const href = s && !s.skipped && (s.status === 'ready' || s.status === 'read') ? `#/read/${id}/${k}` : `#/upload/${id}/${k}`;
      const title = isAdvent(b) ? `${isNow ? 'Сегодня · ' : ''}День ${k}` : `${isNow ? 'Сегодня · ' : ''}${label(b, k)}`;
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
        <div class="stats"><div><b>${pct}%</b><span>книги</span></div><a class="stat-link" href="#/words/${b.id}" aria-label="Открыть ${words.length} ${plural(words.length, 'слово', 'слова', 'слов')} этой книги в коробке"><b>${words.length}</b><span>слов в коробке</span></a><button class="stat-link" id="cal" aria-label="Календарь чтения">${isAdvent(b) ? `<b>${st.count - st.read}</b><span>${plural(st.count - st.read, 'день остался', 'дня осталось', 'дней осталось')}</span>` : `<b>${st.count - st.read}</b><span>${plural(st.count - st.read, 'кусочек остался', 'кусочка осталось', 'кусочков осталось')}</span>`}</button></div>
        <div class="stack" style="gap:8px">${rows.map((r) => r.html).join('')}</div>
        ${!showAll && st.count > st.cur + 2 ? `<button class="btn ghost block" id="all">Показать все ${st.count} кусочков</button>` : ''}
      </main></div>`;
    $$('[data-g]').forEach((bt) => bt.addEventListener('click', () => { gi = +bt.dataset.g; draw(); }));
    const all = $('#all'); if (all) all.addEventListener('click', () => { showAll = true; draw(); });
    $('#cal').addEventListener('click', () => calendarDialog(b));
    $('#del').addEventListener('click', async () => {
      if (await confirmBox('Удалить книгу?', `«${b.title}», её страницы и слова из коробки удалятся с этого устройства${sync.state.enabled ? ' и из Google Drive' : ''}.`)) { await db.deleteBook(id); toast('Книга удалена'); go('#/'); }
    });
  };
  draw();
}

/* upload: photos live in memory until recognised */
const pending = new Map();
async function upload(id, n) {
  useBook(await db.get('books', id));
  const b = await db.get('books', id);
  if (!b) return go('#/');
  n = +n;
  const key = id + ':' + n;
  const existing = await db.get('slices', `${id}:${n}`);
  if (existing && !existing.skipped && existing.pages && existing.pages.length && !pending.has(key)) return go(`#/read/${id}/${n}`);
  const job = pending.get(key) || { files: [], sel: -1, pages: [], doneCount: 0, running: false, error: '', wait: 0, started: 0, batch: '' };
  pending.set(key, job);
  const draw = () => {
    const total = job.files.length, ready = job.pages.filter(Boolean).length;
    app.innerHTML = `<div class="screen">
      <header class="top"><a class="icon-btn" href="#/book/${id}" aria-label="Назад" style="color:var(--rasp-deep)">${I.back}</a><div class="grow"><h1>${unit(b, n, true)}</h1><div class="sub">${esc(b.title)}${isAdvent(b) ? '' : ' · ' + label(b, n)}</div></div></header>
      <main class="wrap stack" style="padding-bottom:40px">
        ${existing && existing.skipped ? `<div class="card stack"><b>${unit(b, n, true)} отмечен прочитанным</b><span class="muted small">Ты пропустила его или прочитала без приложения. Можно снять отметку или всё-таки сфотографировать страницы.</span><button class="btn ghost block" id="unmark">Снять отметку</button></div>` : ''}
        <p style="margin:0">Сфотографируй ${isAdvent(b) ? `страницы главы дня ${n}` : `страницы ${range(b, n).from}–${range(b, n).to}`} по порядку — по одной странице на фото, ровно и при хорошем свете.</p>
        ${total ? `<div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:2px 10px"><b>Страницы</b><span class="small muted">${total} фото · нажми, чтобы переставить</span></div>
        <div class="thumbs">${job.files.map((f, i) => `<button class="thumb" data-i="${i}" aria-pressed="${job.sel === i}" aria-label="Фото ${i + 1}"><img src="${f.url}" alt=""><span class="num">${i + 1}</span>${f.done ? `<span class="ok">${I.check.replace('<svg', '<svg width="12" height="12" style="color:#fff"')}</span>` : ''}</button>`).join('')}</div>
        ${job.sel >= 0 && !job.running ? `<div class="thumb-tools"><button class="btn ghost" id="ml" aria-label="Переставить раньше">${I.left}Раньше</button><button class="btn ghost" id="mr" aria-label="Переставить позже">Позже${I.right}</button><button class="btn ghost" id="rm">${I.trash}Убрать</button></div>` : ''}` : ''}
        ${job.running ? '' : `<div class="grid2">
          <label class="btn ghost">${I.camera}Снять<input type="file" accept="image/*" capture="environment" class="sr" id="cam"></label>
          <label class="btn ghost">${I.gallery}Из галереи<input type="file" accept="image/*" multiple class="sr" id="gal"></label>
        </div>`}
        ${total ? `<section class="oven" aria-live="polite">
          ${layersSVG(total, job.files.filter((f) => f.done).length)}
          <div class="row" style="justify-content:space-between"><b>Собираем наполеон</b><span style="color:var(--gold);font-weight:700;white-space:nowrap">${job.files.filter((f) => f.done).length} из ${total}</span></div>
          <div class="bar"><i style="width:${Math.round(job.files.filter((f) => f.done).length / total * 100)}%"></i></div>
          <div class="small muted">${job.files[0] && job.files[0].ready ? 'Первая страница готова — можно читать. Остальные доготовятся, пока ты читаешь.' : job.files[0] && job.files[0].err ? 'Не получилось подготовить первую страницу: ' + esc(errMsg(job.files[0].err)) : job.files[0] && job.files[0].done ? 'Текст первой страницы есть, разбираем слова…' : 'Распознаём текст…'} Распознано ${job.files.filter((f) => f.done).length} из ${total}, разобрано ${job.files.filter((f) => f.ready).length}.</div>
        </section>` : ''}
        ${job.error ? `<div class="err">${esc(job.error)}</div>` : ''}
        ${!total && !(existing && existing.skipped) ? `<button class="btn ghost block" id="mark">${I.check}Уже прочитано — отметить</button>` : ''}
        ${!total ? '' : `<button class="btn block big" id="go" ${job.running || !(job.files[0].ready || job.files[0].err) ? 'disabled' : ''}>${job.running ? 'Открываем…' : job.files[0].ready || job.files[0].err ? 'Читать' : 'Готовим первую страницу…'}</button>`}
      </main></div>`;
    const add = (fl) => {
      const wasEmpty = !job.files.length;
      for (const f of fl) {
        const item = { file: f, url: URL.createObjectURL(f), pid: `${id}:${n}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, done: false };
        job.files.push(item);
        // save and start recognising right away, a few at a time
        item.saved = shrink(f).then((blob) => db.put('photos', { id: item.pid, sliceId: `${id}:${n}`, blob })).then(() => {
          preparePhoto(item, b.title, wasEmpty && job.files[0] === item).then(live, (e) => { item.err = e; live(); });
          setTimeout(live, 50);
        });
      }
      job.pages.length = job.files.length; job.error = ''; draw();
    };
    const cam = $('#cam'), gal = $('#gal');
    if (cam) cam.addEventListener('change', (e) => add(e.target.files));
    if (gal) gal.addEventListener('change', (e) => add(e.target.files));
    $$('.thumb').forEach((t) => t.addEventListener('click', () => { if (job.running) return; const i = +t.dataset.i; job.sel = job.sel === i ? -1 : i; draw(); }));
    const swap = (d) => { const i = job.sel, j = i + d; if (j < 0 || j >= job.files.length) return; [job.files[i], job.files[j]] = [job.files[j], job.files[i]]; [job.pages[i], job.pages[j]] = [job.pages[j], job.pages[i]]; job.sel = j; draw(); };
    if ($('#ml')) $('#ml').addEventListener('click', () => swap(-1));
    if ($('#mr')) $('#mr').addEventListener('click', () => swap(1));
    if ($('#rm')) $('#rm').addEventListener('click', () => { URL.revokeObjectURL(job.files[job.sel].url); job.files.splice(job.sel, 1); job.pages.splice(job.sel, 1); job.sel = -1; draw(); });
    if ($('#read')) $('#read').addEventListener('click', () => go(`#/read/${id}/${n}`));
    if ($('#mark')) $('#mark').addEventListener('click', async () => { await db.put('slices', { id: `${id}:${n}`, bookId: id, n, status: 'read', skipped: true, pages: [], readAt: Date.now() }); toast(`${unit(b, n, true)} отмечен прочитанным`); go('#/book/' + id); });
    if ($('#unmark')) $('#unmark').addEventListener('click', async () => { await db.remove('slices', `${id}:${n}`, id); toast('Отметка снята'); go('#/book/' + id); });
    if ($('#go')) $('#go').addEventListener('click', run);
  };
  const live = () => { if (location.hash === `#/upload/${id}/${n}`) draw(); };
  // keep the photos (on the device, and in Google Drive when signed in) and open the slice right away;
  // the reader recognises and explains the pages one by one while you read
  async function run() {
    job.running = true; job.error = ''; job.sel = -1; live();
    try {
      const sid = `${id}:${n}`, pages = [];
      for (const f of job.files) {
        await f.saved;
        const ph = await db.get('photos', f.pid);
        const o = ph && ph.ocr;
        pages.push({ photo: f.pid, number: o ? o.number ?? null : null, paragraphs: o ? o.paragraphs : [], empty: !!(o && !o.paragraphs.length), words: (ph && ph.words) || [], tr: [] });
      }
      await db.put('slices', { id: sid, bookId: id, n, status: 'ready', pages, pos: 0, createdAt: Date.now() });
      job.files.forEach((f) => URL.revokeObjectURL(f.url));
      pending.delete(key);
      sync.pushPhotos();
      go(`#/read/${id}/${n}`);
    } catch (e) { job.error = errMsg(e); job.running = false; live(); }
  }
  draw();
}

/* recognition of page photos: shared by the upload screen and the reader */
const ocrJobs = new Map(), ocrQueue = [];
let ocrActive = 0;
const OCR_PARALLEL = 3;
function ocrNext() { while (ocrActive < OCR_PARALLEL && ocrQueue.length) ocrQueue.shift()(); }
function ocrPhoto(photoId, title, opts = {}) {
  if (ocrJobs.has(photoId)) { if (opts.priority) ocrJobs.get(photoId).bump(); return ocrJobs.get(photoId); }
  let bump = () => {};
  const p = new Promise((resolve, reject) => {
    const run = async () => {
      ocrActive++;
      try {
        const ph = await db.get('photos', photoId);
        if (ph && ph.ocr) return resolve(ph.ocr);
        if (!ph || !ph.blob) throw new GeminiError('Фото не найдено на устройстве.', 'photo');
        const res = await ocrPage(await fileToPart(ph.blob, 1400), title, { priority: true, onWait: opts.onWait });
        const cur = (await db.get('photos', photoId)) || ph;
        await db.put('photos', Object.assign({}, cur, { ocr: res }));
        resolve(res);
      } catch (e) { reject(e); } finally { ocrActive--; ocrNext(); }
    };
    bump = () => { const k = ocrQueue.indexOf(run); if (k > 0) { ocrQueue.splice(k, 1); ocrQueue.unshift(run); } };
    if (opts.priority) ocrQueue.unshift(run); else ocrQueue.push(run);
    ocrNext();
  });
  p.bump = () => bump();
  ocrJobs.set(photoId, p);
  p.catch(() => ocrJobs.delete(photoId));
  return p;
}

const wordJobs = new Map();
const GV = 6;
let curVer = String(GV); // rules version + the reader's notes: a change in either redoes the pages once
const useBook = (b) => { setBookNotes(b); curVer = GV + '.' + hashStr((b && b.notes) || ''); }; // version of the breakdown rules: older pages are redone once in the background
function wordsPhoto(photoId, title, paragraphs, opts = {}) {
  if (wordJobs.has(photoId)) return wordJobs.get(photoId);
  const p = (async () => {
    const ph = await db.get('photos', photoId);
    if (ph && ph.words && ph.gv === curVer) return ph.words;
    const res = await readText(paragraphs, title, { priority: !!opts.priority, onWait: opts.onWait, context: opts.context });
    const words = (res && Array.isArray(res.words) ? res.words : []).filter((x) => x && x.phrase);
    const cur = await db.get('photos', photoId);
    if (cur) await db.put('photos', Object.assign({}, cur, { words, gv: curVer }));
    return words;
  })();
  wordJobs.set(photoId, p);
  p.catch(() => wordJobs.delete(photoId));
  return p;
}
// photo → text → words, in a row (upload screen)
function preparePhoto(item, title, first) {
  return ocrPhoto(item.pid, title, { priority: first }).then((o) => { item.done = true; return o.paragraphs.length ? wordsPhoto(item.pid, title, o.paragraphs, { priority: first }) : []; }).then(() => { item.ready = true; });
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
  if (!b || !s || !s.pages || !s.pages.length) return go(b ? `#/upload/${id}/${n}` : '#/');
  db.put('books', Object.assign({}, b, { lastOpenedAt: Date.now() }));
  let pos = Math.min(s.pos || 0, s.pages.length - 1);
  let words = await db.byBook('words', id);
  let sentences = [], active = null;
  const r = range(b, n);
  const seenSet = () => { const set = new Set(); words.forEach((w) => [w.word || w.phrase, w.form].forEach((x) => { const t = String(x || '').toLowerCase(); if (t && !/\s/.test(t)) set.add(t); })); return set; };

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
  // progress dots: read / current / ahead; pages not prepared yet are faded
  function drawDots() { const el = $('#dots'); if (el) el.innerHTML = s.pages.map((_, i) => `<i class="${i < pos ? 'on' : i === pos ? 'cur' : ''}${hasWords(i) ? '' : ' wait'}"></i>`).join(''); }
  function drawPage() {
    const page = s.pages[pos], seen = seenSet();
    sentences = [];
    if (photoUrl) { URL.revokeObjectURL(photoUrl); photoUrl = null; }
    if (!(page.paragraphs && page.paragraphs.length)) {
      const err = ocrErr.get(pos);
      $('#page').innerHTML = `<div class="ocr-wait">${page.empty ? '<div class="ocr-note">На этой странице не нашлось текста.</div>' : err ? `<div class="ocr-note">Не получилось распознать: ${esc(errMsg(err))} <button class="btn ghost" id="ocrre">Ещё раз</button></div>` : '<div class="ocr-note"><i class="dot-spin" aria-hidden="true"></i>Распознаём страницу — обычно несколько секунд</div><div class="skel" aria-hidden="true">' + '<i></i>'.repeat(12) + '</div>'}</div>`;
      const re = $('#ocrre'); if (re) re.addEventListener('click', () => { ocrErr.delete(pos); drawPage(); prefetch(); });
      drawDots();
      layout();
      return;
    }
    let html = `<div class="pno">${page.number ? 'стр. ' + page.number : r.from ? 'стр. ' + (r.from + pos) : ''}</div>`;
    page.paragraphs.forEach((para, pi) => {
      html += '<p>';
      sentencesOf(para).forEach((sent) => {
        const si = sentences.length, toks = [];
        sentences.push({ text: sent.trim(), toks, pi });
        for (const m of sent.matchAll(tokenRe)) {
          if (m[1]) { const ti = toks.length; toks.push(m[1]); html += `<span class="w${seen.has(m[1].toLowerCase()) ? ' seen' : ''}" data-s="${si}" data-t="${ti}">${esc(m[1])}</span>`; }
          else html += esc(m[2]);
        }
      });
      html += '</p>';
    });
    $('#page').innerHTML = html;
    $('#ptitle').textContent = `${unit(b, n, true)} · стр. ${pos + 1} из ${s.pages.length}`;
    drawDots();
    layout();
    if (active) highlight(active.si, active.hits);
  }
  // ---- breakdown prepared in advance, page by page ----
  const norm = (t) => t.toLowerCase();
  const wordsOf = (t) => (String(t || '').toLowerCase().match(/[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu) || []);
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
      pages[i] = Object.assign({}, pages[i], { number: res.number ?? pages[i].number ?? null, paragraphs: res.paragraphs, empty: !res.paragraphs.length });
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
      pages[i] = Object.assign({}, pages[i], { fv: 4, gv: curVer, words: got.concat((pages[i].words || []).filter((w) => w && w.mine && !got.some((x) => x.phrase === w.phrase))), filled: true });
      s = await db.put('slices', Object.assign({}, fresh, { pages, pos }));
      return pages[i].words;
    });
    glossWait.set(i, pr);
    pr.catch(() => glossWait.delete(i));
    return pr;
  }
  // older pages (read before words were stored together): prepare only the page being read and the next one
  // paragraph translations: made quietly in the background, page by page, after the words
  const hasTr = (i) => !!(s.pages[i] && ((Array.isArray(s.pages[i].tr) && s.pages[i].tr.some(Boolean)) || s.pages[i].empty));
  const trWait = new Map();
  function trFor(i) {
    if (hasTr(i)) return Promise.resolve(s.pages[i].tr);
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
      pages[i] = Object.assign({}, pages[i], { tr: [...tr] }, ex.length && hasWords(i) ? { words: pages[i].words.concat(ex) } : {});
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
    if (needPull()) {
      el.innerHTML = `<div class="syncbar"><span>${I.cloud}Разбор этой страницы может уже быть в Google Drive</span><span class="row" style="gap:8px"><button class="btn" id="pull">Подтянуть</button><button class="btn ghost" id="fresh">Разобрать заново</button></span></div>`;
      $('#pull').addEventListener('click', async () => {
        $('#pull').disabled = true;
        try { await sync.connect(); } catch (e) { toast(e.message); }
        s = (await db.get('slices', s.id)) || s;
        if (!sync.state.pulled) skipPull = true;
        drawPage(); markReady(); syncBar(); prefetch();
      });
      $('#fresh').addEventListener('click', () => { skipPull = true; syncBar(); markReady(); prefetch(); });
    } else if (sync.available() && st.enabled && st.dirty && !sync.signedIn() && st.status !== 'syncing') {
      el.innerHTML = `<div class="syncbar warn" role="status"><span>${I.cloud}Не сохранено в Google Drive</span><button class="btn" id="push">Сохранить</button></div>`;
      $('#push').addEventListener('click', async () => { $('#push').disabled = true; try { await sync.connect(); } catch (e) { toast(e.message); } syncBar(); });
    } else el.innerHTML = '';
  }
  sync.onState(() => { if (alive) syncBar(); });
  // background: while you read, every page of this slice gets ready — words first (nearest pages first), then translations
  let pfRunning = false;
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
  async function prefetch() {
    if (needPull()) { syncBar(); markReady(); return; }
    current();
    if (pfRunning) return; pfRunning = true;
    try {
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
          try { await glossFor(i, i === pos); glossErr.delete(i); drawDots(); } catch (e) {
            glossErr.set(i, e); if (i === pos) markReady(); if (fatal(e)) return;
            const n2 = (tries.get('g' + i) || 0) + 1; tries.set('g' + i, n2);
            if (n2 < 3) setTimeout(() => { if (alive) { glossErr.delete(i); prefetch(); } }, 15000 * n2);
          }
          if (i === pos) markReady();
          continue;
        }
        // pages explained by older rules (dictionary over context, idioms skipped): redo once, quietly
        i = ord.find((k) => !needsOcr(k) && !s.pages[k].empty && s.pages[k].paragraphs && s.pages[k].paragraphs.length && s.pages[k].gv !== curVer && !fillErr.has(k));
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
        i = ord.find((k) => !hasTr(k) && !trErr.has(k));
        if (i !== undefined) { try { await trFor(i); } catch (e) { trErr.add(i); if (fatal(e)) return; } continue; }
        break;
      }
    } finally { pfRunning = false; }
  }
  function markReady() {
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
  // words of a page that have neither a breakdown nor a dictionary entry
  function missingWords(paragraphs, got) {
    const have = new Set();
    got.forEach((w) => wordsOf(w.phrase).forEach((x) => have.add(x)));
    const out = new Set();
    paragraphs.forEach((p) => wordsOf(p).forEach((x) => { const a = x.replace(/’/g, "'"); if (!have.has(x) && !DICT.has(a) && !DICT.has(a.replace(/'(s|ll|re|ve|d|m)$/, '')) && !/^\d+$/.test(x)) out.add(x); }));
    paragraphs.forEach((p) => { for (const m of p.matchAll(/([^\s«"“”‘’—–-])?\s+(\p{Lu}[\p{L}\p{M}]+)/gu)) { const x = m[2].toLowerCase(); if (m[1] && !/[.!?…:]/.test(m[1]) && x !== 'i' && !have.has(x)) out.add(x); } });
    return [...out];
  }
  function fromGloss(si, ti) {
    const items = hasWords(pos) ? s.pages[pos].words : null;
    if (!items) return null;
    const toks = sentences[si].toks.map(norm), t = toks[ti];
    const single = items.find((it) => { const w = wordsOf(it.phrase); return w.length === 1 && w[0] === t; });
    let best = null;
    for (const it of items) {
      const w = wordsOf(it.phrase);
      if (!w.includes(t)) continue;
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
    let data = fromGloss(si, ti) || await db.cacheGet(ck);
    const isName = /^\p{Lu}/u.test(word) && !/^I(?:['’]\p{L}+)?$/u.test(word) && sentences[si].toks.slice(0, ti).some((x) => /\p{L}/u.test(x)); // mid-sentence capital: a name, not a dictionary word (not "I", not the first word after a quote mark)
    if (!data && !opts.ask && !isName && lookup(word)) data = { phrase: word, kind: 'слово', lemma: '', lemma_ru: '', meaning: lookup(word), literal: '', grammar: '', register: '', parts: [], dict: true };
    if (!data && glossWait.has(pos)) {
      const l = $('#lt'); if (l) l.textContent = 'Страница ещё разбирается, это один запрос на всю страницу…';
      try { await glossWait.get(pos); } catch {}
      data = fromGloss(si, ti);
    }
    // the breakdown is ready but lacks this word: just ask for it, no extra button
    if (!data && !opts.ask && hasWords(pos)) return open(si, ti, { ask: true });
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
    const wid = id + ':' + hashStr(boxWord(word, data)).toString(36);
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
          <div class="meaning"><small>${d.dict ? 'Перевод' : 'Здесь значит'}</small><div>${esc(d.meaning || '—')}</div></div>
          ${tiles.length ? `<div class="tiles phone-only${tiles.length === 1 || (d.literal || '').length + formText.replace(/<[^>]+>/g, '').length > 70 ? ' one' : ''}">${tiles.join('')}</div>` : ''}
          ${d.similar ? `<div class="sim phone-only">Похоже: <span lang="en">${esc(d.similar)}</span></div>` : ''}
          ${d.literal ? `<div class="tip wide-only"><small>Буквально</small>${esc(d.literal)}</div>` : ''}
        </div>
        <div class="stack" style="gap:12px">
          ${parts.length || d.grammar ? `<div class="layers-tbl wide-only">${parts.map((p) => `<div><b lang="en">${esc(p.text)}</b><span>${esc(p.note || '')}</span></div>`).join('')}${d.grammar ? `<div class="note">${esc(d.grammar)}</div>` : ''}</div>` : ''}
          ${d.similar ? `<div class="tip wide-only"><small>Похоже</small>${esc(d.similar)}</div>` : ''}
          <div id="trans"></div>
          <button class="btn ghost block" id="tr">Всё предложение</button>
          ${/\s/.test(String(phrase).trim()) ? '' : `<button class="btn ghost block" id="ex">Часть выражения</button>`}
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
    const underline = () => { const low = word.toLowerCase(); app.querySelectorAll('#page .w').forEach((el) => { if (el.textContent.toLowerCase() === low) el.classList.toggle('seen', inBox); }); };
    const addToBox = async (cool) => {
        const bw = boxWord(word, d), verb = bw !== word.toLowerCase();
        // verbs: the infinitive goes in the box, the form from the book is kept next to it
        const rec = await db.put('words', { id: wid, bookId: id, sliceN: n, word: verb ? bw : word, form: verb ? (/\s/.test(bw) ? phrase : word) : '', formMeaning: verb ? d.meaning || '' : '', phrase: verb ? bw : phrase, kind: d.kind || 'слово', lemma: d.lemma || '', meaning: verb ? d.lemma_ru || d.meaning || '' : d.meaning || '', sentence, data: d, level: 0, due: Date.now(), createdAt: Date.now() });
        words.push(rec); inBox = true;
        if (cool) { const r2 = await db.put('words', Object.assign({}, rec, { cool: true })); words[words.length - 1] = r2; paint(r2); }
        toast(cool ? `Прикольное слово — в коробке${verb ? ': ' + bw : ''}` : verb ? `Положили в коробку: ${bw}` : 'Положили в коробку');
        $('#bx').innerHTML = I.check + 'В коробке'; underline();
    };
    $('#bx').addEventListener('click', async () => {
      if (inBox) { await db.remove('words', wid, id); words = words.filter((w) => w.id !== wid); inBox = false; toast('Убрано из коробки'); paint(null); $('#bx').innerHTML = I.plus + 'В коробку'; underline(); }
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
    if ($('#ex')) $('#ex').addEventListener('click', () => pickPhrase(active.si, active.ti));
    $('#tr').addEventListener('click', async () => {
      const box = $('#trans'), btn = $('#tr'); btn.disabled = true;
      box.innerHTML = '<div class="loading"><div class="spin" aria-hidden="true"></div>Переводим предложение…</div>';
      const ck = 't|' + sentence;
      const pi = active && sentences[active.si] ? sentences[active.si].pi : -1;
      if (pi >= 0 && !hasTr(pos)) { box.innerHTML = '<div class="tip"><small>Перевод абзаца</small>переводится…</div>'; try { await trFor(pos); } catch {} }
      const para = pi >= 0 && s.pages[pos].tr ? s.pages[pos].tr[pi] : '';
      if (para) { box.innerHTML = `<div class="tip"><small>Перевод абзаца</small>${esc(para)}</div>`; return; }
      try {
        let t = await db.cacheGet(ck);
        if (!t) { t = await translateSentence(sentence, { priority: true }); await db.cachePut(ck, t); }
        box.innerHTML = `<div class="tip"><small>Всё предложение</small>${esc(t.translation || '')}${t.note ? `<div style="margin-top:6px" class="small">${esc(t.note)}</div>` : ''}</div>`;
      } catch (e) { box.innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; btn.disabled = false; }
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
  $('#page').addEventListener('click', (e) => {
    const w = e.target.closest('.w'); if (!w) return;
    if (picking) {
      const si = +w.dataset.s, ti = +w.dataset.t;
      if (si !== picking.si) return;
      if (picking.set.has(ti)) { if (picking.set.size > 1) picking.set.delete(ti); } else picking.set.add(ti);
      return drawPick();
    }
    open(+w.dataset.s, +w.dataset.t);
  });
  $('#aa').addEventListener('click', () => { fs = fs >= 23 ? 17 : fs + 2; try { localStorage.setItem('readknead.fs', fs); } catch {} const keep = $('#page .w'); $('#page').style.setProperty('--fs', fs + 'px'); layout(); });
  // swipe left/right to turn, re-split the page when the screen turns
  let tx = null, ty = 0;
  $('#pbox').addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  $('#pbox').addEventListener('touchend', (e) => { if (tx === null || !paged()) return; const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1); });
  const relayout = () => { if (alive) layout(); };
  addEventListener('resize', relayout);
  if (document.fonts) document.fonts.ready.then(relayout);
  document.onkeydown = (e) => { if (e.key === 'Escape') closeSheet(); };
  addEventListener('hashchange', () => { alive = false; }, { once: true });
  drawPage(); markReady(); syncBar(); prefetch();
}

/* word box */
const KINDS = [['all', 'Все'], ['cool', 'Прикольные'], ['сленг', 'Сленг'], ['идиома', 'Идиомы'], ['глагол', 'Глаголы']];
async function wordsScreen(only) {
  await migrateVerbs();
  const [all, books] = await Promise.all([db.all('words'), db.all('books')]);
  const titles = new Map(books.map((b) => [b.id, b.title]));
  // books that have words in the box, newest first
  const bookIds = books.filter((b) => all.some((w) => w.bookId === b.id)).sort((x, y) => (y.lastOpenedAt || y.createdAt) - (x.lastOpenedAt || x.createdAt)).map((b) => b.id);
  let kind = 'all', book = only && titles.has(only) ? only : 'all';
  const draw = () => {
    const due = all.filter((w) => (w.due || 0) <= Date.now() && (book === 'all' || w.bookId === book)).length;
    const list = all.filter((w) => (kind === 'all' || (kind === 'cool' && w.cool) || w.kind === kind || (kind === 'идиома' && w.kind === 'выражение') || (kind === 'глагол' && w.kind === 'фразовый глагол')) && (book === 'all' || w.bookId === book)).sort((a, b) => b.createdAt - a.createdAt);
    app.innerHTML = `<div class="screen">
      <header class="band" style="padding:calc(18px + var(--safe-t)) 20px 16px"><div class="wrap stack" style="padding:0;gap:12px">
        <div class="row" style="justify-content:space-between;align-items:baseline"><h1 style="margin:0;font:400 30px/1.05 var(--display)">Коробка слов</h1><span style="color:var(--on-rasp)">${all.length} ${plural(all.length, 'слово', 'слова', 'слов')}</span></div>
        <div class="boxart" id="boxart"></div></div></header>
      <div class="scallop" aria-hidden="true"></div>
      <main class="wrap stack" style="padding-top:8px">
        <div class="chips" role="group" aria-label="Что показать" style="align-items:center"><span class="small muted" style="font-weight:700">Что:</span>${KINDS.map(([k, l]) => `<button class="chip" data-k="${k}" aria-pressed="${kind === k}">${l}</button>`).join('')}</div>
        ${bookIds.length ? `<div class="chips" role="group" aria-label="Книга" style="align-items:center"><span class="small muted" style="font-weight:700">Книга:</span><button class="chip" data-b="all" aria-pressed="${book === 'all'}">Все книги</button>${bookIds.map((bid) => `<button class="chip" data-b="${bid}" aria-pressed="${book === bid}">${esc(titles.get(bid) || 'Без названия')}</button>`).join('')}</div>` : ''}
        ${kind === 'cool' && list.length ? `<button class="btn ghost block" id="shareset">${I.share}Поделиться подборкой (${list.length})</button>` : ''}
        ${all.length ? `<a class="btn block big" href="#/review${book === 'all' ? '' : '/' + book}" ${due ? '' : 'aria-disabled="true" style="opacity:.5;pointer-events:none"'}>${due ? `Повторить ${due} ${plural(due, 'слово', 'слова', 'слов')}` : 'Всё повторено — загляни завтра'}</a>` : ''}
        <div class="stack" style="gap:10px">${list.length ? list.map((w) => `<button class="word-card" data-id="${w.id}">${candySVG(hashStr(w.word || w.phrase), 36)}<div class="grow stack" style="gap:3px"><div class="row" style="justify-content:space-between;align-items:baseline;gap:4px 8px;flex-wrap:wrap"><span class="ph" lang="en">${esc(w.word || w.phrase)}${w.cool ? `<span class="cool-mark" title="Прикольное">${I.cherry}</span>` : ''}</span><span class="tag">${esc(w.kind || 'слово')}</span></div>${w.form ? `<span class="small muted">в книге: <i lang="en" style="font-family:var(--book)">${esc(w.form)}</i>${w.formMeaning ? ' — ' + esc(w.formMeaning) : ''}</span>` : ''}${!w.form && w.word && w.phrase && w.phrase.toLowerCase() !== w.word.toLowerCase() ? `<span class="small muted">в выражении <i lang="en" style="font-family:var(--book)">${esc(w.phrase)}</i></span>` : ''}<b style="font-size:15px">${esc(w.meaning)}</b><span class="ctx" lang="en">${esc(w.sentence)}</span>${books.length > 1 ? `<span class="small muted">${esc(titles.get(w.bookId) || '')}</span>` : ''}</div></button>`).join('') : `<div class="card center muted">${all.length ? 'Здесь пока пусто.' : 'Коробка пустая. Нажми на незнакомое слово в книге, а потом «В коробку» — оно появится здесь.'}</div>`}</div>
      </main>${tabbar('words')}</div>`;
    drawBox();
    $$('[data-k]').forEach((c) => c.addEventListener('click', () => { kind = c.dataset.k; draw(); }));
    const ss = $('#shareset'); if (ss) ss.addEventListener('click', () => shareDialog(list));
    $$('[data-b]').forEach((c) => c.addEventListener('click', () => { book = c.dataset.b; history.replaceState(null, '', book === 'all' ? '#/words' : '#/words/' + book); draw(); }));
    $$('.word-card').forEach((c) => c.addEventListener('click', () => wordDialog(all.find((w) => w.id === c.dataset.id), async () => { all.splice(all.findIndex((w) => w.id === c.dataset.id), 1); draw(); }, (r2) => { all[all.findIndex((w) => w.id === r2.id)] = r2; draw(); })));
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
// b = one book, or null for all books (home screen)
async function calendarDialog(b) {
  const slices = b ? await db.byBook('slices', b.id) : await db.all('slices');
  const { pages, done, streak, max } = readingLog(slices);
  const keys = [...pages.keys(), ...done.keys()].sort();
  const today = new Date(); let cur = new Date(today.getFullYear(), today.getMonth(), 1);
  const first = keys.length ? new Date(keys[0] + 'T00:00') : new Date((b && b.createdAt) || Date.now());
  const min = new Date(first.getFullYear(), first.getMonth(), 1);
  const totalSlices = [...done.values()].reduce((a, v) => a + v, 0), totalPages = [...pages.values()].reduce((a, v) => a + v, 0);
  const o = document.createElement('div'); o.className = 'overlay';
  const draw = () => {
    const y = cur.getFullYear(), m = cur.getMonth(), nDays = new Date(y, m + 1, 0).getDate(), lead = (new Date(y, m, 1).getDay() + 6) % 7;
    const monthName = cur.toLocaleDateString('ru', { month: 'long', year: 'numeric' });
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<span></span>';
    for (let d = 1; d <= nDays; d++) {
      const k = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`, p = pages.get(k) || 0, f = done.get(k) || 0;
      cells += calCell(k, d, p, f, max, today);
    }
    const prevOk = cur > min, nextOk = cur < new Date(today.getFullYear(), today.getMonth(), 1);
    o.innerHTML = `<div class="dialog cal" role="dialog" aria-modal="true" aria-labelledby="cal-t">
      <div class="row"><div class="grow"><h2 id="cal-t" style="margin:0">Календарь чтения</h2><div class="small muted">${b ? esc(b.title) : 'Все книги'}</div></div><button class="icon-btn" data-x aria-label="Закрыть">${I.close}</button></div>
      <div class="cal-stats"><div><b>${totalSlices}</b><span>${plural(totalSlices, 'кусочек съеден', 'кусочка съедено', 'кусочков съедено')}</span></div><div><b>${totalPages}</b><span>${plural(totalPages, 'страница', 'страницы', 'страниц')}</span></div><div><b>${streak}</b><span>${plural(streak, 'день', 'дня', 'дней')} подряд</span></div></div>
      <div class="row cal-nav"><button class="icon-btn" id="cp" ${prevOk ? '' : 'disabled'} aria-label="Предыдущий месяц">${I.left}</button><div class="grow center cal-m">${monthName}</div><button class="icon-btn" id="cn" ${nextOk ? '' : 'disabled'} aria-label="Следующий месяц">${I.right}</button></div>
      <div class="cal-grid">${['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map((w) => `<span class="cal-w">${w}</span>`).join('')}${cells}</div>
      <div class="cal-legend"><span><i class="lg-lay" aria-hidden="true"></i>больше слоёв — больше страниц</span><span><i class="lg-cap" aria-hidden="true"></i>золотой верх — кусочек съеден</span></div>
    </div>`;
    const cp = o.querySelector('#cp'), cn = o.querySelector('#cn');
    cp.addEventListener('click', () => { cur = new Date(y, m - 1, 1); draw(); });
    cn.addEventListener('click', () => { cur = new Date(y, m + 1, 1); draw(); });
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
    <button class="btn ghost block" data-del>${I.trash}Убрать из коробки</button></div>`;
  o.addEventListener('click', async (e) => {
    if (e.target === o || e.target.closest('[data-x]')) o.remove();
    if (e.target.closest('[data-del]')) { await db.remove('words', w.id, w.bookId); o.remove(); toast('Убрано из коробки'); onDelete(); }
    if (e.target.closest('[data-share]')) shareDialog(w);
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
async function review(only) {
  const due = (await db.all('words')).filter((w) => (w.due || 0) <= Date.now() && (!only || w.bookId === only)).sort(() => Math.random() - .5).slice(0, 20);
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
        ${shown ? `<div class="grid2"><button class="btn ghost big" id="no">Ещё не помню</button><button class="btn big" id="yes">Помню</button></div>` : `<button class="btn block big dark" id="show">Показать перевод</button>`}
      </main></div>`;
    if (!shown) $('#show').addEventListener('click', () => { shown = true; draw(); });
    else {
      $('#no').addEventListener('click', async () => { await db.put('words', Object.assign({}, w, { level: 0, due: Date.now() + 10 * 60e3 })); i++; shown = false; draw(); });
      $('#yes').addEventListener('click', async () => { const lv = Math.min((w.level || 0) + 1, STEPS.length); await db.put('words', Object.assign({}, w, { level: lv, due: Date.now() + STEPS[lv - 1] * 864e5 })); good++; i++; shown = false; draw(); });
    }
  };
  draw();
}

async function settingsScreen() {
  const key = settings.key, s = sync.state;
  const syncBlock = sync.available() ? `<section class="card stack">
      <h2>Синхронизация</h2>
      <p class="muted" style="margin:0">Войди через Google, и книги со словами будут одинаковыми на телефоне и iPad. Данные лежат в скрытой папке приложения в твоём Google Drive — у автора Read&amp;Knead их нет.</p>
      ${s.enabled ? `<div class="small">${s.status === 'syncing' ? 'Синхронизируем…' : s.status === 'error' ? 'Ошибка: ' + esc(s.error) : s.lastSync ? 'Последняя синхронизация: ' + new Date(s.lastSync).toLocaleString('ru') : ''}</div>
        <div class="grid2"><button class="btn" id="sn">${I.cloud}Синхронизировать</button><button class="btn ghost" id="so">Выйти</button></div>`
      : `<button class="btn block" id="si">${I.cloud}Войти через Google</button>`}
    </section>` : '';
  app.innerHTML = `<div class="screen">
    <header class="top"><h1 style="padding-left:8px">Настройки</h1></header>
    <main class="wrap stack">
      <section class="card stack">
        <h2>Нейросеть</h2>
        <div class="set-row"><div class="grow"><div class="label">${aiName()}${PROVIDERS[settings.provider].free ? ' · бесплатно' : ' · платно'}</div><div class="small muted">Ключ ${key ? '•••• ' + esc(key.slice(-4)) : 'не подключён'}</div></div><a class="btn ghost" href="#/key">Сменить</a></div>
        <div class="set-row"><div class="grow"><div class="label">Модель</div><div class="small muted">${esc((settings.model || 'выберется сама').replace('models/', ''))}</div></div><button class="btn ghost" id="rm">Обновить</button></div>
      ${settings.provider === 'gemini' ? `<div class="stack" style="gap:8px;padding-top:4px">
          <div class="label">Если лимит Gemini закончится</div>
          <div class="small muted">Приложение само переключится на запасную платную нейросеть, а на следующий день вернётся к бесплатной.</div>
          <div class="chips" role="radiogroup" aria-label="Запасная нейросеть">${['', 'openai', 'anthropic', 'deepseek'].map((k) => `<button type="button" class="chip" role="radio" aria-checked="${settings.backup === k}" data-bk="${k}">${k ? PROVIDERS[k].name : 'Нет'}</button>`).join('')}</div>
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
      <p class="small muted center" style="margin:0 0 8px">Read&amp;Knead · фото страниц не сохраняются, только распознанный текст · <a href="privacy.html">Конфиденциальность</a></p>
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
  $('#rm').addEventListener('click', async () => { try { settings.model = await pickModel(settings.key); toast('Модель: ' + settings.model.replace('models/', '')); settingsScreen(); } catch (e) { toast(errMsg(e)); } });
  $('#ex').addEventListener('click', async () => {
    const blob = new Blob([JSON.stringify(await db.snapshot())], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `readknead-${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  $('#im').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { await db.merge(JSON.parse(await f.text())); toast('Данные загружены'); } catch (err) { toast(err.message || 'Не получилось прочитать файл'); }
  });
  $('#wipe').addEventListener('click', async () => {
    if (await confirmBox('Удалить всё?', 'Книги, страницы и коробка слов удалятся с этого устройства. Ключ нейросети останется.', 'Удалить всё')) { await db.wipe(); toast('Данные удалены'); go('#/'); }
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
    else if (a === 'words') await wordsScreen(b);
    else if (a === 'review') await review(b);
    else if (a === 'settings') await settingsScreen();
    else go('#/');
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="screen"><main class="wrap stack" style="padding-top:60px"><h2>Что-то пошло не так</h2><p class="muted">${esc(e.message || e)}</p><a class="btn" href="#/">На полку</a></main></div>`;
  }
  if (a !== 'read') window.scrollTo(0, 0);
}
addEventListener('hashchange', render);
migrateVerbs().catch(() => {});
sync.onState(() => { if (/^#\/(settings)?$/.test(location.hash) || location.hash === '') render(); });
render();

// real height of the bottom menu (it grows with big system text), so pages can scroll past it
function measureTabbar() { const t = document.querySelector('.tabbar'); if (t) document.documentElement.style.setProperty('--tabbar-h', Math.ceil(t.getBoundingClientRect().height) + 'px'); }
new MutationObserver(measureTabbar).observe(document.getElementById('app'), { childList: true });
addEventListener('resize', measureTabbar);
