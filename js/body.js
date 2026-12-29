// body.js — you, as the mirror and the cameras see you: a thin figure, not much more
// than a stick drawing, with eyes that are open all the way and looking straight ahead.
// It is never drawn in the first-person view: it lives on the layer only in-world
// cameras film.
import * as THREE from './vendor/three.module.min.js';
import { dynamicMesh, V } from './build.js';
import { tex } from './textures.js';

const AX = V(1, 0, 0), AZ = V(0, 0, 1);      // the figure faces -z
const AMBIENT = [0.3, 0.3, 0.32];
const EYE_LINE = 1.62;                       // the player's own eye height
const HIP = 0.89, SHOULDER = 1.36;
const FLAT = { affine: 0 };

// The figure carries its own shading, since nothing in the building lights a moving thing:
// brightest from the front and above.
const KEY = V(0.25, 0.55, -0.8).normalize();
const shade = (n) => { const s = 0.6 + 0.4 * Math.max(0, n.dot(KEY)); return [s, s, s]; };
const FACES = Object.fromEntries([['+x', AX], ['-x', V(-1, 0, 0)], ['+z', AZ], ['-z', V(0, 0, -1)], ['+y', V(0, 1, 0)], ['-y', V(0, -1, 0)]]
  .map(([name, n]) => [name, { tint: shade(n) }]));

/** A box with its faces left whole (parts this small need no subdivision). */
function part(b, map, x, y, z, sx, sy, sz, o = {}) {
  b.box(map, V(x, y, z), sx, sy, sz, AX, AZ, { cell: 99, faces: FACES, ...o });
}

/** Four corners in order round the face, wound so that it faces away from `from`. */
function quad(b, map, pts, uvs, from, emit = 0) {
  let [p0, p1, p2, p3] = pts, [t0, t1, t2, t3] = uvs;
  let n = V(0, 0, 0).crossVectors(p1.clone().sub(p0), p3.clone().sub(p0)).normalize();
  if (n.dot(p0.clone().add(p2).multiplyScalar(0.5).sub(from)) < 0) { [p1, p3] = [p3, p1]; [t1, t3] = [t3, t1]; n.negate(); }
  const batch = b.batch(map, FLAT), tint = emit ? [1, 1, 1] : shade(n);
  for (const [p, t] of [[p0, t0], [p1, t1], [p2, t2], [p0, t0], [p2, t2], [p3, t3]]) batch.push(p, n, t[0], t[1], tint, emit);
}

/** Eight points round the head at one height: a rectangle with its corners cut off. */
function ring(y, w, d, c, z = 0) {
  const hw = w / 2, hd = d / 2;
  return [
    [-hw + c, -hd], [hw - c, -hd], [hw, -hd + c], [hw, hd - c],
    [hw - c, hd], [-hw + c, hd], [-hw, hd - c], [-hw, -hd + c],
  ].map(([x, zz]) => V(x, y, zz + z));
}

/** The head: widest at the eyes, narrowing to the chin and to the crown. */
function head(b) {
  const skin = tex('bodySkin');
  const W = 0.25, D = 0.22, C = 0.035;
  const rings = [
    ring(1.475, 0.12, 0.13, 0.02, -0.025),      // chin
    ring(1.535, W, D, C),                       // jaw line
    ring(1.705, W, D, C),                       // brow
    ring(1.765, 0.15, 0.14, 0.025, 0.01),       // crown
  ];
  const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (let k = 0; k < 3; k++) {
    const lo = rings[k], hi = rings[k + 1];
    const mid = V(0, (lo[0].y + hi[0].y) / 2, 0);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      // the front of the middle band is the face
      quad(b, k === 1 && i === 0 ? tex('bodyFace') : skin, [lo[i], lo[j], hi[j], hi[i]], UV, mid);
    }
  }
  for (const [r, mid] of [[rings[0], V(0, 1.6, 0)], [rings[3], V(0, 1.6, 0)]]) {      // under the chin, and the scalp
    const c = r.reduce((a, p) => a.add(p), V(0, 0, 0)).multiplyScalar(1 / 8);
    for (let i = 0; i < 8; i += 2) quad(b, skin, [c, r[i], r[i + 1], r[(i + 2) % 8]], UV, mid);
  }
  // The eyes are lit from inside, so in a dark room they are what you see first.
  const z = -D / 2 - 0.004;
  for (const s of [-1, 1]) {
    const x = s * 0.047, r = 0.039;
    quad(b, tex('bodyEye'),
      [V(x + r, EYE_LINE - r, z), V(x - r, EYE_LINE - r, z), V(x - r, EYE_LINE + r, z), V(x + r, EYE_LINE + r, z)], UV, V(0, EYE_LINE, 0), 1);
    part(b, skin, s * (W / 2 + 0.006), 1.615, 0.015, 0.016, 0.065, 0.032);            // ear
  }
}

export class Body {
  constructor() {
    this.light = { value: 1 };
    const opts = { light: this.light, ambient: AMBIENT };
    const skin = tex('bodySkin'), joint = tex('bodyJoint');
    const root = (this.group = new THREE.Group());

    root.add(dynamicMesh((b) => {
      part(b, skin, 0, 0.925, 0, 0.2, 0.11, 0.11);                          // pelvis
      part(b, skin, 0, 1.08, 0, 0.1, 0.2, 0.08, { skip: '-y+y' });          // waist: hardly there
      part(b, skin, 0, 1.275, 0, 0.22, 0.19, 0.12);                         // ribs
      part(b, joint, 0, 1.275, -0.061, 0.018, 0.16, 0.004, { skip: '+x-x+z+y-y' });   // breastbone
      for (const y of [1.225, 1.275, 1.325]) part(b, joint, 0, y, -0.061, 0.16, 0.012, 0.004, { skip: '+x-x+z+y-y' });   // ribs
      part(b, skin, 0, 1.385, 0, 0.33, 0.045, 0.075);                       // shoulders
      part(b, skin, 0, 1.44, 0, 0.05, 0.1, 0.05, { skip: '-y+y' });         // neck
      head(b);
    }, opts));

    // limbs hang from their joints so that they can swing
    const limb = (x, y, build) => {
      const g = dynamicMesh(build, opts);
      g.position.set(x, y, 0);
      root.add(g);
      return g;
    };
    const leg = (s) => limb(s * 0.068, HIP, (b) => {
      part(b, skin, 0, -0.2, 0, 0.056, 0.4, 0.056, { skip: '+y' });         // thigh
      part(b, joint, 0, -0.415, 0, 0.064, 0.05, 0.064);                     // knee
      part(b, skin, 0, -0.635, 0, 0.046, 0.39, 0.046, { skip: '+y-y' });    // shin
      part(b, joint, 0, -0.8625, -0.05, 0.075, 0.055, 0.21);                // foot
    });
    const arm = (s) => limb(s * 0.187, SHOULDER, (b) => {
      part(b, skin, 0, -0.15, 0, 0.044, 0.3, 0.044, { skip: '+y' });        // upper arm
      part(b, joint, 0, -0.315, 0, 0.05, 0.04, 0.05);                       // elbow
      part(b, skin, 0, -0.47, 0, 0.037, 0.27, 0.037, { skip: '+y-y' });     // forearm
      part(b, tex('bodyHand'), 0, -0.66, 0, 0.022, 0.11, 0.06, { mat: FLAT });   // hand, flat to the thigh
    });
    this.legs = [leg(-1), leg(1)];
    this.arms = [arm(-1), arm(1)];

    root.traverse((o) => { if (o.isMesh) { o.layers.set(1); o.frustumCulled = false; } });
    root.visible = false;
    this.swing = 0;
  }

  /** Stand where the player stands, face where they face, and walk when they walk. */
  pose(player, dt) {
    const g = this.group;
    g.position.set(player.pos.x, player.eye.y - EYE_LINE, player.pos.z);
    g.rotation.y = player.yaw;
    const want = Math.min(1, (player.speed || 0) / 1.6);
    this.swing += (want - this.swing) * Math.min(1, dt * 8);
    const s = Math.sin((player.bob || 0) / 2) * this.swing;       // one footfall for each beat of the head bob
    this.legs[0].rotation.x = s * 0.5; this.legs[1].rotation.x = -s * 0.5;
    this.arms[0].rotation.x = -s * 0.3; this.arms[1].rotation.x = s * 0.3;
  }
}
