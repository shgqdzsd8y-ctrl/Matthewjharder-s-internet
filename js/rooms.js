// rooms.js — one room per section of the portfolio. Each builder lays out geometry
// in the spoke's local frame (x sideways, y up, d outward; the room starts at d = 5)
// and returns { tick, onEnter, onLeave } for whatever happens in there.
import { dynamicMesh, V, UP } from './build.js';
import { tex, textTex, windowTex, imageTex, LINK_BLUE, LINK_VISITED, VHS_FONT, MONO_FONT } from './textures.js';
import { MESSAGES, AUDIO } from './data.js';
import { buildDesk } from './desk.js';
import { Flock } from './geese.js';
import { Robots } from './robots.js';
import { Reel } from './reel.js';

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

function turnToward(a, b, max) {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  if (Math.abs(d) > max) d = Math.sign(d) * max;
  return a + d;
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
  const noSignal = textTex('NO SIGNAL', {
    w: 256, h: 112, size: 44, font: VHS_FONT, weight: 'normal', color: '#e8e8ff', bg: '#10209a',
  });
  const screen = f.dynPanel(noSignal.texture, 0, 2.15, 14.95, '-d', 5.2, 2.3, { tint: [1.5, 1.5, 1.7] });
  screen.mesh.layers.set(2);                 // cameras never film the screen they feed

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
      onUse: () => game.ui.openImage(sec.photos, i, { onClose: goLive }),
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

  const st = { live: false, heard: false, dim: 0 };
  const feed = world.addFeed({
    w: 144, h: 64, fov: 46, fps: 8,
    update: (cam) => {
      if (!st.live || game.zone !== z.id) return false;
      const p = game.player.pos;
      cam.position.copy(head.position);
      cam.lookAt(p.x, 1.25, p.z);
      head.visible = false;                   // the camera does not film its own housing
      // on the monitor, you are not what is standing where you are standing
      world.feedFigure.visible = true;
      world.feedFigure.position.set(p.x, 0, p.z);
      return true;
    },
    after: () => { head.visible = true; },
  });
  function goLive() {
    if (st.live) return;
    st.live = true;
    screen.setMap(feed.texture);
    game.sfx.click();
    game.fx.glitch(0.55, 0.4);
    say(game, z, 2.2, 'Someone is already watching.');
  }

  return {
    desk,
    tick(dt, t, loc) {
      const p = game.player.pos, hp = head.position;
      head.rotation.y = turnToward(head.rotation.y, Math.atan2(-(p.x - hp.x), -(p.z - hp.z)), dt * 1.5);
      tally.visible = t % 1.2 < 0.6;
      if (!st.live && loc.d > 11.6) goLive();

      const mixer = game.mixer;
      mixer.update(dt, desk.pos.distanceTo(game.player.eye));
      desk.tick(dt);
      // the channel with no label: leave it up for a few seconds and it answers
      if (!st.heard && mixer.unknownTime > 4) {
        st.heard = true; st.dim = 2.6;
        mixer.pin = 1.3;
        game.fx.glitch(0.8, 0.5); game.sfx.drone(2.4);
        say(game, z, 0.7, MESSAGES[12]);
        goLive();
      }
      if (st.dim > 0) { st.dim -= dt; z.light.value = st.dim > 0 ? 0.22 : 1; }
    },
    onLeave() { world.feedFigure.visible = false; game.mixer.leave(); z.light.value = 1; st.dim = 0; },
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

  // a television on a crate, and one chair
  f.box(tex('wood'), 0, 0, 16.3, 1.0, 0.5, 0.7, { solid: true });
  f.box(tex('dark'), 0, 0.5, 16.3, 0.95, 0.78, 0.6, { cell: 99, tint: [1.8, 1.8, 1.8] });
  f.panel(world.staticTex.texture, 0, 0.9, 15.995, '-d', 0.76, 0.57, { ...SIGN, tint: [0.6, 0.6, 0.65] });
  linkSign(f, game, sec.video.url, ['▶ ' + sec.label, sec.video.linkText], 0, 0.9, 15.98, '-d', 0.62, 0.27,
    { h: 112, size: 30, bg: '#06060c' });
  f.hit(0, 0.9, 15.8, 1.3, 1.2, 0.8, {
    label: sec.video.linkText, verb: 'OPEN', url: sec.video.url, range: 4, onUse: () => game.ui.openEmbed(sec),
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

  const st = { logged: false };
  return {
    flock,
    tick(dt, t, loc) {
      z.light.value = 0.62 + 0.38 * Math.sin(t * 2.4);    // the beacon
      flock.update(dt, t, loc, game);
      if (!st.logged && loc.d > 12.4) {
        st.logged = true;
        game.sfx.buzz();
        game.logAccess();
        say(game, z, 1.8, MESSAGES[5]);
      }
    },
    onLeave() { z.light.value = 1; game.player.wade = 0; },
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
    return { reels, led, pos: f.P(x, 1, d) };
  });

  return {
    tick(dt, t) {
      const playing = game.music.playing;
      decks.forEach((dk, i) => {
        const on = playing === i;
        dk.led.visible = on && t % 0.9 < 0.6;
        if (on) for (const r of dk.reels) r.rotation.y -= dt * 2.6 * game.music.rate;
      });
      if (playing >= 0) {
        const dist = decks[playing].pos.distanceTo(game.player.pos);
        game.music.setDistance(dist);
      }
    },
    onLeave() { game.music.tapeStop(); },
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
    tick(dt, t) {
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

  const st = { time: 0, dist: 0, armed: false, cool: 3, active: false, seen: 0 };
  // the figures are built after the rooms, so look the watcher up when it is needed
  const watcher = () => world.watcher;
  function hide() { watcher().visible = false; st.active = false; st.cool = 5 + Math.random() * 4; st.seen = 0; }

  return {
    tick(dt, t, loc) {
      if (loc.d > D0) {
        st.time += dt; st.dist += game.player.speed * dt;
        game.hud.run(st.time, st.dist);
      }
      if (loc.d > END - 7) st.armed = true;
      if (!st.armed || game.state.finale) return;
      // on the way back, something keeps pace behind you. It only moves when you are not looking.
      if (!st.active) {
        st.cool -= dt;
        if (st.cool <= 0 && loc.d < END - 16 && loc.d > 12 && game.lookDot(f.P(0, 1.4, END)) < 0.2) {
          st.active = true; st.wd = Math.min(END - 2, loc.d + 15); watcher().visible = true;
        }
        return;
      }
      const w = watcher();
      w.position.copy(f.P(0, 0, st.wd));
      world.face(w, game.player.pos);
      const looking = game.lookDot(f.P(0, 1.4, st.wd)) > 0.55;
      const gap = st.wd - loc.d;
      if (looking) {
        st.seen += dt;
        if (st.seen > 1.1) { game.fx.glitch(0.7, 0.3); game.sfx.glitch(); hide(); }
      } else {
        st.wd -= dt * 5.4;
        if (Math.floor(t * 2.6) !== Math.floor((t - dt) * 2.6)) game.sfx.step(0.5, 0.7);
        if (gap < 1.7) { hide(); st.armed = false; game.caught(); }
      }
      if (loc.d < 9 || gap < 0) hide();
    },
    onLeave() { game.hud.run(null); watcher().visible = false; st.active = false; },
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
