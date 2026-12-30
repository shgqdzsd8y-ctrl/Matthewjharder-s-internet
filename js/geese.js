// geese.js — the flock in Der Danische. One low-poly goose, drawn a couple of
// hundred times: they stand shoulder to shoulder, give way only as far as they
// must, close up again behind you, and every one of them watches you do it.
import * as THREE from './vendor/three.module.min.js';
import { Builder, V } from './build.js';
import { tex } from './textures.js';

const SPACING = 0.5;      // between two geese at rest
const R = 0.2;            // one goose's share of the floor (radius)
const SHOVE = 0.6;        // the room the player takes up among them
const REACH = 1.05;       // geese nearer than this are in the way
const DRAG = 0.3;         // how much each of those slows the player
const SLOWEST = 0.7;      // ...up to this much of their speed

// patches of the 'goose' texture: [u0, v0, u1, v1]
const FEATHER = [0.04, 0.54, 0.46, 0.96], WING = [0.54, 0.54, 0.96, 0.96];
const ORANGE = [0.06, 0.2, 0.44, 0.44], HEAD = [0.54, 0.04, 0.96, 0.46];
const ONE = { affine: 0.5 }, BOTH = { affine: 0.5, doubleSide: true };
const NECK = V(0, 0.44, -0.2), SHOULDER = V(0.11, 0.47, -0.03);

/** Lit from above, as everything under a ceiling lamp is. */
const shade = (n) => 0.62 + 0.38 * Math.max(-0.6, n.y * 0.85 + 0.15);

function quad(b, mat, pts, uv, from, o = {}) {
  let [p0, p1, p2, p3] = pts;
  const t = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]];
  const n = V(0, 0, 0).crossVectors(p1.clone().sub(p0), p3.clone().sub(p0));
  if (n.lengthSq() < 1e-10) n.crossVectors(p2.clone().sub(p1), p3.clone().sub(p1));
  n.normalize();
  const mid = p0.clone().add(p1).add(p2).add(p3).multiplyScalar(0.25);
  if (n.dot(mid.sub(from)) < 0) { [p1, p3] = [p3, p1]; [t[1], t[3]] = [t[3], t[1]]; n.negate(); }
  const k = o.emit ? 1 : shade(n), c = o.tint || [1, 1, 1];
  const batch = b.batch(tex('goose'), mat), p = [p0, p1, p2, p3];
  for (const i of [0, 1, 2, 0, 2, 3]) batch.push(p[i], n, t[i][0], t[i][1], [k * c[0], k * c[1], k * c[2]], o.emit || 0);
}

/** A closed box between two rectangles: `a` and `b` are [x0, x1, y0, y1, z]. */
function taper(b, a, c, uv, sides = uv) {
  const pt = (s, i, j) => V(s[i], s[2 + j], s[4]);
  const mid = V((a[0] + a[1] + c[0] + c[1]) / 4, (a[2] + a[3] + c[2] + c[3]) / 4, (a[4] + c[4]) / 2);
  quad(b, ONE, [pt(a, 0, 1), pt(a, 1, 1), pt(c, 1, 1), pt(c, 0, 1)], uv, mid);          // top
  quad(b, ONE, [pt(a, 0, 0), pt(a, 1, 0), pt(c, 1, 0), pt(c, 0, 0)], uv, mid);          // underneath
  for (const i of [0, 1]) quad(b, ONE, [pt(a, i, 0), pt(c, i, 0), pt(c, i, 1), pt(a, i, 1)], sides, mid);
  for (const s of [a, c]) quad(b, ONE, [pt(s, 0, 0), pt(s, 1, 0), pt(s, 1, 1), pt(s, 0, 1)], uv, mid);
}

// The model faces -z, the way the camera does, so a heading means the same for both.
function buildBody(b) {
  const ring = (z, y, w, h) => [30, 90, 150, 210, 270, 330].map((a) => {
    const r = (a * Math.PI) / 180;
    return V(Math.cos(r) * w, y + Math.sin(r) * h, z);
  });
  const st = [
    [0.37, 0.48, 0.012, 0.012],       // the tail, cocked
    [0.24, 0.41, 0.085, 0.07],
    [0.07, 0.37, 0.15, 0.125],
    [-0.12, 0.38, 0.14, 0.13],        // the breast
    [-0.24, 0.42, 0.08, 0.09],
    [-0.285, 0.44, 0.012, 0.012],
  ];
  const rings = st.map((s) => ring(...s));
  for (let k = 0; k < rings.length - 1; k++) {
    const mid = V(0, (st[k][1] + st[k + 1][1]) / 2, (st[k][0] + st[k + 1][0]) / 2);
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6, lo = rings[k], hi = rings[k + 1];
      // the two faces down each flank carry the folded wing
      if ((i === 2 || i === 5) && (k === 1 || k === 2)) quad(b, ONE, [lo[i], hi[i], hi[j], lo[j]], WING, mid);
      else quad(b, ONE, [lo[i], lo[j], hi[j], hi[i]], FEATHER, mid);
    }
  }
  for (const s of [-1, 1]) {
    const x = s * 0.065;
    taper(b, [x - 0.013, x + 0.013, 0.0, 0.29, 0.045], [x - 0.013, x + 0.013, 0.0, 0.29, 0.02], ORANGE);         // leg
    quad(b, ONE, [V(x - 0.055, 0.012, -0.1), V(x + 0.055, 0.012, -0.1), V(x + 0.025, 0.012, 0.04), V(x - 0.025, 0.012, 0.04)],
      ORANGE, V(x, -1, 0));                                                                                      // foot
  }
}

// The neck and head turn on their own, so they are their own mesh, hinged at NECK.
function buildHead(b) {
  const sq = (y, z, h) => [V(-h, y, z - h), V(h, y, z - h), V(h, y, z + h), V(-h, y, z + h)];
  const neck = [[-0.05, 0.02, 0.055], [0.14, -0.03, 0.034], [0.3, -0.015, 0.03]];
  for (let k = 0; k < 2; k++) {
    const lo = sq(...neck[k]), hi = sq(...neck[k + 1]);
    const mid = V(0, (neck[k][0] + neck[k + 1][0]) / 2, (neck[k][1] + neck[k + 1][1]) / 2);
    for (let i = 0; i < 4; i++) quad(b, ONE, [lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]], FEATHER, mid);
  }
  taper(b, [-0.04, 0.04, 0.285, 0.37, 0.025], [-0.034, 0.034, 0.29, 0.36, -0.12], FEATHER, HEAD);     // head, an eye each side
  taper(b, [-0.027, 0.027, 0.293, 0.34, -0.12], [-0.015, 0.015, 0.3, 0.316, -0.205], ORANGE);         // bill
  // what the eyes give back when the beacon is down: two points, low on the brow
  for (const s of [-1, 1]) {
    const x = s * 0.038, y = 0.335, z = -0.075, e = 0.009;
    quad(b, ONE, [V(x, y - e, z - e), V(x, y - e, z + e), V(x + s * 0.004, y + e, z + e), V(x + s * 0.004, y + e, z - e)],
      [0.72, 0.25, 0.78, 0.31], V(0, y, z), { emit: 1, tint: [0.55, 0.6, 0.5] });
  }
}

// One wing, open, hinged at the shoulder and reaching +x; the other is this one mirrored.
function buildWing(b) {
  quad(b, BOTH, [V(0, 0, -0.1), V(0.4, 0, -0.03), V(0.37, 0, 0.13), V(0, 0, 0.14)], WING, V(0.2, -1, 0));
}

function instanced(build, count, light, color) {
  const b = new Builder();
  b.ambient = [1, 1, 1];                              // the light is per goose, not per vertex
  build(b);
  const [src] = b.meshes(light);
  const mesh = new THREE.InstancedMesh(src.geometry, src.material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = color;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * The flock. `areas` are two rectangles ({ x0, x1, d0, d1 }) joined by a doorway
 * ({ d, x0, x1 }); `blocks` are things on the floor to stand round ({ x, d, sx, sd });
 * `perches` are geese that have found somewhere better ({ x, y, d, yaw }).
 */
export class Flock {
  constructor(f, { areas, door, blocks = [], perches = [], seed = 7 }) {
    this.f = f; this.areas = areas; this.door = door; this.blocks = blocks;
    let s = seed >>> 0;
    const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

    // somewhere to stand for each: a loose honeycomb over the floor
    const homes = [];
    areas.forEach((a, side) => {
      let row = 0;
      for (let d = a.d0 + R + 0.03; d <= a.d1 - R; d += SPACING * 0.866, row++) {
        for (let x = a.x0 + R + 0.03 + (row % 2) * SPACING * 0.5; x <= a.x1 - R; x += SPACING) {
          const hx = x + (rnd() - 0.5) * 0.14, hd = d + (rnd() - 0.5) * 0.14;
          if (blocks.some((k) => Math.abs(hx - k.x) < k.sx / 2 + R && Math.abs(hd - k.d) < k.sd / 2 + R)) continue;
          homes.push({ x: hx, d: hd, y: 0, side, yaw: rnd() * Math.PI * 2, pin: 0 });
        }
      }
    });
    for (const p of perches) homes.push({ ...p, side: 1, pin: 1 });

    const n = (this.n = homes.length);
    const arr = () => new Float32Array(n);
    this.x = arr(); this.d = arr(); this.hx = arr(); this.hd = arr(); this.y = arr();
    this.yaw = arr(); this.look = arr(); this.crane = arr(); this.flap = arr(); this.gait = arr(); this.wasX = arr(); this.wasD = arr();
    this.size = arr(); this.quick = arr(); this.phase = arr();
    this.side = new Uint8Array(n); this.pin = new Uint8Array(n);
    homes.forEach((h, i) => {
      this.x[i] = this.hx[i] = h.x; this.d[i] = this.hd[i] = h.d; this.y[i] = h.y;
      this.yaw[i] = h.yaw; this.side[i] = h.side; this.pin[i] = h.pin;
      this.size[i] = 0.9 + rnd() * 0.22; this.quick[i] = 1.6 + rnd() * 4.5; this.phase[i] = rnd() * 6.283;
    });

    // how a heading in the room's frame reads in the world's
    const head = (v) => Math.atan2(-v.x, -v.z);
    this.turn0 = head(f.ad.clone().negate());
    this.hand = Math.cos(head(f.ax.clone().negate()) - this.turn0 - Math.PI / 2) > 0 ? 1 : -1;

    const z = f.zone;
    this.lights = z.b.lights;
    this.ambient = [0.085, 0.08, 0.075];
    this.color = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.wingColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 6), 3);
    this.color.setUsage(THREE.DynamicDrawUsage); this.wingColor.setUsage(THREE.DynamicDrawUsage);
    this.body = instanced(buildBody, n, z.light, this.color);
    this.head = instanced(buildHead, n, z.light, this.color);
    this.wing = instanced(buildWing, n * 2, z.light, this.wingColor);
    z.group.add(this.body, this.head, this.wing);

    this.quiet = 0; this.gab = 1; this.last = 0; this.near = 0;
    this.m = new THREE.Matrix4(); this.m2 = new THREE.Matrix4(); this.q = new THREE.Quaternion();
    this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.p = new THREE.Vector3(); this.s = new THREE.Vector3();
    this.draw(0, null);
  }

  /** Keeps goose i on the floor it is allowed: inside its room, through the doorway only, off the furniture. */
  confine(i) {
    let x = this.x[i], d = this.d[i];
    const [a, c] = this.areas, dr = this.door;
    const inDoor = x > dr.x0 + R && x < dr.x1 - R;
    if (this.side[i] === 0) {
      if (d > dr.d - R) { if (!inDoor) d = dr.d - R; else if (d > dr.d) this.side[i] = 1; }
    } else if (d < dr.d + R) { if (!inDoor) d = dr.d + R; else if (d < dr.d) this.side[i] = 0; }
    const area = this.side[i] ? c : a;
    if (!(inDoor && Math.abs(d - dr.d) < R)) x = clamp(x, area.x0 + R, area.x1 - R);
    d = clamp(d, a.d0 + R, c.d1 - R);
    for (const k of this.blocks) {
      const hx = k.sx / 2 + R, hd = k.sd / 2 + R, ox = x - k.x, od = d - k.d;
      if (Math.abs(ox) >= hx || Math.abs(od) >= hd) continue;
      if (hx - Math.abs(ox) < hd - Math.abs(od)) x = k.x + (ox < 0 ? -hx : hx); else d = k.d + (od < 0 ? -hd : hd);
    }
    this.x[i] = x; this.d[i] = d;
  }

  /**
   * One frame. `loc` is the player in the room's frame; `game` gives their speed,
   * takes the drag of the flock, and lends its voice.
   */
  update(dt, t, loc, game) {
    dt = Math.min(dt, 0.05);
    const n = this.n, x = this.x, d = this.d;
    const px = loc.x, pd = loc.d, player = game.player;
    let near = 0;
    for (let i = 0; i < n; i++) {
      if (this.pin[i]) continue;
      const bx = x[i], bd = d[i];
      // back to its own spot, at a waddle
      const hx = this.hx[i] - bx, hd = this.hd[i] - bd, hl = Math.hypot(hx, hd);
      if (hl > 0.015) { const k = Math.min(hl, 0.5 * dt) / hl; x[i] += hx * k; d[i] += hd * k; }
      // out of the way of whoever is wading through — as far as it must and no farther
      let ox = x[i] - px, od = d[i] - pd, dist = Math.hypot(ox, od);
      if (dist < SHOVE) {
        if (dist < 1e-4) { ox = Math.cos(i); od = Math.sin(i); dist = 1; }
        const k = ((SHOVE - Math.min(dist, SHOVE)) * Math.min(1, dt * 14)) / dist;
        x[i] += ox * k; d[i] += od * k;
        if (this.flap[i] <= 0 && player.speed > 0.3 && Math.random() < dt * 2.2) this.startle(i, t, game, 0.55);
      }
      if (dist < REACH) near += 1 - dist / REACH;
      this.wasX[i] = bx; this.wasD[i] = bd;
    }

    // nobody stands on anybody
    const min = R * 2;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        if (this.pin[i]) continue;
        for (let j = i + 1; j < n; j++) {
          if (this.pin[j]) continue;
          const ox = x[j] - x[i], od = d[j] - d[i];
          if (ox > min || ox < -min || od > min || od < -min) continue;
          const l2 = ox * ox + od * od;
          if (l2 >= min * min || l2 < 1e-8) continue;
          const l = Math.sqrt(l2), k = ((min - l) * 0.5 * 0.6) / l;
          x[i] -= ox * k; d[i] -= od * k; x[j] += ox * k; d[j] += od * k;
        }
      }
    }

    for (let i = 0; i < n; i++) {
      const toPlayer = Math.atan2(-(px - x[i]), -(pd - d[i]));
      const dist = Math.hypot(px - x[i], pd - d[i]);
      if (!this.pin[i]) {
        this.confine(i);
        const mx = x[i] - this.wasX[i], md = d[i] - this.wasD[i], moved = Math.hypot(mx, md);
        const going = moved / dt > 0.12;
        // it turns the way it is going; left alone, the nearest ones turn to face you
        if (going) this.yaw[i] += wrap(Math.atan2(-mx, -md) - this.yaw[i]) * Math.min(1, dt * 7);
        else if (dist < 2.6) this.yaw[i] += wrap(toPlayer - this.yaw[i]) * Math.min(1, dt * 1.2);
        this.phase[i] += moved * 26;
        this.gait[i] += ((going ? 1 : 0) - this.gait[i]) * Math.min(1, dt * 9);
      }
      // the head follows you wherever the body is pointed
      this.look[i] += (clamp(wrap(toPlayer - this.yaw[i]), -2.5, 2.5) - this.look[i]) * Math.min(1, dt * this.quick[i]);
      // ...and tips back to hold your eye when you are standing over it
      const up = clamp(Math.atan2(0.85 - this.y[i], dist + 0.25) * 0.62, -0.3, 0.55);
      this.crane[i] += (up - this.crane[i]) * Math.min(1, dt * this.quick[i]);
      if (this.flap[i] > 0) this.flap[i] -= dt;
    }

    // the drag of them
    this.near = near;
    player.wade += (Math.min(SLOWEST, near * DRAG) - player.wade) * Math.min(1, dt * 8);

    // and the noise: a gabble while you move, nothing at all once you have stood still a while
    this.quiet = player.speed < 0.25 ? this.quiet + dt : 0;
    this.gab -= dt;
    if (this.gab <= 0 && this.quiet < 2.5) {
      const i = (Math.random() * n) | 0, dist = Math.hypot(px - x[i], pd - d[i]);
      this.voice(t, game, 0.3 / (1 + dist * 0.45));
      this.gab = 0.2 + Math.random() * (player.speed > 0.3 ? 0.5 : 1.6);
    }
    this.draw(t, loc);
  }

  /** Goose i has been trodden on, near enough. */
  startle(i, t, game, vol) {
    this.flap[i] = 0.55 + Math.random() * 0.4;
    this.voice(t, game, vol, Math.random() < 0.25);
  }

  voice(t, game, vol, hiss = false) {
    if (t - this.last < 0.07) return;
    this.last = t;
    if (hiss) game.sfx.hiss(vol * 2); else game.sfx.honk(vol, 0.82 + Math.random() * 0.42);
  }

  draw(t, loc) {
    const { f, m, m2, q, e, p, s, n } = this;
    const o = f.o, ax = f.ax, ad = f.ad;
    const bodyM = this.body.instanceMatrix.array, headM = this.head.instanceMatrix.array, wingM = this.wing.instanceMatrix.array;
    const col = this.color.array, wcol = this.wingColor.array;
    for (let i = 0; i < n; i++) {
      const size = this.size[i];
      const flap = this.flap[i] > 0 ? this.flap[i] : 0;
      const wx = o.x + ax.x * this.x[i] + ad.x * this.d[i], wz = o.z + ax.z * this.x[i] + ad.z * this.d[i];
      const hop = flap ? Math.abs(Math.sin(flap * 9)) * 0.07 : 0;
      const yaw = this.turn0 + this.hand * this.yaw[i];
      e.set(flap ? -0.25 : 0, yaw, Math.sin(this.phase[i]) * 0.13 * this.gait[i]);
      p.set(wx, o.y + this.y[i] + hop, wz); s.setScalar(size);
      m.compose(p, q.setFromEuler(e), s);
      m.toArray(bodyM, i * 16);

      // neck up, head round to you; it stretches when it is cross
      p.copy(NECK).applyMatrix4(m);
      const breath = 1 + 0.035 * Math.sin(t * 1.3 + i * 1.7) + (flap ? 0.12 : 0);
      e.set(this.crane[i], yaw + this.hand * this.look[i], 0); s.set(size, size * breath, size);
      m2.compose(p, q.setFromEuler(e), s);
      m2.toArray(headM, i * 16);

      for (const w of [0, 1]) {
        const k = (i * 2 + w) * 16;
        if (!flap) { wingM.fill(0, k, k + 16); continue; }
        const sgn = w ? -1 : 1, beat = 0.45 + 0.75 * Math.sin(t * 31 + i);
        p.set(SHOULDER.x * sgn, SHOULDER.y, SHOULDER.z); e.set(0, 0, sgn * beat); s.set(sgn, 1, 1);
        m2.compose(p, q.setFromEuler(e), s).premultiply(m);
        m2.toArray(wingM, k);
      }

      // the light where it stands
      let r = this.ambient[0], g = this.ambient[1], b = this.ambient[2];
      const py = o.y + this.y[i] + 0.45;
      for (const L of this.lights) {
        const lx = L.pos.x - wx, ly = L.pos.y - py, lz = L.pos.z - wz, dist = Math.sqrt(lx * lx + ly * ly + lz * lz);
        if (dist > L.radius) continue;
        const fall = 1 - (dist / L.radius) ** 2, k = L.intensity * fall * fall * (0.45 + 0.55 * Math.max(0, ly / dist));
        r += L.color[0] * k; g += L.color[1] * k; b += L.color[2] * k;
      }
      col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
      wcol.set([r, g, b, r, g, b], i * 6);
    }
    this.body.instanceMatrix.needsUpdate = this.head.instanceMatrix.needsUpdate = this.wing.instanceMatrix.needsUpdate = true;
    this.color.needsUpdate = this.wingColor.needsUpdate = true;
  }
}
