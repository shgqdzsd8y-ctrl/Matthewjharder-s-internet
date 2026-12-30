// spiders.js — what lives at the dark end of the Running corridor. You do not see
// them on the way in. Turn round to go back and they come: dozens, each no bigger
// than a hand, over the floor, up the walls and across the ceiling, faster than a walk.
import * as THREE from './vendor/three.module.min.js';
import { V } from './build.js';
import { tex } from './textures.js';
import { quad, prism, limb, instanced, lightAt, ONE } from './lowpoly.js';

// patches of the 'spider' texture: [u0, v0, u1, v1]
const CHITIN = [0.5 / 16, 8.5 / 16, 15.5 / 16, 15.5 / 16], EYES = [0.5 / 16, 0.5 / 16, 7.5 / 16, 7.5 / 16];

const SPEED = 3.6;        // the pack: quicker than walking (2.7), slower than running (4.8)
const DEPTH = 5.5;        // how far back the pack trails from its front
const HOLD = 8.3;         // they do not come nearer the doorway than this
const REACH = 1.3;        // within this of you along the corridor, one of them is on you

const box = (x0, x1, y, z0, z1) => [V(x0, y, z0), V(x1, y, z0), V(x1, y, z1), V(x0, y, z1)];

// One spider, facing -z, feet on y = 0. Two poses: the legs that are forward in one
// are back in the other, and running is nothing more than swapping between them.
const buildSpider = (pose) => (b) => {
  const m = tex('spider');
  prism(b, m, box(-0.026, 0.026, 0.02, 0.002, 0.07), box(-0.03, 0.03, 0.058, 0.006, 0.074), CHITIN);      // abdomen
  prism(b, m, box(-0.017, 0.017, 0.016, -0.036, 0.006), box(-0.017, 0.017, 0.042, -0.034, 0.006), CHITIN);   // head and chest
  quad(b, m, ONE, [V(-0.015, 0.024, -0.0368), V(0.015, 0.024, -0.0368), V(0.015, 0.04, -0.0358), V(-0.015, 0.04, -0.0358)],
    EYES, V(0, 0.03, 0), { emit: 1 });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const fan = (k - 1.5) * 0.62;                                   // spread fore and aft
      const fore = ((k + (s > 0 ? 0 : 1) + pose) % 2 ? 1 : -1) * 0.016;
      const root = V(s * 0.014, 0.03, -0.022 + k * 0.008);
      const ox = Math.cos(fan), oz = Math.sin(fan);
      const knee = V(s * (0.014 + ox * 0.045), 0.074, root.z + oz * 0.045 + fore * 0.5);
      const foot = V(s * (0.014 + ox * 0.092), 0, root.z + oz * 0.092 + fore);
      limb(b, m, root, knee, 0.0055, CHITIN);
      limb(b, m, knee, foot, 0.005, CHITIN, 0.003);
    }
  }
};

/**
 * The swarm of one corridor, in the room's frame: x0..x1 across, `h` high, running
 * from d0 (the lit end) to d1 (theirs).
 */
export class Spiders {
  constructor(f, { x0, x1, h, d1, count = 90 }) {
    this.f = f;
    this.x0 = x0; this.x1 = x1; this.h = h; this.d1 = d1;
    this.w = x1 - x0; this.round = 2 * (this.w + h);
    const n = (this.n = count);
    const arr = () => new Float32Array(n);
    this.u = arr();          // where round the corridor's four sides: floor, right wall, ceiling, left wall
    this.d = arr();          // how far along it
    this.off = arr();        // its place in the pack, back from the front (a few run ahead of it)
    this.ring = arr();       // ...and its place round you, once they have you
    this.quick = arr(); this.size = arr(); this.phase = arr(); this.drift = arr(); this.sway = arr();
    this.hu = arr(); this.hd = arr();        // which way it is pointed, on its own surface
    let seed = 20731;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < n; i++) {
      // half of them on the floor, the rest shared out over the walls and the ceiling
      const r = rnd();
      const [a, len] = r < 0.5 ? [0, this.w] : r < 0.68 ? [this.w, h] : r < 0.82 ? [this.w + h, this.w] : [2 * this.w + h, h];
      this.u[i] = a + rnd() * len;
      this.off[i] = i % 9 === 0 ? -0.4 - rnd() * 1.6 : rnd() * rnd() * DEPTH;
      this.ring[i] = -1.25 + rnd() * 2.6;
      this.quick[i] = 0.9 + rnd() * 0.45;
      this.size[i] = 0.7 + rnd() * 0.6;
      this.phase[i] = rnd() * 6.283;
      this.drift[i] = (rnd() - 0.5) * 0.9;
      this.sway[i] = 2 + rnd() * 5;
      this.hd[i] = -1;
    }

    const z = f.zone;
    this.lights = z.b.lights;
    this.ambient = [0.1, 0.085, 0.075];
    this.color = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.color.setUsage(THREE.DynamicDrawUsage);
    this.poses = [instanced(buildSpider(0), n, z.light, this.color), instanced(buildSpider(1), n, z.light, this.color)];
    for (const p of this.poses) { p.visible = false; z.group.add(p); }
    this.rgb = [0, 0, 0];
    this.mode = 'hidden';      // hidden | chase | retreat
    this.front = 0;            // where the front of the pack has got to
    this.on = 0;               // 0..1: how many of them are on you
    this.clock = 0;
  }

  get active() { return this.mode !== 'hidden'; }

  /** Out of the dark, `gap` metres behind someone standing at `loc`. */
  release(loc, gap = 9) {
    this.mode = 'chase'; this.clock = 0; this.on = 0;
    this.front = Math.min(this.d1 - 1.4, Math.max(loc.d + gap, HOLD + 2));
    for (let i = 0; i < this.n; i++) this.d[i] = Math.min(this.d1 - 1.2, this.front + Math.max(0, this.off[i]) + 1.5);
    for (const p of this.poses) p.visible = true;
  }

  /** Back where they came from. */
  retreat() { if (this.mode === 'chase') { this.mode = 'retreat'; this.clock = 0; } }

  hide() {
    this.mode = 'hidden'; this.on = 0;
    for (const p of this.poses) p.visible = false;
  }

  /** One frame. Returns how far the nearest of the pack is from `loc`, along the corridor. */
  update(dt, t, loc) {
    if (this.mode === 'hidden') return Infinity;
    dt = Math.min(dt, 0.05);
    this.clock += dt;
    const n = this.n, chase = this.mode === 'chase';
    if (chase) {
      // the front runs you down, and once it has you it stays on you
      this.front = Math.max(this.front - SPEED * dt, loc.d + 0.2, HOLD);
    }
    const got = chase && this.front - loc.d < 0.6;
    let on = 0, nearest = Infinity;
    const A = this.poses[0].instanceMatrix.array, B = this.poses[1].instanceMatrix.array, col = this.color.array;
    const f = this.f, o = f.o, ax = f.ax, ad = f.ad;
    for (let i = 0; i < n; i++) {
      // along the corridor: to its place in the pack, or round you, or away
      const to = !chase ? this.d1 + 3 : got ? Math.max(HOLD, loc.d + this.ring[i]) : Math.max(HOLD, this.front + this.off[i]);
      const most = (chase ? SPEED * 1.35 : 6.5) * this.quick[i] * dt;
      let step = to - this.d[i];
      if (Math.abs(step) > most) step = Math.sign(step) * most;
      const was = this.d[i];
      this.d[i] = Math.min(this.d1 - 1.2, was + step);
      // round the corridor: a wander, so that the pack is never a line
      const du = (this.drift[i] + Math.sin(t * this.sway[i] + this.phase[i]) * 1.1) * this.quick[i] * dt * (got ? 1.7 : 1);
      this.u[i] = ((this.u[i] + du) % this.round + this.round) % this.round;
      const dd = this.d[i] - was, moved = Math.hypot(du, dd);
      if (moved > 1e-5) {
        const k = Math.min(1, dt * 14);
        this.hu[i] += (du / moved - this.hu[i]) * k; this.hd[i] += (dd / moved - this.hd[i]) * k;
      }
      this.phase[i] += moved * 34;

      // where that is in the room
      const u = this.u[i], w = this.w, h = this.h;
      let x, y, tx, ty, nx, ny;
      if (u < w) { x = this.x0 + u; y = 0; tx = 1; ty = 0; nx = 0; ny = 1; }
      else if (u < w + h) { x = this.x1; y = u - w; tx = 0; ty = 1; nx = -1; ny = 0; }
      else if (u < 2 * w + h) { x = this.x1 - (u - w - h); y = h; tx = -1; ty = 0; nx = 0; ny = -1; }
      else { x = this.x0; y = h - (u - 2 * w - h); tx = 0; ty = -1; nx = 1; ny = 0; }
      const lift = ny === 0 ? 0.035 : 0.006;         // clear of the picture frames on the walls
      const px = o.x + ax.x * (x + nx * lift) + ad.x * this.d[i];
      const py = o.y + y + ny * lift;
      const pz = o.z + ax.z * (x + nx * lift) + ad.z * this.d[i];
      // heading, in the world; then the three axes of the model: x = h × n, y = n, z = -h
      const hl = Math.hypot(this.hu[i], this.hd[i]) || 1, hu = this.hu[i] / hl, hd = this.hd[i] / hl;
      const hx = ax.x * tx * hu + ad.x * hd, hy = ty * hu, hz = ax.z * tx * hu + ad.z * hd;
      const Nx = ax.x * nx, Ny = ny, Nz = ax.z * nx;
      const s = this.size[i];
      const pose = Math.floor(this.phase[i] / 3.1416) & 1;
      const M = pose ? B : A, Z = pose ? A : B, k = i * 16;
      M[k] = (hy * Nz - hz * Ny) * s; M[k + 1] = (hz * Nx - hx * Nz) * s; M[k + 2] = (hx * Ny - hy * Nx) * s; M[k + 3] = 0;
      M[k + 4] = Nx * s; M[k + 5] = Ny * s; M[k + 6] = Nz * s; M[k + 7] = 0;
      M[k + 8] = -hx * s; M[k + 9] = -hy * s; M[k + 10] = -hz * s; M[k + 11] = 0;
      M[k + 12] = px; M[k + 13] = py; M[k + 14] = pz; M[k + 15] = 1;
      Z.fill(0, k, k + 16);
      lightAt(this.lights, this.ambient, px, py + (ny > 0 ? 0.3 : 0), pz, this.rgb);
      col[i * 3] = this.rgb[0]; col[i * 3 + 1] = this.rgb[1]; col[i * 3 + 2] = this.rgb[2];

      const gap = this.d[i] - loc.d;
      if (Math.abs(gap) < REACH) on++;
      if (Math.abs(gap) < nearest) nearest = Math.abs(gap);
    }
    this.poses[0].instanceMatrix.needsUpdate = this.poses[1].instanceMatrix.needsUpdate = true;
    this.color.needsUpdate = true;
    this.on = on / n;
    if (!chase && (this.clock > 3.5 || nearest > 17)) this.hide();
    return nearest;
  }
}

export { HOLD };
