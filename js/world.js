// world.js — the building: an octagonal hub around the wheel, with one door per
// section. Door i sits where wedge i sits on the wheel (0 = north, clockwise).
import * as THREE from './vendor/three.module.min.js';
import { Zone, Frame, dynamicMesh, V, UP } from './build.js';
import { G } from './gfx.js';
import {
  tex, textTex, wheelTex, staticTex, imageTex, toTexture, canvas,
  LINK_BLUE, LINK_VISITED, UI_FONT, MONO_FONT,
} from './textures.js';
import { SECTIONS, FINALE, EXIT } from './data.js';
import { ROOMS } from './rooms.js';

export const HUB_A = 7.5;      // hub apothem (centre to wall)
export const HUB_H = 4.4;
export const DOOR_W = 2.0;
export const DOOR_H = 2.6;
export const COR_L = 5.0;      // corridor length from hub wall to room
export const WHEEL_Y = 2.25;
export const SIGN = { emit: 1, mat: { affine: 0 } };

export class World {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    this.segs = [];        // collision walls
    this.hits = [];        // clickable things
    this.feeds = [];       // in-world cameras (CCTV screen, the mirror)
    this.zones = [];       // section zones 0..7
    this.frames = [];      // section frames 0..7
    this.rooms = [];       // per-section behaviour { tick, onEnter, onLeave }
    this.doors = [];
    this.staticTex = staticTex();

    this.buildHub();
    this.buildWheel();
    for (let k = 0; k < 8; k++) this.buildSpoke(k);
    this.buildFigures();

    scene.add(this.hub.finish());
    for (const z of this.zones) { scene.add(z.finish()); z.group.visible = false; }
  }

  // ── hub ────────────────────────────────────────────────────
  buildHub() {
    const hub = (this.hub = new Zone('hub'));
    hub.b.ambient = [0.05, 0.05, 0.06];
    hub.fog = { color: [0, 0, 0], near: 3, far: 18 };
    this.hubFrame = new Frame(hub, V(0, 0, 0), V(1, 0, 0), V(0, 0, -1), this);
    this.hubFrames = [];
    const side = 2 * HUB_A * Math.tan(Math.PI / 8);
    const R = HUB_A / Math.cos(Math.PI / 8);
    const RO = 2.7;                              // oculus radius
    const concrete = tex('concrete'), tile = tex('tile'), dark = tex('dark');

    for (let k = 0; k < 8; k++) {
      const phi = (k * Math.PI) / 4;
      const ad = V(Math.sin(phi), 0, -Math.cos(phi));
      const ax = V(Math.cos(phi), 0, Math.sin(phi));
      const f = new Frame(hub, ad.clone().multiplyScalar(HUB_A), ax, ad, this);
      f.phi = phi;
      this.hubFrames.push(f);

      // wall with a doorway
      f.wall(concrete, -side / 2, 0, -DOOR_W / 2, 0, 0, HUB_H, '-d', { offU: 0 });
      f.wall(concrete, DOOR_W / 2, 0, side / 2, 0, 0, HUB_H, '-d', { offU: 1 });
      f.wall(concrete, -DOOR_W / 2, 0, DOOR_W / 2, 0, DOOR_H, HUB_H, '-d', { solid: false });
      // door jambs so the opening reads as a frame
      f.panel(dark, -DOOR_W / 2 - 0.09, DOOR_H / 2, -0.02, '-d', 0.18, DOOR_H, {});
      f.panel(dark, DOOR_W / 2 + 0.09, DOOR_H / 2, -0.02, '-d', 0.18, DOOR_H, {});

      // floor wedge, ceiling ring, and the shaft up to the sky
      const cL = f.P(-side / 2, 0, 0), cR = f.P(side / 2, 0, 0);
      hub.b.tri(tile, V(0, 0, 0), cL, cR, UP, { planar: 2 });
      const up = V(0, HUB_H, 0);
      const oL = cL.clone().add(up), oR = cR.clone().add(up);
      const iL = cL.clone().multiplyScalar(RO / R).add(up), iR = cR.clone().multiplyScalar(RO / R).add(up);
      const down = V(0, -1, 0);
      hub.b.tri(dark, iL, oL, oR, down, { planar: 2 });
      hub.b.tri(dark, iL, oR, iR, down, { planar: 2 });
      const si = (side * RO) / R, di = -(HUB_A - RO * Math.cos(Math.PI / 8));
      f.wall(dark, -si / 2, di, si / 2, di, HUB_H, HUB_H + 3.6, '-d', { solid: false });

      // a pillar in each corner
      const c = f.P(-side / 2, 0, 0).multiplyScalar(0.965);
      this.hubFrame.box(concrete, c.x, 0, -c.z, 0.6, HUB_H, 0.6, { rot: phi + Math.PI / 8, tint: [0.8, 0.8, 0.8], solid: true });
    }

    // the sky above the wheel: the RAW negative from the photography section
    const moon = imageTex(SECTIONS[2].raw.thumb);
    this.hubFrame.panel(moon, 0, HUB_H + 3.6, 0, '-y', 6.4, 5.5, { emit: 1, uv: [0.24, 0.43, 0.68, 1.0], mat: { affine: 0 } });

    hub.b.light(V(0, 4.2, 0), [1, 0.2, 0.1], 0.75, 10);        // moonlight
    hub.b.light(V(0, 3.6, 2.6), [1, 0.9, 0.75], 0.85, 5.5);    // on the wheel
    hub.b.light(V(0, 3.6, -2.6), [1, 0.9, 0.75], 0.85, 5.5);
  }

  // ── the wheel ──────────────────────────────────────────────
  buildWheel() {
    const HF = this.hubFrame;
    const WR = 1.5;
    const wt = (this.wheelFace = wheelTex());
    HF.box(tex('dark'), 0, 0, 0, 1.7, 1.25, 0.5, { solid: true, tint: [1.4, 1.4, 1.5] });
    HF.box(tex('metal'), 0, 1.25, 0, 0.16, WHEEL_Y - 1.25, 0.16);

    this.wheelPivots = [];
    this.wheelParts = [];
    this.spinPanels = [];
    this.finalePanels = [];
    this.readout = textTex('▶ AWAITING INPUT', {
      w: 320, h: 44, size: 22, font: MONO_FONT, color: '#9a9a9a', bg: '#070707', border: '#2a2a2a',
    });
    const spin = textTex('SPIN', { w: 160, h: 60, size: 30, color: '#000', bg: '#c0c0c0', border: '#fff' });
    const hint = textTex('Each spin opens the next section in order.', {
      w: 384, h: 28, size: 15, font: MONO_FONT, weight: 'normal', color: '#777', bg: '#070707',
    });
    this.finaleTex = textTex('Play', { w: 320, h: 240, size: 30, color: '#000', bg: '#000' });

    for (const s of [1, -1]) {
      const facing = s > 0 ? '-d' : '+d';       // hub frame: d points north, so '-d' faces south
      const disc = dynamicMesh((b) => {
        b.rect(wt.texture, V(0, 0, 0), V(0, 0, 1), UP, WR * 2.02, WR * 2.02, { emit: 1, tint: [1.5, 1.5, 1.5], cell: 99, mat: { affine: 0 } });
      });
      const pivot = new THREE.Group();
      pivot.position.set(0, WHEEL_Y, s * 0.1);
      pivot.rotation.y = s > 0 ? 0 : Math.PI;
      pivot.add(disc);
      this.hub.group.add(pivot);
      this.wheelPivots.push(disc);
      const pointer = HF.dynPanel(tex('pointer'), 0, WHEEL_Y + WR + 0.1, -s * 0.12, facing, 0.36, 0.36);
      this.wheelParts.push(pivot, pointer.group);

      this.spinPanels.push(HF.dynPanel(spin.texture, 0, 0.98, -s * 0.26, facing, 0.7, 0.26));
      HF.panel(this.readout.texture, 0, 0.62, -s * 0.26, facing, 1.5, 0.21, SIGN);
      HF.panel(hint.texture, 0, 0.36, -s * 0.26, facing, 1.56, 0.115, SIGN);

      const fin = HF.dynPanel(this.finaleTex.texture, 0, WHEEL_Y + 0.32, -s * 0.2, facing, 3.4, 2.55);
      fin.visible = false;
      this.finalePanels.push(fin);
    }
    this.wheelAngle = 0;
    this.wheelHit = HF.hit(0, 1.7, 0, 3.2, 3.4, 1.0, {
      id: 'wheel', label: 'SPIN', verb: 'CLICK', range: 5.5,
      onUse: () => this.game.useWheel(),
    });
  }

  setWheelAngle(a) {
    this.wheelAngle = a;
    for (const d of this.wheelPivots) d.rotation.z = a;
  }

  setReadout(text) { this.readout.redraw({ lines: text }); }

  /** Swap the wheel for the finale screen. mode: 'play' | 'video' | 'forever' */
  setFinale(mode, videoTexture) {
    for (const p of this.wheelParts) p.visible = false;
    for (const p of this.spinPanels) p.visible = false;
    for (const p of this.finalePanels) p.visible = true;
    this.wheelHit.enabled = mode !== 'video';      // nothing to click while the tape plays
    if (mode === 'video' && videoTexture) {
      for (const p of this.finalePanels) p.setMap(videoTexture);
      return;
    }
    for (const p of this.finalePanels) p.setMap(this.finaleTex.texture);
    const c = this.finaleTex.canvas, g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (mode === 'play') {
      // the Win98 "Play" button from the original finale gate
      g.fillStyle = '#c0c0c0'; g.fillRect(100, 92, 120, 56);
      g.fillStyle = '#fff'; g.fillRect(100, 92, 120, 3); g.fillRect(100, 92, 3, 56);
      g.fillStyle = '#404040'; g.fillRect(100, 145, 120, 3); g.fillRect(217, 92, 3, 56);
      g.fillStyle = '#000'; g.font = `26px ${UI_FONT}`; g.fillText('Play', 160, 121);
    } else {
      g.fillStyle = '#d0d0d0'; g.font = `22px ${MONO_FONT}`; g.fillText(FINALE.text, 160, 100, 300);
      g.fillStyle = this.game.state.isLinkVisited(FINALE.url) ? LINK_VISITED : LINK_BLUE;
      g.font = `bold 26px ${UI_FONT}`; g.fillText(FINALE.linkText, 160, 150);
      const m = g.measureText(FINALE.linkText).width;
      g.fillRect(160 - m / 2, 164, m, 2);
    }
    this.finaleTex.texture.needsUpdate = true;
    this.wheelHit.label = mode === 'play' ? 'Play' : FINALE.linkText;
    this.wheelHit.url = mode === 'play' ? null : FINALE.url;
  }

  // ── one spoke: door, corridor, room ────────────────────────
  buildSpoke(k) {
    const sec = SECTIONS[k];
    const hf = this.hubFrames[k];
    const zone = new Zone(k);
    const sf = new Frame(zone, hf.o, hf.ax, hf.ad, this);
    sf.phi = hf.phi;
    this.zones.push(zone);
    this.frames.push(sf);

    // sign over the door: dark while locked, a blue link once open, purple once visited
    const sign = textTex(sec.label.toUpperCase(), {
      w: 256, h: 56, size: 30, color: '#333', bg: '#0a0a0a', border: '#1e1e1e',
    });
    hf.panel(sign.texture, 0, DOOR_H + 0.5, -0.03, '-d', 2.3, 0.5, SIGN);

    // the door itself, hinged on the left
    const slab = dynamicMesh((b) => {
      b.box(tex('door'), V(DOOR_W / 2 - 0.02, DOOR_H / 2, 0), DOOR_W - 0.04, DOOR_H, 0.08, V(1, 0, 0), V(0, 0, 1), { tile: 0, cell: 0.9 });
    }, { light: this.hub.light, ambient: [0.3, 0.3, 0.32] });
    const pivot = new THREE.Group();
    pivot.position.copy(hf.P(-DOOR_W / 2 + 0.02, 0, 0.06));
    pivot.rotation.y = -hf.phi;
    pivot.add(slab);
    this.hub.group.add(pivot);
    const seg = hf.seg(-DOOR_W / 2, 0.03, DOOR_W / 2, 0.03, 'door');

    // bars for the ending
    const bars = hf.dynPanel(tex('bars'), 0, DOOR_H / 2, -0.06, '-d', DOOR_W, DOOR_H, {
      emit: 0.25, uv: [0, 0, 4, 1], mat: { affine: 0, doubleSide: true },
    });
    bars.visible = false;

    this.doors.push({ k, pivot, seg, sign, bars, baseYaw: -hf.phi, open: false, swing: 0, target: 0 });

    // corridor
    const R = ROOMS[k];
    sf.shell({
      x0: -DOOR_W / 2, x1: DOOR_W / 2, d0: 0, d1: COR_L, h: DOOR_H,
      wall: tex(R.corridor?.wall || 'concrete'), floor: tex(R.corridor?.floor || 'concrete'), ceil: tex('dark'),
      wallOpts: { tint: R.corridor?.tint || [1, 1, 1] },
      gaps: { near: true, far: true },
    });
    const lc = R.corridor?.light || [1, 0.85, 0.6];
    sf.light(0, 2.3, 2.6, lc, 0.6, 5.5);
    sf.panel(tex('lamp'), 0, DOOR_H - 0.01, 2.6, '-y', 0.5, 0.18, { emit: 1, tint: lc });

    // the page copy, on a plaque
    const plaque = textTex([
      { t: sec.label.toUpperCase(), size: 30, weight: 'bold', color: '#d0d0d0', font: UI_FONT },
      sec.lines[0], sec.lines[1],
      { t: sec.meta, size: 13, color: '#5e5e5e' },
    ], { w: 320, h: 176, size: 17, font: MONO_FONT, weight: 'normal', color: '#9a9a9a', bg: '#0b0b0b', border: '#2c2c2c', lineHeight: 2.0 });
    sf.panel(plaque.texture, DOOR_W / 2 - 0.015, 1.55, 3.3, '-x', 1.6, 0.88, SIGN);

    // the way back: the same "get me outta here" link every page had
    const exit = textTex(EXIT.text, { w: 256, h: 44, size: 25, color: LINK_BLUE, underline: true, bg: '#0a0a0a' });
    sf.panel(exit.texture, -DOOR_W / 2 + 0.015, 1.5, 3.3, '+x', 1.3, 0.224, SIGN);
    sf.hit(-DOOR_W / 2 + 0.1, 1.5, 3.3, 0.3, 0.5, 1.4, {
      label: EXIT.text, verb: 'CLICK', range: 3, onUse: () => this.game.exitToHub(),
    });

    this.rooms.push(R.build(sf, sec, this, this.game) || {});
  }

  /** The watcher (seen in the world) and its twin that only cameras and mirrors see. */
  buildFigures() {
    const make = (layer) => {
      const g = dynamicMesh((b) => {
        b.rect(tex('figure'), V(0, 1.2, 0), V(0, 0, 1), UP, 0.96, 2.4, { emit: 1, cell: 99, mat: { affine: 0, doubleSide: true } });
      });
      g.children[0].layers.set(layer);
      g.visible = false;
      this.scene.add(g);
      return g;
    };
    this.watcher = make(0);
    this.feedFigure = make(1);
  }

  /** Turn a billboard to face a point. */
  face(obj, target) {
    obj.rotation.y = Math.atan2(target.x - obj.position.x, target.z - obj.position.z);
  }

  /**
   * An in-world camera rendering into a texture. `update(cam, game)` positions the
   * camera each time it fires and returns false to skip the frame.
   */
  addFeed({ w = 128, h = 96, fov = 60, fps = 10, update, after }) {
    const rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const cam = new THREE.PerspectiveCamera(fov, w / h, 0.1, 60);
    cam.layers.enable(1);            // sees what only cameras see
    const feed = { rt, cam, texture: rt.texture, fps, update, after, acc: 1, w, h };
    this.feeds.push(feed);
    return feed;
  }

  renderFeeds(renderer, dt) {
    for (const f of this.feeds) {
      f.acc += dt;
      if (f.acc < 1 / f.fps) continue;
      if (f.update(f.cam, this.game) === false) continue;
      f.acc = 0;
      const rw = G.uRes.value.x, rh = G.uRes.value.y;
      G.uRes.value.set(f.w, f.h);
      this.feedFigure.rotation.y = Math.atan2(
        f.cam.position.x - this.feedFigure.position.x, f.cam.position.z - this.feedFigure.position.z);
      renderer.setRenderTarget(f.rt);
      renderer.render(this.scene, f.cam);
      G.uRes.value.set(rw, rh);
      f.after?.();
    }
    renderer.setRenderTarget(null);
  }

  // ── doors ──────────────────────────────────────────────────
  openDoor(k, instant = false) {
    const d = this.doors[k];
    d.open = true; d.target = 1; d.seg.on = false;
    if (instant) d.swing = 1;
    this.zones[k].group.visible = true;
    this.refreshSign(k);
  }

  refreshSign(k) {
    const d = this.doors[k];
    const st = this.game.state;
    if (st.finale) d.sign.redraw({ color: '#333', underline: false });
    else if (st.visited.has(SECTIONS[k].slug)) d.sign.redraw({ color: LINK_VISITED, underline: true });
    else if (d.open) d.sign.redraw({ color: LINK_BLUE, underline: true });
    else d.sign.redraw({ color: '#333', underline: false });
  }

  /** The ending: every doorway barred. */
  barDoors() {
    for (const d of this.doors) {
      d.bars.visible = true; d.seg.on = true; d.target = 0; d.swing = 0;
      d.pivot.visible = false;
      this.zones[d.k].group.visible = false;
      this.refreshSign(d.k);
    }
  }

  tick(dt, t) {
    for (const d of this.doors) {
      if (d.swing !== d.target) {
        d.swing += Math.sign(d.target - d.swing) * dt * 0.9;
        if (Math.abs(d.target - d.swing) < 0.02) d.swing = d.target;
      }
      const e = d.swing * d.swing * (3 - 2 * d.swing);
      d.pivot.rotation.y = d.baseYaw + e * 1.52;
    }
    this.staticTex.update(dt);
  }
}

export { toTexture, canvas };
