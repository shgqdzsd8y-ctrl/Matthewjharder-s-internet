// desk.js — the mixing desk as an object in the AV room: a raked panel drawn on two
// canvases (the panel itself, and the LEDs, which glow in the dark), plus the mapping
// from where a click lands on that panel to the fader or button under it.
import * as THREE from './vendor/three.module.min.js';
import { UP } from './build.js';
import { tex, canvas, toTexture, UI_FONT } from './textures.js';
import { CHANNELS, UNKNOWN, SPEAKER, MAIN } from './mixer.js';

const WIDTH = 2.2, LEN = 1.04;         // the panel, in metres: across, and up the slope
const RAKE = (36 * Math.PI) / 180;
const PX = 256;                         // texture pixels per metre
const STRIP = 0.2, FIRST = -1.05;       // channel strips start here and are this wide
const MAIN_X = [FIRST + STRIP * MAIN + 0.02, FIRST + STRIP * MAIN + 0.32];
// distances up the slope from the edge nearest the operator
const TAPE = [0.03, 0.1], SLOT = [0.165, 0.565], MUTE = [0.615, 0.695], METER = [0.725, 0.875];
const SEGS = 8;
// one more row above the meters: a single button on the speaker's strip, and the tape that says what it is
const FX = [0.905, 1.02];
const FX_X = [FIRST + STRIP * SPEAKER + 0.012, FIRST + STRIP * (SPEAKER + 1) - 0.012];
const FX_TAPE = [FIRST + STRIP * 5 + 0.04, FX_X[0] - 0.018];
const HAND = '"Segoe Print", "Bradley Hand", "Marker Felt", "Comic Sans MS", cursive';

const name = (i) => (i === MAIN ? 'MAIN' : CHANNELS[i].label || 'CH 8');
const centre = (i) => (i === MAIN ? (MAIN_X[0] + MAIN_X[1]) / 2 : FIRST + STRIP * (i + 0.5));
const X = (sx) => Math.round((sx + WIDTH / 2) * PX);
const Y = (sv) => Math.round((LEN - sv) * PX);

/**
 * Builds the desk into frame `f` with its front edge centred at (x, d) and the
 * operator standing on the -d side. Returns { tick(dt), pos }.
 */
export function buildDesk(f, game, x, d) {
  const mixer = game.mixer;
  const dark = tex('dark');
  const run = LEN * Math.cos(RAKE), rise = LEN * Math.sin(RAKE);
  const d0 = d + 0.04, y0 = 0.86;

  // carcass, the riser behind the panel, and wooden cheeks
  f.box(dark, x, 0, d + 0.5, 2.4, 0.84, 1.0, { solid: true, tint: [1.6, 1.6, 1.6] });
  f.box(dark, x, 0.84, d0 + run + 0.11, 2.4, y0 + rise - 0.84 + 0.02, 0.22, { tint: [1.5, 1.5, 1.6], cell: 99 });
  for (const s of [-1, 1]) {
    const cx = x + s * (WIDTH / 2 + 0.001);
    f.b.tri(tex('wood'), f.P(cx, 0.84, d0), f.P(cx, 0.84, d0 + run), f.P(cx, y0 + rise, d0 + run), f.N(s > 0 ? '+x' : '-x'), { planar: 0.6 });
  }
  f.panel(dark, x, 0.85, d0 - 0.001, '-d', WIDTH, 0.02, { tint: [2, 2, 2] });

  // the panel: its normal leans back toward the operator, `up` runs up the slope
  const n = f.N('-d').multiplyScalar(Math.sin(RAKE)).addScaledVector(UP, Math.cos(RAKE));
  const up = f.N('+d').multiplyScalar(Math.cos(RAKE)).addScaledVector(UP, Math.sin(RAKE));
  const origin = f.P(x, y0, d0);                      // middle of the near edge
  const mid = origin.clone().addScaledVector(up, LEN / 2);
  const W = Math.round(WIDTH * PX), H = Math.round(LEN * PX);
  const base = canvas(W, H), glow = canvas(W, H);
  const baseTex = toTexture(base, false), glowTex = toTexture(glow, false);
  f.b.rect(baseTex, mid, n, up, WIDTH, LEN, { cell: 0.5, emit: 0.2, mat: { affine: 0 } });
  f.b.rect(glowTex, mid.clone().addScaledVector(n, 0.004), n, up, WIDTH, LEN, { cell: 99, emit: 1, mat: { affine: 0 } });

  // ── drawing ────────────────────────────────────────────────
  function drawBase() {
    const g = base.getContext('2d');
    g.fillStyle = '#1b1c20'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#101114'; g.fillRect(0, 0, W, 3); g.fillRect(0, H - 3, W, 3);
    for (let i = 0; i <= MAIN; i++) {
      const cx = centre(i), px = X(cx), wide = i === MAIN ? 0.3 : STRIP;
      g.fillStyle = i === MAIN ? '#24262c' : i % 2 ? '#1d1e23' : '#202126';
      g.fillRect(X(cx - wide / 2), 3, Math.round(wide * PX), H - 6);
      g.fillStyle = '#0c0d10'; g.fillRect(X(cx - wide / 2), 3, 1, H - 6);
      // meter well
      g.fillStyle = '#050506'; g.fillRect(px - 6, Y(METER[1]) - 2, 12, Y(METER[0]) - Y(METER[1]) + 4);
      // mute button
      g.fillStyle = '#3a3d44'; g.fillRect(px - 13, Y(MUTE[1]), 26, Y(MUTE[0]) - Y(MUTE[1]));
      g.fillStyle = '#2a2c31'; g.fillRect(px - 11, Y(MUTE[1]) + 2, 22, Y(MUTE[0]) - Y(MUTE[1]) - 4);
      g.fillStyle = '#8b8f98'; g.font = `bold 10px ${UI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('MUTE', px, (Y(MUTE[0]) + Y(MUTE[1])) / 2 + 1);
      // fader slot, with a longer tick at unity
      g.fillStyle = '#050506'; g.fillRect(px - 2, Y(SLOT[1]) - 4, 4, Y(SLOT[0]) - Y(SLOT[1]) + 8);
      g.fillStyle = '#6d717a';
      for (let k = 0; k <= 10; k++) {
        const ty = Y(SLOT[0] + (SLOT[1] - SLOT[0]) * (k / 10));
        g.fillRect(px - 12, ty, 5, 1); g.fillRect(px + 7, ty, 5, 1);
      }
      g.fillStyle = '#c9ccd2'; g.fillRect(px - 16, Y(SLOT[0] + (SLOT[1] - SLOT[0]) * 0.75), 9, 1);
      g.fillRect(px + 7, Y(SLOT[0] + (SLOT[1] - SLOT[0]) * 0.75), 9, 1);
      // the cap
      const cy = Y(SLOT[0] + (SLOT[1] - SLOT[0]) * mixer.levels[i]);
      g.fillStyle = '#000'; g.fillRect(px - 13, cy - 6, 28, 15);
      g.fillStyle = i === MAIN ? '#c9302a' : i === UNKNOWN ? '#3b3d42' : i === SPEAKER ? '#d9b02f' : '#d6d6d2'; g.fillRect(px - 14, cy - 8, 28, 15);
      g.fillStyle = i === MAIN ? '#ff8d86' : i === UNKNOWN ? '#5a5d64' : i === SPEAKER ? '#ffe58a' : '#fff'; g.fillRect(px - 14, cy - 8, 28, 2);
      g.fillStyle = '#111'; g.fillRect(px - 14, cy - 1, 28, 2);
      // a strip of tape, labelled by hand
      const ty0 = Y(TAPE[1]), th = Y(TAPE[0]) - ty0, tw = Math.round((wide - 0.03) * PX);
      g.fillStyle = '#e9e3cf'; g.fillRect(px - tw / 2, ty0, tw, th);
      g.fillStyle = '#b9b29b'; g.fillRect(px - tw / 2, ty0 + th - 1, tw, 1);
      if (i === UNKNOWN) {
        // whatever it said has been gone over, hard, with the same marker
        g.strokeStyle = '#141414'; g.lineWidth = 2; g.beginPath();
        for (let k = 0; k < 9; k++) { g.moveTo(px - 18 + k * 2, ty0 + 3 + (k % 3)); g.lineTo(px + 18 - k, ty0 + th - 3 - (k % 2) * 2); }
        for (let k = 0; k < 5; k++) { g.moveTo(px - 19, ty0 + 4 + k * 2.5); g.lineTo(px + 19, ty0 + 5 + k * 2.2); }
        g.stroke();
      } else {
        g.fillStyle = '#1b2f7a'; g.font = `bold ${name(i).length > 5 ? 11 : 13}px ${HAND}`;
        g.fillText(name(i), px, ty0 + th / 2 + 1, tw - 4);
      }
      if (i < MAIN) { g.fillStyle = '#6d717a'; g.font = `9px ${UI_FONT}`; g.fillText(String(i + 1), px - 20, Y(MUTE[1]) - 5); }
    }
    // the effect: its button, and a longer strip of tape in the same hand
    const bx = X(FX_X[0]), by = Y(FX[1]), bw = X(FX_X[1]) - bx, bh = Y(FX[0]) - by;
    g.fillStyle = '#3a3d44'; g.fillRect(bx, by, bw, bh);
    g.fillStyle = '#2b1233'; g.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
    g.fillStyle = '#a57cb8'; g.font = `bold 10px ${UI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('DELAY', bx + bw / 2, by + bh / 2 + 1);
    const tx = X(FX_TAPE[0]), tw = X(FX_TAPE[1]) - tx;
    g.fillStyle = '#e9e3cf'; g.fillRect(tx, by + 2, tw, bh - 4);
    g.fillStyle = '#b9b29b'; g.fillRect(tx, by + bh - 3, tw, 1);
    g.fillStyle = '#1b2f7a'; g.font = `bold 13px ${HAND}`;
    g.fillText('SURPRISE PING', tx + tw / 2, by + bh / 2 - 6, tw - 8);
    g.fillText('PONG DELAY →', tx + tw / 2, by + bh / 2 + 8, tw - 8);
    baseTex.needsUpdate = true;
  }

  const lit = new Int8Array(MAIN + 1).fill(-1);
  function drawGlow() {
    const g = glow.getContext('2d');
    g.clearRect(0, 0, W, H);
    const pitch = (Y(METER[0]) - Y(METER[1])) / SEGS;
    for (let i = 0; i <= MAIN; i++) {
      const px = X(centre(i));
      for (let s = 0; s < lit[i]; s++) {
        g.fillStyle = s >= SEGS - 1 ? '#ff3520' : s >= SEGS - 3 ? '#ffd21e' : '#35e04a';
        g.fillRect(px - 5, Math.round(Y(METER[0]) - (s + 1) * pitch) + 1, 10, Math.max(2, Math.round(pitch) - 1));
      }
      if (mixer.mutes[i]) {
        g.fillStyle = '#ff2a1a'; g.fillRect(px - 11, Y(MUTE[1]) + 2, 22, Y(MUTE[0]) - Y(MUTE[1]) - 4);
        g.fillStyle = '#300'; g.font = `bold 10px ${UI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('MUTE', px, (Y(MUTE[0]) + Y(MUTE[1])) / 2 + 1);
      }
    }
    if (mixer.pong) {
      const bx = X(FX_X[0]), by = Y(FX[1]), bw = X(FX_X[1]) - bx, bh = Y(FX[0]) - by;
      g.fillStyle = '#ff48ee'; g.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
      g.fillStyle = '#2a0030'; g.font = `bold 10px ${UI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('DELAY', bx + bw / 2, by + bh / 2 + 1);
    }
    g.fillStyle = '#35e04a'; g.fillRect(W - 9, 6, 4, 4);         // power
    glowTex.needsUpdate = true;
  }

  // ── where a ray lands on the panel ─────────────────────────
  const tmp = new THREE.Vector3();
  const right = new THREE.Vector3().crossVectors(up, n).normalize();   // the way the texture runs
  /** Sets `out` to (across, up-the-slope) where the ray meets the panel; false if it does not. */
  function land(ray, out) {
    const denom = ray.direction.dot(n);
    if (denom > -1e-4) return false;                          // from behind, or edge-on
    const t = tmp.copy(origin).sub(ray.origin).dot(n) / denom;
    if (t < 0 || t > 4) return false;
    tmp.copy(ray.origin).addScaledVector(ray.direction, t).sub(origin);
    out.x = tmp.dot(right); out.v = tmp.dot(up);
    return true;
  }
  const at = { x: 0, v: 0 };
  const setFrom = (i, ray) => {
    if (land(ray, at)) mixer.setLevel(i, (at.v - SLOT[0]) / (SLOT[1] - SLOT[0]));
  };
  const faders = [], mutes = [];
  for (let i = 0; i <= MAIN; i++) {
    faders.push({
      label: `${name(i)} fader`, verb: 'DRAG',
      onUse: (ray) => setFrom(i, ray),          // a tap anywhere in the slot: the cap jumps there
      onDrag: (ray) => setFrom(i, ray),
      // only the cap itself can be held, so a thumb anywhere else on the desk still turns your head
      canGrab(ray) {
        if (!land(ray, at)) return false;
        const cap = SLOT[0] + (SLOT[1] - SLOT[0]) * mixer.levels[i];
        return Math.abs(at.v - cap) < 0.085 && Math.abs(at.x - centre(i)) < 0.085;
      },
    });
    mutes.push({
      label: `${name(i)} mute`, verb: 'CLICK',
      onUse() { this.label = `${name(i)} ${mixer.toggleMute(i) ? 'unmute' : 'mute'}`; game.sfx.click(); },
    });
  }
  const pong = {
    label: 'SURPRISE PING PONG DELAY', verb: 'PRESS',
    onUse() {
      game.sfx.click();
      game.ui.caption(mixer.togglePong() ? 'Surprise ping pong delay: ON.' : 'Surprise ping pong delay: off.', { hold: 2.5 });
    },
  };
  f.hit(x, y0 + rise / 2, d0 + run / 2, WIDTH, rise + 0.2, run + 0.12, {
    range: 3, label: 'FOH', verb: 'USE',
    probe(ray) {
      if (!land(ray, at)) return null;
      // the effect's button, and the tape beside it for anyone with a thumb instead of a pointer
      if (at.v >= FX[0] - 0.015 && at.v <= FX[1] + 0.012) return at.x >= FX_TAPE[0] && at.x <= FX_X[1] + 0.012 ? pong : null;
      let i = -1;
      if (at.x >= MAIN_X[0] && at.x <= MAIN_X[1]) i = MAIN;
      else if (at.x >= FIRST && at.x < FIRST + STRIP * MAIN) i = Math.floor((at.x - FIRST) / STRIP);
      if (i < 0) return null;
      if (at.v >= SLOT[0] - 0.04 && at.v <= SLOT[1] + 0.035) return faders[i];
      if (at.v > SLOT[1] + 0.035 && at.v <= MUTE[1] + 0.012) return mutes[i];
      return null;
    },
  });

  drawBase();
  drawGlow();
  let drawn = mixer.version, acc = 0;
  return {
    pos: mid,
    /** World position of a point on strip i: `v` metres up the slope (or a fader level with `level`). */
    point(i, v, level) {
      const sv = level == null ? v : SLOT[0] + (SLOT[1] - SLOT[0]) * level;
      return origin.clone().addScaledVector(right, centre(i)).addScaledVector(up, sv);
    },
    MUTE_V: (MUTE[0] + MUTE[1]) / 2,
    /** World position of the middle of the delay button. */
    fx() { return origin.clone().addScaledVector(right, (FX_X[0] + FX_X[1]) / 2).addScaledVector(up, (FX[0] + FX[1]) / 2); },
    tick(dt) {
      if (mixer.version !== drawn) { drawn = mixer.version; drawBase(); lit[0] = -1; }
      acc += dt;
      if (acc < 1 / 24) return;
      acc = 0;
      let changed = lit[0] < 0;
      for (let i = 0; i <= MAIN; i++) {
        const k = Math.round(mixer.meters[i] * SEGS);
        if (k !== lit[i]) { lit[i] = k; changed = true; }
      }
      if (changed) drawGlow();
    },
  };
}
