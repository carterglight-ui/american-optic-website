// Camera values, exposure maths and formatting.
export const MODES = ['P', 'A', 'S', 'M'];
export const APS = [1.4, 1.6, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22];
export const SHS = [1 / 8000, 1 / 6400, 1 / 5000, 1 / 4000, 1 / 3200, 1 / 2500, 1 / 2000, 1 / 1600, 1 / 1250, 1 / 1000, 1 / 800, 1 / 640, 1 / 500, 1 / 400,
  1 / 320, 1 / 250, 1 / 200, 1 / 160, 1 / 125, 1 / 100, 1 / 80, 1 / 60, 1 / 50, 1 / 40, 1 / 30, 1 / 25, 1 / 20, 1 / 15, 1 / 13, 1 / 10, 1 / 8, 1 / 6, 1 / 5,
  1 / 4, .3, .4, .5, .6, .8, 1, 1.3, 1.6, 2];
export const ISOS = ['AUTO', 100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12800, 16000, 20000, 25600, 51200];
export const COMPS = Array.from({ length: 19 }, (_, k) => Math.round((k - 9) / 3 * 100) / 100);
export const FOCALS = [11, 14, 16, 18, 20, 24, 28, 35, 40, 50, 58, 70, 85, 105, 135, 150, 200];
export const FOCUS = ['AF', .3, .5, .7, 1, 1.5, 2, 3, 4, 5, 7, 10, 15, 20, 30, 50, 1000];
export const WBS = ['AWB', 'Daylight', 'Cloudy', 'Shade', 'Tungsten', 'Fluoro'];
export const WBK = { Daylight: 5500, Cloudy: 6500, Shade: 7500, Tungsten: 3200, Fluoro: 4000 };
export const LOOKS = ['Standard', 'Vivid', 'Mono', 'Classic', 'Film'];

export const fmtSh = t => t >= .3 ? (t >= 1 ? t + '"' : t.toFixed(1) + '"') : '1/' + Math.round(1 / t);
export const fmtAp = n => 'f/' + n;
export const fmtIso = v => v === 'AUTO' ? 'Auto' : String(v);
export const fmtComp = c => (c > 0 ? '+' : c < 0 ? '−' : '±') + Math.abs(c).toFixed(1);
export const fmtFocus = v => v === 'AF' ? 'AF' : v >= 1000 ? '∞' : v < 1 ? (v * 100) + 'cm' : v + 'm';
export const fmtFocal = f => Math.round(f) + 'mm';

export const nearest = (list, v) => {
  let bi = 0, bd = Infinity;
  list.forEach((x, i) => { if (typeof x !== 'number') return; const d = Math.abs(Math.log(x / v)); if (d < bd) { bd = d; bi = i; } });
  return bi;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ev = (N, t, I) => Math.log2(N * N / t) - Math.log2(I / 100);
const ISON = ISOS.filter(x => x !== 'AUTO');

// Returns the settings actually used, and the exposure multiplier vs. a correct exposure.
export function solve(S, sceneEV) {
  const target = sceneEV - S.comp;
  let N = S.ap, t = S.sh, I = S.iso === 'AUTO' ? 100 : S.iso;
  const auto = S.iso === 'AUTO';
  const minSh = 1 / Math.max(60, S.focal * 1.25);
  const snapT = v => SHS[nearest(SHS, clamp(v, SHS[0], SHS.at(-1)))];
  const snapN = v => APS[nearest(APS, clamp(v, 1.4, 22))];
  const snapI = v => ISON[nearest(ISON, clamp(v, 100, 51200))];
  if (S.mode === 'P') {
    const ev100 = target;
    N = snapN(Math.pow(2, clamp((ev100 - 4) / 2, 1, 8.9) / 2));
    t = snapT(N * N / Math.pow(2, ev100 + Math.log2(I / 100)));
    if (auto && t > minSh) { I = snapI(100 * t / minSh); t = snapT(N * N / Math.pow(2, ev100 + Math.log2(I / 100))); }
  } else if (S.mode === 'A') {
    t = snapT(N * N / Math.pow(2, target + Math.log2(I / 100)));
    if (auto && t > minSh) { I = snapI(100 * (N * N / Math.pow(2, target)) / minSh); t = snapT(N * N / Math.pow(2, target + Math.log2(I / 100))); }
  } else if (S.mode === 'S') {
    N = snapN(Math.sqrt(t * Math.pow(2, target + Math.log2(I / 100))));
    if (auto && Math.sqrt(t * Math.pow(2, target)) < 1.4) {
      I = snapI(100 * 1.96 / (t * Math.pow(2, target)));
      N = snapN(Math.sqrt(t * Math.pow(2, target + Math.log2(I / 100))));
    }
  } else if (auto) {
    I = snapI(100 * Math.pow(2, ev(N, t, 100) - target));
  }
  const camEV = ev(N, t, I);
  const offset = sceneEV - camEV; // + means brighter than the meter wants
  return { ap: N, sh: t, iso: I, offset, mul: Math.pow(2, offset) };
}

// approximate black body colour (Tanner Helland), returns [r,g,b] 0..1
export function kelvin(k) {
  const t = k / 100; let r, g, b;
  if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.12; b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; }
  else { r = 329.7 * Math.pow(t - 60, -.1332); g = 288.12 * Math.pow(t - 60, -.0755); b = 255; }
  return [r, g, b].map(v => clamp(v, 0, 255) / 255);
}
// rendered image is "as seen at 5500K"; a camera set to K divides by that illuminant
export function wbGains(setting, sceneK) {
  const k = setting === 'AWB' ? 5500 + (sceneK - 5500) * .6 : WBK[setting];
  const ref = kelvin(5500), c = kelvin(k);
  const g = ref.map((v, i) => v / c[i]);
  const l = g[0] * .2126 + g[1] * .7152 + g[2] * .0722;
  return g.map(v => v / l);
}
