import { type Matrix4, type Scene, ShaderMaterial, Vector3 } from 'three';

import type { ProjectedEntityView } from '../../game/simulation/types';
import type { ArtworkId } from './artwork';
import { OverlayQuads } from './OverlayQuads';
import { shipSection } from './shipSection';

const bladeTip = new Vector3();
const bladeStep = .42;

// A hull can straddle a bank or the very last tile in sight. Address the
// nearest five rows of five cells from two exact integers per instance.
// The longest rotated wake fits inside a radius of two tiles.
const vertexShader = /* glsl */ `
attribute vec4 portRow;
attribute vec4 starboardRow;
attribute vec4 anchor;
attribute vec4 water;
attribute vec4 shape;
attribute vec4 shroud;
varying vec4 port;
varying vec4 starboard;
varying vec2 local;
varying vec2 cell;
varying vec4 hull;
varying vec4 flow;
varying vec4 shadowBits;
void main() {
  port = portRow;
  starboard = starboardRow;
  hull = shape;
  shadowBits = shroud;
  flow = vec4(water.xyz, anchor.w);
  float width = shape.x + .16 + .55 * water.z;
  float lengthZ = shape.y - shape.z + .28 + 1.0 * water.z;
  // Screen-up in the quad is -Z in the world. Keep the front face facing the sky.
  local = vec2(position.x * width, shape.y + .14 - (.5 + .5 * position.y) * lengthZ);
  float c = cos(anchor.z), s = sin(anchor.z);
  vec2 delta = mat2(c, -s, s, c) * local;
  cell = fract(anchor.xy) + delta;
  vec2 center = anchor.xy + delta;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(center.x, water.w + .012, center.y, 1.);
}
`;

const fragmentShader = /* glsl */ `
varying vec4 port;
varying vec4 starboard;
varying vec2 local;
varying vec2 cell;
varying vec4 hull;
varying vec4 flow;
varying vec4 shadowBits;

// Match the Natural ground's darkening inside the last known cell.
// A 7x7 neighbourhood includes one extra neighbour around the 5x5 wake.
float lightAtEdge(ivec2 tile) {
  if (all(equal(shadowBits, vec4(0.)))) return 1.;
  vec2 f = fract(cell) - .5;
  float nearest = 1.;
  for (int y = -1; y <= 1; ++y) {
    int j = tile.y + y + 1;
    int row = int(shadowBits[j / 2] + .5) >> ((j & 1) * 7);
    for (int x = -1; x <= 1; ++x) {
      if ((row & (1 << (tile.x + x + 1))) == 0) continue;
      vec2 d = max(abs(f - vec2(x, y)) - .5, vec2(0.));
      nearest = min(nearest, dot(d, d));
    }
  }
  float edge = smoothstep(0., .89, sqrt(nearest));
  return edge * edge;
}

// Smooth noise carried aft. Repeat the lattice at 64 so the CPU can
// wrap displayed seconds without a visible jump in a long replay.
float spraySeed(vec2 p) {
  vec3 h = fract(mod(p.xyx, 64.) * vec3(.1031, .103, .0973));
  h += dot(h, h.yzx + 33.33);
  return fract((h.x + h.y) * h.z);
}

float turbulence(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 w = f * f * (3. - 2. * f);
  return mix(mix(spraySeed(i), spraySeed(i + vec2(1., 0.)), w.x),
    mix(spraySeed(i + vec2(0., 1.)), spraySeed(i + vec2(1.)), w.x), w.y);
}

float band(float d, float width, float pixel) {
  float a = d / (width + pixel);
  return exp(-a * a);
}

// Three short fans trail the actual tails. Break the pressure ridges
// apart as they spread aft, so the school has no fixed circular outline.
float eddy(vec2 p, float arc, float pixel) {
  float aft = .004 - p.y;
  float fan = smoothstep(-.026, .017, aft) * (1. - smoothstep(.042, .193, aft));
  float d = abs(p.x + .047 * (arc - .5)) - .041 - .42 * aft;
  return fan * band(d, .019 + .048 * max(aft, 0.), pixel);
}

vec4 shoal(vec2 p, float age, float pixel) {
  float arc = turbulence(p * vec2(24., 37.) + vec2(age, age * 6.));
  float light = eddy(p - port.xy, arc, pixel)
    + .79 * eddy(p - port.zw, arc, pixel) + .73 * eddy(p - starboard.xy, arc, pixel);
  float glint = light * smoothstep(.32, .78, arc);
  float contact = .14 * (1. - smoothstep(.08, .4, length(p)));
  return vec4(mix(vec3(.01, .105, .134), vec3(.42, .82, .79), glint), contact + .33 * glint);
}

void main() {
  vec2 p = local;
  float motion = flow.z;
  float halfBeam = hull.x;
  float fromBow = hull.y - p.y;
  float lengthZ = hull.y - hull.z;
  float t = fromBow / lengthZ;
  float phase = flow.w;
  float pixel = clamp(.58 * length(vec2(dFdx(p.x), dFdy(p.x))), .003, .035);

  ivec2 tile = ivec2(floor(cell)) + 2;
  if (min(tile.x, tile.y) < 0 || max(tile.x, tile.y) > 4) discard;
  int bit = tile.x + 5 * tile.y;
  int seen = int((bit < 16 ? flow.x : flow.y) + .5);
  if ((seen & (1 << (bit & 15))) == 0) discard;

  if (hull.w < 0.) {
    gl_FragColor = shoal(p, phase, pixel);
    gl_FragColor.a *= lightAtEdge(tile);
  } else {
    // The hull darkens the water directly under it, with very little
    // disturbance at rest. The wind texture remains visible through it.
    float ends = abs(t - .5) * 2.;
    float taper = sqrt(max(0., 1. - ends * ends));
    float spread = halfBeam * mix(1. - .55 * smoothstep(.72, 1., ends), taper, hull.w);
    float edge = max(abs(p.x) - spread, max(-fromBow, hull.z - p.y));
    float contact = .51 * (1. - smoothstep(-.047, .118, edge));
    float froth = 0., wash = 0.;
    if (motion > .001) {
      float r = abs(p.x);
      vec2 current = vec2(p.x * 13., fromBow * 10. - phase * 7.);
      float eddy = turbulence(current);
      float spray = turbulence(vec2(current.x * 2.68 + eddy, fromBow * 33. - phase * 23.));
      float offset = .047 * (eddy - .5) + .021 * (spray - .5);
      float trail = -p.y + hull.z;
      float end = (1. - smoothstep(.13, 1.01, trail / motion)) * smoothstep(-.08, .04, fromBow);

      // Bow displacement rolls out from each shoulder. Short, broken
      // crests lose energy towards the diverging arms of the wake.
      float shoulder = halfBeam * (.45 + .57 * smoothstep(.0, .19, t));
      float arm = r - shoulder - .016 - offset - motion * .247 * max(0., fromBow - .085);
      float pressure = exp(-1.07 * max(0., fromBow));
      float flare = band(arm, .027 + .033 * t, pixel);
      float bow = band(edge - .01 - offset, .044, pixel);
      float bubbles = smoothstep(.25, .78, .42 * eddy + .65 * spray);
      froth = pressure * (.22 + .88 * bubbles) * max(bow, flare);
      wash = pressure * band(arm + .021, .093, pixel) * (.52 + .39 * eddy);

      // The stern leaves a churned band between its two receding waves.
      float aft = smoothstep(-.17, .075, trail);
      float width = halfBeam * .78 + .222 * max(0., trail);
      float curl = r - width + 1.27 * offset;
      float core = 1. - smoothstep(.32, 1.12, r / width);
      wash += aft * (core * (.37 + .52 * eddy) + .43 * band(curl, .074, pixel));
      froth += aft * bubbles * (.51 * core + .67 * band(curl, .038, pixel));
      // The blade passes the water surface twice per stroke. Its
      // height comes from the posed bank, including roll and pitch.
      vec4 blade = p.x < 0. ? port : starboard;
      if (blade.z < .1) {
        float spacing = halfBeam * ${(bladeStep / shipSection('longship').halfBeam).toFixed(8)};
        float position = (p.y - blade.y) / spacing;
        float row = clamp(floor(position) + .5, -1.5, 1.5);
        float dip = 1. - smoothstep(-.035, .014, blade.z + row * blade.w);
        vec2 q = vec2(r - blade.x, (position - row) * spacing);
        float swirl = band(length(q * vec2(1., .72)) - offset, .054, pixel);
        wash += dip * (.53 + .45 * eddy) * swirl;
        froth += dip * (.15 + .86 * bubbles) * swirl;
      }
      float fade = end * motion;
      wash = min(.65, wash * fade);
      froth = min(.94, froth * fade);
    }
    float alpha = max(froth, wash);
    vec3 foam = mix(vec3(.049, .47, .535), vec3(.85, .993, .967), froth);
    gl_FragColor = vec4(mix(vec3(.004, .052, .079), foam, alpha / max(.001, alpha + contact * (1. - alpha))),
      (alpha + contact * (1. - alpha)) * lightAtEdge(tile));
  }
  #include <colorspace_fragment>
}
`;

/** Use only terrain in sight in this exact frame. Do not reconstruct
 * visibility from the full map or hold on to water from previous sight. */
export class ShipWakes {
  private readonly quads: OverlayQuads;
  private fish = 0;

  get schools(): number { return this.fish; }
  private visible?: readonly ProjectedEntityView[];
  private unknown?: (x: number, z: number) => boolean;
  private rows?: Map<number, Set<number>>;

  constructor(scene: Scene) {
    const material = new ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, depthWrite: false, toneMapped: false,
    });
    this.quads = new OverlayQuads(scene, 'Foundry wakes', 0, material, ['anchor', 'water', 'shape', 'shroud', 'portRow', 'starboardRow']);
  }

  get count(): number {
    return this.quads.count;
  }

  begin(visible?: readonly ProjectedEntityView[], unknown?: (x: number, z: number) => boolean): void {
    this.fish = 0;
    this.unknown = unknown;
    this.quads.begin();
    if (visible !== this.visible) {
      this.visible = visible;
      this.rows = undefined;
    }
  }

  private indexWater(): void {
    if (!this.visible) return;
    if (!this.rows) {
      this.rows = new Map();
      for (const cell of this.visible) {
        if (cell.entityType !== 'water' || cell.isMemory) continue;
        let row = this.rows.get(cell.y);
        if (!row) this.rows.set(cell.y, row = new Set());
        row.add(cell.x);
      }
    }
  }

  // Share the same sparse visibility index with stationary shore objects.
  // A tall tree can reach several tiles from its trunk in the reflected view.
  nearWater(x: number, z: number, radius: number): boolean {
    this.indexWater();
    if (!this.rows?.size) return false;
    for (let j = Math.floor(z - radius); j <= z + radius; j++) {
      const row = this.rows.get(j);
      if (!row) continue;
      for (let i = Math.floor(x - radius); i <= x + radius; i++) if (row.has(i)) return true;
    }
    return false;
  }

  private mask(x: number, z: number): number {
    this.indexWater();
    const cx = Math.floor(x), cz = Math.floor(z);
    if (!this.rows?.get(cz)?.has(cx)) return 0;
    let bits = 0;
    for (let j = 0; j < 5; j++) {
      const row = this.rows.get(cz + j - 2);
      if (!row) continue;
      for (let i = 0; i < 5; i++) if (row.has(cx + i - 2)) bits |= 1 << (5 * j + i);
    }
    return bits;
  }

  // Pack two rows per lane. Unlike the water coverage, this tests only
  // whether a cell has ever been explored. A visible bank casts no fog.
  private darkness(left: number, top: number, rows = 2): number {
    if (!this.unknown) return 0;
    let bits = 0;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < 7; i++) if (this.unknown(left + i, top + j)) bits |= 1 << (7 * j + i);
    }
    return bits;
  }

  put(key: ArtworkId, x: number, z: number, ground: number, yaw: number, scale: number, motion: number, phase: number): number {
    // Instanced attributes round to Float32. Choose both mask origins
    // after that rounding too, or fract(anchor.xy) can be one cell off.
    x = Math.fround(x);
    z = Math.fround(z);
    const mask = this.mask(x, z);
    if (!mask) return -1;
    const { halfBeam, bow, stern } = shipSection(key);
    const pointed = key === 'trireme' || key === 'dragonBoat' || key === 'ferry';
    const i = this.quads.next();
    const left = Math.floor(x) - 3, top = Math.floor(z) - 3;
    const { anchor, water, shape, shroud, portRow, starboardRow } = this.quads.mesh.geometry.attributes;
    portRow.setXYZW(i, 0, 0, 1, 0);
    starboardRow.setXYZW(i, 0, 0, 1, 0);
    shroud.setXYZW(i, this.darkness(left, top), this.darkness(left, top + 2),
      this.darkness(left, top + 4), this.darkness(left, top + 6, 1));
    anchor.setXYZW(i, x, z, yaw, phase);
    water.setXYZW(i, mask & 65535, mask >>> 16, Math.min(1, motion * 1.41), ground);
    if (key === 'fish') {
      // Reserve room behind each tip for the short trailing eddies.
      shape.setXYZW(i, .42, .28, -.564, -1);
      this.fish++;
    } else {
      shape.setXYZW(i, halfBeam * scale, bow * scale, stern * scale, Number(pointed));
    }
    return i;
  }

  // One school fits in a single quad. A fish uses no oars, so the two
  // blade rows can hold all three displaced tips at full precision.
  tail(i: number, lane: number, pose: Matrix4, dx: number, dz: number): void {
    const { anchor, portRow, starboardRow } = this.quads.mesh.geometry.attributes;
    const tip = bladeTip.set(dx, 0, dz).applyMatrix4(pose);
    const x = tip.x - anchor.getX(i), z = tip.z - anchor.getY(i);
    const yaw = anchor.getZ(i), c = Math.cos(yaw), s = Math.sin(yaw);
    const across = c * x - s * z, ahead = s * x + c * z;
    if (lane === 0) portRow.setXY(i, across, ahead);
    else if (lane === 1) {
      portRow.setZ(i, across);
      portRow.setW(i, ahead);
    }
    else starboardRow.setXY(i, across, ahead);
  }

  /** Project the posed blade row into the same yaw frame as the wake. */
  paddles(i: number, side: number, pose: Matrix4): void {
    const { anchor, water, portRow, starboardRow } = this.quads.mesh.geometry.attributes;
    const tip = bladeTip.set(.396, .0625, 0).applyMatrix4(pose);
    const dx = tip.x - anchor.getX(i), dz = tip.z - anchor.getY(i);
    const yaw = anchor.getZ(i), c = Math.cos(yaw), s = Math.sin(yaw);
    const row = side < 0 ? portRow : starboardRow;
    row.setXYZW(i, Math.abs(c * dx - s * dz), s * dx + c * dz,
      tip.y - water.getW(i), side * bladeStep * pose.elements[9]);
  }

  end(): void {
    this.quads.end();
  }

  dispose(): void {
    this.begin();
    this.quads.dispose();
  }
}
