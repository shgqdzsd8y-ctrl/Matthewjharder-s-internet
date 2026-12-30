// player.js — first-person movement, looking, and picking what is under the cursor.
// Keyboard + mouse (pointer lock when the browser allows it, drag-to-look when it
// does not) and touch (left thumb moves, right thumb looks, tap to click).
import * as THREE from './vendor/three.module.min.js';
import { REDUCED_MOTION } from './gfx.js';

const WALK = 2.7;
const RUN = 4.8;
const RADIUS = 0.36;
const EYE = 1.62;

export class Player {
  constructor(camera, world, stage, hooks) {
    this.camera = camera;
    this.world = world;
    this.stage = stage;              // element that receives input
    this.hooks = hooks;              // { onClick(ndcX, ndcY, viaLock), onStep(), onKey(code) }
    this.pos = new THREE.Vector3(0, 0, 4.6);
    this.eye = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.speed = 0;
    this.bob = 0;
    this.enabled = false;
    this.locked = false;
    this.canLock = 'requestPointerLock' in stage;
    this.touchMode = false;
    this.keys = new Set();
    this.stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.look = { id: null, x: 0, y: 0, moved: 0, t: 0 };
    this.cursor = { x: 0, y: 0, inside: false };   // NDC of the free mouse cursor
    this.suppressClick = false;
    this.grabId = null;              // pointer currently holding something that drags
    this.yawKick = 0;
    this.wade = 0;             // 0 = free, towards 1 = hardly moving
    this.stickEl = document.getElementById('stick');
    this.knobEl = document.getElementById('stick-knob');
    this.bind();
  }

  bind() {
    const s = this.stage;
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, [contenteditable]')) return;
      if (!this.enabled) return;
      this.keys.add(e.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.hooks.onKey(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === s;
      this.hooks.onLock?.(this.locked);
    });
    document.addEventListener('pointerlockerror', () => { this.canLock = false; });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked || !this.enabled) return;
      this.turn(e.movementX, e.movementY, 0.0022);
    });

    // links, alerts and the cut-scene video sit on top of the view and keep their own clicks
    const overlay = (e) => e.target instanceof Element && e.target.closest('a, button, .alert, video');
    const ndc = (e, r) => [((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)];
    s.addEventListener('pointerdown', (e) => {
      this.suppressClick = false;
      if (!this.enabled || overlay(e)) return;
      const touch = e.pointerType === 'touch' || e.pointerType === 'pen';
      if (touch) this.touchMode = true;
      const r = s.getBoundingClientRect();
      // a fader under the pointer is held, and follows it, instead of turning the view
      if (this.grabId === null && this.hooks.onGrab) {
        const [x, y] = ndc(e, r);
        if (this.hooks.onGrab(x, y, this.locked)) {
          this.grabId = e.pointerId;
          try { s.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
          return;
        }
      }
      if (this.locked) return;
      if (touch) {
        const lx = (e.clientX - r.left) / r.width, ly = (e.clientY - r.top) / r.height;
        if (this.stick.id === null && lx < 0.45 && ly > 0.38) {
          this.stick.id = e.pointerId; this.stick.ox = e.clientX; this.stick.oy = e.clientY;
          this.stick.x = this.stick.y = 0;
          this.showStick(e.clientX - r.left, e.clientY - r.top);
        } else if (this.look.id === null) {
          this.look.id = e.pointerId; this.look.x = e.clientX; this.look.y = e.clientY; this.look.moved = 0;
        }
      } else {
        this.look.id = e.pointerId; this.look.x = e.clientX; this.look.y = e.clientY; this.look.moved = 0;
      }
      try { s.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
    });
    s.addEventListener('pointermove', (e) => {
      const r = s.getBoundingClientRect();
      if (e.pointerType === 'mouse') {
        this.cursor.x = ((e.clientX - r.left) / r.width) * 2 - 1;
        this.cursor.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
        this.cursor.inside = true;
      }
      if (e.pointerId === this.grabId) {
        if (!this.locked) { const [x, y] = ndc(e, r); this.hooks.onGrabMove?.(x, y); }
        return;
      }
      if (!this.enabled || this.locked) return;
      if (e.pointerId === this.stick.id) {
        const dx = (e.clientX - this.stick.ox) / 46, dy = (e.clientY - this.stick.oy) / 46;
        const m = Math.hypot(dx, dy) || 1, k = Math.min(1, m) / m;
        this.stick.x = dx * k; this.stick.y = dy * k;
        this.knobEl.style.transform = `translate(${this.stick.x * 34}px, ${this.stick.y * 34}px)`;
      } else if (e.pointerId === this.look.id) {
        const dx = e.clientX - this.look.x, dy = e.clientY - this.look.y;
        this.look.x = e.clientX; this.look.y = e.clientY;
        this.look.moved += Math.abs(dx) + Math.abs(dy);
        if (this.look.moved > 6) this.turn(dx, dy, e.pointerType === 'mouse' ? 0.004 : 0.0055);
      }
    });
    const end = (e) => {
      if (e.pointerId === this.grabId) { this.grabId = null; this.hooks.onGrabEnd?.(); }
      if (e.pointerId === this.stick.id) {
        this.stick.id = null; this.stick.x = this.stick.y = 0;
        this.stickEl.hidden = true;
      }
      if (e.pointerId === this.look.id) {
        this.look.id = null;
        // a mouse drag still ends in a click event; a touch drag does not
        if (e.pointerType === 'mouse') this.suppressClick = this.look.moved > 8;
      }
    };
    s.addEventListener('pointerup', end);
    s.addEventListener('pointercancel', end);
    s.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.cursor.inside = false; });

    // Clicks do the interacting: a click is a trusted gesture everywhere, which
    // media playback and pointer lock both need.
    s.addEventListener('click', (e) => {
      if (!this.enabled) return;
      if (this.locked) { this.hooks.onClick(0, 0, true); return; }
      if (overlay(e)) return;
      if (this.suppressClick) { this.suppressClick = false; return; }
      const r = s.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1;
      const y = -(((e.clientY - r.top) / r.height) * 2 - 1);
      this.hooks.onClick(x, y, false);
    });
    s.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  showStick(x, y) {
    this.stickEl.hidden = false;
    this.stickEl.style.left = `${x}px`;
    this.stickEl.style.top = `${y}px`;
    this.knobEl.style.transform = 'translate(0, 0)';
  }

  /** Ask for mouse-look. Must be called from a click or key handler. */
  lock() {
    if (!this.canLock || this.touchMode || this.locked) return;
    try {
      const p = this.stage.requestPointerLock();
      if (p && p.catch) p.catch(() => { /* stay in drag-to-look */ });
    } catch (e) { this.canLock = false; }
  }
  unlock() { if (this.locked) document.exitPointerLock(); }

  turn(dx, dy, sens) {
    this.yaw -= dx * sens;
    this.pitch = Math.max(-1.3, Math.min(1.3, this.pitch - dy * sens));
  }

  teleport(x, z, yaw) {
    this.pos.set(x, 0, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0;
    this.syncCamera(0);
  }

  update(dt) {
    let f = 0, s = 0, turn = 0;
    if (this.enabled) {
      const k = this.keys;
      if (k.has('KeyW') || k.has('ArrowUp')) f += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) f -= 1;
      if (k.has('KeyD')) s += 1;
      if (k.has('KeyA')) s -= 1;
      if (k.has('ArrowLeft')) turn += 1;
      if (k.has('ArrowRight')) turn -= 1;
      f -= this.stick.y; s += this.stick.x;
    }
    this.yaw += turn * dt * 2.2 + this.yawKick * dt;
    this.yawKick *= Math.max(0, 1 - dt * 3);
    const run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || Math.hypot(this.stick.x, this.stick.y) > 0.92;
    const len = Math.hypot(f, s);
    if (len > 1) { f /= len; s /= len; }
    const max = (run ? RUN : WALK) * (1 - this.wade);       // slower through a crowd (of geese)
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = (-sin * f + cos * s) * max, wz = (-cos * f - sin * s) * max;
    const a = Math.min(1, dt * 10);
    this.vel.x += (wx - this.vel.x) * a; this.vel.z += (wz - this.vel.z) * a;

    const dist = Math.hypot(this.vel.x, this.vel.z) * dt;
    const steps = Math.max(1, Math.ceil(dist / 0.12));
    const before = this.pos.clone();
    for (let i = 0; i < steps; i++) {
      this.pos.x += (this.vel.x * dt) / steps; this.pos.z += (this.vel.z * dt) / steps;
      this.collide();
    }
    this.speed = Math.hypot(this.pos.x - before.x, this.pos.z - before.z) / Math.max(dt, 1e-4);

    // head bob drives the footsteps
    const prev = Math.sin(this.bob);
    this.bob += this.speed * dt * 3.3;
    if (prev > 0 && Math.sin(this.bob) <= 0 && this.speed > 0.8) this.hooks.onStep(run);
    this.syncCamera(s);
  }

  collide() {
    const p = this.pos;
    for (let iter = 0; iter < 2; iter++) {
      for (const sg of this.world.segs) {
        if (!sg.on) continue;
        const ex = sg.bx - sg.ax, ez = sg.bz - sg.az;
        const l2 = ex * ex + ez * ez;
        let t = l2 > 0 ? ((p.x - sg.ax) * ex + (p.z - sg.az) * ez) / l2 : 0;
        t = Math.max(0, Math.min(1, t));
        const cx = sg.ax + ex * t, cz = sg.az + ez * t;
        let dx = p.x - cx, dz = p.z - cz;
        const d = Math.hypot(dx, dz);
        if (d >= RADIUS) continue;
        if (d < 1e-5) { const l = Math.sqrt(l2) || 1; dx = -ez / l; dz = ex / l; p.x += dx * RADIUS; p.z += dz * RADIUS; continue; }
        const push = (RADIUS - d) / d;
        p.x += dx * push; p.z += dz * push;
      }
    }
  }

  syncCamera(strafe = 0) {
    const amp = REDUCED_MOTION ? 0 : Math.min(1, this.speed / WALK) * 0.04;
    this.eye.set(this.pos.x, EYE + Math.sin(this.bob) * amp, this.pos.z);
    this.camera.position.copy(this.eye);
    this.camera.rotation.set(this.pitch, this.yaw, REDUCED_MOTION ? 0 : -strafe * 0.012, 'YXZ');
  }
}

/** Finds the clickable thing along a ray through the given screen point. */
export class Picker {
  constructor(world, camera) {
    this.world = world; this.camera = camera;
    this.ray = new THREE.Raycaster();
    this.v = new THREE.Vector2();
  }

  /** Point the ray through a screen position without picking anything. */
  aim(x, y) {
    this.v.set(x, y);
    this.ray.setFromCamera(this.v, this.camera);
  }

  pick(x, y, zone) {
    this.aim(x, y);
    const o = this.ray.ray.origin, dir = this.ray.ray.direction;
    let best = null, bestT = Infinity;
    for (const h of this.world.hits) {
      if (!h.enabled || h.zone !== zone) continue;
      const rx = o.x - h.c.x, ry = o.y - h.c.y, rz = o.z - h.c.z;
      // ray in the box's own axes
      const lo = [rx * h.ax.x + rz * h.ax.z, ry, rx * h.ad.x + rz * h.ad.z];
      const ld = [dir.x * h.ax.x + dir.z * h.ax.z, dir.y, dir.x * h.ad.x + dir.z * h.ad.z];
      const half = [h.hx, h.hy, h.hd];
      let t0 = 0, t1 = h.range, ok = true;
      for (let i = 0; i < 3 && ok; i++) {
        if (Math.abs(ld[i]) < 1e-6) { if (Math.abs(lo[i]) > half[i]) ok = false; continue; }
        let a = (-half[i] - lo[i]) / ld[i], b = (half[i] - lo[i]) / ld[i];
        if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b);
        if (t0 > t1) ok = false;
      }
      if (!ok || t0 >= bestT) continue;
      // a hit with a `probe` is a surface with several controls on it: ask which one
      const target = h.probe ? h.probe(this.ray.ray) : h;
      if (target) { bestT = t0; best = target; }
    }
    return best;
  }
}
