// build.js — geometry kit. Rooms are described in a local frame (x = sideways,
// y = up, d = distance outward from the door) and baked into world-space meshes
// with per-vertex lighting, the way a PS1 level would ship.
import * as THREE from './vendor/three.module.min.js';
import { psxMaterial } from './gfx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
/** Largest polygon edge in metres: small enough for vertex light, fog and snapping to read. */
const CELL = 1.25;

class Batch {
  constructor() { this.pos = []; this.uv = []; this.nor = []; this.tint = []; this.emit = []; }
  push(p, n, u, v, tint, emit) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v);
    this.tint.push(tint[0], tint[1], tint[2]); this.emit.push(emit);
  }
}

/** Collects triangles per texture, then bakes lights and emits one mesh per texture. */
export class Builder {
  constructor() {
    this.batches = new Map();   // key -> { batch, map, opts }
    this.lights = [];
    this.ambient = [0.05, 0.05, 0.06];
  }

  batch(map, mat = {}) {
    const key = map.uuid + (mat.affine ?? '') + (mat.doubleSide ? 'd' : '');
    let e = this.batches.get(key);
    if (!e) { e = { batch: new Batch(), map, mat }; this.batches.set(key, e); }
    return e.batch;
  }

  light(pos, color, intensity, radius) {
    this.lights.push({ pos, color, intensity, radius });
  }

  /**
   * An oriented rectangle: centre c, facing normal n, with `up` in its plane.
   * UVs run left-to-right as seen from the front, so text is never mirrored.
   * o.tile = metres per repeat ([u, v] or number); o.uv = [u0, v0, u1, v1];
   * o.planar = world-space floor mapping; o.emit = 1 for self-lit; o.tint = [r,g,b].
   */
  rect(map, c, n, up, w, h, o = {}) {
    const b = this.batch(map, o.mat);
    const r = V(0, 0, 0).crossVectors(up, n).normalize();
    const u = V(0, 0, 0).crossVectors(n, r).normalize();
    const cell = o.cell || CELL;
    const sw = Math.max(1, Math.ceil(w / cell));
    const sh = Math.max(1, Math.ceil(h / cell));
    const tint = o.tint || [1, 1, 1];
    const emit = o.emit || 0;
    const tile = o.tile ? (Array.isArray(o.tile) ? o.tile : [o.tile, o.tile]) : null;
    const uvr = o.uv || [0, 0, 1, 1];
    const pt = (i, j) => {
      const s = (i / sw) * w, t = (j / sh) * h;
      const p = V(c.x, c.y, c.z).addScaledVector(r, s - w / 2).addScaledVector(u, t - h / 2);
      let uu, vv;
      if (o.planar) { uu = p.x / o.planar; vv = p.z / o.planar; }
      else if (tile) { uu = (s + (o.offU || 0)) / tile[0]; vv = (t + (o.offV || 0)) / tile[1]; }
      else { uu = uvr[0] + (s / w) * (uvr[2] - uvr[0]); vv = uvr[1] + (t / h) * (uvr[3] - uvr[1]); }
      return [p, uu, vv];
    };
    for (let j = 0; j < sh; j++) {
      for (let i = 0; i < sw; i++) {
        const a = pt(i, j), bq = pt(i + 1, j), cq = pt(i + 1, j + 1), d = pt(i, j + 1);
        for (const q of [a, bq, cq, a, cq, d]) b.push(q[0], n, q[1], q[2], tint, emit);
      }
    }
  }

  /** A triangle (floor wedges), split until its edges are short enough. */
  tri(map, a, b, c, n, o = {}, depth = 0) {
    const longest = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
    if (longest > (o.cell || CELL) * 1.5 && depth < 5) {
      const ab = a.clone().lerp(b, 0.5), bc = b.clone().lerp(c, 0.5), ca = c.clone().lerp(a, 0.5);
      this.tri(map, a, ab, ca, n, o, depth + 1); this.tri(map, ab, b, bc, n, o, depth + 1);
      this.tri(map, ca, bc, c, n, o, depth + 1); this.tri(map, ab, bc, ca, n, o, depth + 1);
      return;
    }
    const bt = this.batch(map, o.mat);
    const tint = o.tint || [1, 1, 1];
    const pl = o.planar || 2;
    // wind so the face points along n
    const fn = V(0, 0, 0).crossVectors(b.clone().sub(a), c.clone().sub(a));
    const order = fn.dot(n) >= 0 ? [a, b, c] : [a, c, b];
    for (const p of order) bt.push(p, n, p.x / pl, p.z / pl, tint, o.emit || 0);
  }

  /** A box from world-space axes ax (width) and az (depth). o.skip = faces to omit, e.g. '-y'. */
  box(map, c, sx, sy, sz, ax, az, o = {}) {
    const skip = o.skip || '';
    const faces = [
      ['+x', ax, UP, sz, sy, sx / 2], ['-x', ax.clone().negate(), UP, sz, sy, sx / 2],
      ['+z', az, UP, sx, sy, sz / 2], ['-z', az.clone().negate(), UP, sx, sy, sz / 2],
      ['+y', UP, az, sx, sz, sy / 2], ['-y', UP.clone().negate(), az, sx, sz, sy / 2],
    ];
    for (const [name, n, up, w, h, off] of faces) {
      if (skip.includes(name)) continue;
      const fo = o.faces && o.faces[name] ? { ...o, ...o.faces[name] } : o;
      const m = fo.map || map;
      this.rect(m, c.clone().addScaledVector(n, off), n, up, w, h, fo);
    }
  }

  /** Bake lighting and return meshes. `light` is the zone's shared flicker uniform. */
  meshes(light) {
    const out = [];
    for (const { batch: b, map, mat } of this.batches.values()) {
      const count = b.pos.length / 3;
      if (!count) continue;
      const col = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const px = b.pos[i * 3], py = b.pos[i * 3 + 1], pz = b.pos[i * 3 + 2];
        const nx = b.nor[i * 3], ny = b.nor[i * 3 + 1], nz = b.nor[i * 3 + 2];
        // emit 1 = fully self-lit; a fraction = a faint glow added to the baked light
        const glow = b.emit[i];
        let r = this.ambient[0] + glow, g = this.ambient[1] + glow, bl = this.ambient[2] + glow;
        if (glow >= 1) { r = g = bl = 1; }
        else {
          b.emit[i] = 0;
          for (const L of this.lights) {
            const dx = L.pos.x - px, dy = L.pos.y - py, dz = L.pos.z - pz;
            const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (dist > L.radius) continue;
            const f = 1 - (dist / L.radius) ** 2;
            const ndl = dist > 0.001 ? (nx * dx + ny * dy + nz * dz) / dist : 1;
            const k = L.intensity * f * f * (0.3 + 0.7 * Math.max(0, ndl));
            r += L.color[0] * k; g += L.color[1] * k; bl += L.color[2] * k;
          }
        }
        col[i * 3] = r * b.tint[i * 3]; col[i * 3 + 1] = g * b.tint[i * 3 + 1]; col[i * 3 + 2] = bl * b.tint[i * 3 + 2];
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('aEmit', new THREE.Float32BufferAttribute(b.emit, 1));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, psxMaterial(map, { light, ...mat }));
      mesh.matrixAutoUpdate = false;
      out.push(mesh);
    }
    return out;
  }
}

/** One lit area of the world: the hub, or one section's corridor + room. */
export class Zone {
  constructor(id) {
    this.id = id;
    this.b = new Builder();
    this.light = { value: 1 };
    this.group = new THREE.Group();
    this.fog = { color: [0, 0, 0], near: 2, far: 15 };
  }
  finish() {
    for (const m of this.b.meshes(this.light)) this.group.add(m);
    return this.group;
  }
}

/**
 * A local coordinate frame that writes into a zone. (x, y, d): x sideways, y up,
 * d outward from the frame origin. Directions are named '+x' '-x' '+d' '-d' '+y' '-y'.
 */
export class Frame {
  constructor(zone, origin, ax, ad, world) {
    this.zone = zone; this.b = zone.b; this.o = origin; this.ax = ax; this.ad = ad; this.world = world;
  }
  P(x, y, d) { return V(this.o.x, this.o.y + y, this.o.z).addScaledVector(this.ax, x).addScaledVector(this.ad, d); }
  N(name) {
    if (typeof name !== 'string') return name;
    const s = name[0] === '-' ? -1 : 1;
    const a = name[1] === 'x' ? this.ax : name[1] === 'd' ? this.ad : UP;
    return a.clone().multiplyScalar(s);
  }
  /** World point -> local { x, d } */
  toLocal(p) {
    const rx = p.x - this.o.x, rz = p.z - this.o.z;
    return { x: rx * this.ax.x + rz * this.ax.z, d: rx * this.ad.x + rz * this.ad.z };
  }

  light(x, y, d, color, intensity, radius) { this.b.light(this.P(x, y, d), color, intensity, radius); }

  /** Solid wall segment for the player to bump into. Returns it so doors can toggle `on`. */
  seg(x0, d0, x1, d1, tag) {
    const a = this.P(x0, 0, d0), b = this.P(x1, 0, d1);
    const s = { ax: a.x, az: a.z, bx: b.x, bz: b.z, on: true, tag };
    this.world.segs.push(s);
    return s;
  }
  block(x, d, sx, sd) {
    const x0 = x - sx / 2, x1 = x + sx / 2, d0 = d - sd / 2, d1 = d + sd / 2;
    this.seg(x0, d0, x1, d0); this.seg(x1, d0, x1, d1); this.seg(x1, d1, x0, d1); this.seg(x0, d1, x0, d0);
  }

  /** Flat panel (picture, sign, screen) at a point, facing `facing`. */
  panel(map, x, y, d, facing, w, h, o = {}) {
    const n = this.N(facing);
    const up = Math.abs(n.y) > 0.9 ? this.N(o.up || '+d') : UP;
    // self-lit panels need no extra vertices; lit ones need some for the flashlight to land on
    this.b.rect(map, this.P(x, y, d).addScaledVector(n, o.lift || 0), n, up, w, h, { cell: o.emit ? 99 : 0.45, ...o });
  }

  /** Something the player can click. Box centred at (x, y, d); see interact.js for the fields. */
  hit(x, y, d, sx, sy, sd, props) {
    const it = {
      c: this.P(x, y, d), ax: this.ax, ad: this.ad, hx: sx / 2, hy: sy / 2, hd: sd / 2,
      zone: this.zone.id, range: 3.4, enabled: true, ...props,
    };
    this.world.hits.push(it);
    return it;
  }

  /** A single panel in its own mesh, so its texture or visibility can change at runtime. */
  dynPanel(map, x, y, d, facing, w, h, o = {}) {
    const g = dynamicMesh((b) => {
      const n = this.N(facing);
      const up = Math.abs(n.y) > 0.9 ? this.N(o.up || '+d') : UP;
      b.rect(map, this.P(x, y, d).addScaledVector(n, o.lift || 0), n, up, w, h, { cell: 99, emit: 1, mat: { affine: 0 }, ...o });
    }, { light: this.zone.light });
    this.zone.group.add(g);
    const mesh = g.children[0];
    return {
      group: g, mesh,
      setMap(t) { mesh.material.uniforms.map.value = t; },
      set visible(v) { g.visible = v; },
      get visible() { return g.visible; },
    };
  }

  /** Vertical wall between two floor points, visible from the side named by `facing`. */
  wall(map, x0, d0, x1, d1, y0, y1, facing, o = {}) {
    const w = Math.hypot(x1 - x0, d1 - d0);
    this.b.rect(map, this.P((x0 + x1) / 2, (y0 + y1) / 2, (d0 + d1) / 2), this.N(facing), UP, w, y1 - y0,
      { tile: 2, offV: y0, ...o });
    if (o.solid !== false) this.seg(x0, d0, x1, d1);
  }

  floor(map, x0, x1, d0, d1, y, o = {}) {
    this.b.rect(map, this.P((x0 + x1) / 2, y, (d0 + d1) / 2), UP, this.ad, x1 - x0, d1 - d0, { planar: 2, ...o });
  }
  ceil(map, x0, x1, d0, d1, y, o = {}) {
    this.b.rect(map, this.P((x0 + x1) / 2, y, (d0 + d1) / 2), V(0, -1, 0), this.ad, x1 - x0, d1 - d0, { planar: 2, ...o });
  }

  /**
   * A rectangular room: floor, ceiling and four inward-facing walls.
   * gaps: { near|far|left|right: [a, b, height] } cuts a doorway from a to b
   * (measured along that wall) with a lintel above `height`; [a, b] alone removes
   * that stretch floor-to-ceiling. `true` leaves the whole side open.
   */
  shell({ x0, x1, d0, d1, h, wall, floor, ceil, gaps = {}, wallOpts = {}, floorOpts = {}, ceilOpts = {} }) {
    if (floor) this.floor(floor, x0, x1, d0, d1, 0, floorOpts);
    if (ceil) this.ceil(ceil, x0, x1, d0, d1, h, ceilOpts);
    const sides = {
      near: { fixed: d0, a: x0, b: x1, along: 'x', facing: '+d' },
      far: { fixed: d1, a: x0, b: x1, along: 'x', facing: '-d' },
      left: { fixed: x0, a: d0, b: d1, along: 'd', facing: '+x' },
      right: { fixed: x1, a: d0, b: d1, along: 'd', facing: '-x' },
    };
    for (const [name, s] of Object.entries(sides)) {
      const gap = gaps[name];
      if (gap === true) continue;
      const piece = (a, b, y0, y1, solid) => {
        if (b - a < 0.01 || y1 - y0 < 0.01) return;
        if (s.along === 'x') this.wall(wall, a, s.fixed, b, s.fixed, y0, y1, s.facing, { ...wallOpts, solid, offU: a });
        else this.wall(wall, s.fixed, a, s.fixed, b, y0, y1, s.facing, { ...wallOpts, solid, offU: a });
      };
      if (!gap) { piece(s.a, s.b, 0, h, true); continue; }
      piece(s.a, gap[0], 0, h, true);
      piece(gap[1], s.b, 0, h, true);
      if (gap[2] != null) piece(gap[0], gap[1], gap[2], h, false);
    }
  }

  /** Box prop. `rot` (radians) turns it about the vertical axis. */
  box(map, x, y, d, sx, sy, sd, o = {}) {
    let ax = this.ax, ad = this.ad;
    if (o.rot) {
      const c = Math.cos(o.rot), s = Math.sin(o.rot);
      ax = this.ax.clone().multiplyScalar(c).addScaledVector(this.ad, s);
      ad = this.ad.clone().multiplyScalar(c).addScaledVector(this.ax, -s);
    }
    this.b.box(map, this.P(x, y + sy / 2, d), sx, sy, sd, ax, ad, { cell: 0.7, tile: 1.5, ...o });
    if (o.solid) this.block(x, d, sx + 0.1, sd + 0.1);
  }
}

/** A separate small mesh for things that move (doors, the wheel, the camera on its tripod). */
export function dynamicMesh(build, { light = { value: 1 }, ambient = [0.35, 0.35, 0.38] } = {}) {
  const b = new Builder();
  b.ambient = ambient;
  build(b);
  const g = new THREE.Group();
  for (const m of b.meshes(light)) g.add(m);
  return g;
}

export { V, UP };
