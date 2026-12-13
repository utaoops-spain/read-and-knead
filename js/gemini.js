import { COMMON } from './dict.js';
// Talks to Google Gemini directly from the browser with the user's own key.
const API = 'https://generativelanguage.googleapis.com/v1beta/';
const LS_KEY = 'readknead.geminiKey';
const LS_MODEL = 'readknead.geminiModel';

export const PROVIDERS = {
  gemini: { name: 'Gemini', company: 'Google', free: true, keyUrl: 'https://aistudio.google.com/apikey', keyHint: 'AQ.…' },
  openai: { name: 'ChatGPT', company: 'OpenAI', keyUrl: 'https://platform.openai.com/api-keys', keyHint: 'sk-…' },
  anthropic: { name: 'Claude', company: 'Anthropic', keyUrl: 'https://console.anthropic.com/settings/keys', keyHint: 'sk-ant-…' },
  deepseek: { name: 'DeepSeek', company: 'DeepSeek', keyUrl: 'https://platform.deepseek.com/api_keys', keyHint: 'sk-…' }
};
const ls = {
  get(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } },
  set(k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} }
};
const keyName = (p) => (p === 'gemini' ? LS_KEY : 'readknead.key.' + p);
const modelName = (p) => (p === 'gemini' ? LS_MODEL : 'readknead.model.' + p);
export const settings = {
  get provider() { const p = ls.get('readknead.provider'); return PROVIDERS[p] ? p : 'gemini'; },
  set provider(v) { ls.set('readknead.provider', v); },
  get key() { return ls.get(keyName(this.provider)); },
  set key(v) { ls.set(keyName(this.provider), v); },
  get model() { return ls.get(modelName(this.provider)); },
  set model(v) { ls.set(modelName(this.provider), v); },
  keyFor(p) { return ls.get(keyName(p)); },
  modelFor(p) { return ls.get(modelName(p)); },
  // backup AI used when the free Gemini daily limit runs out ('' = none)
  get backup() { const b = ls.get('readknead.backup'); return PROVIDERS[b] && b !== 'gemini' && this.keyFor(b) ? b : ''; },
  set backup(v) { ls.set('readknead.backup', v); },
  setFor(p, key, model) { ls.set(keyName(p), key); ls.set(modelName(p), model); }
};
export const aiName = () => PROVIDERS[settings.provider].name;

// One-time move to Flash-Lite: the regular Flash model has only ~20 free requests a day.
try { if (localStorage.getItem('readknead.modelV') !== '2') { localStorage.removeItem(LS_MODEL); localStorage.setItem('readknead.modelV', '2'); } } catch {}

export class GeminiError extends Error {
  constructor(message, kind, retryAfter) { super(message); this.kind = kind; this.retryAfter = retryAfter; }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function versionOf(name) {
  const m = name.match(/gemini-(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 0;
}

// Pick a model for the provider; also checks the key.
export async function pickModel(key, provider = settings.provider) {
  if (provider !== 'gemini') return pickOther(key, provider);
  let res;
  try {
    res = await fetch(API + 'models?pageSize=200', { headers: { 'x-goog-api-key': key } });
  } catch {
    throw new GeminiError('Нет связи с Google. Проверь интернет.', 'network');
  }
  if (res.status === 400 || res.status === 401 || res.status === 403) throw new GeminiError('Google не принял этот ключ. Проверь, что скопировала его целиком.', 'key');
  if (!res.ok) throw new GeminiError('Google ответил ошибкой ' + res.status + '. Попробуй чуть позже.', 'server');
  const data = await res.json();
  const ok = (data.models || []).filter((m) =>
    /flash/.test(m.name) &&
    (m.supportedGenerationMethods || []).includes('generateContent') &&
    !/(image|tts|live|audio|embed|exp|robotics|computer|native|thinking)/.test(m.name));
  // Flash-Lite first: its free daily quota is far larger than Flash's.
  ok.sort((a, b) => {
    const la = /lite/.test(a.name) ? 0 : 1, lb = /lite/.test(b.name) ? 0 : 1;
    if (la !== lb) return la - lb;
    const pa = /preview/.test(a.name) ? 1 : 0, pb = /preview/.test(b.name) ? 1 : 0;
    if (pa !== pb) return pa - pb;
    return versionOf(b.name) - versionOf(a.name);
  });
  try { localStorage.setItem('readknead.models', JSON.stringify(ok.map((m) => m.name))); } catch {}
  const best = ok[0] ? ok[0].name : 'models/gemini-flash-lite-latest';
  return best.startsWith('models/') ? best : 'models/' + best;
}

// One request at a time; waits and retries when the free limit is hit.
// Gemini's free day resets at midnight Pacific time; once it's over, go straight to the backup AI
const ptDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
const geminiOut = () => ls.get('readknead.geminiOut') === ptDay();
// which AI actually answers right now
export function activeProvider() { return settings.provider === 'gemini' && geminiOut() && settings.backup ? settings.backup : settings.provider; }
export const activeName = () => PROVIDERS[activeProvider()].name;
let chain = Promise.resolve();
let thinkOk = true;
export function call(parts, { onWait, json = true, temperature = 0.2, timeout = 120000 } = {}) {
  const run = async () => {
    if (settings.provider !== 'gemini') return callOther(parts, { onWait, json, timeout });
    if (geminiOut() && settings.backup) return callOther(parts, { onWait, json, timeout }, settings.backup);
    try { return await callGemini(); } catch (e) {
      if (e && e.kind === 'daily') ls.set('readknead.geminiOut', ptDay());
      if (e && e.kind === 'daily' && settings.backup) return callOther(parts, { onWait, json, timeout }, settings.backup);
      throw e;
    }
  };
  const callGemini = async () => {
    const key = settings.key;
    if (!key) throw new GeminiError('Нужен ключ Gemini', 'key');
    if (!settings.model) settings.model = await pickModel(key);
    const body = {
      contents: [{ role: 'user', parts }],
      generationConfig: Object.assign({ temperature }, json ? { responseMimeType: 'application/json' } : {}, thinkOk ? { thinkingConfig: { thinkingLevel: 'low' } } : {})
    };
    for (let attempt = 0; attempt < 4; attempt++) {
      let res;
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout);
      try {
        res = await fetch(API + settings.model + ':generateContent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ contents: body.contents, generationConfig: body.generationConfig }),
          signal: ctl.signal
        });
      } catch (e) {
        clearTimeout(timer);
        if (e && e.name === 'AbortError') throw new GeminiError('Gemini не ответил за ' + Math.round(timeout / 1000) + ' сек. Попробуй ещё раз.', 'timeout');
        throw new GeminiError('Нет связи с Google. Проверь интернет.', 'network');
      }
      clearTimeout(timer);
      if (res.status === 429 || res.status === 503) {
        let wait = 20;
        try {
          const err = await res.json();
          const info = (err.error && err.error.details || []).find((d) => d.retryDelay);
          if (info) wait = Math.ceil(parseFloat(info.retryDelay)) || wait;
          if (res.status === 429 && /per day|PerDay/i.test(JSON.stringify(err))) {
            let list = []; try { list = JSON.parse(localStorage.getItem('readknead.models') || '[]'); } catch {}
            const tried = (body._tried = body._tried || [settings.model]);
            const next = list.find((m) => !tried.includes(m));
            if (next) { tried.push(next); settings.model = next; continue; }
            throw new GeminiError('Дневной бесплатный лимит Gemini закончился. Он обновится завтра (в 9 утра по Испании).', 'daily');
          }
        } catch (e) { if (e instanceof GeminiError) throw e; }
        wait = Math.min(Math.max(wait, 5), 65);
        if (attempt === 3) throw new GeminiError('Gemini сейчас перегружен. Попробуй через минуту.', 'rate', wait);
        if (onWait) onWait(wait);
        await sleep(wait * 1000);
        continue;
      }
      if (res.status === 404) { settings.model = await pickModel(key); continue; }
      if (res.status === 400 && thinkOk) { const t = await res.clone().text(); if (/think/i.test(t)) { thinkOk = false; delete body.generationConfig.thinkingConfig; continue; } }
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        let msg = '';
        try { msg = (await res.json()).error.message || ''; } catch {}
        if (res.status === 400 && thinkOk && /think/i.test(msg)) { thinkOk = false; delete body.generationConfig.thinkingConfig; continue; }
        if (/api key|API_KEY|permission/i.test(msg) || res.status !== 400) throw new GeminiError('Google не принял ключ. Проверь его в настройках.', 'key');
        throw new GeminiError('Google не смог обработать запрос: ' + msg.slice(0, 160), 'bad');
      }
      if (!res.ok) throw new GeminiError('Ошибка Gemini ' + res.status + '. Попробуй ещё раз.', 'server');
      const data = await res.json();
      const cand = data.candidates && data.candidates[0];
      const text = ((cand && cand.content && cand.content.parts) || []).filter((p) => !p.thought).map((p) => p.text || '').join('');
      if (!text) throw new GeminiError('Gemini вернул пустой ответ. Попробуй ещё раз.', 'empty');
      if (!json) return text;
      try { return JSON.parse(text); } catch {
        const m = text.match(/\{[\s\S]*\}/);
        if (m) { try { return JSON.parse(m[0]); } catch {} }
        throw new GeminiError('Не получилось прочитать ответ Gemini. Попробуй ещё раз.', 'parse');
      }
    }
  };
  if ((arguments[1] && arguments[1].priority) || activeProvider() !== 'gemini') return run();
  const p = chain.then(run, run);
  chain = p.catch(() => {});
  return p;
}

export async function fileToPart(file, maxSide = 1600) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
  const b64 = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
  return { inline_data: { mime_type: 'image/jpeg', data: b64 } };
}

export function ocr(imageParts, opts) {
  const prompt = `На фото — страницы книги на английском, по порядку (${imageParts.length} шт.).
Перепиши текст каждой страницы точно как в книге: без перевода, без исправлений, без пропусков.
- Не включай колонтитулы, название книги в шапке и номер страницы.
- Слова, перенесённые через дефис в конце строки, склей обратно.
- Сохрани деление на абзацы. Диалоговые тире (—) оставь.
- Если фото не страница книги или текст не читается, верни для неё пустой список абзацев.
Верни JSON строго такого вида:
{"pages":[{"number": номер страницы, если виден, иначе null, "paragraphs": ["абзац", "..."]}]}
Ровно один объект на каждое фото, в том же порядке.`;
  return call([{ text: prompt }, ...imageParts], opts);
}

export function explain({ word, sentence, phrase, book }, opts) {
  const prompt = `Ты помогаешь русскоязычному читателю (уровень английского A2–B1) читать книгу на английском${book ? ` «${book}»` : ''}.
Читатель нажал на ${phrase ? `выражение «${phrase}»` : `слово «${word}»`} в предложении:
«${sentence}»

Разбери именно это слово в этом контексте. Расширяй до выражения ТОЛЬКО если слово — часть составной формы глагола (had been waiting, would have said), фразового глагола (give up, figure out, put up with) или настоящей идиомы/сленга, смысл которых не складывается из слов (spill the beans, no way, gonna). Обычные сочетания вроде «not enough», «my mother's house» — НЕ выражения: разбирай только нажатое слово.
Отвечай по-русски, коротко и просто. Верни JSON:
{
 "phrase": "выражение из предложения, которое разбираешь (точно как в тексте)",
 "kind": "одно из: слово, глагол, фразовый глагол, идиома, сленг, выражение, имя",
 "lemma": "словарная форма по-английски (инфинитив для глаголов, ед. ч. для существительных)",
 "lemma_ru": "перевод словарной формы",
 "meaning": "что это значит именно здесь — естественный русский перевод",
 "literal": "буквальный перевод, только если он заметно отличается от смысла, иначе пустая строка",
 "parts": [{"text": "часть выражения", "note": "что это за форма: время, залог, лицо, неправильный глагол и т.п."}],
 "grammar": "1–2 предложения: что это за форма и почему она здесь. Пустая строка, если объяснять нечего",
 "register": "пометка: разговорное, грубое, устаревшее, британское/американское — или пустая строка",
 "similar": "похожие выражения через запятую — или пустая строка"
}`;
  return call([{ text: prompt }], opts);
}

export function translateSentence(sentence, opts) {
  const prompt = `Переведи на русский предложение из художественной книги на английском. Естественно, как в хорошем переводе.
«${sentence}»
Верни JSON: {"translation": "перевод", "note": "короткая подсказка, если в предложении есть сленг или трудное место, иначе пустая строка"}`;
  return call([{ text: prompt }], opts);
}

// Prepare the breakdown of a whole page in advance, so taps open instantly.
export function glossPage(paragraphs, book, opts) {
  const prompt = `Ты готовишь разбор страницы книги на английском${book ? ` «${book}»` : ''} для русскоязычного читателя уровня A2–B1. Он будет нажимать на непонятные слова, и разбор должен быть готов заранее.

Текст страницы:
"""
${paragraphs.join('\n\n')}
"""

Выпиши ВСЕ места, где читателю A2–B1 может понадобиться помощь:
- слова выше уровня A2;
- все формы глаголов, кроме самых простых (Present Simple частых глаголов), особенно Perfect, Continuous, Passive, модальные конструкции и неправильные глаголы (had gone, was being told, should have known);
- фразовые глаголы — целиком (give up, run into, put up with);
- идиомы и сленг, смысл которых не складывается из слов, — целиком (spill the beans, piece of cake, gonna). Обычные сочетания («not enough», «in the shower») НЕ выписывай как выражения;
- ВАЖНО: трудное слово внутри идиомы выпиши ещё и отдельной записью (например, и «spill the beans», и «spill»);
- слова, которые здесь значат не то, что в словаре.
Не включай самые простые слова (артикли, предлоги, the, a, of, and, is, very и т.п.).
Если слово повторяется в том же значении, выпиши один раз.

Отвечай по-русски, коротко. Верни JSON:
{"items":[{
 "phrase": "точно как в тексте (слово или выражение целиком)",
 "kind": "слово | глагол | фразовый глагол | идиома | сленг | выражение | имя",
 "lemma": "словарная форма по-английски",
 "lemma_ru": "перевод словарной формы",
 "meaning": "что значит именно здесь",
 "literal": "буквально, только если сильно отличается от смысла, иначе пустая строка",
 "parts": [{"text": "часть", "note": "форма: время, залог, лицо"}],
 "grammar": "1 предложение про форму, если есть что объяснить, иначе пустая строка",
 "register": "разговорное/грубое/устаревшее или пустая строка"
}]}`;
  return call([{ text: prompt }], Object.assign({ timeout: 150000 }, opts));
}

const WORDS_SPEC = `"items": [{"p": "слово точно как в тексте или идиома целиком", "k": "слово|глагол|фразовый глагол|идиома|сленг|выражение|имя", "l": "словарная форма", "lr": "её перевод", "m": "что значит здесь", "g": "1 короткое предложение про форму", "pa": [["часть", "форма: время, залог"]], "lit": "буквально", "r": "разговорное/грубое"}]`;
const WORDS_RULES = `Правила разбора:
- Эти частые слова у читателя уже есть в словаре — их НЕ выписывай: ${COMMON.join(', ')}.
- "items": все остальные слова страницы (каждая словоформа один раз) и все неочевидные формы глаголов. Пиши только непустые поля: "g" и "pa" — для глаголов в сложной форме (had been waiting, was told, would have known) и неправильных глаголов в прошедшем (went, caught), "lit" — если буквальный смысл сильно отличается, "r" — если слово разговорное или грубое.
- Фразовые глаголы (give up, run into), идиомы и сленг, смысл которых не складывается из слов (spill the beans, no way, gonna), — отдельным элементом "items" целиком, в дополнение к словам. Если фразовый глагол разорван дополнением (turned it off), "p" пиши точно как в тексте. Обычные сочетания («not enough») как выражения не выписывай.
- Всё по-русски и коротко: перевод — 1–4 слова.`;

// compact answer → the word list the reader uses
function expand(res) {
  const r = res || {}, words = [];
  (Array.isArray(r.items) ? r.items : []).forEach((x) => {
    if (!x || !(x.p || x.phrase)) return;
    words.push({ phrase: x.p || x.phrase, kind: x.k || x.kind || 'слово', lemma: x.l || x.lemma || '', lemma_ru: x.lr || x.lemma_ru || '', meaning: x.m || x.meaning || '', literal: x.lit || '', grammar: x.g || x.grammar || '', register: x.r || x.register || '', parts: (Array.isArray(x.pa) ? x.pa : []).map((q) => (Array.isArray(q) ? { text: q[0], note: q[1] || '' } : q)).filter((q) => q && q.text) });
  });
  const seen = new Set(words.map((w) => w.phrase.toLowerCase()));
  Object.entries(r.simple && typeof r.simple === 'object' ? r.simple : {}).forEach(([w, m]) => {
    if (seen.has(w.toLowerCase())) return;
    words.push({ phrase: w, kind: 'слово', lemma: '', lemma_ru: '', meaning: String(m), literal: '', grammar: '', register: '', parts: [] });
  });
  if (Array.isArray(r.words)) r.words.forEach((x) => x && x.phrase && !seen.has(x.phrase.toLowerCase()) && words.push(x));
  return words;
}
const intro = (book) => `Ты помогаешь русскоязычному читателю (уровень английского A2–B1) читать книгу на английском${book ? ` «${book}»` : ''}.`;

// photo of a page → text, paragraph translations and every word, so later taps need no requests
export async function readPage(imagePart, book, opts) {
  if (activeProvider() !== 'gemini') {
    // paid AI: first the text (quick), then the words in parallel pieces
    const t = await call([{ text: `${intro(book)}
На фото — страница книги. Перепиши текст точно: без перевода и исправлений, без колонтитулов и номера страницы, слова с переносом через дефис склей, сохрани абзацы и диалоговые тире.
Верни JSON: {"number": номер страницы, если виден, иначе null, "paragraphs": ["абзац", ...]}
Если на фото нет страницы книги — верни пустые списки.` }, imagePart], Object.assign({ timeout: 120000 }, opts));
    const paragraphs = (t && t.paragraphs) || [];
    const w = paragraphs.length ? await readText(paragraphs, book, opts) : { words: [] };
    return { number: t && t.number, paragraphs, tr: [], words: w.words };
  }
  const res = await call([{ text: `${intro(book)}
На фото — страница книги. Сделай за один раз всё, чтобы потом читатель мог нажимать на любое слово без новых запросов.
1) Перепиши текст страницы точно: без перевода, без исправлений. Без колонтитулов и номера страницы. Слова с переносом через дефис в конце строки склей. Сохрани абзацы и диалоговые тире.
2) Разбери слова страницы.

${WORDS_RULES}

Верни JSON:
{"number": номер страницы, если виден, иначе null, "paragraphs": ["абзац по-английски", ...],
 ${WORDS_SPEC}}
Если на фото нет страницы книги — верни пустые списки.` }, imagePart], Object.assign({ timeout: 180000 }, opts));
  return { number: res && res.number, paragraphs: (res && res.paragraphs) || [], tr: [], words: expand(res) };
}

// text of a page → paragraph translations and every word. Paid AIs get it in parallel pieces.
export async function readText(paragraphs, book, opts = {}) {
  const one = (ps) => call([{ text: `${intro(book)}
Вот текст. Разбери слова, чтобы потом читатель мог нажимать на любое слово без новых запросов.

"""
${ps.join('\n\n')}
"""

${WORDS_RULES}

Верни JSON:
{${WORDS_SPEC}}` }], Object.assign({ timeout: 150000 }, opts));
  const groups = [];
  if (activeProvider() === 'gemini') groups.push(paragraphs);
  else {
    // pieces of about 70 words, by whole paragraphs
    let cur = [], n = 0;
    paragraphs.forEach((p) => { const k = p.split(/\s+/).length; if (cur.length && n + k > 70) { groups.push(cur); cur = []; n = 0; } cur.push(p); n += k; });
    if (cur.length) groups.push(cur);
  }
  const parts = await Promise.all(groups.map(one));
  const words = [], seen = new Set();
  parts.forEach((res) => {
    expand(res).forEach((w) => { const k = w.phrase.toLowerCase(); if (!seen.has(k)) { seen.add(k); words.push(w); } });
  });
  return { words };
}

// paragraph translations, made in the background after the words
export async function translatePage(paragraphs, book, opts = {}) {
  const res = await call([{ text: `${intro(book)}
Переведи каждый абзац на русский — естественно, как в хорошем художественном переводе. Абзацев: ${paragraphs.length}.

${paragraphs.map((p, i) => `[${i + 1}] ${p}`).join('\n\n')}

Верни JSON: {"tr": ["перевод абзаца 1", ...]} — ровно ${paragraphs.length} строк по порядку.` }], Object.assign({ timeout: 120000 }, opts));
  const t = res && Array.isArray(res.tr) ? res.tr : [];
  return paragraphs.map((_, i) => String(t[i] || ''));
}

/* ---------- paid providers: ChatGPT, Claude, DeepSeek (user's own key, straight from the browser) ---------- */
const ENDPOINT = {
  openai: { chat: 'https://api.openai.com/v1/chat/completions', models: 'https://api.openai.com/v1/models' },
  deepseek: { chat: 'https://api.deepseek.com/chat/completions', models: 'https://api.deepseek.com/models' },
  anthropic: { chat: 'https://api.anthropic.com/v1/messages', models: 'https://api.anthropic.com/v1/models?limit=100' }
};
function headersFor(p, key) {
  if (p === 'anthropic') return { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
  return { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key };
}
const num = (s) => { const m = String(s).match(/(\d+(?:[.-]\d+)?)/); return m ? parseFloat(m[1].replace('-', '.')) : 0; };

async function pickOther(key, p) {
  const who = PROVIDERS[p].company;
  let res;
  try { res = await fetch(ENDPOINT[p].models, { headers: headersFor(p, key) }); }
  catch { throw new GeminiError(`Нет связи с ${who}. Проверь интернет.`, 'network'); }
  if (res.status === 401 || res.status === 403) throw new GeminiError(`${who} не принял этот ключ. Проверь, что скопировала его целиком.`, 'key');
  if (!res.ok) throw new GeminiError(`${who} ответил ошибкой ${res.status}. Попробуй чуть позже.`, 'server');
  const ids = ((await res.json()).data || []).map((m) => m.id);
  if (p === 'openai') {
    const minis = ids.filter((id) => /^gpt-\d+(\.\d+)?(o)?-mini$/.test(id)).sort((a, b) => num(b) - num(a));
    return minis[0] || 'gpt-4o-mini';
  }
  if (p === 'anthropic') {
    const h = ids.filter((id) => /haiku/.test(id)).sort((a, b) => num(b.replace(/^\D+/, '')) - num(a.replace(/^\D+/, '')));
    return h[0] || 'claude-haiku-5-5';
  }
  return ids.find((id) => id === 'deepseek-flash') || ids.find((id) => /flash/.test(id)) || 'deepseek-flash';
}

async function callOther(parts, { onWait, json, timeout }, p = settings.provider) {
  const key = settings.keyFor(p), who = PROVIDERS[p].name;
  if (!key) throw new GeminiError(`Нужен ключ ${who}`, 'key');
  const M = { get model() { return settings.modelFor(p); }, set model(v) { settings.setFor(p, key, v); } };
  if (!M.model) M.model = await pickOther(key, p);
  const texts = parts.filter((x) => x.text).map((x) => x.text).join('\n\n') + (json ? '\n\nОтвет — только JSON, без пояснений и без ```.' : '');
  const imgs = parts.filter((x) => x.inline_data).map((x) => x.inline_data);
  let extra = true;
  for (let attempt = 0; attempt < 4; attempt++) {
    let body;
    if (p === 'anthropic') {
      body = { model: M.model, max_tokens: 16000, messages: [{ role: 'user', content: [
        ...imgs.map((i) => ({ type: 'image', source: { type: 'base64', media_type: i.mime_type, data: i.data } })),
        { type: 'text', text: texts }] }] };
    } else {
      body = { model: M.model, messages: [{ role: 'user', content: [
        { type: 'text', text: texts },
        ...imgs.map((i) => ({ type: 'image_url', image_url: { url: `data:${i.mime_type};base64,${i.data}` } }))] }] };
      if (json) body.response_format = { type: 'json_object' };
      if (extra && p === 'openai' && /^(gpt-5|o\d)/.test(M.model)) body.reasoning_effort = 'low';
      if (extra && p === 'deepseek') body.max_tokens = 16000;
    }
    let res;
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout);
    try { res = await fetch(ENDPOINT[p].chat, { method: 'POST', headers: headersFor(p, key), body: JSON.stringify(body), signal: ctl.signal }); }
    catch (e) {
      clearTimeout(timer);
      if (e && e.name === 'AbortError') throw new GeminiError(`${who} не ответил за ${Math.round(timeout / 1000)} сек. Попробуй ещё раз.`, 'timeout');
      throw new GeminiError(`Нет связи с ${who}. Проверь интернет.`, 'network');
    }
    clearTimeout(timer);
    let errText = '';
    if (!res.ok) { try { errText = await res.text(); } catch {} }
    if (res.status === 401 || res.status === 403) throw new GeminiError(`${who} не принял ключ. Проверь его в настройках.`, 'key');
    if (res.status === 402 || /insufficient_quota|credit balance|Insufficient Balance/i.test(errText)) throw new GeminiError(`На счёте ${who} закончились деньги. Пополни баланс на сайте ${PROVIDERS[p].company}.`, 'daily');
    if (res.status === 429 || res.status === 503 || res.status === 529) {
      const wait = Math.min(Math.max(parseInt(res.headers.get('retry-after') || '20', 10) || 20, 5), 65);
      if (attempt === 3) throw new GeminiError(`${who} сейчас перегружен. Попробуй через минуту.`, 'rate', wait);
      if (onWait) onWait(wait);
      await sleep(wait * 1000); continue;
    }
    if (res.status === 404 && attempt === 0) { M.model = await pickOther(key, p); continue; }
    if (res.status === 400 && extra && /reasoning|max_tokens|unsupported/i.test(errText)) { extra = false; continue; }
    if (!res.ok) {
      let msg = ''; try { const e = JSON.parse(errText); msg = (e.error && (e.error.message || e.error)) || ''; } catch {}
      throw new GeminiError(`${who} не смог обработать запрос (${res.status}) ${String(msg).slice(0, 160)}`, 'bad');
    }
    const data = await res.json();
    const text = p === 'anthropic'
      ? (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('')
      : ((data.choices && data.choices[0] && data.choices[0].message) || {}).content || '';
    if (!text) throw new GeminiError(`${who} вернул пустой ответ. Попробуй ещё раз.`, 'empty');
    if (!json) return text;
    try { return JSON.parse(text); } catch {
      const m = text.match(/\{[\s\S]*\}/);
      if (m) { try { return JSON.parse(m[0]); } catch {} }
      throw new GeminiError(`Не получилось прочитать ответ ${who}. Попробуй ещё раз.`, 'parse');
    }
  }
}
