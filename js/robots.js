// robots.js — the staff of the Apps room. One sits at every terminal, hands on the
// keys, facing its screen. None of them is looking at the screen: the heads come
// round to wherever you are, as far round as that takes, the way an owl's does.
import * as THREE from './vendor/three.module.min.js';
import { V } from './build.js';
import { tex } from './textures.js';
import { quad, prism, limb, instanced, lightAt, wrap, clamp, ONE } from './lowpoly.js';

// patches of the 'robot' texture: [u0, v0, u1, v1]
const PLATE = [1 / 64, 33 / 64, 31 / 64, 63 / 64], RUBBER = [33 / 64, 33 / 64, 63 / 64, 63 / 64];
const EYE = [0.5 / 64, 0.5 / 64, 31.5 / 64, 31.5 / 64], CHEST = [33 / 64, 1 / 64, 63 / 64, 31 / 64];
const LAMP = [54.5 / 64, 21.5 / 64, 57.5 / 64, 24.5 / 64];      // the green lamp on the chest, by itself

const SEAT = 0.46;                    // the top of the chair it sits on
const NECK = V(0, 1.075, 0);          // where the head turns
const EYES = 0.15;                    // how far above that it looks out from
const LIMIT = Math.PI * 1.5;          // an owl's neck: three quarters of a turn, either way
const STEP = 0.07;                    // the head moves when you have gone this far (radians), not before

const box = (x0, x1, y, z0, z1) => [V(x0, y, z0), V(x1, y, z0), V(x1, y, z1), V(x0, y, z1)];

// The model sits facing -z with the floor at y = 0 and the middle of the seat at the origin.
function buildBody(b) {
  const m = tex('robot');
  prism(b, m, box(-0.15, 0.15, SEAT, -0.1, 0.11), box(-0.15, 0.15, 0.6, -0.1, 0.11), RUBBER);          // hips
  prism(b, m, box(-0.13, 0.13, 0.58, -0.085, 0.1), box(-0.2, 0.2, 0.99, -0.105, 0.115), PLATE, { 0: CHEST });
  prism(b, m, box(-0.045, 0.045, 0.99, -0.045, 0.045), box(-0.045, 0.045, NECK.y + 0.01, -0.045, 0.045), RUBBER);
  for (const s of [-1, 1]) {
    const shoulder = V(s * 0.25, 0.93, 0), elbow = V(s * 0.275, 0.73, -0.17), wrist = V(s * 0.15, 0.805, -0.6);
    prism(b, m, box(s * 0.2, s * 0.3, 0.875, -0.055, 0.055), box(s * 0.2, s * 0.3, 0.985, -0.055, 0.055), RUBBER);
    limb(b, m, shoulder, elbow, 0.04, PLATE);
    limb(b, m, elbow, wrist, 0.036, PLATE, 0.03);
    prism(b, m, box(s * 0.15 - 0.04, s * 0.15 + 0.04, 0.772, -0.69, -0.585), box(s * 0.15 - 0.04, s * 0.15 + 0.04, 0.8, -0.69, -0.585), RUBBER);  // a hand, flat on the keys
    const hip = V(s * 0.09, 0.515, 0.02), knee = V(s * 0.09, 0.5, -0.34), ankle = V(s * 0.09, 0.07, -0.36);
    limb(b, m, hip, knee, 0.055, PLATE);
    limb(b, m, knee, ankle, 0.042, RUBBER);
    prism(b, m, box(s * 0.09 - 0.055, s * 0.09 + 0.055, 0, -0.5, -0.3), box(s * 0.09 - 0.05, s * 0.09 + 0.05, 0.075, -0.48, -0.3), PLATE);        // a foot
  }
  // one lamp on the chest that is always on
  quad(b, m, ONE, [V(0.076, 0.858, -0.104), V(0.118, 0.858, -0.104), V(0.118, 0.904, -0.106), V(0.076, 0.904, -0.106)],
    LAMP, V(0.1, 0.88, 0), { emit: 1, tint: [0.7, 1.7, 0.8] });
}

// The head is its own mesh, hinged at NECK: the origin here is the top of the neck.
function buildHead(b) {
  const m = tex('robot');
  prism(b, m, box(-0.14, 0.14, 0, -0.12, 0.12), box(-0.16, 0.16, 0.25, -0.13, 0.13), PLATE, { 0: RUBBER });
  for (const s of [-1, 1]) {
    // two eyes, as big as the face has room for
    const x = s * 0.074, y = EYES, e = 0.064, z = -0.132, lean = 0.0026;       // just proud of the face, and leaning with it
    quad(b, m, ONE, [V(x - e, y - e, z + lean), V(x + e, y - e, z + lean), V(x + e, y + e, z - lean), V(x - e, y + e, z - lean)],
      EYE, V(x, y, 0), { emit: 1 });
    // and a tuft at each corner of the brow
    limb(b, m, V(s * 0.115, 0.25, 0.01), V(s * 0.165, 0.35, 0.03), 0.02, RUBBER, 0.004);
  }
  // something where a beak would be
  const A = V(-0.026, 0.08, -0.128), B = V(0.026, 0.08, -0.128), C = V(0, 0.022, -0.126), P = V(0, 0.058, -0.178);
  const inside = V(0, 0.06, -0.1);
  quad(b, m, ONE, [A, B, P, P], PLATE, inside, { tint: [1.25, 1.05, 0.6] });
  quad(b, m, ONE, [A, P, C, C], PLATE, inside, { tint: [1.25, 1.05, 0.6] });
  quad(b, m, ONE, [P, B, C, C], PLATE, inside, { tint: [1.25, 1.05, 0.6] });
}

/**
 * The robots of one room. `seats` are the chairs they sit on, in the room's frame:
 * { x, d }, each facing the doorway end of the room (-d).
 */
export class Robots {
  constructor(f, seats) {
    this.f = f;
    const n = (this.n = seats.length);
    this.x = seats.map((s) => s.x); this.d = seats.map((s) => s.d);
    this.turn = new Float32Array(n);        // where the head is, round from straight ahead
    this.aim = new Float32Array(n);         // where it has decided to be
    this.nod = new Float32Array(n);         // up at your face
    this.tilt = new Float32Array(n);        // the head on one side, considering you
    this.tiltTo = new Float32Array(n);
    this.wait = new Float32Array(n);        // until it next does that
    this.quick = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this.wait[i] = 3 + ((i * 2.71) % 1) * 6 + i * 0.8;
      this.quick[i] = 9 + ((i * 1.37) % 1) * 5;
    }

    // how a heading in the room's frame reads in the world's
    const head = (v) => Math.atan2(-v.x, -v.z);
    this.turn0 = head(f.ad.clone().negate());
    this.hand = Math.cos(head(f.ax.clone().negate()) - this.turn0 - Math.PI / 2) > 0 ? 1 : -1;

    const z = f.zone;
    const color = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.body = instanced(buildBody, n, z.light, color);
    this.head = instanced(buildHead, n, z.light, color);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ');
    this.p = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1);
    const rgb = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const at = f.P(this.x[i], 0, this.d[i]);
      this.m.compose(at, this.q.setFromEuler(this.e.set(0, this.turn0, 0)), this.one);
      this.m.toArray(this.body.instanceMatrix.array, i * 16);
      lightAt(z.b.lights, [0.07, 0.075, 0.085], at.x, at.y + 0.95, at.z, rgb);
      color.set(rgb, i * 3);
    }
    z.group.add(this.body, this.head);
    this.draw();
  }

  /** One frame. `loc` is the player in the room's frame, `eye` the height they look from. */
  update(dt, t, loc, eye) {
    dt = Math.min(dt, 0.05);
    for (let i = 0; i < this.n; i++) {
      const ox = loc.x - this.x[i], od = loc.d - this.d[i], dist = Math.hypot(ox, od);
      const rel = wrap(Math.atan2(-ox, -od));
      // The same bearing, whichever way round is nearer to where the head already is —
      // so it follows you past its own shoulder and on round the back without a pause.
      let to = rel + Math.round((this.turn[i] - rel) / (Math.PI * 2)) * Math.PI * 2;
      // ...until the neck has no more to give; then it comes all the way back round the other way.
      if (to > LIMIT) to -= Math.PI * 2; else if (to < -LIMIT) to += Math.PI * 2;
      if (Math.abs(to - this.aim[i]) > STEP) this.aim[i] = to;
      const gap = this.aim[i] - this.turn[i];
      const most = (Math.abs(gap) > 2.5 ? 16 : 7) * dt;                     // radians this frame
      this.turn[i] += clamp(gap * Math.min(1, dt * this.quick[i]), -most, most);
      const up = clamp(Math.atan2(eye - (NECK.y + EYES), dist) * 0.9, -0.15, 0.6);
      this.nod[i] += (up - this.nod[i]) * Math.min(1, dt * 5);

      // now and then, the head goes over on one side
      this.wait[i] -= dt;
      if (this.wait[i] <= 0) {
        const tilted = this.tiltTo[i] !== 0;
        this.tiltTo[i] = tilted ? 0 : (Math.sin(t * 7.3 + i * 2.1) > 0 ? 1 : -1) * (0.3 + 0.14 * ((i * 0.618) % 1));
        this.wait[i] = tilted ? 4 + ((t * 0.37 + i * 0.29) % 1) * 7 : 1.1 + ((t * 0.53 + i * 0.41) % 1) * 1.3;
      }
      this.tilt[i] += (this.tiltTo[i] - this.tilt[i]) * Math.min(1, dt * 11);
    }
    this.draw();
  }

  draw() {
    const { f, m, q, e, p } = this;
    const arr = this.head.instanceMatrix.array;
    for (let i = 0; i < this.n; i++) {
      p.copy(f.P(this.x[i], NECK.y, this.d[i]));
      e.set(this.nod[i], this.turn0 + this.hand * this.turn[i], this.hand * this.tilt[i]);
      m.compose(p, q.setFromEuler(e), this.one);
      m.toArray(arr, i * 16);
    }
    this.head.instanceMatrix.needsUpdate = true;
  }
}
