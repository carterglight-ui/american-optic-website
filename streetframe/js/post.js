// Full-screen passes: lens (depth of field + exposure + colour), blur, eye.
import * as THREE from 'three';

const VERT = `varying vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }`;
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

export class Pass {
  constructor(frag, uniforms, opts = {}) {
    this.uniforms = uniforms;
    this.mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false, ...opts });
    this.mesh = new THREE.Mesh(tri, this.mat); this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.mesh);
  }
  render(r, target) { r.setRenderTarget(target); r.render(this.scene, cam); }
}

const COMMON = `
vec3 aces(vec3 x){ const float a=2.51,b=.03,c=2.43,d=.59,e=.14; return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.,1.); }
vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(max(c,0.),vec3(1./2.4))-.055, step(.0031308,c)); }
vec3 toLin(vec3 c){ return mix(c/12.92, pow((max(c,0.)+.055)/1.055, vec3(2.4)), step(.04045,c)); }
float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
`;

// colour + linear depth into one half-float texture
export const cocPass = () => new Pass(`
uniform sampler2D tColor; uniform sampler2D tDepth; uniform float uNear, uFar; varying vec2 vUv;
void main(){
  float d = texture2D(tDepth, vUv).x; float z = d*2.-1.;
  float lin = 2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear));
  vec3 c = texture2D(tColor, vUv).rgb; if (any(isnan(c)) || any(isinf(c))) c = vec3(0.);
  gl_FragColor = vec4(min(c, vec3(200.)), lin);
}`, { tColor: { value: null }, tDepth: { value: null }, uNear: { value: .1 }, uFar: { value: 800 } });

// Thin-lens depth of field (single pass gather), exposure, white balance,
// tone curve, looks, vignette and sensor noise.
export const lensPass = () => new Pass(COMMON + `
uniform sampler2D tCD; uniform vec2 uTexel;
uniform float uFocus, uFl, uN, uCocPx, uMaxBlur, uRadScale;
uniform float uExposure; uniform vec3 uWB; uniform int uLook; uniform float uGrain, uTime, uVig, uDim;
varying vec2 vUv;
float blurSize(float S){
  float c = (uFl*uFl/uN) * abs(S-uFocus) / (S*max(uFocus-uFl,1e-4));
  return min(c*uCocPx, uMaxBlur);
}
void main(){
  vec4 cd = texture2D(tCD, vUv);
  float cs = blurSize(cd.a);
  vec3 col = cd.rgb; float tot = 1.;
  float radius = uRadScale, ang = 0.;
  for(int i=0;i<900;i++){
    if(radius >= uMaxBlur) break;
    vec2 tc = vUv + vec2(cos(ang), sin(ang)) * uTexel * radius;
    vec4 s = texture2D(tCD, tc);
    float ss = blurSize(s.a);
    if(s.a > cd.a) ss = clamp(ss, 0., cs*2.);
    float m = smoothstep(radius-.5, radius+.5, ss);
    col += mix(col/tot, s.rgb, m);
    tot += 1.; radius += uRadScale/radius; ang += 2.39996323;
  }
  col /= tot;
  col *= uExposure * uWB;
  vec3 c = aces(col);
  float l = dot(c, vec3(.2126,.7152,.0722));
  if(uLook==1){ c = mix(vec3(l), c, 1.32); c = mix(c, c*c*(3.-2.*c), .35); }
  else if(uLook==2){ float m = dot(col, vec3(.3,.6,.1)); m = dot(aces(vec3(m)), vec3(1./3.)); c = vec3(smoothstep(-.04, 1.02, m)); }
  else if(uLook==3){ c = mix(vec3(l), c, .72); c = c*.9+.045; c += vec3(.015,0.,-.01)*l + vec3(-.01,.0,.025)*(1.-l); }
  else if(uLook==4){ c = mix(vec3(l), c, .92); c = c*vec3(1.05,1.,.88)*.93 + vec3(.04,.032,.045); c = mix(c, c*c*(3.-2.*c), .2); }
  c = clamp(c, 0., 1.);
  vec2 dv = (vUv-.5)*vec2(1.5,1.);
  c *= 1. - uVig*dot(dv,dv)*1.3;
  vec3 s = toSRGB(c);
  float n = hash(vUv*1733.+uTime*61.)-.5;
  vec3 ch = vec3(hash(vUv*977.+uTime*13.), hash(vUv*631.+uTime*29.), hash(vUv*1213.+uTime*7.))-.5;
  float amt = uGrain * (1.15 - s.g*.6);
  s += (n*.85 + (uLook==2 ? vec3(0.) : ch*.55)) * amt;
  s *= uDim;
  gl_FragColor = vec4(toLin(clamp(s,0.,1.)), 1.);
}`, {
  tCD: { value: null }, uTexel: { value: new THREE.Vector2() }, uFocus: { value: 5 }, uFl: { value: .05 }, uN: { value: 2.8 },
  uCocPx: { value: 1 }, uMaxBlur: { value: 10 }, uRadScale: { value: 1 }, uExposure: { value: 1 }, uWB: { value: new THREE.Vector3(1, 1, 1) },
  uLook: { value: 0 }, uGrain: { value: .01 }, uTime: { value: 0 }, uVig: { value: .3 }, uDim: { value: 1 },
});

// separable gaussian (5 taps, linear sampling)
export const blurPass = () => new Pass(`
uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
vec3 T(vec2 uv){ vec3 c = texture2D(tSrc, uv).rgb; return (any(isnan(c)) || any(isinf(c))) ? vec3(0.) : min(c, vec3(60.)); }
void main(){
  vec3 c = T(vUv)*.227027;
  c += (T(vUv+uDir*1.3846) + T(vUv-uDir*1.3846))*.3162162;
  c += (T(vUv+uDir*3.2308) + T(vUv-uDir*3.2308))*.0702703;
  gl_FragColor = vec4(c,1.);
}`, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });

// the out-of-focus world seen by the eye
export const eyePass = () => new Pass(COMMON + `
uniform sampler2D tSrc; uniform float uExposure, uTime; uniform vec2 uRes; varying vec2 vUv;
void main(){
  vec3 c = aces(texture2D(tSrc, vUv).rgb*uExposure);
  vec2 d = (vUv-.5)*vec2(uRes.x/uRes.y,1.);
  c *= 1.-.22*dot(d,d);
  vec3 s = toSRGB(c) + (hash(vUv*uRes+uTime)-.5)/255.;
  gl_FragColor = vec4(s,1.);
}`, { tSrc: { value: null }, uExposure: { value: 1 }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } });

// accumulate sub-frames for long exposures
export const accumPass = () => new Pass(`
uniform sampler2D tSrc; uniform float uW; varying vec2 vUv;
void main(){ gl_FragColor = vec4(texture2D(tSrc, vUv).rgb*uW, 1.); }`,
  { tSrc: { value: null }, uW: { value: 1 } },
  { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });

// light meter: log-average luminance of the sensor image in an 8x6 grid
export const meterPass = () => new Pass(`
uniform sampler2D tCD; varying vec2 vUv;
void main(){
  vec2 cells = vec2(8., 6.), o = floor(vUv * cells) / cells;
  float acc = 0.;
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
    vec3 c = texture2D(tCD, o + (vec2(float(i), float(j)) + .5) / (4. * cells)).rgb;
    acc += log2(max(dot(c, vec3(.2126, .7152, .0722)), 1e-5));
  }
  gl_FragColor = vec4(clamp((acc / 16. + 17.) / 24., 0., 1.), 0., 0., 1.);
}`, { tCD: { value: null } });
