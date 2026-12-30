// rooms.js — one room per section of the portfolio. Each builder lays out geometry
// in the spoke's local frame (x sideways, y up, d outward; the room starts at d = 5)
// and returns { tick, onEnter, onLeave } for whatever happens in there.
import { dynamicMesh, V, UP } from './build.js';
import { tex, textTex, windowTex, imageTex, LINK_BLUE, LINK_VISITED, VHS_FONT, MONO_FONT } from './textures.js';
import { MESSAGES, AUDIO } from './data.js';
import { buildDesk } from './desk.js';
import { buildSwitcher, slideTex } from './switcher.js';
import { Flock } from './geese.js';
import { Robots } from './robots.js';
import { Spiders, HOLD } from './spiders.js';
import { Reel } from './reel.js';
import { buildPiano } from './piano.js';
import { buildTypewriter } from './typewriter.js';

const DOOR_H = 2.6;
const D0 = 5;
const SIGN = { emit: 1, mat: { affine: 0 } };
const FLAT = { mat: { affine: 0 } };

// ── shared props ─────────────────────────────────────────────
function chair(f, x, d, tint = [0.9, 0.45, 0.45], dir = 1) {
  f.box(tex('dark'), x, 0, d, 0.46, 0.46, 0.46, { tint, cell: 99 });
  f.box(tex('dark'), x, 0.46, d - 0.2 * dir, 0.46, 0.52, 0.07, { tint, cell: 99 });
}

function fit(p, maxW, maxH) {
  const a = p.w / p.h;
  let w = maxW, h = w / a;
  if (h > maxH) { h = maxH; w = h * a; }
  return [w, h];
}

function framed(f, map, x, y, d, facing, w, h, o = {}) {
  f.panel(tex('black'), x, y, d, facing, w + 0.14, h + 0.14, { lift: 0.012, emit: 0.05 });
  f.panel(map, x, y, d, facing, w, h, { lift: 0.03, emit: 0.2, ...FLAT, ...o });
}

/** Blue underlined link text on a surface. Turns purple once its url has been opened. */
function linkSign(f, game, url, text, x, y, d, facing, w, h, topt = {}) {
  const t = textTex(text, {
    w: 256, h: Math.round((256 * h) / w), size: 26, color: LINK_BLUE, underline: true, bg: '#0a0a0a', ...topt,
  });
  f.panel(t.texture, x, y, d, facing, w, h, { ...SIGN, lift: 0.02 });
  if (url) game.state.watchLink(url, (v) => t.redraw({ color: v ? LINK_VISITED : LINK_BLUE }));
  return t;
}

function caption(f, text, x, y, d, facing, w) {
  const t = textTex(text, { w: 320, h: 36, size: 17, font: MONO_FONT, weight: 'normal', color: '#8a8a8a', bg: '#0b0b0b' });
  f.panel(t.texture, x, y, d, facing, w, (w * 36) / 320, { ...SIGN, lift: 0.02 });
}

/** An alert a few seconds from now, unless the player has already left the room. */
function say(game, zone, secs, text) {
  game.later(secs, () => { if (game.zone === zone.id) game.alert(text); });
}


// ── 0 · AV — the ballroom, after everyone left ───────────────
function av(f, sec, world, game) {
  const z = f.zone;
  z.b.ambient = [0.05, 0.045, 0.04];
  z.fog = { color: [0, 0, 0], near: 3, far: 17 };
  f.shell({
    x0: -4.5, x1: 4.5, d0: D0, d1: 15, h: 3.6,
    wall: tex('wallpaper'), floor: tex('carpet'), ceil: tex('ceiling'), gaps: { near: [-1, 1, DOOR_H] },
  });
  f.light(0, 3.2, 9.5, [1, 0.82, 0.55], 0.45, 9);
  f.light(0, 2.2, 13.0, [0.3, 0.45, 1], 0.9, 8);
  f.light(-4, 2.6, 10.4, [1, 0.9, 0.7], 0.7, 3.8);

  // stage and its screen
  f.box(tex('wood'), 0, 0, 14.1, 6.4, 0.4, 1.8, { solid: true });
  const slide = slideTex(['How to make incredible', 'insurance profits'], '- probably an LLM');
  const screen = f.dynPanel(slide, 0, 2.15, 14.95, '-d', 5.2, 2.3, { tint: [1.5, 1.5, 1.7] });
  screen.mesh.layers.set(2);                 // cameras never film the screen they feed
  const blank = f.dynPanel(tex('white'), 0, 2.15, 14.95, '-d', 5.2, 2.3, { tint: [0.5, 0.55, 0.75] });
  blank.mesh.layers.set(1);                  // what they see in its place is a pale blank, not a hole in the wall
  for (const [x, y, w, h] of [[0, 3.34, 5.36, 0.08], [0, 0.96, 5.36, 0.08], [-2.64, 2.15, 0.08, 2.46], [2.64, 2.15, 0.08, 2.46]]) {
    f.panel(tex('metal'), x, y, 14.95, '-d', w, h, { emit: 0.4, tint: [1.25, 1.25, 1.3], mat: { affine: 0 } });     // its frame
  }
  f.light(0, 3.3, 13.4, [1, 0.93, 0.78], 0.8, 4.2);      // and a wash on whoever is speaking

  for (const d of [9.3, 10.7]) {
    for (let x = -2.5; x <= 2.51; x += 1) chair(f, x, d);
    f.block(0, d - 0.05, 5.6, 0.6);
  }

  // front-of-house desk: it works (see desk.js and mixer.js)
  const desk = buildDesk(f, game, -2.9, 6.1);
  f.light(-2.9, 1.9, 6.2, [0.6, 0.8, 1], 0.6, 3);

  // the two photographs
  const sizes = [[1.2, 1.6], [1.9, 1.425]];
  const ds = [9.0, 11.9];
  sec.photos.forEach((p, i) => {
    framed(f, imageTex(p.thumb), -4.48, 1.75, ds[i], '+x', sizes[i][0], sizes[i][1]);
    caption(f, p.caption, -4.48, 1.75 - sizes[i][1] / 2 - 0.2, ds[i], '+x', 1.5);
    f.hit(-4.3, 1.6, ds[i], 0.5, 2.1, sizes[i][0] + 0.3, {
      label: p.caption, verb: 'VIEW',
      onUse: () => game.ui.openImage(sec.photos, i),
    });
  });

  // the floor camera
  const CX = 2.7, CD = 7.2;
  f.box(tex('dark'), CX, 0, CD, 0.1, 1.4, 0.1, { cell: 99 });
  f.block(CX, CD, 0.5, 0.5);
  const head = dynamicMesh((b) => {
    b.box(tex('dark'), V(0, 0, 0), 0.3, 0.26, 0.6, V(1, 0, 0), V(0, 0, 1), { cell: 99, tint: [1.5, 1.5, 1.6] });
    b.box(tex('black'), V(0, 0, -0.38), 0.18, 0.18, 0.18, V(1, 0, 0), V(0, 0, 1), { cell: 99 });
    b.rect(tex('red'), V(0.1, 0.1, -0.301), V(0, 0, -1), UP, 0.045, 0.045, { emit: 1, cell: 99 });
  }, { light: z.light });
  head.position.copy(f.P(CX, 1.53, CD));
  z.group.add(head);
  const tally = head.children.find((m) => m.material.uniforms.map.value === tex('red'));

  // Somebody is giving a talk to the empty chairs: up and down the stage, in front of
  // the screen. The floor camera is on them, not on you, and follows them as they go.
  const STAGE_Y = 0.4, STAGE_D = 14.0, REACH = 2.35;
  const speaker = dynamicMesh((b) => {
    b.rect(tex('figure'), V(0, 1.2, 0), V(0, 0, 1), UP, 0.96, 2.4, { emit: 1, cell: 99, mat: { affine: 0, doubleSide: true } });
  });
  z.group.add(speaker);
  const st = { heard: false, dim: 0, x: -1.2, dir: 1, pause: 0, phase: 0, seen: false };
  const stand = () => {
    speaker.position.copy(f.P(st.x, STAGE_Y + Math.abs(Math.sin(st.phase)) * 0.03, STAGE_D));
    if (game.player) world.face(speaker, game.player.pos);         // (the room is built before there is anybody to face)
  };
  stand();
  head.rotation.y = Math.atan2(-(speaker.position.x - head.position.x), -(speaker.position.z - head.position.z));

  const feed = world.addFeed({
    w: 144, h: 64, fov: 25, fps: 8, body: true,           // if you walk into the shot, you are in it
    update: (cam) => {
      if (game.zone !== z.id) return false;
      // it sees whatever the housing is pointed at
      const hp = head.position, ry = head.rotation.y, range = 7.5;
      cam.position.copy(hp);
      cam.lookAt(hp.x - Math.sin(ry) * range, STAGE_Y + 1.28, hp.z - Math.cos(ry) * range);
      head.visible = false;                   // the camera does not film its own housing
      world.face(speaker, cam.position);      // to the lens, the speaker is facing the lens
      return true;
    },
    after: () => { head.visible = true; world.face(speaker, game.player.pos); },
  });

  // the vision mixer, beside the sound desk: camera or slide, to the screen behind the stage
  const switcher = buildSwitcher(f, game, -1.26, 6.1, [
    { name: 'CAM', label: 'Camera', texture: feed.texture },
    { name: 'PPT', label: 'Slide', texture: slide },
  ], (src) => screen.setMap(src.texture));

  return {
    desk, switcher,
    tick(dt, t, loc) {
      // the speaker: back and forth, a pause at each end; but come up to the stage and
      // they stop where they are, and from then on stand wherever you stand
      const close = loc.d > 11.3;
      const was = st.x;
      if (close) {
        const to = Math.max(-REACH - 0.25, Math.min(REACH + 0.25, loc.x));
        st.x += Math.max(-2.2 * dt, Math.min(2.2 * dt, to - st.x));
        if (!st.seen) { st.seen = true; game.fx.glitch(0.45, 0.35); game.sfx.click(); say(game, z, 1.6, MESSAGES[6]); }
      } else if (st.pause > 0) st.pause -= dt;
      else {
        st.x += st.dir * 0.85 * dt;
        if (st.x * st.dir > REACH) { st.x = st.dir * REACH; st.dir = -st.dir; st.pause = 1.2 + ((t * 0.37) % 1) * 1.6; }
      }
      st.phase += Math.abs(st.x - was) * 5.2;
      if (st.x === was) st.phase = 0;
      stand();

      // the camera pans after them, a little late, as an operator would
      const sp = speaker.position, hp = head.position;
      const want = Math.atan2(-(sp.x - hp.x), -(sp.z - hp.z));
      head.rotation.y += Math.max(-1.1 * dt, Math.min(1.1 * dt, (want - head.rotation.y) * Math.min(1, dt * 2.2)));
      tally.visible = switcher.state.pgm === 0 ? true : t % 1.2 < 0.6;      // steady red while it is on program
      switcher.tick(dt);

      const mixer = game.mixer;
      mixer.update(dt, desk.pos.distanceTo(game.player.eye));
      desk.tick(dt);
      // the channel with no label: leave it up for a few seconds and it answers
      if (!st.heard && mixer.unknownTime > 4) {
        st.heard = true; st.dim = 2.6;
        mixer.pin = 1.3;
        game.fx.glitch(0.8, 0.5); game.sfx.drone(2.4);
        say(game, z, 0.7, MESSAGES[12]);
      }
      if (st.dim > 0) { st.dim -= dt; z.light.value = st.dim > 0 ? 0.22 : 1; }
    },
    onLeave() { game.mixer.leave(); z.light.value = 1; st.dim = 0; },
  };
}

// ── 1 · Videography — the screening room ─────────────────────
function videography(f, sec, world, game) {
  const z = f.zone;
  z.b.ambient = [0.035, 0.035, 0.045];
  z.fog = { color: [0, 0, 0], near: 3, far: 16 };
  f.shell({
    x0: -4, x1: 4, d0: D0, d1: 14, h: 3.2,
    wall: tex('plaster'), wallOpts: { tint: [0.45, 0.45, 0.55] },
    floor: tex('carpetGrey'), ceil: tex('dark'), gaps: { near: [-1, 1, DOOR_H] },
  });
  f.light(0, 2.0, 12.5, [0.75, 0.82, 1], 1.0, 7.5);
  f.light(0, 1.6, 8.2, [1, 0.9, 0.7], 0.35, 3);

  // projection screen: the reel, on a loop; snow until it is running
  f.panel(tex('white'), 0, 1.85, 13.975, '-d', 4.5, 2.7, { emit: 0.12, tint: [0.3, 0.3, 0.3] });
  const snow = f.dynPanel(world.staticTex.texture, 0, 1.85, 13.95, '-d', 4.2, 2.4, { tint: [0.5, 0.5, 0.56] });
  const picture = f.dynPanel(tex('black'), 0, 1.85, 13.94, '-d', 3.2, 2.4, { tint: [0.95, 0.95, 1] });
  picture.visible = false;
  const reel = (world.reel = new Reel(game, sec.reel.src, AUDIO.reelGain));

  // where the rest of the films are: a card on the wall beside the screen
  f.panel(tex('white'), -2.98, 1.5, 13.985, '-d', 1.18, 0.74, { emit: 0.1, tint: [0.4, 0.4, 0.45] });
  linkSign(f, game, sec.site.url, ['Open', 'matthewjharder.com', 'in a new tab'], -2.98, 1.5, 13.97, '-d', 1.08, 0.64,
    { w: 256, h: 152, size: 27, bg: '#05050f' });
  f.hit(-2.98, 1.5, 13.75, 1.3, 0.9, 0.6, {
    label: sec.site.linkText, verb: 'OPEN', url: sec.site.url, range: 6.5, onUse: () => game.ui.openSite(sec),
  });

  // projector
  f.box(tex('metal'), 0, 0, 8.2, 0.5, 1.05, 0.5, { solid: true });
  f.box(tex('dark'), 0, 1.05, 8.2, 0.45, 0.28, 0.6, { cell: 99, tint: [1.6, 1.6, 1.6] });
  f.panel(tex('lamp'), 0, 1.19, 8.505, '+d', 0.16, 0.16, { emit: 1 });

  // the archive
  f.box(tex('wood'), -3.78, 0, 10, 0.42, 2.3, 6, { solid: true, faces: { '+x': { map: tex('tapes'), tile: [1.0, 1.15] } } });
  f.box(tex('wood'), 3.78, 0, 10, 0.42, 2.3, 6, { solid: true, faces: { '-x': { map: tex('tapes'), tile: [1.0, 1.15] } } });
  for (const x of [-1.8, -0.9, 0.9, 1.8]) chair(f, x, 10.4, [0.7, 0.3, 0.3]);
  f.block(-1.35, 10.35, 1.5, 0.6); f.block(1.35, 10.35, 1.5, 0.6);

  // someone else's shadow on the screen
  const shadow = f.dynPanel(tex('figure'), 1.25, 1.42, 13.9, '-d', 1.05, 2.6);
  shadow.visible = false;
  const st = { phase: 0 };

  return {
    tick(dt, t, loc) {
      z.light.value = 0.86 + 0.14 * Math.sin(t * 23) * Math.sin(t * 7.1);
      // the reel runs for as long as you are in the room, and is heard only between the seats and the screen
      reel.play();
      const showing = reel.showing;
      if (showing !== picture.visible) {
        if (showing) picture.setMap(reel.texture);
        picture.visible = showing; snow.visible = !showing;
      }
      const heard = Math.max(0, Math.min(1, (loc.d - 10.5) / 0.3));
      reel.hear(heard);
      const duck = heard > 0.5 || game.music.playing >= 0;
      if (game.sound.duck !== duck) game.sound.setDuck(duck);
      if (st.phase === 0 && loc.d > 8.8 && loc.d < 10.5 && game.lookDot(f.P(1.25, 1.4, 13.9)) > 0.75) {
        st.phase = 1; shadow.visible = true; game.sfx.drone(1.6);
      } else if (st.phase === 1 && loc.d > 11.3) {
        st.phase = 2; shadow.visible = false; game.fx.glitch(0.8, 0.35); game.sfx.glitch();
      }
    },
    onLeave() {
      z.light.value = 1;
      if (st.phase === 1) { st.phase = 2; shadow.visible = false; }
      reel.pause();
      picture.visible = false; snow.visible = true;
      game.sound.setDuck(game.music.playing >= 0);
    },
  };
}

// ── 2 · Photography — the darkroom ───────────────────────────
function photography(f, sec, world, game) {
  const z = f.zone;
  z.b.ambient = [0.05, 0.012, 0.01];
  z.fog = { color: [0.06, 0, 0], near: 2, far: 13 };
  f.shell({
    x0: -3.5, x1: 3.5, d0: D0, d1: 13, h: 3.0,
    wall: tex('plaster'), wallOpts: { tint: [0.7, 0.6, 0.6] },
    floor: tex('concrete'), ceil: tex('dark'), gaps: { near: [-1, 1, DOOR_H] },
  });
  for (const [x, d] of [[-2.2, 7.6], [2.0, 11.2]]) {
    f.light(x, 2.7, d, [1, 0.07, 0.04], 1.1, 7);
    f.panel(tex('red'), x, 2.99, d, '-y', 0.3, 0.3, { emit: 1 });
  }

  // prints drying on a line
  const LINE = 2.3, WALL = 12.6;
  f.box(tex('white'), 0, LINE, WALL, 6.8, 0.015, 0.015, { cell: 99, tint: [0.5, 0.5, 0.5] });
  const xs = [-2.5, -0.85, 0.85, 2.5];
  const hang = (map, x, w, h, o = {}) => {
    const y = LINE - 0.07 - h / 2;
    f.panel(tex('white'), x, y, WALL, '-d', w + 0.1, h + 0.1, { emit: 0.04, tint: [0.85, 0.85, 0.8] });
    f.panel(map, x, y, WALL, '-d', w, h, { lift: 0.02, emit: 0.12, ...FLAT, ...o });
    f.box(tex('wood'), x, LINE - 0.07, WALL - 0.02, 0.05, 0.11, 0.03, { cell: 99 });
    return y;
  };
  sec.photos.forEach((p, i) => {
    const [w, h] = fit(p, 1.25, 1.3);
    const y = hang(imageTex(p.thumb), xs[i], w, h);
    f.hit(xs[i], y, WALL - 0.15, w + 0.2, h + 0.3, 0.5, {
      label: p.caption, verb: 'VIEW', onUse: () => game.ui.openImage(sec.photos, i),
    });
  });

  // the RAW negative: it will not display in a browser, so it hangs here as a negative
  const ny = hang(imageTex(sec.raw.thumb, { invert: true }), xs[3], 1.25, 0.83, { emit: 0.3 });
  linkSign(f, game, sec.raw.href, sec.raw.linkText, xs[3], ny - 0.65, WALL, '-d', 1.3, 0.2, { size: 22, h: 40 });
  f.hit(xs[3], ny - 0.15, WALL - 0.15, 1.5, 1.5, 0.5, {
    label: sec.raw.linkText, verb: 'OPEN', url: sec.raw.href, onUse: () => game.ui.openRaw(sec),
  });

  // wet bench with three trays
  f.box(tex('metal'), -3.0, 0, 8.6, 0.9, 0.9, 3.0, { solid: true });
  for (const d of [7.6, 8.6, 9.6]) f.box(tex('black'), -3.0, 0.9, d, 0.6, 0.07, 0.75, { cell: 99, emit: 0.05, tint: [2, 0.3, 0.3] });
  // enlarger
  f.box(tex('wood'), 2.95, 0, 7.4, 0.9, 0.85, 1.2, { solid: true });
  f.box(tex('metal'), 2.95, 0.85, 7.8, 0.08, 1.0, 0.08, { cell: 99 });
  f.box(tex('dark'), 2.95, 1.55, 7.45, 0.34, 0.3, 0.4, { cell: 99, tint: [2, 2, 2] });

  // The sitter from the second print, and the one who was always going to take your picture.
  // You look at the prints; you turn to go; he is in your face, and behind him it has a camera up.
  const MAN_W = 0.805, MAN_H = 1.947;
  const cutout = imageTex('images/photography/photo-02-figure.png');
  const flat = (map, w, h, layer, y = h / 2) => {
    const g = dynamicMesh((b) => {
      b.rect(map, V(0, y, 0), V(0, 0, 1), UP, w, h, { emit: 1, cell: 99, mat: { affine: 0, doubleSide: true } });
    });
    g.children[0].layers.set(layer);
    g.visible = false;
    z.group.add(g);
    return g;
  };
  const man = flat(cutout, MAN_W, MAN_H, 2);            // seen by you
  man.children[0].material.depthTest = false;           // nothing in the room gets between you
  man.children[0].renderOrder = 5;
  const manInPrint = flat(cutout, MAN_W, MAN_H, 1);     // seen by the lens
  const taker = flat(tex('figureCamera'), 0.96, 2.4, 0);
  const burst = flat(tex('white'), 0.42, 0.42, 0, 0);
  const LENS = 2.07;                                    // how high it holds the camera

  const st = { phase: 0, dwell: 0, t: 0, arm: false, flashed: false };
  const shot = world.addFeed({
    w: 96, h: 96, fov: 40, fps: 1000, body: true,
    update: (cam) => {
      if (!st.arm) return false;
      st.arm = false;
      const p = game.player.pos, c = taker.position;
      const away = V(p.x - c.x, 0, p.z - c.z), range = Math.max(0.8, away.length());
      away.normalize();
      cam.position.set(c.x + away.x * 0.3, LENS, c.z + away.z * 0.3);
      cam.fov = Math.min(70, (2 * Math.atan(1.2 / range) * 180) / Math.PI);
      cam.updateProjectionMatrix();
      cam.lookAt(p.x, 1.3, p.z);
      // in the picture he is not in front of you
      manInPrint.visible = true;
      manInPrint.position.set(p.x + away.x * 0.45 - away.z * 0.3, 0, p.z + away.z * 0.45 + away.x * 0.3);    // at your shoulder
      world.face(manInPrint, cam.position);
      return true;
    },
    after: () => { manInPrint.visible = false; },
  });
  const print = f.dynPanel(shot.texture, -3.0, 0.985, 9.6, '+y', 0.54, 0.54, { up: '-x', tint: [2.6, 2.2, 2.2] });   // the right way up from the bench
  print.mesh.layers.set(2);
  print.visible = false;
  f.hit(-3.0, 1.0, 9.6, 0.7, 0.4, 0.8, {
    label: 'this file has been accessed before.', verb: 'LOOK', enabled: false, id: 'print',
    onUse: () => { game.fx.glitch(0.5, 0.3); game.sfx.glitch(); game.alert(MESSAGES[8]); },
  });
  const printHit = world.hits[world.hits.length - 1];

  /** Somewhere behind him for it to stand: in view past his shoulder, clear of the furniture. */
  const stand = (loc, fx, fd) => {
    let best = null;
    for (const [dist, lat] of [[4.6, 2.1], [4.6, -2.1], [3.5, 1.6], [3.5, -1.6], [2.6, 1.25], [2.6, -1.25]]) {
      let x = Math.max(-2.9, Math.min(2.9, loc.x + fx * dist - fd * lat));
      const d = Math.max(5.7, Math.min(12.2, loc.d + fd * dist + fx * lat));
      if (x < -2.2 && d > 6.9 && d < 10.3) x = -2.2;          // the wet bench
      if (x > 2.2 && d > 6.6 && d < 8.2) x = 2.2;             // the enlarger
      const vx = x - loc.x, vd = d - loc.d, range = Math.hypot(vx, vd) || 1;
      const off = Math.acos(Math.max(-1, Math.min(1, (vx * fx + vd * fd) / range)));
      const score = Math.abs(off - 0.42) + (range < 2.2 ? 1 : 0) + (off > 0.66 || off < 0.24 ? 1 : 0);
      if (!best || score < best.score) best = { x, d, score };
    }
    return best;
  };
  const clear = () => { man.visible = taker.visible = burst.visible = false; };

  return {
    tick(dt, t, loc) {
      const pl = game.player;
      const fwd = V(-Math.sin(pl.yaw), 0, -Math.cos(pl.yaw));
      const fx = fwd.dot(f.ax), fd = fwd.dot(f.ad);          // fd: +1 looking at the prints, -1 at the way out
      if (st.phase === 0) {
        if (loc.d > 9.4) st.dwell += dt;
        if (st.dwell > 1.6 && (fd < -0.45 || loc.d < 8.2)) {
          st.phase = 1; st.t = 0;
          const at = stand(loc, fx, fd), c = f.P(at.x, 0, at.d);
          taker.position.set(c.x, 0, c.z); taker.visible = true;
          man.visible = true;
          game.sfx.stinger(); game.fx.glitch(0.9, 0.35);
        }
      }
      if (st.phase !== 1) return;
      st.t += dt;
      // he stays in front of you however you turn, and comes in
      const near = 1.02 + 0.8 * Math.max(0, 1 - st.t / 0.16) ** 2;       // close enough to count his fingers
      const shake = st.t < 0.5 ? Math.sin(t * 61) * 0.012 : 0;
      man.position.set(pl.pos.x + fwd.x * near - fwd.z * shake, 0, pl.pos.z + fwd.z * near + fwd.x * shake);
      world.face(man, pl.pos);
      world.face(taker, pl.pos);
      const aim = V(pl.pos.x - taker.position.x, 0, pl.pos.z - taker.position.z).normalize();
      burst.position.set(taker.position.x + aim.x * 0.25, LENS + 0.12, taker.position.z + aim.z * 0.25);
      world.face(burst, pl.pos);
      burst.visible = st.t > 0.82 && st.t < 0.98;
      if (!st.flashed && st.t > 0.88) {
        st.flashed = true; st.arm = true;
        game.fx.flash(); game.sfx.shutter();
        game.later(0.35, () => { print.visible = true; printHit.enabled = true; });
        say(game, z, 2.6, 'They can see your screen.');
      }
      if (st.t > 1.0) { st.phase = 2; clear(); }
    },
    onLeave() { if (st.phase === 1) { st.phase = 2; clear(); } },
  };
}

// ── 3 · Apps — the office ────────────────────────────────────
function apps(f, sec, world, game) {
  const z = f.zone;
  z.b.ambient = [0.04, 0.045, 0.05];
  z.fog = { color: [0, 0, 0], near: 3, far: 16 };
  f.shell({
    x0: -4, x1: 4, d0: D0, d1: 14, h: 2.8,
    wall: tex('plaster'), floor: tex('carpetGrey'), ceil: tex('ceiling'), gaps: { near: [-1, 1, DOOR_H] },
  });
  f.light(0, 2.6, 8.0, [0.8, 0.95, 1], 0.55, 7.5);
  f.light(0, 2.0, 12.4, [0.5, 0.7, 1], 0.8, 5);
  f.panel(tex('lamp'), 0, 2.79, 8.0, '-y', 1.2, 0.3, { emit: 1, tint: [0.8, 0.95, 1] });

  const msg = textTex(['I know', "you're here."], {
    w: 128, h: 96, size: 26, font: VHS_FONT, weight: 'normal', color: '#fff', bg: '#0000aa',
  });
  const monitors = [], seats = [];
  for (const d of [7.2, 9.4, 11.6]) {
    for (const x of [-2.5, 2.5]) {
      f.box(tex('wood'), x, 0, d, 1.7, 0.74, 0.85, { solid: true });
      f.box(tex('beige'), x, 0.74, d - 0.1, 0.56, 0.5, 0.5, { cell: 99 });
      f.box(tex('keys'), x, 0.74, d + 0.27, 0.5, 0.03, 0.18, { cell: 99, tile: 0 });
      monitors.push(f.dynPanel(tex('black'), x, 1.01, d + 0.155, '+d', 0.44, 0.34));
      chair(f, x, d + 0.95, [0.5, 0.55, 0.9], -1);
      seats.push({ x, d: d + 0.95 });
      f.block(x, d + 0.82, 0.5, 0.78);          // whoever is in the chair, and their knees
    }
  }
  // every chair is taken (see robots.js)
  const robots = new Robots(f, seats);

  // the one machine that is still on
  f.box(tex('wood'), 0, 0, 13.35, 2.2, 0.74, 0.9, { solid: true });
  f.box(tex('beige'), 0, 0.74, 13.5, 1.2, 0.95, 0.6, { cell: 99 });
  f.box(tex('keys'), 0, 0.74, 13.02, 0.6, 0.03, 0.2, { cell: 99, tile: 0 });
  const win = windowTex('FRICTION', sec.lines, { link: ['Open getfriction.app', 'in a new tab'] });
  f.panel(win.texture, 0, 1.22, 13.195, '-d', 1.0, 0.75, SIGN);
  game.state.watchLink(sec.site.url, (v) => win.redraw({ visited: v }));
  f.hit(0, 1.2, 13.1, 1.5, 1.3, 0.9, {
    label: sec.site.linkText, verb: 'OPEN', url: sec.site.url, range: 3.8, onUse: () => game.ui.openSite(sec),
  });

  const st = { phase: 0, n: 0, acc: 0, hold: 0 };
  return {
    robots,
    tick(dt, t, loc) {
      robots.update(dt, t, loc, game.player.eye.y);
      // a tired fluorescent tube
      z.light.value = Math.sin(t * 1.3) > 0.985 || Math.sin(t * 31) * Math.sin(t * 2.3) > 0.93 ? 0.35 : 1;
      if (st.phase === 0 && loc.d > 11.4) { st.phase = 1; st.acc = 0.2; }
      if (st.phase === 1) {
        st.acc -= dt;
        if (st.acc <= 0) {
          // they come on one at a time, behind you, farthest first
          monitors[st.n].setMap(msg.texture); game.sfx.click(); st.n++; st.acc = 0.42;
          if (st.n >= monitors.length) { st.phase = 2; st.hold = 9; }
        }
      } else if (st.phase === 2) {
        st.hold -= dt;
        if (st.hold <= 0 || loc.d < 8.6) {
          st.phase = 3; monitors.forEach((m) => m.setMap(tex('black'))); game.sfx.thunk(); game.fx.glitch(0.35, 0.25);
        }
      }
    },
    onLeave() {
      z.light.value = 1;
      if (st.phase === 1 || st.phase === 2) { st.phase = 3; monitors.forEach((m) => m.setMap(tex('black'))); }
    },
  };
}

// ── 4 · Der Danische — restricted ────────────────────────────
function derDanische(f, sec, world, game) {
  const z = f.zone;
  z.b.ambient = [0.04, 0.035, 0.03];
  z.fog = { color: [0.02, 0, 0], near: 2, far: 13 };
  f.shell({
    x0: -1.5, x1: 1.5, d0: D0, d1: 12, h: 2.6,
    wall: tex('concrete'), floor: tex('concrete'), ceil: tex('dark'),
    gaps: { near: [-1, 1, DOOR_H], far: [-0.75, 0.75, 2.2] },
  });
  for (const sx of [-1, 1]) {
    f.panel(tex('hazard'), sx * 1.49, 1.0, 8.5, sx > 0 ? '-x' : '+x', 7, 0.22, { tile: [0.5, 0.22], emit: 0.08 });
  }
  const warn = (text, x, y, d, facing) => {
    const t = textTex(text, {
      w: 256, h: 64, size: 34, font: VHS_FONT, weight: 'normal', color: '#e0b81c', bg: '#0a0a0a', border: '#e0b81c',
    });
    f.panel(t.texture, x, y, d, facing, 1.3, 0.325, { ...SIGN, lift: 0.02 });
  };
  warn('RESTRICTED', -1.49, 1.75, 6.6, '+x');
  warn('ACCESS LOGGED', 1.49, 1.75, 8.6, '-x');
  warn('LEVEL 04', -1.49, 1.75, 10.6, '+x');
  f.light(0, 2.3, 8.5, [1, 0.75, 0.3], 0.5, 6);

  // the cell
  f.shell({
    x0: -2.5, x1: 2.5, d0: 12, d1: 17, h: 2.6,
    wall: tex('metal'), floor: tex('concrete'), ceil: tex('dark'), gaps: { near: [-0.75, 0.75, 2.2] },
  });
  f.light(0, 2.3, 14.5, [1, 0.1, 0.05], 1.0, 6);
  f.panel(tex('red'), 0, 2.59, 14.5, '-y', 0.25, 0.25, { emit: 1 });

  // a television on a crate, and one chair. The television has one tape and plays it round and round:
  // snow until it is running, then the picture, letterboxed, since the tape is wider than the tube.
  f.box(tex('wood'), 0, 0, 16.3, 1.0, 0.5, 0.7, { solid: true });
  f.box(tex('dark'), 0, 0.5, 16.3, 0.95, 0.78, 0.6, { cell: 99, tint: [1.8, 1.8, 1.8] });
  const snow = f.dynPanel(world.staticTex.texture, 0, 0.9, 15.995, '-d', 0.76, 0.57, { tint: [0.6, 0.6, 0.65] });
  const bars = f.dynPanel(tex('black'), 0, 0.9, 15.99, '-d', 0.76, 0.57);
  const picture = f.dynPanel(tex('black'), 0, 0.9, 15.985, '-d', 0.76, (0.76 * 9) / 16, { tint: [1, 1, 1.05] });
  bars.visible = picture.visible = false;
  const tv = (world.tv = new Reel(game, sec.film.src, AUDIO.tvGain));
  // tap it to watch the tape properly, in a window
  const set = f.hit(0, 0.9, 15.8, 1.3, 1.2, 0.8, {
    label: sec.film.title, verb: 'PLAY', url: sec.film.src, range: 4,
    // the room stands still while a window is open, so the set is stopped here; it starts again when you are back
    onUse: () => { tv.pause(); game.ui.openVideo([{ ...sec.film, gain: AUDIO.tvGain }], 0); },
  });
  chair(f, 0, 14.3, [0.6, 0.6, 0.6]);
  f.block(0, 14.3, 0.6, 0.6);

  // and geese, wall to wall. One has the chair, one has the television.
  const flock = new Flock(f, {
    areas: [{ x0: -1.5, x1: 1.5, d0: D0 + 0.3, d1: 12 }, { x0: -2.5, x1: 2.5, d0: 12, d1: 17 }],
    door: { d: 12, x0: -0.75, x1: 0.75 },
    blocks: [{ x: 0, d: 16.3, sx: 1.1, sd: 0.8 }, { x: 0, d: 14.3, sx: 0.6, sd: 0.6 }],
    perches: [{ x: 0.02, y: 0.46, d: 14.37, yaw: -Math.PI / 2 }, { x: 0.05, y: 1.28, d: 16.3, yaw: Math.PI / 2 }],
  });

  const st = { logged: false, aim: 0 };
  return {
    flock,
    tick(dt, t, loc) {
      z.light.value = 0.62 + 0.38 * Math.sin(t * 2.4);    // the beacon
      // its name comes up when you look at the set, then gets out of the way of the picture
      st.aim = game.hot === set ? st.aim + dt : Math.max(0, st.aim - dt * 0.5);
      set.quiet = st.aim > 1.6;
      flock.update(dt, t, loc, game);
      // the television runs for as long as you are in here; it is heard in the cell, not down the corridor
      tv.play();
      const showing = tv.showing;
      if (showing !== picture.visible) {
        if (showing) picture.setMap(tv.texture);
        picture.visible = bars.visible = showing; snow.visible = !showing;
      }
      const heard = Math.max(0, Math.min(1, (loc.d - 12.2) / 1.6));
      tv.hear(heard);
      const duck = heard > 0.5 || game.music.playing >= 0;
      if (game.sound.duck !== duck) game.sound.setDuck(duck);
      if (!st.logged && loc.d > 12.4) {
        st.logged = true;
        game.sfx.buzz();
        game.logAccess();
        say(game, z, 1.8, MESSAGES[5]);
      }
    },
    onLeave() {
      z.light.value = 1; game.player.wade = 0;
      st.aim = 0; set.quiet = false;
      tv.pause();
      picture.visible = bars.visible = false; snow.visible = true;
      game.sound.setDuck(game.music.playing >= 0);
    },
  };
}

// ── 5 · Music — the listening room ───────────────────────────
function music(f, sec, world, game) {
  const z = f.zone;
  z.b.ambient = [0.05, 0.04, 0.03];
  z.fog = { color: [0, 0, 0], near: 3, far: 15 };
  f.shell({
    x0: -4, x1: 4, d0: D0, d1: 13, h: 3.0,
    wall: tex('wallpaper'), wallOpts: { tint: [1, 0.8, 0.7] },
    floor: tex('wood'), ceil: tex('dark'), gaps: { near: [-1, 1, DOOR_H] },
  });
  f.light(0, 2.7, 9, [1, 0.7, 0.4], 0.6, 7.5);
  const kicker = textTex(sec.kicker, { w: 256, h: 40, size: 22, font: MONO_FONT, weight: 'normal', color: '#8a8a8a', bg: '#0b0b0b' });
  f.panel(kicker.texture, 0, 2.3, 12.97, '-d', 1.6, 0.25, SIGN);
  for (const x of [-1.7, 1.7]) {
    f.box(tex('dark'), x, 0, 12.6, 0.85, 1.7, 0.6, { solid: true, tint: [1.4, 1.4, 1.4], faces: { '-z': { map: tex('speaker'), tile: 0 } } });
  }
  // the listening chair
  f.box(tex('dark'), 0, 0, 9.3, 0.9, 0.45, 0.9, { solid: true, tint: [1.3, 0.6, 0.5] });
  f.box(tex('dark'), 0, 0.45, 8.9, 0.9, 0.65, 0.16, { tint: [1.3, 0.6, 0.5] });

  // ...which somebody's dog has taken, along with the headphones. A flat cut-out, like
  // everyone else in the building, and not quite right, like everyone else in the
  // building: 48 x 74 pixels, sixteen colours, the legs too long and the eyes too wide.
  // It nods along while a tape is playing.
  const DOG_W = 0.74, DOG_H = (DOG_W * 74) / 48, DOG_AT = [0, 0.45, 9.42];
  const dog = dynamicMesh((b) => {
    b.rect(imageTex('images/music/dog.png'), V(0, DOG_H / 2, 0), V(0, 0, 1), UP, DOG_W, DOG_H,
      { emit: 1, cell: 99, tint: [0.96, 0.94, 0.92], mat: { affine: 0, doubleSide: true } });
  });
  dog.position.copy(f.P(...DOG_AT));
  z.group.add(dog);
  const pet = { wag: 0 };
  f.hit(DOG_AT[0], 1.05, DOG_AT[2], 0.9, 1.2, 0.9, {
    label: 'The dog (it cannot hear you)', verb: 'PET', range: 3,
    onUse: () => { pet.wag = 0.9; game.sfx.click(); game.ui.note('Good dog.', { hold: 2.5 }); },
  });

  // against the left wall, between the decks: a toy piano, one octave (piano.js)
  const piano = buildPiano(f, game, -3.62, 8.9, '+x');

  // four tape decks, one per recording
  const spots = [[-2.7, 7.3], [2.7, 7.3], [-2.7, 10.5], [2.7, 10.5]];
  const decks = sec.tracks.map((tr, i) => {
    const [x, d] = spots[i];
    f.box(tex('wood'), x, 0, d, 0.85, 0.85, 0.75, { solid: true });
    f.box(tex('dark'), x, 0.85, d, 0.66, 0.2, 0.5, {
      cell: 99, tint: [1.6, 1.6, 1.6], faces: { '+y': { map: tex('deck'), tile: 0, emit: 0.15 } },
    });
    const reels = [-0.124, 0.124].map((ox) => {
      const g = dynamicMesh((b) => {
        b.rect(tex('reel'), V(0, 0, 0), UP, V(0, 0, -1), 0.19, 0.19, { emit: 0.5, cell: 99, mat: { affine: 0 } });
      }, { light: z.light });
      g.position.copy(f.P(x + ox, 1.056, d + 0.07));
      z.group.add(g);
      return g;
    });
    const led = f.dynPanel(tex('red'), x + 0.27, 1.056, d - 0.17, '+y', 0.05, 0.05);
    led.visible = false;
    const sign = linkSign(f, game, null, tr.title, x, 1.52, d + 0.36, '-d', 0.95, 0.26, { h: 70, size: 34 });
    f.box(tex('metal'), x, 1.05, d + 0.37, 0.04, 0.36, 0.02, { cell: 99 });
    f.hit(x, 1.15, d, 1.05, 1.4, 1.0, {
      label: tr.title, verb: 'PLAY',
      onUse: () => { game.music.toggle(i); sign.redraw({ color: LINK_VISITED }); },
    });
    return { reels, led, pos: f.P(x, 1, d), sign, title: tr.title };
  });

  // The tapes are not well (see Music in audio.js). While one is going wrong, so is
  // everything that has to do with it: the lamp, the reels, the name on the deck.
  const NOISE = '#%&@$?/|_=+*';
  const garble = (s, amount) => [...s].map((ch) => (ch !== ' ' && Math.random() < amount ? NOISE[Math.floor(Math.random() * NOISE.length)] : ch)).join('');
  const st = { deck: -1, bad: false, redraw: 0, dark: 0 };
  function settle() {
    if (st.deck < 0) return;
    decks[st.deck].sign.redraw({ lines: decks[st.deck].title });
    if (game.music.playing === st.deck) game.ui.setStatus(`Now playing: ${decks[st.deck].title}`);
    st.deck = -1;
  }

  return {
    tick(dt, t) {
      const m = game.music, was = m.playing;
      const died = m.tick(dt);
      const playing = m.playing, bad = m.amount;
      decks.forEach((dk, i) => {
        const on = playing === i;
        dk.led.visible = on && (bad > 0 ? Math.sin(t * 61) > 0 : t % 0.9 < 0.6);
        if (on) for (const r of dk.reels) r.rotation.y -= dt * 2.6 * m.rate;
      });
      if (playing >= 0) {
        const dist = decks[playing].pos.distanceTo(game.player.pos);
        m.setDistance(dist);
      }
      if (bad > 0 && playing >= 0) {
        if (!st.bad) game.fx.glitch(0.2 + bad * 0.5, Math.min(1.2, m.fault.dur));
        st.redraw -= dt;
        if (st.redraw <= 0) {
          st.redraw = 0.07; st.deck = playing;
          const name = garble(decks[playing].title, 0.25 + bad * 0.5);
          decks[playing].sign.redraw({ lines: name });
          game.ui.setStatus(`Now playing: ${name}`);
        }
      } else if (st.deck >= 0) settle();
      st.bad = bad > 0 && playing >= 0;
      if (died) {
        // the tape gives out: the lamp goes with it for a moment
        st.dark = 0.9;
        game.sfx.thunk(); game.sfx.static(0.5, 0.22); game.fx.glitch(0.9, 0.6);
        decks[was].sign.redraw({ lines: decks[was].title }); st.deck = -1;
        game.ui.note('Tape error.', { hint: 'Press play to start it again.', hold: 5 });
        if (m.deaths === 1) say(game, z, 3.4, MESSAGES[8]);
      }
      if (st.dark > 0) st.dark -= dt;
      z.light.value = st.dark > 0 ? 0.05 : st.bad && Math.sin(t * 43) * Math.sin(t * 17) > 0.15 ? 1 - bad * 0.7 : 1;

      piano.tick(dt);

      // the dog: nodding to whatever is on; twitching when the tape does; very pleased to be patted
      world.face(dog, game.player.pos);
      const beat = t * Math.PI * 2 * 1.9;
      pet.wag = Math.max(0, pet.wag - dt);
      dog.position.y = DOG_AT[1] + (playing >= 0 && !st.bad ? Math.abs(Math.sin(beat / 2)) * 0.035 : Math.sin(t * 1.4) * 0.005);
      dog.rotation.z = pet.wag > 0 ? Math.sin(t * 34) * 0.1 * Math.min(1, pet.wag * 3)
        : st.bad ? (Math.random() - 0.5) * 0.3 * bad
          : playing >= 0 ? Math.sin(beat / 2) * 0.07 : 0;
    },
    onLeave() { game.music.tapeStop(); settle(); st.bad = false; st.dark = 0; z.light.value = 1; },
    pet, piano,
  };
}

// ── 6 · Writing — the psychomanteum ──────────────────────────
// "a small, enclosed area set up with a comfortable chair, dim lighting, and a
// mirror angled so as not to reflect anything but darkness"
function writing(f, sec, world, game) {
  const z = f.zone;
  z.b.ambient = [0.03, 0.025, 0.025];
  z.fog = { color: [0, 0, 0], near: 1.5, far: 9.5 };
  f.shell({
    x0: -2.5, x1: 2.5, d0: D0, d1: 10, h: 2.6,
    wall: tex('curtain'), wallOpts: { tile: [1.4, 2.6] },
    floor: tex('carpet'), floorOpts: { tint: [0.5, 0.5, 0.5] }, ceil: tex('black'),
    gaps: { near: [-1, 1, DOOR_H] },
  });
  // dim lighting
  f.box(tex('wood'), 1.95, 0, 5.9, 0.5, 0.6, 0.5, { solid: true });
  f.box(tex('lamp'), 1.95, 0.6, 5.9, 0.22, 0.3, 0.22, { cell: 99, emit: 1, tint: [1, 0.8, 0.5] });
  f.light(1.95, 1.0, 5.9, [1, 0.72, 0.42], 0.8, 4.6);
  // a comfortable chair
  const red = [1.3, 0.5, 0.45];
  f.box(tex('dark'), 0, 0, 7.3, 0.85, 0.45, 0.85, { solid: true, tint: red });
  f.box(tex('dark'), 0, 0.45, 6.95, 0.85, 0.75, 0.16, { tint: red });
  for (const sx of [-1, 1]) f.box(tex('dark'), sx * 0.48, 0.45, 7.35, 0.12, 0.22, 0.7, { tint: red, cell: 99 });

  // a writing desk against the left wall, and on it the typewriter (typewriter.js)
  f.box(tex('wood'), -2.08, 0, 6.2, 0.74, 0.76, 1.1, { solid: true, tint: [0.8, 0.62, 0.5] });
  f.light(-1.7, 1.5, 6.2, [1, 0.85, 0.6], 0.42, 2.4);
  const typewriter = buildTypewriter(f, game, -1.98, 0.76, 6.2, '+x');

  // the black mirror
  const MX = 0, MY = 1.5, MD = 9.96;
  f.panel(tex('wood'), MX, MY, 9.985, '-d', 1.36, 2.06, { tint: [1.3, 1.0, 0.5], emit: 0.04 });
  const MW = 1.1, MH = 1.8;
  const st = { gaze: 0, done: false, dist: 4 };
  const mirrorPos = f.P(MX, MY, MD - 0.05);
  const glass = f.P(MX, MY, MD);
  const normal = f.N('-d');                                   // out of the glass, into the room
  const across = V(-normal.z, 0, normal.x);                   // the reflection camera's right
  const feed = world.addFeed({
    w: 256, h: 416, fps: 20, body: true,
    update: (cam) => {
      if (game.zone !== z.id) return false;
      const e = game.player.eye;
      const out = (e.x - glass.x) * normal.x + (e.z - glass.z) * normal.z;      // how far in front of the glass
      if (out < 0.05 || e.distanceTo(mirrorPos) > 7) return false;
      // A true reflection: the camera is the viewer's eye mirrored through the glass, and
      // the frame of the mirror is its window. So you are in it, standing where you stand.
      cam.position.set(e.x - 2 * out * normal.x, e.y, e.z - 2 * out * normal.z);
      cam.lookAt(cam.position.x + normal.x, cam.position.y, cam.position.z + normal.z);
      const sx = (glass.x - e.x) * across.x + (glass.z - e.z) * across.z, sy = glass.y - e.y;
      cam.projectionMatrix.makePerspective(sx - MW / 2, sx + MW / 2, sy + MH / 2, sy - MH / 2, out, 60);
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      const show = st.gaze > 1.4 && !st.done;
      world.feedFigure.visible = show;
      if (show) {
        // it is in the reflection, coming up behind your own, and nowhere in the room
        const l = f.toLocal(game.player.pos);
        const bx = l.x - MX, bd = l.d - MD, bl = Math.hypot(bx, bd) || 1;      // from the glass to you
        let x = l.x + (bx / bl) * st.dist - (bd / bl) * 0.3;                   // behind you, at your shoulder
        const d = l.d + (bd / bl) * st.dist + (bx / bl) * 0.3;
        const lim = d < D0 + 0.3 ? 0.6 : 2.1;                                  // it comes in by the door
        x = Math.max(-lim, Math.min(lim, x));
        world.feedFigure.position.copy(f.P(x, 0, d));
      }
      return true;
    },
  });
  const mirror = f.dynPanel(feed.texture, MX, MY, MD, '-d', MW, MH, { uv: [1, 0, 0, 1], tint: [0.8, 0.8, 0.95] });
  mirror.mesh.layers.set(2);

  const open = () => game.ui.openEssay(sec, {
    onClose: () => say(game, z, 1.2, MESSAGES[13]),
  });
  f.hit(MX, MY, MD - 0.2, 1.3, 2.0, 0.6, { label: sec.essay.title, verb: 'READ', range: 3.6, onUse: open });
  // the manuscript on a lectern
  f.box(tex('wood'), -1.75, 0, 8.9, 0.6, 1.0, 0.5, { solid: true });
  const page = textTex(['The Black Mirror', 'in Your Home:', 'Scrying in the', 'Modern World'], {
    w: 128, h: 160, size: 15, font: MONO_FONT, weight: 'normal', color: '#222', bg: '#d8d2bc',
  });
  f.panel(page.texture, -1.75, 1.005, 8.9, '+y', 0.36, 0.45, { emit: 0.25, up: '+d', ...FLAT });
  linkSign(f, game, null, ['The Black Mirror in Your Home:', 'Scrying in the Modern World'], -1.6, 1.75, 9.98, '-d', 1.5, 0.4,
    { w: 384, h: 102, size: 24 });
  f.hit(-1.7, 1.3, 9.2, 1.6, 1.6, 1.4, { label: sec.essay.title, verb: 'READ', range: 3.4, onUse: open });

  // the long paper: a thick typescript on a second lectern, right of the mirror
  const openPaper = () => game.ui.openPaper(sec, {
    onClose: () => say(game, z, 1.2, MESSAGES[8]),
  });
  f.box(tex('wood'), 1.75, 0, 8.9, 0.6, 1.0, 0.5, { solid: true });
  f.box(tex('white'), 1.75, 1.0, 8.9, 0.36, 0.05, 0.45, { cell: 99, tint: [0.7, 0.68, 0.6], skip: '-y+y' });   // thirty-five pages
  const cover = textTex(['El Elyon /', 'Yahweh /', 'Logos', '', 'Matthew Harder'], {
    w: 128, h: 160, size: 15, font: MONO_FONT, weight: 'normal', color: '#222', bg: '#d8d2bc',
  });
  f.panel(cover.texture, 1.75, 1.055, 8.9, '+y', 0.36, 0.45, { emit: 0.25, up: '+d', ...FLAT });
  linkSign(f, game, null, ['El Elyon / Yahweh / Logos,', 'the Development of the Concept of God', 'Throughout the Christian Bible...'],
    1.6, 1.75, 9.98, '-d', 1.5, 0.5, { w: 384, h: 128, size: 21 });
  f.hit(1.7, 1.3, 9.2, 1.6, 1.6, 1.4, { label: sec.paper.title, verb: 'READ', range: 3.4, onUse: openPaper });

  return {
    typewriter,
    tick(dt, t) {
      typewriter.tick(dt);
      if (st.done) return;
      const near = game.player.eye.distanceTo(mirrorPos) < 3.4 && game.lookDot(mirrorPos) > 0.8;
      st.gaze = near ? st.gaze + dt : Math.max(0, st.gaze - dt * 0.5);
      // the longer you look, the closer it stands behind you
      st.dist = Math.max(0.8, 4.2 - Math.max(0, st.gaze - 1.4) * 0.62);
      if (st.dist <= 0.85) {
        st.done = true;
        world.feedFigure.visible = false;
        z.light.value = 0.12;
        game.fx.glitch(1, 0.5); game.sfx.stinger();
      }
    },
    onLeave() { world.feedFigure.visible = false; },
  };
}

// ── 7 · Running — distance, pace, time elapsed ───────────────
function running(f, sec, world, game) {
  const z = f.zone;
  const END = 50;
  z.b.ambient = [0.04, 0.035, 0.03];
  z.fog = { color: [0.02, 0.012, 0], near: 3, far: 20 };
  f.shell({
    x0: -1.5, x1: 1.5, d0: D0, d1: END, h: 2.8,
    wall: tex('brick'), floor: tex('track'), floorOpts: { planar: 0, tile: [1.5, 1.5] }, ceil: tex('dark'),
    gaps: { near: [-1, 1, DOOR_H] },
  });
  for (let d = 8; d < END; d += 7.5) {
    f.light(0, 2.6, d, [1, 0.62, 0.28], 0.6, 5.5);
    f.panel(tex('lamp'), 0, 2.79, d, '-y', 0.3, 0.3, { emit: 1, tint: [1, 0.7, 0.35] });
  }
  sec.photos.forEach((p, i) => {
    const d = 9.5 + i * 5.5, sx = i % 2 ? 1 : -1;
    const [w, h] = fit(p, 1.3, 1.5);
    framed(f, imageTex(p.thumb), sx * 1.48, 1.6, d, sx > 0 ? '-x' : '+x', w, h);
    f.hit(sx * 1.3, 1.6, d, 0.5, 1.9, w + 0.3, {
      label: p.caption, verb: 'VIEW', onUse: () => game.ui.openImage(sec.photos, i),
    });
  });

  // three televisions at the far end
  f.box(tex('wood'), 0, 0, END - 0.45, 3.0, 0.95, 0.7, { solid: true });
  f.light(0, 1.6, END - 2, [0.7, 0.8, 1], 0.7, 5);
  sec.clips.forEach((c, i) => {
    const x = (i - 1) * 0.98;
    f.box(tex('dark'), x, 0.95, END - 0.45, 0.9, 0.74, 0.6, { cell: 99, tint: [1.8, 1.8, 1.8] });
    f.panel(imageTex(c.thumb), x, 1.34, END - 0.755, '-d', 0.7, 0.53, { ...SIGN, tint: [0.85, 0.85, 0.9] });
    linkSign(f, game, c.src, c.title, x, 2.0, END - 0.3, '-d', 0.9, 0.2, { h: 57, size: 26 });
    f.hit(x, 1.4, END - 0.8, 0.95, 1.5, 0.8, {
      label: c.title, verb: 'PLAY', url: c.src, range: 3.6, onUse: () => game.ui.openVideo(sec.clips, i),
    });
  });

  // Two things happen in here. Six seconds in, when the voice says to walk and drink
  // some water, something is standing in the corridor holding a glass out to you: take
  // it or do not (the block at the end of the tape remembers which). And when you turn
  // round to go back, the far end of the corridor empties itself after you.
  const WATER_AT = 6.0;                 // "walk and drink some water" starts at 6.25 s
  const spiders = new Spiders(f, { x0: -1.5, x1: 1.5, h: 2.8, d1: END, count: 90 });
  const giver = dynamicMesh((b) => {
    b.rect(tex('figureWater'), V(0, 1.2, 0), V(0, 0, 1), UP, 1.44, 2.4, { emit: 1, cell: 99, mat: { affine: 0, doubleSide: true } });
  });
  giver.visible = false;
  z.group.add(giver);
  const watcher = () => world.watcher;  // the figures are built after the rooms
  const st = { time: 0, dist: 0, clock: 0, offered: false, offer: 0, thanks: 0, turned: 0, cool: 0, on: 0, safe: 0, tick: 0, told: false };
  const OFFER = 'It is holding out a glass of water.';
  const glassHit = f.hit(0, 1.2, 10, 1.5, 2.4, 1.1, {
    label: 'Water', verb: 'TAKE', range: 5.5, enabled: false, id: 'water',
    onUse: () => {
      // accepted. It stands there a moment longer with its hand empty, and is gone
      game.state.water = true; game.state.save();
      game.sfx.gulp();
      glassHit.enabled = false; giver.visible = false; st.offer = 0;
      const w = watcher();
      w.position.copy(giver.position); world.face(w, game.player.pos); w.visible = true;
      st.thanks = 2.2;
      game.ui.note('You drank the water.', { hold: 4 });
    },
  });
  function offer(loc, fd) {
    st.offered = true; st.offer = 0.001;
    const ahead = fd < -0.3 ? -1 : 1;                       // in front of you, whichever way you are going
    const at = f.P(loc.x > 0 ? -0.72 : 0.72, 0, Math.max(D0 + 1.2, Math.min(END - 2.4, loc.d + ahead * 3.1)));
    giver.position.copy(at); world.face(giver, game.player.pos); giver.visible = true;
    glassHit.c.set(at.x, 1.2, at.z); glassHit.enabled = true;
    game.fx.glitch(0.35, 0.3); game.sfx.drone(1.8);
    // said on the picture, and left there for as long as the glass is held out
    game.ui.note(OFFER, { hint: `${game.tap} the glass to take it, or walk on.`, hold: 0 });
  }
  function withdraw(quiet) {
    if (st.offer <= 0) return;
    st.offer = 0; giver.visible = false; glassHit.enabled = false;
    game.ui.uncaption(OFFER);
    if (!quiet) { game.fx.glitch(0.4, 0.3); game.sfx.glitch(); game.ui.setStatus(sec.meta); }
  }

  return {
    spiders,
    onEnter() {
      st.clock = 0; st.told = false;
      if (game.sound.stingTime(sec.slug) < 1) st.offered = false;      // the voice is starting over
    },
    tick(dt, t, loc) {
      if (loc.d > D0) {
        st.time += dt; st.dist += game.player.speed * dt;
        game.hud.run(st.time, st.dist);
      }
      st.clock += dt;
      const pl = game.player;
      const fd = -Math.sin(pl.yaw) * f.ad.x - Math.cos(pl.yaw) * f.ad.z;     // +1 facing the far end, -1 the way out

      // the water: on the voice's cue (or on the clock, where there is no sound)
      const heard = game.sound.stingTime(sec.slug), T = heard >= 0 ? heard : st.clock;
      if (!st.offered && !game.state.water && T >= WATER_AT && T < WATER_AT + 3 && loc.d > D0 + 0.3 && !spiders.active) offer(loc, fd);
      if (st.offer > 0) {
        st.offer += dt;
        world.face(giver, pl.pos);
        giver.position.y = Math.sin(t * 1.7) * 0.012;
        if (st.offer > 15 || giver.position.distanceTo(pl.pos) > 8.5) withdraw(false);    // not taken
      }
      if (st.thanks > 0) {
        st.thanks -= dt;
        world.face(watcher(), pl.pos);
        if (st.thanks <= 0) { watcher().visible = false; game.fx.glitch(0.4, 0.3); game.ui.setStatus(sec.meta); }
      }

      // the spiders: turn your back on the far end, far enough in, and they come
      if (!spiders.active) {
        st.cool -= dt;
        st.turned = fd < -0.5 && loc.d > 13 && st.offer <= 0 && st.thanks <= 0 ? st.turned + dt : 0;
        if (st.turned > 0.3 && st.cool <= 0) {
          spiders.release(loc); st.on = 0; st.safe = 0; st.tick = 0;
          game.sfx.skitter(1.2);
          if (!st.told) {      // once a visit: what they are, and what to do about it
            st.told = true;
            game.ui.caption('Something is coming up the corridor behind you.', { hint: game.player.touchMode ? 'Run: push the stick all the way.' : 'Run: hold Shift.', hold: 6 });
          }
        }
        return;
      }
      const nearest = spiders.update(dt, t, loc);
      st.tick -= dt;
      if (st.tick <= 0 && nearest < 15) {
        game.sfx.skitter(Math.max(0.12, Math.min(1.3, 1.4 - nearest / 10)));
        st.tick = 0.05 + Math.random() * 0.1;
      }
      if (spiders.mode !== 'chase') return;
      // they will not follow you to the door. Stand there a moment and they go back.
      st.safe = loc.d < HOLD - 0.9 ? st.safe + dt : 0;
      if (st.safe > 1.4) { spiders.retreat(); st.cool = 6; st.turned = 0; return; }
      // enough of them on you for long enough, and that is that
      st.on = spiders.on > 0.3 ? st.on + dt : Math.max(0, st.on - dt * 0.6);
      if (st.on > 0.15) game.fx.glitch(Math.min(0.42, 0.12 + st.on * 0.13), 0.25);     // enough to feel, not enough to hide them
      if (st.on > 2.3) { spiders.hide(); st.cool = 8; st.on = 0; st.turned = 0; game.caught(); }
    },
    onLeave() {
      game.hud.run(null);
      withdraw(true); spiders.hide();
      if (st.thanks > 0) { st.thanks = 0; watcher().visible = false; }
      st.turned = 0; st.cool = 0; st.on = 0;
    },
  };
}

export const ROOMS = [
  { build: av, corridor: { wall: 'wallpaper', floor: 'carpet' } },
  { build: videography, corridor: { wall: 'plaster', floor: 'carpetGrey', tint: [0.5, 0.5, 0.6] } },
  { build: photography, corridor: { wall: 'plaster', floor: 'concrete', tint: [0.7, 0.55, 0.55], light: [1, 0.2, 0.12] } },
  { build: apps, corridor: { wall: 'plaster', floor: 'carpetGrey', light: [0.8, 0.95, 1] } },
  { build: derDanische, corridor: { wall: 'concrete', floor: 'concrete', light: [1, 0.7, 0.25] } },
  { build: music, corridor: { wall: 'wallpaper', floor: 'wood', tint: [1, 0.8, 0.7] } },
  { build: writing, corridor: { wall: 'curtain', floor: 'carpet', light: [1, 0.72, 0.42] } },
  { build: running, corridor: { wall: 'brick', floor: 'concrete', light: [1, 0.62, 0.28] } },
];
