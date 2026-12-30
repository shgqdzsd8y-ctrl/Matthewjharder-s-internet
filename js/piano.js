// piano.js — the toy piano in the Music room. One octave, C to C: eight white keys and
// five black, each a few cents out, as they always are. Tap a key to play it, or hold
// and slide along them. Left alone with your back turned, it now and then plays itself.

import { dynamicMesh, V, UP } from './build.js';
import { tex, textTex, VHS_FONT } from './textures.js';

const KEY_W = 0.075;                    // one white key, centre to centre
const WHITES = 8, SPAN = KEY_W * WHITES;
const WHITE_LEN = 0.21, BLACK_LEN = 0.125, BLACK_W = 0.042;
const BACK = -0.01;                     // where the keys start, measured toward the player
const TABLE_H = 0.72, TABLE_W = 0.82, TABLE_D = 0.5;
const WHITE_TOP = TABLE_H + 0.075, BLACK_TOP = TABLE_H + 0.095;
const DIP = 0.012;                      // how far a key goes down

// semitones above the bottom C, and where each key sits along the keyboard
const KEYS = [];
[0, 2, 4, 5, 7, 9, 11, 12].forEach((semi, i) => KEYS.push({ semi, black: false, r: (i - (WHITES - 1) / 2) * KEY_W }));
[[1, 0], [3, 1], [6, 3], [8, 4], [10, 5]].forEach(([semi, after]) => KEYS.push({ semi, black: true, r: (after + 1 - WHITES / 2) * KEY_W }));
const CENTS = [-8, 11, 5, -14, -13, 9, 13, -3, -9, 12, 7, -6, -17];      // by semitone: nobody has tuned it
const C5 = 523.25;
const pitch = (semi) => C5 * 2 ** ((semi + CENTS[semi] / 100) / 12);

/**
 * Builds the piano on its little table at frame point (x, d), keys toward `facing`
 * ('+x', '-x', '+d' or '-d'). Returns { tick(dt, t), strike(k), keys, point(k) }.
 */
export function buildPiano(f, game, x, d, facing) {
  const z = f.zone;
  const toward = f.N(facing);                                   // from the piano to whoever is playing it
  const right = V(0, 0, 0).crossVectors(UP, toward).normalize();   // their right: the high notes
  const o = f.P(x, 0, d);
  const at = (r, y, t) => V(o.x, o.y + y, o.z).addScaledVector(right, r).addScaledVector(toward, t);
  const sideways = facing[1] === 'x';                           // which way round its footprint is in the room

  // the table it stands on, and the case: both part of the room, neither moves
  const b = z.b;
  const RED = [1.5, 0.3, 0.26], CREAM = [1.1, 1.06, 0.98];
  const box = (map, r, y, t, w, h, len, o2 = {}) => b.box(map, at(r, y + h / 2, t), w, h, len, right, toward, { cell: 99, tile: 1.2, ...o2 });
  for (const sr of [-1, 1]) for (const st of [-1, 1]) box(tex('wood'), sr * (TABLE_W / 2 - 0.04), 0, st * (TABLE_D / 2 - 0.04), 0.05, TABLE_H - 0.04, 0.05);
  box(tex('wood'), 0, TABLE_H - 0.04, 0, TABLE_W, 0.04, TABLE_D);
  if (sideways) f.block(x, d, TABLE_D + 0.1, TABLE_W + 0.1); else f.block(x, d, TABLE_W + 0.1, TABLE_D + 0.1);
  const CASE_W = SPAN + 0.07;
  box(tex('wood'), 0, TABLE_H, BACK + (WHITE_LEN + 0.02) / 2, CASE_W, 0.03, WHITE_LEN + 0.02, { tint: RED, emit: 0.18 });                 // the key bed
  for (const s of [-1, 1]) box(tex('wood'), s * (SPAN / 2 + 0.0175), TABLE_H + 0.03, BACK + WHITE_LEN / 2, 0.035, 0.075, WHITE_LEN, { tint: RED, emit: 0.18 });   // cheeks
  const label = textTex('toy piano', { w: 128, h: 24, size: 20, font: VHS_FONT, weight: 'normal', color: '#e8c25a', bg: '#3a0d0b' });
  box(tex('wood'), 0, TABLE_H, BACK - 0.1, CASE_W, 0.26, 0.2, { tint: RED, emit: 0.18 });
  b.rect(label.texture, at(0, TABLE_H + 0.175, BACK + 0.002), toward, UP, 0.32, 0.06, { emit: 0.7, cell: 99, mat: { affine: 0 } });
  box(tex('wood'), 0, TABLE_H + 0.26, BACK - 0.095, CASE_W + 0.03, 0.02, 0.23, { tint: [1.1, 0.22, 0.2], emit: 0.18 });                     // the lid

  // the keys: one small mesh each, so each can go down on its own
  const keys = KEYS.map((k) => {
    const w = k.black ? BLACK_W : KEY_W - 0.007, len = k.black ? BLACK_LEN : WHITE_LEN, top = k.black ? BLACK_TOP : WHITE_TOP;
    const g = dynamicMesh((kb) => {
      // (the flashlight ignores tint, so a black key needs a dark texture, not a dark tint)
      kb.box(tex(k.black ? 'dark' : 'pianoKey'), V(0, -0.015, 0), w, 0.03, len, right, toward, {
        cell: 99, emit: k.black ? 0.1 : 0.4, tint: k.black ? [0.8, 0.8, 0.9] : CREAM, skip: '-y',
      });
    }, { light: z.light });
    const rest = at(k.r, top, BACK + len / 2);
    g.position.copy(rest);
    z.group.add(g);
    return { ...k, g, rest, press: 0 };
  });

  // ── which key a ray comes down on ───────────────────────────
  const tmp = V(0, 0, 0);
  function land(ray, y, out) {
    if (ray.direction.y > -1e-4) return false;                  // from below, or level with the keys
    const s = (o.y + y - ray.origin.y) / ray.direction.y;
    if (s < 0 || s > 4) return false;
    tmp.copy(ray.origin).addScaledVector(ray.direction, s).sub(o);
    out.r = tmp.dot(right); out.t = tmp.dot(toward);
    return true;
  }
  const p = { r: 0, t: 0 };
  function keyAt(ray) {
    // the black keys stand proud of the white ones, so they are in the way first
    if (land(ray, BLACK_TOP, p) && p.t >= BACK - 0.01 && p.t <= BACK + BLACK_LEN) {
      for (let i = WHITES; i < keys.length; i++) if (Math.abs(p.r - keys[i].r) <= BLACK_W / 2 + 0.004) return i;
    }
    if (!land(ray, WHITE_TOP, p) || p.t < BACK - 0.01 || p.t > BACK + WHITE_LEN + 0.03 || Math.abs(p.r) > SPAN / 2) return -1;
    return Math.min(WHITES - 1, Math.floor((p.r + SPAN / 2) / KEY_W));
  }

  function strike(i, vol = 1) {
    const k = keys[i];
    k.press = 1;
    game.sfx.toy(pitch(k.semi), vol);
  }

  // A press is the pointer going down, so the note sounds at once and a held finger can
  // slide along the keys. The click that ends a press is that same press, not another.
  let held = -1, last = -1e9, idle = 14 + Math.random() * 10;
  const target = {
    label: 'Toy piano', verb: 'PLAY',
    canGrab: (ray) => keyAt(ray) >= 0,
    onDrag(ray) {
      const now = performance.now();
      if (now - last > 160) held = -1;                         // a new press
      last = now;
      const i = keyAt(ray);
      if (i < 0) { held = -1; return; }
      if (i !== held) { held = i; strike(i); }
      else keys[i].press = 1;                                    // still down
      played();
    },
    onUse(ray) {
      if (performance.now() - last < 450) return;
      const i = keyAt(ray);
      if (i >= 0) { strike(i); played(); }
    },
  };
  // once somebody is playing, the label would only be in the way of the keys
  function played() { target.quiet = true; idle = 30 + Math.random() * 25; }
  const hx = sideways ? [WHITE_LEN + 0.12, SPAN + 0.1] : [SPAN + 0.1, WHITE_LEN + 0.12];
  const c = f.toLocal(at(0, 0, BACK + WHITE_LEN / 2));
  f.hit(c.x, WHITE_TOP + 0.03, c.d, hx[0], 0.2, hx[1], { range: 2.6, label: 'Toy piano', verb: 'PLAY', probe: (ray) => (keyAt(ray) >= 0 ? target : null) });

  // what it plays when nobody is playing it: the same four notes, coming down
  const PHRASE = [7, 4, 2, 0];
  let phrase = null;
  const centre = at(0, WHITE_TOP, 0.08);
  return {
    keys, strike, pos: centre,
    /** World position of the top of key k, for anything that needs to point at it. */
    point(k) { const q = keys[k]; return q.rest.clone().addScaledVector(toward, (q.black ? BLACK_LEN : WHITE_LEN) * 0.25); },
    tick(dt) {
      for (const k of keys) {
        if (k.press <= 0) continue;
        k.press = Math.max(0, k.press - dt * 6.5);
        k.g.position.y = k.rest.y - DIP * Math.min(1, k.press * 2.2);
      }
      // not while it is being watched, and not from close by
      const far = game.player.pos.distanceTo(centre);
      if (far > 3.2) target.quiet = false;
      const away = far > 2.6 && game.lookDot(centre) < 0.35;
      if (phrase) {
        phrase.wait -= dt;
        if (phrase.wait <= 0) {
          const semi = PHRASE[phrase.i++];
          strike(keys.findIndex((k) => k.semi === semi), 0.7);
          phrase.wait = 0.62;
          if (phrase.i >= phrase.n) phrase = null;
        }
      } else if (away) {
        idle -= dt;
        if (idle <= 0) { phrase = { i: 0, n: 1 + Math.floor(Math.random() * PHRASE.length), wait: 0 }; idle = 28 + Math.random() * 30; }
      }
    },
  };
}
