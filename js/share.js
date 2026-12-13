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
function scallops(ctx, y, W, color) {
  ctx.fillStyle = color;
  for (let x = 0; x <= W + 40; x += 40) { ctx.beginPath(); ctx.arc(x + 20, y, 20, 0, Math.PI); ctx.fill(); }
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

async function fontsReady() {
  try { await Promise.all(['400 80px "Yeseva One"', '700 40px Manrope', 'italic 400 40px Lora'].map((f) => document.fonts.load(f))); } catch {}
}
function header(ctx, W, title) {
  ctx.fillStyle = C.rasp; ctx.fillRect(0, 0, W, 190);
  scallops(ctx, 190, W, C.rasp);
  ctx.fillStyle = C.gold; ctx.font = '400 34px "Yeseva One"'; ctx.textAlign = 'left';
  ctx.fillText('MIL', 70, 92); ctx.fillStyle = C.cream; ctx.font = '400 54px "Yeseva One"'; ctx.fillText('HOJAS', 70, 150);
  ctx.textAlign = 'right'; ctx.fillStyle = '#FFE6EE'; ctx.font = '700 32px Manrope'; ctx.fillText(title, W - 70, 132);
  ctx.textAlign = 'left';
}
function footer(ctx, W, H) {
  ctx.fillStyle = C.muted; ctx.font = '600 28px Manrope'; ctx.textAlign = 'center';
  ctx.fillText('Читаю по-английски в Read&Knead · ' + SITE, W / 2, H - 56); ctx.textAlign = 'left';
}
const toBlob = (cv) => new Promise((r) => cv.toBlob(r, 'image/png'));

// one word, 1080×1350
export async function wordCard(w) {
  await fontsReady();
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = C.cream; ctx.fillRect(0, 0, W, H);
  header(ctx, W, 'прикольное слово');
  // lay out twice: first to measure, then centered between the header and the footer
  const lay = (y, draw) => {
    if (draw) cherry(ctx, W - 150, y - 40, 46);
    ctx.font = '400 120px "Yeseva One"';
    wrap(ctx, w.word || w.phrase, W - 260).forEach((l) => { if (draw) { ctx.fillStyle = C.rasp; ctx.fillText(l, 70, y); } y += 130; });
    if (w.kind) { ctx.font = '700 30px Manrope'; const tw = ctx.measureText(w.kind).width; if (draw) { ctx.fillStyle = '#FBE3EB'; roundRect(ctx, 70, y - 30, tw + 40, 52, 26); ctx.fill(); ctx.fillStyle = C.deep; ctx.fillText(w.kind, 90, y + 6); } y += 90; }
    ctx.font = '700 60px Manrope';
    wrap(ctx, w.meaning, W - 140).slice(0, 3).forEach((l) => { if (draw) { ctx.fillStyle = C.choc; ctx.fillText(l, 70, y); } y += 74; });
    if (w.form) { y += 10; ctx.font = '600 36px Manrope'; wrap(ctx, `в книге: ${w.form}${w.formMeaning ? ' — ' + w.formMeaning : ''}`, W - 140).slice(0, 2).forEach((l) => { if (draw) { ctx.fillStyle = C.muted; ctx.fillText(l, 70, y); } y += 48; }); }
    if (w.sentence) {
      y += 30; ctx.font = 'italic 400 42px Lora';
      const lines = wrap(ctx, w.sentence, W - 220).slice(0, 6), bh = lines.length * 58 + 50;
      if (draw) { ctx.fillStyle = '#fff'; roundRect(ctx, 70, y, W - 140, bh, 36); ctx.fill(); ctx.fillStyle = C.choc; lines.forEach((l, i) => ctx.fillText(l, 110, y + 70 + i * 58)); }
      y += bh;
    }
    return y;
  };
  const top = 240, bottom = H - 110, h = lay(0, false) + 100;
  lay(top + Math.max(0, (bottom - top - h) / 2) + 100, true);
  footer(ctx, W, H);
  return toBlob(cv);
}

// a set of words, 1080×1350 (up to 9 per picture)
export async function setCard(list) {
  await fontsReady();
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = C.cream; ctx.fillRect(0, 0, W, H);
  header(ctx, W, 'прикольные слова');
  const rows = list.slice(0, 9), rh = Math.min(112, (H - 420) / Math.max(rows.length, 1));
  let y = 250 + Math.max(0, (H - 110 - 250 - rows.length * rh - (list.length > 9 ? 50 : 0)) / 2);
  rows.forEach((w, i) => {
    ctx.fillStyle = '#fff'; roundRect(ctx, 60, y, W - 120, rh - 16, 28); ctx.fill();
    cherry(ctx, 110, y + rh / 2 + 4, 18);
    ctx.fillStyle = C.rasp; ctx.font = '400 46px "Yeseva One"';
    const word = w.word || w.phrase; ctx.fillText(word, 150, y + rh / 2 + 8);
    const ww = ctx.measureText(word).width;
    ctx.fillStyle = C.choc; ctx.font = '600 34px Manrope';
    const m = wrap(ctx, '— ' + w.meaning, W - 230 - ww)[0] || '';
    ctx.fillText(m, 170 + ww, y + rh / 2 + 6);
    y += rh;
  });
  if (list.length > 9) { ctx.fillStyle = C.muted; ctx.font = '600 30px Manrope'; ctx.fillText(`и ещё ${list.length - 9}…`, 70, y + 30); }
  footer(ctx, W, H);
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
