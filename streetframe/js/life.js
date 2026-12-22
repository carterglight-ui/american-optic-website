// Pedestrians and traffic, drawn with instancing.
import * as THREE from 'three';
import { rng } from './textures.js?v=20261222a';
import { XS, ZS, LIM, dims, LOW } from './world.js?v=20261222a';

const R = rng(99);
const rr = (a, b) => a + (b - a) * R();
const pick = a => a[Math.floor(R() * a.length)];
const col = h => new THREE.Color(h);
const UP = new THREE.Vector3(0, 1, 0);

const SKIN = [0xf1c8a5, 0xe0ac86, 0xc68a62, 0x9c6844, 0x7a4e32, 0x5a3a26, 0xf6d7bd];
const HAIR = [0x1b1714, 0x2a1f18, 0x4a3324, 0x6b4a2e, 0x9a7a52, 0xb9b2a8, 0x141210, 0x3a2a20];
const TOP = [0xf2f0ea, 0x1d1e22, 0x2c3e64, 0xa3322b, 0xd8a232, 0x56683e, 0x5b7fa6, 0xc9b79c, 0x7a7c80, 0x8c4a6a, 0xe0d6c2, 0x2f5d58, 0xe26b3c];
const PANTS = [0x23252b, 0x2f4a6e, 0x3a5578, 0xb8a88a, 0x55575c, 0x1a1a1c, 0x6b5b4a, 0xd9d2c4];
const SHOE = [0x18181a, 0xeeeeea, 0x5a3a24, 0x2a2a2e];

// A smooth body part lofted through cross-sections stacked along y.
// Each ring: [y, half-width (x), half-depth (z), forward shift, sideways shift, squareness].
// A ring with zero width closes the shape. a0/a1 limit the sweep to part of the way round.
function loft(rings0, seg = 18, a0 = 0, a1 = Math.PI * 2) {
  seg = Math.round(seg * (LOW ? .8 : 1.15));
  const rings = smooth(rings0);
  const full = a1 - a0 > 6.28, n = full ? seg : seg + 1;
  const pos = [], idx = [], rowAt = [];
  const sp = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
  for (const [y, rx, rz, zo = 0, xo = 0, sq = 2] of rings) {
    rowAt.push(pos.length / 3);
    if (rx === 0) { pos.push(xo, y, zo); continue; }
    for (let k = 0; k < n; k++) {
      const t = a0 + (a1 - a0) * k / (full ? seg : seg);
      pos.push(xo + rx * sp(Math.sin(t), 2 / sq), y, zo + rz * sp(Math.cos(t), 2 / sq));
    }
  }
  const pole = r => rings[r][1] === 0;
  for (let r = 0; r < rings.length - 1; r++) {
    const A = rowAt[r], B = rowAt[r + 1], up = rings[r + 1][0] > rings[r][0];
    const q = (i0, i1, i2) => up ? idx.push(i0, i1, i2) : idx.push(i0, i2, i1);
    const m = full ? n : n - 1;
    for (let k = 0; k < m; k++) {
      const k1 = (k + 1) % n;
      if (pole(r)) q(A, B + k1, B + k);
      else if (pole(r + 1)) q(A + k, A + k1, B);
      else { q(A + k, A + k1, B + k); q(A + k1, B + k1, B + k); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// Fill in rings between the given ones along smooth curves, and round the closed ends.
function smooth(R) {
  const fill = r => [r[0], r[1], r[2], r[3] || 0, r[4] || 0, r[5] || 2];
  R = R.map(fill);
  const out = [], pole = r => r[1] === 0;
  for (let i = 0; i < R.length - 1; i++) {
    const a = R[i], b = R[i + 1];
    if (pole(a) || pole(b)) {
      const [p, q] = pole(a) ? [b, a] : [a, b];
      const steps = LOW ? [0, .55, .85] : [0, .4, .7, .9];
      const ring = th => [p[0] + (q[0] - p[0]) * Math.sin(th), p[1] * Math.cos(th), p[2] * Math.cos(th), p[3] + (q[3] - p[3]) * Math.sin(th), p[4] + (q[4] - p[4]) * Math.sin(th), p[5]];
      const rs = steps.map(t => ring(t * Math.PI / 2));
      if (pole(a)) { out.push(a); for (let k = rs.length - 1; k >= 1; k--) out.push(rs[k]); }
      else out.push(...rs);
      continue;
    }
    const pr = R[i - 1], nx = R[i + 2], p0 = !pr || pole(pr) ? a : pr, p3 = !nx || pole(nx) ? b : nx;
    const sub = LOW ? 1 : 2;
    for (let k = 0; k < sub; k++) {
      const t = k / sub, t2 = t * t, t3 = t2 * t;
      out.push(a.map((_, j) => .5 * (2 * a[j] + (-p0[j] + b[j]) * t + (2 * p0[j] - 5 * a[j] + 4 * b[j] - p3[j]) * t2 + (-p0[j] + 3 * a[j] - 3 * b[j] + p3[j]) * t3)));
    }
  }
  out.push(R[R.length - 1]);
  return out;
}

// body parts, each built around the joint it turns on
function partGeoms() {
  const thigh = loft([[0, 0, 0], [-.015, .06, .066, .004], [-.05, .074, .084, .01], [-.12, .073, .082, .012], [-.22, .064, .072, .008], [-.32, .055, .059, .004], [-.39, .05, .054], [-.43, 0, 0]]);
  const shin = loft([[.04, 0, 0], [.03, .05, .052], [-.02, .052, .056, -.004], [-.11, .053, .066, -.016], [-.2, .045, .054, -.01], [-.31, .033, .036, -.002], [-.38, .03, .033], [-.41, 0, 0]]);
  // a shoe: heel to toe along z, with a flat sole
  const shoe = loft([[-.065, 0, 0], [-.055, .036, .038], [-.02, .043, .05, -.004], [.05, .046, .046, .006], [.12, .044, .036, .012], [.16, .036, .026, .015], [.185, 0, 0, .016]], 16);
  shoe.rotateX(Math.PI / 2);
  { const P = shoe.attributes.position; for (let k = 0; k < P.count; k++) P.setY(k, Math.max(P.getY(k), -.03)); }
  shoe.translate(0, -.43, .03); shoe.computeVertexNormals();
  const upper = loft([[0, 0, 0], [-.012, .04, .048], [-.045, .05, .056], [-.09, .048, .052], [-.17, .044, .046], [-.25, .039, .041], [-.29, .037, .039], [-.32, 0, 0]], 14);
  const fore = loft([[.03, 0, 0], [.02, .039, .04], [-.04, .043, .045], [-.12, .036, .036], [-.2, .028, .026], [-.245, .025, .022], [-.26, 0, 0]], 14);
  // a relaxed hand, palm turned in, with a thumb
  const hand = mergeG([
    loft([[-.235, 0, 0], [-.245, .022, .026], [-.275, .02, .036, .004], [-.32, .018, .036, .006], [-.35, .016, .03, .006], [-.368, 0, 0, .006]], 12),
    loft([[-.25, 0, 0, .02], [-.262, .01, .012, .028], [-.3, .009, .01, .035], [-.312, 0, 0, .036]], 8),
  ]);
  hand.translate(0, -.01, 0);
  // torso: waist, ribcage, shoulders sloping into the neck
  const torso = loft([[-.29, 0, 0], [-.28, .118, .084, -.004, 0, 2.3], [-.2, .122, .082, -.002, 0, 2.3], [-.1, .13, .086, .004, 0, 2.4], [0, .146, .094, .01, 0, 2.6],
    [.08, .165, .1, .012, 0, 2.8], [.14, .19, .096, .008, 0, 2.6], [.18, .212, .09, .002, 0, 2.2], [.212, .178, .078, -.002, 0, 2.2], [.24, .12, .064, -.006, 0, 2.2], [.262, .072, .054, -.006], [.28, .05, .046, -.004], [.29, 0, 0, -.004]], 24);
  const pelvis = loft([[.06, 0, 0], [.05, .118, .084, -.004, 0, 2.3], [0, .134, .09, -.006, 0, 2.4], [-.05, .148, .096, -.012, 0, 2.4], [-.09, .14, .09, -.01, 0, 2.3], [-.12, .1, .074, -.004], [-.135, 0, 0, -.002]], 22);
  const neck = loft([[-.06, .052, .052], [0, .045, .047, .004], [.06, .042, .045, .008], [.075, 0, 0, .008]], 12);
  // an egg-shaped head with a jaw and chin, and small ears
  const headRings = [[-.122, 0, 0, .03], [-.112, .028, .03, .036], [-.094, .05, .058, .03], [-.066, .068, .08, .02], [-.034, .078, .093, .01], [0, .083, .1, .002], [.035, .085, .104, -.006], [.07, .078, .097, -.01], [.098, .06, .076, -.01], [.114, .032, .042, -.008], [.121, 0, 0, -.008]];
  const ear = x => loft([[-.03, 0, 0], [-.022, .008, .016], [.012, .009, .02], [.024, 0, 0]], 8).translate(x, -.005, -.008);
  const head = mergeG([loft(headRings, 20), ear(.083), ear(-.083)]);
  // hair as a shell over the crown, lower at the back than at the front
  const shell = (f, r) => [r[0], r[1] * f, r[2] * f, r[3], 0];
  const crown = headRings.filter(r => r[0] >= .03).map(r => shell(1.05, r));
  const hairTop = loft([[.03, .09, .11, -.009], ...crown.slice(1)], 20);
  const hairBack = loft([[-.075, .07, .08, -.02], [-.03, .085, .096, -.012], [0, .089, .105, -.006], [.035, .091, .11, -.009]], 16, Math.PI * .58, Math.PI * 1.42);
  const hair = mergeG([hairTop, hairBack]);
  const hairLong = mergeG([hairTop.clone(), loft([[-.27, .07, .03, -.085], [-.2, .085, .045, -.08], [-.1, .092, .07, -.05], [0, .094, .108, -.008], [.03, .093, .112, -.007]], 16, Math.PI * .42, Math.PI * 1.58)]);
  const bag = loft([[-.1, 0, 0], [-.09, .024, .1, 0, 0, 4], [.08, .022, .09, 0, 0, 4], [.09, 0, 0]], 14);
  const nose = loft([[-.03, 0, 0, .085], [-.026, .012, .01, .092], [.012, .007, .008, .094], [.02, 0, 0, .09]], 8); nose.translate(0, -.012, 0);
  const coat = loft([[-.22, .235, .19, -.004, 0, 2.3], [-.1, .2, .16, -.004, 0, 2.3], [.06, .165, .12, .002, 0, 2.4], [.22, .155, .108, .006, 0, 2.5]], 22);
  const skirt = loft([[-.22, .26, .23, 0, 0, 2.2], [-.05, .2, .17], [.12, .155, .118, -.004, 0, 2.3], [.2, .138, .1, -.004, 0, 2.3]], 22);
  const canopy = new THREE.ConeGeometry(.56, .26, 16, 1, true); canopy.translate(0, .13, 0);
  const shaft = new THREE.CylinderGeometry(.012, .012, .9, 5); shaft.translate(0, -.45, 0);
  const umb = mergeG([canopy, shaft]);
  return { thigh, shin, shoe, upper, fore, hand, torso, pelvis, neck, head, hair, hairLong, bag, nose, coat, skirt, umb };
}

export function createLife(scene, world) {
  const G = partGeoms();
  const mat = new THREE.MeshStandardMaterial({ roughness: .8 });
  const people = [];
  const add = p => { people.push(p); return p; };

  // sidewalk loops around inner blocks
  for (const b of world.blocks) {
    if (b.i === 0 || b.i === 4 || b.j === 0 || b.j === 4 || b.type === 'plaza') continue;
    const n = b.type === 'lane' ? 4 : (b.j === 1 || b.j === 2) ? 6 : 4;
    for (let k = 0; k < n; k++) {
      const dir = R() < .5 ? 1 : -1;
      add({ kind: 'loop', b, dir, s: R() * 1000, off: dir > 0 ? .3 : -.3 });
    }
  }
  // the lane: walk up and down
  const L = world.lane;
  for (let k = 0; k < 16; k++) add({ kind: 'lane', z: rr(L.z0 + 2, L.z1 - 2), dir: R() < .5 ? 1 : -1, x: rr(-1.4, 1.4), zmin: L.z0 - 1, zmax: L.z1 + 1 });
  // the harbor promenade
  const PR = world.prom;
  for (let k = 0; k < 22; k++) add({ kind: 'lane', z: rr(-140, 140), dir: R() < .5 ? 1 : -1, x: rr(PR.x0 + 3.5, PR.x1 - 3), zmin: -142, zmax: 142 });
  for (let k = 0; k < 6; k++) add({ kind: 'idle', x: PR.x0 + .75, z: rr(-120, 120), yaw: -Math.PI / 2 });
  // shoppers standing at stalls
  for (let k = 0; k < 7; k++) {
    const side = R() < .5 ? -1 : 1;
    add({ kind: 'idle', x: side * rr(1.2, 1.5), z: rr(L.z0 + 4, L.z1 - 4), yaw: side > 0 ? Math.PI / 2 : -Math.PI / 2 });
  }
  // plaza wanderers and idlers
  const P = world.plaza;
  const wander = (A, n, fountain) => { for (let k = 0; k < n; k++) add({ kind: 'wander', A, fountain, tx: rr(A.x0 + 2, A.x1 - 2), tz: rr(A.z0 + 2, A.z1 - 2), x: rr(A.x0 + 2, A.x1 - 2), z: rr(A.z0 + 2, A.z1 - 2), wait: 0 }); };
  wander(P, 12, true); wander(world.park, 9, false);
  for (let k = 0; k < 4; k++) { const a = R() * 6.28; add({ kind: 'idle', x: Math.cos(a) * 5.2, z: 3 + Math.sin(a) * 5.2, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) }); }

  const N = people.length;
  const parts = {};
  const mat2 = new THREE.MeshStandardMaterial({ roughness: .85, side: THREE.DoubleSide });
  const NOSHADOW = /^(hand|nose|shoe|bag|hair|neck)/;
  const mk = (name, g, m = mat) => { const im = new THREE.InstancedMesh(g, m, N); im.castShadow = !NOSHADOW.test(name); im.receiveShadow = true; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im); parts[name] = im; };
  for (const name of ['thighL', 'thighR', 'shinL', 'shinR', 'shoeL', 'shoeR', 'upperL', 'upperR', 'foreL', 'foreR', 'handL', 'handR', 'torso', 'pelvis', 'neck', 'head', 'hair', 'hairLong', 'bag', 'nose', 'umb']) {
    mk(name, G[name.replace(/[LR]$/, '')]);
  }
  mk('coat', G.coat, mat2); mk('skirt', G.skirt, mat2);
  const COAT = [0x2a2b30, 0x5a4636, 0x8a7458, 0x1f2a3a, 0x3d4a3a, 0x6e6a64, 0x9a3b2e, 0xb8ae9c];
  people.forEach((p, i) => {
    p.h = rr(1.55, 1.92); p.w = rr(.9, 1.12); p.speed = rr(1.05, 1.5); p.phase = R() * 6.28; p.yaw = p.yaw ?? 0; p.dodge = 0;
    p.pos = new THREE.Vector3(p.x || 0, .15, p.z || 0);
    const skin = col(pick(SKIN)), top = col(pick(TOP)), pants = col(pick(PANTS)), shoe = col(pick(SHOE)), hair = col(pick(HAIR));
    const shortSleeve = R() < .3;
    p.hasBag = R() < .35;
    p.coat = R() < .3; p.skirt = !p.coat && R() < .18; p.longHair = R() < (p.skirt ? .8 : .3);
    const coat = col(pick(COAT)), legs = p.skirt ? (R() < .5 ? skin : col(0x1d1c20)) : pants;
    const sleeve = p.coat ? coat : shortSleeve ? skin : top;
    for (const k of ['thighL', 'thighR', 'shinL', 'shinR']) parts[k].setColorAt(i, legs);
    parts.pelvis.setColorAt(i, p.skirt ? top : pants);
    parts.shoeL.setColorAt(i, shoe); parts.shoeR.setColorAt(i, shoe);
    for (const k of ['upperL', 'upperR', 'foreL', 'foreR']) parts[k].setColorAt(i, sleeve);
    parts.handL.setColorAt(i, skin); parts.handR.setColorAt(i, skin); parts.neck.setColorAt(i, skin);
    parts.torso.setColorAt(i, p.coat ? coat : top); parts.head.setColorAt(i, skin);
    parts.hair.setColorAt(i, hair); parts.hairLong.setColorAt(i, hair);
    parts.coat.setColorAt(i, coat); parts.skirt.setColorAt(i, col(pick([0x1d1e22, 0x6b2737, 0x2c3e64, 0xc9b79c, 0x3a3f36, 0x8c4a6a])));
    p.umbrella = R() < .72;
    parts.umb.setColorAt(i, col(pick([0x15161a, 0x15161a, 0x1f3a6e, 0x8a1f1f, 0x2d4a3a, 0xd9d4c8, 0x4a3a5a])));
    parts.nose.setColorAt(i, skin.clone().multiplyScalar(.94));
    parts.bag.setColorAt(i, col(pick([0x3a2a1e, 0x1a1a1a, 0x8a5a3a, 0xc9b28a])));
  });
  for (const k in parts) parts[k].instanceColor.needsUpdate = true;

  // ---------- cars
  const carShape = new THREE.Shape();
  [[-2.2, .32], [2.15, .32], [2.25, .55], [2.2, .78], [1.25, .9], [.62, 1.38], [-.95, 1.42], [-1.85, .98], [-2.22, .9], [-2.28, .55]].forEach(([x, y], k) => k ? carShape.lineTo(x, y) : carShape.moveTo(x, y));
  const bodyG = new THREE.ExtrudeGeometry(carShape, { depth: 1.62, bevelEnabled: true, bevelThickness: .07, bevelSize: .06, bevelSegments: 2 });
  bodyG.translate(0, 0, -.81);
  const glassShape = new THREE.Shape();
  [[1.18, .93], [.6, 1.34], [-.92, 1.37], [-1.78, .99]].forEach(([x, y], k) => k ? glassShape.lineTo(x, y) : glassShape.moveTo(x, y));
  const glassG = new THREE.ExtrudeGeometry(glassShape, { depth: 1.7, bevelEnabled: false }); glassG.translate(0, 0, -.85);
  const wheel = new THREE.CylinderGeometry(.34, .34, .24, 16); wheel.rotateX(Math.PI / 2);
  // taper the cabin inward and round the nose and tail in plan
  const shape = g => {
    const P = g.attributes.position;
    for (let k = 0; k < P.count; k++) {
      const x = P.getX(k), y = P.getY(k); let z = P.getZ(k);
      if (y > .86) z *= 1 - Math.min(1, (y - .86) / .5) * .2;
      const ax = Math.abs(x); if (ax > 1.75) z *= 1 - Math.pow((ax - 1.75) / .55, 2) * .16;
      if (y < .5) z *= 1 - (.5 - y) * .12;
      P.setZ(k, z);
    }
    g.computeVertexNormals();
  };
  shape(bodyG); shape(glassG);
  const trim = [new THREE.BoxGeometry(.16, .22, 1.62).translate(2.27, .44, 0), new THREE.BoxGeometry(.16, .22, 1.62).translate(-2.3, .46, 0),
    new THREE.BoxGeometry(2.6, .1, .04).translate(-.05, .4, .83), new THREE.BoxGeometry(2.6, .1, .04).translate(-.05, .4, -.83),
    new THREE.BoxGeometry(.03, .13, .62).translate(2.3, .62, 0)];
  const wheelsG = mergeG([...[[-1.45, .34, -.74], [-1.45, .34, .74], [1.38, .34, -.74], [1.38, .34, .74]].map(([x, y, z]) => wheel.clone().translate(x, y, z)), ...trim]);
  const headG = mergeG([-.55, .55].map(z => new THREE.BoxGeometry(.05, .14, .32).translate(2.29, .66, z)));
  const tailG = mergeG([-.6, .6].map(z => new THREE.BoxGeometry(.05, .14, .3).translate(-2.33, .72, z)));
  const cars = [];
  const lanes = [];
  XS.forEach((c, k) => { const d = dims('x', k); for (const o of [d.road / 4]) { lanes.push({ axis: 'z', c, pos: c - o, dir: 1 }); lanes.push({ axis: 'z', c, pos: c + o, dir: -1 }); } });
  ZS.forEach((c, k) => {
    const d = dims('z', k), offs = k === 1 ? [2.4, 6.4] : [d.road / 4];
    for (const o of offs) { lanes.push({ axis: 'x', c, pos: c + o, dir: 1 }); lanes.push({ axis: 'x', c, pos: c - o, dir: -1 }); }
  });
  const CARC = [0xe9e9e6, 0x141517, 0x9ea3a8, 0x7a1d1d, 0x1d3a6a, 0xe8b820, 0xe8b820, 0x3b3f44, 0x5e6b52, 0xc7c2b6];
  for (const ln of lanes) {
    const n = ln.axis === 'x' && ln.c === -30 ? 4 : 2;
    ln.s0 = ln.axis === 'x' ? -101 : -LIM - 10; ln.s1 = LIM + 10;
    for (let k = 0; k < n; k++) cars.push({ ln, s: ln.s0 + (k + R() * .6) * ((ln.s1 - ln.s0) / n), v: 0, vmax: ln.c === -30 ? rr(10, 13) : rr(7, 10), color: col(pick(CARC)) });
  }
  const NC = cars.length;
  const carMat = new THREE.MeshStandardMaterial({ roughness: .28, metalness: .55 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0d1116, roughness: .05, metalness: .4 });
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: .9 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3dd, emissiveIntensity: .5 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1a0a, emissiveIntensity: .4 });
  const cm = {};
  for (const [k, g, m] of [['body', bodyG, carMat], ['glass', glassG, glassMat], ['wheels', wheelsG, tyreMat], ['head', headG, headMat], ['tail', tailG, tailMat]]) {
    const im = new THREE.InstancedMesh(g, m, NC); im.castShadow = k !== 'head' && k !== 'tail'; im.receiveShadow = true; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im); cm[k] = im;
  }
  cars.forEach((c, i) => cm.body.setColorAt(i, c.color));
  cm.body.instanceColor.needsUpdate = true;

  // ---------- update
  const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _l = new THREE.Matrix4();
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
  const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
  const setPart = (name, i, px, py, pz, rx, rz = 0) => {
    _e.set(rx, 0, rz); _q2.setFromEuler(_e); _p.set(px, py, pz);
    _l.compose(_p, _q2, _one); _m.multiplyMatrices(_r, _l); parts[name].setMatrixAt(i, _m);
  };
  const hide = (name, i) => { _m.makeScale(0, 0, 0); parts[name].setMatrixAt(i, _m); };
  // a limb hanging from (x, y, z) rotated by rx then rz: where its far end is, length L
  const end = (x, y, z, rx, rz, L) => [x + L * Math.sin(rz), y - L * Math.cos(rz) * Math.cos(rx), z - L * Math.cos(rz) * Math.sin(rx)];
  function leg(sd, i, x, a, knee) {
    setPart('thigh' + sd, i, x, .93, 0, a);
    const [kx, ky, kz] = end(x, .93, 0, a, 0, .4);
    setPart('shin' + sd, i, kx, ky, kz, a + knee); setPart('shoe' + sd, i, kx, ky, kz, a + knee);
  }
  function arm(sd, i, x, a, rz, elbow) {
    setPart('upper' + sd, i, x, 1.43, 0, a, rz);
    const [ex, ey, ez] = end(x, 1.43, 0, a, rz, .28);
    setPart('fore' + sd, i, ex, ey, ez, a + elbow, rz * .5); setPart('hand' + sd, i, ex, ey, ez, a + elbow, rz * .5);
  }
  function loopPos(p) {
    const b = p.b, f = 1 - (p.dir > 0 ? .45 : .7);
    const x0 = b.x0 - b.sw * f, x1 = b.x1 + b.se * f, z0 = b.z0 - b.sn * f, z1 = b.z1 + b.ss * f;
    const w = x1 - x0, d = z1 - z0, per = 2 * (w + d);
    let s = ((p.s % per) + per) % per;
    if (s < w) return [x0 + s, z0, p.dir > 0 ? [1, 0] : [-1, 0]];
    s -= w; if (s < d) return [x1, z0 + s, p.dir > 0 ? [0, 1] : [0, -1]];
    s -= d; if (s < w) return [x1 - s, z1, p.dir > 0 ? [-1, 0] : [1, 0]];
    s -= w; return [x0, z1 - s, p.dir > 0 ? [0, -1] : [0, 1]];
  }
  const angLerp = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283; return a + d * t; };

  function update(dt, player) {
    const rainy = world.weather === 'rain';
    for (let i = 0; i < N; i++) {
      const p = people[i];
      let moving = true, dx = 0, dz = 0;
      if (p.kind === 'loop') {
        p.s += p.dir * p.speed * dt;
        const [x, z, dvec] = loopPos(p); p.pos.x = x; p.pos.z = z; dx = dvec[0]; dz = dvec[1];
      } else if (p.kind === 'lane') {
        p.z += p.dir * p.speed * dt; p.pos.x = p.x; p.pos.z = p.z; dz = p.dir;
        if (p.z > p.zmax || p.z < p.zmin) p.dir *= -1;
      } else if (p.kind === 'wander') {
        if (p.wait > 0) { p.wait -= dt; moving = false; }
        else {
          const vx = p.tx - p.x, vz = p.tz - p.z, d = Math.hypot(vx, vz);
          if (d < .3) { p.wait = rr(1, 6); p.tx = rr(p.A.x0 + 2, p.A.x1 - 2); p.tz = rr(p.A.z0 + 2, p.A.z1 - 2); }
          else { dx = vx / d; dz = vz / d; p.x += dx * p.speed * .8 * dt; p.z += dz * p.speed * .8 * dt; }
          const fx = p.x, fz = p.z - 3, fd = Math.hypot(fx, fz);
          if (p.fountain && fd < 5) { p.x = fx / fd * 5; p.z = 3 + fz / fd * 5; }
        }
        p.pos.x = p.x; p.pos.z = p.z;
      } else { moving = false; p.pos.x = p.x; p.pos.z = p.z; }
      // step aside for the player
      if (moving) {
        const ox = player.x - p.pos.x, oz = player.z - p.pos.z, d = Math.hypot(ox, oz);
        const ahead = ox * dx + oz * dz, side = ox * dz - oz * dx;
        const want = (d < 2.5 && ahead > -0.4) ? (side > 0 ? -1 : 1) * (1.1 - Math.min(1, Math.abs(side)) * .5) : 0;
        p.dodge += (want - p.dodge) * Math.min(1, dt * 3);
        p.pos.x += dz * p.dodge; p.pos.z += -dx * p.dodge;
        p.yaw = angLerp(p.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
        p.phase += dt * p.speed * 4.6;
      } else p.phase += dt * .8;
      const sc = p.h / 1.75;
      const sw = moving ? Math.sin(p.phase) : 0, bob = moving ? Math.abs(Math.cos(p.phase)) * .035 : Math.sin(p.phase) * .004;
      _q.setFromAxisAngle(UP, p.yaw);
      _r.compose(_p.set(p.pos.x, p.pos.y + bob * sc, p.pos.z), _q, _s.set(sc * p.w, sc, sc * p.w));
      const legA = sw * .48, armA = sw * .38, c = moving ? Math.cos(p.phase) : 0;
      // knees bend while the leg swings forward; elbows stay a little bent
      const kL = moving ? Math.max(0, -c) * .85 + .06 : .04, kR = moving ? Math.max(0, c) * .85 + .06 : .04;
      leg('L', i, .082, legA, kL); leg('R', i, -.082, -legA, kR);
      arm('L', i, .178, -armA, .08, moving ? -.3 - Math.max(0, armA) * .4 : -.12);
      arm('R', i, -.178, armA, -.08, moving ? -.3 - Math.max(0, -armA) * .4 : -.12);
      setPart('pelvis', i, 0, .95, 0, 0); setPart('torso', i, 0, 1.24, 0, moving ? .05 : 0);
      setPart('neck', i, 0, 1.52, .005, 0);
      setPart('head', i, 0, 1.635, .012, 0); setPart('nose', i, 0, 1.635, .012, 0);
      if (p.longHair) { setPart('hairLong', i, 0, 1.635, .012, 0); hide('hair', i); } else { setPart('hair', i, 0, 1.635, .012, 0); hide('hairLong', i); }
      if (p.coat) setPart('coat', i, 0, .84, 0, moving ? .03 : 0); else hide('coat', i);
      if (p.skirt) setPart('skirt', i, 0, .78, 0, 0); else hide('skirt', i);
      if (rainy && p.umbrella) setPart('umb', i, .12, 2.02, .08, .08, -.06); else hide('umb', i);
      if (p.hasBag) setPart('bag', i, .24, .98, -.02, -armA * .5); else hide('bag', i);
    }
    for (const k in parts) parts[k].instanceMatrix.needsUpdate = true;

    // cars
    const T = world.phase;
    for (let i = 0; i < NC; i++) {
      const c = cars[i], ln = c.ln;
      let target = c.vmax;
      // car ahead in same lane
      for (const o of cars) {
        if (o === c || o.ln !== ln) continue;
        let gap = (o.s - c.s) * ln.dir; if (gap < 0) gap += ln.s1 - ln.s0;
        if (gap < 22) target = Math.min(target, Math.max(0, (gap - 7) * 1.2));
      }
      // player in lane ahead
      const along = ln.axis === 'x' ? player.x : player.z, across = ln.axis === 'x' ? player.z : player.x;
      if (Math.abs(across - ln.pos) < 1.8) { const gap = (along - c.s) * ln.dir; if (gap > 0 && gap < 16) target = Math.min(target, Math.max(0, (gap - 5) * 1.3)); }
      // red lights
      const light = ln.axis === 'x' ? T.x : T.z, cross = ln.axis === 'x' ? XS : ZS;
      if (light === 'r') for (let k = 0; k < cross.length; k++) {
        const cd = dims(ln.axis === 'x' ? 'x' : 'z', k);
        const stop = cross[k] - ln.dir * (cd.road / 2 + 6.6);
        const gap = (stop - c.s) * ln.dir;
        if (gap > -.5 && gap < 26) target = Math.min(target, Math.max(0, gap * .9));
      }
      c.v += Math.max(-9 * dt, Math.min(3 * dt, target - c.v));
      c.s += c.v * ln.dir * dt;
      if (c.s > ln.s1) c.s -= ln.s1 - ln.s0; if (c.s < ln.s0) c.s += ln.s1 - ln.s0;
      const x = ln.axis === 'x' ? c.s : ln.pos, z = ln.axis === 'x' ? ln.pos : c.s;
      const yaw = ln.axis === 'x' ? (ln.dir > 0 ? 0 : Math.PI) : (ln.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      c.x = x; c.z = z; c.yaw = yaw;
      _q.setFromAxisAngle(UP, yaw);
      _m.compose(_p.set(x, 0, z), _q, _one);
      for (const k in cm) cm[k].setMatrixAt(i, _m);
    }
    for (const k in cm) cm[k].instanceMatrix.needsUpdate = true;
    const n = world.night;
    headMat.emissiveIntensity = .3 + n * 6; tailMat.emissiveIntensity = .3 + n * 3;
  }

  // ray hits for autofocus: people as cylinders, cars as boxes
  function raycast(o, d, best) {
    for (const p of people) {
      const ox = o.x - p.pos.x, oz = o.z - p.pos.z, r = .26 * p.w * p.h / 1.75;
      const a = d.x * d.x + d.z * d.z, b = 2 * (ox * d.x + oz * d.z), cc = ox * ox + oz * oz - r * r;
      const disc = b * b - 4 * a * cc; if (disc < 0 || a < 1e-8) continue;
      const t = (-b - Math.sqrt(disc)) / (2 * a);
      if (t > 0 && t < best) { const y = o.y + d.y * t; if (y > p.pos.y && y < p.pos.y + p.h) best = t; }
    }
    for (const c of cars) {
      const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
      const lx = o.x - c.x, lz = o.z - c.z;
      const ro = { x: lx * cs - lz * sn, y: o.y, z: lx * sn + lz * cs }, rd = { x: d.x * cs - d.z * sn, y: d.y, z: d.x * sn + d.z * cs };
      const t = boxT(ro, rd, -2.3, 2.3, 0, 1.45, -.9, .9);
      if (t < best) best = t;
    }
    return best;
  }
  return { update, raycast, people, cars };
}

function boxT(o, d, x0, x1, y0, y1, z0, z1) {
  let tmin = 0, tmax = 1e9;
  for (const [oa, da, lo, hi] of [[o.x, d.x, x0, x1], [o.y, d.y, y0, y1], [o.z, d.z, z0, z1]]) {
    if (Math.abs(da) < 1e-9) { if (oa < lo || oa > hi) return Infinity; continue; }
    let a = (lo - oa) / da, b = (hi - oa) / da; if (a > b) [a, b] = [b, a];
    tmin = Math.max(tmin, a); tmax = Math.min(tmax, b); if (tmin > tmax) return Infinity;
  }
  return tmin > 0 ? tmin : Infinity;
}

function mergeG(list) {
  const pos = [], nor = [], idx = []; let base = 0;
  for (const g of list) {
    const gi = g.index ? g : g;
    const p = gi.attributes.position.array, n = gi.attributes.normal.array;
    pos.push(...p); nor.push(...n);
    if (gi.index) for (const k of gi.index.array) idx.push(base + k);
    base += gi.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
