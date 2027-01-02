// Illustrations: cake, cherries, pastry layers, candies. Return SVG markup strings.
function cakeArt(o) {
  const cx = o.cx, ty = o.ty, R = o.R, ry = R * o.k, H = o.H, n = o.n, done = o.done, T = Math.PI * 2;
  const f = (v) => v.toFixed(2);
  const P = (a, r, dy) => [cx + r * R * Math.cos(a), ty + r * ry * Math.sin(a) + (dy || 0)];
  const ae = (done / n) * T;
  const bands = [[0, .14, '#F4B6C9'], [.14, .36, '#FFF4E6'], [.36, .44, '#E8B964'], [.44, .64, '#F9CBD8'], [.64, 1, '#6B2E22']];
  const out = { side: [], walls: [], top: [], dollops: [], crumbs: [] };
  // plate / stand
  const pr = R * 1.22, pry = pr * o.k, py = ty + H + 2;
  out.stand = [
    { d: 'M' + f(cx - R * .28) + ' ' + f(py) + ' L' + f(cx - R * .16) + ' ' + f(py + H * .9) + ' L' + f(cx + R * .16) + ' ' + f(py + H * .9) + ' L' + f(cx + R * .28) + ' ' + f(py) + ' Z', fill: '#E58FAE' },
    { d: 'M' + f(cx - R * .55) + ' ' + f(py + H * .95) + ' a' + f(R * .55) + ' ' + f(R * .55 * o.k) + ' 0 1 0 ' + f(R * 1.1) + ' 0 a' + f(R * .55) + ' ' + f(R * .55 * o.k) + ' 0 1 0 ' + f(-R * 1.1) + ' 0', fill: '#E58FAE' },
    { d: 'M' + f(cx - pr) + ' ' + f(py + 5) + ' a' + f(pr) + ' ' + f(pry) + ' 0 1 0 ' + f(pr * 2) + ' 0 a' + f(pr) + ' ' + f(pry) + ' 0 1 0 ' + f(-pr * 2) + ' 0', fill: '#D9437C' },
    { d: 'M' + f(cx - pr) + ' ' + f(py) + ' a' + f(pr) + ' ' + f(pry) + ' 0 1 0 ' + f(pr * 2) + ' 0 a' + f(pr) + ' ' + f(pry) + ' 0 1 0 ' + f(-pr * 2) + ' 0', fill: '#F9CBD8' }
  ];
  // visible front side of the remaining cake: angles [max(ae,0), PI]
  if (ae < Math.PI) {
    const a1 = Math.max(ae, 0.0001), a2 = Math.PI;
    const large = (a2 - a1) > Math.PI ? 1 : 0;
    bands.forEach((b) => {
      const t = P(a1, 1, b[0] * H), t2 = P(a2, 1, b[0] * H), u2 = P(a2, 1, b[1] * H), u = P(a1, 1, b[1] * H);
      out.side.push({ d: 'M' + f(t[0]) + ' ' + f(t[1]) + ' A' + f(R) + ' ' + f(ry) + ' 0 ' + large + ' 1 ' + f(t2[0]) + ' ' + f(t2[1]) + ' L' + f(u2[0]) + ' ' + f(u2[1]) + ' A' + f(R) + ' ' + f(ry) + ' 0 ' + large + ' 0 ' + f(u[0]) + ' ' + f(u[1]) + ' Z', fill: b[2] });
    });
    // glaze drips along the front rim
    let d = '', back = [];
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const a = a1 + (a2 - a1) * i / steps, p = P(a, 1);
      d += (i ? ' L' : 'M') + f(p[0]) + ' ' + f(p[1]);
      const drip = H * (.12 + .16 * Math.pow(Math.abs(Math.sin(a * 7 + 1.3)), 3) + .05 * Math.abs(Math.sin(a * 13)));
      back.push(f(p[0]) + ' ' + f(p[1] + drip));
    }
    out.drip = d + ' L' + back.reverse().join(' L') + ' Z';
  } else out.drip = 'M0 0';
  // cut walls (visible because the front is eaten first)
  if (done > 0 && done < n) {
    [0, ae].forEach((a) => {
      const rim = P(a, 1);
      bands.forEach((b) => {
        out.walls.push({ y: rim[1], d: 'M' + f(cx) + ' ' + f(ty + b[0] * H) + ' L' + f(rim[0]) + ' ' + f(rim[1] + b[0] * H) + ' L' + f(rim[0]) + ' ' + f(rim[1] + b[1] * H) + ' L' + f(cx) + ' ' + f(ty + b[1] * H) + ' Z', fill: b[2] === '#F4B6C9' ? '#FBE3EB' : b[2] });
      });
    });
    out.walls.sort((a, b) => a.y - b.y);
    // crumbs lie on the plate where slices were eaten, never past its edge
    for (let i = 0; i < 9; i++) {
      const a = (ae * (i + .5)) / 9, rr = .4 + .42 * ((i * 37) % 10) / 10, cr = R * (.018 + .012 * (i % 3));
      if (Math.sin(a) < 0.15) continue;
      const x = cx + rr * pr * Math.cos(a), y = py + rr * pry * Math.sin(a);
      const inside = Math.pow((x - cx) / (pr - cr * 2), 2) + Math.pow((y - py) / (pry - cr * 2), 2) <= 1;
      if (inside) out.crumbs.push({ x: f(x), y: f(y), r: f(cr) });
    }
  }
  // top sectors for remaining slices
  for (let i = done; i < n; i++) {
    const a0 = (i / n) * T, a1 = ((i + 1) / n) * T, p0 = P(a0, 1), p1 = P(a1, 1);
    out.top.push({ d: 'M' + f(cx) + ' ' + f(ty) + ' L' + f(p0[0]) + ' ' + f(p0[1]) + ' A' + f(R) + ' ' + f(ry) + ' 0 0 1 ' + f(p1[0]) + ' ' + f(p1[1]) + ' Z', fill: i === done && o.today ? '#FFE9B8' : '#FFF4E6' });
    const am = (a0 + a1) / 2, q = P(am, o.cherryR || .72);

  }
  // cherries: an even ring (not tied to slices); only on what's left, away from the cut
  const nc = o.cherries || 8, cr0 = o.cherryR || .6;
  for (let k = 0; k < nc; k++) {
    const am = (k / nc) * T + (o.cherryOff || 0), q = P(am, cr0), lim = .22;
    if (done > 0 && (am < ae + lim || am > T - lim)) continue;
    // in perspective the front cherries sank into the cream border: lift them, the front ones most
    out.dollops.push({ x: f(q[0]), y: f(q[1] - R * (.02 + .07 * Math.max(0, Math.sin(am)))), r: f(R * o.dr), fill: '#FBE3EB' });
  }
  if (o.center && done === 0) { const q = P(0, 0); out.dollops.push({ x: f(q[0]), y: f(q[1]), r: f(R * o.dr), fill: '#FBE3EB' }); }
  out.dollops.sort((a, b) => a.y - b.y);
  // piped cream border along the top rim of what's left
  out.rim = [];
  if (done < n) {
    const from = done > 0 ? ae + .07 : 0, to = done > 0 ? T - .07 : T, cr = R * (o.creamR || .09);
    // even spacing on screen (not by angle), so the sides don't bunch up
    const gap = R * (o.creamGap || .175), N = 600, pts = [];
    let acc = gap, prev = null;
    for (let i = 0; i <= N; i++) {
      const a = from + (to - from) * i / N, p = P(a, .97);
      if (prev) acc += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      prev = p;
      if (acc >= gap) { pts.push(p); acc = 0; }
    }
    if (done === 0 && pts.length > 1 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < gap * .7) pts.pop();
    pts.forEach((p) => out.rim.push({ x: f(p[0]), y: f(p[1] - cr * .35), r: f(cr) }));
    out.rim.sort((a, b) => a.y - b.y);
  }
  if (o.today && done < n) {
    const am = ((done + .5) / n) * T, q = P(am, .48);
    out.candle = { x: f(q[0] - 2.5), y: f(q[1] - 22), fx: f(q[0]), fy: f(q[1] - 27) };
  }
  out.sw = 1; out.lit = !!out.candle; if (!out.candle) out.candle = { x: 0, y: 0, fx: 0, fy: 0 };
  return out;
}

// decorations for the cake: returns {circles:[{x,y,r,fill,stroke,sw,op}], paths:[{d,fill,stroke,sw}]} in draw order
function decoArt(spots, kind) {
  const C = [], Pt = [], f = (v) => (+v).toFixed(2);
  const items = [];
  spots.forEach((s) => {
    const x = +s.x, y = +s.y, r = +s.r;
    const el = [];
    if (kind === 'raspberry') {
      const ring = [[0, 0]];
      for (let k = 0; k < 6; k++) ring.push([Math.cos(k * 1.047) * r * .48, Math.sin(k * 1.047) * r * .42 - r * .05]);
      ring.sort((a, b) => a[1] - b[1]).forEach((p) => el.push({ c: 1, x: f(x + p[0]), y: f(y + p[1] - r * .2), r: f(r * .42), fill: '#D9437C', stroke: '#9E1650', sw: .7, op: 1 }));
      el.push({ c: 1, x: f(x - r * .25), y: f(y - r * .55), r: f(r * .12), fill: '#fff', stroke: 'none', sw: 0, op: .7 });
    } else if (kind === 'rosette') {
      el.push({ c: 1, x: f(x), y: f(y - r * .2), r: f(r * 1.05), fill: '#FFF4E6', stroke: '#E58FAE', sw: 1, op: 1 });
      let d = '';
      for (let t = 0; t <= 34; t++) {
        const a = t * .55, rr = r * (.08 + t / 34 * .85);
        d += (t ? ' L' : 'M') + f(x + Math.cos(a) * rr) + ' ' + f(y - r * .2 + Math.sin(a) * rr * .75);
      }
      el.push({ c: 0, d, fill: 'none', stroke: '#E58FAE', sw: 1.4 });
    } else if (kind === 'strawberry') {
      const yy = y - r * .3;
      el.push({ c: 0, d: 'M' + f(x - r) + ' ' + f(yy - r * .2) + ' Q' + f(x - r) + ' ' + f(yy + r * .7) + ' ' + f(x) + ' ' + f(yy + r * 1.1) + ' Q' + f(x + r) + ' ' + f(yy + r * .7) + ' ' + f(x + r) + ' ' + f(yy - r * .2) + ' Q' + f(x) + ' ' + f(yy - r * .8) + ' ' + f(x - r) + ' ' + f(yy - r * .2) + ' Z', fill: '#E0245E', stroke: '#9E1650', sw: .8 });
      [[-.45, .1], [.4, .15], [0, .45], [-.2, .7], [.25, .65], [0, .05]].forEach((p) => el.push({ c: 1, x: f(x + p[0] * r), y: f(yy + p[1] * r), r: f(r * .07), fill: '#FFE9B8', stroke: 'none', sw: 0, op: 1 }));
      el.push({ c: 0, d: 'M' + f(x - r * .6) + ' ' + f(yy - r * .35) + ' L' + f(x - r * .15) + ' ' + f(yy - r * .2) + ' L' + f(x) + ' ' + f(yy - r * .75) + ' L' + f(x + r * .15) + ' ' + f(yy - r * .2) + ' L' + f(x + r * .6) + ' ' + f(yy - r * .35) + ' L' + f(x) + ' ' + f(yy - r * .05) + ' Z', fill: '#5E9B45', stroke: '#3F6F2E', sw: .6 });
    } else if (kind === 'cherry') {
      const q = r * .78, cy = y - r * .1, dx = x + q * .06, dy = cy - q * .62;
      const P2 = (u, v) => f(x + u * q) + ' ' + f(cy + v * q);
      el.push({ c: 0, d: 'M' + f(dx) + ' ' + f(dy) + ' C' + P2(-.3, -1.02) + ' ' + P2(-1.02, -.92) + ' ' + P2(-1, -.08) + ' C' + P2(-.97, .7) + ' ' + P2(-.42, 1) + ' ' + P2(.02, .98) + ' C' + P2(.46, 1) + ' ' + P2(.98, .7) + ' ' + P2(1, -.08) + ' C' + P2(1.02, -.9) + ' ' + P2(.4, -1.02) + ' ' + f(dx) + ' ' + f(dy) + ' Z', fill: '#B0103F', stroke: '#7A0B2C', sw: .8 });
      // soft oval highlight, tilted, upper left
      const hx = x - q * .42, hy = cy - q * .3, ha = q * .2, hb = q * .11;
      el.push({ c: 0, d: 'M' + f(hx - ha * .87) + ' ' + f(hy + ha * .5) + ' A' + f(ha) + ' ' + f(hb) + ' -30 1 1 ' + f(hx + ha * .87) + ' ' + f(hy - ha * .5) + ' A' + f(ha) + ' ' + f(hb) + ' -30 1 1 ' + f(hx - ha * .87) + ' ' + f(hy + ha * .5) + ' Z', fill: '#FFD6E2', stroke: 'none', sw: 0 });
      el.push({ c: 1, x: f(x + q * .45), y: f(cy + q * .42), r: f(q * .07), fill: '#E0577F', stroke: 'none', sw: 0, op: .8 });
      el.push({ c: 0, d: 'M' + f(dx) + ' ' + f(dy + q * .08) + ' Q' + f(dx + q * .1) + ' ' + f(dy - q * 1.3) + ' ' + f(dx + q * 1.05) + ' ' + f(dy - q * 1.75), fill: 'none', stroke: '#5A2418', sw: 1.6 });
    }
    items.push({ y, el });
  });
  items.sort((a, b) => a.y - b.y);
  // keep one flat list per element type, preserving order per item (approximation: all paths of an item after its circles is fine)
  const shapes = [];
  items.forEach((it) => it.el.forEach((e) => shapes.push(e)));
  return shapes;
}

function layerArt(total, done) {
  const x0 = 30, w = 240, ph = 9, ch = 5, base = 196, f = (v) => v.toFixed(1);
  const layers = [], blobs = [];
  for (let i = 0; i < total; i++) {
    const yb = base - i * (ph + ch), yp = yb - ph;
    const state = i < done ? 'done' : i === done ? 'now' : 'todo';
    let d = 'M' + x0 + ' ' + yb + ' L' + x0 + ' ' + f(yp + 2);
    for (let k = 0; k <= 24; k++) {
      const x = x0 + (w * k) / 24, y = yp + (k % 2 ? -1.6 : 1.2) + Math.sin(k * 1.7 + i) * .8;
      d += ' L' + f(x) + ' ' + f(y);
    }
    d += ' L' + (x0 + w) + ' ' + yb + ' Z';
    if (state === 'todo') d = 'M' + x0 + ' ' + yb + ' L' + x0 + ' ' + f(yp) + ' L' + (x0 + w) + ' ' + f(yp) + ' L' + (x0 + w) + ' ' + yb + ' Z';
    const lift = state === 'now' ? 'translate(6 -7) rotate(-1.5 150 ' + yb + ')' : '';
    layers.push({ d, tf: lift, fill: state === 'done' ? '#E8B964' : state === 'now' ? '#F1CF8E' : 'none', stroke: state === 'todo' ? '#F4B6C9' : '#B98432', dash: state === 'todo' ? '3 5' : 'none', op: state === 'todo' ? .45 : 1 });
    const cy = yp - ch;
    if (state === 'done') layers.push({ tf: '', d: 'M' + x0 + ' ' + f(yp) + ' L' + x0 + ' ' + f(cy) + ' L' + (x0 + w) + ' ' + f(cy) + ' L' + (x0 + w) + ' ' + f(yp) + ' Z', fill: '#FFF4E6', stroke: 'none', dash: 'none', op: 1 });
    if (state === 'done') {
      blobs.push({ x: x0 - 1, y: f(yp - ch / 2), r: 3.2 }, { x: x0 + w + 1, y: f(yp - ch / 2), r: 3.2 });
    }
  }
  const topY = base - total * (ph + ch);
  const feather = [];
  for (let k = 0; k < 7; k++) {
    const x = x0 + 18 + k * 34;
    feather.push({ d: 'M' + x + ' ' + f(topY - 8) + ' q8 4 0 8 q-8 4 0 8', });
  }
  return { layers, blobs, topY: f(topY - 10), feather, x0, w, done: done >= total };
}

// flat candy illustrations; returns SVG markup strings
const fx = (v) => (+v).toFixed(1);
let uid = 0;
function shapePath(shape, cx, cy, s) {
  const h = s / 2;
  if (shape === 'square') return `<rect x="${fx(cx - h)}" y="${fx(cy - h)}" width="${fx(s)}" height="${fx(s)}" rx="${fx(s * .14)}"/>`;
  if (shape === 'circle') return `<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(h)}"/>`;
  if (shape === 'oval') return `<ellipse cx="${fx(cx)}" cy="${fx(cy)}" rx="${fx(h * 1.18)}" ry="${fx(h * .8)}"/>`;
  // heart
  const t = cy - h * .55;
  return `<path d="M${fx(cx)} ${fx(cy + h * .95)} C${fx(cx - h * 1.25)} ${fx(cy + h * .1)} ${fx(cx - h * 1.05)} ${fx(t - h * .55)} ${fx(cx - h * .5)} ${fx(t - h * .4)} C${fx(cx - h * .2)} ${fx(t - h * .35)} ${fx(cx)} ${fx(t - h * .1)} ${fx(cx)} ${fx(t + h * .05)} C${fx(cx)} ${fx(t - h * .1)} ${fx(cx + h * .2)} ${fx(t - h * .35)} ${fx(cx + h * .5)} ${fx(t - h * .4)} C${fx(cx + h * 1.05)} ${fx(t - h * .55)} ${fx(cx + h * 1.25)} ${fx(cy + h * .1)} ${fx(cx)} ${fx(cy + h * .95)} Z"/>`;
}
function deco(kind, cx, cy, s, col) {
  const h = s / 2; let o = '';
  if (kind === 'stripes') for (let i = -2; i <= 2; i++) o += `<path d="M${fx(cx - h * 1.3)} ${fx(cy + i * s * .2 + h * .25)} L${fx(cx + h * 1.3)} ${fx(cy + i * s * .2 - h * .25)}" stroke="${col}" stroke-width="${fx(s * .06)}" stroke-linecap="round"/>`;
  if (kind === 'vlines') for (let i = -1; i <= 1; i++) o += `<path d="M${fx(cx + i * s * .26)} ${fx(cy - h * 1.2)} L${fx(cx + i * s * .26 + s * .06)} ${fx(cy + h * 1.2)}" stroke="${col}" stroke-width="${fx(s * .07)}" stroke-linecap="round"/>`;
  if (kind === 'waves') for (let i = -1; i <= 1; i++) { let d = `M${fx(cx - h * 1.2)} ${fx(cy + i * s * .28)}`; for (let k = 0; k < 4; k++) d += ` q${fx(s * .15)} ${fx(-s * .12)} ${fx(s * .3)} 0`; o += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${fx(s * .07)}" stroke-linecap="round"/>`; }
  if (kind === 'dots') [[0, 0], [-.16, -.1], [.15, -.12], [-.1, .14], [.12, .12], [0, -.24], [-.25, .05], [.25, .02], [.02, .26]].forEach((p) => o += `<circle cx="${fx(cx + p[0] * s)}" cy="${fx(cy + p[1] * s)}" r="${fx(s * .055)}" fill="${col}"/>`);
  if (kind === 'star') { let d = ''; for (let k = 0; k <= 16; k++) { const a = k / 16 * Math.PI * 2, r = (k % 2 ? .25 : .32) * s; d += (k ? ' L' : 'M') + fx(cx + Math.cos(a) * r) + ' ' + fx(cy + Math.sin(a) * r); } o += `<path d="${d} Z" fill="none" stroke="${col}" stroke-width="${fx(s * .05)}" stroke-linejoin="round"/>`; }
  if (kind === 'zig') { let d = `M${fx(cx - h * .7)} ${fx(cy - s * .05)}`; for (let k = 0; k < 5; k++) d += ` l${fx(s * .14)} ${fx(k % 2 ? -s * .14 : s * .14)}`; o += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${fx(s * .06)}" stroke-linecap="round" stroke-linejoin="round"/>`; }
  return o;
}
function candy(c, cx, cy, s) {
  const id = 'cc' + (uid++);
  const shp = shapePath(c.shape, cx, cy, s);
  return `<clipPath id="${id}">${shp}</clipPath>` +
    `<g fill="${c.base}">${shp}</g>` +
    `<g clip-path="url(#${id})">${deco(c.deco, cx, cy, s, c.dc)}</g>`;
}
const CANDIES = [
  { shape: 'square', base: '#7A3E26', deco: 'dots', dc: '#FFF4E6' },
  { shape: 'heart', base: '#E58FAE', deco: 'none', dc: '' },
  { shape: 'circle', base: '#8E4A2E', deco: 'star', dc: '#E8B964' },
  { shape: 'square', base: '#8E4A2E', deco: 'stripes', dc: '#FFF4E6' },
  { shape: 'oval', base: '#FFF4E6', deco: 'zig', dc: '#C4185C' },
  { shape: 'circle', base: '#C4185C', deco: 'dots', dc: '#FFF4E6' },
  { shape: 'square', base: '#6B2E22', deco: 'vlines', dc: '#F4B6C9' },
  { shape: 'heart', base: '#9A5434', deco: 'zig', dc: '#FFF4E6' },
  { shape: 'oval', base: '#E8B964', deco: 'waves', dc: '#6B2E22' },
  { shape: 'square', base: '#FFF4E6', deco: 'star', dc: '#7A3E26' }
];
function box(w, cols = 5) {
  uid = 0;
  const rows = 2, pad = 14, gap = 6, cell = (w - pad * 2 - gap * (cols - 1)) / cols, H = pad * 2 + rows * cell + gap * (rows - 1);
  let o = `<rect x="0" y="0" width="${w}" height="${fx(H)}" rx="10" fill="#8B5A3C"/><rect x="6" y="6" width="${w - 12}" height="${fx(H - 12)}" rx="7" fill="#5E3424"/>`;
  const n = CANDIES.length;
  Array.from({ length: cols * rows }, (_, i) => i).forEach((i) => {
    const col = i % cols, row = Math.floor(i / cols);
    // 5 columns keep the original box; wider boxes shuffle so neighbours never match
    const c = CANDIES[cols === 5 ? i % n : (col * 3 + row * 5 + Math.floor(col / n)) % n];
    const x = pad + col * (cell + gap), y = pad + row * (cell + gap);
    o += `<rect x="${fx(x)}" y="${fx(y)}" width="${fx(cell)}" height="${fx(cell)}" rx="5" fill="#3D1A14"/>`;
    o += candy(c, x + cell / 2, y + cell / 2, cell * .7);
  });
  return { svg: o, w, h: H };
}
function single(i, size) { uid = 100 + i * 3; return candy(CANDIES[i], size / 2, size / 2, size * .78); }

export function cakeSVG(opts) {
  const o = Object.assign({ cx: 150, ty: 110, R: 110, k: .42, H: 70, today: false, dr: .1, creamR: .085, creamGap: .1, cherries: 8, cherryR: .7 }, opts);
  const c = cakeArt(o);
  const deco = decoArt(c.dollops, 'cherry');
  let s = '';
  c.stand.forEach((p) => s += `<path d="${p.d}" fill="${p.fill}"/>`);
  c.crumbs.forEach((p) => s += `<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="#6B2E22"/>`);
  // the whole cake is eaten: a few crumbs and one cherry, the same as on the cake, are left in the middle of the plate
  if (o.n > 0 && o.done >= o.n) {
    [[104, 176, 2.4], [118, 205, 3.4], [186, 200, 2.6], [201, 174, 3.2], [172, 214, 2]].forEach(([x, y, r]) => s += `<circle cx="${x}" cy="${y}" r="${r}" fill="#6B2E22"/>`);
    s += '<ellipse cx="151" cy="190.5" rx="9" ry="2.6" fill="#E58FAE"/>';
    decoArt([{ x: 150, y: 183, r: o.R * o.dr }], 'cherry').forEach((e) => {
      s += e.c ? `<circle cx="${e.x}" cy="${e.y}" r="${e.r}" fill="${e.fill}" opacity="${e.op}"/>` : `<path d="${e.d}" fill="${e.fill}" stroke="${e.stroke}" stroke-width="${e.sw}" stroke-linecap="round"/>`;
    });
  }
  c.walls.forEach((p) => s += `<path d="${p.d}" fill="${p.fill}"/>`);
  c.side.forEach((p) => s += `<path d="${p.d}" fill="${p.fill}"/>`);
  // a cake of one slice: its top is a full circle, which an arc can't draw
  if (o.n === 1 && !o.done) s += `<ellipse cx="${o.cx}" cy="${o.ty}" rx="${o.R}" ry="${o.R * o.k}" fill="${c.top[0].fill}"/>`;
  else c.top.forEach((p) => s += `<path d="${p.d}" fill="${p.fill}" stroke="#F4B6C9" stroke-width="1"/>`);

  const F = (v) => v.toFixed(2);
  // shell border: overlapping shells, two tones, no outlines
  c.rim.forEach((p) => {
    const x = +p.x, y = +p.y, r = +p.r;
    s += `<ellipse cx="${F(x)}" cy="${F(y + r * .18)}" rx="${F(r * 1.05)}" ry="${F(r * .78)}" fill="#F1CDBE"/>`;
    s += `<ellipse cx="${F(x - r * .08)}" cy="${F(y)}" rx="${F(r * .95)}" ry="${F(r * .66)}" fill="#FFF8EE"/>`;
    s += `<path d="M${F(x - r * .6)} ${F(y - r * .05)} Q${F(x - r * .1)} ${F(y - r * .55)} ${F(x + r * .45)} ${F(y - r * .25)}" fill="none" stroke="#fff" stroke-width="${F(r * .22)}" stroke-linecap="round"/>`;
  });
  deco.forEach((e) => {
    if (e.c) s += `<circle cx="${e.x}" cy="${e.y}" r="${e.r}" fill="${e.fill}" stroke="${e.stroke}" stroke-width="${e.sw}" opacity="${e.op}"/>`;
    else s += `<path d="${e.d}" fill="${e.fill}" stroke="${e.stroke}" stroke-width="${e.sw}" stroke-linecap="round"/>`;
  });
  return `<svg viewBox="10 40 280 240" role="img" aria-label="${o.label || 'Торт книги'}">${s}</svg>`;
}

export function layersSVG(total, done) {
  const a = layerArt(total, done);
  let s = '<ellipse cx="150" cy="200" rx="140" ry="12" fill="#F4B6C9"/><ellipse cx="150" cy="198" rx="128" ry="8" fill="#F9CBD8"/>';
  a.layers.forEach((l) => s += `<path transform="${l.tf}" d="${l.d}" fill="${l.fill}" stroke="${l.stroke}" stroke-dasharray="${l.dash}" opacity="${l.op}" stroke-width="1.2"/>`);
  a.blobs.forEach((b) => s += `<circle cx="${b.x}" cy="${b.y}" r="${b.r}" fill="#FFF4E6"/>`);
  s += `<rect x="30" y="${a.topY}" width="240" height="12" rx="3" fill="none" stroke="#F4B6C9" stroke-dasharray="3 5" opacity=".45"/>`;
  const y0 = Math.max(0, Math.min(+a.topY - 16, 120));
  return `<svg viewBox="0 ${y0} 300 ${215 - y0}" role="img" aria-label="Слои наполеона: ${done} из ${total}">${s}</svg>`;
}

export function boxSVG(width, cols) {
  const b = box(width, cols);
  return `<svg viewBox="0 0 ${width} ${b.h.toFixed(1)}" role="img" aria-label="Коробка конфет">${b.svg}</svg>`;
}

export function candySVG(i, size) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">${single(i % 10, size)}</svg>`;
}
