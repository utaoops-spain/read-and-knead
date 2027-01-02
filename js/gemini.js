import { COMMON, DICT } from './dict.js';
// Talks to Google Gemini directly from the browser with the user's own key.
const API = 'https://generativelanguage.googleapis.com/v1beta/';
const LS_KEY = 'readknead.geminiKey';
const LS_MODEL = 'readknead.geminiModel';

export const PROVIDERS = {
  gemini: { name: 'Gemini', company: 'Google', free: true, keyUrl: 'https://aistudio.google.com/apikey', keyHint: 'AQ.…' },
  openai: { name: 'ChatGPT', company: 'OpenAI', keyUrl: 'https://platform.openai.com/api-keys', keyHint: 'sk-…' },
  anthropic: { name: 'Claude', company: 'Anthropic', keyUrl: 'https://console.anthropic.com/settings/keys', keyHint: 'sk-ant-…' }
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
  set key(v) { if (this.provider === 'gemini' && v !== this.key) ls.set('readknead.geminiOut', ''); ls.set(keyName(this.provider), v); }, // a new key has its own daily limit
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
export const geminiOut = () => ls.get('readknead.geminiOut') === ptDay();
// which AI actually answers right now
export function activeProvider() { return settings.provider === 'gemini' && geminiOut() && settings.backup ? settings.backup : settings.provider; }
export const activeName = () => PROVIDERS[activeProvider()].name;
// AI answers sometimes come back as slightly broken JSON (cut off at the end, trailing commas, ``` fences) — fix what can be fixed
export function lenientJSON(text) {
  let t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const tryParse = (x) => { try { return JSON.parse(x); } catch { try { return JSON.parse(x.replace(/,\s*([}\]])/g, '$1')); } catch { return undefined; } } };
  let v = tryParse(t); if (v !== undefined) return v;
  const a = t.indexOf('{'); if (a > 0) t = t.slice(a);
  v = tryParse(t); if (v !== undefined) return v;
  // cut off mid-way: close it after the last complete element
  const cuts = []; const stack = []; let inStr = false, esc = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{' || c === '[') stack.push(c === '{' ? '}' : ']');
    else if (c === '}' || c === ']') { stack.pop(); cuts.push([i + 1, stack.slice()]); }
    else if (c === ',') cuts.push([i, stack.slice()]);
  }
  for (let k = cuts.length - 1, n = 0; k >= 0 && n < 80; k--, n++) {
    const [i, st] = cuts[k];
    v = tryParse(t.slice(0, i) + st.reverse().join(''));
    if (v !== undefined) return v;
  }
  return undefined;
}

// background requests to free Gemini: a few at a time (it limits requests per minute)
const waiting = []; let busy = 0;
function pump() { while (busy < 3 && waiting.length) { busy++; waiting.shift()(); } }
let thinkOk = true, minimalOk = true;
export function call(parts, { onWait, json = true, temperature = 0.2, timeout = 120000, think = 'low', priority = false, free = false } = {}) {
  const run = async () => {
    if (settings.provider !== 'gemini') return callOther(parts, { onWait, json, timeout, think });
    // free: work nobody is waiting for never goes to the paid backup
    if (free && geminiOut()) throw new GeminiError('Дневной бесплатный лимит Gemini закончился.', 'daily');
    if (geminiOut() && settings.backup) return callOther(parts, { onWait, json, timeout, think }, settings.backup);
    try { return await callGemini(); } catch (e) {
      if (e && e.kind === 'daily') ls.set('readknead.geminiOut', ptDay());
      if (free) throw e;
      if (e && e.kind === 'daily' && settings.backup) return callOther(parts, { onWait, json, timeout, think }, settings.backup);
      if (e && e.kind === 'busy' && settings.backup) return callOther(parts, { onWait, json, timeout, think }, settings.backup);
      throw e;
    }
  };
  const callGemini = async () => {
    const key = settings.key;
    if (!key) throw new GeminiError('Нужен ключ Gemini', 'key');
    if (!settings.model) settings.model = await pickModel(key);
    const body = {
      contents: [{ role: 'user', parts }],
      generationConfig: Object.assign({ temperature, maxOutputTokens: 16384 }, json ? { responseMimeType: 'application/json' } : {}, thinkOk ? { thinkingConfig: { thinkingLevel: think === 'minimal' && !minimalOk ? 'low' : think } } : {})
    };
    for (let attempt = 0; attempt < 4; attempt++) {
      let res;
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout);
      try {
        res = await fetch(API + (body._model || settings.model) + ':generateContent', {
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
        if (priority) {
          // the reader is waiting: another model has its own per-minute limit, then the backup AI
          let list = []; try { list = JSON.parse(localStorage.getItem('readknead.models') || '[]'); } catch {}
          const tried = (body._busy = body._busy || [body._model || settings.model]);
          const next = list.find((m) => !tried.includes(m) && !/pro/i.test(m));
          if (next) { tried.push(next); body._model = next; continue; }
          if (settings.backup) throw new GeminiError('busy', 'busy');
        }
        if (attempt === 3) throw new GeminiError('Gemini сейчас перегружен. Попробуй через минуту.', 'rate', wait);
        if (onWait) onWait(wait);
        await sleep(wait * 1000);
        continue;
      }
      if (res.status === 404) { settings.model = await pickModel(key); continue; }
      if (res.status === 400 && thinkOk) { const t = await res.clone().text(); if (/think/i.test(t)) { if (body.generationConfig.thinkingConfig && body.generationConfig.thinkingConfig.thinkingLevel === 'minimal') { minimalOk = false; body.generationConfig.thinkingConfig.thinkingLevel = 'low'; } else { thinkOk = false; delete body.generationConfig.thinkingConfig; } continue; } }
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
      const parsed = lenientJSON(text);
      if (parsed !== undefined) return parsed;
      if (!body._reparsed) { body._reparsed = true; body.generationConfig.temperature = 0; continue; }
      throw new GeminiError('Gemini ответил с ошибкой в данных.', 'parse');
    }
  };
  if ((arguments[1] && arguments[1].priority) || activeProvider() !== 'gemini') return run();
  return new Promise((resolve, reject) => {
    waiting.push(() => run().then(resolve, reject).finally(() => { busy--; pump(); }));
    pump();
  });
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

export function explain({ word, sentence, phrase, book, whole, context }, opts) {
  const prompt = `Ты помогаешь русскоязычному читателю (уровень английского A2–B1) читать книгу на английском${book ? ` «${book}»` : ''}.
${around(context, null, [])}${SENSE}
Читатель нажал на ${phrase ? `выражение «${phrase}»` : `слово «${word}»`} в предложении:
«${sentence}»

${whole ? `Читатель сам выделил эти слова как одно выражение. Разбери их ВМЕСТЕ, как одно целое: "phrase" — ровно «${phrase}», "kind" — идиома (или выражение, если смысл складывается из слов), "lemma" — всё выражение в словарной форме (например, pull somebody's leg, give up), "lemma_ru" — его обычный перевод, "meaning" — смысл именно здесь.` : `Разбери именно это слово в этом контексте. Расширяй до выражения ТОЛЬКО если слово — часть составной формы глагола (had been waiting, would have said), фразового глагола (give up, figure out, put up with) или настоящей идиомы/сленга, смысл которых не складывается из слов (spill the beans, no way, gonna). Обычные сочетания вроде «not enough», «my mother's house» — НЕ выражения: разбирай только нажатое слово.`}
Отвечай по-русски, коротко и просто. Верни JSON:
{
 "phrase": "выражение из предложения, которое разбираешь (точно как в тексте)",
 "kind": "одно из: слово, глагол, фразовый глагол, идиома, сленг, выражение, имя",
 "lemma": "словарная форма по-английски: для глаголов инфинитив без to (went → go, running → run), фразовый глагол целиком (gave up → give up); для существительных ед. ч.",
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
 "lemma": "словарная форма по-английски (глагол — инфинитив без to, фразовый глагол целиком)",
 "lemma_ru": "перевод словарной формы",
 "meaning": "что значит именно здесь",
 "literal": "буквально, только если сильно отличается от смысла, иначе пустая строка",
 "parts": [{"text": "часть", "note": "форма: время, залог, лицо"}],
 "grammar": "1 предложение про форму, если есть что объяснить, иначе пустая строка",
 "register": "разговорное/грубое/устаревшее или пустая строка"
}]}`;
  return call([{ text: prompt }], Object.assign({ timeout: 150000, think: 'minimal' }, opts));
}

const WORDS_SPEC = `"easy": {"слово как в тексте": "перевод", ...},
 "items": [{"p": "слово или выражение точно как в тексте", "k": "слово|глагол|фразовый глагол|идиома|сленг|выражение|имя", "l": "словарная форма (глагол — инфинитив без to: went → go; у выражения и фразового глагола — всё целиком в словарной форме: gave up → give up, pulling my leg → pull somebody's leg)", "lr": "обычный словарный перевод", "m": "что значит именно в этом предложении", "g": "1 короткое предложение про форму", "pa": [["часть", "форма: время, залог"]], "lit": "буквально", "r": "разговорное/грубое"}]`;
// text around the piece being explained: the model needs the story to pick the right sense
const around = (ctx, all, piece) => {
  const t = [ctx || '', all && all.length > piece.length ? all.join('\n\n') : ''].filter(Boolean).join('\n\n');
  return t ? `Текст вокруг — только чтобы понять сюжет и контекст, его НЕ разбирай:\n<<<\n${t}\n>>>\n\n` : '';
};
const SENSE = `Если у слова несколько значений (буквальное, сленговое, кулинарное, переносное), выбирай то, что подходит по сюжету и ситуации в тексте вокруг, а не самое частое.`;
// only the dictionary words that occur in this text: keeps each request small
const dictLine = (text) => { const have = new Set(String(text).toLowerCase().match(/[\p{L}\p{M}]+/gu) || []); return [...DICT].filter(([w]) => have.has(w)).map(([w, t]) => `${w}=${t}`).join('; ') || '—'; };
const wordsRules = (text) => `Правила разбора:
- Слова с большой буквы не в начале предложения (кроме «I») — обычно имена и прозвища (Sweet Dio): выписывай их в "items" с "k": "имя" и поясни, кто это, а не переводи по словарю.
- Сначала прочитай предложение целиком и пойми его смысл. Значение слова бери из контекста, а не из словаря: имя персонажа — имя, иностранное слово — его перевод, опечатка распознавания — то слово, которое имелось в виду.
- У читателя есть словарик частых слов (слово=перевод): ${dictLine(text)}.
  Слово из словарика НЕ выписывай, только если словарный перевод точно подходит здесь. Если здесь у него другой смысл — обязательно выпиши его в "items" с правильным "m".
- "easy": простые слова, у которых обычный перевод и есть смысл здесь (существительные, прилагательные, наречия в начальной форме) — «слово: перевод».
- "items": всё остальное: глаголы в любой форме, кроме инфинитива (включая -ing, -ed и неправильные формы: went, caught, written); фразовые глаголы; слова, у которых здесь особый или переносный смысл; имена; сленг; разговорные и грубые слова. Каждая словоформа один раз.
  "lr" — обязательно: обычный словарный перевод начальной формы. "m" — обязательно: смысл именно в этом предложении с учётом контекста (может совпадать с "lr").
  Остальные поля только непустые: "g" и "pa" — для глаголов в сложной форме (had been waiting, was told, would have known) и неправильных глаголов в прошедшем (went, caught), "lit" — если буквальный смысл сильно отличается, "r" — если слово разговорное или грубое.
- Фразовые глаголы (give up, run into, put up with, sleep in) — ВСЕГДА одним элементом "items" целиком, а не по словам: "k": "фразовый глагол", "p" — как в тексте (если разорван дополнением — turned it off — тоже как в тексте), "l" — в словарной форме (give up).
- Устойчивые выражения и идиомы, смысл которых не складывается из слов (pull someone's leg, kick the bucket, spill the beans, no way, gonna), — ОБЯЗАТЕЛЬНО отдельным элементом "items" целиком, в дополнение к отдельным словам: "k": "идиома", "p" — слова выражения подряд, как они стоят в тексте, "l" — выражение в словарной форме (pull somebody's leg; overslept → oversleep), "lr" и "m" — его смысл, "lit" — буквально. Обычные сочетания («not enough») как выражения не выписывай.
- Всё по-русски и коротко: перевод — 1–4 слова.`;

// compact answer → the word list the reader uses
function expand(res) {
  const r = res || {}, words = [];
  (Array.isArray(r.items) ? r.items : []).forEach((x) => {
    if (!x || !(x.p || x.phrase) || !(x.m || x.meaning || x.lr)) return;
    words.push({ phrase: x.p || x.phrase, kind: x.k || x.kind || 'слово', lemma: x.l || x.lemma || '', lemma_ru: x.lr || x.lemma_ru || '', meaning: x.m || x.meaning || '', literal: x.lit || '', grammar: x.g || x.grammar || '', register: x.r || x.register || '', parts: (Array.isArray(x.pa) ? x.pa : []).map((q) => (Array.isArray(q) ? { text: q[0], note: q[1] || '' } : q)).filter((q) => q && q.text) });
  });
  const seen = new Set(words.map((w) => w.phrase.toLowerCase()));
  Object.entries(r.easy && typeof r.easy === 'object' ? r.easy : {}).forEach(([w, m]) => {
    if (seen.has(w.toLowerCase())) return; seen.add(w.toLowerCase());
    words.push({ phrase: w, kind: 'слово', lemma: '', lemma_ru: '', meaning: String(m), literal: '', grammar: '', register: '', parts: [] });
  });
  Object.entries(r.simple && typeof r.simple === 'object' ? r.simple : {}).forEach(([w, m]) => {
    if (seen.has(w.toLowerCase())) return;
    words.push({ phrase: w, kind: 'слово', lemma: '', lemma_ru: '', meaning: String(m), literal: '', grammar: '', register: '', parts: [] });
  });
  if (Array.isArray(r.words)) r.words.forEach((x) => x && x.phrase && !seen.has(x.phrase.toLowerCase()) && words.push(x));
  return words;
}
// what the reader knows about the book: her own notes and terms collected while reading
let bookNotes = '';
export const notesOf = (b) => (b ? [b.summary ? 'Краткое содержание прочитанного: ' + b.summary : '', b.notes ? 'Заметки читателя (это точно верно, опирайся на них): ' + b.notes : '', b.gloss && b.gloss.length ? 'Слова и выражения этой книги, которые уже встречались:\n' + b.gloss.join('\n') : ''].filter(Boolean).join('\n') : '');
export function setBookNotes(b) { bookNotes = notesOf(b); }
const intro = (book, notes = bookNotes) => `Ты помогаешь русскоязычному читателю (уровень английского A2–B1) читать книгу на английском${book ? ` «${book}»` : ''}.${notes ? `\nО книге:\n${notes}\nТермины и выражения из этого списка переводи именно так, как в нём сказано.` : ''}`;

// photo → just the text (short answer, fast). Messenger chats come back as separate messages with their side,
// and a page that has them is read once more, bigger and more carefully (opts.chat)
export async function ocrPage(imagePart, book, opts = {}) {
  const { chat, retry, ...ask } = opts;
  const t = await call([{ text: `${intro(book, opts.notes)}
На фото — страница книги. Перепиши текст точно: без перевода и исправлений, без колонтитулов и номера страницы, слова с переносом через дефис склей, сохрани абзацы и диалоговые тире. Подписи к картинкам и текст в рамочках — отдельными абзацами в том месте, где они стоят.
- Страница может быть снята под углом или изогнута: веди каждую строку по её наклону, не перескакивай на соседнюю.
- Если сбоку в кадр попал край соседней страницы с обрезанными строками, пропусти его целиком. Если видны две страницы полностью — сначала вся левая, потом вся правая.
- На странице может быть переписка из мессенджера, SMS или чата: пузыри, рамки, цветные плашки, сообщения слева и справа или строки с именами. Одно сообщение (один пузырь) — один элемент списка, со всеми его строками. Иди сверху вниз по порядку сообщений и никогда не соединяй текст из разных пузырей, даже если они стоят на одной высоте. Обычный текст до и после переписки — обычные абзацы.
- Сообщение записывай не строкой, а объектом {"msg": "текст сообщения", "side": "left" или "right" — у какого края страницы оно стоит ("" — если сторон нет), "from": "имя отправителя, если оно напечатано отдельно от текста, иначе пустая строка"}. Имя внутри самого сообщения оставь в "msg". Время, дату и галочки о прочтении не переписывай, эмодзи оставь, картинки пропусти.
- Обычный диалог в кавычках (“…”, ‘…’) или через тире — это НЕ переписка; кавычки оставь как в книге.
- Записка, письмо, открытка, список, меню, рецепт, объявление, вывеска — текст, который в книге выделен рамкой, фоном или рукописным шрифтом как отдельный предмет: один объект {"note": "весь текст записки"}, строки внутри разделяй переводом строки \\n там, где новая строка важна (обращение, пункт списка, подпись); просто перенесённые по ширине строки склей.
- Таблица, расписание, анкета: один объект {"table": [["ячейка", "ячейка"], ["ячейка", "ячейка"]]} — по строкам, пустую ячейку пиши как "".
Верни JSON: {"number": номер страницы, если виден, иначе null, "paragraphs": ["абзац", {"msg": "...", "side": "left", "from": ""}, {"note": "..."}, ...]}
Если на фото нет страницы книги — верни пустой список.${retry ? '\nВнимательно: если на фото есть хоть какой-то текст книги, перепиши его, даже если фото нечёткое или под углом.' : ''}${chat ? '\nНа этой странице точно есть переписка, записка или таблица. Сначала найди все её части и их порядок сверху вниз, потом перепиши каждую отдельно и проверь, что получился связный текст.' : ''}` }, imagePart], Object.assign({ timeout: 90000, think: chat ? 'low' : 'minimal' }, ask));
  return Object.assign({ number: t && t.number }, splitChat(t && t.paragraphs));
}
// the answer's paragraphs → plain strings (everything else in the app works with them) + who stands where:
// chat[i] is 0 for ordinary text, { side: 'l' | 'r', from } for a message, { kind: 'note' } for a note (lines split by \n)
// or { kind: 'table' } (rows split by \n, cells by ' | '); no chat at all on ordinary pages
export function splitChat(list) {
  const paragraphs = [], chat = [];
  (Array.isArray(list) ? list : []).forEach((x) => {
    if (x && typeof x === 'object' && (x.note || x.table)) {
      const line = (c) => String(c ?? '').replace(/\s*[|\n]\s*/g, ' ').trim();
      const body = x.table ? (Array.isArray(x.table) ? x.table : []).map((r) => (Array.isArray(r) ? r : [r]).map(line).join(' | ')).filter((r) => /[^\s|]/.test(r)).join('\n')
        : (Array.isArray(x.note) ? x.note.join('\n') : String(x.note)).replace(/\\n/g, '\n').trim();
      if (body) { paragraphs.push(body); chat.push({ kind: x.table ? 'table' : 'note' }); }
      return;
    }
    const isMsg = !!x && typeof x === 'object';
    const text = String((isMsg ? x.msg || x.text : x) || '').trim();
    if (!text) return;
    paragraphs.push(text);
    chat.push(isMsg ? { side: /^r/i.test(x.side || '') ? 'r' : 'l', from: String(x.from || '').trim() } : 0);
  });
  return chat.some(Boolean) ? { paragraphs, chat } : { paragraphs };
}
export async function shrink(file, maxSide = 1600) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
}
// small preview for the list of photos: full-size pictures there make the screen freeze
export const thumbnail = (file) => shrink(file, 320);

// photo of a page → text, paragraph translations and every word, so later taps need no requests
export async function readPage(imagePart, book, opts) {
  if (activeProvider() !== 'gemini') {
    // paid AI: first the text (quick), then the words in parallel pieces
    const t = await call([{ text: `${intro(book)}
На фото — страница книги. Перепиши текст точно: без перевода и исправлений, без колонтитулов и номера страницы, слова с переносом через дефис склей, сохрани абзацы и диалоговые тире.
Верни JSON: {"number": номер страницы, если виден, иначе null, "paragraphs": ["абзац", ...]}
Если на фото нет страницы книги — верни пустые списки.` }, imagePart], Object.assign({ timeout: 120000, think: 'minimal' }, opts));
    const paragraphs = (t && t.paragraphs) || [];
    const w = paragraphs.length ? await readText(paragraphs, book, opts) : { words: [] };
    return { number: t && t.number, paragraphs, tr: [], words: w.words };
  }
  const res = await call([{ text: `${intro(book)}
На фото — страница книги. Сделай за один раз всё, чтобы потом читатель мог нажимать на любое слово без новых запросов.
1) Перепиши текст страницы точно: без перевода, без исправлений. Без колонтитулов и номера страницы. Слова с переносом через дефис в конце строки склей. Сохрани абзацы и диалоговые тире.
2) Разбери слова страницы.

${wordsRules('')}

Верни JSON:
{"number": номер страницы, если виден, иначе null, "paragraphs": ["абзац по-английски", ...],
 ${WORDS_SPEC}}
Если на фото нет страницы книги — верни пустые списки.` }, imagePart], Object.assign({ timeout: 180000 }, opts));
  return { number: res && res.number, paragraphs: (res && res.paragraphs) || [], tr: [], words: expand(res) };
}

// the story so far, from all the recognised text: gives every later request the book's context
export async function summarizeBook(text, old, book, opts = {}) {
  const res = await call([{ text: `${intro(book, opts.notes)}
${old ? `Краткое содержание до этого места:\n${old}\n\n` : ''}Вот следующие страницы книги:
<<<
${text}
>>>
Обнови краткое содержание книги так, чтобы оно помогало правильно переводить дальше: о чём книга, где и с кем происходит действие, кто есть кто (имена, прозвища, кто кому кем приходится), особые термины, названия и прозвища, которые встречаются в книге, и что они значат именно в ней (команды, места, блюда, шутки). До 250 слов, по-русски, без пересказа мелких событий.
Верни JSON: {"summary": "..."}` }], Object.assign({ timeout: 150000, think: 'minimal' }, opts));
  return String((res && res.summary) || '').trim();
}

// text of a page → paragraph translations and every word. Paid AIs get it in parallel pieces.
export async function readText(paragraphs, book, opts = {}) {
  const one = (ps) => call([{ text: `${intro(book, opts.notes)}
${around(opts.context, paragraphs, ps)}${SENSE}
Вот текст. Разбери слова, чтобы потом читатель мог нажимать на любое слово без новых запросов.

"""
${ps.join('\n\n')}
"""

${wordsRules(ps.join(' '))}

Верни JSON:
{${WORDS_SPEC}}` }], Object.assign({ timeout: 150000, think: 'minimal' }, opts));
  const groups = [];
  {
    // pieces of about 260 words (usually the whole page), by whole paragraphs
    let cur = [], n = 0;
    paragraphs.forEach((p) => { const k = p.split(/\s+/).length; if (cur.length && n + k > 260) { groups.push(cur); cur = []; n = 0; } cur.push(p); n += k; });
    if (cur.length) groups.push(cur);
  }
  const settled = await Promise.allSettled(groups.map(one));
  if (!settled.some((x) => x.status === 'fulfilled')) throw settled[0].reason;
  const parts = settled.map((x) => (x.status === 'fulfilled' ? x.value : null));
  const words = [], seen = new Set();
  parts.forEach((res) => {
    expand(res).forEach((w) => { const k = w.phrase.toLowerCase(); if (!seen.has(k)) { seen.add(k); words.push(w); } });
  });
  return { words };
}

// words the first pass skipped: a short follow-up just for them
export async function readMissing(list, paragraphs, book, opts = {}) {
  const res = await call([{ text: `${intro(book, opts.notes)}
${around(opts.context, null, [])}${SENSE}
Вот текст:
"""
${paragraphs.join('\n\n')}
"""
Разбери ТОЛЬКО эти слова из текста, каждое обязательно: ${list.join(', ')}.
Сокращения и аббревиатуры расшифруй (например, GP — general practitioner, терапевт; ASAP — as soon as possible, как можно скорее). Сокращённые формы (she'd, gonna, y'all) раскрой полностью. Имена собственные — кто или что это.
"easy" — если хватает перевода, "items" — если нужен разбор (глагол в изменённой форме, фразовый глагол, особый смысл, сленг).

Верни JSON:
{${WORDS_SPEC}}` }], Object.assign({ timeout: 90000, think: 'minimal' }, opts));
  return expand(res);
}

// the reader says the meaning doesn't fit: the senses this word has, the likeliest here first
export async function otherMeanings({ word, lemma, sentence, meaning, book, context }, opts = {}) {
  const res = await call([{ text: `${intro(book, opts.notes)}
${around(context, null, [])}Читатель нажал на «${word}»${lemma && lemma.toLowerCase() !== String(word).toLowerCase() ? ` (словарная форма — «${lemma}»)` : ''} в предложении:
«${sentence}»
Сейчас показан перевод «${meaning}», и читателю кажется, что он не подходит.
Дай от 3 до 6 РАЗНЫХ значений этого слова или выражения. Первым — то, которое лучше всего подходит в этом предложении, дальше остальные употребительные. Не повторяй одно и то же синонимами и не придумывай значений, которых у слова нет; если их меньше трёх, дай сколько есть. Глаголы — в инфинитиве.
Верни JSON: {"items": [{"m": "значение по-русски, 1–4 слова", "ex": "короткий пример по-английски, где слово употреблено именно так, до 7 слов"}]}` }], Object.assign({ timeout: 60000, think: 'low' }, opts));
  const seen = new Set();
  return (res && Array.isArray(res.items) ? res.items : []).map((x) => ({ m: String((x && x.m) || '').trim(), ex: String((x && x.ex) || '').trim() }))
    .filter((x) => x.m && !seen.has(x.m.toLowerCase()) && seen.add(x.m.toLowerCase())).slice(0, 6);
}

// Every translation comes with its paragraph's number and first words: one skipped or joined paragraph
// must not move all the next ones up. What can't be placed for sure is left empty
const plainText = (x) => (String(x || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).join('');
export function placeTranslations(paragraphs, list) {
  const out = paragraphs.map(() => ''), items = Array.isArray(list) ? list : [], src = paragraphs.map(plainText);
  const fits = (i, s) => i >= 0 && i < src.length && !out[i] && (src[i].startsWith(s) || (src[i] && s.startsWith(src[i])));
  items.forEach((x, k) => {
    if (!x || typeof x !== 'object') { if (items.length === src.length) out[k] = String(x || ''); return; }
    const t = String(x.t || '').trim(), s = plainText(x.s), n = (+x.n || 0) - 1; if (!t) return;
    let i = -1;
    if (!s) i = n >= 0 && n < src.length && !out[n] && (!src[n] || items.length === src.length) ? n : -1;
    else if (fits(n, s)) i = n;
    else src.forEach((_, j) => { if (fits(j, s) && (i < 0 || Math.abs(j - n) < Math.abs(i - n))) i = j; }); // the nearest paragraph that begins so
    if (i >= 0) out[i] = t;
  });
  // two paragraphs joined in one answer: the next one is empty and this one is too long — neither is right
  for (let i = 0; i < out.length - 1; i++) if (out[i] && !out[i + 1] && src[i + 1] && out[i].length > paragraphs[i].length * 1.9 + 25) out[i] = '';
  return out;
}

// paragraph translations, made in the background after the words
export async function translatePage(paragraphs, book, opts = {}) {
  const res = await call([{ text: `${intro(book, opts.notes)}
${around(opts.context, null, [])}${SENSE}
Переведи каждый абзац на русский — естественно, как в хорошем художественном переводе. Абзацев: ${paragraphs.length}.

${paragraphs.map((p, i) => `[${i + 1}] ${p}`).join('\n\n')}

Ещё в "ex" выпиши фразовые глаголы и устойчивые выражения и идиомы из текста, смысл которых не складывается из слов (gave up, pulling my leg, kicked the bucket, slept in), — если есть.
Ещё в "gl" выпиши новые для списка «О книге» имена, прозвища, места и особые термины этой книги, которые будут встречаться дальше — каждый одной короткой строкой «как в тексте по-английски — что это в книге». Только если есть.
Верни JSON: {"gl": ["...", ...], "tr": [{"n": номер абзаца из квадратных скобок, "s": "первые 3–4 слова этого абзаца точно как в тексте", "t": "перевод только этого абзаца"}, ...], "ex": [{"p": "слова выражения подряд, точно как в тексте", "l": "словарная форма выражения", "lr": "обычный перевод", "m": "смысл здесь", "lit": "буквально"}]} — в "tr" каждый абзац отдельно, ровно ${paragraphs.length}: не соединяй соседние, не дели и не пропускай даже самые короткие.` }], Object.assign({ timeout: 120000, think: 'minimal' }, opts));
  const tr = placeTranslations(paragraphs, res && res.tr);
  // skipped or joined paragraphs: ask once more only for them
  const miss = tr.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0 && /\p{L}/u.test(paragraphs[i]));
  if (miss.length && miss.length < paragraphs.length && !opts.again) {
    const more = await translatePage(miss.map((i) => paragraphs[i]), book, Object.assign({}, opts, { again: true })).catch(() => []);
    miss.forEach((i, k) => { tr[i] = more[k] || ''; });
  }
  tr.gl = (res && Array.isArray(res.gl) ? res.gl : []).map(String).filter((x) => x.length > 3 && x.length < 140);
  tr.ex = (res && Array.isArray(res.ex) ? res.ex : []).filter((x) => x && x.p && /\s/.test(String(x.p).trim()) && (x.m || x.lr))
    .map((x) => ({ phrase: String(x.p).trim(), kind: 'идиома', lemma: x.l || '', lemma_ru: x.lr || '', meaning: x.m || x.lr || '', literal: x.lit || '', grammar: '', register: '', parts: [] }));
  return tr;
}

/* ---------- paid providers: ChatGPT, Claude (user's own key, straight from the browser) ---------- */
const ENDPOINT = {
  openai: { chat: 'https://api.openai.com/v1/chat/completions', models: 'https://api.openai.com/v1/models' },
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
  return ids[0] || '';
}

async function callOther(parts, { onWait, json, timeout, think }, p = settings.provider) {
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
      if (extra && p === 'openai' && /^(gpt-5|o\d)/.test(M.model)) body.reasoning_effort = think === 'minimal' ? 'minimal' : 'low';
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
    const parsed = lenientJSON(text);
    if (parsed !== undefined) return parsed;
    if (attempt < 3) continue;
    throw new GeminiError(`${who} ответил с ошибкой в данных.`, 'parse');
  }
}
