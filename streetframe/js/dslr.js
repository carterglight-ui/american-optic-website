// The camera you hold: a DSLR-style body built from primitives, with a live
// rear screen and an info overlay drawn on a canvas.
import * as THREE from 'three';
import { leather } from './textures.js?v=20261222a';

function rrect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function rbox(w, h, d, r, b = .004) {
  const g = new THREE.ExtrudeGeometry(rrect(w - 2 * b, h - 2 * b, Math.max(r - b, .0005)), { depth: Math.max(d - 2 * b, .0002), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -(d - 2 * b) / 2); return g;
}

export const BODY = { W: .142, H: .098, D: .064 };
export const LCD = { w: .08, h: .0533, x: -.021, y: -.006 };

export function createDSLR() {
  const { W, H, D } = BODY;
  const root = new THREE.Group();
  const lt = leather(); lt.repeat.set(36, 36);
  const std = o => new THREE.MeshStandardMaterial(o);
  const M = {
    body: std({ color: 0x1b1c1e, roughness: .62, bumpMap: lt, bumpScale: 1.2 }),
    plastic: std({ color: 0x1e1f21, roughness: .34, metalness: .1 }),
    rubber: std({ color: 0x0f1011, roughness: .92 }),
    metal: std({ color: 0xa7aaae, roughness: .28, metalness: 1 }),
    dial: std({ color: 0x26272a, roughness: .38, metalness: .4 }),
    white: std({ color: 0xd8d8d8, roughness: .5 }),
    glass: std({ color: 0x030405, roughness: .03, metalness: .3 }),
    skin: std({ color: 0xc89478, roughness: .58 }),
    sleeve: std({ color: 0x1f2633, roughness: .95 }),
    strap: std({ color: 0x141414, roughness: .85 }),
    bezel: std({ color: 0x050505, roughness: .12, metalness: .2 }),
  };
  const add = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); root.add(o); return o; };
  // body, grip, thumb rest
  add(rbox(W, H, D, .014, .006), M.body);
  add(rbox(.044, .104, .056, .016, .01), M.body, .051, -.003, -.044);
  add(rbox(.028, .042, .014, .011, .005), M.rubber, .058, .016, D / 2 + .003);
  add(rbox(W - .008, .012, D - .006, .005, .003), M.plastic, 0, H / 2 - .004, 0);
  // prism hump
  const ps = new THREE.Shape();
  ps.moveTo(-.038, 0); ps.lineTo(.038, 0); ps.lineTo(.027, .028); ps.quadraticCurveTo(0, .036, -.027, .028); ps.lineTo(-.038, 0);
  const pg = new THREE.ExtrudeGeometry(ps, { depth: .046, bevelEnabled: true, bevelThickness: .004, bevelSize: .003, bevelSegments: 2 });
  pg.translate(0, 0, -.026);
  add(pg, M.body, 0, H / 2 - .003, -.004);
  // eyecup + viewfinder
  add(rbox(.048, .036, .022, .009, .005), M.rubber, 0, H / 2 + .014, D / 2 + .006);
  add(new THREE.PlaneGeometry(.026, .018), M.glass, 0, H / 2 + .015, D / 2 + .0172);
  add(new THREE.BoxGeometry(.022, .003, .02), M.metal, 0, H / 2 + .034, -.004);
  // dials and buttons
  add(new THREE.CylinderGeometry(.015, .015, .012, 48), M.dial, -.046, H / 2 + .006, .001);
  add(new THREE.BoxGeometry(.002, .0015, .007), M.white, -.046, H / 2 + .0125, .009);
  add(new THREE.CylinderGeometry(.01, .01, .007, 40), M.dial, .047, H / 2 + .0035, .019);
  add(new THREE.CylinderGeometry(.0095, .0095, .003, 32), M.metal, .053, .052, -.046);
  add(new THREE.CylinderGeometry(.0068, .0068, .005, 24), M.dial, .053, .055, -.046);
  const btn = (x, y, r = .0043, m = M.plastic) => add(new THREE.CylinderGeometry(r, r, .004, 20), m, x, y, D / 2 + .002, Math.PI / 2);
  btn(.043, .034, .0062); btn(-.061, .036); btn(-.047, .036); btn(.03, -.039); btn(.049, -.041); btn(.066, -.03);
  add(new THREE.CylinderGeometry(.018, .018, .004, 48), M.dial, .048, -.012, D / 2 + .002, Math.PI / 2);
  add(new THREE.CylinderGeometry(.008, .008, .005, 24), M.plastic, .048, -.012, D / 2 + .003, Math.PI / 2);
  add(new THREE.CylinderGeometry(.0048, .0048, .006, 16), M.rubber, .029, .012, D / 2 + .003, Math.PI / 2);
  // lens
  add(new THREE.CylinderGeometry(.036, .036, .11, 40), M.plastic, -.008, -.006, -D / 2 - .055, Math.PI / 2);
  add(new THREE.CylinderGeometry(.0378, .0378, .034, 40), M.rubber, -.008, -.006, -D / 2 - .07, Math.PI / 2);
  add(new THREE.CylinderGeometry(.039, .036, .012, 40), M.plastic, -.008, -.006, -D / 2 - .116, Math.PI / 2);
  // strap lugs + strap
  for (const s of [-1, 1]) {
    add(new THREE.TorusGeometry(.005, .0015, 6, 12), M.metal, s * .072, .037, 0, 0, Math.PI / 2);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * .074, .037, 0), new THREE.Vector3(s * .086, .01, .012), new THREE.Vector3(s * .094, -.06, .03),
      new THREE.Vector3(s * .09, -.16, .05), new THREE.Vector3(s * .08, -.3, .06)]);
    add(new THREE.TubeGeometry(curve, 30, .0045, 6), M.strap);
  }
  // LCD: bezel, live image, info overlay
  add(rbox(.088, .062, .003, .005, .001), M.bezel, LCD.x, LCD.y, D / 2 + .0012);
  const screenMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const screen = add(new THREE.PlaneGeometry(LCD.w, LCD.h), screenMat, LCD.x, LCD.y, D / 2 + .0029);
  const hc = document.createElement('canvas'); hc.width = 1200; hc.height = 800;
  const hudTex = new THREE.CanvasTexture(hc); hudTex.colorSpace = THREE.SRGBColorSpace;
  const hudMat = new THREE.MeshBasicMaterial({ map: hudTex, transparent: true, toneMapped: false, depthWrite: false });
  const hud = add(new THREE.PlaneGeometry(LCD.w, LCD.h), hudMat, LCD.x, LCD.y, D / 2 + .0031);
  hud.renderOrder = 5;
  return { root, screen, screenMat, hud: { canvas: hc, ctx: hc.getContext('2d'), tex: hudTex }, lcdCenter: new THREE.Vector3(LCD.x, LCD.y, D / 2 + .003) };
}

// Draw the camera's info display on top of the live image.
export function drawHud(h, i) {
  const c = h.ctx, W = h.canvas.width, H = h.canvas.height;
  c.clearRect(0, 0, W, H);
  if (i.grid) {
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.beginPath();
    for (const f of [1 / 3, 2 / 3]) { c.moveTo(W * f, 0); c.lineTo(W * f, H); c.moveTo(0, H * f); c.lineTo(W, H * f); }
    c.stroke();
  }
  const tg = c.createLinearGradient(0, 0, 0, 120); tg.addColorStop(0, 'rgba(0,0,0,.62)'); tg.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = tg; c.fillRect(0, 0, W, 120);
  const bg = c.createLinearGradient(0, H - 130, 0, H); bg.addColorStop(0, 'rgba(0,0,0,0)'); bg.addColorStop(1, 'rgba(0,0,0,.66)');
  c.fillStyle = bg; c.fillRect(0, H - 130, W, 130);
  c.textBaseline = 'middle'; c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowBlur = 6;
  const txt = (s, x, y, size = 44, col = '#fff', align = 'left', weight = 600) => { c.font = `${weight} ${size}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; c.fillStyle = col; c.textAlign = align; c.fillText(s, x, y); };
  // mode badge
  c.fillStyle = '#f2f2f2'; c.shadowBlur = 0; c.fillRect(34, 22, 70, 58);
  txt(i.mode, 69, 52, 46, '#111', 'center', 800);
  c.shadowBlur = 6;
  const amber = '#ffd166', dim = 'rgba(255,255,255,.95)';
  txt(i.sh, 140, 52, 50, i.autoSh ? amber : dim);
  txt(i.ap, 360, 52, 50, i.autoAp ? amber : dim);
  txt('ISO ' + i.iso, 560, 52, 46, i.autoIso ? amber : dim);
  txt(i.wb, W - 170, 52, 36, dim, 'right', 500);
  // battery
  c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(W - 130, 36, 76, 34); c.fillStyle = '#fff'; c.fillRect(W - 54, 45, 7, 16);
  c.fillStyle = '#7ddc7d'; c.fillRect(W - 124, 42, 50, 22);
  // bottom: meter, focal, focus, shots
  const my = H - 56, mx = W / 2 + 30, sp = 22;
  c.fillStyle = '#fff';
  for (let k = -9; k <= 9; k++) { const big = k % 3 === 0; c.fillRect(mx + k * sp - 2, my - (big ? 16 : 8), 4, big ? 32 : 16); }
  txt('−', mx - 9 * sp - 34, my, 40, '#fff', 'center'); txt('+', mx + 9 * sp + 34, my, 40, '#fff', 'center');
  const off = Math.max(-3.3, Math.min(3.3, i.offset)), ox = mx + off * 3 * sp;
  c.fillStyle = Math.abs(i.offset) > 3 ? '#ff6b5a' : '#ffd166';
  c.beginPath(); c.moveTo(ox, my - 22); c.lineTo(ox - 13, my - 42); c.lineTo(ox + 13, my - 42); c.fill();
  txt(i.focal, 40, my, 46, '#fff', 'left', 700);
  txt(i.focus, 200, my, 36, i.focused ? '#7ddc7d' : '#fff', 'left', 600);
  txt('[' + i.shots + ']', W - 40, my, 40, '#fff', 'right', 600);
  txt(i.look, W - 150, my, 30, 'rgba(255,255,255,.85)', 'right', 500);
  // focus point
  if (i.afPt) {
    const x = i.afPt[0] * W, y = (1 - i.afPt[1]) * H, s = 54, k = 20;
    c.strokeStyle = i.focused ? '#7ddc7d' : '#ffffff'; c.lineWidth = 5; c.shadowBlur = 4;
    c.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      c.moveTo(x + sx * s, y + sy * s - sy * k); c.lineTo(x + sx * s, y + sy * s); c.lineTo(x + sx * s - sx * k, y + sy * s);
    }
    c.stroke();
  }
  if (i.msg) { c.shadowBlur = 10; txt(i.msg, W / 2, H / 2, 54, '#fff', 'center', 700); }
  c.shadowBlur = 0;
  // faint glass glare
  const gg = c.createLinearGradient(0, 0, W, H); gg.addColorStop(0, 'rgba(255,255,255,.07)'); gg.addColorStop(.35, 'rgba(255,255,255,0)'); gg.addColorStop(1, 'rgba(255,255,255,.02)');
  c.fillStyle = gg; c.fillRect(0, 0, W, H);
  h.tex.needsUpdate = true;
}
