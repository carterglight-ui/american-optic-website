// Small geometry builder that merges many quads, boxes and transformed
// primitives into one BufferGeometry per material.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();

export class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  // a,b,c,d counter-clockwise seen from the front; uv = [u0,v0,u1,v1]
  quad(a, b, c, d, uv = [0, 0, 1, 1], col = [1, 1, 1]) {
    const v = this.count;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const q of [a, b, c, d]) { this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz); this.c.push(col[0], col[1], col[2]); }
    const [u0, v0, u1, v1] = uv;
    this.u.push(u0, v0, u1, v0, u1, v1, u0, v1);
    this.i.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  // wall from p to q (xz), outward normal = (q-p) x up
  wall(px, pz, qx, qz, y0, y1, uv, col) {
    this.quad([px, y0, pz], [qx, y0, qz], [qx, y1, qz], [px, y1, pz], uv, col);
  }
  // axis aligned box with world-space planar uvs (s = uv units per meter)
  box(x0, y0, z0, x1, y1, z1, o = {}) {
    const s = o.s ?? 1, col = o.col || [1, 1, 1], f = o.faces || 'xXyYzZ', g = o.side || this, t = o.top || this;
    if (f.includes('X')) g.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [-z1 * s, y0 * s, -z0 * s, y1 * s], col);
    if (f.includes('x')) g.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [z0 * s, y0 * s, z1 * s, y1 * s], col);
    if (f.includes('Z')) g.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0 * s, y0 * s, x1 * s, y1 * s], col);
    if (f.includes('z')) g.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [-x1 * s, y0 * s, -x0 * s, y1 * s], col);
    if (f.includes('Y')) t.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [x0 * s, -z1 * s, x1 * s, -z0 * s], col);
    if (f.includes('y')) g.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0 * s, z0 * s, x1 * s, z1 * s], col);
  }
  // centred box, rotated about y
  obox(cx, cy, cz, sx, sy, sz, ry = 0, col) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(cx, cy, cz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));
    this.add(UNIT_BOX, m, col);
  }
  add(geom, m, col = [1, 1, 1]) {
    const pos = geom.attributes.position, nor = geom.attributes.normal, uv = geom.attributes.uv;
    const base = this.count;
    _nm.getNormalMatrix(m);
    for (let k = 0; k < pos.count; k++) {
      _v.fromBufferAttribute(pos, k).applyMatrix4(m); this.p.push(_v.x, _v.y, _v.z);
      _n.fromBufferAttribute(nor, k).applyMatrix3(_nm).normalize(); this.n.push(_n.x, _n.y, _n.z);
      if (uv) this.u.push(uv.getX(k), uv.getY(k)); else this.u.push(0, 0);
      this.c.push(col[0], col[1], col[2]);
    }
    if (geom.index) { const ix = geom.index.array; for (let k = 0; k < ix.length; k++) this.i.push(base + ix[k]); }
    else for (let k = 0; k < pos.count; k++) this.i.push(base + k);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
export const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

export const M4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

// ray vs axis aligned box; returns distance or Infinity
export function rayBox(o, d, b) {
  let tmin = 0, tmax = 1e9;
  for (const [oa, da, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]]) {
    if (Math.abs(da) < 1e-9) { if (oa < lo || oa > hi) return Infinity; continue; }
    let t1 = (lo - oa) / da, t2 = (hi - oa) / da;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return Infinity;
  }
  return tmin > 0 ? tmin : Infinity;
}
