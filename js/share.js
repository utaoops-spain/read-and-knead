// Sharing "cool" words with friends: a picture card (PNG) or plain text, one word or a set.
const C = { rasp: '#C4185C', deep: '#8E0F42', cream: '#FFF4E6', gold: '#E8B964', choc: '#3D1A14', pink: '#F4B6C9', muted: '#8a5a52' };
const SITE = 'read-and-knead.pages.dev';

export function wordText(w) {
  const lines = [`🍒 ${w.word || w.phrase} — ${w.meaning}`];
  if (w.form) lines.push(`в книге: ${w.form}${w.formMeaning ? ' — ' + w.formMeaning : ''}`);
  if (w.sentence) lines.push(`«${w.sentence}»`);
  return lines.join('\n');
}
export function setText(list) {
  return ['Прикольные английские слова 🍒', '', ...list.map((w) => `• ${w.word || w.phrase} — ${w.meaning}`), '', `Читаю по-английски в Read&Knead · ${SITE}`].join('\n');
}

// wrap text into lines that fit maxW
function wrap(ctx, text, maxW) {
  const words = String(text || '').split(/\s+/), lines = [];
  let cur = '';
  words.forEach((w) => { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
  if (cur) lines.push(cur);
  return lines;
}
function cherry(ctx, x, y, q) {
  ctx.save();
  ctx.strokeStyle = '#5A2418'; ctx.lineWidth = q * .12; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x + q * .06, y - q * .55); ctx.quadraticCurveTo(x + q * .16, y - q * 1.9, x + q * 1.1, y - q * 2.35); ctx.stroke();
  ctx.fillStyle = '#B0103F';
  const P = (u, v) => [x + u * q, y + v * q];
  ctx.beginPath(); ctx.moveTo(x + q * .06, y - q * .62);
  ctx.bezierCurveTo(...P(-.3, -1.02), ...P(-1.02, -.92), ...P(-1, -.08));
  ctx.bezierCurveTo(...P(-.97, .7), ...P(-.42, 1), ...P(.02, .98));
  ctx.bezierCurveTo(...P(.46, 1), ...P(.98, .7), ...P(1, -.08));
  ctx.bezierCurveTo(...P(1.02, -.9), ...P(.4, -1.02), x + q * .06, y - q * .62);
  ctx.fill();
  ctx.fillStyle = '#FFD6E2'; ctx.beginPath(); ctx.ellipse(x - q * .42, y - q * .3, q * .2, q * .11, -.52, 0, 7); ctx.fill();
  ctx.restore();
}
function scallops(ctx, y, W, color, r = 20) {
  ctx.fillStyle = color;
  for (let x = 0; x <= W + 2 * r; x += 2 * r) { ctx.beginPath(); ctx.arc(x + r, y, r, 0, Math.PI); ctx.fill(); }
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

async function fontsReady() {
  try { await Promise.all(['400 80px "Yeseva One"', '700 40px Manrope', 'italic 400 40px Lora'].map((f) => document.fonts.load(f))); } catch {}
}
// story picture: a plain raspberry band with scallops on top and at the bottom, no logo or text
// (the top and bottom 250px are covered by the stories interface, so content stays in between)
const W = 1080, H = 1920, SAFE_T = 280, SAFE_B = H - 280;
function pattern(ctx) {
  ctx.save(); ctx.globalAlpha = .16;
  for (let r = 0, y = 265; y < H - 200; r++, y += 150) {
    for (let x = (r % 2 ? 150 : 60); x < W + 40; x += 180) {
      ctx.save(); ctx.translate(x, y); ctx.rotate((r % 2 ? -1 : 1) * .18); cherry(ctx, 0, 0, 22); ctx.restore();
    }
  }
  ctx.restore();
}
function frame(ctx) {
  ctx.fillStyle = C.cream; ctx.fillRect(0, 0, W, H);
  pattern(ctx);
  // bigger scallops, the same overall height of the bands
  const R2 = 40, band = 130;
  ctx.fillStyle = C.rasp; ctx.fillRect(0, 0, W, band); scallops(ctx, band, W, C.rasp, R2);
  ctx.fillRect(0, H - band, W, band);
  ctx.save(); ctx.translate(0, H - band); ctx.scale(1, -1); scallops(ctx, 0, W, C.rasp, R2); ctx.restore();
}
const toBlob = (cv) => new Promise((r) => cv.toBlob(r, 'image/png'));

// one word, a 1080×1920 story
export async function wordCard(w) {
  await fontsReady();
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  frame(ctx);
  // lay out twice: first to measure, then centered between the header and the footer
  const lay = (y, draw) => {
    ctx.font = '400 120px "Yeseva One"';
    wrap(ctx, w.word || w.phrase, W - 220).forEach((l) => { if (draw) { ctx.fillStyle = C.rasp; ctx.fillText(l, 110, y); } y += 130; });
    if (w.kind) { ctx.font = '700 30px Manrope'; const tw = ctx.measureText(w.kind).width; if (draw) { ctx.fillStyle = '#FBE3EB'; roundRect(ctx, 110, y - 30, tw + 40, 52, 26); ctx.fill(); ctx.fillStyle = C.deep; ctx.fillText(w.kind, 130, y + 6); } y += 90; }
    ctx.font = '700 60px Manrope';
    wrap(ctx, w.meaning, W - 220).slice(0, 3).forEach((l) => { if (draw) { ctx.fillStyle = C.choc; ctx.fillText(l, 110, y); } y += 74; });
    if (w.form) { y += 10; ctx.font = '600 36px Manrope'; wrap(ctx, `в книге: ${w.form}${w.formMeaning ? ' — ' + w.formMeaning : ''}`, W - 220).slice(0, 2).forEach((l) => { if (draw) { ctx.fillStyle = C.muted; ctx.fillText(l, 110, y); } y += 48; }); }
    if (w.sentence) {
      y += 30; ctx.font = 'italic 400 42px Lora';
      const lines = wrap(ctx, w.sentence, W - 300).slice(0, 6), bh = lines.length * 58 + 50;
      if (draw) { ctx.fillStyle = C.cream; roundRect(ctx, 100, y, W - 200, bh, 30); ctx.fill(); ctx.fillStyle = C.choc; lines.forEach((l, i) => ctx.fillText(l, 140, y + 70 + i * 58)); }
      y += bh;
    }
    return y;
  };
  // everything sits on one white card over the cherry pattern
  const h = lay(0, false) + 150 + 60, top = SAFE_T + Math.max(0, (SAFE_B - SAFE_T - h) / 2);
  ctx.fillStyle = '#fff'; roundRect(ctx, 60, top, W - 120, h, 48); ctx.fill();
  lay(top + 150, true);
  return toBlob(cv);
}

// a set of words, a 1080×1920 story (up to 12 per picture)
export async function setCard(list) {
  await fontsReady();
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  frame(ctx);
  const rows = list.slice(0, 12), rh = Math.min(170, (SAFE_B - SAFE_T - 60) / Math.max(rows.length, 1));
  const fw = Math.round(rh * .38), fm = Math.round(rh * .28); // fewer words, bigger letters
  let y = SAFE_T + Math.max(0, (SAFE_B - SAFE_T - rows.length * rh - (list.length > 12 ? 50 : 0)) / 2);
  rows.forEach((w, i) => {
    ctx.fillStyle = '#fff'; roundRect(ctx, 60, y, W - 120, rh - 16, 28); ctx.fill();
    const cy = y + (rh - 16) / 2; // middle of the plate: text and cherry centre on it
    ctx.textBaseline = 'middle';
    const word = w.word || w.phrase;
    // a long expression (pull somebody's leg) shrinks to fit the plate
    let f1 = fw; ctx.font = `400 ${f1}px "Yeseva One"`;
    while (f1 > 24 && ctx.measureText(word).width > W - 184) { f1 -= 2; ctx.font = `400 ${f1}px "Yeseva One"`; }
    const ww = ctx.measureText(word).width;
    ctx.font = `600 ${fm}px Manrope`;
    const mean = '— ' + w.meaning, oneLine = ctx.measureText(mean).width <= W - 184 - ww;
    // no room for the meaning next to the word: the meaning goes on a second line under it
    const yw = oneLine ? cy : cy - fm * .55, ym = oneLine ? cy : cy + f1 * .5;
    ctx.fillStyle = C.rasp; ctx.font = `400 ${f1}px "Yeseva One"`; ctx.fillText(word, 104, yw);
    ctx.fillStyle = C.choc; ctx.font = `600 ${oneLine ? fm : Math.round(fm * .85)}px Manrope`;
    const ls = wrap(ctx, oneLine ? mean : w.meaning, oneLine ? W - 184 - ww : W - 184);
    ctx.fillText((ls[0] || '') + (ls.length > 1 ? '…' : ''), oneLine ? 124 + ww : 104, ym);
    ctx.textBaseline = 'alphabetic';
    y += rh;
  });
  if (list.length > 12) { ctx.fillStyle = C.muted; ctx.font = '600 30px Manrope'; ctx.fillText(`и ещё ${list.length - 12}…`, 70, y + 30); }
  return toBlob(cv);
}

// share a picture through the phone's share sheet, or save it
export async function shareImage(blob, name) {
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'saved';
}
export async function shareText(text) {
  if (navigator.share) { try { await navigator.share({ text }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; } }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch { return 'fail'; }
}
