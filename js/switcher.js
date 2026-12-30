// switcher.js — the vision mixer beside the sound desk in the AV room. Two sources
// (the floor camera, and a slide), two buses: PROGRAM is what the big screen behind
// the stage shows, PREVIEW is what is lined up next. A red button per source puts it
// on program, a green one on preview, and CUT swaps the two. The little monitor on
// top is the multiview: preview on the left in a green frame, program on the right
// in a red one.
import { UP } from './build.js';
import { tex, canvas, toTexture, UI_FONT } from './textures.js';

const WIDTH = 0.8, LEN = 0.34;          // the button panel, in metres: across, and up the slope
const RAKE = (20 * Math.PI) / 180;
const PX = 256;                         // texture pixels per metre
// buttons, on the panel: [x0, x1] across from its middle, [v0, v1] up the slope
const COLS = [[-0.2, -0.04], [0, 0.16]];
const ROWS = { pgm: [0.19, 0.3], pvw: [0.04, 0.15] };
const CUT = { x: [0.22, 0.37], v: [0.04, 0.3] };
// the multiview: a screen of SCREEN metres with two windows of WIN metres
const SCREEN = [0.72, 0.36], WIN = [0.33, 0.147], WIN_X = 0.178, WIN_Y = 0.035, MPX = 300;

/** The slide: a title, and at the bottom who wrote it. Same shape as the camera's picture. */
export function slideTex(title, author) {
  const w = 288, h = 128, c = canvas(w, h), g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1a2fc4'); sky.addColorStop(1, '#030a4a');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  // the template: a band down the left, and a rule under the title
  const band = g.createLinearGradient(0, 0, 0, h);
  band.addColorStop(0, '#ffd23a'); band.addColorStop(1, '#c2410c');
  g.fillStyle = band; g.fillRect(0, 0, 14, h);
  g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(14, 0, 3, h);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const cx = (w + 17) / 2;
  g.font = `bold 23px ${UI_FONT}`;
  title.forEach((line, i) => {
    const y = 36 + i * 28;
    g.fillStyle = '#000a30'; g.fillText(line, cx + 2, y + 2, w - 40);
    g.fillStyle = '#ffe94a'; g.fillText(line, cx, y, w - 40);
  });
  g.fillStyle = '#ffd23a'; g.fillRect(40, 81, w - 63, 2);
  g.font = `italic 15px ${UI_FONT}`;
  g.fillStyle = '#000a30'; g.fillText(author, cx + 1, 107);
  g.fillStyle = '#ffffff'; g.fillText(author, cx, 106);
  return toTexture(c, false);
}

/**
 * Builds the switcher into frame `f` with its front edge centred at (x, d) and the
 * operator on the -d side. `sources`: [{ name, label, texture }, { ... }].
 * `onProgram(source)` is called whenever what is on program changes.
 */
export function buildSwitcher(f, game, x, d, sources, onProgram) {
  const dark = tex('dark');
  const st = { pgm: 0, pvw: 1, flash: 0 };
  const d0 = d + 0.03, y0 = 0.86;
  const run = LEN * Math.cos(RAKE), rise = LEN * Math.sin(RAKE);

  f.box(dark, x, 0, d + 0.3, 0.84, 0.84, 0.6, { solid: true, tint: [1.6, 1.6, 1.6] });
  f.panel(dark, x, 0.85, d0 - 0.001, '-d', WIDTH, 0.02, { tint: [2, 2, 2] });
  for (const s of [-1, 1]) {
    const cx = x + s * (WIDTH / 2 + 0.001);
    f.b.tri(tex('wood'), f.P(cx, 0.84, d0), f.P(cx, 0.84, d0 + run), f.P(cx, y0 + rise, d0 + run), f.N(s > 0 ? '+x' : '-x'), { planar: 0.6 });
  }

  // the button panel: its normal leans back toward the operator, `up` runs up the slope
  const n = f.N('-d').multiplyScalar(Math.sin(RAKE)).addScaledVector(UP, Math.cos(RAKE));
  const up = f.N('+d').multiplyScalar(Math.cos(RAKE)).addScaledVector(UP, Math.sin(RAKE));
  const mid = f.P(x, y0, d0).addScaledVector(up, LEN / 2);
  const W = Math.round(WIDTH * PX), H = Math.round(LEN * PX);
  const base = canvas(W, H), glow = canvas(W, H);
  const baseTex = toTexture(base, false), glowTex = toTexture(glow, false);
  f.b.rect(baseTex, mid, n, up, WIDTH, LEN, { cell: 0.5, emit: 0.2, mat: { affine: 0 } });
  f.b.rect(glowTex, mid.clone().addScaledVector(n, 0.004), n, up, WIDTH, LEN, { cell: 99, emit: 1, mat: { affine: 0 } });
  const X = (sx) => Math.round((sx + WIDTH / 2) * PX), Y = (sv) => Math.round((LEN - sv) * PX);
  const key = (g, xs, vs, fill, text, ink) => {
    const px = X(xs[0]), py = Y(vs[1]), w = X(xs[1]) - px, h = Y(vs[0]) - py;
    g.fillStyle = fill; g.fillRect(px, py, w, h);
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(px, py, w, 2); g.fillRect(px, py, 2, h);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(px, py + h - 2, w, 2); g.fillRect(px + w - 2, py, 2, h);
    g.fillStyle = ink; g.font = `bold 11px ${UI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, px + w / 2, py + h / 2 + 1);
  };
  function draw() {
    const g = base.getContext('2d'), l = glow.getContext('2d');
    g.fillStyle = '#1b1c20'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#101114'; g.fillRect(0, 0, W, 3); g.fillRect(0, H - 3, W, 3);
    l.clearRect(0, 0, W, H);
    g.font = `bold 11px ${UI_FONT}`; g.textAlign = 'right'; g.textBaseline = 'middle';
    g.fillStyle = '#d06a60'; g.fillText('PGM', X(COLS[0][0]) - 7, (Y(ROWS.pgm[0]) + Y(ROWS.pgm[1])) / 2 + 1);
    g.fillStyle = '#62c07a'; g.fillText('PVW', X(COLS[0][0]) - 7, (Y(ROWS.pvw[0]) + Y(ROWS.pvw[1])) / 2 + 1);
    sources.forEach((s, i) => {
      key(g, COLS[i], ROWS.pgm, '#40100d', s.name, '#a8605a');
      key(g, COLS[i], ROWS.pvw, '#0d3517', s.name, '#5c9a6a');
      if (st.pgm === i) key(l, COLS[i], ROWS.pgm, '#ff2a1c', s.name, '#ffffff');      // on air
      if (st.pvw === i) key(l, COLS[i], ROWS.pvw, '#22e04e', s.name, '#062a0e');      // lined up
    });
    key(g, CUT.x, CUT.v, '#55585f', 'CUT', '#e6e8ec');
    if (st.flash > 0) key(l, CUT.x, CUT.v, '#f4f4f0', 'CUT', '#101010');
    baseTex.needsUpdate = glowTex.needsUpdate = true;
  }

  // the multiview monitor, standing behind the buttons
  const md = d0 + run + 0.06;
  f.box(dark, x, 0.84, md + 0.06, 0.8, 0.58, 0.12, { cell: 99, tint: [1.7, 1.7, 1.8] });
  const SY = 1.2;                                             // the middle of its screen
  const mv = canvas(Math.round(SCREEN[0] * MPX), Math.round(SCREEN[1] * MPX));
  const mvTex = toTexture(mv, false);
  f.panel(mvTex, x, SY, md - 0.001, '-d', SCREEN[0], SCREEN[1], { emit: 1, mat: { affine: 0 } });
  const wins = [-1, 1].map((s) => {
    const p = f.dynPanel(sources[0].texture, x + s * WIN_X, SY + WIN_Y, md - 0.004, '-d', WIN[0], WIN[1], { tint: [1.35, 1.35, 1.45] });
    p.mesh.layers.set(2);                                     // a camera never films a screen it feeds
    return p;
  });
  function drawMultiview() {
    const g = mv.getContext('2d'), w = mv.width, h = mv.height;
    g.fillStyle = '#050506'; g.fillRect(0, 0, w, h);
    [[-1, '#22e04e', 'PVW', st.pvw], [1, '#ff2a1c', 'PGM', st.pgm]].forEach(([s, ink, bus, src]) => {
      const cx = w / 2 + s * WIN_X * MPX, cy = h / 2 - WIN_Y * MPX, ww = WIN[0] * MPX, wh = WIN[1] * MPX;
      g.fillStyle = ink; g.fillRect(Math.round(cx - ww / 2) - 3, Math.round(cy - wh / 2) - 3, Math.round(ww) + 6, Math.round(wh) + 6);
      g.fillStyle = '#000'; g.fillRect(Math.round(cx - ww / 2), Math.round(cy - wh / 2), Math.round(ww), Math.round(wh));
      g.font = `bold 15px ${UI_FONT}`; g.textBaseline = 'middle';
      g.fillStyle = ink; g.textAlign = 'left'; g.fillText(bus, cx - ww / 2, cy + wh / 2 + 17);
      g.fillStyle = '#d4d6da'; g.textAlign = 'right'; g.fillText(sources[src].name, cx + ww / 2, cy + wh / 2 + 17);
    });
    mvTex.needsUpdate = true;
  }

  function show(cut) {
    wins[0].setMap(sources[st.pvw].texture);
    wins[1].setMap(sources[st.pgm].texture);
    draw(); drawMultiview();
    if (cut) onProgram(sources[st.pgm]);
  }
  function press(fn, cut) {
    const was = st.pgm;
    fn();
    game.sfx.click();
    show(st.pgm !== was);
    if (cut && st.pgm !== was) game.sfx.thunk();
  }

  // the buttons, where a click can find them
  const at = (xs, vs) => {
    const sx = (xs[0] + xs[1]) / 2, sv = (vs[0] + vs[1]) / 2;
    return [x + sx, y0 + sv * Math.sin(RAKE) + 0.01, d0 + sv * Math.cos(RAKE), xs[1] - xs[0] + 0.03, 0.09, (vs[1] - vs[0]) * Math.cos(RAKE) + 0.03];
  };
  const hits = {};
  sources.forEach((s, i) => {
    hits['pgm' + i] = f.hit(...at(COLS[i], ROWS.pgm), {
      label: `${s.label} to PROGRAM`, verb: 'PRESS', range: 2.8, id: 'sw-pgm' + i, onUse: () => press(() => { st.pgm = i; }),
    });
    hits['pvw' + i] = f.hit(...at(COLS[i], ROWS.pvw), {
      label: `${s.label} to PREVIEW`, verb: 'PRESS', range: 2.8, id: 'sw-pvw' + i, onUse: () => press(() => { st.pvw = i; }),
    });
  });
  hits.cut = f.hit(...at(CUT.x, CUT.v), {
    label: 'CUT (swap program and preview)', verb: 'PRESS', range: 2.8, id: 'sw-cut',
    onUse: () => press(() => { [st.pgm, st.pvw] = [st.pvw, st.pgm]; st.flash = 0.18; }, true),
  });

  show(true);
  return {
    hits, state: st, pos: f.P(x, 1.05, d0 + 0.2),
    tick(dt) {
      if (st.flash > 0) { st.flash -= dt; if (st.flash <= 0) draw(); }
    },
  };
}
