// typewriter.js — the typewriter on the desk in the Writing room: an open-framed black
// office machine of about 1910, four rows of round glass keys, the type basket in a
// half-circle under the platen, gold lining on the frame. Every tap is one keystroke:
// the type bar comes up, the carriage steps left, the bell rings near the margin, and
// at the end of the line the carriage is thrown back. Whatever key you press, it types
// what it was going to type.

import { dynamicMesh, V, UP } from './build.js';
import { tex, canvas, toTexture, MONO_FONT } from './textures.js';

// what it types, a character a keystroke, round and round
const LINES = ['this is not what', 'you meant to type.', '', 'look in the mirror.', ''];
const COLS = 20;                       // characters to the right-hand margin
const BELL_AT = 4;                     // the bell rings this many characters before the end of a line
const TRAVEL = 0.2;                    // how far the carriage moves over a full line, metres
const RETURN = 0.42;                   // seconds for the carriage to be thrown back

const GOLD = '#d9b24a';

/** A row of round keys seen from above: nickel rings, white glass, a black letter in each. */
function keyRowTex(letters) {
  const n = letters.length, S = 16;
  const c = canvas(n * S, S), g = c.getContext('2d');
  g.fillStyle = '#0c0c0d'; g.fillRect(0, 0, c.width, S);
  g.font = `bold 9px ${MONO_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  [...letters].forEach((ch, i) => {
    const x = i * S + S / 2;
    g.fillStyle = '#9b9b93'; g.beginPath(); g.arc(x, S / 2, 7, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e9e4d2'; g.beginPath(); g.arc(x, S / 2, 5.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#16161a'; g.fillText(ch, x, S / 2 + 0.5);
  });
  return toTexture(c, false);
}

/** The type basket: the bars lying in their half-circle, seen from the front. */
function basketTex() {
  const c = canvas(96, 48), g = c.getContext('2d');
  g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, 96, 48);
  g.strokeStyle = '#8f8f88'; g.lineWidth = 1;
  for (let i = 0; i <= 26; i++) {
    const a = Math.PI * (0.06 + (0.88 * i) / 26);
    g.beginPath(); g.moveTo(48 - Math.cos(a) * 44, 3 + Math.sin(a) * 40); g.lineTo(48 - Math.cos(a) * 13, 3 + Math.sin(a) * 11); g.stroke();
  }
  g.strokeStyle = '#3c3c3e'; g.lineWidth = 3; g.beginPath(); g.arc(48, 3, 44, 0.05, Math.PI - 0.05); g.stroke();
  return toTexture(c, false);
}

/** The front of the frame: black enamel, gold lining, the model number. */
function frontTex() {
  const c = canvas(128, 24), g = c.getContext('2d');
  g.fillStyle = '#0a0a0b'; g.fillRect(0, 0, 128, 24);
  g.strokeStyle = GOLD; g.lineWidth = 1; g.strokeRect(3.5, 3.5, 121, 17);
  g.fillStyle = GOLD; g.font = `bold 13px Georgia, "Times New Roman", serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('STANDARD  No. 5', 64, 12.5, 108);
  return toTexture(c, false);
}

/**
 * Builds the typewriter with its base on the surface at frame point (x, y, d), keys toward
 * `facing` ('+x', '-x', '+d' or '-d'). Returns { tick(dt), type(), typed, pos }.
 */
export function buildTypewriter(f, game, x, y, d, facing) {
  const z = f.zone;
  const toward = f.N(facing);                                     // from the machine to the typist
  const right = V(0, 0, 0).crossVectors(UP, toward).normalize();  // the typist's right
  const o = f.P(x, y, d);
  const at = (r, h, t) => V(o.x, o.y + h, o.z).addScaledVector(right, r).addScaledVector(toward, t);
  const local = (r, h, t) => V(0, h, 0).addScaledVector(right, r).addScaledVector(toward, t);
  const BLACK = { cell: 99, emit: 0.3, tint: [1.5, 1.5, 1.6] };            // enamel: the 'dark' texture, lifted a little
  const NICKEL = { cell: 99, emit: 0.3, tint: [1.2, 1.2, 1.25], tile: 0.6 };

  // ── the frame, which stays where it is ──────────────────────
  const b = z.b;
  const box = (map, r, h, t, w, hh, len, opt) => b.box(map, at(r, h + hh / 2, t), w, hh, len, right, toward, opt);
  box(tex('dark'), 0, 0, 0.0, 0.42, 0.05, 0.44, BLACK);                          // base
  for (const s of [-1, 1]) {
    box(tex('dark'), s * 0.195, 0.05, -0.08, 0.03, 0.15, 0.26, BLACK);          // the open sides
    box(tex('dark'), s * 0.13, 0.2, -0.045, 0.085, 0.022, 0.085, { ...BLACK, tint: [1.1, 0.5, 0.45] });   // ribbon spools
    box(tex('metal'), s * 0.13, 0.222, -0.045, 0.02, 0.012, 0.02, NICKEL);
  }
  box(tex('dark'), 0, 0.05, -0.2, 0.42, 0.15, 0.03, BLACK);                      // back
  box(tex('dark'), 0, 0.05, 0.035, 0.42, 0.105, 0.02, { ...BLACK, faces: { '+z': { map: frontTex(), emit: 0.75, tint: [1, 1, 1], mat: { affine: 0 } } } });   // front rail, with its lining
  // the basket, tilted up toward whoever is typing
  const tilt = V(0, 0, 0).copy(UP).multiplyScalar(0.82).addScaledVector(toward, 0.57).normalize();
  b.rect(basketTex(), at(0, 0.165, -0.035), tilt, V(0, 0, 0).copy(UP).multiplyScalar(0.57).addScaledVector(toward, -0.82).normalize(), 0.3, 0.15,
    { cell: 99, emit: 0.55, mat: { affine: 0 } });
  // four rows of keys stepping down to the space bar
  const ROWS = ['234567890-', 'QWERTYUIOP', 'ASDFGHJKL;', 'ZXCVBNM,.?'];
  const rows = ROWS.map((letters, j) => {
    const w = 0.36, len = 0.04;
    const g = dynamicMesh((kb) => {
      kb.box(tex('dark'), V(0, -0.006, 0), w, 0.012, len, right, toward, { ...BLACK, skip: '+y' });
      // the key tops, the right way up for whoever is sitting at them
      kb.rect(keyRowTex(letters), V(0, 0, 0), UP, toward.clone().negate(), w, len, { cell: 99, emit: 0.7, mat: { affine: 0 } });
    }, { light: z.light });
    const rest = at((j % 2) * 0.008 - 0.004, 0.152 - j * 0.03, 0.07 + j * 0.044);
    g.position.copy(rest); z.group.add(g);
    return { g, rest, press: 0 };
  });
  const bar = dynamicMesh((kb) => { kb.box(tex('dark'), V(0, -0.006, 0), 0.24, 0.012, 0.03, right, toward, BLACK); }, { light: z.light });
  const barRest = at(0, 0.058, 0.07 + 4 * 0.044);
  bar.position.copy(barRest); z.group.add(bar);
  const space = { g: bar, rest: barRest, press: 0 };

  // ── the carriage, which does not ────────────────────────────
  const PW = 128, PH = 144, LH = 15, FIRST_X = 9, CW = 5.5;
  const sheet = canvas(PW, PH), paperTex = toTexture(sheet, false);
  const carriage = dynamicMesh((cb) => {
    const cbox = (map, r, h, t, w, hh, len, opt) => cb.box(map, local(r, h + hh / 2, t), w, hh, len, right, toward, opt);
    cbox(tex('dark'), 0, 0.2, -0.13, 0.54, 0.035, 0.13, BLACK);                               // the rails it rides on
    cbox(tex('dark'), 0, 0.235, -0.13, 0.46, 0.07, 0.07, { ...BLACK, tint: [0.75, 0.75, 0.8], emit: 0.2 });   // platen
    for (const s of [-1, 1]) cbox(tex('metal'), s * 0.255, 0.24, -0.13, 0.03, 0.06, 0.06, NICKEL);            // its knobs
    cbox(tex('metal'), 0, 0.3, -0.092, 0.44, 0.008, 0.008, NICKEL);                           // paper bail
    cbox(tex('metal'), -0.275, 0.26, -0.06, 0.012, 0.012, 0.15, NICKEL);                      // the return lever
    cbox(tex('dark'), 0, 0.235, -0.185, 0.4, 0.085, 0.012, BLACK);                            // paper table
    // the sheet, leaning back out of the platen
    const lean = V(0, 0, 0).copy(toward).multiplyScalar(0.94).addScaledVector(UP, 0.34).normalize();
    const up = V(0, 0, 0).copy(UP).multiplyScalar(0.94).addScaledVector(toward, -0.34).normalize();
    cb.rect(paperTex, local(0, 0.3, -0.155).addScaledVector(up, 0.17), lean, up, 0.3, 0.34, { cell: 99, emit: 0.8, mat: { affine: 0, doubleSide: true } });
  }, { light: z.light });
  z.group.add(carriage);

  // the type bar that has just struck: one thin bar, shown for an instant
  const slug = dynamicMesh((kb) => {
    const a = local(0, 0.17, -0.02), c2 = local(0, 0.285, -0.1);
    const mid = a.clone().add(c2).multiplyScalar(0.5), dir = c2.clone().sub(a);
    const len = dir.length(); dir.normalize();
    const side = V(0, 0, 0).crossVectors(dir, right).normalize();
    kb.rect(tex('metal'), mid, side, dir, 0.012, len, { cell: 99, emit: 0.6, mat: { affine: 0, doubleSide: true } });
  }, { light: z.light });
  slug.position.copy(o); slug.visible = false; z.group.add(slug);

  // ── the page ────────────────────────────────────────────────
  // done lines scroll up off the top; the line being typed sits just above the platen
  const done = [];
  let line = 0, col = 0, cur = '';
  const jig = [];                                              // each letter lands a little off, as they do
  function draw() {
    const g = sheet.getContext('2d');
    g.fillStyle = '#ddd6c0'; g.fillRect(0, 0, PW, PH);
    g.fillStyle = 'rgba(120,100,60,0.18)'; g.fillRect(0, 0, PW, 2); g.fillRect(0, 0, 2, PH); g.fillRect(PW - 2, 0, 2, PH);
    g.font = `bold 10px ${MONO_FONT}`; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    const rowsShown = [...done.slice(-8), { t: cur, j: jig }];
    rowsShown.forEach((row, i) => {
      const yy = PH - 10 - (rowsShown.length - 1 - i) * LH;
      [...row.t].forEach((ch, k) => {
        g.fillStyle = `rgba(22,22,30,${0.72 + ((row.j[k] || 0) & 3) * 0.08})`;
        g.fillText(ch, FIRST_X + k * CW, yy + (((row.j[k] || 0) >> 2) & 1));
      });
    });
    paperTex.needsUpdate = true;
  }
  draw();

  const st = { carriage: 0, from: 0, ret: 0, slug: 0, typed: 0 };
  const carriageAt = (c) => 0.1 - (Math.min(COLS, c) / COLS) * TRAVEL;     // it starts over to the right, and steps left
  st.carriage = carriageAt(0);

  function newline() {
    done.push({ t: cur, j: jig.slice() });
    cur = ''; jig.length = 0; col = 0;
    line = (line + 1) % LINES.length;
    st.from = st.carriage; st.ret = RETURN;
    game.sfx.typeReturn();
    draw();
    // the line just finished stays up a moment, so it can be read
    const last = done[done.length - 1].t;
    game.ui.caption(last || null, { hold: 3 });
  }

  /** One keystroke. */
  function type() {
    if (st.ret > 0) return;                                    // the carriage is still on its way back
    const text = LINES[line];
    st.typed++;
    if (col >= text.length) { newline(); return; }             // end of the line: the lever, not a key
    const ch = text[col];
    cur += ch; jig.push(Math.floor(Math.random() * 8)); col++;
    const key = ch === ' ' ? space : rows[Math.max(0, ROWS.findIndex((r) => r.includes(ch.toUpperCase())))];
    key.press = 1;
    if (ch !== ' ') st.slug = 0.07;
    game.sfx.typeKey(ch === ' ');
    if (col === text.length - BELL_AT) game.sfx.typeBell();      // the margin is coming
    draw();
    // the page is too small to read from where you stand, so the line is on the picture as well
    game.ui.caption(`${cur}_`, { hold: 4 });
  }

  const target = f.hit(...(() => { const c = f.toLocal(at(0, 0, 0.02)); return [c.x, y + 0.2, c.d]; })(),
    facing[1] === 'x' ? 0.56 : 0.62, 0.5, facing[1] === 'x' ? 0.62 : 0.56, {
      label: 'Typewriter', verb: 'TYPE', range: 2.6,
      onUse() { type(); this.quiet = true; },                  // once you are typing, the label is in the way
    });

  const centre = at(0, 0.2, 0);
  return {
    type, target, pos: centre,
    get typed() { return st.typed; },
    get text() { return [...done.map((r) => r.t), cur]; },
    tick(dt) {
      for (const k of [...rows, space]) {
        if (k.press <= 0) continue;
        k.press = Math.max(0, k.press - dt * 9);
        k.g.position.y = k.rest.y - 0.009 * Math.min(1, k.press * 2);
      }
      if (st.slug > 0) { st.slug -= dt; slug.visible = st.slug > 0; }
      if (st.ret > 0) {
        st.ret = Math.max(0, st.ret - dt);
        const u = 1 - st.ret / RETURN;
        st.carriage = st.from + (carriageAt(0) - st.from) * (1 - (1 - u) ** 2);
      } else {
        st.carriage += (carriageAt(col) - st.carriage) * Math.min(1, dt * 30);
      }
      carriage.position.copy(o).addScaledVector(right, st.carriage);
      if (target.quiet && game.player.pos.distanceTo(centre) > 3.2) target.quiet = false;
    },
  };
}
