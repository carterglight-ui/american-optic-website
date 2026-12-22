// The city: streets, blocks, buildings, props, sky and light.
import * as THREE from 'three';
import { Geo, M4, rayBox } from './geo.js?v=20261222a';
import * as T from './textures.js?v=20261222a';

export const HX = -112;
export const XS = [-90, -30, 30, 90], ZS = [-90, -30, 30, 90], LIM = 150, BOUND = 136;
export const XNAMES = ['Harbor St', 'Mercer St', 'Jade St', 'Orchard St'];
export const ZNAMES = ['North Row', 'Grand Avenue', 'Canal St', 'Ferry Rd'];
export const dims = (axis, i) => (axis === 'z' && i === 1) ? { road: 18, side: 5 } : { road: 10, side: 3.5 };

export const TIMES = {
  morning: {
    label: 'Morning', el: 15, az: 100, sun: 0xffe2c0, sunI: 2.7, hemiS: 0x9fb6dc, hemiG: 0x5d554c, hemiI: .95, envI: .75, bgI: 1,
    sky: { zenith: '#4f86cc', mid: '#a9c6e3', horizon: '#e9e1d2', ground: '#7d7870', glow: '#ffd29a', glowA: .7, sunHalo: 'rgba(255,220,170,.45)', cloud: 'rgba(255,244,232,1)', cloudA: .5, clouds: 26, cloudSeed: 5 },
    fog: 0xcfd3d2, fogD: .0068, night: 0, ev: 14, base: 1.05, K: 5500,
  },
  noon: {
    label: 'Midday', el: 62, az: 150, sun: 0xfff6ea, sunI: 3.3, hemiS: 0x9ebbe6, hemiG: 0x67615a, hemiI: .9, envI: .85, bgI: 1,
    sky: { zenith: '#2c69bf', mid: '#83b1e4', horizon: '#d6e3ef', ground: '#85837f', glow: '#ffffff', glowA: .2, sunHalo: 'rgba(255,255,240,.6)', cloud: '#ffffff', cloudA: .6, clouds: 30, cloudSeed: 9 },
    fog: 0xc3d1dd, fogD: .006, night: 0, ev: 15, base: .82, K: 5500,
  },
  golden: {
    label: 'Golden hour', el: 7, az: 262, sun: 0xffa45a, sunI: 3.4, hemiS: 0x7d8fb5, hemiG: 0x6b4c38, hemiI: .65, envI: .65, bgI: 1,
    sky: { zenith: '#3a5b9c', mid: '#c49b92', horizon: '#ffbe78', ground: '#6a5244', glow: '#ff9548', glowA: .95, sunHalo: 'rgba(255,170,80,.65)', cloud: 'rgba(255,186,150,1)', cloudA: .55, clouds: 22, cloudSeed: 4 },
    fog: 0xd8a27c, fogD: .0075, night: .3, ev: 12, base: 1.15, K: 4900,
  },
  blue: {
    label: 'Blue hour', el: -6, az: 265, moonEl: 50, sun: 0x8fa4ff, sunI: .22, hemiS: 0x4a5f9e, hemiG: 0x1d1c24, hemiI: .55, envI: .55, bgI: 1,
    sky: { zenith: '#0e1a40', mid: '#34488a', horizon: '#c27c78', ground: '#22222c', glow: '#ff8a5a', glowA: .45, sunHalo: 'rgba(0,0,0,0)', cloud: 'rgba(120,110,170,1)', cloudA: .35, clouds: 14, cloudSeed: 7 },
    fog: 0x3b4470, fogD: .0085, night: 1, ev: 8, base: 1.7, K: 7000,
  },
  night: {
    label: 'Night', el: -30, az: 200, moonEl: 55, sun: 0x9fb2ff, sunI: .1, hemiS: 0x24305a, hemiG: 0x1a1612, hemiI: .38, envI: .4, bgI: 1,
    sky: { zenith: '#04060e', mid: '#0d1428', horizon: '#3a2c30', ground: '#141418', glow: '#ff9a50', glowA: .25, sunHalo: 'rgba(0,0,0,0)', cloud: 'rgba(80,70,80,1)', cloudA: .3, clouds: 10, stars: true, cloudSeed: 2 },
    fog: 0x1b1d28, fogD: .009, night: 1, ev: 5, base: 3, K: 3400,
  },
};

const R = T.rng(2024);
const rr = (a, b) => a + (b - a) * R();
const ri = (a, b) => Math.floor(rr(a, b + 1));
const pick = a => a[Math.floor(R() * a.length)];
const hexc = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const SPH = new THREE.IcosahedronGeometry(1, 1);
const SPH0 = new THREE.IcosahedronGeometry(1, 0);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 10);
const CYL16 = new THREE.CylinderGeometry(1, 1, 1, 24);
const CONE = new THREE.ConeGeometry(1, 1, 12, 1, true);

// Per time of day: total light falling on open ground, in scene units. The sky photo sets
// how that splits between sun and sky, and its colour.
const E_T = { morning: 2.2, noon: 4.0, golden: 1.5, blue: .34, night: .085 };
// overcast: light relative to clear, and a tint for the cloud deck
const GREY = { morning: [.5, [1, 1, 1]], noon: [.45, [1, 1, 1]], golden: [.42, [1, .86, .72]], blue: [.8, [.62, .7, 1]], night: [1.4, [1, .64, .4]] };
const D2R = Math.PI / 180;

// Sun and sky numbers measured from each sky photo (see tools/prepsky.py):
// k = how the JPEG was scaled from real radiance, Esky = sky light on open ground,
// sun.E = sunlight on a surface facing the sun, sun.el = its elevation.
export const SKYMETA = {
  morning: { k: .6943, Esky: .7919, sun: { el: 40.15, E: 7.964, color: [1.0636, .9915, .8965] } },
  noon: { k: .1653, Esky: 1.5354, sun: { el: 47.87, E: 4.465, color: [1, 1.0083, .9181] } },
  golden: { k: .1169, Esky: 1.0192, sun: { el: 5.84, E: 8.170, color: [1.2225, .9978, .3665] } },
  blue: { k: .1823, Esky: 3.5445, sun: null },
  night: { k: 1.1007, Esky: .2845, sun: { el: 17.06, E: .8123, color: [.9273, 1.0049, 1.1658] } },
  overcast: { k: .2188, Esky: 4.0342, sun: null },
  rain: { k: .3145, Esky: 4.6699, sun: null },
};

// Phones get smaller sky and road images and keep one sky in memory at a time.
export let LOW = false;
export const setLow = v => { LOW = v; };
export const diag = { tex: 0, texTotal: 0, sky: '', errors: [] };
const imgEl = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not load ' + src)); i.src = src; });
// Read the file's bytes first and show them from a blob: address, which every viewer allows;
// fall back to loading the file directly.
export async function loadImage(src) {
  try {
    const r = await fetch(src);
    if (!r.ok) throw new Error(src + ': ' + r.status);
    return await imgEl(URL.createObjectURL(await r.blob()));
  } catch (e) {
    try { return await imgEl(src); } catch (e2) { diag.errors.push(String(e.message || e)); throw e2; }
  }
}
export const TEXTURES = ['road_d', 'road_n', 'road_r', 'walk_d', 'walk_n', 'walk_r', 'cobble_d', 'cobble_n', 'cobble_r', 'granite_d', 'granite_n', 'granite_r',
  'grass_d', 'grass_n', 'grass_r', 'brick_d', 'brick_n', 'bark_d', 'bark_n', 'sandstone_d', 'sandstone_n', 'plaster_g', 'plaster_n', 'concrete_g', 'concrete_n',
  'stucco_g', 'stucco_n', 'ftile_g', 'ftile_n'];
// Photo textures; any that fail to load fall back to the drawn ones.
export async function loadTextures(onProgress = () => { }) {
  const A = {}; let n = 0;
  diag.texTotal = TEXTURES.length;
  const file = k => LOW && k.startsWith('road_') ? `tex/${k}_m.jpg` : `tex/${k}.jpg`;
  await Promise.all(TEXTURES.map(k => loadImage(file(k)).then(i => { A[k] = i; diag.tex++; }, () => { A[k] = null; }).then(() => onProgress(++n / TEXTURES.length))));
  return A;
}

// Hide repeats on big surfaces: vary brightness over tens of metres and, for mode 2,
// blend in a rotated, rescaled copy of the same texture.
// Leaf cards: cut out by alpha, shaded with the crown normals on both sides.
function leafMat(map) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: .42, side: THREE.DoubleSide, vertexColors: true, roughness: .78 });
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal *= faceDirection;');
  };
  m.customProgramCacheKey = () => 'leaf';
  return m;
}
function breakTiling(m, mode) {
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
#ifdef USE_MAP
  vec2 tuv = vMapUv;
  vec4 tA = texture2D( map, tuv );
  ${mode === 2 ? 'vec4 tB = texture2D( map, mat2( .8, -.6, .6, .8 ) * tuv * .53 + vec2( .31, .17 ) ); tA = mix( tA, tB, smoothstep( .3, .7, vnz( tuv * .17 + 5.3 ) ) );' : ''}
  tA.rgb *= .8 + .36 * vnz( tuv * .09 + 1.7 );
  diffuseColor *= tA;
#endif`).replace('void main() {', `
float vh( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float vnz( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
  return mix( mix( vh( i ), vh( i + vec2( 1, 0 ) ), f.x ), mix( vh( i + vec2( 0, 1 ) ), vh( i + 1. ), f.x ), f.y ); }
void main() {`);
  };
  m.customProgramCacheKey = () => 'detile' + mode;
}

export function buildWorld(renderer, A = {}, onProgress = () => { }, opt = {}) {
  const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  T.setAniso(ANISO);
  const scene = new THREE.Scene();
  const G = {}; const geo = k => (G[k] ||= new Geo());
  const colliders = [], focusBoxes = [], slabs = [], blocks = [];

  // ---------- textures & materials
  const tx = {
    asphalt: T.asphalt(), pav: T.pavers(), plaza: T.pavers([192, 184, 170], 2), cob: T.cobbles(),
    shop: T.shopAtlas(), vs: T.vsignAtlas(), awn: T.awningAtlas(), radial: T.radial(),
  };
  const std = o => new THREE.MeshStandardMaterial(o);
  const imgTex = (img, srgb, rep) => {
    const t = new THREE.Texture(img); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = ANISO; t.repeat.set(rep[0], rep[1]); return t;
  };
  // A photo-scanned material: colour, surface relief and roughness maps tiled `rep` times per UV unit.
  const pbr = (name, rep, o = {}, detile = 0) => {
    const d = A[name + '_d'], n = A[name + '_n'], r = A[name + '_r'];
    if (!d) return null;
    const m = std({ map: imgTex(d, true, rep), roughness: r ? 1 : .85, ...o });
    if (n) { m.normalMap = imgTex(n, false, rep); m.normalScale = new THREE.Vector2(o.ns || 1, o.ns || 1); }
    if (r) m.roughnessMap = imgTex(r, false, rep);
    if (detile) breakTiling(m, detile);
    return m;
  };
  const mats = {
    asphalt: pbr('road', [8 / 3, 8 / 3], { ns: .9 }, 2) || std({ map: tx.asphalt, roughness: .92 }),
    paint: std({ color: 0xdedcd3, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    yellow: std({ color: 0xd9aa32, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    sidewalk: pbr('walk', [.8, .8], {}, 1) || std({ map: tx.pav, roughness: .9 }),
    curb: pbr('granite', [.5, .5], { color: 0xc8c4bc }) || std({ color: 0x9b978f, roughness: .9 }),
    lane: pbr('cobble', [2, 2], { ns: 1.3, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }, 1) || std({ map: tx.cob, roughness: .82, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    plaza: pbr('granite', [2, 2], {}, 1) || std({ map: tx.plaza, roughness: .85 }),
    shop: std({ map: tx.shop.map, emissiveMap: tx.shop.em, emissive: 0xffffff, emissiveIntensity: .3, roughness: .55 }),
    roof: std({ color: 0x7a766f, roughness: .95, vertexColors: true }),
    metal: std({ color: 0x2b2e31, roughness: .45, metalness: .7 }),
    painted: std({ vertexColors: true, roughness: .7 }),
    cloth: std({ vertexColors: true, roughness: .92, side: THREE.DoubleSide }),
    awning: std({ map: tx.awn, roughness: .88, side: THREE.DoubleSide }),
    foliage: leafMat(T.leaves()),
    bark: pbr('bark', [2, 3], { ns: 1.4 }) || std({ color: 0x4b3b2d, roughness: .95 }),
    lamp: std({ color: 0x333333, emissive: 0xffd7a0, emissiveIntensity: 0 }),
    bulb: std({ color: 0xfff1cf, emissive: 0xffc777, emissiveIntensity: .4 }),
    lantern: std({ color: 0xb0261c, emissive: 0xff3a1c, emissiveIntensity: .1, roughness: .6 }),
    vsign: std({ map: tx.vs.map, emissiveMap: tx.vs.em, emissive: 0xffffff, emissiveIntensity: .3, roughness: .6 }),
    glow: new THREE.MeshBasicMaterial({ map: tx.radial, color: 0xffb870, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    water: std({ color: 0x24404a, roughness: .04, metalness: .3 }),
    stone: pbr('sandstone', [1 / 3, 1 / 3], { color: 0xe2ddd4 }) || std({ color: 0xb8b1a4, roughness: .8 }),
    grass: pbr('grass', [1.5, 1.5], { color: 0xa9cf86 }, 2) || std({ map: T.grass(), roughness: .95 }),
    sea: std({ color: 0x1d3a44, roughness: .12, metalness: 0, normalMap: T.waterNormal(), normalScale: new THREE.Vector2(.35, .35), envMapIntensity: 1.3 }),
    hull: std({ vertexColors: true, roughness: .45 }),
    tlxr: std({ color: 0x220000, emissive: 0xff2010, emissiveIntensity: 0 }),
    tlxg: std({ color: 0x002200, emissive: 0x20ff90, emissiveIntensity: 0 }),
    tlzr: std({ color: 0x220000, emissive: 0xff2010, emissiveIntensity: 0 }),
    tlzg: std({ color: 0x002200, emissive: 0x20ff90, emissiveIntensity: 0 }),
  };
  T.STYLES.forEach((st, k) => {
    const f = T.facade(st, A, opt.facadeSize || 512);
    mats['f' + k] = std({ map: f.map, emissiveMap: f.em, emissive: 0xffffff, emissiveIntensity: 0, roughnessMap: f.rm, metalnessMap: f.rm, roughness: 1, metalness: 1, vertexColors: true });
    if (f.nm) { mats['f' + k].normalMap = f.nm; mats['f' + k].normalScale = new THREE.Vector2(1.2, 1.2); }
  });
  onProgress(.25);

  // ---------- blocks
  const edges = [-LIM, ...XS, LIM], zedges = [-LIM, ...ZS, LIM];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
    const dw = i > 0 ? dims('x', i - 1) : null, de = i < 4 ? dims('x', i) : null;
    const dn = j > 0 ? dims('z', j - 1) : null, ds = j < 4 ? dims('z', j) : null;
    const b = {
      i, j,
      x0: i > 0 ? edges[i] + dw.road / 2 + dw.side : -LIM, x1: i < 4 ? edges[i + 1] - de.road / 2 - de.side : LIM,
      z0: j > 0 ? zedges[j] + dn.road / 2 + dn.side : -LIM, z1: j < 4 ? zedges[j + 1] - ds.road / 2 - ds.side : LIM,
      sw: dw ? dw.side : 0, se: de ? de.side : 0, sn: dn ? dn.side : 0, ss: ds ? ds.side : 0,
      type: i === 0 ? 'harbor' : (i === 2 && j === 2) ? 'plaza' : (i === 2 && j === 3) ? 'lane' : (i === 1 && j === 3) ? 'park' : 'city',
    };
    blocks.push(b);
    if (b.type === 'harbor') continue;
    const s = { x0: b.x0 - b.sw, x1: b.x1 + b.se, z0: b.z0 - b.sn, z1: b.z1 + b.ss };
    slabs.push(s);
    geo(b.type === 'plaza' ? 'plaza' : 'sidewalk').box(s.x0, 0, s.z0, s.x1, .15, s.z1, { faces: 'Y', s: b.type === 'plaza' ? 1 / 4 : 1 / 2.4 });
    geo('curb').box(s.x0, 0, s.z0, s.x1, .15, s.z1, { faces: 'xXzZ', s: 1 });
  }

  // ---------- buildings
  function split(r, out, maxS) {
    const w = r.x1 - r.x0, d = r.z1 - r.z0;
    if ((w <= maxS && d <= maxS) || (w < maxS * 1.5 && d < maxS * 1.5 && R() < .25)) { out.push(r); return; }
    if (w > d) { const m = r.x0 + w * rr(.36, .64); split({ ...r, x1: m }, out, maxS); split({ ...r, x0: m }, out, maxS); }
    else { const m = r.z0 + d * rr(.36, .64); split({ ...r, z1: m }, out, maxS); split({ ...r, z0: m }, out, maxS); }
  }
  const GH = 4.5, FH = 3.2;
  const SHOPCELL = () => { const c = ri(0, 3), r = ri(0, 7); return [c / 4 + .002, 1 - (r + 1) / 8 + .004, (c + 1) / 4 - .002, 1 - r / 8 - .004]; };
  function building(L, front, o) {
    const floors = ri(o.f[0], o.f[1]), h = GH + floors * FH + .6;
    const style = pick(o.styles), fk = 'f' + style;
    const tv = rr(.86, 1.1), tint = [tv * rr(.94, 1.06), tv, tv * rr(.94, 1.06)];
    const faces = [
      { p: [L.x1, L.z0], q: [L.x0, L.z0], n: [0, -1], k: 'n' },
      { p: [L.x0, L.z1], q: [L.x1, L.z1], n: [0, 1], k: 's' },
      { p: [L.x1, L.z1], q: [L.x1, L.z0], n: [1, 0], k: 'e' },
      { p: [L.x0, L.z0], q: [L.x0, L.z1], n: [-1, 0], k: 'w' },
    ];
    for (const f of faces) {
      const len = Math.hypot(f.q[0] - f.p[0], f.q[1] - f.p[1]), u0 = ri(0, 3) * .25;
      geo(fk).wall(f.p[0], f.p[1], f.q[0], f.q[1], GH, h, [u0, 0, u0 + len / 12, (h - GH) / 12.8], tint);
      if (front[f.k]) {
        const ins = .35, ix = -f.n[0] * ins, iz = -f.n[1] * ins;
        const P = [f.p[0] + ix, f.p[1] + iz], Q = [f.q[0] + ix, f.q[1] + iz];
        const k = Math.max(1, Math.round(len / 7.5));
        for (let s = 0; s < k; s++) {
          const a = s / k, b = (s + 1) / k;
          geo('shop').wall(P[0] + (Q[0] - P[0]) * a, P[1] + (Q[1] - P[1]) * a, P[0] + (Q[0] - P[0]) * b, P[1] + (Q[1] - P[1]) * b, .15, GH, SHOPCELL());
        }
        geo('roof').quad([f.p[0], GH, f.p[1]], [P[0], GH, P[1]], [Q[0], GH, Q[1]], [f.q[0], GH, f.q[1]], [0, 0, 1, 1], [.8, .8, .8]);
        o.onFront && o.onFront(f, len, h);
      } else {
        geo(fk).wall(f.p[0], f.p[1], f.q[0], f.q[1], 0, GH, [u0, -GH / 12.8, u0 + len / 12, 0], tint);
      }
    }
    const ct = [tint[0] * .85, tint[1] * .85, tint[2] * .85];
    geo('roof').box(L.x0 - .22, h, L.z0 - .22, L.x1 + .22, h + .45, L.z1 + .22, { faces: 'xXzZYy', col: ct });
    for (let k = ri(0, 2); k > 0; k--) {
      const w = rr(1.2, 3), d = rr(1, 2.5), cx = rr(L.x0 + w, L.x1 - w), cz = rr(L.z0 + d, L.z1 - d), hh = rr(.8, 2.2);
      if (L.x1 - L.x0 > 2 * w && L.z1 - L.z0 > 2 * d) geo('painted').box(cx - w / 2, h + .45, cz - d / 2, cx + w / 2, h + .45 + hh, cz + d / 2, { col: hexc(pick([0x8a8a86, 0x9b968c, 0x6f726f])) });
    }
    colliders.push({ x0: L.x0, x1: L.x1, z0: L.z0, z1: L.z1 });
    focusBoxes.push({ x0: L.x0, x1: L.x1, y0: 0, y1: h + .45, z0: L.z0, z1: L.z1 });
    return h;
  }

  // details for frontages
  const AWN_ROW = r => [0, 1 - (r + 1) / 4 + .01, 0, 1 - r / 4 - .01];
  function awning(f, len, y = 3.4, depth = 1.3, row = ri(0, 3)) {
    const [px, pz] = f.p, [qx, qz] = f.q, nx = f.n[0], nz = f.n[1];
    const [, v0, , v1] = AWN_ROW(row), u = len / 1.4;
    const yo = y - depth * .45;
    geo('awning').quad([px, y, pz], [qx, y, qz], [qx + nx * depth, yo, qz + nz * depth], [px + nx * depth, yo, pz + nz * depth], [0, v0, u, v1]);
    geo('awning').quad([px + nx * depth, yo - .28, pz + nz * depth], [qx + nx * depth, yo - .28, qz + nz * depth], [qx + nx * depth, yo, qz + nz * depth], [px + nx * depth, yo, pz + nz * depth], [0, v0, u, v1]);
  }
  function vsign(f, t, y = rr(4.8, 6.5)) {
    const [px, pz] = f.p, [qx, qz] = f.q, nx = f.n[0], nz = f.n[1];
    const ax = px + (qx - px) * t, az = pz + (qz - pz) * t;
    const c = ri(0, 15), u0 = (c % 8) / 8, v0 = c < 8 ? .5 : 0;
    const a = [ax + nx * .25, y - 1.3, az + nz * .25], b = [ax + nx * 1.0, y - 1.3, az + nz * 1.0];
    const suv = [u0 + .004, v0 + .004, u0 + 1 / 8 - .004, v0 + .5 - .004];
    geo('vsign').quad(a, b, [b[0], y + 1.3, b[2]], [a[0], y + 1.3, a[2]], suv);
    geo('vsign').quad(b, a, [a[0], y + 1.3, a[2]], [b[0], y + 1.3, b[2]], suv);
    geo('metal').box(Math.min(ax, ax + nx * 1.1) - .03, y + 1.3, Math.min(az, az + nz * 1.1) - .03, Math.max(ax, ax + nx * 1.1) + .03, y + 1.36, Math.max(az, az + nz * 1.1) + .03);
    focusBoxes.push({ x0: Math.min(a[0], b[0]) - .05, x1: Math.max(a[0], b[0]) + .05, y0: y - 1.3, y1: y + 1.3, z0: Math.min(a[2], b[2]) - .05, z1: Math.max(a[2], b[2]) + .05 });
  }
  function acUnits(f, len, h, n) {
    const [px, pz] = f.p, [qx, qz] = f.q, nx = f.n[0], nz = f.n[1];
    for (let k = 0; k < n; k++) {
      const t = rr(.1, .9), fl = ri(0, Math.floor((h - GH) / FH) - 1), y = GH + fl * FH + .45;
      const ax = px + (qx - px) * t, az = pz + (qz - pz) * t;
      const w = .8, d = .45, hh = .55, along = [(qx - px) / len, (qz - pz) / len];
      const cx = ax + nx * d / 2, cz = az + nz * d / 2;
      const hx = Math.abs(along[0]) * w / 2 + Math.abs(nx) * d / 2, hz = Math.abs(along[1]) * w / 2 + Math.abs(nz) * d / 2;
      geo('painted').box(cx - hx, y, cz - hz, cx + hx, y + hh, cz + hz, { col: hexc(pick([0xd8d6cf, 0xc8c6bf, 0xb8b4aa])) });
    }
  }

  const avenueBlock = b => b.j === 1 || b.j === 2;
  for (const b of blocks) {
    if (b.type === 'plaza' || b.type === 'harbor' || b.type === 'park') continue;
    if (b.type === 'lane') {
      for (const half of [{ x0: b.x0, x1: -3.5, z0: b.z0, z1: b.z1 }, { x0: 3.5, x1: b.x1, z0: b.z0, z1: b.z1 }]) {
        const out = []; split(half, out, 9.5);
        for (const L of out) {
          const front = { w: L.x0 <= half.x0 + .01, e: L.x1 >= half.x1 - .01, n: L.z0 <= half.z0 + .01, s: L.z1 >= half.z1 - .01 };
          if (!(front.w || front.e || front.n || front.s)) continue;
          building(L, front, {
            f: [2, 5], styles: [0, 1, 4, 4, 6, 7],
            onFront: (f, len, h) => {
              const lane = Math.abs(f.p[0]) < 3.6 && Math.abs(f.q[0]) < 3.6;
              if (lane) {
                if (R() < .75) awning(f, len, rr(3.2, 3.6), rr(1.0, 1.5));
                for (let k = 0; k < (R() < .7 ? 2 : 1); k++) vsign(f, rr(.15, .85));
                acUnits(f, len, h, ri(2, 6));
              } else if (R() < .4) awning(f, len);
            },
          });
        }
      }
      continue;
    }
    const outer = b.i === 0 || b.i === 4 || b.j === 0 || b.j === 4;
    const out = []; split(b, out, outer ? 22 : avenueBlock(b) ? 19 : 16);
    for (const L of out) {
      const front = { w: L.x0 <= b.x0 + .01, e: L.x1 >= b.x1 - .01, n: L.z0 <= b.z0 + .01, s: L.z1 >= b.z1 - .01 };
      if (!(front.w || front.e || front.n || front.s)) continue;
      const tall = avenueBlock(b) && !outer;
      building(L, front, {
        f: tall ? [5, 17] : outer ? [4, 12] : [3, 9],
        styles: tall ? [2, 3, 3, 5, 0, 1, 7] : [0, 1, 2, 4, 5, 6, 7],
        onFront: (f, len, h) => {
          if (R() < .3) awning(f, len);
          if (R() < .18) vsign(f, rr(.2, .8));
          if (R() < .25) acUnits(f, len, h, ri(1, 4));
        },
      });
    }
  }
  // distant skyline ring
  for (let a = 0; a < Math.PI * 2; a += .09) {
    const across = Math.cos(a) < -.3, r = across ? rr(330, 390) : rr(168, 200), w = rr(14, 26) * (across ? 1.6 : 1), d = rr(14, 26) * (across ? 1.6 : 1), x = Math.cos(a) * r, z = Math.sin(a) * r * (across ? 1.4 : 1);
    const h = rr(18, 85) * (across ? 1.5 : 1), fk = 'f' + pick([2, 3, 5, 0]);
    const L = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 };
    for (const [p, q] of [[[L.x1, L.z0], [L.x0, L.z0]], [[L.x0, L.z1], [L.x1, L.z1]], [[L.x1, L.z1], [L.x1, L.z0]], [[L.x0, L.z0], [L.x0, L.z1]]]) {
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      geo(fk).wall(p[0], p[1], q[0], q[1], -1.2, h, [0, -GH / 12.8, len / 12, (h - GH) / 12.8], [.9, .9, .9]);
    }
    geo('roof').box(L.x0, h, L.z0, L.x1, h + .4, L.z1, { faces: 'Y' });
  }
  onProgress(.5);

  // ---------- ground and road markings
  geo('asphalt').quad([HX, 0, 260], [260, 0, 260], [260, 0, -260], [HX, 0, -260], [HX / 8, -260 / 8, 260 / 8, 260 / 8]);
  const inInter = (v, centers, axis) => centers.some((c, k) => Math.abs(v - c) < dims(axis, k).road / 2 + 1);
  XS.forEach((xc, k) => {
    const d = dims('x', k);
    for (let z = -LIM; z < LIM; z += 9) if (!inInter(z, ZS, 'z') && !inInter(z + 3, ZS, 'z')) geo('paint').box(xc - .08, 0, z, xc + .08, .01, z + 3, { faces: 'Y' });
    ZS.forEach((zc, m) => {
      const dz = dims('z', m);
      for (const sgn of [-1, 1]) {
        const z0 = zc + sgn * (dz.road / 2 + 1.2);
        for (let x = xc - d.road / 2 + .6; x < xc + d.road / 2 - .4; x += 1.1) geo('paint').box(x, 0, Math.min(z0, z0 + sgn * 3), x + .55, .01, Math.max(z0, z0 + sgn * 3), { faces: 'Y' });
      }
    });
  });
  ZS.forEach((zc, k) => {
    const d = dims('z', k);
    for (let x = -LIM; x < LIM; x += 9) {
      if (inInter(x, XS, 'x') || inInter(x + 3, XS, 'x')) continue;
      if (k === 1) {
        geo('yellow').box(x, 0, zc - .28, x + 9, .01, zc - .14, { faces: 'Y' });
        geo('yellow').box(x, 0, zc + .14, x + 9, .01, zc + .28, { faces: 'Y' });
        for (const o of [-4.5, 4.5]) geo('paint').box(x, 0, zc + o - .08, x + 3, .01, zc + o + .08, { faces: 'Y' });
      } else geo('paint').box(x, 0, zc - .08, x + 3, .01, zc + .08, { faces: 'Y' });
    }
    XS.forEach((xc, m) => {
      const dx = dims('x', m);
      for (const sgn of [-1, 1]) {
        const x0 = xc + sgn * (dx.road / 2 + 1.2);
        for (let z = zc - d.road / 2 + .6; z < zc + d.road / 2 - .4; z += 1.1) geo('paint').box(Math.min(x0, x0 + sgn * 3), 0, z, Math.max(x0, x0 + sgn * 3), .01, z + .55, { faces: 'Y' });
      }
    });
  });

  // ---------- props
  const lampPts = [];
  function lamp(x, z, ry) {
    geo('metal').add(CYL, M4(x, 3.25, z, 0, 0, 0, .07, 6.5, .07));
    geo('metal').add(CYL, M4(x, .3, z, 0, 0, 0, .13, .6, .13));
    const ax = x - Math.sin(ry) * .7, az = z - Math.cos(ry) * .7;
    geo('metal').obox(ax, 6.45, az, .08, .08, 1.4, ry);
    const hx = x - Math.sin(ry) * 1.35, hz = z - Math.cos(ry) * 1.35;
    geo('metal').obox(hx, 6.4, hz, .32, .14, .6, ry);
    geo('lamp').obox(hx, 6.32, hz, .26, .03, .5, ry);
    geo('glow').quad([hx - 5, .17, hz + 5], [hx + 5, .17, hz + 5], [hx + 5, .17, hz - 5], [hx - 5, .17, hz - 5], [0, 0, 1, 1]);
    colliders.push({ x0: x - .2, x1: x + .2, z0: z - .2, z1: z + .2 });
    focusBoxes.push({ x0: x - .1, x1: x + .1, y0: 0, y1: 6.5, z0: z - .1, z1: z + .1 });
    lampPts.push([hx, hz]);
  }
  const LEAF = [0x3f6b2e, 0x4c7a34, 0x5a8a3a, 0x37602a, 0x6b8f3c, 0x7a9440];
  // Trees: tapered trunk and limbs, canopy of leaf cards whose normals point out from the
  // crown so it shades like a soft mass; alpha cutouts give dappled shadows.
  const TRUNK = new THREE.CylinderGeometry(.62, 1, 1, 9, 1);
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _t = new THREE.Vector3(), _q = new THREE.Vector3();
  function leafCard(g, cx, cy, cz, size, ox, oy, oz, col) {
    // random facing, biased outward from the crown centre
    _a.set(cx - ox, (cy - oy) * .6, cz - oz).normalize().multiplyScalar(.7).add(_q.set(R() - .5, R() - .5, R() - .5)).normalize();
    _t.set(0, 1, 0).cross(_a); if (_t.lengthSq() < 1e-4) _t.set(1, 0, 0); _t.normalize();
    _b.crossVectors(_a, _t);
    const rot = R() * 6.28, cr = Math.cos(rot), sr = Math.sin(rot), h = size / 2;
    const ux = (_t.x * cr + _b.x * sr) * h, uy = (_t.y * cr + _b.y * sr) * h, uz = (_t.z * cr + _b.z * sr) * h;
    const vx = (_b.x * cr - _t.x * sr) * h, vy = (_b.y * cr - _t.y * sr) * h, vz = (_b.z * cr - _t.z * sr) * h;
    const q = ri(0, 3), u0 = (q % 2) * .5, v0 = Math.floor(q / 2) * .5, base = g.count;
    const corners = [[-1, -1, u0, v0], [1, -1, u0 + .5, v0], [1, 1, u0 + .5, v0 + .5], [-1, 1, u0, v0 + .5]];
    for (const [i, j, u, v] of corners) {
      const px = cx + ux * i + vx * j, py = cy + uy * i + vy * j, pz = cz + uz * i + vz * j;
      g.p.push(px, py, pz);
      _q.set(px - ox, (py - oy) * 1.3, pz - oz).normalize().multiplyScalar(.75).addScaledVector(_a, .25).normalize();
      g.n.push(_q.x, _q.y, _q.z); g.u.push(u, v); g.c.push(col[0], col[1], col[2]);
    }
    g.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  function tree(x, z, s = rr(.85, 1.2)) {
    const lean = [rr(-.04, .04), rr(-.04, .04)], fork = rr(2.3, 2.9) * s;
    geo('bark').add(TRUNK, M4(x, fork / 2, z, lean[0], 0, lean[1], .17 * s, fork, .17 * s));
    const tx = x + lean[1] * -fork, tz = z + lean[0] * fork;
    const lc = hexc(pick(LEAF)), ll = lc[0] * .2126 + lc[1] * .7152 + lc[2] * .0722;
    const tint = lc.map(v => 1 + (v / ll - 1) * .35), crown = [tx, fork + 2.4 * s, tz];
    const clusters = [[tx, fork + 3.1 * s, tz]];
    const nb = ri(3, 5), yaw0 = R() * 6.28;
    for (let k = 0; k < nb; k++) {
      const yaw = yaw0 + k / nb * 6.28 + rr(-.4, .4), tilt = rr(.5, .9), len = rr(1.4, 2.1) * s, y0 = fork - rr(0, .35) * s;
      const dx = Math.sin(tilt) * Math.cos(yaw), dy = Math.cos(tilt), dz = Math.sin(tilt) * Math.sin(yaw);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(tx + dx * len / 2, y0 + dy * len / 2, tz + dz * len / 2),
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz)), new THREE.Vector3(.07 * s, len, .07 * s));
      geo('bark').add(TRUNK, m);
      clusters.push([tx + dx * len * .92, y0 + dy * len * .92 + .45 * s, tz + dz * len * .92]);
    }
    const g = geo('foliage');
    for (const [cx, cy, cz] of clusters) for (let k = 0; k < 24; k++) {
      const a = R() * 6.28, r = Math.pow(R(), .5) * 1.25 * s, yy = (R() - .5) * 1.5 * s;
      const v = rr(.8, 1.15);
      leafCard(g, cx + Math.cos(a) * r, cy + yy, cz + Math.sin(a) * r, rr(1.1, 1.6) * s, crown[0], crown[1], crown[2], [tint[0] * v, tint[1] * v, tint[2] * v]);
    }
    colliders.push({ x0: x - .25, x1: x + .25, z0: z - .25, z1: z + .25 });
    focusBoxes.push({ x0: x - .15, x1: x + .15, y0: 0, y1: fork + .5, z0: z - .15, z1: z + .15 });
    focusBoxes.push({ x0: tx - 2.2 * s, x1: tx + 2.2 * s, y0: fork + .6 * s, y1: fork + 4.6 * s, z0: tz - 2.2 * s, z1: tz + 2.2 * s, soft: true });
  }
  function bench(x, z, ry) {
    const wood = hexc(0x8a6240);
    geo('painted').obox(x, .45, z, 1.8, .06, .45, ry, wood);
    const bx = x + Math.sin(ry) * .22, bz = z + Math.cos(ry) * .22;
    geo('painted').obox(bx, .75, bz, 1.8, .35, .05, ry, wood);
    for (const s of [-.75, .75]) geo('metal').obox(x + Math.cos(ry) * s, .22, z - Math.sin(ry) * s, .06, .45, .45, ry);
    colliders.push({ x0: x - .9, x1: x + .9, z0: z - .9, z1: z + .9 });
    focusBoxes.push({ x0: x - .9, x1: x + .9, y0: 0, y1: .95, z0: z - .9, z1: z + .9 });
  }
  function bin(x, z) {
    geo('painted').add(CYL, M4(x, .5, z, 0, 0, 0, .28, 1, .28), hexc(0x2f4a3a));
    focusBoxes.push({ x0: x - .28, x1: x + .28, y0: 0, y1: 1, z0: z - .28, z1: z + .28 });
    colliders.push({ x0: x - .3, x1: x + .3, z0: z - .3, z1: z + .3 });
  }
  function umbrella(x, z, r, col, h = 2.4) {
    geo('metal').add(CYL, M4(x, h / 2, z, 0, 0, 0, .03, h, .03));
    geo('cloth').add(CONE, M4(x, h + .22, z, 0, R(), 0, r, .45, r), hexc(col));
    focusBoxes.push({ x0: x - r, x1: x + r, y0: h, y1: h + .45, z0: z - r, z1: z + r, soft: true });
  }

  // lamps, trees and bins along sidewalks of the inner blocks
  for (const b of blocks) {
    if (b.i === 0 || b.i === 4 || b.j === 0 || b.j === 4) continue;
    const sides = [
      { k: 'n', a: [b.x0, b.z0 - b.sn + .55], d: [1, 0], len: b.x1 - b.x0, ry: Math.PI, w: b.sn },
      { k: 's', a: [b.x0, b.z1 + b.ss - .55], d: [1, 0], len: b.x1 - b.x0, ry: 0, w: b.ss },
      { k: 'w', a: [b.x0 - b.sw + .55, b.z0], d: [0, 1], len: b.z1 - b.z0, ry: -Math.PI / 2, w: b.sw },
      { k: 'e', a: [b.x1 + b.se - .55, b.z0], d: [0, 1], len: b.z1 - b.z0, ry: Math.PI / 2, w: b.se },
    ];
    for (const s of sides) {
      for (let t = 5; t < s.len - 3; t += 19) lamp(s.a[0] + s.d[0] * t, s.a[1] + s.d[1] * t, s.ry + Math.PI);
      if (s.w >= 5) for (let t = 12; t < s.len - 4; t += 19) tree(s.a[0] + s.d[0] * t + (s.k === 'n' ? .8 : s.k === 's' ? -.8 : 0), s.a[1] + s.d[1] * t + (s.k === 'n' ? .8 : s.k === 's' ? -.8 : 0));
      else if (R() < .7) bin(s.a[0] + s.d[0] * 9, s.a[1] + s.d[1] * 9);
    }
  }

  // traffic lights at central intersections
  const tlLamp = new THREE.SphereGeometry(.11, 10, 8);
  XS.forEach((xc, a) => ZS.forEach((zc, c) => {
    const dx = dims('x', a), dz = dims('z', c);
    for (const sg of [-1, 1]) {
      const px = xc + sg * (dx.road / 2 + .5), pz = zc + sg * (dz.road / 2 + .5);
      geo('metal').add(CYL, M4(px, 2.2, pz, 0, 0, 0, .07, 4.4, .07));
      geo('painted').box(px - .17, 3.3, pz - .17, px + .17, 4.4, pz + .17, { col: [.08, .08, .08] });
      // red on top, green bottom; x-facing lamps on the x faces, z-facing on z faces
      for (const s2 of [-1, 1]) {
        geo('tlxr').add(tlLamp, M4(px + s2 * .17, 4.15, pz));
        geo('tlxg').add(tlLamp, M4(px + s2 * .17, 3.55, pz));
        geo('tlzr').add(tlLamp, M4(px, 4.15, pz + s2 * .17));
        geo('tlzg').add(tlLamp, M4(px, 3.55, pz + s2 * .17));
      }
      colliders.push({ x0: px - .2, x1: px + .2, z0: pz - .2, z1: pz + .2 });
      focusBoxes.push({ x0: px - .17, x1: px + .17, y0: 0, y1: 4.4, z0: pz - .17, z1: pz + .17 });
    }
  }));

  // ---------- Lantern Lane (market alley)
  const lane = blocks.find(b => b.type === 'lane');
  geo('lane').box(-3.5, .15, lane.z0, 3.5, .156, lane.z1, { faces: 'Y', s: 1 / 4 });
  const FRUIT = [0xf08a24, 0xd8322a, 0x7fae3a, 0xf2cf3a, 0x8f3a8a, 0xe85a6a, 0xf5e6c8];
  const UMB = [0xf08a2a, 0xf3efe6, 0xc23a2a, 0x2f7a4a, 0xf2b630];
  for (const side of [-1, 1]) {
    for (let z = lane.z0 + 3; z < lane.z1 - 3; z += rr(4.2, 6.5)) {
      if (R() < .2) continue;
      const cx = side * 2.35, L = rr(1.8, 2.6), D = .95;
      const top = hexc(pick([0x8a6a4a, 0x6f5a48, 0x9a8f80, 0x3f6a8a]));
      geo('painted').box(cx - D / 2, .15, z - L / 2, cx + D / 2, .95, z + L / 2, { col: top });
      // goods
      for (let gx = 0; gx < 3; gx++) for (let gz = 0; gz < Math.floor(L / .3); gz++) {
        const c = hexc(pick(FRUIT)), px = cx - D / 2 + .17 + gx * .3, pz = z - L / 2 + .17 + gz * .3;
        if (R() < .5) geo('painted').add(SPH0, M4(px, 1.02, pz, R(), R(), 0, .11, .09, .11), c);
        else geo('painted').box(px - .13, .95, pz - .13, px + .13, 1.05 + R() * .1, pz + .13, { col: c });
      }
      geo('painted').box(cx - .3, .15, z + L / 2 + .05, cx + .3, .55, z + L / 2 + .55, { col: hexc(0x7a5a3a) });
      if (R() < .65) umbrella(cx + side * -.1, z, rr(1.1, 1.4), pick(UMB), rr(2.3, 2.6));
      else { // canvas canopy
        const c = hexc(pick(UMB));
        geo('metal').add(CYL, M4(cx - D / 2, 1.25, z - L / 2, 0, 0, 0, .025, 2.2, .025));
        geo('metal').add(CYL, M4(cx - D / 2, 1.25, z + L / 2, 0, 0, 0, .025, 2.2, .025));
        geo('cloth').quad([cx + side * .7, 2.6, z - L / 2 - .1], [cx + side * .7, 2.6, z + L / 2 + .1], [cx - side * .9, 2.2, z + L / 2 + .1], [cx - side * .9, 2.2, z - L / 2 - .1], [0, 0, 1, 1], c);
      }
      colliders.push({ x0: cx - D / 2 - .1, x1: cx + D / 2 + .1, z0: z - L / 2 - .1, z1: z + L / 2 + .6 });
      focusBoxes.push({ x0: cx - D / 2, x1: cx + D / 2, y0: 0, y1: 1.1, z0: z - L / 2, z1: z + L / 2 });
    }
  }
  // string lights and lanterns across the lane
  for (let z = lane.z0 + 2; z < lane.z1 - 1; z += 4.5) {
    const z2 = z + rr(-2.2, 2.2), y = rr(6, 7.2), sag = rr(.5, .9), n = 16;
    let prev = null;
    for (let k = 0; k <= n; k++) {
      const t = k / n, px = -3.15 + 6.3 * t, pz = z + (z2 - z) * t, py = y - sag * 4 * t * (1 - t);
      if (prev) {
        const mx = (px + prev[0]) / 2, my = (py + prev[1]) / 2, mz = (pz + prev[2]) / 2;
        const dx = px - prev[0], dy = py - prev[1], dz = pz - prev[2], l = Math.hypot(dx, dy, dz);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / l, dy / l, dz / l));
        geo('metal').add(CYL, new THREE.Matrix4().compose(new THREE.Vector3(mx, my, mz), q, new THREE.Vector3(.008, l, .008)));
      }
      if (k > 0 && k < n) {
        if (R() < .2 && k % 3 === 0) {
          geo('lantern').add(SPH, M4(px, py - .45, pz, 0, 0, 0, .2, .26, .2));
          geo('metal').add(CYL, M4(px, py - .2, pz, 0, 0, 0, .006, .4, .006));
        } else geo('bulb').add(SPH0, M4(px, py - .06, pz, 0, 0, 0, .045, .06, .045));
      }
      prev = [px, py, pz];
    }
  }

  // ---------- Fountain Square (plaza)
  const pl = blocks.find(b => b.type === 'plaza');
  const fx = 0, fz = 3;
  geo('stone').add(CYL16, M4(fx, .45, fz, 0, 0, 0, 4.4, .6, 4.4));
  geo('water').add(CYL16, M4(fx, .73, fz, 0, 0, 0, 4.05, .02, 4.05));
  geo('stone').add(CYL16, M4(fx, 1.5, fz, 0, 0, 0, .45, 2.2, .45));
  geo('stone').add(CYL16, M4(fx, 2.55, fz, 0, 0, 0, 1.4, .25, 1.4));
  geo('water').add(CYL16, M4(fx, 2.68, fz, 0, 0, 0, 1.25, .02, 1.25));
  geo('stone').add(SPH, M4(fx, 3.0, fz, 0, 0, 0, .25, .35, .25));
  colliders.push({ x0: fx - 4.4, x1: fx + 4.4, z0: fz - 4.4, z1: fz + 4.4, r: 4.5, cx: fx, cz: fz });
  focusBoxes.push({ x0: fx - 4.4, x1: fx + 4.4, y0: 0, y1: .75, z0: fz - 4.4, z1: fz + 4.4 });
  focusBoxes.push({ x0: fx - 1.4, x1: fx + 1.4, y0: .75, y1: 3.3, z0: fz - 1.4, z1: fz + 1.4 });
  for (let k = 0; k < 10; k++) {
    const a = k / 10 * Math.PI * 2 + .3;
    const x = fx + Math.cos(a) * 15.5, z = fz + Math.sin(a) * 13;
    if (x > pl.x0 + 2 && x < pl.x1 - 2 && z > pl.z0 + 2 && z < pl.z1 - 2) tree(x, z, rr(1, 1.3));
  }
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * Math.PI * 2;
    const x = fx + Math.cos(a) * 8.5, z = fz + Math.sin(a) * 8.5;
    bench(x, z, Math.atan2(x - fx, z - fz));
  }
  // cafe corner
  for (let k = 0; k < 4; k++) {
    const x = pl.x0 + 5 + (k % 2) * 4.5, z = pl.z1 - 5 - Math.floor(k / 2) * 4.5;
    geo('metal').add(CYL, M4(x, .37, z, 0, 0, 0, .04, .74, .04));
    geo('painted').add(CYL16, M4(x, .75, z, 0, 0, 0, .45, .04, .45), hexc(0xe8e4dc));
    for (const [cx, cz] of [[.8, 0], [-.8, 0], [0, .8]]) geo('painted').box(x + cx - .2, .15, z + cz - .2, x + cx + .2, .6, z + cz + .2, { col: hexc(0x2d3a34) });
    umbrella(x, z, 1.5, 0xf2eee4, 2.5);
    colliders.push({ x0: x - 1, x1: x + 1, z0: z - 1, z1: z + 1 });
  }
  // kiosk
  {
    const x = pl.x1 - 6, z = pl.z0 + 6;
    geo('painted').box(x - 1.6, .15, z - 1.2, x + 1.6, 2.6, z + 1.2, { col: hexc(0x2f5a46) });
    geo('roof').box(x - 2, 2.6, z - 1.6, x + 2, 2.85, z + 1.6, { col: [.6, .6, .6] });
    geo('shop').wall(x - 1.4, z + 1.21, x + 1.4, z + 1.21, .4, 2.5, [.5, 1 - 2 / 8 + .004, .75, 1 - 1 / 8 - .004]);
    colliders.push({ x0: x - 1.7, x1: x + 1.7, z0: z - 1.3, z1: z + 1.3 });
    focusBoxes.push({ x0: x - 1.6, x1: x + 1.6, y0: 0, y1: 2.85, z0: z - 1.2, z1: z + 1.2 });
  }
  // bollards on plaza edges
  for (let x = pl.x0 + 1; x < pl.x1; x += 3) for (const z of [pl.z0 - .3]) {
    geo('stone').add(CYL, M4(x, .6, z, 0, 0, 0, .14, .9, .14));
  }

  // ---------- Harbor Promenade (west waterfront)
  const HX1 = XS[0] - dims('x', 0).road / 2 - dims('x', 0).side;
  const prom = { x0: HX, x1: HX1, z0: -LIM, z1: LIM };
  slabs.push(prom);
  geo('plaza').box(HX, 0, -LIM, HX1, .15, LIM, { faces: 'Y', s: 1 / 4 });
  geo('curb').box(HX, 0, -LIM, HX1, .15, LIM, { faces: 'X', s: 1 });
  geo('stone').box(HX - .7, -1.6, -LIM - 60, HX, .32, LIM + 60, { faces: 'xY', s: 1 });
  geo('sea').quad([-460, -.9, LIM + 260], [HX - .7, -.9, LIM + 260], [HX - .7, -.9, -LIM - 260], [-460, -.9, -LIM - 260], [-460 / 5, -(LIM + 260) / 5, HX / 5, (LIM + 260) / 5]);
  geo('metal').box(HX + .18, 1.08, -LIM, HX + .3, 1.14, LIM);
  geo('metal').box(HX + .21, .62, -LIM, HX + .27, .66, LIM);
  for (let z = -LIM; z <= LIM; z += 2.4) geo('metal').add(CYL, M4(HX + .24, .63, z, 0, 0, 0, .025, 1, .025));
  colliders.push({ x0: HX - 3, x1: HX + .45, z0: -LIM, z1: LIM });
  focusBoxes.push({ x0: HX + .15, x1: HX + .33, y0: .15, y1: 1.14, z0: -LIM, z1: LIM, soft: true });
  for (let z = -LIM + 8; z < LIM; z += 18) {
    lamp(HX + .9, z, -Math.PI / 2);
    bench(HX + 2.2, z + 9, Math.PI / 2);
    tree(HX1 - 1.8, z + 4.5, rr(.9, 1.2));
  }
  const boats = [];
  {
    const hs = new THREE.Shape();
    [[-3.6, -1.15], [2.4, -1.15], [4.1, 0], [2.4, 1.15], [-3.6, 1.15]].forEach(([x, y], k) => k ? hs.lineTo(x, y) : hs.moveTo(x, y));
    const hull = new THREE.ExtrudeGeometry(hs, { depth: 1.1, bevelEnabled: true, bevelThickness: .12, bevelSize: .12, bevelSegments: 2 });
    hull.rotateX(-Math.PI / 2);
    const cabin = new THREE.BoxGeometry(2.4, 1.1, 1.7);
    const HC = [0xf2f0ea, 0x1f3f6e, 0xa52a24, 0x2c5a46, 0xe8e2d0];
    for (let k = 0; k < 9; k++) {
      const g = new Geo(), col = hexc(pick(HC)), s = rr(.85, 1.25);
      g.add(hull, M4(0, 0, 0, 0, 0, 0, s, 1, s), col);
      g.add(hull, M4(0, 1.12, 0, 0, 0, 0, s * .98, .04, s * .98), [.55, .42, .3]);
      if (R() < .7) g.add(cabin, M4(-.6 * s, 1.75, 0, 0, 0, 0, s, 1, s), [.92, .92, .9]);
      if (R() < .5) g.add(CYL, M4(.6, 3.6, 0, 0, 0, 0, .05, 5, .05), [.85, .85, .85]);
      const m = new THREE.Mesh(g.build(), mats.hull); m.castShadow = true; m.receiveShadow = true;
      const z = -120 + k * 28 + rr(-6, 6), x = HX - 5.5 - (k % 3 === 0 ? 7 : 0);
      m.userData = { x, z, ry: Math.PI / 2 + rr(-.12, .12), ph: R() * 6 };
      scene.add(m); boats.push(m);
      focusBoxes.push({ x0: x - 2 * s, x1: x + 2 * s, y0: -1.5, y1: 1.2, z0: z - 4 * s, z1: z + 4 * s, soft: true });
    }
  }

  // ---------- Linden Park
  const park = blocks.find(b => b.type === 'park');
  const pcx = (park.x0 + park.x1) / 2, pcz = (park.z0 + park.z1) / 2;
  geo('grass').box(park.x0, .15, park.z0, park.x1, .17, park.z1, { faces: 'Y', s: 1 / 3 });
  geo('sidewalk').box(pcx - 1.6, .17, park.z0, pcx + 1.6, .178, park.z1, { faces: 'Y', s: 1 / 2.4 });
  geo('sidewalk').box(park.x0, .17, pcz - 1.6, park.x1, .178, pcz + 1.6, { faces: 'Y', s: 1 / 2.4 });
  for (let k = 0; k < 40; k++) {
    const x = rr(park.x0 + 2, park.x1 - 2), z = rr(park.z0 + 2, park.z1 - 2);
    if (Math.abs(x - pcx) < 3.5 || Math.abs(z - pcz) < 3.5) continue;
    tree(x, z, rr(1, 1.5));
  }
  for (const [x, z, ry] of [[pcx - 2.4, pcz - 9, -Math.PI / 2], [pcx + 2.4, pcz + 9, Math.PI / 2], [pcx - 9, pcz + 2.4, 0], [pcx + 9, pcz - 2.4, Math.PI], [pcx - 2.4, pcz + 14, -Math.PI / 2], [pcx + 2.4, pcz - 14, Math.PI / 2]])
    bench(x, z, ry + Math.PI);

  // ---------- rain
  const RN = 2600, rainPos = new Float32Array(RN * 6), drops = new Float32Array(RN * 3);
  for (let k = 0; k < RN; k++) { drops[k * 3] = rr(-20, 20); drops[k * 3 + 1] = rr(0, 16); drops[k * 3 + 2] = rr(-20, 20); }
  const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3).setUsage(THREE.DynamicDrawUsage));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xd4dce4, transparent: true, opacity: .55, depthWrite: false }));
  rain.frustumCulled = false; rain.visible = false; scene.add(rain);

  // ---------- meshes
  const shadowless = new Set(['glow', 'paint', 'yellow', 'bulb', 'lane', 'sea', 'grass']);
  const receive = new Set(['asphalt', 'sidewalk', 'plaza', 'lane', 'curb', 'paint', 'yellow', 'roof', 'shop', 'painted', 'stone', 'water', 'grass', 'awning', 'cloth', 'foliage', 'bark', ...T.STYLES.map((_, k) => 'f' + k)]);
  for (const k in G) {
    const mesh = new THREE.Mesh(G[k].build(), mats[k]);
    mesh.castShadow = !shadowless.has(k) && k !== 'asphalt' && k !== 'sidewalk' && k !== 'plaza' && k !== 'curb';
    mesh.receiveShadow = receive.has(k);
    mesh.matrixAutoUpdate = false;
    if (k === 'glow') mesh.renderOrder = 2;
    scene.add(mesh);
  }
  onProgress(.7);

  // ---------- light & sky
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -48; sc.right = 48; sc.top = 48; sc.bottom = -48; sc.near = 1; sc.far = 420;
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .04;
  scene.add(sun, sun.target);
  // stands in for light bouncing off the street and sunlit walls into the shade
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  scene.add(hemi);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const sunDir = new THREE.Vector3();
  let env = null, time = 'golden';

  const WET = ['asphalt', 'sidewalk', 'lane', 'plaza', 'curb', 'paint', 'yellow'];
  const dry = Object.fromEntries(WET.map(k => [k, { r: mats[k].roughness, rm: mats[k].roughnessMap, c: mats[k].color.clone(), ns: mats[k].normalScale?.clone() }]));
  const puddleTex = T.puddles();
  let weather = 'clear';
  const mixc = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
  function setTime(name) { time = name; apply(); }
  function setWeather(w) { weather = w; apply(); }
  const skyId = () => weather === 'rain' ? 'rain' : weather === 'overcast' ? 'overcast' : time;
  const skyImgs = {};
  const getSky = id => {
    if (LOW) for (const k in skyImgs) if (k !== id) delete skyImgs[k];
    return skyImgs[id] ||= loadImage(`sky/${id}${LOW ? '_m' : ''}.jpg`).catch(() => null);
  };
  let skyTok = 0, skyKey = '', lit = null, litResolve;
  const litOnce = new Promise(r => litResolve = r);

  function apply() {
    const p = TIMES[time], grey = weather !== 'clear', wet = weather === 'rain', n = p.night;
    T.STYLES.forEach((_, k) => mats['f' + k].emissiveIntensity = .05 + n * 1.0 + (grey ? .1 : 0));
    mats.shop.emissiveIntensity = .25 + n * 1.6 + (grey ? .25 : 0);
    mats.vsign.emissiveIntensity = .2 + n * 2.2;
    mats.lamp.emissiveIntensity = n * 8;
    mats.bulb.emissiveIntensity = .35 + n * 7;
    mats.lantern.emissiveIntensity = .1 + n * 2.5;
    mats.glow.opacity = n * (wet ? .9 : .55);
    for (const k of WET) {
      const m = mats[k], d = dry[k];
      m.roughness = wet ? 1 : d.r; m.roughnessMap = wet ? puddleTex : d.rm;
      if (d.ns) m.normalScale.copy(d.ns).multiplyScalar(wet ? .45 : 1);
      m.color.copy(d.c).multiplyScalar(wet ? .62 : 1); m.envMapIntensity = wet ? 1.6 : 1; m.needsUpdate = true;
    }
    rain.visible = wet;
    world.night = n; world.weather = weather;
    const id = skyId(), tok = ++skyTok;
    getSky(id).then(img => {
      if (tok !== skyTok) return;
      try { light(id, img); diag.sky = img ? 'photo' : 'failed'; }
      catch (e) { diag.sky = 'error'; diag.errors.push('sky: ' + (e.message || e)); world.skyFailed = true; procedural(); }
    });
  }

  // Sky photo, image based light, sun and fog for the current time and weather.
  function light(id, img) {
    const p = TIMES[time], grey = weather !== 'clear', wet = weather === 'rain', n = p.night;
    const M = SKYMETA[id];
    const tint = grey ? GREY[time][1] : null;
    const key = id + '|' + time;
    let s, sunE = 0, el = p.el, col = [1, 1, 1], E = E_T[time];
    if (!img) { world.skyFailed = true; procedural(); return; }
    if (grey) { E *= GREY[time][0] * (wet ? .72 : 1); s = E / M.Esky; }
    else if (M.sun) { el = M.sun.el; s = E / (M.Esky + M.sun.E * Math.sin(el * D2R)); sunE = s * M.sun.E; col = M.sun.color; }
    else s = E / M.Esky;
    if (key !== skyKey) {
      skyKey = key;
      const tinted = tint && (tint[0] !== 1 || tint[1] !== 1 || tint[2] !== 1);
      let bg;
      if (tinted) {
        const W = LOW ? 1024 : 2048, c = document.createElement('canvas'); c.width = W; c.height = W / 2;
        const x = c.getContext('2d'); x.drawImage(img, 0, 0, W, W / 2);
        x.globalCompositeOperation = 'multiply'; x.fillStyle = `rgb(${tint.map(v => Math.round(v * 255)).join(',')})`; x.fillRect(0, 0, W, W / 2);
        bg = new THREE.CanvasTexture(c);
      } else { bg = new THREE.Texture(img); bg.needsUpdate = true; }
      bg.mapping = THREE.EquirectangularReflectionMapping; bg.colorSpace = THREE.SRGBColorSpace;
      // small copy for lighting, plus the horizon colour for haze
      const c = document.createElement('canvas'); c.width = 512; c.height = 256;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 512, 256);
      if (tinted) { x.globalCompositeOperation = 'multiply'; x.fillStyle = `rgb(${tint.map(v => Math.round(v * 255)).join(',')})`; x.fillRect(0, 0, 512, 256); }
      const d = x.getImageData(0, 116, 512, 12).data, h = [0, 0, 0];
      const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
      for (let i = 0; i < d.length; i += 4) { h[0] += lin(d[i]); h[1] += lin(d[i + 1]); h[2] += lin(d[i + 2]); }
      lit = { hor: h.map(v => v / (d.length / 4)) };
      const et = new THREE.CanvasTexture(c); et.mapping = THREE.EquirectangularReflectionMapping; et.colorSpace = THREE.SRGBColorSpace;
      if (scene.background?.isTexture) scene.background.dispose();
      scene.background = bg;
      if (env) env.dispose();
      env = pmrem.fromEquirectangular(et).texture; et.dispose();
      scene.environment = env;
    }
    const k = s / M.k;
    scene.backgroundIntensity = k; scene.environmentIntensity = k;
    // thin haze; real air only veils things a few hundred metres away
    const hz = lit.hor.map(v => v * k * .85);
    scene.fog = new THREE.FogExp2(new THREE.Color().setRGB(hz[0], hz[1], hz[2]), p.fogD * (wet ? 1.7 : grey ? 1.2 : .42));
    const az = p.az * D2R;
    const lel = sunE > 0 ? el * D2R : (p.moonEl || p.el) * D2R;
    world.lightDir.set(Math.sin(az) * Math.cos(lel), Math.sin(lel), -Math.cos(az) * Math.cos(lel));
    sunDir.copy(world.lightDir);
    if (sunE > 0) { sun.color.setRGB(col[0], col[1], col[2]); sun.intensity = sunE; }
    else { sun.color.set(p.sun); sun.intensity = grey ? 0 : p.sunI * .5; }
    sun.visible = sun.intensity > .002;
    // bounce: the ground and sunlit walls light the shade
    const gnd = (sunE * Math.max(0, Math.sin(lel)) + s * M.Esky) * .2;
    const wall = sunE * .045;
    hemi.groundColor.setRGB(gnd * col[0] * 1.05, gnd * col[1], gnd * col[2] * .92);
    hemi.color.setRGB(wall * col[0], wall * col[1], wall * col[2]);
    hemi.intensity = 1;
    if (n > .5) { hemi.color.lerp(new THREE.Color(p.hemiS).multiplyScalar(p.hemiI * .6), .7); hemi.groundColor.lerp(new THREE.Color(p.hemiG).multiplyScalar(p.hemiI * 1.2), .7); }
    world.ev = p.ev + Math.log2(E / E_T[time]) - (grey && n > .9 ? 1.6 : 0);
    world.sunVisible = sunE > 0 && n < .5;
    litResolve();
  }

  // drawn sky, used only if the sky photo can't load
  function procedural() {
    skyKey = '';
    const p = TIMES[time], grey = weather !== 'clear', wet = weather === 'rain', n = p.night;
    const az = p.az * Math.PI / 180, el = p.el * Math.PI / 180;
    sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    let sk = p.sky;
    if (grey) {
      const g = n > .9 ? '#16181f' : time === 'golden' ? '#9a8e88' : '#9aa1aa', t = n > .9 ? .5 : .78;
      sk = { ...sk, zenith: mixc(sk.zenith, g, t), mid: mixc(sk.mid, g, t), horizon: mixc(sk.horizon, g, t * .9), glowA: sk.glowA * .25, sunHalo: 'rgba(0,0,0,0)', cloud: n > .9 ? 'rgba(40,42,50,1)' : 'rgba(150,154,160,1)', cloudA: .8, clouds: 80, stars: false };
    }
    const skyTex = T.sky(sk, grey ? new THREE.Vector3(0, -1, 0) : sunDir);
    if (scene.background?.isTexture) scene.background.dispose();
    scene.background = skyTex; scene.backgroundIntensity = p.bgI;
    if (env) env.dispose();
    env = pmrem.fromEquirectangular(skyTex).texture;
    scene.environment = env; scene.environmentIntensity = p.envI * (grey ? .95 : 1);
    scene.fog = new THREE.FogExp2(grey ? mixc(p.fog, n > .9 ? '#1a1c22' : '#9aa0a6', .6) : p.fog, p.fogD * (wet ? 1.9 : grey ? 1.5 : 1));
    const lightEl = p.moonEl ? p.moonEl * Math.PI / 180 : el;
    world.lightDir.set(Math.sin(az) * Math.cos(lightEl), Math.sin(lightEl), -Math.cos(az) * Math.cos(lightEl));
    sun.color.set(p.sun); sun.intensity = p.sunI * (grey ? .14 : 1); sun.visible = true;
    hemi.color.set(p.hemiS); hemi.groundColor.set(p.hemiG); hemi.intensity = p.hemiI * (grey && n < .9 ? 1.3 : 1);
    world.ev = p.ev - (grey ? (n > .9 ? .3 : wet ? 2.3 : 1.6) : 0);
    world.sunVisible = !grey && n < .5;
    litResolve();
  }
  // fetch the other skies once the game is running, so switching is instant
  const preloadSkies = () => { if (!LOW) Object.keys(SKYMETA).forEach(getSky); };

  const ph = { x: 'g', z: 'r' };
  function update(dt, t, px, pz) {
    // shadow camera follows the player; snap to texels to avoid shimmer
    const step = 96 / 2048;
    const cx = Math.round(px / step) * step, cz = Math.round(pz / step) * step;
    sun.target.position.set(cx, 0, cz);
    sun.position.set(cx + world.lightDir.x * 200, world.lightDir.y * 200, cz + world.lightDir.z * 200);
    sun.target.updateMatrixWorld();
    // traffic light phase: x green, all red, z green, all red
    const c = t % 30, xg = c < 12, zg = c >= 15 && c < 27;
    ph.x = xg ? 'g' : 'r'; ph.z = zg ? 'g' : 'r';
    const on = 1.2 + world.night * 3;
    mats.tlxg.emissiveIntensity = xg ? on : 0; mats.tlxr.emissiveIntensity = xg ? 0 : on;
    mats.tlzg.emissiveIntensity = zg ? on : 0; mats.tlzr.emissiveIntensity = zg ? 0 : on;
    // water ripples and moored boats
    mats.sea.normalMap.offset.set(t * .013, t * .007);
    for (const b of boats) { const u = b.userData; b.position.set(u.x, -1.45 + Math.sin(t * .9 + u.ph) * .06, u.z); b.rotation.set(Math.sin(t * .7 + u.ph) * .025, u.ry, Math.sin(t * .8 + u.ph * 2) * .03); }
    if (rain.visible) {
      const len = world.rainLen || .3;
      for (let k = 0; k < RN; k++) {
        let y = drops[k * 3 + 1] - dt * 9.5; if (y < 0) y += 16;
        drops[k * 3 + 1] = y;
        let x = drops[k * 3], z = drops[k * 3 + 2];
        x = ((x - px + 20) % 40 + 40) % 40 - 20 + px; z = ((z - pz + 20) % 40 + 40) % 40 - 20 + pz;
        drops[k * 3] = x; drops[k * 3 + 2] = z;
        const o = k * 6; rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z; rainPos[o + 3] = x + len * .08; rainPos[o + 4] = y + len; rainPos[o + 5] = z;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
  }

  function groundAt(x, z) {
    for (const s of slabs) if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) return .15;
    return 0;
  }
  function place(x, z) {
    if (x > lane.x0 && x < lane.x1 && z > lane.z0 - 2 && z < lane.z1 + 2 && Math.abs(x) < 4) return 'Lantern Lane';
    if (x > pl.x0 && x < pl.x1 && z > pl.z0 && z < pl.z1) return 'Fountain Square';
    if (x < HX1 + .5) return 'Harbor Promenade';
    if (x > park.x0 && x < park.x1 && z > park.z0 && z < park.z1) return 'Linden Park';
    let best = 1e9, name = 'Downtown';
    XS.forEach((c, k) => { const d = Math.abs(x - c); if (d < best) { best = d; name = XNAMES[k]; } });
    ZS.forEach((c, k) => { const d = Math.abs(z - c) - (k === 1 ? 4 : 0); if (d < best) { best = d; name = ZNAMES[k]; } });
    return name;
  }
  // nearest static hit along a ray (for autofocus)
  function raycast(o, d, maxD = 2000) {
    let best = maxD;
    for (const b of focusBoxes) { const t = rayBox(o, d, b); if (t < best) best = t; }
    if (d.y < -1e-4) {
      let t = (o.y - .15) / -d.y;
      if (o.x + d.x * t < HX) t = (o.y + .9) / -d.y;
      if (t > 0 && t < best) best = t;
    }
    return best;
  }

  const world = {
    scene, mats, colliders, slabs, blocks, lane, plaza: pl, park, prom, setTime, setWeather, update, weather: 'clear', ev: 12, rainLen: .3, groundAt, place, raycast, lampPts,
    lightDir: new THREE.Vector3(), sunDir, night: 0, phase: ph, get time() { return time; },
    ready: () => litOnce, preloadSkies, sunVisible: false,
  };
  onProgress(.8);
  return world;
}
