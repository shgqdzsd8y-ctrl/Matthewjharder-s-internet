// lowpoly.js — the few helpers the building's creatures are modelled with (the geese,
// the robots): quads and boxes pushed into a Builder by hand, facing outward whichever
// way their corners were given, and an InstancedMesh made from the result.
import * as THREE from './vendor/three.module.min.js';
import { Builder, V } from './build.js';

export const ONE = { affine: 0.5 }, BOTH = { affine: 0.5, doubleSide: true };

/** Lit from above, as everything under a ceiling lamp is. */
export const shade = (n) => 0.62 + 0.38 * Math.max(-0.6, n.y * 0.85 + 0.15);

/**
 * One quad of texture `map`. `uv` is the patch [u0, v0, u1, v1]: its bottom edge lies
 * along pts[0]→pts[1]. `from` is a point inside the model; the quad faces away from it.
 */
export function quad(b, map, mat, pts, uv, from, o = {}) {
  let [p0, p1, p2, p3] = pts;
  const t = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]];
  const n = V(0, 0, 0).crossVectors(p1.clone().sub(p0), p3.clone().sub(p0));
  if (n.lengthSq() < 1e-10) n.crossVectors(p2.clone().sub(p1), p3.clone().sub(p1));
  n.normalize();
  const mid = p0.clone().add(p1).add(p2).add(p3).multiplyScalar(0.25);
  if (n.dot(mid.sub(from)) < 0) { [p1, p3] = [p3, p1]; [t[1], t[3]] = [t[3], t[1]]; n.negate(); }
  const k = o.emit ? 1 : shade(n), c = o.tint || [1, 1, 1];
  const batch = b.batch(map, mat), p = [p0, p1, p2, p3];
  for (const i of [0, 1, 2, 0, 2, 3]) batch.push(p[i], n, t[i][0], t[i][1], [k * c[0], k * c[1], k * c[2]], o.emit || 0);
}

/**
 * A closed solid between two rings of four corners, `lo` and `hi`, given in the same
 * order round. Side k runs from corner k to corner k + 1. `faces` gives single faces
 * their own patch: { 0..3: side, lo: one end, hi: the other }.
 */
export function prism(b, map, lo, hi, uv, faces = {}, o = {}) {
  const mid = V(0, 0, 0);
  for (const p of lo) mid.add(p);
  for (const p of hi) mid.add(p);
  mid.multiplyScalar(1 / 8);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    quad(b, map, ONE, [lo[i], lo[j], hi[j], hi[i]], faces[i] || uv, mid, o);
  }
  quad(b, map, ONE, lo, faces.lo || uv, mid, o);
  quad(b, map, ONE, hi, faces.hi || uv, mid, o);
}

/** A square bar from `a` to `c`, half as thick as `r` at one end and `r2` at the other. */
export function limb(b, map, a, c, r, uv, r2 = r, o = {}) {
  const axis = c.clone().sub(a).normalize();
  const side = V(0, 0, 0).crossVectors(axis, Math.abs(axis.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).normalize();
  const over = V(0, 0, 0).crossVectors(axis, side).normalize();
  const ring = (p, k) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => p.clone().addScaledVector(side, s * k).addScaledVector(over, t * k));
  prism(b, map, ring(a, r), ring(c, r2), uv, {}, o);
}

/** `build(b)` models one of them into a Builder; this draws it `count` times. */
export function instanced(build, count, light, color) {
  const b = new Builder();
  b.ambient = [1, 1, 1];                              // the light is per instance, not per vertex
  build(b);
  const [src] = b.meshes(light);
  const mesh = new THREE.InstancedMesh(src.geometry, src.material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = color;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

/** What the room's lamps give a thing standing at world point (x, y, z), over `ambient`. */
export function lightAt(lights, ambient, x, y, z, out) {
  let r = ambient[0], g = ambient[1], bl = ambient[2];
  for (const L of lights) {
    const lx = L.pos.x - x, ly = L.pos.y - y, lz = L.pos.z - z, dist = Math.sqrt(lx * lx + ly * ly + lz * lz);
    if (dist > L.radius) continue;
    const fall = 1 - (dist / L.radius) ** 2, k = L.intensity * fall * fall * (0.45 + 0.55 * Math.max(0, ly / dist));
    r += L.color[0] * k; g += L.color[1] * k; bl += L.color[2] * k;
  }
  out[0] = r; out[1] = g; out[2] = bl;
  return out;
}

export const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
