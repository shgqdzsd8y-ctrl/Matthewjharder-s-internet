// textures.js — every surface is drawn at runtime on a small canvas: no texture files.
import * as THREE from './vendor/three.module.min.js';
import { readable } from './net.js';
import { SECTIONS } from './data.js';

export const UI_FONT = 'Tahoma, "Segoe UI", "MS Sans Serif", Arial, sans-serif';
export const MONO_FONT = '"Courier New", Courier, monospace';
export const VHS_FONT = 'VT323, "Courier New", monospace';
export const LINK_BLUE = '#3b5bff';
export const LINK_VISITED = '#a04bd8';

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function toTexture(c, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  return t;
}

/** Per-pixel noise over a base colour. `amt` is the +/- brightness range (0-255). */
function noise(ctx, w, h, r, base, amt, blotch = 0) {
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let n = (r() - 0.5) * 2 * amt;
      if (blotch) n += Math.sin(x * 0.21 + Math.sin(y * 0.13) * 2) * Math.cos(y * 0.17 + x * 0.05) * blotch;
      d[i] = Math.max(0, Math.min(255, base[0] + n));
      d[i + 1] = Math.max(0, Math.min(255, base[1] + n));
      d[i + 2] = Math.max(0, Math.min(255, base[2] + n));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function make(w, h, seed, draw) {
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  draw(ctx, rng(seed), w, h);
  return toTexture(c);
}

const GEN = {
  concrete: () => make(64, 64, 11, (g, r, w, h) => {
    noise(g, w, h, r, [112, 112, 108], 16, 10);
    g.globalAlpha = 0.25; g.fillStyle = '#2a2a26';
    for (let i = 0; i < 5; i++) g.fillRect(r() * w, 0, 1 + r() * 2, h * (0.3 + r() * 0.7));
    g.globalAlpha = 1;
  }),
  plaster: () => make(64, 64, 23, (g, r, w, h) => {
    noise(g, w, h, r, [150, 142, 120], 10, 8);
    g.globalAlpha = 0.18; g.fillStyle = '#3b2f1c';
    for (let i = 0; i < 7; i++) g.fillRect(r() * w, h * r() * 0.4, 1, h);
    g.globalAlpha = 0.5; g.fillStyle = '#4a4236'; g.fillRect(0, h - 7, w, 7);
    g.fillStyle = '#2b261f'; g.fillRect(0, h - 8, w, 1);
    g.globalAlpha = 1;
  }),
  wallpaper: () => make(64, 64, 31, (g, r, w, h) => {
    noise(g, w, h, r, [96, 84, 62], 7, 5);
    g.fillStyle = 'rgba(40,30,18,0.35)';
    for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 2, h);
    g.fillStyle = 'rgba(170,150,100,0.18)';
    for (let x = 8; x < w; x += 16) for (let y = 4; y < h; y += 16) { g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); }
  }),
  brick: () => make(64, 64, 41, (g, r, w, h) => {
    noise(g, w, h, r, [70, 66, 62], 8);
    for (let y = 0; y < h; y += 8) {
      const off = (y / 8) % 2 ? 8 : 0;
      for (let x = -8; x < w; x += 16) {
        const v = 90 + r() * 40;
        g.fillStyle = `rgb(${v | 0},${(v * 0.42) | 0},${(v * 0.34) | 0})`;
        g.fillRect(x + off + 1, y + 1, 14, 6);
      }
    }
    g.globalAlpha = 0.2; noiseOverlay(g, r, w, h); g.globalAlpha = 1;
  }),
  tile: () => make(64, 64, 53, (g, r, w, h) => {
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      const dark = (x + y) % 2;
      g.fillStyle = dark ? '#2c2c2c' : '#5a5a56';
      g.fillRect(x * 32, y * 32, 32, 32);
    }
    g.globalAlpha = 0.35; noiseOverlay(g, r, w, h); g.globalAlpha = 1;
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(0, 0, w, 1); g.fillRect(0, 32, w, 1); g.fillRect(0, 0, 1, h); g.fillRect(32, 0, 1, h);
  }),
  carpet: () => make(64, 64, 61, (g, r, w, h) => {
    noise(g, w, h, r, [70, 34, 36], 16);
    g.fillStyle = 'rgba(20,8,10,0.3)';
    for (let i = 0; i < 60; i++) g.fillRect(r() * w, r() * h, 2, 1);
  }),
  carpetGrey: () => make(64, 64, 67, (g, r, w, h) => {
    noise(g, w, h, r, [72, 76, 84], 14);
    g.fillStyle = 'rgba(10,10,20,0.25)';
    for (let i = 0; i < 80; i++) g.fillRect(r() * w, r() * h, 1, 2);
  }),
  ceiling: () => make(64, 64, 71, (g, r, w, h) => {
    noise(g, w, h, r, [120, 118, 110], 9);
    g.fillStyle = '#3a3936'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i < 70; i++) g.fillRect(2 + r() * 60, 2 + r() * 60, 1, 1);
    g.fillStyle = 'rgba(70,50,20,0.25)';
    g.beginPath(); g.arc(44, 20, 9, 0, 7); g.fill();
  }),
  wood: () => make(64, 64, 83, (g, r, w, h) => {
    noise(g, w, h, r, [92, 62, 38], 8);
    for (let x = 0; x < w; x += 16) {
      g.fillStyle = 'rgba(30,18,8,0.55)'; g.fillRect(x, 0, 1, h);
      g.fillStyle = `rgba(${r() < 0.5 ? 0 : 60},30,10,0.12)`; g.fillRect(x + 1, 0, 15, h);
    }
    g.fillStyle = 'rgba(30,18,8,0.3)';
    for (let i = 0; i < 26; i++) g.fillRect(r() * w, r() * h, 1, 4 + r() * 10);
  }),
  metal: () => make(64, 64, 97, (g, r, w, h) => {
    noise(g, w, h, r, [84, 88, 92], 7);
    g.fillStyle = 'rgba(255,255,255,0.06)';
    for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
    g.fillStyle = '#2e3033'; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h);
    g.fillStyle = '#b0b4b8';
    [[4, 4], [60, 4], [4, 60], [60, 60]].forEach(([x, y]) => g.fillRect(x - 1, y - 1, 2, 2));
    g.fillStyle = 'rgba(110,60,20,0.3)';
    for (let i = 0; i < 5; i++) g.fillRect(r() * w, r() * h, 3 + r() * 6, 2 + r() * 8);
  }),
  rust: () => make(32, 32, 99, (g, r, w, h) => {
    noise(g, w, h, r, [96, 66, 42], 20, 12);
    g.fillStyle = 'rgba(30,16,8,0.45)';
    for (let i = 0; i < 14; i++) g.fillRect(r() * w, r() * h, 1 + r() * 2, 2 + r() * 7);
    g.fillStyle = 'rgba(190,150,105,0.35)';
    for (let i = 0; i < 6; i++) g.fillRect(r() * w, r() * h, 1, 2 + r() * 5);
  }),
  dark: () => make(32, 32, 101, (g, r, w, h) => { noise(g, w, h, r, [26, 26, 28], 6); }),
  black: () => make(8, 8, 103, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 8, 8); }),
  white: () => make(8, 8, 107, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 8, 8); }),
  // one white key of the toy piano from above: ivory gone yellow, a dark line down each side
  pianoKey: () => make(16, 16, 223, (g, r, w, h) => {
    noise(g, w, h, r, [222, 212, 184], 5);
    g.fillStyle = 'rgba(30,20,12,0.8)'; g.fillRect(0, 0, 1, h); g.fillRect(w - 1, 0, 1, h);
  }),
  beige: () => make(32, 32, 109, (g, r, w, h) => {
    noise(g, w, h, r, [176, 168, 140], 6);
    g.fillStyle = 'rgba(60,50,30,0.3)'; g.fillRect(0, h - 2, w, 2);
  }),
  curtain: () => make(64, 64, 113, (g, r, w, h) => {
    // heavy velvet: three deep folds per repeat
    for (let x = 0; x < w; x++) {
      const f = Math.sin((x / w) * Math.PI * 6);
      const v = 50 + f * 30 + Math.sin((x / w) * Math.PI * 14 + 1) * 7;
      g.fillStyle = `rgb(${(v * 1.0) | 0},${(v * 0.3) | 0},${(v * 0.34) | 0})`;
      g.fillRect(x, 0, 1, h);
    }
    g.globalAlpha = 0.05; noiseOverlay(g, r, w, h); g.globalAlpha = 1;
  }),
  hazard: () => make(64, 64, 127, (g, r, w, h) => {
    g.fillStyle = '#b89a18'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#161616';
    for (let i = -h; i < w; i += 16) {
      g.beginPath(); g.moveTo(i, h); g.lineTo(i + 8, h); g.lineTo(i + 8 + h, 0); g.lineTo(i + h, 0); g.fill();
    }
    g.globalAlpha = 0.4; noiseOverlay(g, r, w, h); g.globalAlpha = 1;
  }),
  track: () => make(64, 64, 131, (g, r, w, h) => {
    noise(g, w, h, r, [108, 44, 34], 14);
    g.fillStyle = 'rgba(225,225,215,0.75)'; g.fillRect(0, 0, 2, h); g.fillRect(31, 0, 2, h);
  }),
  door: () => make(64, 128, 137, (g, r, w, h) => {
    noise(g, w, h, r, [74, 52, 36], 7);
    g.strokeStyle = 'rgba(20,12,6,0.7)'; g.lineWidth = 2;
    g.strokeRect(8, 8, 48, 46); g.strokeRect(8, 62, 48, 58);
    g.strokeStyle = 'rgba(160,120,80,0.25)'; g.lineWidth = 1;
    g.strokeRect(10, 10, 44, 42); g.strokeRect(10, 64, 44, 54);
    g.fillStyle = '#b7a55a'; g.fillRect(52, 58, 6, 6);
    g.fillStyle = '#3d3520'; g.fillRect(54, 60, 2, 2);
    g.fillStyle = '#111'; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h); g.fillRect(w - 1, 0, 1, h);
  }),
  bars: () => {
    const c = canvas(32, 64); const g = c.getContext('2d');
    g.clearRect(0, 0, 32, 64);
    for (let x = 2; x < 32; x += 8) {
      g.fillStyle = '#4a3a2a'; g.fillRect(x, 0, 3, 64);
      g.fillStyle = '#8b7355'; g.fillRect(x, 0, 1, 64);
    }
    g.fillStyle = '#4a3a2a'; g.fillRect(0, 28, 32, 4);
    g.fillStyle = '#8b7355'; g.fillRect(0, 28, 32, 1);
    return toTexture(c);
  },
  mixer: () => make(128, 128, 149, (g, r, w, h) => {
    g.fillStyle = '#17181b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2c6fb0'; g.fillRect(74, 6, 44, 26);          // the little blue screen
    g.fillStyle = '#9fd0ff'; for (let i = 0; i < 7; i++) g.fillRect(78 + i * 5, 26 - r() * 14, 3, 2 + r() * 12);
    const cols = ['#3ad13a', '#e23b3b', '#e0c22e', '#3a7ee0', '#e8e8e8'];
    for (let x = 0; x < 16; x++) {
      const cx = 6 + x * 7.5;
      for (let y = 0; y < 5; y++) { g.fillStyle = cols[(x + y * 2) % 5]; g.fillRect(cx, 8 + y * 7, 3, 3); }
      g.fillStyle = '#07080a'; g.fillRect(cx + 1, 52, 1, 56);
      g.fillStyle = '#d8d8d8'; g.fillRect(cx - 1, 60 + r() * 38, 5, 6);
      g.fillStyle = '#f2efe4'; g.fillRect(cx - 2, 114, 7, 9);     // handwritten tape labels
      g.fillStyle = '#333'; g.fillRect(cx - 1, 117 + (x % 2), 4, 1);
    }
  }),
  tapes: () => make(64, 64, 151, (g, r, w, h) => {
    g.fillStyle = '#0c0c0c'; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 2; row++) {
      for (let x = 1; x < w; x += 7) {
        const v = 20 + r() * 26;
        g.fillStyle = `rgb(${v | 0},${v | 0},${(v + 4) | 0})`; g.fillRect(x, row * 32 + 2, 6, 28);
        g.fillStyle = r() < 0.7 ? '#d9d4c0' : (r() < 0.5 ? '#b33' : '#36a'); g.fillRect(x + 1, row * 32 + 6, 4, 14);
        g.fillStyle = '#444'; for (let k = 0; k < 4; k++) g.fillRect(x + 2, row * 32 + 8 + k * 3, 2, 1);
      }
      g.fillStyle = '#3a2a1a'; g.fillRect(0, row * 32 + 30, w, 2);
    }
  }),
  keys: () => make(64, 32, 157, (g, r, w, h) => {
    g.fillStyle = '#b0a88c'; g.fillRect(0, 0, w, h);
    for (let y = 3; y < h - 3; y += 5) for (let x = 3; x < w - 3; x += 5) {
      g.fillStyle = '#d6d0b8'; g.fillRect(x, y, 4, 4);
      g.fillStyle = '#857e68'; g.fillRect(x, y + 3, 4, 1);
    }
  }),
  deck: () => make(64, 64, 163, (g, r, w, h) => {
    noise(g, w, h, r, [52, 52, 56], 5);
    g.fillStyle = '#0d0d0f'; g.fillRect(6, 8, 52, 30);
    g.fillStyle = '#26262a'; g.beginPath(); g.arc(20, 23, 9, 0, 7); g.arc(44, 23, 9, 0, 7); g.fill();
    g.fillStyle = '#8a8a8a'; g.beginPath(); g.arc(20, 23, 3, 0, 7); g.arc(44, 23, 3, 0, 7); g.fill();
    for (let i = 0; i < 5; i++) { g.fillStyle = '#17171a'; g.fillRect(7 + i * 10.5, 46, 8, 10); g.fillStyle = '#6a6a70'; g.fillRect(7 + i * 10.5, 46, 8, 1); }
    g.fillStyle = '#c33'; g.fillRect(52, 42, 3, 2);
  }),
};

// Cut-out textures (transparent background).
Object.assign(GEN, {
  // the watcher: a tall dark shape with two pale eyes
  figure: () => {
    const c = canvas(32, 80); const g = c.getContext('2d');
    g.fillStyle = '#050506';
    g.beginPath(); g.ellipse(16, 9, 5, 7, 0, 0, 7); g.fill();                 // head
    g.fillRect(13, 14, 6, 5);                                                 // neck
    g.beginPath(); g.moveTo(6, 20); g.lineTo(26, 20); g.lineTo(23, 56); g.lineTo(9, 56); g.fill(); // torso
    g.fillRect(3, 20, 4, 40); g.fillRect(25, 20, 4, 40);                      // long arms
    g.fillRect(10, 54, 5, 26); g.fillRect(17, 54, 5, 26);                     // legs
    g.fillStyle = '#e8e4d0'; g.fillRect(13, 8, 2, 2); g.fillRect(18, 8, 2, 2); // eyes
    return toTexture(c, false);
  },
  // the same figure with a glass of water held out at arm's length (a wider picture: 48 x 80)
  figureWater: () => {
    const c = canvas(48, 80); const g = c.getContext('2d');
    g.fillStyle = g.strokeStyle = '#050506';
    g.beginPath(); g.ellipse(24, 9, 5, 7, 0, 0, 7); g.fill();                 // head
    g.fillRect(21, 14, 6, 5);                                                 // neck
    g.beginPath(); g.moveTo(14, 20); g.lineTo(34, 20); g.lineTo(31, 56); g.lineTo(17, 56); g.fill(); // torso
    g.fillRect(11, 20, 4, 40);                                                // one long arm, hanging
    g.fillRect(18, 54, 5, 26); g.fillRect(25, 54, 5, 26);                     // legs
    g.lineWidth = 3.6; g.lineJoin = g.lineCap = 'round';
    g.beginPath(); g.moveTo(34, 22); g.lineTo(40, 36); g.lineTo(35, 37); g.stroke();   // the other, bent up to hold it out
    g.fillStyle = '#e4f3ff'; g.fillRect(30, 24, 8, 13);                       // the glass, in front of it
    g.fillStyle = '#4fa9ea'; g.fillRect(31, 28, 6, 8);                        // and what is in it
    g.fillStyle = '#ffffff'; g.fillRect(31, 25, 1, 3); g.fillRect(32, 29, 1, 5);
    g.fillStyle = '#050506'; g.fillRect(32, 37, 5, 2);                        // its fingers, under the glass
    g.fillStyle = '#e8e4d0'; g.fillRect(21, 8, 2, 2); g.fillRect(26, 8, 2, 2); // eyes
    return toTexture(c, false);
  },
  // the same figure with a camera up to its face, looking over the top of it
  figureCamera: () => {
    const c = canvas(32, 80); const g = c.getContext('2d');
    g.fillStyle = g.strokeStyle = '#050506';
    g.beginPath(); g.ellipse(16, 9, 5, 7, 0, 0, 7); g.fill();                 // head
    g.fillRect(13, 14, 6, 5);                                                 // neck
    g.beginPath(); g.moveTo(6, 20); g.lineTo(26, 20); g.lineTo(23, 56); g.lineTo(9, 56); g.fill(); // torso
    g.fillRect(10, 54, 5, 26); g.fillRect(17, 54, 5, 26);                     // legs
    g.lineWidth = 3.6; g.lineJoin = 'round';
    for (const s of [-1, 1]) {                                                // elbows out, hands at the camera
      g.beginPath(); g.moveTo(16 + s * 9, 22); g.lineTo(16 + s * 13.5, 31); g.lineTo(16 + s * 6, 12); g.stroke();
    }
    g.fillStyle = '#1b1b20'; g.fillRect(10, 8, 12, 8);                        // the camera
    g.fillStyle = '#34343e'; g.fillRect(14, 6, 4, 2);                         // its flash
    g.fillStyle = '#41414d'; g.beginPath(); g.arc(16, 12, 3.2, 0, 7); g.fill();
    g.fillStyle = '#08080a'; g.beginPath(); g.arc(16, 12, 2.2, 0, 7); g.fill();
    g.fillStyle = '#9aa0b4'; g.fillRect(15, 11, 1, 1);                        // a glint in the lens
    g.fillStyle = '#e8e4d0'; g.fillRect(13, 3, 2, 2); g.fillRect(18, 3, 2, 2); // eyes
    return toTexture(c, false);
  },
  reel: () => {
    const c = canvas(32, 32); const g = c.getContext('2d');
    g.fillStyle = '#b9b9bd'; g.beginPath(); g.arc(16, 16, 15, 0, 7); g.fill();
    g.fillStyle = '#3a3026'; g.beginPath(); g.arc(16, 16, 11, 0, 7); g.fill();
    g.fillStyle = '#b9b9bd';
    for (let i = 0; i < 3; i++) { g.save(); g.translate(16, 16); g.rotate((i * Math.PI * 2) / 3); g.fillRect(-2, -13, 4, 13); g.restore(); }
    g.fillStyle = '#111'; g.beginPath(); g.arc(16, 16, 3, 0, 7); g.fill();
    return toTexture(c, false);
  },
  speaker: () => make(64, 128, 173, (g, r, w, h) => {
    noise(g, w, h, r, [34, 30, 28], 5);
    g.fillStyle = '#0a0a0a'; g.beginPath(); g.arc(32, 84, 24, 0, 7); g.fill();
    g.fillStyle = '#1c1c1c'; g.beginPath(); g.arc(32, 84, 17, 0, 7); g.fill();
    g.fillStyle = '#2a2a2a'; g.beginPath(); g.arc(32, 84, 6, 0, 7); g.fill();
    g.fillStyle = '#0a0a0a'; g.beginPath(); g.arc(32, 30, 12, 0, 7); g.fill();
    g.fillStyle = '#222'; g.beginPath(); g.arc(32, 30, 5, 0, 7); g.fill();
    g.fillStyle = '#111'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); g.fillRect(w - 2, 0, 2, h);
  }),
  lamp: () => make(16, 16, 179, (g) => { g.fillStyle = '#ffe9b0'; g.fillRect(0, 0, 16, 16); }),
  red: () => make(8, 8, 181, (g) => { g.fillStyle = '#ff2a10'; g.fillRect(0, 0, 8, 8); }),
  // you, as mirrors and cameras see you: bone-pale, with joints a shade darker
  bodySkin: () => make(16, 16, 191, (g, r, w, h) => { noise(g, w, h, r, [126, 121, 111], 6); }),
  bodyJoint: () => make(8, 8, 193, (g, r, w, h) => { noise(g, w, h, r, [66, 61, 56], 5); }),
  bodyHand: () => make(12, 20, 197, (g, r, w, h) => {
    noise(g, w, h, r, [126, 121, 111], 6);
    g.fillStyle = '#3a342e';
    for (const x of [3, 6, 9]) g.fillRect(x, 9, 1, 11);          // fingers
  }),
  // the face, without its eyes (they are their own, self-lit, panels)
  bodyFace: () => make(46, 44, 199, (g, r, w, h) => {
    noise(g, w, h, r, [126, 121, 111], 5);
    g.fillStyle = 'rgba(30,22,18,0.4)';
    for (const cx of [11.5, 34.5]) { g.beginPath(); g.ellipse(cx, 22, 11, 11.5, 0, 0, 7); g.fill(); }   // hollows
    g.fillStyle = '#4a423a'; g.fillRect(21, 34, 1, 2); g.fillRect(24, 34, 1, 2);                         // nostrils
    g.fillStyle = '#2c2520'; g.fillRect(17, 40, 12, 1);                                                  // mouth: a flat line
  }),
  // one eye, open as far as it goes: white the whole way round a small iris
  bodyEye: () => {
    const c = canvas(20, 20); const g = c.getContext('2d');
    g.fillStyle = '#0d0907'; g.beginPath(); g.arc(10, 10, 9.7, 0, 7); g.fill();     // lid line
    g.fillStyle = '#f6f3e8'; g.beginPath(); g.arc(10, 10, 8.6, 0, 7); g.fill();     // sclera
    g.fillStyle = '#241a12'; g.beginPath(); g.arc(10, 10, 3.1, 0, 7); g.fill();     // iris and pupil, dead centre
    // canvas edges are soft; the cut-out wants every pixel either in or out
    const img = g.getImageData(0, 0, 20, 20);
    for (let k = 3; k < img.data.length; k += 4) img.data[k] = img.data[k] > 110 ? 255 : 0;
    g.putImageData(img, 0, 0);
    return toTexture(c, false);
  },
  // a goose, four patches: feathers | wing, bill and legs | the side of the head
  goose: () => make(32, 32, 211, (g, r, w, h) => {
    noise(g, w, h, r, [226, 222, 208], 7);
    g.fillStyle = 'rgba(120,112,100,0.5)';
    for (let i = 0; i < 9; i++) g.fillRect((r() * 14) | 0, (r() * 15) | 0, 2, 1);        // a few feather edges
    g.fillStyle = '#bdb8a8'; g.fillRect(16, 0, 16, 16);                                   // wing
    g.fillStyle = '#8f8a7c';
    for (let y = 3; y < 16; y += 4) g.fillRect(16, y, 16, 1);
    g.fillStyle = '#d9781c'; g.fillRect(0, 16, 16, 16);                                   // bill, legs
    g.fillStyle = '#a85410'; g.fillRect(0, 28, 16, 4);
    g.fillStyle = '#060606'; g.fillRect(22, 21, 4, 4);                                    // the eye
    g.fillStyle = '#d8d8d0'; g.fillRect(23, 21, 1, 1);
  }),
  // a robot, four patches: plate | joints and the face / one eye | the chest
  robot: () => make(64, 64, 977, (g, r, w, h) => {
    noise(g, w, h, r, [126, 136, 144], 6);                                                // painted steel
    g.fillStyle = 'rgba(40,46,52,0.6)'; g.fillRect(0, 15, 32, 1); g.fillRect(15, 0, 1, 32);
    g.fillStyle = 'rgba(232,238,242,0.4)'; g.fillRect(0, 0, 32, 1); g.fillRect(0, 0, 1, 32);
    g.fillStyle = '#3a4147';
    for (const [x, y] of [[3, 3], [28, 3], [3, 28], [28, 28]]) g.fillRect(x, y, 1, 1);    // rivets
    g.fillStyle = '#24272b'; g.fillRect(32, 0, 32, 32);                                   // rubber, ribbed
    g.fillStyle = '#14161a';
    for (let y = 2; y < 32; y += 4) g.fillRect(32, y, 32, 1);
    // the eye is all iris and pupil, the way an owl's is
    const disc = (x, y, rad, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); };
    g.fillStyle = '#050505'; g.fillRect(0, 32, 32, 32);
    disc(16, 48, 14.5, '#6b3f06'); disc(16, 48, 13, '#ffa814'); disc(16, 48, 10, '#ffd558'); disc(16, 48, 6.5, '#000');
    g.fillStyle = '#fff4c8'; g.fillRect(11, 43, 2, 2);
    // the chest: a grille and three lamps
    g.fillStyle = '#1a1d21'; g.fillRect(32, 32, 32, 32);
    g.fillStyle = '#596168'; g.fillRect(32, 32, 32, 1); g.fillRect(32, 63, 32, 1); g.fillRect(32, 32, 1, 32); g.fillRect(63, 32, 1, 32);
    g.fillStyle = '#07080a';
    for (let y = 38; y < 58; y += 3) g.fillRect(36, y, 13, 1);
    for (const [y, col] of [[39, '#2f8f3a'], [46, '#a8801c'], [53, '#8f2a22']]) { g.fillStyle = col; g.fillRect(54, y, 4, 4); }
  }),
  // 16 x 16: chitin above, and below it the patch a spider's eyes are cut from
  spider: () => make(16, 16, 613, (g, r, w, h) => {
    noise(g, w, h, r, [30, 22, 19], 9);
    g.fillStyle = '#0a0606'; g.fillRect(0, 8, 8, 8);
    g.fillStyle = '#ff2a1a'; g.fillRect(1, 10, 2, 3); g.fillRect(5, 10, 2, 3);
    g.fillStyle = '#ff9a80'; g.fillRect(1, 10, 1, 1); g.fillRect(5, 10, 1, 1);
  }),
  pointer: () => {
    const c = canvas(32, 32); const g = c.getContext('2d');
    g.fillStyle = '#cc2200'; g.strokeStyle = '#5c1000'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(16, 30); g.lineTo(3, 2); g.lineTo(29, 2); g.closePath(); g.fill(); g.stroke();
    return toTexture(c, false);
  },
});

/** A little Win98 window, as shown on the in-world monitors. */
export function windowTex(title, lines, { w = 256, h = 192, link = null, visited = false } = {}) {
  const c = canvas(w, h);
  const t = toTexture(c, false);
  const state = { visited };
  function redraw(next = {}) {
    Object.assign(state, next);
    const g = c.getContext('2d');
    g.fillStyle = '#008080'; g.fillRect(0, 0, w, h);
    const x = 10, y = 10, ww = w - 20, hh = h - 20;
    g.fillStyle = '#c0c0c0'; g.fillRect(x, y, ww, hh);
    g.fillStyle = '#fff'; g.fillRect(x, y, ww, 2); g.fillRect(x, y, 2, hh);
    g.fillStyle = '#000'; g.fillRect(x, y + hh - 2, ww, 2); g.fillRect(x + ww - 2, y, 2, hh);
    const grad = g.createLinearGradient(x, 0, x + ww, 0);
    grad.addColorStop(0, '#000080'); grad.addColorStop(1, '#1084d0');
    g.fillStyle = grad; g.fillRect(x + 4, y + 4, ww - 8, 20);
    g.fillStyle = '#fff'; g.font = `bold 14px ${UI_FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillText(title, x + 9, y + 15, ww - 40);
    g.fillStyle = '#c0c0c0'; g.fillRect(x + ww - 22, y + 7, 14, 13);
    g.fillStyle = '#000'; g.font = `bold 11px ${UI_FONT}`; g.fillText('x', x + ww - 18, y + 13);
    g.fillStyle = '#fff'; g.fillRect(x + 6, y + 28, ww - 12, hh - 36);
    g.textAlign = 'center';
    let ty = y + 50;
    g.fillStyle = '#000'; g.font = `15px ${UI_FONT}`;
    for (const l of lines) { g.fillText(l, w / 2, ty, ww - 24); ty += 20; }
    if (link) {
      ty += 10;
      g.fillStyle = state.visited ? LINK_VISITED : '#0000ee';
      g.font = `bold 17px ${UI_FONT}`;
      const parts = Array.isArray(link) ? link : [link];
      for (const l of parts) {
        g.fillText(l, w / 2, ty, ww - 24);
        const m = Math.min(g.measureText(l).width, ww - 24);
        g.fillRect(w / 2 - m / 2, ty + 9, m, 1);
        ty += 22;
      }
    }
    t.needsUpdate = true;
  }
  redraw();
  return { texture: t, redraw };
}

function noiseOverlay(g, r, w, h) {
  for (let i = 0; i < w * h * 0.5; i++) {
    g.fillStyle = r() < 0.5 ? '#000' : '#fff';
    g.fillRect((r() * w) | 0, (r() * h) | 0, 1, 1);
  }
}

const cache = new Map();
/** Named procedural texture. */
export function tex(name) {
  if (!cache.has(name)) {
    if (!GEN[name]) throw new Error(`no texture "${name}"`);
    cache.set(name, GEN[name]());
  }
  return cache.get(name);
}

/** A texture from an image file. Draws a placeholder until the file arrives. */
export function imageTex(src, { invert = false } = {}) {
  const key = `img:${src}:${invert}`;
  if (cache.has(key)) return cache.get(key);
  const c = canvas(64, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#101010'; g.fillRect(0, 0, 64, 64);
  const t = toTexture(c, false);
  const img = readable(new Image());
  img.onload = () => {
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g2 = c.getContext('2d');
    g2.drawImage(img, 0, 0);
    if (invert) {
      // a film negative: inverted, over an orange mask
      const im = g2.getImageData(0, 0, c.width, c.height);
      const d = im.data;
      for (let i = 0; i < d.length; i += 4) {
        d[i] = (255 - d[i]) * 0.78; d[i + 1] = (255 - d[i + 1]) * 0.42; d[i + 2] = (255 - d[i + 2]) * 0.2;
      }
      g2.putImageData(im, 0, 0);
      // the edges of the strip, with sprocket holes
      const bar = Math.round(c.height * 0.1), hole = Math.round(bar * 0.5);
      g2.fillStyle = '#1a0d05';
      g2.fillRect(0, 0, c.width, bar); g2.fillRect(0, c.height - bar, c.width, bar);
      g2.fillStyle = '#c8b9a0';
      for (let x = hole; x < c.width - hole; x += hole * 2.4) {
        g2.fillRect(x, Math.round(bar * 0.25), hole, hole);
        g2.fillRect(x, c.height - bar + Math.round(bar * 0.25), hole, hole);
      }
    }
    t.dispose();          // size changed: force a fresh upload
    t.needsUpdate = true;
  };
  img.src = src;
  cache.set(key, t);
  return t;
}

/**
 * Text drawn on a canvas. Returns { texture, redraw(opts) } so signs can change
 * colour later (a link turning "visited" purple, a door sign lighting up).
 */
export function textTex(lines, o = {}) {
  const opt = {
    w: 256, h: 64, size: 28, font: UI_FONT, weight: 'bold', color: '#c8c8c8', bg: '#0b0b0b',
    align: 'center', underline: false, border: null, pad: 8, lineHeight: 1.15, ...o,
  };
  const c = canvas(opt.w, opt.h);
  const texture = toTexture(c, false);
  let current = lines;
  function redraw(next = {}) {
    Object.assign(opt, next);
    if (next.lines) current = next.lines;
    const list = Array.isArray(current) ? current : [current];
    const g = c.getContext('2d');
    g.clearRect(0, 0, opt.w, opt.h);
    if (opt.bg) { g.fillStyle = opt.bg; g.fillRect(0, 0, opt.w, opt.h); }
    if (opt.border) { g.strokeStyle = opt.border; g.lineWidth = 2; g.strokeRect(1, 1, opt.w - 2, opt.h - 2); }
    g.font = `${opt.weight} ${opt.size}px ${opt.font}`;
    g.textBaseline = 'middle';
    g.textAlign = opt.align;
    const lh = opt.size * opt.lineHeight;
    const y0 = opt.h / 2 - ((list.length - 1) * lh) / 2;
    const x = opt.align === 'center' ? opt.w / 2 : opt.align === 'right' ? opt.w - opt.pad : opt.pad;
    list.forEach((raw, i) => {
      const line = typeof raw === 'string' ? { t: raw } : raw;
      g.fillStyle = line.color || opt.color;
      if (line.size) g.font = `${line.weight || opt.weight} ${line.size}px ${line.font || opt.font}`;
      const y = y0 + i * lh;
      g.fillText(line.t, x, y, opt.w - opt.pad * 2);
      if (opt.underline || line.underline) {
        const m = Math.min(g.measureText(line.t).width, opt.w - opt.pad * 2);
        const sz = line.size || opt.size;
        const ux = opt.align === 'center' ? x - m / 2 : opt.align === 'right' ? x - m : x;
        g.fillRect(ux, y + sz * 0.42, m, Math.max(1, Math.round(sz / 14)));
      }
      if (line.size) g.font = `${opt.weight} ${opt.size}px ${opt.font}`;
    });
    texture.needsUpdate = true;
  }
  redraw();
  return { texture, redraw, canvas: c };
}

/** The roulette wheel face, drawn to match the original SVG. */
export function wheelTex() {
  const S = 512, C = S / 2, R = 230, LABEL_R = 143;
  const c = canvas(S, S);
  const g = c.getContext('2d');
  const tex2 = toTexture(c, false);
  function draw(winner = -1) {
    g.clearRect(0, 0, S, S);
    g.fillStyle = '#161616'; g.beginPath(); g.arc(C, C, R + 24, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#303030'; g.lineWidth = 3; g.beginPath(); g.arc(C, C, R + 3, 0, Math.PI * 2); g.stroke();
    const step = (Math.PI * 2) / 8;
    SECTIONS.forEach((s, i) => {
      const ca = -Math.PI / 2 + i * step;
      g.beginPath(); g.moveTo(C, C); g.arc(C, C, R, ca - step / 2, ca + step / 2); g.closePath();
      g.fillStyle = i === winner ? '#3a1a00' : i % 2 === 0 ? '#0e0e0e' : '#1a1a1a';
      g.fill();
      g.strokeStyle = '#282828'; g.lineWidth = 2; g.stroke();
      // radial label, flipped on the left half so it never reads upside-down
      const deg = (((ca * 180) / Math.PI) % 360 + 360) % 360;
      const rot = deg >= 180 ? ca + Math.PI : ca;
      g.save();
      g.translate(C + LABEL_R * Math.cos(ca), C + LABEL_R * Math.sin(ca));
      g.rotate(rot);
      g.fillStyle = i === winner ? '#d8a060' : '#9a9a9a';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const lines = s.wheelLabel.split('\n');
      const len = Math.max(...lines.map((l) => l.length));
      const size = len <= 2 ? 44 : len <= 5 ? 34 : len <= 7 ? 27 : 22;
      g.font = `bold ${size}px ${UI_FONT}`;
      lines.forEach((l, li) => g.fillText(l, 0, (li - (lines.length - 1) / 2) * size * 1.05));
      g.restore();
      const ta = ca - step / 2;
      g.strokeStyle = '#3a3a3a'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(C + (R - 10) * Math.cos(ta), C + (R - 10) * Math.sin(ta));
      g.lineTo(C + (R + 4) * Math.cos(ta), C + (R + 4) * Math.sin(ta)); g.stroke();
    });
    g.fillStyle = '#0c0c0c'; g.strokeStyle = '#2e2e2e'; g.lineWidth = 3;
    g.beginPath(); g.arc(C, C, 23, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#161616'; g.strokeStyle = '#444'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(C, C, 8, 0, Math.PI * 2); g.fill(); g.stroke();
    tex2.needsUpdate = true;
  }
  draw();
  return { texture: tex2, draw };
}

/** Animated TV snow. Call update() each frame while any screen using it is visible. */
export function staticTex() {
  const W = 48, H = 36;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const t = toTexture(c, false);
  let acc = 0;
  function update(dt) {
    acc += dt;
    if (acc < 1 / 15) return;
    acc = 0;
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = (Math.random() * 150 + 30) | 0;
      d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    t.needsUpdate = true;
  }
  update(1);
  return { texture: t, update };
}
