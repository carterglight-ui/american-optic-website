// Streetframe: walk a city and shoot it through a simulated camera.
import * as THREE from 'three';
import { buildWorld, loadTextures, TIMES, BOUND, setLow, diag } from './world.js?v=20261222a';
import { createLife } from './life.js?v=20261222a';
import { createDSLR, drawHud, LCD, BODY } from './dslr.js?v=20261222a';
import * as P from './post.js?v=20261222a';
import * as S from './settings.js?v=20261222a';

const $ = id => document.getElementById(id);
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const isTouch = matchMedia('(pointer: coarse)').matches;

// ---------------------------------------------------------------- state
const cam = { mode: 'A', ap: 2.8, sh: 1 / 250, iso: 'AUTO', comp: 0, focal: 35, focus: 'AF', wb: 'AWB', look: 'Standard', ibis: true, grid: false };
const player = { x: 0, z: 39, y: .15, yaw: Math.PI, pitch: .02 };
let tod = 'golden', weather = 'clear', bigScreen = false;
let renderer, world, life, dslr, ex = S.solve(cam, 12);
const PLACES = {
  'Lantern Lane': { x: 0, z: 39, yaw: Math.PI },
  'Fountain Square': { x: -14, z: -12, yaw: Math.PI * .8 },
  'Grand Avenue': { x: 52, z: -36.5, yaw: Math.PI / 2 },
  'Canal St corner': { x: -37, z: 37, yaw: -Math.PI * .25 },
  'Harbor Promenade': { x: -104, z: -20, yaw: Math.PI * .42 },
  'Linden Park': { x: -59.75, z: 40, yaw: Math.PI },
};

// ---------------------------------------------------------------- boot
let started = false;
const snap = () => ({ cam, player, tod, weather, bigScreen, started });
const hot = window.claude?.hot;
hot?.ready ? hot.ready(d => boot(d || {})) : boot(hot?.data ?? {});

async function boot(saved) {
  if (saved.cam) Object.assign(cam, saved.cam);
  if (saved.player) Object.assign(player, saved.player);
  if (saved.tod && TIMES[saved.tod]) tod = saved.tod;
  if (saved.weather) weather = saved.weather;
  bigScreen = !!saved.bigScreen;
  hot?.snapshot?.(() => snap());
  $('loadMsg').textContent = 'Building the city…';
  await nextFrame(); await nextFrame();
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    $('loadMsg').textContent = 'This browser could not start WebGL, which the game needs.'; return;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  $('loadMsg').textContent = 'Loading textures…';
  const LOW = isTouch || renderer.capabilities.maxTextureSize < 8192;
  setLow(LOW);
  const A = await loadTextures(f => $('loadMsg').textContent = `Loading textures… ${Math.round(f * 100)}%`);
  $('loadMsg').textContent = 'Building the city…';
  await nextFrame();
  world = buildWorld(renderer, A, () => { }, { facadeSize: LOW ? 512 : 1024 });
  $('loadMsg').textContent = 'Filling the streets…';
  await nextFrame();
  life = createLife(world.scene, world);
  world.setTime(tod); world.setWeather(weather);
  $('loadMsg').textContent = 'Lighting the sky…';
  await world.ready();
  const probs = [];
  if (diag.tex < diag.texTotal) probs.push(`${diag.texTotal - diag.tex} of ${diag.texTotal} photo textures did not load`);
  if (world.skyFailed) probs.push('the sky photo did not load');
  $('build').textContent = 'Version 3 · ' + (probs.length ? 'Problem: ' + probs.join(', ') + (diag.errors[0] ? ` (${diag.errors[0]})` : '') : `all ${diag.tex} photo textures and the sky loaded`);
  window.streetframe = Object.assign(window.streetframe || {}, { diag, life: () => life });
  setupRender();
  setupUI();
  loadPhotos();
  resize();
  addEventListener('resize', resize);
  renderer.compile(world.scene, eyeCam);
  last = performance.now();
  requestAnimationFrame(loop);
  $('loadMsg').hidden = true; $('startBtn').hidden = false;
  setTimeout(world.preloadSkies, 4000);
  window.streetframe = Object.assign(window.streetframe || {}, { cam, player, focus, setTime: t => { tod = t; world.setTime(t); placeName = ''; }, setWeather: w => { weather = w; world.setWeather(w); }, capture, photos, toggleSize });
  if (saved.started) { started = true; $('intro').hidden = true; }
}

// ---------------------------------------------------------------- rendering setup
let W = 1, H = 1, DPR = 1;
const eyeCam = new THREE.PerspectiveCamera(60, 1, .1, 900);
const sCam = new THREE.PerspectiveCamera(40, 1.5, .1, 900);
const oCam = new THREE.PerspectiveCamera(24, 1, .01, 5);
const oScene = new THREE.Scene();
let rtS, rtCD, rtLCD, rtE, rtE2, cocP, lensP, blurP, eyeP, accP, oKey, oFill, rtM, meterP;
// light meter: how many stops brighter the framed scene is than the time of day's nominal level
let meter = 0, meterT = 0; const meterBuf = new Uint8Array(8 * 6 * 4);
const RTH = { type: THREE.HalfFloatType };
let quality = 1;
const overlay = { base: new THREE.Vector3(), lcdPx: 300, cy: 0 };

function setupRender() {
  rtS = new THREE.WebGLRenderTarget(4, 4, { ...RTH, depthTexture: new THREE.DepthTexture(4, 4) });
  rtCD = new THREE.WebGLRenderTarget(4, 4, { ...RTH, depthBuffer: false });
  rtLCD = new THREE.WebGLRenderTarget(4, 4, { colorSpace: THREE.SRGBColorSpace, depthBuffer: false });
  rtE = new THREE.WebGLRenderTarget(4, 4, RTH);
  rtE2 = new THREE.WebGLRenderTarget(4, 4, { ...RTH, depthBuffer: false });
  cocP = P.cocPass(); lensP = P.lensPass(); blurP = P.blurPass(); eyeP = P.eyePass(); accP = P.accumPass();
  rtM = new THREE.WebGLRenderTarget(8, 6, { depthBuffer: false }); meterP = P.meterPass();
  dslr = createDSLR();
  oScene.add(dslr.root);
  dslr.screenMat.map = rtLCD.texture;
  oScene.add(new THREE.HemisphereLight(0xc8d4ff, 0x302820, 1.1));
  oKey = new THREE.DirectionalLight(0xffffff, 2.2); oScene.add(oKey, oKey.target);
  oFill = new THREE.DirectionalLight(0xffffff, .6); oFill.position.set(-1, .3, 1); oScene.add(oFill);
}

function resize() {
  W = innerWidth; H = innerHeight;
  DPR = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(DPR); renderer.setSize(W, H);
  const portrait = H > W;
  eyeCam.aspect = W / H; eyeCam.fov = portrait ? 72 : 58; eyeCam.updateProjectionMatrix();
  // overlay: place the camera so its screen lands where we want it
  // keep the screen clear of the top bar and of the settings dial at the bottom
  const short = H <= 460, top = 58, bottom = H - (short ? 140 : 152);
  if (portrait) { overlay.lcdPx = W * (bigScreen ? .97 : .78); overlay.cy = Math.max(top + 70 + overlay.lcdPx / 3, H * .36); }
  else if (bigScreen) {
    overlay.lcdPx = Math.min(W * .62, (bottom - top) * 1.5);
    overlay.cy = top + (bottom - top) / 2;
  } else {
    overlay.lcdPx = Math.min(W * .36, H * .5 * 1.5, (bottom - top) * 1.5);
    overlay.cy = Math.min(H * .565, bottom - overlay.lcdPx / 3);
  }
  oCam.aspect = W / H; oCam.fov = 24; oCam.updateProjectionMatrix();
  const t = Math.tan(THREE.MathUtils.degToRad(oCam.fov / 2));
  const dist = LCD.w * H / (2 * t * overlay.lcdPx), ppm = H / (2 * dist * t);
  overlay.base.set(-LCD.x, (H / 2 - overlay.cy) / ppm - LCD.y, -dist - BODY.D / 2);
  sizeTargets();
  const r = document.documentElement.style;
  r.setProperty('--lcd-top', (overlay.cy - overlay.lcdPx / 3) + 'px');
  r.setProperty('--lcd-bottom', (overlay.cy + overlay.lcdPx / 3) + 'px');
}
function sizeTargets() {
  let sw = clamp(overlay.lcdPx * DPR * .9, 420, isTouch ? 720 : 960) * quality;
  sw = Math.round(sw / 3) * 3;
  rtS.setSize(sw, sw / 1.5); rtCD.setSize(sw, sw / 1.5); rtLCD.setSize(sw, sw / 1.5);
  const es = (isTouch ? .24 : .3) * DPR * quality;
  rtE.setSize(Math.max(64, W * es | 0), Math.max(64, H * es | 0)); rtE2.setSize(rtE.width, rtE.height);
}

// ---------------------------------------------------------------- lens helpers
const vfov = f => 2 * Math.atan(12 / f);
const hfov = f => 2 * Math.atan(18 / f);
function cocPx(dist, focus, f, N, pxW) {
  const F = f / 1000, c = (F * F / N) * Math.abs(dist - focus) / (dist * Math.max(focus - F, 1e-4));
  return c * .5 * pxW / .036;
}
function setLens(p, w, h, live) {
  const u = p.uniforms, f = cam.focal, N = ex.ap;
  u.uTexel.value.set(1 / w, 1 / h);
  u.uFocus.value = focus.cur; u.uFl.value = f / 1000; u.uN.value = N;
  u.uCocPx.value = .5 * w / .036;
  const cap = live ? w / 46 : w / 38;
  u.uMaxBlur.value = Math.min(cap, Math.max(cocPx(900, focus.cur, f, N, w), cocPx(.45, focus.cur, f, N, w)) + 1);
  u.uRadScale.value = live ? (quality < 1 ? 1.15 : .9) : (isTouch ? 1.2 : .8);
  const t = TIMES[tod];
  u.uExposure.value = t.base * ex.mul;
  const g = S.wbGains(cam.wb, t.K); u.uWB.value.set(g[0], g[1], g[2]);
  u.uLook.value = S.LOOKS.indexOf(cam.look);
  u.uGrain.value = .0035 * Math.pow(2, Math.log2(ex.iso / 100) * .58) * (live ? .8 : 1);
  u.uVig.value = .12 + .3 * clamp(2.8 / N, 0, 1.5) * (f < 24 ? 1.4 : 1);
  u.uTime.value = performance.now() % 1000;
}

// ---------------------------------------------------------------- focus
const focus = { cur: 5, target: 5, afPt: [.5, .5], timer: 0, focused: false };
const ray = new THREE.Raycaster();
function measureFocus() {
  ray.setFromCamera(new THREE.Vector2(focus.afPt[0] * 2 - 1, focus.afPt[1] * 2 - 1), sCam);
  const o = ray.ray.origin, d = ray.ray.direction;
  let t = world.raycast(o, d, 2000); t = life.raycast(o, d, t);
  const fwd = new THREE.Vector3(); sCam.getWorldDirection(fwd);
  return clamp(t * d.dot(fwd), .3, 1000);
}

// ---------------------------------------------------------------- input
const keys = new Set();
const joy = { id: null, x0: 0, y0: 0, vx: 0, vy: 0 };
const ptrs = new Map();
let pinch = null;
const lookK = () => hfov(cam.focal) / overlay.lcdPx;

function lcdUV(x, y) {
  const v = new THREE.Vector2(x / W * 2 - 1, -(y / H) * 2 + 1);
  ray.setFromCamera(v, oCam);
  const hit = ray.intersectObject(dslr.screen)[0];
  return hit ? [hit.uv.x, hit.uv.y] : null;
}
function setupInput() {
  const t = $('touch');
  t.addEventListener('pointerdown', e => {
    t.setPointerCapture(e.pointerId);
    const uv = lcdUV(e.clientX, e.clientY);
    let kind = 'look';
    if (!uv && e.pointerType !== 'mouse' && e.clientX < W * .45 && e.clientY > H * .35 && joy.id === null) kind = 'joy';
    const p = { kind, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), uv, mouse: e.pointerType === 'mouse' };
    ptrs.set(e.pointerId, p);
    if (kind === 'joy') { joy.id = e.pointerId; joy.x0 = e.clientX; joy.y0 = e.clientY; const j = $('joy'); j.style.left = e.clientX + 'px'; j.style.top = e.clientY + 'px'; j.hidden = false; }
    const looks = [...ptrs.values()].filter(q => q.kind === 'look');
    if (looks.length === 2) pinch = { d: Math.hypot(looks[0].x - looks[1].x, looks[0].y - looks[1].y), f: cam.focal };
    audio();
  });
  t.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (p.kind === 'joy') {
      let vx = p.x - joy.x0, vy = p.y - joy.y0; const l = Math.hypot(vx, vy), m = 55;
      if (l > m) { vx *= m / l; vy *= m / l; }
      joy.vx = vx / m; joy.vy = vy / m; $('knob').style.transform = `translate(${vx}px,${vy}px)`;
      return;
    }
    const looks = [...ptrs.values()].filter(q => q.kind === 'look');
    if (looks.length >= 2 && pinch) {
      const d = Math.hypot(looks[0].x - looks[1].x, looks[0].y - looks[1].y);
      setFocal(pinch.f * Math.pow(d / pinch.d, 1.6));
      return;
    }
    const k = lookK() * (p.mouse ? -1.2 : 1);
    player.yaw += dx * k; player.pitch = clamp(player.pitch + dy * k, -1.2, 1.2);
  });
  const end = e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    ptrs.delete(e.pointerId);
    if (p.kind === 'joy') { joy.id = null; joy.vx = joy.vy = 0; $('joy').hidden = true; $('knob').style.transform = ''; }
    if (p.kind === 'look' && p.uv && performance.now() - p.t0 < 320 && Math.hypot(p.x - p.x0, p.y - p.y0) < 9) {
      focus.afPt = [clamp(p.uv[0], .06, .94), clamp(p.uv[1], .08, .92)];
      focus.timer = 0;
      if (cam.focus !== 'AF') { cam.focus = 'AF'; refreshChips(); }
    }
    if ([...ptrs.values()].filter(q => q.kind === 'look').length < 2) pinch = null;
  };
  t.addEventListener('pointerup', end); t.addEventListener('pointercancel', end);
  t.addEventListener('wheel', e => { e.preventDefault(); setFocal(cam.focal * Math.pow(1.0015, -e.deltaY)); }, { passive: false });
  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input,textarea')) return;
    keys.add(e.code);
    if (e.code === 'Space' && !e.repeat && !anySheet()) { e.preventDefault(); capture(); }
    if (e.code === 'Escape') closeSheets();
    if (e.code === 'KeyG') cam.grid = !cam.grid;
    if (e.code === 'KeyF' && !anySheet()) toggleSize();
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  document.addEventListener('gesturestart', e => e.preventDefault());
}
function setFocal(f) { cam.focal = clamp(f, 11, 200); refreshChips(); }

// ---------------------------------------------------------------- update
let last = 0, simT = 0, walkPh = 0, lastYaw = 0, lastPitch = 0, hudKey = '', chipKey = '', placeName = '';
const sway = { x: 0, y: 0, ry: 0, rx: 0 };
const fwd = new THREE.Vector3();

function collide(x, z) {
  const r = .3;
  for (const b of world.colliders) {
    if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) {
      const a = x - (b.x0 - r), c = (b.x1 + r) - x, d = z - (b.z0 - r), e = (b.z1 + r) - z, m = Math.min(a, c, d, e);
      if (m === a) x = b.x0 - r; else if (m === c) x = b.x1 + r; else if (m === d) z = b.z0 - r; else z = b.z1 + r;
    }
  }
  return [clamp(x, -BOUND, BOUND), clamp(z, -BOUND, BOUND)];
}

function update(dt) {
  simT += dt;
  // movement
  let mx = joy.vx, mz = joy.vy;
  if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
  if (keys.has('KeyA')) mx -= 1;
  if (keys.has('KeyD')) mx += 1;
  if (keys.has('ArrowLeft')) player.yaw += dt * 1.6 * hfov(cam.focal) / 1.2;
  if (keys.has('ArrowRight')) player.yaw -= dt * 1.6 * hfov(cam.focal) / 1.2;
  const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
  const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3.4 : 1.55) * (anySheet() ? 0 : 1);
  const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
  const vx = (mx * cy + mz * sy) * speed, vz = (-mx * sy + mz * cy) * speed;
  [player.x, player.z] = collide(player.x + vx * dt, player.z + vz * dt);
  const v = Math.hypot(vx, vz);
  walkPh += v * dt * 3.6;
  player.y += (world.groundAt(player.x, player.z) - player.y) * Math.min(1, dt * 10);

  world.update(dt, simT, player.x, player.z);
  life.update(dt, player);

  // eye and held camera
  const bobY = Math.sin(walkPh * 2) * .022 * Math.min(1, v), bobX = Math.cos(walkPh) * .014 * Math.min(1, v);
  eyeCam.position.set(player.x + cy * bobX, player.y + 1.62 + bobY, player.z - sy * bobX);
  eyeCam.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  eyeCam.updateMatrixWorld();
  const yawV = (player.yaw - lastYaw) / Math.max(dt, 1e-3), pitV = (player.pitch - lastPitch) / Math.max(dt, 1e-3);
  lastYaw = player.yaw; lastPitch = player.pitch;
  const k = Math.min(1, dt * 7);
  sway.ry += (clamp(-yawV * .05, -.12, .12) - sway.ry) * k;
  sway.rx += (clamp(pitV * .04, -.1, .1) - sway.rx) * k;
  sway.x += (bobX * .35 - sway.x) * k; sway.y += (bobY * .5 - sway.y) * k;
  // the sensor sits in front of and below the eye; a little hand tremor at long lenses
  const tr = (cam.ibis ? .15 : 1) * .0005 * clamp(cam.focal / 50, .3, 4);
  const jx = (Math.sin(simT * 1.7) + Math.sin(simT * 2.9 + 1)) * tr, jy = (Math.sin(simT * 2.3 + 2) + Math.sin(simT * 3.7)) * tr;
  sCam.position.copy(eyeCam.position).add(new THREE.Vector3(0, -.2, -.36).applyQuaternion(eyeCam.quaternion));
  sCam.rotation.set(player.pitch + jy + sway.rx * .05, player.yaw + jx, 0, 'YXZ');
  sCam.fov = THREE.MathUtils.radToDeg(vfov(cam.focal)); sCam.updateProjectionMatrix(); sCam.updateMatrixWorld();

  // exposure + focus
  meter += (meterT - meter) * Math.min(1, dt * 2.5);
  ex = S.solve(cam, world.ev + meter);
  ex.mul = Math.pow(2, ex.offset - meter);
  world.rainLen = clamp(9.5 * ex.sh, .16, 3);
  if (cam.focus === 'AF') {
    focus.timer -= dt;
    if (focus.timer <= 0) { focus.target = measureFocus(); focus.timer = .08; }
  } else focus.target = cam.focus;
  const lc = Math.log(focus.cur), lt = Math.log(focus.target);
  focus.cur = Math.exp(lc + (lt - lc) * Math.min(1, dt * 9));
  focus.focused = Math.abs(lc - lt) < .05;

  // overlay camera pose
  const r = dslr.root;
  r.position.set(overlay.base.x + sway.x, overlay.base.y + sway.y, overlay.base.z);
  r.rotation.set(-.1 + sway.rx, sway.ry, sway.ry * .3);
  const ld = world.lightDir.clone().applyQuaternion(eyeCam.quaternion.clone().invert());
  oKey.position.copy(ld).multiplyScalar(2); oKey.target.position.set(0, 0, 0);
  oKey.intensity = TIMES[tod].sunI * .45 + .4; oKey.color.copy(new THREE.Color(TIMES[tod].sun));
  oScene.environment = world.scene.environment; oScene.environmentIntensity = TIMES[tod].envI * 1.3;
  oScene.environmentRotation.set(0, -player.yaw, 0);

  updateHud();
}

function updateHud() {
  const info = {
    mode: cam.mode, sh: S.fmtSh(ex.sh), ap: 'F' + ex.ap, iso: (cam.iso === 'AUTO' ? 'A ' : '') + ex.iso,
    autoSh: cam.mode === 'A' || cam.mode === 'P', autoAp: cam.mode === 'S' || cam.mode === 'P', autoIso: cam.iso === 'AUTO',
    wb: cam.wb, focal: S.fmtFocal(cam.focal), look: cam.look,
    focus: cam.focus === 'AF' ? 'AF ' + fmtDist(focus.cur) : 'MF  ' + S.fmtFocus(cam.focus),
    focused: cam.focus === 'AF' && focus.focused, afPt: cam.focus === 'AF' ? focus.afPt : null,
    shots: photos.length, grid: cam.grid, offset: Math.round(ex.offset * 3) / 3, msg: lcdMsg,
  };
  const key = JSON.stringify(info);
  if (key !== hudKey) { hudKey = key; drawHud(dslr.hud, info); }
  const exKey = info.sh + info.ap + info.iso;
  if (exKey !== chipKey) { chipKey = exKey; refreshChips(); }
  const pn = world.place(player.x, player.z);
  if (pn !== placeName) { placeName = pn; $('place').textContent = pn + ' · ' + TIMES[tod].label + (weather === 'clear' ? '' : weather === 'rain' ? ', rain' : ', overcast'); }
}
const fmtDist = d => d >= 300 ? '∞' : d < 1 ? (d * 100 | 0) + 'cm' : d < 10 ? d.toFixed(1) + 'm' : Math.round(d) + 'm';

// ---------------------------------------------------------------- render
let frames = 0, slowT = 0, review = 0, lcdMsg = '', busy = false;
function render() {
  renderer.shadowMap.needsUpdate = true;
  // through the lens
  renderer.setRenderTarget(rtS); renderer.render(world.scene, sCam);
  cocP.uniforms.tColor.value = rtS.texture; cocP.uniforms.tDepth.value = rtS.depthTexture;
  cocP.uniforms.uNear.value = sCam.near; cocP.uniforms.uFar.value = sCam.far;
  cocP.render(renderer, rtCD);
  if (frames % 8 === 0 && !busy) {
    // centre-weighted average, like a camera's evaluative meter
    meterP.uniforms.tCD.value = rtCD.texture; meterP.render(renderer, rtM);
    renderer.readRenderTargetPixels(rtM, 0, 0, 8, 6, meterBuf);
    let a = 0, w = 0;
    for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) {
      const k = Math.exp(-((x - 3.5) ** 2) / 9 - ((y - 2.5) ** 2) / 5);
      a += (meterBuf[(y * 8 + x) * 4] / 255 * 24 - 17) * k; w += k;
    }
    // low light: meters are biased darker so night stays night
    const bias = { night: -2.3, blue: -1, golden: -.2 }[tod] || 0;
    meterT = clamp((a / w + Math.log2(TIMES[tod].base / .2) - bias) * .9, -3.5, 3.5);
  }
  lensP.uniforms.tCD.value = rtCD.texture; setLens(lensP, rtCD.width, rtCD.height, true);
  lensP.uniforms.uDim.value = busy ? 0 : 1;
  if (review <= 0) lensP.render(renderer, rtLCD);
  // what the eye sees: out of focus
  renderer.setRenderTarget(rtE); renderer.render(world.scene, eyeCam);
  const bw = 1 / rtE.width, bh = 1 / rtE.height;
  for (const s of [1, 1.6]) {
    blurP.uniforms.tSrc.value = rtE.texture; blurP.uniforms.uDir.value.set(bw * s, 0); blurP.render(renderer, rtE2);
    blurP.uniforms.tSrc.value = rtE2.texture; blurP.uniforms.uDir.value.set(0, bh * s); blurP.render(renderer, rtE);
  }
  eyeP.uniforms.tSrc.value = rtE.texture; eyeP.uniforms.uExposure.value = TIMES[tod].base;
  eyeP.uniforms.uRes.value.set(W, H); eyeP.uniforms.uTime.value = frames % 97;
  eyeP.render(renderer, null);
  // the camera in your hands, sharp
  renderer.toneMappingExposure = TIMES[tod].base;
  renderer.autoClear = false; renderer.clearDepth(); renderer.render(oScene, oCam); renderer.autoClear = true;
}

function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden) { last = now; return; }
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (!busy) update(dt);
  if (review > 0) { review -= dt; if (review <= 0) dslr.screenMat.map = rtLCD.texture; }
  render();
  frames++;
  // adapt quality if the device struggles
  if (frames > 90) {
    slowT = dt > .034 ? slowT + dt : Math.max(0, slowT - dt * .5);
    if (slowT > 2.5 && quality > .66) { quality = quality > .9 ? .8 : .66; slowT = 0; sizeTargets(); if (quality < .7) { world.scene.traverse(o => { if (o.isDirectionalLight) { o.shadow.mapSize.set(1024, 1024); o.shadow.map?.dispose(); o.shadow.map = null; } }); } }
  }
}

// ---------------------------------------------------------------- capture
let capRT = null;
async function capture() {
  if (busy || !world) return;
  busy = true;
  shutterSound(ex.sh);
  $('shutter').classList.add('press');
  const scene0 = analyze();
  await nextFrame();
  const cw = isTouch ? 1500 : 2100, ch = cw / 1.5;
  if (!capRT) capRT = {
    s: new THREE.WebGLRenderTarget(cw, ch, { ...RTH, depthTexture: new THREE.DepthTexture(cw, ch) }),
    acc: new THREE.WebGLRenderTarget(cw, ch, { ...RTH, depthBuffer: false }),
    cd: new THREE.WebGLRenderTarget(cw, ch, { ...RTH, depthBuffer: false }),
    out: new THREE.WebGLRenderTarget(cw, ch, { colorSpace: THREE.SRGBColorSpace, depthBuffer: false }),
  };
  const t = ex.sh;
  const hf = hfov(cam.focal);
  const omega = .04 * (cam.ibis ? 1 / 16 : 1) * (.6 + Math.random() * .8);
  const shakePx = omega * t / hf * cw;
  const n = t <= 1 / 400 ? 1 : clamp(Math.ceil(Math.max(t * 90, shakePx / 2.5)), 1, isTouch ? 14 : 22);
  const ang = Math.random() * Math.PI * 2;
  const baseRot = sCam.rotation.clone();
  renderer.shadowMap.needsUpdate = true;
  world.rainLen = Math.max(.12, 9.5 * t / n);
  if (n > 1) { renderer.setRenderTarget(capRT.acc); renderer.clear(); }
  for (let i = 0; i < n; i++) {
    if (i > 0) { world.update(t / n, simT += t / n, player.x, player.z); life.update(t / n, player); renderer.shadowMap.needsUpdate = true; }
    const f = n > 1 ? (i / (n - 1) - .5) : 0;
    sCam.rotation.set(baseRot.x + Math.sin(ang) * omega * t * f, baseRot.y + Math.cos(ang) * omega * t * f, 0, 'YXZ');
    sCam.updateMatrixWorld();
    renderer.setRenderTarget(capRT.s); renderer.render(world.scene, sCam);
    if (n > 1) { accP.uniforms.tSrc.value = capRT.s.texture; accP.uniforms.uW.value = 1 / n; renderer.autoClear = false; accP.render(renderer, capRT.acc); renderer.autoClear = true; }
  }
  sCam.rotation.copy(baseRot); sCam.updateMatrixWorld();
  cocP.uniforms.tColor.value = n > 1 ? capRT.acc.texture : capRT.s.texture; cocP.uniforms.tDepth.value = capRT.s.depthTexture;
  cocP.render(renderer, capRT.cd);
  lensP.uniforms.tCD.value = capRT.cd.texture; setLens(lensP, cw, ch, false); lensP.uniforms.uDim.value = 1;
  lensP.render(renderer, capRT.out);
  const buf = new Uint8Array(cw * ch * 4);
  renderer.readRenderTargetPixels(capRT.out, 0, 0, cw, ch, buf);
  renderer.setRenderTarget(null);
  dslr.screenMat.map = capRT.out.texture; review = 1.6;
  busy = false;
  $('shutter').classList.remove('press');
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const x = c.getContext('2d'), img = x.createImageData(cw, ch), row = cw * 4;
  for (let y = 0; y < ch; y++) img.data.set(buf.subarray((ch - 1 - y) * row, (ch - y) * row), y * row);
  x.putImageData(img, 0, 0);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .92));
  const meta = { focal: Math.round(cam.focal), ap: ex.ap, sh: S.fmtSh(ex.sh), iso: ex.iso, look: cam.look, place: world.place(player.x, player.z), time: TIMES[tod].label, weather, date: Date.now() };
  addPhoto({ id: Date.now() + Math.random(), blob, meta }, true);
  checkAssignments({ ...meta, ...scene0, shS: t, tod, mode: cam.mode, offset: ex.offset, focalExact: cam.focal });
}

// what is in the frame when the shutter fires
function analyze() {
  const fwd = new THREE.Vector3(); sCam.getWorldDirection(fwd);
  const r = { people: 0, moving: 0, subject: 'scene', dist: focus.target, sunAngle: 180 };
  const v = new THREE.Vector3();
  for (const p of life.people) {
    v.copy(p.pos); v.y += p.h * .6;
    if (v.distanceTo(sCam.position) > 70) continue;
    v.project(sCam);
    if (Math.abs(v.x) < .95 && Math.abs(v.y) < .95 && v.z < 1) { r.people++; if (p.kind !== 'idle' && !(p.wait > 0)) r.moving++; }
  }
  ray.setFromCamera(new THREE.Vector2(focus.afPt[0] * 2 - 1, focus.afPt[1] * 2 - 1), sCam);
  const o = ray.ray.origin, d = ray.ray.direction, tw = world.raycast(o, d, 2000);
  if (life.raycast(o, d, tw) < tw) r.subject = 'person';
  if (world.sunDir.y > -.02 && world.weather === 'clear') r.sunAngle = THREE.MathUtils.radToDeg(Math.acos(clamp(fwd.dot(world.sunDir), -1, 1)));
  return r;
}

// ---------------------------------------------------------------- assignments
const ASSIGN = [
  { id: 'tele', t: 'Compress the street', d: 'Shoot at 135mm or longer.', ok: m => m.focal >= 135 },
  { id: 'wide', t: 'Go ultra wide', d: 'Shoot at 16mm or wider in Lantern Lane.', ok: m => m.focal <= 16 && m.place === 'Lantern Lane' },
  { id: 'freeze', t: 'Freeze the moment', d: '1/1000s or faster with someone walking in frame.', ok: m => m.shS <= 1 / 1000 && m.moving >= 1 },
  { id: 'drag', t: 'Drag the shutter', d: '1/8s or slower with people walking through the frame.', ok: m => m.shS >= 1 / 8 && m.moving >= 1 },
  { id: 'bokeh', t: 'Melt the background', d: 'Focus on a person at f/2 or wider, 50mm or longer.', ok: m => m.ap <= 2 && m.focal >= 50 && m.subject === 'person' },
  { id: 'portrait', t: 'Close portrait', d: 'Focus on a stranger less than 4m away at 85mm or longer.', ok: m => m.subject === 'person' && m.dist < 4 && m.focal >= 85 },
  { id: 'crowd', t: 'Busy street', d: 'Get five or more people in one frame.', ok: m => m.people >= 5 },
  { id: 'golden', t: 'Into the light', d: 'Shoot toward the sun at golden hour.', ok: m => m.tod === 'golden' && m.sunAngle < 30 },
  { id: 'harbor', t: 'Sunset by the water', d: 'Golden hour on Harbor Promenade.', ok: m => m.tod === 'golden' && m.place === 'Harbor Promenade' },
  { id: 'blue', t: 'Blue hour avenue', d: 'Shoot Grand Avenue during blue hour.', ok: m => m.tod === 'blue' && m.place === 'Grand Avenue' },
  { id: 'rain', t: 'Rainy streets', d: 'Photograph someone in the rain.', ok: m => m.weather === 'rain' && m.people >= 1 },
  { id: 'mono', t: 'Night in black and white', d: 'Use the Mono look at night.', ok: m => m.look === 'Mono' && m.tod === 'night' },
  { id: 'iso', t: 'Push it', d: 'Shoot at ISO 6400 or higher.', ok: m => m.iso >= 6400 },
  { id: 'manual', t: 'Nail it in manual', d: 'In M mode, get the meter within a third of a stop.', ok: m => m.mode === 'M' && Math.abs(m.offset) < .34 },
  { id: 'park', t: 'Green escape', d: 'Take a photo in Linden Park.', ok: m => m.place === 'Linden Park' },
];
let done = new Set();
try { done = new Set(JSON.parse(localStorage.getItem('streetframe.done') || '[]')); } catch (e) { }
function checkAssignments(m) {
  const fresh = ASSIGN.filter(a => !done.has(a.id) && a.ok(m));
  if (!fresh.length) return;
  fresh.forEach(a => done.add(a.id));
  try { localStorage.setItem('streetframe.done', JSON.stringify([...done])); } catch (e) { }
  setTimeout(() => toast('Assignment done: ' + fresh.map(a => a.t).join(', ') + '  (' + done.size + '/' + ASSIGN.length + ')'), 2500);
  renderAssign();
}
function renderAssign() {
  $('assignCount').textContent = done.size + ' of ' + ASSIGN.length + ' done';
  $('assign').innerHTML = ASSIGN.map(a => `<li class="${done.has(a.id) ? 'done' : ''}"><span class="tick" aria-hidden="true">${done.has(a.id) ? '✓' : ''}</span><span><b>${a.t}</b> ${a.d}</span></li>`).join('');
}

// ---------------------------------------------------------------- tilt to aim
const tilt = { on: false, last: null };
const _tq = new THREE.Quaternion(), _te = new THREE.Euler(), _tq1 = new THREE.Quaternion(-Math.sqrt(.5), 0, 0, Math.sqrt(.5)), _tz = new THREE.Vector3(0, 0, 1), _tq0 = new THREE.Quaternion(), _tf = new THREE.Vector3();
function onOri(e) {
  if (e.alpha == null) return;
  const D = Math.PI / 180, ang = (screen.orientation?.angle ?? window.orientation ?? 0) * D;
  _te.set(e.beta * D, e.alpha * D, -e.gamma * D, 'YXZ');
  _tq.setFromEuler(_te).multiply(_tq1).multiply(_tq0.setFromAxisAngle(_tz, -ang));
  _tf.set(0, 0, -1).applyQuaternion(_tq);
  const yaw = Math.atan2(-_tf.x, -_tf.z), pitch = Math.asin(clamp(_tf.y, -1, 1));
  if (tilt.last && !anySheet()) {
    let dy = yaw - tilt.last[0]; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    if (Math.abs(dy) < .5) player.yaw += dy;
    player.pitch = clamp(player.pitch + (pitch - tilt.last[1]), -1.2, 1.2);
  }
  tilt.last = [yaw, pitch];
}
function toggleTilt() {
  if (tilt.on) { tilt.on = false; removeEventListener('deviceorientation', onOri); markMenu(); return; }
  const start = () => {
    let got = false;
    const probe = e => { if (e.alpha != null) got = true; };
    addEventListener('deviceorientation', probe);
    addEventListener('deviceorientation', onOri);
    tilt.on = true; tilt.last = null; markMenu();
    setTimeout(() => {
      removeEventListener('deviceorientation', probe);
      if (!got) { tilt.on = false; removeEventListener('deviceorientation', onOri); markMenu(); $('tiltNote').textContent = 'Tilt aiming is not available here. It needs a phone browser (not the Claude app) that shares motion with the page.'; }
      else $('tiltNote').textContent = 'Move your phone to aim. Dragging still works too.';
    }, 1500);
  };
  const DOE = window.DeviceOrientationEvent;
  if (DOE && typeof DOE.requestPermission === 'function') {
    DOE.requestPermission().then(r => r === 'granted' ? start() : ($('tiltNote').textContent = 'Motion access was not allowed.')).catch(() => { $('tiltNote').textContent = 'Motion access was not allowed.'; });
  } else start();
  Promise.resolve(window.claude?.use?.('permissions')).then(pm => pm?.request?.(['motion'])).catch(() => { });
}

// ---------------------------------------------------------------- audio
let actx = null;
function audio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } if (actx?.state === 'suspended') actx.resume(); }
function click(at, vol, freq) {
  const len = .035, b = actx.createBuffer(1, actx.sampleRate * len, actx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 5);
  const s = actx.createBufferSource(); s.buffer = b;
  const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.4;
  const g = actx.createGain(); g.gain.value = vol;
  s.connect(f).connect(g).connect(actx.destination); s.start(at);
}
function shutterSound(t) {
  audio(); if (!actx) return;
  const n = actx.currentTime + .01;
  click(n, .9, 2400); click(n + .012, .6, 900);
  click(n + Math.min(t, 2) + .03, .7, 1800); click(n + Math.min(t, 2) + .045, .5, 700);
}

// ---------------------------------------------------------------- photos
const photos = [];
const idb = (() => {
  let dbp = null;
  const open = () => dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open('streetframe', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('photos', mode), st = t.objectStore('photos'); const q = fn(st); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
  return { all: () => tx('readonly', s => s.getAll()), put: o => tx('readwrite', s => s.put(o)), del: id => tx('readwrite', s => s.delete(id)) };
})();
async function loadPhotos() {
  try {
    const all = await idb.all();
    all.sort((a, b) => b.id - a.id).forEach(p => addPhoto(p, false));
  } catch (e) { /* storage unavailable: photos last for this visit only */ }
}
function addPhoto(p, fresh) {
  p.url = URL.createObjectURL(p.blob);
  if (fresh) { photos.unshift(p); try { idb.put({ id: p.id, blob: p.blob, meta: p.meta }); } catch (e) { } toast('Photo ' + photos.length + ' · ' + p.meta.focal + 'mm  f/' + p.meta.ap + '  ' + p.meta.sh + '  ISO ' + p.meta.iso); }
  else photos.push(p);
  updateGalleryButton();
  if (!$('gallery').hidden) renderGallery();
}
function updateGalleryButton() {
  const b = $('galBtn'), img = $('galThumb');
  if (photos[0]) { img.src = photos[0].url; img.hidden = false; } else img.hidden = true;
  $('galCount').textContent = photos.length;
  b.setAttribute('aria-label', 'Photos (' + photos.length + ')');
}

// ---------------------------------------------------------------- UI
const CHIPS = [
  { k: 'mode', label: 'Mode', list: S.MODES, fmt: v => v },
  { k: 'sh', label: 'Shutter', list: S.SHS, fmt: S.fmtSh, auto: () => cam.mode === 'A' || cam.mode === 'P', live: () => S.fmtSh(ex.sh) },
  { k: 'ap', label: 'Aperture', list: S.APS, fmt: S.fmtAp, auto: () => cam.mode === 'S' || cam.mode === 'P', live: () => S.fmtAp(ex.ap) },
  { k: 'iso', label: 'ISO', list: S.ISOS, fmt: S.fmtIso, live: () => cam.iso === 'AUTO' ? 'A ' + ex.iso : String(cam.iso) },
  { k: 'comp', label: 'Exp ±', list: S.COMPS, fmt: S.fmtComp },
  { k: 'focal', label: 'Zoom', list: S.FOCALS, fmt: S.fmtFocal },
  { k: 'focus', label: 'Focus', list: S.FOCUS, fmt: S.fmtFocus },
  { k: 'wb', label: 'White bal.', list: S.WBS, fmt: v => v },
  { k: 'look', label: 'Look', list: S.LOOKS, fmt: v => v },
];
const MODE_NOTE = { P: 'Program', A: 'Aperture priority', S: 'Shutter priority', M: 'Manual' };
let active = null, dialIdx = -1, dialLock = false;
const ITEM = 64;

function setupUI() {
  setupInput();
  $('chips').innerHTML = CHIPS.map(c => `<button class="chip" id="chip-${c.k}" data-k="${c.k}"><small>${c.label}</small><b></b></button>`).join('');
  $('chips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) openDial(b.dataset.k); });
  const tr = $('dialTrack');
  tr.addEventListener('scroll', () => {
    if (dialLock || !active) return;
    const c = CHIPS.find(c => c.k === active); if (c.auto?.()) return;
    const i = clamp(Math.round(tr.scrollLeft / ITEM), 0, c.list.length - 1);
    if (i !== dialIdx) { dialIdx = i; cam[c.k] = c.list[i]; markDial(); refreshChips(); }
  }, { passive: true });
  tr.addEventListener('click', e => { const d = e.target.closest('.dv'); if (d) tr.scrollTo({ left: +d.dataset.i * ITEM, behavior: 'smooth' }); });
  tr.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); tr.scrollLeft += e.deltaY; } }, { passive: false });
  $('shutter').addEventListener('pointerdown', e => { e.preventDefault(); audio(); capture(); });
  // zoom ring
  const z = $('zoom');
  const ticks = [11, 16, 24, 35, 50, 85, 135, 200];
  $('zoomTicks').insertAdjacentHTML('beforeend', ticks.map(f => `<span style="bottom:${f2t(f) * 100}%">${f}</span>`).join(''));
  let zid = null;
  const zset = e => { const r = $('zoomTicks').getBoundingClientRect(); setFocal(t2f(clamp((r.bottom - e.clientY) / r.height, 0, 1))); };
  z.addEventListener('pointerdown', e => { zid = e.pointerId; z.setPointerCapture(zid); zset(e); });
  z.addEventListener('pointermove', e => { if (e.pointerId === zid) zset(e); });
  z.addEventListener('pointerup', () => zid = null); z.addEventListener('pointercancel', () => zid = null);
  // menu
  $('menuBtn').addEventListener('click', () => openSheet('menu'));
  $('times').innerHTML = Object.entries(TIMES).map(([k, t]) => `<button class="opt" data-t="${k}">${t.label}</button>`).join('');
  $('times').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; tod = b.dataset.t; world.setTime(tod); placeName = ''; markMenu(); });
  $('places').innerHTML = Object.keys(PLACES).map(k => `<button class="opt" data-p="${k}">${k}</button>`).join('');
  $('places').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; Object.assign(player, PLACES[b.dataset.p], { pitch: .02 }); closeSheets(); });
  $('optIbis').addEventListener('change', e => cam.ibis = e.target.checked);
  $('optGrid').addEventListener('change', e => cam.grid = e.target.checked);
  $('weathers').addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (!b) return; weather = b.dataset.w; world.setWeather(weather); placeName = ''; markMenu(); });
  $('optTilt').addEventListener('click', toggleTilt);
  $('sizeBtn').addEventListener('click', toggleSize);
  renderAssign();
  $('optReset').addEventListener('click', () => { Object.assign(cam, { mode: 'A', ap: 2.8, sh: 1 / 250, iso: 'AUTO', comp: 0, focus: 'AF', wb: 'AWB', look: 'Standard' }); focus.afPt = [.5, .5]; refreshChips(); closeSheets(); });
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeSheets));
  // gallery
  $('galBtn').addEventListener('click', () => { openSheet('gallery'); renderGallery(); });
  $('grid').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) openViewer(+b.dataset.i); });
  $('vPrev').addEventListener('click', () => openViewer(vIdx - 1));
  $('vNext').addEventListener('click', () => openViewer(vIdx + 1));
  $('vClose').addEventListener('click', () => { $('viewer').hidden = true; });
  $('vSave').addEventListener('click', savePhoto);
  $('vDel').addEventListener('click', () => { $('confirm').hidden = false; });
  $('cNo').addEventListener('click', () => { $('confirm').hidden = true; });
  $('cYes').addEventListener('click', deletePhoto);
  addEventListener('keydown', e => { if ($('viewer').hidden) return; if (e.code === 'ArrowLeft') openViewer(vIdx - 1); if (e.code === 'ArrowRight') openViewer(vIdx + 1); });
  // intro
  $('startBtn').addEventListener('click', () => { audio(); $('intro').hidden = true; started = true; hot?.snapshot?.(() => snap()); });
  $('helpBtn').addEventListener('click', () => { closeSheets(); $('intro').hidden = false; $('startBtn').textContent = 'Back to the street'; });
  $('ctrlHint').textContent = isTouch
    ? 'Left thumb: walk. Drag anywhere else to look; pinch or use the zoom ring to change focal length. Tap the camera screen to focus there. Tap a setting along the bottom, then scroll its dial.'
    : 'WASD to walk, Shift to hurry. Drag to look, scroll to zoom. Click the camera screen to focus there. Space takes a photo. Click a setting along the bottom, then scroll its dial.';
  refreshChips(); markMenu();
  downloadsNs();
}
const LOGF = [Math.log(11), Math.log(200)];
const f2t = f => (Math.log(f) - LOGF[0]) / (LOGF[1] - LOGF[0]);
const t2f = t => Math.exp(LOGF[0] + t * (LOGF[1] - LOGF[0]));

function refreshChips() {
  for (const c of CHIPS) {
    const b = $('chip-' + c.k); if (!b) continue;
    const auto = c.auto?.();
    b.querySelector('b').textContent = c.live ? c.live() : c.fmt(cam[c.k]);
    b.classList.toggle('auto', !!auto || (c.k === 'iso' && cam.iso === 'AUTO'));
    b.classList.toggle('on', active === c.k);
  }
  $('zoomVal').textContent = S.fmtFocal(cam.focal);
  $('zoomBar').style.bottom = f2t(cam.focal) * 100 + '%';
  if (active) { const c = CHIPS.find(c => c.k === active); $('dialNote').textContent = dialNote(c); }
}
function dialNote(c) {
  if (c.auto?.()) return `${MODE_NOTE[cam.mode]}: the camera sets this. Pick M under Mode to set it yourself.`;
  if (c.k === 'mode') return MODE_NOTE[cam.mode] + (cam.mode === 'M' ? ': you set shutter and aperture' : '');
  if (c.k === 'comp' && cam.mode === 'M' && cam.iso !== 'AUTO') return 'Exposure ± works in P, A, S or with Auto ISO';
  if (c.k === 'focus') return cam.focus === 'AF' ? 'Autofocus: tap the screen to move the point' : 'Manual focus distance';
  return c.label;
}
function openDial(k) {
  if (active === k) { closeDial(); return; }
  active = k; const c = CHIPS.find(c => c.k === k);
  const tr = $('dialTrack');
  tr.innerHTML = c.list.map((v, i) => `<button class="dv" data-i="${i}">${c.fmt(v)}</button>`).join('');
  let i = c.list.indexOf(cam[k]);
  if (i < 0) { const v = k === 'sh' ? ex.sh : k === 'ap' ? ex.ap : cam[k]; i = S.nearest(c.list, v); }
  if (c.auto?.()) i = S.nearest(c.list, k === 'sh' ? ex.sh : ex.ap);
  dialIdx = i;
  $('dial').hidden = false; $('dial').classList.toggle('locked', !!c.auto?.());
  dialLock = true; tr.scrollLeft = i * ITEM; requestAnimationFrame(() => { tr.scrollLeft = i * ITEM; dialLock = false; });
  markDial(); refreshChips();
}
function markDial() { document.querySelectorAll('#dialTrack .dv').forEach((d, j) => d.classList.toggle('sel', j === dialIdx)); }
function closeDial() { active = null; $('dial').hidden = true; refreshChips(); }

function openSheet(id) { closeDial(); $(id).hidden = false; if (id === 'menu') markMenu(); }
function closeSheets() { for (const id of ['menu', 'gallery', 'viewer', 'confirm']) $(id).hidden = true; }
const anySheet = () => ['menu', 'gallery', 'viewer', 'intro'].some(id => !$(id).hidden);
function toggleSize() { bigScreen = !bigScreen; resize(); $('sizeBtn').setAttribute('aria-pressed', bigScreen); }
function markMenu() {
  document.querySelectorAll('#times [data-t]').forEach(b => b.classList.toggle('sel', b.dataset.t === tod));
  document.querySelectorAll('#weathers [data-w]').forEach(b => b.classList.toggle('sel', b.dataset.w === weather));
  $('optTilt').textContent = tilt.on ? 'Turn off tilt aiming' : 'Aim by tilting your phone';
  $('optTilt').classList.toggle('sel', tilt.on);
  $('optIbis').checked = cam.ibis; $('optGrid').checked = cam.grid;
}
let toastT = 0;
function toast(s) { const t = $('toast'); t.textContent = s; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }

function renderGallery() {
  $('grid').innerHTML = photos.length
    ? photos.map((p, i) => `<button class="ph" data-i="${i}"><img src="${p.url}" alt="Photo ${photos.length - i}" loading="lazy"></button>`).join('')
    : '<p class="empty">No photos yet. Frame something on the camera screen and press the round shutter button.</p>';
  $('galTitle').textContent = photos.length + (photos.length === 1 ? ' photo' : ' photos');
}
let vIdx = 0;
function openViewer(i) {
  if (!photos.length) return;
  vIdx = (i + photos.length) % photos.length;
  const p = photos[vIdx], m = p.meta;
  $('vImg').src = p.url;
  $('vMeta').textContent = `${m.focal}mm · f/${m.ap} · ${m.sh} · ISO ${m.iso} · ${m.look}`;
  $('vWhere').textContent = `${m.place}, ${m.time} · ${new Date(m.date).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`;
  $('viewer').hidden = false; $('vMsg').textContent = '';
}
let dl = null;
async function downloadsNs() { try { dl = await window.claude?.use?.('downloads'); } catch (e) { dl = null; } }
async function savePhoto() {
  const p = photos[vIdx]; if (!p) return;
  const name = `streetframe-${new Date(p.meta.date).toISOString().slice(0, 19).replace(/[T:]/g, '-')}.jpg`;
  if (!dl) await Promise.race([downloadsNs(), new Promise(r => setTimeout(r, 2500))]);
  if (!dl) { $('vMsg').textContent = 'Saving files is not available here. On a phone, press and hold the photo to save it.'; return; }
  try { await dl.save({ filename: name, data: p.blob }); $('vMsg').textContent = 'Saved.'; }
  catch (e) { $('vMsg').textContent = e?.code === 'declined' ? 'Not saved.' : 'Could not save here. Press and hold the photo to save it instead.'; }
}
async function deletePhoto() {
  $('confirm').hidden = true;
  const p = photos[vIdx]; if (!p) return;
  photos.splice(vIdx, 1); URL.revokeObjectURL(p.url);
  try { await idb.del(p.id); } catch (e) { }
  updateGalleryButton(); renderGallery();
  if (photos.length) openViewer(vIdx); else $('viewer').hidden = true;
}
