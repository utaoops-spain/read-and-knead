// Reading EPUB files on the device: unzip (the browser's own inflate), find the chapters in reading
// order, and turn them into plain paragraphs. No AI, nothing leaves the device here.

// --- a small zip reader: central directory -> entries; stored or deflated data
async function unzip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Это не похоже на файл EPUB');
  const n = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const files = new Map();
  for (let k = 0; k < n; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true);
    const nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    files.set(name, { method, csize, off });
    p += 46 + nl + el + cl;
  }
  const read = async (name) => {
    const f = files.get(name) || files.get(decodeURIComponent(name));
    if (!f) return null;
    const lh = f.off, start = lh + 30 + v.getUint16(lh + 26, true) + v.getUint16(lh + 28, true);
    const data = u8.subarray(start, start + f.csize);
    if (f.method === 0) return data;
    if (f.method !== 8) throw new Error('Не получилось распаковать файл');
    const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(ds).arrayBuffer());
  };
  return { names: [...files.keys()], read, text: async (name) => { const d = await read(name); return d ? dec.decode(d) : null; } };
}

const join = (base, rel) => {
  const parts = (base.includes('/') ? base.slice(0, base.lastIndexOf('/') + 1) : '').concat(rel).split('/');
  const out = [];
  parts.forEach((x) => { if (x === '..') out.pop(); else if (x && x !== '.') out.push(x); });
  return out.join('/');
};
const clean = (t) => t.replace(/\s+/g, ' ').replace(/­/g, '').trim();

// a chapter's XHTML -> its paragraphs, headings included, notes and scripts left out
function paragraphsOf(xhtml) {
  const doc = new DOMParser().parseFromString(xhtml, /<\?xml|xmlns=/.test(xhtml) ? 'application/xhtml+xml' : 'text/html');
  const body = doc.body || doc.querySelector('body') || doc.documentElement;
  if (!body || doc.querySelector('parsererror')) return [];
  body.querySelectorAll('script,style,sup.noteref,a[epub\\:type="noteref"],aside').forEach((x) => x.remove());
  const out = [];
  const walk = (el) => {
    for (const c of el.children) {
      const tag = c.tagName.toLowerCase().replace(/^.*:/, '');
      if (/^(p|h[1-6]|li|blockquote|pre|dt|dd)$/.test(tag) || (tag === 'div' && ![...c.children].some((x) => /^(p|div|h[1-6]|ul|ol|blockquote|table)$/i.test(x.tagName.replace(/^.*:/, ''))))) {
        const t = clean(c.textContent || '');
        if (t) out.push(t);
      } else walk(c);
    }
  };
  walk(body);
  if (!out.length) { const t = clean(body.textContent || ''); if (t) out.push(t); }
  return out;
}

export async function readEpub(file) {
  const z = await unzip(await file.arrayBuffer());
  const cont = await z.text('META-INF/container.xml');
  if (!cont) throw new Error('Это не похоже на файл EPUB');
  if (z.names.includes('META-INF/encryption.xml') || z.names.includes('META-INF/rights.xml')) {
    const enc = (await z.text('META-INF/encryption.xml')) || '';
    if (/EncryptedData/.test(enc) && !/idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/.test(enc.replace(/\s/g, ''))) throw new Error('Эта книга защищена (DRM), её не открыть. Подойдёт файл без защиты.');
  }
  const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
  const opfPath = xml(cont).querySelector('rootfile').getAttribute('full-path');
  const opf = xml(await z.text(opfPath));
  const meta = (tag) => { const el = opf.getElementsByTagNameNS('*', tag)[0]; return el ? clean(el.textContent) : ''; };
  const items = new Map([...opf.getElementsByTagNameNS('*', 'item')].map((it) => [it.getAttribute('id'), { href: join(opfPath, it.getAttribute('href')), type: it.getAttribute('media-type') || '', props: it.getAttribute('properties') || '' }]));
  // the cover: EPUB 3 property, or EPUB 2 <meta name="cover">
  let cover = [...items.values()].find((x) => /cover-image/.test(x.props));
  if (!cover) { const m = [...opf.getElementsByTagNameNS('*', 'meta')].find((x) => x.getAttribute('name') === 'cover'); if (m) cover = items.get(m.getAttribute('content')); }
  let coverBlob = null;
  if (cover && /image/.test(cover.type)) { const d = await z.read(cover.href); if (d) coverBlob = new Blob([d], { type: cover.type }); }
  const chapters = [];
  for (const ref of opf.getElementsByTagNameNS('*', 'itemref')) {
    if (ref.getAttribute('linear') === 'no') continue;
    const it = items.get(ref.getAttribute('idref'));
    if (!it || !/html|xml/.test(it.type)) continue;
    const t = await z.text(it.href);
    if (!t) continue;
    const ps = paragraphsOf(t);
    if (ps.join(' ').split(/\s+/).length >= 3) chapters.push(ps);
  }
  if (!chapters.length) throw new Error('В файле не нашлось текста');
  return { title: meta('title'), author: meta('creator'), coverBlob, chapters };
}

// chapters -> "pages" of about 250 words, by whole paragraphs; a chapter always starts a new page
export function paginate(chapters, size = 250) {
  const pages = [];
  chapters.forEach((ps) => {
    let cur = [], n = 0;
    ps.forEach((p) => {
      const k = p.split(/\s+/).length;
      if (cur.length && n + k > size * 1.2) { pages.push(cur); cur = []; n = 0; }
      cur.push(p); n += k;
      if (n >= size) { pages.push(cur); cur = []; n = 0; }
    });
    if (cur.length) pages.push(cur);
  });
  return pages;
}
