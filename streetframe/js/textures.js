// Procedural canvas textures for the city.
import * as THREE from 'three';

export function rng(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const R = rng(77);
const rr = (a, b) => a + (b - a) * R();
const pick = a => a[Math.floor(R() * a.length)];

let ANISO = 4;
export function setAniso(a) { ANISO = a; }

function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function tex(c, { rep = true, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = ANISO;
  return t;
}

// low frequency noise layer drawn by scaling a tiny random canvas
function blotches(x, w, h, cells, alpha, dark = true) {
  const s = cv(cells, cells), sx = s.getContext('2d');
  const id = sx.createImageData(cells, cells);
  for (let i = 0; i < id.data.length; i += 4) {
    const v = R() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255;
  }
  sx.putImageData(id, 0, 0);
  x.save(); x.globalAlpha = alpha; x.globalCompositeOperation = dark ? 'multiply' : 'overlay';
  x.imageSmoothingEnabled = true; x.drawImage(s, 0, 0, w, h); x.restore();
}
function grain(x, w, h, amt) {
  const id = x.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (R() - 0.5) * amt;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  x.putImageData(id, 0, 0);
}

export function asphalt() {
  const c = cv(512, 512), x = c.getContext('2d');
  x.fillStyle = '#4a4a4c'; x.fillRect(0, 0, 512, 512);
  blotches(x, 512, 512, 16, 0.35);
  blotches(x, 512, 512, 64, 0.2);
  grain(x, 512, 512, 46);
  // patches and cracks
  for (let i = 0; i < 5; i++) {
    x.fillStyle = `rgba(20,20,22,${rr(.08, .2)})`;
    x.fillRect(rr(0, 480), rr(0, 480), rr(40, 160), rr(30, 120));
  }
  x.strokeStyle = 'rgba(15,15,15,.45)'; x.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    let px = rr(0, 512), py = rr(0, 512); x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 8; k++) { px += rr(-18, 18); py += rr(-18, 18); x.lineTo(px, py); }
    x.stroke();
  }
  return tex(c);
}

// square pavers: 512px = 2.4m
export function pavers(base = [168, 163, 154], n = 4) {
  const c = cv(512, 512), x = c.getContext('2d'), s = 512 / n;
  x.fillStyle = '#55524d'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const k = rr(-14, 10);
    x.fillStyle = `rgb(${base[0] + k},${base[1] + k},${base[2] + k})`;
    x.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
  }
  blotches(x, 512, 512, 24, 0.22);
  grain(x, 512, 512, 22);
  return tex(c);
}

export function cobbles() {
  const c = cv(512, 512), x = c.getContext('2d');
  x.fillStyle = '#3d3734'; x.fillRect(0, 0, 512, 512);
  const bw = 64, bh = 32;
  for (let r = 0; r < 16; r++) for (let i = -1; i < 9; i++) {
    const off = r % 2 ? bw / 2 : 0, k = rr(-20, 18);
    const t = R() < .5 ? [128, 98, 84] : [118, 112, 104];
    x.fillStyle = `rgb(${t[0] + k},${t[1] + k},${t[2] + k})`;
    x.fillRect(i * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
  }
  blotches(x, 512, 512, 20, 0.25);
  grain(x, 512, 512, 26);
  return tex(c);
}

export function radial() {
  const c = cv(128, 128), x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return tex(c, { rep: false });
}

// ---------- facades: 512px tile = 4 bays (12m) x 4 floors (12.8m)
export const STYLES = [
  { wall: '#8b4a38', brick: true, tex: 'brick', m: 1.44, frame: '#e6e0d4', glass: ['#3b4a58', '#18202a'], wx: [.24, .76], wy: [.16, .72], lit: .3 },
  { wall: '#d4c4a3', tex: 'stucco', m: 2.23, frame: '#4f4135', glass: ['#3d4a55', '#1b232c'], wx: [.26, .74], wy: [.18, .72], shutters: '#3e5a4a', lit: .3 },
  { wall: '#a9a6a0', tex: 'concrete', m: 2.71, frame: '#34383c', glass: ['#465868', '#141c24'], wx: [.03, .97], wy: [.24, .7], lit: .35 },
  { wall: '#22303b', tex: 'concrete', m: 2.71, frame: '#6b757d', glass: ['#6d8aa3', '#22384b'], curtain: true, metal: .55, lit: .4 },
  { wall: '#cbc2b2', tiles: true, tex: 'ftile', m: 2, frame: '#8e959a', glass: ['#3b4753', '#1a222b'], wx: [.14, .86], wy: [.2, .7], grille: true, lit: .45 },
  { wall: '#3d4046', tex: 'concrete', m: 2.71, frame: '#9a958c', glass: ['#40505e', '#151c23'], wx: [.3, .7], wy: [.1, .82], lit: .35 },
  { wall: '#b9cfc2', tex: 'plaster', m: 2, frame: '#f1eee6', glass: ['#3a4854', '#18212a'], wx: [.24, .76], wy: [.18, .72], sill: true, lit: .3 },
  { wall: '#c98f6e', tex: 'stucco', m: 2.23, frame: '#efe6d8', glass: ['#38444f', '#161e27'], wx: [.22, .78], wy: [.16, .72], lit: .3 },
];
// Fill the whole (512 unit) canvas with a tiled photo texture, `size` units per tile.
function tile(x, img, size, op = 'source-over', alpha = 1) {
  const p = x.createPattern(img, 'repeat'), sc = size / img.width;
  p.setTransform(new DOMMatrix([sc, 0, 0, sc, 0, 0]));
  x.save(); x.globalCompositeOperation = op; x.globalAlpha = alpha; x.fillStyle = p; x.fillRect(0, 0, 512, 512); x.restore();
}
const FLAT = 'rgb(128,128,255)';
// window opening in the normal map: flat frame, then reveals that read as depth
function nWin(n, x0, y0, w, h) {
  if (!n) return;
  n.fillStyle = FLAT; n.fillRect(x0 - 4, y0 - 4, w + 8, h + 8);
  const d = 3.5;
  n.fillStyle = 'rgb(128,52,205)'; n.fillRect(x0, y0, w, d);           // head, faces down
  n.fillStyle = 'rgb(128,204,205)'; n.fillRect(x0, y0 + h - d, w, d);  // sill, faces up
  n.fillStyle = 'rgb(204,128,205)'; n.fillRect(x0, y0, d, h);          // left jamb, faces right
  n.fillStyle = 'rgb(52,128,205)'; n.fillRect(x0 + w - d, y0, d, h);   // right jamb, faces left
}

export function facade(st, A = {}, size = 512) {
  // everything below is drawn in 512 units and scaled to the real canvas size
  const S = 512, B = 128, k = size / S;
  const mk = (sz, sc) => { const c = cv(sz, sz), x = c.getContext('2d'); x.setTransform(sc, 0, 0, sc, 0, 0); return [c, x]; };
  const [c, x] = mk(size, k), [e, ex] = mk(size / 2, k / 2), [m, mx] = mk(size / 2, k / 2);
  const photo = st.tex && (A[st.tex + '_d'] || A[st.tex + '_g']);
  const nimg = st.tex && A[st.tex + '_n'];
  const [nc, nx] = nimg ? mk(size, k) : [null, null];
  const u = S / 12;  // canvas units per metre
  x.fillStyle = st.wall; x.fillRect(0, 0, S, S);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, S, S);
  mx.fillStyle = 'rgb(0,235,0)'; mx.fillRect(0, 0, S, S);
  if (nx) { nx.fillStyle = FLAT; nx.fillRect(0, 0, S, S); tile(nx, nimg, st.m * u); }
  if (photo && A[st.tex + '_d']) { tile(x, photo, st.m * u); x.save(); x.globalCompositeOperation = 'color'; x.globalAlpha = .25; x.fillStyle = st.wall; x.fillRect(0, 0, S, S); x.restore(); }
  else if (photo) tile(x, photo, st.m * u, 'overlay', .9);
  if (st.brick && !photo) {
    for (let r = 0; r < S / 8; r++) for (let i = -1; i < S / 24 + 1; i++) {
      const k = rr(-18, 14), off = r % 2 ? 12 : 0;
      x.fillStyle = `rgba(${130 + k},${68 + k * .6},${50 + k * .5},1)`;
      x.fillRect(i * 24 + off + 1, r * 8 + 1, 22, 6);
    }
  }
  if (st.tiles && !photo) {
    x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 1;
    for (let i = 0; i < S; i += 8) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, S); x.moveTo(0, i); x.lineTo(S, i); x.stroke(); }
  }
  blotches(x, S, S, 12, .18);
  if (st.curtain) {
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const x0 = i * B, y0 = j * B;
      const g = x.createLinearGradient(0, y0, 0, y0 + B);
      g.addColorStop(0, st.glass[0]); g.addColorStop(1, st.glass[1]);
      x.fillStyle = g; x.fillRect(x0, y0, B, B * .78);
      if (nx) { nx.fillStyle = FLAT; nx.fillRect(x0, y0, B, B * .78); nx.fillStyle = 'rgb(128,60,215)'; nx.fillRect(x0, y0 + B * .78 - 2, B, 2.5); }
      if (!photo) { x.fillStyle = st.wall; x.fillRect(x0, y0 + B * .78, B, B * .22); }
      mx.fillStyle = `rgb(0,22,${Math.round(st.metal * 255)})`; mx.fillRect(x0, y0, B, B * .78);
      if (R() < st.lit) { litWindow(ex, x0 + 2, y0 + 2, B - 4, B * .78 - 4); }
      x.fillStyle = st.frame; x.fillRect(x0, y0, 3, B); x.fillRect(x0 + B / 2 - 1, y0, 2, B * .78); x.fillRect(x0, y0 + B * .78, B, 3);
    }
  } else {
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const x0 = i * B + st.wx[0] * B, x1 = i * B + st.wx[1] * B;
      const y0 = j * B + st.wy[0] * B, y1 = j * B + st.wy[1] * B;
      const w = x1 - x0, h = y1 - y0;
      // dirt streak below window
      const sg = x.createLinearGradient(0, y1, 0, y1 + 40);
      sg.addColorStop(0, 'rgba(0,0,0,.18)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = sg; x.fillRect(x0 + 4, y1, w - 8, 40);
      if (st.shutters) { x.fillStyle = st.shutters; x.fillRect(x0 - 16, y0, 14, h); x.fillRect(x1 + 2, y0, 14, h); }
      x.fillStyle = st.frame; x.fillRect(x0 - 4, y0 - 4, w + 8, h + 8);
      nWin(nx, x0, y0, w, h);
      if (st.sill && nx) { nx.fillStyle = 'rgb(128,210,190)'; nx.fillRect(x0 - 8, y1 + 4, w + 16, 2); nx.fillStyle = 'rgb(128,60,200)'; nx.fillRect(x0 - 8, y1 + 9, w + 16, 1.5); }
      const g = x.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, st.glass[0]); g.addColorStop(1, st.glass[1]);
      x.fillStyle = g; x.fillRect(x0, y0, w, h);
      // blinds / curtains
      const lit = R() < st.lit;
      if (R() < .45) {
        const bh = h * rr(.2, .7); x.fillStyle = pick(['#d9cfb8', '#e8e4da', '#b8a58c', '#9a8f80']);
        x.globalAlpha = .85; x.fillRect(x0 + 2, y0 + 2, w - 4, bh); x.globalAlpha = 1;
      }
      // reflection streak
      x.fillStyle = 'rgba(255,255,255,.07)';
      x.beginPath(); x.moveTo(x0 + w * .1, y1); x.lineTo(x0 + w * .45, y0); x.lineTo(x0 + w * .6, y0); x.lineTo(x0 + w * .25, y1); x.fill();
      x.fillStyle = st.frame; x.fillRect(x0 + w / 2 - 1.5, y0, 3, h);
      if (!st.wx || w < 100) x.fillRect(x0, y0 + h * .35, w, 3);
      if (st.grille) { x.strokeStyle = 'rgba(40,40,40,.8)'; x.lineWidth = 2; for (let k = x0 + 8; k < x1; k += 10) { x.beginPath(); x.moveTo(k, y0 + h * .4); x.lineTo(k, y1); x.stroke(); } }
      if (st.sill) { x.fillStyle = '#e9e4da'; x.fillRect(x0 - 8, y1 + 4, w + 16, 6); }
      mx.fillStyle = 'rgb(0,28,0)'; mx.fillRect(x0, y0, w, h);
      if (lit) litWindow(ex, x0, y0, w, h);
    }
  }
  if (!photo) grain(x, S, S, 14);
  const map = tex(c), em = tex(e), rm = tex(m, { srgb: false });
  const nm = nc ? tex(nc, { srgb: false }) : null;
  return { map, em, rm, nm };
}
function litWindow(x, x0, y0, w, h) {
  const col = pick(['#ffd49a', '#ffe2b8', '#ffc77e', '#fff1dc', '#d8e6ff', '#ffdcae']);
  const g = x.createLinearGradient(0, y0, 0, y0 + h);
  g.addColorStop(0, col); g.addColorStop(1, shade(col, .55));
  x.fillStyle = g; x.globalAlpha = rr(.55, 1); x.fillRect(x0, y0, w, h); x.globalAlpha = 1;
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) * k, g = ((n >> 8) & 255) * k, b = (n & 255) * k;
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// ---------- shopfront atlas: 4 cols x 8 rows of 256x128 cells
const NAMES = ['NOODLE BAR', 'PHOTO LAB', 'TEA HOUSE', 'BAKERY', 'FLOWERS', 'BOOKS', 'CAFE', 'PHARMACY', 'DUMPLINGS',
  'HARDWARE', 'RECORDS', 'BARBER', 'MARKET', 'FRUIT', 'OPTICIAN', 'LAUNDRY', 'DELI', 'TAILOR', 'RAMEN', 'GELATO',
  'VINTAGE', 'CAMERAS', '麵館', '茶室', '花店', '書局', '餅家', '藥房', '海味', '粥麵', 'BAO', 'KOPI'];
const SIGNC = [['#b3261e', '#ffe9c2'], ['#1d4d3a', '#f3e7c9'], ['#f2c230', '#221a10'], ['#13294b', '#ffffff'], ['#ece6da', '#1d1d1d'],
  ['#0f7a6b', '#ffffff'], ['#6b2737', '#f6d6a8'], ['#222222', '#ffcf5a'], ['#e85d2a', '#ffffff'], ['#2f5f8f', '#ffe08a']];
const CJK = "'PingFang SC','Hiragino Sans','Noto Sans CJK SC','Microsoft YaHei',sans-serif";

export function shopAtlas() {
  const W = 1024, H = 1024, cw = 256, ch = 128;
  const c = cv(W, H), x = c.getContext('2d'), e = cv(W, H), ex = e.getContext('2d');
  ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  let n = 0;
  for (let r = 0; r < 8; r++) for (let q = 0; q < 4; q++) {
    const X = q * cw, Y = r * ch, [bg, fg] = SIGNC[(n * 7 + r) % SIGNC.length], name = NAMES[n % NAMES.length]; n++;
    x.fillStyle = pick(['#2a2a2a', '#3b3631', '#5a5049', '#1f2a2a', '#d8d0c2']); x.fillRect(X, Y, cw, ch);
    // sign band
    x.fillStyle = bg; x.fillRect(X + 4, Y + 4, cw - 8, 30);
    x.fillStyle = fg; x.font = `bold 22px ${CJK}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(name, X + cw / 2, Y + 20);
    ex.fillStyle = bg; ex.globalAlpha = .35; ex.fillRect(X + 4, Y + 4, cw - 8, 30); ex.globalAlpha = 1;
    ex.fillStyle = fg; ex.font = x.font; ex.textAlign = 'center'; ex.textBaseline = 'middle'; ex.fillText(name, X + cw / 2, Y + 20);
    const shutter = R() < .14;
    // window
    const wx0 = X + 10, wy0 = Y + 42, ww = 168, wh = 82;
    if (shutter) {
      x.fillStyle = '#8c8c88'; x.fillRect(wx0, wy0, cw - 20, wh);
      x.strokeStyle = 'rgba(0,0,0,.35)'; for (let k = wy0; k < wy0 + wh; k += 4) { x.beginPath(); x.moveTo(wx0, k); x.lineTo(wx0 + cw - 20, k); x.stroke(); }
      x.fillStyle = 'rgba(30,30,30,.5)'; x.font = 'bold 14px sans-serif'; x.fillText(pick(['NO PARKING', '', 'KEEP CLEAR', '']), wx0 + (cw - 20) / 2, wy0 + 40);
      continue;
    }
    const inner = pick(['#4a3a2a', '#2f3a3a', '#5a4632', '#3a3030', '#6a5a46']);
    x.fillStyle = inner; x.fillRect(wx0, wy0, ww, wh);
    ex.fillStyle = 'rgba(255,200,140,.55)'; ex.fillRect(wx0, wy0, ww, wh);
    for (let s = 0; s < 3; s++) {
      const sy = wy0 + 18 + s * 22; x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(wx0 + 4, sy, ww - 8, 3);
      for (let k = 0; k < 9; k++) {
        const col = pick(['#d9a441', '#c0392b', '#e8e2d0', '#5b8c4a', '#2e6aa1', '#e07b39', '#8e5ea2', '#f3d36b']);
        x.fillStyle = col; const pw = rr(8, 16), ph = rr(8, 16);
        x.fillRect(wx0 + 6 + k * 18, sy - ph, pw, ph);
        ex.fillStyle = col; ex.globalAlpha = .5; ex.fillRect(wx0 + 6 + k * 18, sy - ph, pw, ph); ex.globalAlpha = 1;
      }
    }
    x.fillStyle = 'rgba(200,220,240,.13)';
    x.beginPath(); x.moveTo(wx0 + 20, wy0 + wh); x.lineTo(wx0 + 80, wy0); x.lineTo(wx0 + 110, wy0); x.lineTo(wx0 + 50, wy0 + wh); x.fill();
    x.strokeStyle = '#111'; x.lineWidth = 3; x.strokeRect(wx0, wy0, ww, wh);
    // door
    x.fillStyle = '#1a1d20'; x.fillRect(X + 188, wy0, 58, wh);
    x.fillStyle = inner; x.fillRect(X + 193, wy0 + 5, 48, wh - 5);
    ex.fillStyle = 'rgba(255,200,140,.4)'; ex.fillRect(X + 193, wy0 + 5, 48, wh - 5);
    x.fillStyle = '#c8c8c8'; x.fillRect(X + 233, wy0 + 40, 3, 14);
  }
  grain(x, W, H, 10);
  const map = tex(c, { rep: false }), em = tex(e, { rep: false });
  return { map, em };
}

// vertical hanging signs: 8 x 2 cells of 64x256
const VS = ['茶樓', '麵家', '金行', '當舖', '酒家', '書店', '涼茶', '燒臘', 'HOTEL', 'BAR', 'FOTO', 'KOPI', '粥', '藥', 'TEA', 'JAZZ'];
export function vsignAtlas() {
  const c = cv(512, 512), x = c.getContext('2d'), e = cv(512, 512), ex = e.getContext('2d');
  ex.fillStyle = '#000'; ex.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16; i++) {
    const X = (i % 8) * 64, Y = Math.floor(i / 8) * 256, [bg, fg] = SIGNC[(i * 3) % SIGNC.length], t = VS[i];
    x.fillStyle = bg; x.fillRect(X, Y, 64, 256);
    x.strokeStyle = fg; x.lineWidth = 3; x.strokeRect(X + 5, Y + 5, 54, 246);
    const chars = [...t], step = 230 / chars.length, fs = Math.min(40, step * .85);
    x.fillStyle = fg; x.font = `bold ${fs}px ${CJK}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    ex.fillStyle = fg; ex.font = x.font; ex.textAlign = 'center'; ex.textBaseline = 'middle';
    ex.strokeStyle = fg; ex.lineWidth = 3; ex.strokeRect(X + 5, Y + 5, 54, 246);
    chars.forEach((ch, k) => { x.fillText(ch, X + 32, Y + 13 + step * (k + .5)); ex.fillText(ch, X + 32, Y + 13 + step * (k + .5)); });
  }
  return { map: tex(c, { rep: false }), em: tex(e, { rep: false }) };
}

// awning atlas: 4 rows of stripe patterns, stripes repeat in u
export function awningAtlas() {
  const c = cv(64, 256), x = c.getContext('2d');
  const cols = ['#b02a24', '#24603f', '#24477a', '#d9772a'];
  cols.forEach((col, r) => {
    for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#efe9dc' : col; x.fillRect(i * 16, r * 64, 16, 64); }
  });
  blotches(x, 64, 256, 8, .15);
  const t = tex(c); t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

// leather-like bump for the camera body
export function leather() {
  const c = cv(256, 256), x = c.getContext('2d');
  x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    x.fillStyle = `rgba(${R() < .5 ? '0,0,0' : '255,255,255'},${rr(.05, .22)})`;
    x.beginPath(); x.arc(rr(0, 256), rr(0, 256), rr(1, 3.2), 0, 7); x.fill();
  }
  return tex(c, { srgb: false });
}

// sky: equirect gradient with sun glow, clouds and stars
export function sky(p, sunDir) {
  const W = 1024, H = 512, c = cv(W, H), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H / 2);
  g.addColorStop(0, p.zenith); g.addColorStop(.62, p.mid); g.addColorStop(1, p.horizon);
  x.fillStyle = g; x.fillRect(0, 0, W, H / 2);
  const g2 = x.createLinearGradient(0, H / 2, 0, H);
  g2.addColorStop(0, p.horizon); g2.addColorStop(.25, p.ground); g2.addColorStop(1, p.ground);
  x.fillStyle = g2; x.fillRect(0, H / 2, W, H / 2);
  const u = Math.atan2(sunDir.z, sunDir.x) / (2 * Math.PI) + .5;
  const v = Math.asin(Math.max(-1, Math.min(1, sunDir.y))) / Math.PI + .5;
  const sx = u * W, sy = (1 - v) * H;
  // horizon glow band toward the sun
  for (const off of [-W, 0, W]) {
    const hg = x.createRadialGradient(sx + off, H / 2, 0, sx + off, H / 2, W * .35);
    hg.addColorStop(0, p.glow); hg.addColorStop(1, 'rgba(0,0,0,0)');
    x.save(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = p.glowA; x.translate(0, H / 2); x.scale(1, .35); x.translate(0, -H / 2);
    x.fillStyle = hg; x.fillRect(0, 0, W, H); x.restore();
  }
  if (p.stars) {
    for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(255,255,255,${rr(.2, .9)})`; x.fillRect(rr(0, W), rr(0, H * .42), 1.2, 1.2); }
  }
  // clouds
  const cr = rng(p.cloudSeed || 3);
  for (let i = 0; i < p.clouds; i++) {
    const cx = cr() * W, cy = H * (.18 + cr() * .28), cw = 40 + cr() * 140;
    for (let k = 0; k < 7; k++) {
      const gx = cx + (cr() - .5) * cw, gy = cy + (cr() - .5) * cw * .18, r = cw * (.2 + cr() * .3);
      const cg = x.createRadialGradient(gx, gy, 0, gx, gy, r);
      cg.addColorStop(0, p.cloud); cg.addColorStop(1, 'rgba(255,255,255,0)');
      x.save(); x.translate(gx, gy); x.scale(1, .35); x.translate(-gx, -gy);
      x.fillStyle = cg; x.globalAlpha = p.cloudA; x.fillRect(gx - r, gy - r, r * 2, r * 2); x.restore();
    }
  }
  if (sunDir.y > -0.05) {
    const sg = x.createRadialGradient(sx, sy, 0, sx, sy, 60);
    sg.addColorStop(0, 'rgba(255,255,245,1)'); sg.addColorStop(.12, 'rgba(255,250,230,.95)'); sg.addColorStop(.3, p.sunHalo); sg.addColorStop(1, 'rgba(0,0,0,0)');
    x.save(); x.globalCompositeOperation = 'lighter'; x.fillStyle = sg; x.fillRect(sx - 60, sy - 60, 120, 120); x.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function grass() {
  const c = cv(512, 512), x = c.getContext('2d');
  x.fillStyle = '#4b6a2e'; x.fillRect(0, 0, 512, 512);
  blotches(x, 512, 512, 12, .3);
  for (let i = 0; i < 9000; i++) {
    const g = 70 + R() * 70;
    x.strokeStyle = `rgba(${g * .55 | 0},${g | 0},${g * .35 | 0},.55)`; x.lineWidth = 1;
    const px = R() * 512, py = R() * 512; x.beginPath(); x.moveTo(px, py); x.lineTo(px + rr(-2, 2), py - rr(3, 8)); x.stroke();
  }
  grain(x, 512, 512, 18);
  return tex(c);
}
// roughness map (green channel) with puddles for wet ground
export function puddles() {
  const c = cv(512, 512), x = c.getContext('2d');
  x.fillStyle = '#808080'; x.fillRect(0, 0, 512, 512);
  blotches(x, 512, 512, 9, 1, false);
  blotches(x, 512, 512, 30, .5, false);
  const id = x.getImageData(0, 0, 512, 512), d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = d[i], t = Math.min(1, Math.max(0, (v - 150) / 22));
    d[i] = 0; d[i + 1] = 150 - t * 142 + (R() - .5) * 14; d[i + 2] = 0;
  }
  x.putImageData(id, 0, 0);
  return tex(c, { srgb: false });
}
// tileable ripple normal map for water
export function waterNormal() {
  const N = 256, c = cv(N, N), x = c.getContext('2d'), id = x.createImageData(N, N);
  const waves = Array.from({ length: 14 }, () => [Math.round(rr(-9, 9)), Math.round(rr(-9, 9)), rr(.2, 1), R() * 6.28]);
  const h = (u, v) => waves.reduce((s, [a, b, amp, ph]) => s + amp * Math.sin(6.2832 * (a * u + b * v) / N + ph) / (1 + Math.hypot(a, b) * .3), 0);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const dx = h(i + 1, j) - h(i - 1, j), dy = h(i, j + 1) - h(i, j - 1);
    const nx = -dx * 1.4, ny = -dy * 1.4, nz = 1, l = Math.hypot(nx, ny, nz), k = (j * N + i) * 4;
    id.data[k] = (nx / l * .5 + .5) * 255; id.data[k + 1] = (ny / l * .5 + .5) * 255; id.data[k + 2] = (nz / l * .5 + .5) * 255; id.data[k + 3] = 255;
  }
  x.putImageData(id, 0, 0);
  return tex(c, { srgb: false });
}

// 2x2 atlas of leafy twig clusters with alpha, for tree canopies
export function leaves() {
  const S = 512, c = cv(S, S), x = c.getContext('2d');
  const G = [[64, 98, 40], [78, 112, 46], [90, 124, 52], [56, 88, 36], [102, 130, 58]];
  for (let q = 0; q < 4; q++) {
    const ox = (q % 2) * 256, oy = Math.floor(q / 2) * 256, cx = ox + 128, cy = oy + 128;
    x.save(); x.beginPath(); x.rect(ox, oy, 256, 256); x.clip();
    // twigs
    x.strokeStyle = 'rgba(70,52,36,1)'; x.lineCap = 'round';
    for (let t = 0; t < 7; t++) {
      const a = R() * 6.28, l = rr(50, 110);
      x.lineWidth = rr(1.5, 3); x.beginPath(); x.moveTo(cx, cy); x.quadraticCurveTo(cx + Math.cos(a + .4) * l * .5, cy + Math.sin(a + .4) * l * .5, cx + Math.cos(a) * l, cy + Math.sin(a) * l); x.stroke();
    }
    for (let i = 0; i < 150; i++) {
      // denser toward the middle, ragged at the edge
      const a = R() * 6.28, r = Math.pow(R(), .62) * 112;
      const lx = cx + Math.cos(a) * r, ly = cy + Math.sin(a) * r;
      const g = pick(G), v = rr(.72, 1.25), w = rr(6, 10), h = rr(13, 21);
      x.save(); x.translate(lx, ly); x.rotate(a + rr(-1.1, 1.1) + Math.PI / 2);
      x.fillStyle = `rgb(${g[0] * v | 0},${g[1] * v | 0},${g[2] * v | 0})`;
      x.beginPath(); x.moveTo(0, -h / 2); x.quadraticCurveTo(w, 0, 0, h / 2); x.quadraticCurveTo(-w, 0, 0, -h / 2); x.fill();
      x.strokeStyle = `rgba(${g[0] * v * 1.35 | 0},${g[1] * v * 1.3 | 0},${g[2] * v * 1.2 | 0},.55)`; x.lineWidth = .8;
      x.beginPath(); x.moveTo(0, -h / 2 + 2); x.lineTo(0, h / 2 - 2); x.stroke();
      x.restore();
    }
    x.restore();
  }
  const t = tex(c, { rep: false });
  t.premultiplyAlpha = false;
  return t;
}
