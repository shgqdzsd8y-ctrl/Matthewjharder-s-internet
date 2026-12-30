// gfx.js — the look: a low-resolution PS1-style scene pass (vertex snapping, affine
// texture warp, per-vertex light and fog) followed by a 15-bit dither + VHS tape pass.
import * as THREE from './vendor/three.module.min.js';

// All colour math stays in display space, like the hardware this imitates.
THREE.ColorManagement.enabled = false;

export const REDUCED_MOTION =
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Long edge of the internal frame, in pixels. */
const LONG_EDGE = 512;

// Uniforms shared by every world material.
export const G = {
  uRes: { value: new THREE.Vector2(512, 288) },
  uJitter: { value: 1.0 },
  uFogColor: { value: new THREE.Color(0, 0, 0) },
  uFogNear: { value: 2.0 },
  uFogFar: { value: 15.0 },
  uFlash: { value: 1.0 },
  uFlashCol: { value: new THREE.Color(1.0, 0.92, 0.78) },
  uTime: { value: 0 },
};

const VERT = /* glsl */ `
uniform vec2 uRes;
uniform float uJitter;
uniform float uFogNear;
uniform float uFogFar;
uniform float uFlash;
uniform vec3 uFlashCol;
uniform float uLight;
attribute vec3 aCol;
attribute float aEmit;
varying vec3 vCol;
varying vec3 vUvA;
varying vec2 vUvP;
varying float vFog;
void main() {
  vec4 local = vec4(position, 1.0);
  vec3 base = aCol;
#ifdef USE_INSTANCING
  local = instanceMatrix * local;          // one of many copies (the geese)
#endif
#ifdef USE_INSTANCING_COLOR
  base *= instanceColor;                   // ...each lit by where it is standing
#endif
  vec4 mv = modelViewMatrix * local;
  vec4 p = projectionMatrix * mv;
  // snap to the low-res pixel grid: the PS1 had no sub-pixel precision
  if (p.w > 0.0 && uJitter > 0.0) {
    vec2 g = uRes * 0.5 / uJitter;
    p.xy = floor(p.xy / p.w * g + 0.5) / g * p.w;
  }
  gl_Position = p;
  float w = max(p.w, 0.001);
  vUvA = vec3(uv * w, w);   // divided back in the fragment stage = affine mapping
  vUvP = uv;
  float dist = length(mv.xyz);
  vec3 dir = mv.xyz / max(dist, 0.0001);
  float cone = smoothstep(0.78, 0.96, -dir.z);
  float att = 1.0 / (1.0 + 0.03 * dist * dist);
  vec3 lit = base * uLight + uFlashCol * (uFlash * cone * att * 1.5);
  vCol = mix(lit, aCol, aEmit);
  float fog = clamp((dist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
  vFog = fog * mix(1.0, 0.5, aEmit);
}`;

const FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec3 uFogColor;
uniform float uAffine;
uniform vec3 uTint;
varying vec3 vCol;
varying vec3 vUvA;
varying vec2 vUvP;
varying float vFog;
void main() {
  vec2 uv = mix(vUvP, vUvA.xy / vUvA.z, uAffine);
  vec4 t = texture2D(map, uv);
  if (t.a < 0.5) discard;
  vec3 c = t.rgb * vCol * uTint;
  c = mix(c, uFogColor, vFog);
  gl_FragColor = vec4(c, 1.0);
}`;

/**
 * World material. `light` is a shared { value } so a whole zone can flicker together.
 * affine: 0 = perspective-correct (text stays readable), 1 = full PS1 warp.
 */
export function psxMaterial(map, { light = { value: 1 }, affine = 0.6, doubleSide = false, tint = 0xffffff } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...G,
      map: { value: map },
      uLight: light,
      uAffine: { value: REDUCED_MOTION ? 0 : affine },
      uTint: { value: new THREE.Color(tint) },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });
}

const POST_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const POST_FRAG = /* glsl */ `
uniform sampler2D tScene;
uniform vec2 uRes;
uniform float uTime;
uniform float uGlitch;
uniform float uStatic;
uniform float uFade;
uniform float uVhs;
uniform float uInvert;
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }

// one low-res pixel, ordered-dithered down to 5 bits a channel
vec3 scene(vec2 uv) {
  vec2 px = floor(clamp(uv, 0.0, 0.9999) * uRes);
  vec3 c = texture2D(tScene, (px + 0.5) / uRes).rgb;
  float d = bayer4(px) - 0.5;
  return floor(c * 31.0 + d + 0.5) / 31.0;
}

void main() {
  vec2 uv = vUv;
  float t = uTime;
  float line = floor(uv.y * uRes.y);
  float frame = floor(t * 30.0);

  // per-scanline timebase wobble
  float j = (hash(vec2(line, frame)) - 0.5) * (0.0016 + 0.03 * uGlitch) * uVhs;
  // a tracking band that crawls up the picture
  float band = fract(uv.y + t * 0.045);
  float bandMask = smoothstep(0.0, 0.015, band) * (1.0 - smoothstep(0.015, 0.05, band));
  j += bandMask * (hash(vec2(line, frame + 3.0)) - 0.5) * 0.02 * (0.35 + 2.0 * uGlitch) * uVhs;
  // head-switching tear along the bottom edge
  float hs = smoothstep(0.03, 0.0, uv.y);
  j += hs * (0.015 + 0.04 * hash(vec2(line, frame))) * uVhs;
  // block tearing during glitches
  float by = floor(uv.y * 14.0);
  float br = hash(vec2(by, floor(t * 16.0)));
  j += step(br, uGlitch * 0.6) * (hash(vec2(by, 7.3 + floor(t * 16.0))) - 0.5) * 0.3 * uGlitch;
  uv.x += j;

  float ca = (0.0016 + 0.014 * uGlitch) * uVhs;
  vec3 c;
  c.r = scene(uv + vec2(ca, 0.0)).r;
  c.g = scene(uv).g;
  c.b = scene(uv - vec2(ca, 0.0)).b;
  // chroma lags behind luma on tape
  vec3 lag = scene(uv - vec2(2.5 / uRes.x, 0.0));
  float y0 = dot(c, vec3(0.299, 0.587, 0.114));
  float y1 = dot(lag, vec3(0.299, 0.587, 0.114));
  c = mix(c, lag - y1 + y0, 0.45 * uVhs);

  c = mix(c, 1.0 - c, uInvert);

  // tape grain and dropouts
  float n = hash(floor(uv * uRes * 2.0) + fract(t) * vec2(37.0, 91.0));
  c += (n - 0.5) * (0.075 + 0.3 * uGlitch) * uVhs;
  float drop = step(0.9988 - 0.012 * uGlitch, hash(vec2(floor(uv.x * uRes.x / 10.0), line + frame * 13.0)));
  c += drop * 0.4 * uVhs;

  // dead channel
  float sn = hash(floor(uv * uRes) + frame * vec2(3.1, 7.7));
  vec3 st = vec3(sn * (0.5 + 0.5 * hash(vec2(line * 0.37, frame))));
  c = mix(c, st, uStatic);

  // scanlines + head-switch noise + vignette
  c *= mix(1.0, 0.86 + 0.14 * sin(uv.y * uRes.y * 6.28318), uVhs);
  c = mix(c, vec3(n), hs * 0.55 * uVhs);
  vec2 v = vUv - 0.5;
  c *= 1.0 - dot(v, v) * 0.95;

  // tape tone: slightly washed out, lifted cold blacks
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 0.86);
  c = c * 0.97 + vec3(0.010, 0.012, 0.018) * uVhs;

  gl_FragColor = vec4(c * uFade, 1.0);
}`;

export class Gfx {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(1);
    this.renderer.autoClear = true;
    this.target = new THREE.WebGLRenderTarget(512, 288, {
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true,
    });
    this.post = {
      tScene: { value: this.target.texture },
      uRes: G.uRes,
      uTime: G.uTime,
      uGlitch: { value: 0 },
      uStatic: { value: 0 },
      uFade: { value: 0 },
      uVhs: { value: REDUCED_MOTION ? 0.45 : 1 },
      uInvert: { value: 0 },
    };
    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: this.post, vertexShader: POST_VERT, fragmentShader: POST_FRAG, depthTest: false, depthWrite: false,
      }),
    );
    quad.frustumCulled = false;
    this.postScene.add(quad);
    this.aspect = 16 / 9;
  }

  /** Match the canvas to its CSS box. Returns true when the size changed. */
  resize() {
    const cw = Math.max(2, this.canvas.clientWidth);
    const ch = Math.max(2, this.canvas.clientHeight);
    // The tape pass does not need native resolution; cap the backing store for phones.
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const maxPixels = 1.6e6;
    if (cw * ch * dpr * dpr > maxPixels) dpr = Math.sqrt(maxPixels / (cw * ch));
    const bw = Math.round(cw * dpr);
    const bh = Math.round(ch * dpr);
    if (bw === this.bw && bh === this.bh) return false;
    this.bw = bw; this.bh = bh;
    this.renderer.setSize(bw, bh, false);
    const s = LONG_EDGE / Math.max(cw, ch);
    const lw = Math.max(64, Math.round(cw * s));
    const lh = Math.max(64, Math.round(ch * s));
    this.target.setSize(lw, lh);
    G.uRes.value.set(lw, lh);
    this.aspect = cw / ch;
    return true;
  }

  render(scene, camera) {
    const r = this.renderer;
    r.setRenderTarget(this.target);
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.postScene, this.postCam);
  }
}
