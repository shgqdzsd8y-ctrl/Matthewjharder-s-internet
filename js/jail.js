// jail.js — where the tape ends. Once every section has been seen, going back does
// not lead to the wheel: it leads here. The ending video is acted out in the room.
// Its sound plays from the tape, and the purple guest from it stands in the block as
// a flat cut-out that always faces you, on the tape's own timing: he talks, backs
// away down the corridor, is suddenly at your door, and the gate rolls shut.
//
// That is the ending, unless the water was accepted in the Running room. Then the
// thing in the cell down the corridor waits until the note on your door has had time
// to be read, breaks its own bars down, walks up to your gate and opens it.
import * as THREE from './vendor/three.module.min.js';
import { Zone, Frame, dynamicMesh, V, UP } from './build.js';
import { tex, textTex, imageTex, LINK_BLUE, LINK_VISITED, MONO_FONT, UI_FONT } from './textures.js';
import { FINALE, AUDIO } from './data.js';
import { net, readable } from './net.js';

const H = 2.7;            // ceiling
const W = 1.7;            // half-width of the cell and of the corridor
const BARS = 3.4;         // the cell front, measured from its back wall
const DOOR = 0.75;        // half-width of the doorway in the bars
const END = 28.2;         // far end of the block
const CELLS = 8;          // barred cells down each side

// The tape, in seconds. The guest's animation on it is one 4.5 s loop until the cut.
// One line has been taken out of the recording ("You'll have to come with me": you are
// already in the cell), 1.6 s of it from 11.4 s, so everything after that sits 1.6 s
// earlier than on the original, and the loop skips the same 1.6 s to stay with the picture.
const LOOP = 4.5;
const SNIP_AT = 11.4, SNIP = 1.6;
const BACK0 = 9.0, BACK1 = 11.4;      // he backs away down the corridor, while the authorities are notified
const WATCHER = 11.8;                 // something else is in here
const CUT = 20.15;                    // the hard cut: he is at the door
const GATE0 = 21.2, GATE1 = 22.8;     // the gate rolls across
const SEAL = 25.0;                    // the note
const TAPE_END = 32.3;
const D_NEAR = 6.0, D_FAR = 15.5, D_DOOR = 4.4;

// The other ending. HIS is the cell the tape shows the shadow in: the second on the left.
const HIS = 1, HIS_D = 4.2 + HIS * 3 + 1.2;
const WAIT_READ = 5, WAIT_MIN = 12, WAIT_MAX = 34;    // after the note's link was followed; at least; at most (seconds)
const SLIDE = 0.8;                    // how far the note rides the gate before the fixed bars stop it
// the breakout, in seconds from its first sound
const HIT = [0, 1.1, 2.0], BREAK = 2.9, DOWN = 3.45, OUT = 4.4, AT_GATE = 7.6, LOCK = 8.3, ROLL0 = 8.7, ROLL1 = 10.3, ASIDE = 11.5;
const mix = (a, b, u) => a + (b - a) * clamp01(u);

// images/ending/guest.png: 8 x 6 cells cut from the tape. 0-35 the sunglasses loop
// at 8 fps; 36-45 the last second before the gate, at 10 fps from just after the cut.
const COLS = 8, ROWS = 6, SPR_H = 1.8, SPR_W = (1.8 * 112) / 144;
const GRIN = 45, ARMS_CROSSED = 16;

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export class Jail {
  constructor(world, game) {
    this.world = world;
    this.game = game;
    this.video = document.getElementById('final-video');
    this.seq = { on: false, T: 0, wait: -1, replay: false, cut: false, shut: false, virtual: false, stall: 0 };
    this.idle = { away: 0, spot: 0 };
    this.rel = { on: false, T: 0, wait: 0, read: 0, seen: false, shake: 0, step: 0 };
    this.sealed = false;
    this.guestD = D_NEAR;
    this.build();
  }

  /** Where you wake up: the back of the cell, facing the door. */
  get spawn() { return this.frame.P(0, 0, 0.9); }

  // ── the block ──────────────────────────────────────────────
  build() {
    const world = this.world, game = this.game;
    const zone = (this.zone = new Zone('jail'));
    zone.b.ambient = [0.035, 0.04, 0.045];
    zone.fog = { color: [0, 0.008, 0.014], near: 2.5, far: 21 };
    // far from the rest of the building; d runs from the back of the cell down the corridor
    const f = (this.frame = new Frame(zone, V(0, 0, 160), V(1, 0, 0), V(0, 0, -1), world));
    const concrete = tex('concrete'), dark = tex('dark'), rust = tex('rust');
    const tint = [0.8, 0.86, 0.84], dim = [0.5, 0.54, 0.55];

    // your cell
    f.shell({
      x0: -W, x1: W, d0: 0, d1: BARS, h: H, wall: concrete, floor: concrete, ceil: dark,
      wallOpts: { tint }, floorOpts: { tint: [0.6, 0.6, 0.63] }, gaps: { far: true },
    });
    f.light(0, 2.5, 1.7, [0.6, 0.75, 1], 0.6, 4.6);
    f.panel(tex('lamp'), 0, H - 0.01, 1.7, '-y', 0.3, 0.3, { emit: 1, tint: [0.6, 0.75, 1] });
    f.box(tex('metal'), -1.25, 0, 1.4, 0.8, 0.42, 1.9, { solid: true, tint: [0.7, 0.75, 0.8] });   // the bunk
    f.box(dark, -1.25, 0.42, 1.4, 0.76, 0.09, 1.86, { tint: [1.7, 1.6, 1.4], cell: 99 });
    const chalk = textTex(['|||| |||| |||| ||||', '|||| |||| |||| ||||', '8/8 completed'], {
      w: 256, h: 112, size: 22, font: MONO_FONT, weight: 'normal', color: '#aab4b4', bg: null, lineHeight: 1.35,
    });
    f.panel(chalk.texture, 0.55, 1.5, 0, '+d', 1.5, 0.66, { lift: 0.02, emit: 0.22, mat: { affine: 0 } });

    // the bars either side of the doorway
    const bar = (x) => f.box(rust, x, 0, BARS, 0.045, H, 0.045, { cell: 0.9, skip: '+y-y', tile: 0.5 });
    for (const s of [-1, 1]) {
      for (let x = DOOR + 0.03; x < W; x += 0.19) bar(s * x);
      for (const y of [0.08, 1.02, 2.56]) f.box(rust, s * (W + DOOR) / 2, y, BARS, W - DOOR, 0.07, 0.07, { cell: 0.8, tile: 0.5 });
      f.seg(s * DOOR, BARS, s * W, BARS);
    }
    this.doorSeg = f.seg(-DOOR, BARS, DOOR, BARS, 'gate');
    this.doorSeg.on = false;

    // the gate: parked along the bars on the right until the tape says otherwise
    this.gate = dynamicMesh((b) => {
      const X = V(1, 0, 0), Z = V(0, 0, 1);
      // the same lamps as the fixed bars, so the two match once it has closed
      b.light(V(0, 2.5, BARS + 0.08 - 1.7), [0.6, 0.75, 1], 0.6, 4.6);
      b.light(V(0, 2.5, BARS + 0.08 - 6.4), [0.72, 0.9, 0.82], 0.62, 6.5);
      for (let x = -DOOR + 0.05; x < DOOR; x += 0.2) {
        b.box(rust, V(x, H / 2, 0), 0.04, H - 0.06, 0.04, X, Z, { cell: 0.9, skip: '+y-y', tile: 0.5 });
      }
      for (const y of [0.1, 1.05, 2.6]) b.box(rust, V(0, y, 0), DOOR * 2, 0.08, 0.08, X, Z, { cell: 0.8, tile: 0.5 });
      b.box(rust, V(-DOOR + 0.1, 1.05, 0), 0.16, 0.26, 0.1, X, Z, { cell: 99, tint: [0.45, 0.45, 0.45] });   // the lock
    }, { light: zone.light, ambient: zone.b.ambient });
    zone.group.add(this.gate);

    // the corridor, with barred cells down both sides
    f.floor(concrete, -W, W, BARS, END, 0, { tint: [0.55, 0.56, 0.6] });
    f.ceil(dark, -W, W, BARS, END, H);
    f.wall(concrete, -W, END, W, END, 0, H, '-d', { tint });
    const barsMap = tex('bars');
    for (const s of [-1, 1]) {
      const x = s * W, xb = s * (W + 1.6), facing = s > 0 ? '-x' : '+x';
      f.seg(x, BARS, x, END);
      f.wall(concrete, x, BARS, x, 4.2, 0, H, facing, { tint, solid: false });
      for (let i = 0; i < CELLS; i++) {
        const d0 = 4.2 + i * 3, d1 = d0 + 2.4, o = { tint: dim, solid: false, cell: 1.4 };
        f.wall(concrete, x, d1, x, d1 + 0.6, 0, H, facing, { tint, solid: false });
        f.wall(concrete, xb, d0, xb, d1, 0, H, facing, o);
        f.wall(concrete, x, d0, xb, d0, 0, H, '+d', o);
        f.wall(concrete, x, d1, xb, d1, 0, H, '-d', o);
        f.floor(concrete, Math.min(x, xb), Math.max(x, xb), d0, d1, 0, { tint: [0.4, 0.4, 0.43], cell: 1.4 });
        f.ceil(dark, Math.min(x, xb), Math.max(x, xb), d0, d1, H, { cell: 1.4 });
        if (s < 0 && i === HIS) continue;          // that cell's front is its own piece: it comes down
        f.panel(barsMap, x, H / 2, (d0 + d1) / 2, facing, 2.4, H, { uv: [0, 0, 5, 1], cell: 0.9, mat: { affine: 0, doubleSide: true } });
      }
    }
    // the front of the shadow's cell, hinged along the floor
    this.cellFront = dynamicMesh((b) => {
      b.light(V(W, 2.5, HIS_D - 6.4), [0.72, 0.9, 0.82], 0.62, 6.5);
      b.light(V(W, 2.5, HIS_D - 12.4), [0.72, 0.9, 0.82], 0.62, 6.5);
      b.rect(barsMap, V(0, H / 2, 0), V(1, 0, 0), UP, 2.4, H, { uv: [0, 0, 5, 1], cell: 0.9, mat: { affine: 0, doubleSide: true } });
    }, { light: zone.light, ambient: zone.b.ambient });
    this.cellFront.position.copy(f.P(-W, 0, HIS_D));
    zone.group.add(this.cellFront);
    for (const d of [6.4, 12.4, 18.4, 24.4]) {
      f.light(0, 2.5, d, [0.72, 0.9, 0.82], 0.62, 6.5);
      f.panel(tex('lamp'), 0, H - 0.01, d, '-y', 0.5, 0.16, { emit: 1, tint: [0.72, 0.9, 0.82] });
    }
    f.light(0, 2.2, END - 0.6, [1, 0.1, 0.05], 0.8, 5);
    f.panel(tex('red'), 0, 2.42, END - 0.02, '-d', 0.22, 0.12, { emit: 1 });
    // the way out of the block. It is not for you — unless you are let out of your cell
    f.panel(tex('door'), 0, 1.05, END - 0.02, '-d', 1.1, 2.1, { tint: [0.75, 0.8, 0.85], mat: { affine: 0 } });
    const exit = textTex('EXIT', { w: 96, h: 40, size: 30, font: UI_FONT, color: '#7dffa0', bg: '#06200e', border: '#3fbf66' });
    this.exitSign = f.dynPanel(exit.texture, 0, 2.38, END - 0.04, '-d', 0.62, 0.26, { tint: [1.5, 1.5, 1.5] });
    this.exitSign.visible = false;

    // a monitor on the wall outside, turned toward your cell: it shows the tape itself
    const n = f.N('-d').multiplyScalar(0.88).addScaledVector(f.N('+x'), 0.48).normalize();
    f.box(dark, -1.33, 1.82, 3.98, 0.64, 0.54, 0.5, { rot: 0.5, cell: 99, tint: [1.7, 1.7, 1.8] });
    this.monitor = f.dynPanel(world.staticTex.texture, -1.33 + 0.48 * 0.255, 2.09, 3.98 - 0.88 * 0.255, n, 0.52, 0.39,
      { tint: [0.75, 0.75, 0.8] });

    // the guest: one flat rectangle, re-pointed at you every frame
    const atlas = imageTex('images/ending/guest.png');
    this.guest = dynamicMesh((b) => {
      b.rect(atlas, V(0, SPR_H / 2, 0), V(0, 0, 1), UP, SPR_W, SPR_H,
        { emit: 1, cell: 99, tint: [0.94, 0.94, 0.97], mat: { affine: 0, doubleSide: true } });
    });
    zone.group.add(this.guest);
    this.guestUV = this.guest.children[0].geometry.getAttribute('uv');
    this.body = [0, 1, 2, 3].map(() => f.seg(0, 0, 0, 0, 'guest'));
    this.guestHit = f.hit(0, 0.95, D_NEAR, 1.0, 1.9, 0.8, {
      label: 'Play', verb: 'CLICK', range: 18, enabled: false, onUse: () => this.startTape(true),
    });

    // the way out he leaves you: the last link on the original page
    const lines = (visited) => [
      { t: "You're here", size: 20, weight: 'bold', color: '#1c1c1c' }, { t: 'forever now (:', size: 20, weight: 'bold', color: '#1c1c1c' },
      { t: FINALE.linkText, size: 30, weight: 'bold', font: UI_FONT, color: visited ? LINK_VISITED : LINK_BLUE, underline: true },
    ];
    const note = textTex(lines(false), { w: 192, h: 128, size: 20, font: MONO_FONT, weight: 'normal', bg: '#d8d2bc', lineHeight: 1.5 });
    game.state.watchLink(FINALE.url, (v) => note.redraw({ lines: lines(v) }));
    this.note = f.dynPanel(note.texture, 0.42, 1.5, BARS - 0.05, '-d', 0.66, 0.44, { tint: [0.9, 0.9, 0.9] });
    this.noteHit = f.hit(0.42, 1.5, BARS - 0.1, 0.8, 0.56, 0.4, {
      label: FINALE.linkText, verb: 'OPEN', url: FINALE.url, range: 4.2, enabled: false,
      onUse: () => { this.rel.seen = true; game.ui.openFinaleLink(); },
    });
    this.noteAt = this.noteHit.c.clone();

    this.setGate(0);
    this.setFrame(ARMS_CROSSED);
    this.place(0, D_NEAR);
    this.note.visible = false;
  }

  // ── small moving parts ─────────────────────────────────────
  setFrame(i) {
    if (i === this.frameNo) return;
    this.frameNo = i;
    const u0 = (i % COLS) / COLS, u1 = u0 + 1 / COLS;
    const v1 = 1 - Math.floor(i / COLS) / ROWS, v0 = v1 - 1 / ROWS;
    const a = this.guestUV;
    a.setXY(0, u0, v0); a.setXY(1, u1, v0); a.setXY(2, u1, v1);
    a.setXY(3, u0, v0); a.setXY(4, u1, v1); a.setXY(5, u0, v1);
    a.needsUpdate = true;
  }

  /** Stand the guest at (x, d): the picture, the space he takes up, and where he can be clicked. */
  place(x, d) {
    this.guestD = d;
    const f = this.frame, p = f.P(x, 0, d), r = 0.4;
    this.guest.position.set(p.x, this.guest.position.y, p.z);
    const c = [f.P(x - r, 0, d - r), f.P(x + r, 0, d - r), f.P(x + r, 0, d + r), f.P(x - r, 0, d + r)];
    this.body.forEach((s, i) => { const a = c[i], b = c[(i + 1) % 4]; s.ax = a.x; s.az = a.z; s.bx = b.x; s.bz = b.z; });
    this.guestHit.c.set(p.x, 0.95, p.z);
  }

  /** 0 = open (parked to the right), 1 = shut. */
  setGate(u) {
    this.gateU = u;
    const along = (1 - u) * (DOOR * 2 - 0.04), f = this.frame;
    this.gate.position.copy(f.P(along, 0, BARS + 0.08));
    // the note hangs on it, and goes with it as far as the fixed bars let it
    if (!this.note) return;
    const ride = Math.min(SLIDE, along);
    this.note.group.position.copy(f.ax).multiplyScalar(ride);
    this.noteHit.c.copy(this.noteAt).addScaledVector(f.ax, ride);
  }

  // ── arriving ───────────────────────────────────────────────
  /** Set the room for someone arriving. `ended`: the tape has already played in this session. */
  arrive(ended) {
    const s = this.seq;
    s.on = false; s.replay = false; s.cut = false; s.shut = false; s.T = 0; s.wait = -1;
    this.world.watcher.visible = false;
    Object.assign(this.rel, { on: false, T: 0, wait: 0, read: 0, shake: 0 });
    this.cellFront.rotation.z = 0; this.cellFront.position.y = 0;
    this.exitSign.visible = false;
    this.guest.visible = true;
    if (ended) {
      this.seal(true);
      this.setFrame(GRIN); this.place(0, D_DOOR);
      this.guestHit.enabled = true;
      return;
    }
    this.sealed = false;
    this.setGate(0);
    this.doorSeg.on = false;
    this.note.visible = false;
    this.noteHit.enabled = false;
    this.guestHit.enabled = false;
    this.setFrame(ARMS_CROSSED); this.place(0, D_NEAR);
    s.wait = 3.4;             // a few seconds of him just standing there
  }

  /** Taken out again (the level skip): the tape stops where it is. */
  leave() {
    const s = this.seq;
    s.on = false; s.wait = -1;
    this.rel.on = false;
    this.video.pause();
    if (this.gain) this.game.sound.ramp(this.gain, 0, 0.05);
    if (this.vtex) this.monitor.setMap(this.world.staticTex.texture);
    this.world.watcher.visible = false;
  }

  /** Load the tape and wire its sound into the bus. Needs the audio context to exist. */
  prepare() {
    if (this.ready) return;
    this.ready = true;
    const v = readable(this.video);
    v.preload = 'auto';
    v.src = FINALE.video;
    this.gain = this.game.sound.route(v, 0);          // through the bus: iOS ignores video.volume
    if (net.readable) {
      this.vtex = new THREE.VideoTexture(v);
      this.vtex.minFilter = this.vtex.magFilter = THREE.NearestFilter;
      this.vtex.generateMipmaps = false;
    }
    v.addEventListener('error', () => { this.seq.virtual = true; });
  }

  /**
   * Phones only let a recording start from a tap. The tape starts by itself, so it is
   * started silently and paused again inside an earlier tap, which is enough.
   */
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    this.prepare();
    const v = this.video;
    v.muted = !!this.gain.fake;                        // no bus to hold it at zero: unlock it muted
    const p = v.play();
    const stop = () => { if (!this.seq.on) { v.pause(); try { v.currentTime = 0; } catch (e) { /* not loaded */ } } };
    if (p && p.then) p.then(stop).catch(() => {}); else stop();
  }

  startTape(replay) {
    const s = this.seq, g = this.game, v = this.video;
    if (s.on) return;
    this.prepare();
    Object.assign(s, { on: true, replay, T: 0, cut: false, shut: false, virtual: false, stall: 0, wait: -1 });
    this.guestHit.enabled = false;
    g.sound.setBed(null, 0.6);
    if (this.vtex) this.monitor.setMap(this.vtex);
    try { v.currentTime = 0; } catch (e) { /* not loaded yet: it starts from the top anyway */ }
    v.muted = false;
    g.sound.ramp(this.gain, AUDIO.finalVideoVolume, 0.05);
    const p = v.play();
    if (p && p.catch) p.catch(() => { s.virtual = true; });     // no sound, but the scene still plays out
    g.ui.setStatus('…');
  }

  // ── every frame ────────────────────────────────────────────
  tick(dt, t, live) {
    const g = this.game, s = this.seq;
    // tired tubes
    this.zone.light.value = Math.sin(t * 1.9) > 0.992 || Math.sin(t * 29) * Math.sin(t * 2.7) > 0.95 ? 0.4 : 1;
    if (s.wait > 0 && live) {
      s.wait -= dt;
      if (s.wait <= 0) this.startTape(false);
    }
    if (s.on) this.runTape(dt);
    else if (this.rel.on) this.runRelease(dt, t);
    else if (this.sealed && live) { this.idleTick(dt, t); this.awaitRelease(dt); }
    // let out: the door at the far end is the way back into the building
    if (g.state.free && live && !this.rel.on) {
      const l = this.frame.toLocal(g.player.pos);
      if (l.d > END - 1.0 && Math.abs(l.x) < 0.9) { g.walkFree(); return; }
    }
    this.guest.position.y = Math.sin(t * 1.7) * 0.012;
    this.world.face(this.guest, g.player.pos);
    if (this.world.watcher.visible) this.world.face(this.world.watcher, g.player.pos);
  }

  runTape(dt) {
    const s = this.seq, v = this.video;
    if (s.virtual) s.T += dt;
    else {
      const ct = v.currentTime || 0;
      if (ct > s.T) { s.T = ct; s.stall = 0; }
      else {
        s.stall += dt;
        if (s.stall > 6) { s.virtual = true; v.pause(); }        // it is not going to play: carry on without it
      }
    }
    const T = s.T;
    if (T < CUT) {
      this.setFrame(Math.floor(((T < SNIP_AT ? T : T + SNIP) % LOOP) * 8) % 36);
      const u = clamp01((T - BACK0) / (BACK1 - BACK0));
      this.place(0, D_NEAR + (D_FAR - D_NEAR) * u * u * (3 - 2 * u));
      // and something else is in here with the two of you
      const w = this.world.watcher;
      if (!s.replay && T > WATCHER && !w.visible) { w.position.copy(this.frame.P(-2.05, 0, 8.7)); w.visible = true; }
    } else {
      if (!s.cut) this.cutToDoor();
      this.setFrame(36 + Math.max(0, Math.min(9, Math.floor((T - CUT - 0.05) * 10))));
      this.place(0, D_DOOR);
    }
    if (!s.replay) {
      const u = clamp01((T - GATE0) / (GATE1 - GATE0));
      if (u > 0) this.setGate(u);
      if (u >= 1 && !s.shut) {
        s.shut = true;
        this.game.fx.glitch(0.7, 0.45);
        if (s.virtual) this.game.sound.slam();       // the tape has its own clang; without it, make one
      }
      if (T >= SEAL && !this.sealed) this.seal(false);
    }
    if (v.ended || T >= TAPE_END) this.endTape();
  }

  /** The tape's hard cut: wherever you had wandered to, you are in the cell and he is at the door. */
  cutToDoor() {
    const s = this.seq, g = this.game;
    s.cut = true;
    g.fx.static(0.22);
    g.fx.glitch(0.9, 0.5);
    this.world.watcher.visible = false;
    if (s.replay) return;
    this.doorSeg.on = true;
    const l = this.frame.toLocal(g.player.pos);
    const inside = l.d < BARS - 0.4 && Math.abs(l.x) < W;
    const at = this.frame.P(inside ? l.x : 0, 0, inside ? Math.min(l.d, 2.0) : 1.5);
    const him = this.frame.P(0, 0, D_DOOR);
    g.player.teleport(at.x, at.z, Math.atan2(-(him.x - at.x), -(him.z - at.z)));
  }

  /** The gate is shut, and the note is on it. */
  seal(instant) {
    const g = this.game, st = g.state;
    this.sealed = true;
    this.setGate(1);
    this.doorSeg.on = true;
    this.note.visible = true;
    this.noteHit.enabled = true;
    if (!st.finale) { st.finale = true; st.save(); }
    g.ui.setStatus(FINALE.text);
    if (instant) return;
    g.sound.click();
    g.fx.glitch(0.5, 0.4);
    g.later(0.7, () => g.ui.alert(FINALE.text, { hold: 9000 }));
  }

  endTape() {
    const s = this.seq, g = this.game;
    s.on = false;
    this.video.pause();
    this.monitor.setMap(this.world.staticTex.texture);
    this.world.watcher.visible = false;
    if (!this.sealed) this.seal(false);
    g.sound.setBed('hub', 3, 0.8);       // the hub's bed comes back, as it did after the video on the site
    g.ui.setStatus(FINALE.text);
    this.guestHit.enabled = true;
    this.idle.away = 0; this.idle.spot = 0;
    this.setFrame(GRIN); this.place(0, D_DOOR);
  }

  // ── the other ending ───────────────────────────────────────
  /** Sealed in, with the water taken: it comes for you once the note has had its moment. */
  awaitRelease(dt) {
    const g = this.game, st = g.state, r = this.rel;
    if (!st.water || st.free) return;
    r.wait += dt;
    if (r.seen || st.isLinkVisited(FINALE.url)) r.read += dt;     // the joke has been seen; this only counts once its window is shut
    if ((r.read > WAIT_READ && r.wait > WAIT_MIN) || r.wait > WAIT_MAX) this.startRelease();
  }

  startRelease() {
    const r = this.rel, w = this.world.watcher;
    Object.assign(r, { on: true, T: 0, shake: 0, step: 0, hits: 0, broke: false, down: false, lock: false, roll: false, open: false });
    this.guestHit.enabled = false;
    w.position.copy(this.frame.P(-W - 0.3, 0, HIS_D + 0.45));     // at its bars
    w.visible = true;
    this.game.ui.setStatus('…');
  }

  runRelease(dt, t) {
    const g = this.game, r = this.rel, f = this.frame, w = this.world.watcher;
    const T = (r.T += dt);
    // it throws itself at the bars: once, twice, three times
    while (r.hits < HIT.length && T >= HIT[r.hits]) {
      r.hits++; r.shake = 1;
      g.sound.rattle(0.55 + r.hits * 0.15);
      g.fx.glitch(0.15 + r.hits * 0.12, 0.3);
    }
    r.shake = Math.max(0, r.shake - dt * 2.4);
    if (T < BREAK) this.cellFront.rotation.z = Math.sin(t * 75) * 0.04 * r.shake;
    else if (!r.down) {
      // ...and the fourth time they come down, flat across the corridor
      if (!r.broke) { r.broke = true; g.sound.rattle(1.2); }
      const u = clamp01((T - BREAK) / (DOWN - BREAK));
      this.cellFront.rotation.z = -(Math.PI / 2) * u * u;
      if (u >= 1) {
        r.down = true;
        this.cellFront.position.y = 0.035;
        g.sound.slam(); g.fx.glitch(0.9, 0.5); g.fx.static(0.25);
        // nobody is standing at your door any more
        this.guest.visible = false; this.place(0, END + 30);
      }
    }
    // out of its cell, and up the corridor to your gate
    if (T >= DOWN) {
      const out = clamp01((T - DOWN) / (OUT - DOWN)), up = clamp01((T - OUT) / (AT_GATE - OUT));
      const aside = clamp01((T - ROLL1 - 0.3) / (ASIDE - ROLL1 - 0.3));
      const x = mix(mix(-W - 0.3, 0, out), -1.15, aside * aside * (3 - 2 * aside));
      const d = mix(mix(HIS_D + 0.45, HIS_D - 0.3, out), BARS + 1.15, up) + aside * 0.25;
      const walking = (T < AT_GATE) || (aside > 0 && aside < 1);
      w.position.copy(f.P(x, 0, d));
      w.position.y = walking ? Math.abs(Math.sin(T * 5.6)) * 0.035 : 0;
      r.step -= dt;
      if (walking && r.step <= 0) { r.step = 0.56; g.sound.step(0.8, 0.6); }
    }
    // the lock, and then the gate, back the way it came
    if (T >= LOCK && !r.lock) { r.lock = true; g.sound.click(); g.sound.thunk(); }
    if (T >= ROLL0 && !r.roll) { r.roll = true; g.sound.roll(ROLL1 - ROLL0); }
    if (T >= ROLL0) this.setGate(1 - clamp01((T - ROLL0) / (ROLL1 - ROLL0)));
    if (T >= ROLL1 && !r.open) {
      r.open = true;
      this.doorSeg.on = false;
      this.exitSign.visible = true;
      g.state.free = true; g.state.save();
      g.ui.setStatus(FINALE.release);
      g.ui.alert(FINALE.release, { hold: 12000 });
    }
    if (T >= ASIDE + 0.2) {
      r.on = false; w.position.y = 0;
      g.ui.caption('The gate is open.', { hint: 'The way out is at the far end of the block.', hold: 10 });
    }
  }

  /** Afterwards he never leaves. He only moves while you are not looking. */
  idleTick(dt, t) {
    const g = this.game, id = this.idle, p = this.guest.position;
    const seen = g.lookDot({ x: p.x, y: 1.1, z: p.z }) > 0.5;
    id.away = seen ? 0 : id.away + dt;
    if (id.away > 1.5) {
      id.away = 0;
      const spots = [[0, D_DOOR], [-1.05, 4.3], [1.05, 4.3], [0, 4.15], [0.5, 8.5], [0, D_FAR], [-0.9, 5.8]];
      id.spot = (id.spot + 1 + Math.floor(Math.random() * (spots.length - 1))) % spots.length;
      this.place(spots[id.spot][0], spots[id.spot][1]);
    }
    // sunglasses when he keeps his distance, the grin when he does not
    this.setFrame(this.guestD > 7 ? Math.floor((t % LOOP) * 8) % 36 : GRIN - (Math.sin(t * 0.9) > 0.985 ? 1 : 0));
  }
}
