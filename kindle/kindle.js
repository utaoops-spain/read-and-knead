/* Read&Knead for Kindle and other e-readers.
   Written in ES5 on purpose: no modules, let/const, arrows, fetch or promises — old Kindle browsers don't know them.
   It reads the same readknead-data.json from the reader's own Google Drive, so everything prepared on the phone or iPad is here.
   It makes no AI requests: pages are recognised and explained by the full app. */
(function () {
  'use strict';
  var app = document.getElementById('app'), card = document.getElementById('card');
  var DRIVE = 'https://www.googleapis.com/drive/v3/files', FILE = 'readknead-data.json';
  var L = 'A-Za-z\u00aa\u00ba\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u024f\u0300-\u036f\u0400-\u04ff'; // letters: old browsers have no \p{L}
  var WORD = '[' + L + "]+(?:['\u2019][" + L + ']+)*';

  /* ---------- small tools ---------- */
  function esc(v) { return String(v === null || v === undefined ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function get(id) { return document.getElementById(id); }
  function on(id, fn) { var e = get(id); if (e) e.onclick = function (ev) { fn(ev); return false; }; }
  function copy(a, b) { var o = {}, k; for (k in a) if (a.hasOwnProperty(k)) o[k] = a[k]; for (k in b || {}) if (b.hasOwnProperty(k)) o[k] = b[k]; return o; }
  function wordsOf(t) { return String(t || '').toLowerCase().match(new RegExp(WORD, 'g')) || []; }
  function has(list, x) { return list.indexOf(x) >= 0; }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function hashStr(s) { var h = 0, i; for (i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function dayKey() { var d = new Date(), m = d.getMonth() + 1, n = d.getDate(); return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (n < 10 ? '0' : '') + n; }
  function sizeUI() { var w = window.innerWidth || 600; document.body.style.fontSize = Math.max(16, Math.min(42, Math.round(Math.min(w, (window.innerHeight || w) * 0.8) / 27))) + 'px'; }

  /* ---------- network ---------- */
  function xhr(method, url, headers, body, done) {
    var r = new XMLHttpRequest(), over = false, k;
    function end(status) { if (over) return; over = true; done(status, status ? r.responseText : ''); }
    r.open(method, url, true);
    for (k in headers) if (headers.hasOwnProperty(k)) r.setRequestHeader(k, headers[k]);
    r.onreadystatechange = function () { if (r.readyState === 4) end(r.status); };
    r.onerror = function () { end(0); };
    r.send(body || null);
  }
  function own(action, done) { // this site's sign-in helper
    xhr('POST', '/api/google/' + action, { 'X-Requested-With': 'XMLHttpRequest' }, '', function (st, text) { var j = {}; try { j = JSON.parse(text); } catch (e) {} done(st, j || {}); });
  }
  var token = '', tokenExp = 0;
  function withToken(done) {
    if (token && new Date().getTime() < tokenExp) return done(200, {});
    own('token', function (st, j) { if (st === 200) { token = j.access_token; tokenExp = new Date().getTime() + (j.expires_in - 60) * 1000; } done(st, j); });
  }
  // done(error, text); error: '' | 'login' | message
  function drive(method, url, body, done, again) {
    withToken(function (st, j) {
      if (st === 401) return done('login', '', j);
      if (st !== 200) return done(st === 501 ? 'Вход через Google на сайте не настроен.' : st ? 'Google сейчас не отвечает.' : 'Нет связи с интернетом.', '');
      var h = { Authorization: 'Bearer ' + token }; if (body) h['Content-Type'] = 'application/json';
      xhr(method, url, h, body, function (s, text) {
        if (s === 401 && !again) { token = ''; return drive(method, url, body, done, true); }
        if (s < 200 || s > 299) return done(s ? 'Google Drive ответил ошибкой ' + s + '.' : 'Нет связи с Google Drive.', '');
        done('', text);
      });
    });
  }

  /* ---------- data: the whole file in memory + changes made here that aren't in Drive yet ---------- */
  var data = null, fileId = '', stamp = '', index = {}, pending = [], saving = false, saveT = null, saveErr = '';
  try { pending = JSON.parse(store('readknead.kindle.pending') || '[]') || []; } catch (e) { pending = []; }
  function keepPending() { store('readknead.kindle.pending', JSON.stringify(pending)); }
  function reindex() {
    var s = ['books', 'slices', 'words'], i, j, rows;
    index = {};
    for (i = 0; i < s.length; i++) { if (!(data[s[i]] instanceof Array)) data[s[i]] = []; rows = data[s[i]]; index[s[i]] = {}; for (j = 0; j < rows.length; j++) if (rows[j] && rows[j].id) index[s[i]][rows[j].id] = j; }
  }
  function rec(s, id) { var i = index[s][id], r = i === undefined ? null : data[s][i]; return r && !r.deleted ? r : null; }
  function all(s, bookId) { var out = [], i, r; for (i = 0; i < data[s].length; i++) { r = data[s][i]; if (r && !r.deleted && (!bookId || r.bookId === bookId)) out.push(r); } return out; }
  // A change touches only its own fields, so whatever another device did to the same record meanwhile stays
  function apply(c) {
    var i = index[c.s][c.id], old = i === undefined ? null : data[c.s][i], next, k;
    if (c.del) next = { id: c.id, bookId: c.bookId, deleted: true };
    else if (c.full) { if (c.s === 'slices' && old && !old.deleted && old.pages && old.pages.length) return; next = copy(c.full); }
    else { if (!old || old.deleted) return; next = copy(old, c.set); if (c.day) { next.pagesRead = copy(old.pagesRead || {}); for (k in c.day) if (!next.pagesRead[k]) next.pagesRead[k] = c.day[k]; } }
    next.updatedAt = Math.max(c.at, ((old && old.updatedAt) || 0) + 1); // the Kindle clock may be behind
    if (i === undefined) { index[c.s][c.id] = data[c.s].length; data[c.s].push(next); } else data[c.s][i] = next;
  }
  function change(c, soon) {
    c.at = new Date().getTime(); apply(c); pending.push(c); keepPending();
    clearTimeout(saveT); saveT = setTimeout(save, soon ? 500 : 20000);
  }
  function meta(done) {
    drive('GET', DRIVE + '?spaces=appDataFolder&q=' + encodeURIComponent("name='" + FILE + "'") + '&fields=' + encodeURIComponent('files(id,modifiedTime)'), null, function (err, text, j) {
      var f = null; if (!err) { try { f = JSON.parse(text).files[0]; } catch (e) {} }
      done(err, f, j);
    });
  }
  // brings the newest file (only if it changed) and puts the unsaved changes on top
  function pull(done) {
    meta(function (err, f, j) {
      if (err) return done(err, j);
      if (!f) { fileId = ''; if (!data) { data = { app: 'readknead', books: [], slices: [], words: [] }; reindex(); } return done(''); }
      fileId = f.id;
      if (data && stamp === f.modifiedTime) return done('');
      drive('GET', DRIVE + '/' + f.id + '?alt=media', null, function (e2, text) {
        var d = null, i;
        if (e2) return done(e2);
        try { d = JSON.parse(text); } catch (e) {}
        if (!d || d.app !== 'readknead') return done('Не получилось прочитать данные из Google Drive.');
        data = d; stamp = f.modifiedTime; reindex();
        for (i = 0; i < pending.length; i++) apply(pending[i]);
        done('');
      });
    });
  }
  function save(done) {
    clearTimeout(saveT);
    if (typeof done !== 'function') done = function () {};
    if (!pending.length || saving) return done();
    saving = true;
    function fail(err) { saving = false; saveErr = err === 'login' ? 'Нужно снова войти в Google.' : err; saveT = setTimeout(save, 60000); note(); done(); }
    pull(function (err) {
      if (err) return fail(err);
      if (!fileId) return fail('Данные Read&Knead не найдены в Google Drive.');
      var n = pending.length;
      data.savedAt = new Date().getTime() ? new Date().toISOString() : data.savedAt;
      drive('PATCH', 'https://www.googleapis.com/upload/drive/v3/files/' + fileId + '?uploadType=media&fields=modifiedTime', JSON.stringify(data), function (e2, text) {
        if (e2) return fail(e2);
        try { stamp = JSON.parse(text).modifiedTime || ''; } catch (e) { stamp = ''; }
        pending = pending.slice(n); keepPending(); saving = false; saveErr = ''; note();
        if (pending.length) saveT = setTimeout(save, 2000);
        done();
      });
    });
  }
  function note() { var e = get('note'); if (e) e.innerHTML = saveErr ? '<p class="small"><b>Не сохранено в Google Drive.</b> ' + esc(saveErr) + ' Попробуем ещё раз сами.</p>' : ''; }

  /* the built-in dictionary of common words is shared with the full app */
  var dict = null, verbs = {}; // verbs: a form of a common verb -> its dictionary form, the same rule as in js/dict.js
  var repaint = null; // the open page underlines its words again when the dictionary has come
  function loadDict() {
    xhr('GET', '/js/dict.js', {}, null, function (st, text) {
      var m = st === 200 && /RAW = `([^`]*)`/.exec(text), rows, i, k, w, t, verb = '', inVerbs = false, skip = 'will would can could shall should may might must being known thought going like walk walked sure'.split(' ');
      if (!m) return;
      dict = {}; rows = m[1].split(/[|\n]/);
      for (i = 0; i < rows.length; i++) {
        k = rows[i].indexOf(':'); if (k <= 0) continue;
        w = rows[i].slice(0, k).replace(/^\s+|\s+$/g, '').toLowerCase(); t = rows[i].slice(k + 1).replace(/^\s+|\s+$/g, '');
        if (!w || dict.hasOwnProperty(w)) continue;
        dict[w] = t;
        if (w === 'be') inVerbs = true; if (w === 'one') inVerbs = false;
        if (!inVerbs || /[' ]/.test(w) || has(skip, w)) continue;
        if (/(ть|ти|чь|ться)$/.test(t.split(/ \/ | \(/)[0].replace(/\s+$/, '')) && !/есть$/.test(t.split(' / ')[0])) verb = w; else verbs['_' + w] = verb;
      }
      if (repaint) repaint();
    });
  }

  /* ---------- the book plan, same maths as in js/app.js ---------- */
  function plan(b) {
    if (b.mode === 'advent') return { per: 0, count: b.days };
    var len = Math.max(1, b.totalPages - b.startPage + 1), per = b.per > 0 ? b.per : Math.max(1, Math.ceil(len / b.days));
    return { per: per, count: Math.ceil(len / per) };
  }
  function range(b, n) { var per = plan(b).per, from = b.startPage + (n - 1) * per; return { from: from, to: Math.min(b.totalPages, from + per - 1) }; }
  function unit(b, n) { return (b.mode === 'advent' ? 'День ' : 'Кусочек ') + n; }
  function hasText(s) { var i; if (s && s.pages) for (i = 0; i < s.pages.length; i++) if (s.pages[i] && s.pages[i].paragraphs && s.pages[i].paragraphs.length) return true; return false; }
  function stateOf(b) {
    var by = {}, count = plan(b).count, list = all('slices', b.id), read = 0, cur = count + 1, i;
    for (i = 0; i < list.length; i++) { by[list[i].n] = list[i]; if (list[i].status === 'read') read++; }
    for (i = 1; i <= count; i++) if (!by[i] || by[i].status !== 'read') { cur = i; break; }
    return { by: by, count: count, cur: cur, read: read, done: cur > count };
  }
  function canRead(b, s) { return hasText(s) || (b.source === 'epub' && !(s && s.skipped)); }
  function status(b, s, n, cur) {
    if (s && s.status === 'read') return s.skipped ? 'Пропущен' : 'Съеден';
    if (canRead(b, s)) return 'Можно читать';
    if (s && s.pages && s.pages.length) return 'Сфотографирован, ещё готовится';
    if (b.mode === 'paper' || b.paper) return 'Читаешь бумажную книгу';
    return n === cur ? 'Ещё не сфотографирован' : 'Впереди';
  }

  /* ---------- screens ---------- */
  function show(html) { closeCard(); document.onkeydown = null; window.onresize = sizeUI; app.innerHTML = html; window.scrollTo(0, 0); }
  function message(title, text, btn, fn) {
    show('<div class="mid"><h1>' + esc(title) + '</h1><p>' + esc(text) + '</p>' + (btn ? '<button class="btn main" id="go">' + esc(btn) + '</button>' : '') + '</div>');
    if (btn) on('go', fn);
  }
  function login(byCode, text) {
    show('<div class="mid"><h1>Read&amp;Knead</h1><p>Облегчённая версия для Kindle: книги и разбор слов с твоего телефона или iPad.</p>' + (text ? '<p><b>' + esc(text) + '</b></p>' : '') +
      '<a class="btn main" href="/api/google/login?to=kindle">Войти через Google</a>' +
      (byCode ? '<button class="btn" id="bycode">Войти по коду с телефона</button><p class="small">Если Google не пускает с Kindle, выбери вход по коду.</p>' : '') + '</div>');
    on('bycode', codeLogin);
  }
  var pollT = null;
  function codeLogin() {
    clearTimeout(pollT);
    message('Read&Knead', 'Получаем код…');
    own('device', function (st, j) {
      if (st !== 200 || !j.user_code) return login(true, 'Не получилось получить код, попробуй ещё раз.');
      show('<div class="mid"><h2>Вход по коду</h2><p>Открой на телефоне</p><p><b>' + esc(String(j.verification_url).replace(/^https?:\/\/(www\.)?/, '')) + '</b></p><p>и введи код</p><div class="code">' + esc(j.user_code) + '</div><p class="small">Не закрывай эту страницу: книги откроются сами.</p><button class="btn" id="back">Отмена</button></div>');
      var every = (j.interval || 5) * 1000, till = new Date().getTime() + (j.expires_in || 900) * 1000;
      on('back', function () { clearTimeout(pollT); login(true); });
      function poll() {
        if (new Date().getTime() > till) return login(true, 'Код устарел, попробуй ещё раз.');
        own('poll', function (s, r) {
          if (!get('back')) return; // cancelled
          if (s === 200 && r.ok) return start();
          if (s === 200 && r.slow) every += 5000;
          else if (s && s !== 200 && s < 500) return login(true, r.error === 'denied' ? 'Доступ не разрешён.' : r.error === 'scope' ? 'Нужно разрешить доступ к папке приложения в Google Drive.' : 'Вход не удался, попробуй ещё раз.');
          pollT = setTimeout(poll, every);
        });
      }
      pollT = setTimeout(poll, every);
    });
  }
  function start(text) {
    message('Read&Knead', 'Загружаем книги из Google Drive…');
    pull(function (err, j) {
      if (err === 'login') return login(!!(j && j.code), text);
      if (err) return message('Read&Knead', err, 'Попробовать ещё раз', function () { start(); });
      if (pending.length) saveT = setTimeout(save, 3000);
      shelf();
    });
  }
  function shelf() {
    var books = all('books'), h, i, b, st, pic;
    books.sort(function (x, y) { return (y.lastOpenedAt || y.createdAt || 0) - (x.lastOpenedAt || x.createdAt || 0); });
    h = '<div class="wrap"><div class="head"><button class="btn" id="out">Выйти</button><button class="btn" id="re">Обновить</button><h1>Read&amp;Knead</h1></div><div id="note"></div>';
    if (!books.length) h += '<p>Книг пока нет. Добавь книгу в Read&amp;Knead на телефоне или iPad, войди там через Google и нажми здесь «Обновить».</p>';
    for (i = 0; i < books.length; i++) {
      b = books[i]; st = stateOf(b);
      pic = /^data:image\//.test(b.cover || '') ? '<img class="pic" alt="" src="' + esc(b.cover) + '">' : '';
      h += '<div class="item">' + pic + '<div class="txt"><h2>' + esc(b.title) + '</h2>' + (b.author ? '<i>' + esc(b.author) + '</i><br>' : '') +
        '<span class="small">Съедено ' + st.read + ' из ' + st.count + '</span>' +
        (st.done ? '' : '<br><span class="small">' + unit(b, st.cur) + ': ' + status(b, st.by[st.cur], st.cur, st.cur).toLowerCase() + '</span>') +
        (!st.done && canRead(b, st.by[st.cur]) ? '<button class="btn main" data-read="' + i + '">Читать</button>' : '') +
        '<button class="btn" data-book="' + i + '">Все кусочки</button></div></div>';
    }
    show(h + '</div>'); note();
    app.onclick = function (e) {
      var t = e.target, r, k; if (t.nodeType === 3) t = t.parentNode;
      if (!t || !t.getAttribute) return;
      r = t.getAttribute('data-read'); k = t.getAttribute('data-book');
      if (r !== null) openSlice(books[+r].id, stateOf(books[+r]).cur); else if (k !== null) book(books[+k].id);
    };
    on('re', function () { save(function () { start(); }); });
    on('out', function () {
      function leave() { own('logout', function () { token = ''; data = null; stamp = ''; pending = []; keepPending(); own('token', function (s, j) { login(!!j.code); }); }); }
      if (!pending.length) return leave();
      save(function () { if (!pending.length || window.confirm('Последние изменения не сохранены в Google Drive. Всё равно выйти?')) leave(); });
    });
  }
  var PER = 10;
  function book(id, from) {
    var b = rec('books', id), st, h, n, s, r, to; if (!b) return shelf();
    st = stateOf(b);
    if (!from) from = Math.max(1, Math.min(st.cur, st.count) - 2);
    to = Math.min(st.count, from + PER - 1);
    h = '<div class="wrap"><div class="head"><button class="btn" id="home">К книгам</button><h2>' + esc(b.title) + '</h2><span class="small">Съедено ' + st.read + ' из ' + st.count + '</span></div><div id="note"></div>';
    for (n = from; n <= to; n++) {
      s = st.by[n]; r = b.mode === 'advent' ? null : range(b, n);
      h += '<button class="line' + (n === st.cur ? ' cur' : '') + '" data-n="' + n + '"><b>' + unit(b, n) + '</b><span class="small">' + (r ? 'стр. ' + r.from + '–' + r.to + ' · ' : '') + status(b, s, n, st.cur) + '</span></button>';
    }
    h += '<p></p><table class="row"><tr><td width="50%"><button class="btn' + (from > 1 ? '' : ' off') + '" id="up">Раньше</button></td><td width="50%"><button class="btn' + (to < st.count ? '' : ' off') + '" id="dn">Дальше</button></td></tr></table></div>';
    show(h); note();
    app.onclick = function (e) {
      var t = e.target; while (t && t !== app && !(t.getAttribute && t.getAttribute('data-n'))) t = t.parentNode;
      if (t && t !== app) openSlice(id, +t.getAttribute('data-n'));
    };
    on('home', shelf);
    on('up', function () { if (from > 1) book(id, Math.max(1, from - PER)); });
    on('dn', function () { if (to < st.count) book(id, to + 1); });
  }
  function openSlice(id, n) {
    var b = rec('books', id), sid = id + ':' + n, s = rec('slices', sid);
    function back() { book(id); }
    if (s && s.skipped) return message(unit(b, n), 'Этот кусочек отмечен прочитанным без текста.', 'К кусочкам', back);
    if (hasText(s)) return reader(id, n);
    if (b.source !== 'epub') return message(unit(b, n), s && s.pages && s.pages.length ? 'Страницы сфотографированы, но текст ещё не готов. Открой Read&Knead на телефоне или iPad, чтобы он подготовился, потом нажми здесь «Обновить».' : 'У этого кусочка ещё нет текста. Сфотографируй страницы в Read&Knead на телефоне или iPad.', 'К кусочкам', back);
    if (!b.textDrive) return message(unit(b, n), 'Текста этой книги нет в Google Drive. Открой Read&Knead на устройстве, где ты её добавила.', 'К кусочкам', back);
    message(unit(b, n), 'Достаём текст книги…');
    drive('GET', DRIVE + '/' + encodeURIComponent(b.textDrive) + '?alt=media', null, function (err, text) {
      var pages = null, r = range(b, n), out = [], i;
      if (!err) { try { pages = JSON.parse(text); } catch (e) {} }
      if (!pages) return message(unit(b, n), err && err !== 'login' ? err : 'Не получилось открыть текст книги.', 'К кусочкам', back);
      for (i = r.from; i <= r.to && i <= pages.length; i++) out.push({ number: i, paragraphs: pages[i - 1], tr: [], words: [] });
      change({ s: 'slices', id: sid, full: { id: sid, bookId: id, n: n, status: 'ready', pages: out, pos: 0, createdAt: new Date().getTime() } });
      if (!hasText(rec('slices', sid))) return message(unit(b, n), 'В этом кусочке нет текста.', 'К кусочкам', back);
      reader(id, n);
    });
  }

  /* ---------- reader ---------- */
  var SIZES = [16, 18, 21, 24, 28, 33, 39, 46, 54, 63];
  function closeCard() { card.className = ''; card.innerHTML = ''; }
  function reader(id, n) {
    var sid = id + ':' + n, b = rec('books', id), s = rec('slices', sid), pos = Math.max(0, Math.min(s.pages.length - 1, s.pos || 0));
    var scr = 0, scrN = 1, H = 0, sents = [], size = +(store('readknead.kindle.size') || -1), ready = true, i;
    if (!(size >= 0 && size < SIZES.length)) { size = 0; for (i = 0; i < SIZES.length; i++) if (SIZES[i] <= window.innerWidth / 24) size = i; }
    change({ s: 'books', id: id, set: { lastOpenedAt: new Date().getTime() } });
    // opened for reading: the same step the full app makes, once every page has its text
    for (i = 0; i < s.pages.length; i++) if (!s.pages[i].empty && !(s.pages[i].paragraphs || []).length) ready = false;
    if (s.status === 'photos' && ready) change({ s: 'slices', id: sid, set: { status: 'ready' } });
    show('<div class="rd-top"><table class="row"><tr><td><button id="exit">Закрыть</button></td><td class="t" id="ttl"></td><td><button id="aa">Aa</button></td></tr></table></div>' +
      '<div class="rd-box" id="box"><div id="pg" lang="en"></div></div>' +
      '<div class="rd-bot" id="bot"><table class="row"><tr><td width="50%"><button class="btn" id="prev">Назад</button></td><td width="50%"><button class="btn main" id="next">Дальше</button></td></tr></table></div>');
    function page() { return rec('slices', sid).pages[pos] || {}; }
    // boxed words of the page are underlined in any form: the box keeps a verb in its dictionary form.
    // The form is told by the page's breakdown, by the same rule that puts a word in the box: see paintSeen() in js/app.js
    function paintSeen() {
      var keys = {}, one = {}, many = [], w = all('words'), items = page().words || [], k, x, ws, si, ti, t, toks, on, hit, e, seen, any = false;
      for (k = 0; k < w.length; k++) {
        x = String(w[k].word || w[k].phrase || '').toLowerCase(); if (x) { keys['_' + x] = 1; any = true; }
        x = String(w[k].form || '').toLowerCase(); if (x && !/\s/.test(x)) one['_' + x] = 1;
      }
      for (k = 0; any && k < items.length; k++) {
        if (!items[k] || !items[k].phrase) continue;
        ws = wordsOf(items[k].phrase);
        if (ws.length && keys['_' + boxWord(items[k].phrase, items[k])]) { if (ws.length === 1) one['_' + ws[0]] = 1; else many.push(ws); }
      }
      for (si = 0; si < sents.length; si++) {
        toks = sents[si].toks; on = {};
        for (ti = 0; ti < toks.length; ti++) {
          t = '_' + toks[ti].toLowerCase();
          if (keys[t] || one[t] || (verbs[t] && keys['_' + verbs[t]])) on[ti] = 1;
          for (k = 0; k < many.length; k++) if ('_' + many[k][0] === t) { hit = findHits(si, ti, many[k].join(' ')); if (hit.length === many[k].length) for (x = 0; x < hit.length; x++) on[hit[x]] = 1; }
        }
        for (ti = 0; ti < toks.length; ti++) {
          e = get('w' + si + '_' + ti); if (!e) continue;
          seen = / seen/.test(e.className);
          if (on[ti] && !seen) e.className += ' seen'; else if (!on[ti] && seen) e.className = e.className.replace(' seen', '');
        }
      }
    }
    repaint = function () { if (get('pg') && sents.length) paintSeen(); };
    function draw(atEnd) {
      var p = page(), pp = p.paragraphs || [], h = '', a, c, list, re, m, last, toks, si;
      closeCard(); sents = [];
      if (!pp.length) h = '<p class="first">' + (p.empty ? 'На этой странице нет текста.' : 'Эта страница ещё готовится. Открой Read&amp;Knead на телефоне или iPad.') + '</p>';
      for (a = 0; a < pp.length; a++) {
        m = p.chat && p.chat[a]; // a messenger message (its side and the sender), a note or a table
        h += '<p class="' + (m && m.kind ? 'slip' : m ? 'msg' + (m.side === 'r' ? ' r' : '') : a ? '' : 'first') + '">' + (m && m.from ? '<b>' + esc(m.from) + ':</b> ' : '');
        list = pp[a].match(/[^.!?…]+(?:[.!?…]+[»"”’)]*)?\s*|[.!?…]+\s*/g) || [pp[a]];
        for (c = 0; c < list.length; c++) {
          si = sents.length; toks = []; sents.push({ text: list[c].replace(/^\s+|\s+$/g, ''), toks: toks, pi: a });
          re = new RegExp(WORD, 'g'); last = 0;
          while ((m = re.exec(list[c]))) {
            h += esc(list[c].slice(last, m.index)) + '<span id="w' + si + '_' + toks.length + '" class="w">' + esc(m[0]) + '</span>';
            last = m.index + m[0].length; toks.push(m[0]);
          }
          h += esc(list[c].slice(last));
        }
        h += '</p>';
      }
      get('pg').innerHTML = h; paintSeen();
      scr = 0; layout(); if (atEnd) { scr = scrN - 1; flip(); }
    }
    // the box is a whole number of lines high, so no line is ever cut in half
    function layout() {
      var box = get('box'), pg = get('pg'), lh, room, keep = scrN > 1 ? scr / scrN : 0, inner;
      if (!pg) return;
      lh = Math.round(SIZES[size] * 1.5);
      pg.style.paddingBottom = '0'; pg.style.fontSize = SIZES[size] + 'px'; pg.style.lineHeight = lh + 'px';
      box.style.marginTop = Math.round(lh / 3) + 'px';
      room = window.innerHeight - box.offsetTop - get('bot').offsetHeight;
      H = Math.max(3, Math.floor(room / lh)) * lh;
      box.style.height = H + 'px';
      inner = pg.offsetHeight; scrN = Math.max(1, Math.ceil((inner - 2) / H));
      pg.style.paddingBottom = Math.max(0, scrN * H - inner) + 'px'; // lets the last screen flip fully
      scr = Math.max(0, Math.min(scrN - 1, Math.floor(keep * scrN + 0.001)));
      flip();
    }
    function flip() {
      var end = pos === rec('slices', sid).pages.length - 1 && scr === scrN - 1;
      get('box').scrollTop = scr * H;
      get('ttl').innerHTML = esc(unit(b, n)) + ' · ' + (pos + 1) + ' из ' + rec('slices', sid).pages.length + (scrN > 1 ? ' · ' + (scr + 1) + '/' + scrN : '');
      get('prev').className = 'btn' + (pos || scr ? '' : ' off');
      get('next').innerHTML = end ? 'Кусочек съеден' : 'Дальше';
    }
    function pageDone() { // the day each page was read: for the calendar in the full app
      var d = {}; if ((rec('slices', sid).pagesRead || {})[pos]) return null;
      d[pos] = dayKey(); return d;
    }
    function step(d) {
      closeCard(); mark([]);
      var pages = rec('slices', sid).pages.length, day;
      if (d < 0) { if (scr) { scr--; return flip(); } if (!pos) return; pos--; change({ s: 'slices', id: sid, set: { pos: pos } }); return draw(true); }
      if (scr < scrN - 1) { scr++; return flip(); }
      day = pageDone();
      if (pos < pages - 1) { pos++; change({ s: 'slices', id: sid, set: { pos: pos }, day: day }); return draw(); }
      change({ s: 'slices', id: sid, set: rec('slices', sid).status === 'read' ? { pos: pos } : { pos: pos, status: 'read', readAt: new Date().getTime() }, day: day }, true);
      book(id);
    }

    /* words */
    var marked = [];
    function mark(ids) { var k, e; for (k = 0; k < marked.length; k++) { e = get(marked[k]); if (e) e.className = e.className.replace(' hit', ''); } marked = ids; for (k = 0; k < ids.length; k++) { e = get(ids[k]); if (e) e.className += ' hit'; } }
    function findHits(si, ti, phrase) {
      var toks = sents[si].toks, want = wordsOf(phrase), st, k, j, hit;
      if (want.length < 2) return [ti];
      for (st = Math.max(0, ti - want.length - 3); st <= Math.min(toks.length - 1, ti + 3); st++) {
        k = 0; j = st; hit = [];
        while (j < toks.length && k < want.length) { if (toks[j].toLowerCase() === want[k]) { hit.push(j); k++; j++; } else if (k > 0 && j - hit[hit.length - 1] <= 3) j++; else break; }
        if (k === want.length && has(hit, ti)) return hit;
      }
      return [ti];
    }
    function lookup(si, ti) {
      var items = page().words || [], t = sents[si].toks[ti].toLowerCase(), single = null, best = null, bestN = 0, k, w, it;
      for (k = 0; k < items.length; k++) { it = items[k]; if (!it || !it.phrase) continue; w = wordsOf(it.phrase); if (w.length === 1 && w[0] === t) { single = it; break; } }
      for (k = 0; k < items.length; k++) {
        it = items[k]; if (!it || !it.phrase) continue; w = wordsOf(it.phrase);
        if (!has(w, t)) continue;
        if (w.length === 1) { if (!best) { best = it; bestN = 1; } continue; }
        if (single && !/идиома|сленг|выражение|глагол/.test(it.kind || '')) continue; // phrasal verbs too
        if (findHits(si, ti, it.phrase).length === w.length && w.length > bestN) { best = it; bestN = w.length; }
      }
      if (best) return best;
      // a name in the middle of a sentence (but not "I")
      if (ti > 0 && /^[A-Z\u00c0-\u00d6\u00d8-\u00de]/.test(sents[si].toks[ti]) && !/^I(['\u2019]|$)/.test(sents[si].toks[ti])) return null;
      t = t.replace(/\u2019/g, "'"); w = t.replace(/'(s|ll|re|ve|d|m)$/, '');
      if (dict && !dict.hasOwnProperty(t)) t = w;
      return dict && dict.hasOwnProperty(t) ? { phrase: sents[si].toks[ti], kind: verbs['_' + t] ? 'глагол' : 'слово', lemma: verbs['_' + t] || '', lemma_ru: verbs['_' + t] ? dict[verbs['_' + t]] : '', meaning: dict[t], literal: '', grammar: '', register: '', parts: [], dict: true } : null;
    }
    // what goes in the box: same rule as boxWord() in js/app.js
    function boxWord(word, d) {
      var l = String(d.lemma || '').replace(/^\s+|\s+$/g, '').toLowerCase().replace(/^to\s+/, '').replace(/\u2019/g, "'"), ph = String(d.phrase || '').replace(/^\s+|\s+$/g, '');
      if (/идиома|выражение|сленг/.test(d.kind || '') && /\s/.test(ph)) return /\s/.test(l) ? l : ph.toLowerCase();
      return /глагол/.test(d.kind || '') && l && /^[a-z']+(?: [a-z']+){0,2}$/.test(l) ? l : word.toLowerCase();
    }
    function openWord(si, ti, el) {
      var word = sents[si].toks[ti], sentence = sents[si].text, d = lookup(si, ti), multi, hits, ids = [], k, h, parts, key, wid, w, form = [], tr = (page().tr || [])[sents[si].pi];
      multi = d && /\s/.test(String(d.phrase).replace(/^\s+|\s+$/g, '')) && /идиома|сленг|выражение|глагол/.test(d.kind || '');
      hits = multi ? findHits(si, ti, d.phrase) : [ti];
      for (k = 0; k < hits.length; k++) ids.push('w' + si + '_' + hits[k]);
      mark(ids);
      h = '<h2 lang="en">' + esc(multi ? d.phrase : word) + '</h2>';
      if (d) {
        key = boxWord(word, d); wid = id + ':' + hashStr(key).toString(36);
        if (!rec('words', wid)) { w = all('words'); for (k = 0; k < w.length; k++) if (String(w[k].word || w[k].phrase || '').toLowerCase() === key) { wid = w[k].id; break; } }
        if (d.lemma && d.lemma.toLowerCase() !== word.toLowerCase()) h += '<p class="small">от <b>' + esc(d.lemma) + '</b>' + (d.lemma_ru ? ', ' + esc(d.lemma_ru) : '') + (d.register ? ' · ' + esc(d.register) : '') + '</p>';
        else if (d.register) h += '<p class="small">' + esc(d.register) + '</p>';
        h += '<p class="mean"><b>' + esc(d.meaning || d.lemma_ru || '—') + '</b></p>';
        if (d.literal) h += '<p class="small">Буквально: ' + esc(d.literal) + '</p>';
        parts = d.parts instanceof Array ? d.parts : [];
        for (k = 0; k < parts.length; k++) if (parts[k] && parts[k].text) form.push('<i>' + esc(parts[k].text) + '</i>: ' + esc(parts[k].note || ''));
        if (d.grammar) form.push(esc(d.grammar));
        if (form.length) h += '<p class="small">' + form.join('; ') + '</p>';
      } else h += '<p>' + ((page().words || []).length ? 'Этого слова нет в разборе страницы.' : 'Эта страница ещё не разобрана. Открой её в Read&amp;Knead на телефоне или iPad.') + '</p>';
      h += '<div id="para"></div><table class="row"><tr>' + (d ? '<td><button class="btn" id="bx">' + (rec('words', wid) ? 'Убрать из коробки' : 'В коробку') + '</button></td>' : '') + (tr ? '<td><button class="btn" id="tr">Перевод абзаца</button></td>' : '') + '<td><button class="btn main" id="cl">Закрыть</button></td></tr></table>';
      card.innerHTML = h;
      // the tapped line stays visible: the card opens on the other half of the screen
      card.className = el.getBoundingClientRect().top > window.innerHeight * 0.36 ? 'high' : 'low';
      on('cl', function () { closeCard(); mark([]); });
      on('tr', function () { get('para').innerHTML = '<p>' + esc(tr) + '</p>'; get('tr').className = 'btn off'; });
      on('bx', function () {
        var old = rec('words', wid), verb = key !== word.toLowerCase(), now = new Date().getTime(), ph = multi ? d.phrase : word;
        if (old) change({ s: 'words', id: wid, del: true, bookId: old.bookId }, true);
        else change({ s: 'words', id: wid, full: { id: wid, bookId: id, sliceN: n, word: verb ? key : word, form: verb ? (/\s/.test(key) ? ph : word) : '', formMeaning: verb ? d.meaning || '' : '', phrase: verb ? key : ph, kind: d.kind || 'слово', lemma: d.lemma || '', meaning: verb ? d.lemma_ru || d.meaning || '' : d.meaning || '', sentence: sentence, data: d, level: 0, due: now, createdAt: now } }, true);
        get('bx').innerHTML = old ? 'В коробку' : 'Убрать из коробки';
        paintSeen();
      });
    }
    app.onclick = null;
    get('pg').onclick = function (e) {
      var t = e.target, m; if (t.nodeType === 3) t = t.parentNode;
      m = /^w(\d+)_(\d+)$/.exec(t.id || '');
      if (m) openWord(+m[1], +m[2], t); else if (card.className) { closeCard(); mark([]); }
    };
    on('exit', function () { save(); book(id); });
    on('prev', function () { step(-1); });
    on('next', function () { step(1); });
    on('aa', function () { closeCard(); mark([]); size = size + 1 >= SIZES.length || SIZES[size + 1] > window.innerWidth / 13 ? 0 : size + 1; while (SIZES[size] < window.innerWidth / 34) size++; store('readknead.kindle.size', size); layout(); });
    window.onresize = function () { sizeUI(); layout(); };
    document.onkeydown = function (e) { var k = e.keyCode; if (k === 39 || k === 34) step(1); else if (k === 37 || k === 33) step(-1); };
    draw();
  }

  /* ---------- go ---------- */
  document.addEventListener('visibilitychange', function () { if (document.hidden) save(); }, false);
  sizeUI(); window.onresize = sizeUI;
  loadDict();
  var back = (/[?&]google=(\w+)/.exec(location.search) || [])[1];
  if (back && history.replaceState) history.replaceState(null, '', '/kindle/');
  start({ denied: 'Доступ не разрешён.', scope: 'Нужно разрешить доступ к папке приложения в Google Drive.', error: 'Вход не удался, попробуй ещё раз.' }[back]);
})();
