import {
  Color,
  type DataTexture,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  type Object3D,
  Vector3,
} from 'three';
import { artwork } from '../foundry/artwork';
import { decodeArtwork } from '../foundry/decodeArtwork';
import type { AoeVoxelCameraView } from './aoeCameraSync';
import { DE_GROUND_KIND_CODE as kind } from './aoeDeGroundData';
import { hash01 } from './aoeVoxelRecipeTypes';
import { ripePasture } from './pastureGrowth';

// Per-frame hard limits even on very large monitors. The field meshes
// have 100, 160 and 150 triangles respectively. Distant pasture is in the turf.
const GRASS = 2304;
const SEEDS = 256;
const REEDS = 144;
const BANKS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;
const WIND = /* glsl */ `
#ifdef USE_INSTANCING
  vec2 root = instanceMatrix[3].xz;
  float sweep = dot(root, vec2(.78, .44)) - 4. * pasturePhase;
  float gust = .38 + .48 * sin(sweep) + .26 * sin(1.87 * dot(root,vec2(.32, .83)) - 7. * pasturePhase);
  vec2 breeze = vec2(.82,.57);
  // Undo each clump's random yaw so neighbouring stalks bend together.
  vec2 along = normalize(vec2(dot(instanceMatrix[0].xz, breeze), dot(instanceMatrix[2].xz, breeze)));
  transformed.xz += along * gust * position.y * position.y;
  transformed.y *= pastureHeight;
#endif`;

function field(parent: Object3D, material: MeshLambertMaterial, id: 'timothy' | 'sward' | 'cattails', limit: number) {
  const { geometry } = decodeArtwork(artwork[id]);
  geometry.computeVertexNormals();
  const mesh = new InstancedMesh(geometry, material, limit);
  mesh.count = 0;
  mesh.visible = false;
  mesh.name = 'Meadow ' + id;
  mesh.receiveShadow = true;
  // The instance window below is already clipped to the camera.
  mesh.frustumCulled = false;
  parent.add(mesh);
  return mesh;
}

function dry(cells: Uint8Array, fields: Uint8Array, at: number, stride: number) {
  if (fields[at] !== 255 || fields[at + 1] !== 255) return false;
  if (cells[at] !== kind.grass && cells[at] !== kind.hill) return false;
  if (cells[at + 1] !== 0 || fields[at + 2] !== 0) return false;
  // At the boundary a raised tip can reach a neighbour in screen space.
  // Skip the damp bank and the full shroud rim, without querying hidden terrain.
  for (let row = at - stride; row <= at + stride; row += stride)
    for (let j = row - 4; j <= row + 4; j += 4) {
      if (fields[j + 1] !== 255 || fields[j + 3] !== 0) return false;
    }
  return true;
}

function water(cells: Uint8Array, mask: Uint8Array, at: number) {
  return mask[at] === 255 && mask[at + 3] === 255 && cells[at] === kind.water;
}

function submit(mesh: InstancedMesh) {
  mesh.visible = mesh.count > 0;
  if (!mesh.visible) return;
  for (const attribute of [mesh.instanceMatrix, mesh.instanceColor!]) {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, attribute.itemSize * mesh.count);
    attribute.needsUpdate = true;
  }
}

/** Camera-local geometry sampled only from the two presented terrain
 * textures. Camera motion never reseeds an individual plant. */
export class Meadow {
  private readonly material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  private readonly phase = { value: 0 };
  private readonly scale = { value: 1 };
  private readonly grass: InstancedMesh;
  private readonly ears: InstancedMesh;
  private readonly reeds: InstancedMesh;
  private readonly transform = new Matrix4();
  private readonly size = new Vector3();
  private readonly tint = new Color();
  private cells?: DataTexture;
  private fields?: DataTexture;
  private cellVersion = -1;
  private fieldVersion = -1;
  private window = '';

  constructor(parent: Object3D) {
    this.material.onBeforeCompile = (shader) => {
      // Thin blades transmit sunlight. Bias the two lit sides toward the
      // sky instead of treating the back like a solid downward-facing wall.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal = normalize( normal * .31 + viewMatrix[1].xyz );',
      );
      shader.uniforms.pasturePhase = this.phase;
      shader.uniforms.pastureHeight = this.scale;
      shader.vertexShader =
        'uniform float pasturePhase;\nuniform float pastureHeight;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + WIND);
    };
    this.material.customProgramCacheKey = () => 'aoe2-meadow-1';
    this.grass = field(parent, this.material, 'sward', GRASS);
    this.ears = field(parent, this.material, 'timothy', SEEDS);
    this.reeds = field(parent, this.material, 'cattails', REEDS);
  }

  private bank(x: number, z: number, at: number, stride: number, cells: Uint8Array, mask: Uint8Array) {
    if (this.reeds.count >= REEDS || mask[at] !== 255 || mask[at + 1] !== 255) return;
    if (cells[at] !== kind.grass || mask[at + 2] || cells[at + 1] || hash01(x, z, 457) > 0.39) return;
    for (let row = at - stride; row <= at + stride; row += stride)
      for (let j = row - 4; j <= row + 4; j += 4) if (!mask[j + 1]) return;

    // Face a visible, continuous stretch of water. Skip isolated puddles
    // where a tall plant would hide most of the opening.
    for (const [dx, dz] of BANKS) {
      const wet = at + dx * 4 + dz * stride;
      if (!water(cells, mask, wet)) continue;
      const along = dx * stride - dz * 4;
      const before = water(cells, mask, wet - along),
        after = water(cells, mask, wet + along);
      if (!before && !after) continue;
      const pair = hash01(x, z, 458) < 0.57;
      const side = before && (!after || hash01(x, z, 459) > 0.5) ? -1 : 1;
      for (let i = 0; i <= Number(pair); ++i) {
        const salt = 460 + i * 8;
        const shore = 0.25 + hash01(x, z, salt) * 0.11;
        const offset = side * (hash01(x, z, salt + 1) * 0.15 + (i ? -0.2 : 0.07));
        this.place(x, z, salt, this.reeds, x + 0.5 + dx * shore - dz * offset, z + 0.5 + dz * shore + dx * offset);
      }
      return;
    }
  }

  private plant(x: number, z: number, salt: number, mesh: InstancedMesh) {
    const px = x + 0.135 + 0.73 * hash01(x, z, salt),
      pz = z + 0.135 + 0.73 * hash01(x, z, salt + 1);
    this.place(x, z, salt, mesh, px, pz);
  }

  private place(x: number, z: number, salt: number, mesh: InstancedMesh, px: number, pz: number) {
    if (mesh.count === mesh.instanceMatrix.count) return;
    const yaw = hash01(x, z, salt + 2) * Math.PI * 2;
    const tuft = mesh === this.grass;
    const stem = mesh === this.ears;
    const h = (tuft ? 0.89 : stem ? 0.86 : 1.19) + 0.65 * hash01(x, z, salt + 3);
    const width = (tuft ? 1.33 : stem ? 1.21 : 0.95) + 0.37 * hash01(x, z, salt + 4);
    this.transform
      .makeRotationY(yaw)
      .scale(this.size.set(width, h, width))
      .setPosition(px, -0.004, pz);
    const dry = hash01(x, z, salt + 5);
    if (tuft || stem) {
      const sun = 0.75 * ripePasture(x, z) + 0.25 * dry;
      this.tint.setRGB(0.58 + sun * 1.15, 0.81 + sun * 0.28, 0.69 + sun * 0.18);
    } else this.tint.setRGB(0.71 + dry * 0.36, 0.78 + dry * 0.19, 0.77 + dry * 0.11);
    mesh.setMatrixAt(mesh.count, this.transform);
    mesh.setColorAt(mesh.count++, this.tint);
  }

  update(view: AoeVoxelCameraView, cells: DataTexture, fields: DataTexture, timeMs: number) {
    const { zoom, width, height, center } = view;
    this.phase.value = ((timeMs % 20000) * Math.PI) / 10000;
    this.scale.value = Math.min(1, Math.max(0, (zoom - 0.92) * 2.15));
    // The three fans in meadow.mjs are ordered tallest first. Submit
    // only complete blades while the shorter fans are below a pixel.
    const blades = zoom < 1.4 ? 8 : zoom < 1.86 ? 15 : 20;
    this.grass.geometry.setDrawRange(0, blades * 5 * 3);
    // In camera space a cell centre has grid coordinates (x-z,x+z+1).
    // Snap the padded window. Most frames only update the breeze.
    const u = Math.round((center.x - center.z) / 4) * 4;
    const v = Math.round((center.x + center.z) / 4) * 4;
    const du = Math.min(96, Math.ceil(width / (64 * zoom)) + 4);
    const dv = Math.min(160, Math.ceil(height / (32 * zoom)) + 5);
    const { width: cols, height: rows, data } = cells.image;
    if (
      !Number.isSafeInteger(u) ||
      !Number.isSafeInteger(v) ||
      !(width > 0 && height > 0) ||
      !Number.isFinite(width + height + zoom) ||
      u + du <= -rows ||
      u - du >= cols ||
      v + dv < 1 ||
      v - dv >= rows + cols
    )
      return this.hide();
    const key = [u, v, du, dv].join('/');
    if (
      this.window === key &&
      this.cells === cells &&
      this.fields === fields &&
      this.cellVersion === cells.version &&
      this.fieldVersion === fields.version
    )
      return;
    this.window = key;
    this.cells = cells;
    this.fields = fields;
    this.cellVersion = cells.version;
    this.fieldVersion = fields.version;
    this.grass.count = this.ears.count = this.reeds.count = 0;
    const mask = fields.image.data as Uint8Array;
    const area = (du + 1) * (dv + 1);
    const density = Math.min(1, GRASS / (5.4 * area));
    const seedDensity = Math.min(1, SEEDS / (0.86 * area));
    for (let a = u - du; a <= u + du; a++) {
      const start = v - dv;
      for (let b = start + ((start + a + 1) & 1); b <= v + dv; b += 2) {
        const x = (b + a - 1) / 2,
          z = (b - a - 1) / 2;
        if (x < 1 || z < 1 || x >= cols - 1 || z >= rows - 1) continue;
        const at = (z * cols + x) * 4;
        if (!dry(data as Uint8Array, mask, at, cols * 4)) {
          this.bank(x, z, at, cols * 4, data as Uint8Array, mask);
          continue;
        }
        const ripe = ripePasture(x, z);
        const stand = hash01(x, z, 301);
        const growth = 0.64 * ripe + 0.36 * stand;
        for (let j = 0; j < 4; ++j) {
          const salt = 311 + j * 9;
          if (hash01(x, z, salt) < density * (0.27 + 0.7 * growth)) this.plant(x, z, salt + 1, this.grass);
        }
        // The paired stems leave generous clear ground between stands.
        // A few isolated plants also survive at the green edge.
        if (hash01(x, z, 357) < seedDensity * (0.033 + 0.28 * ripe * ripe)) {
          this.plant(x, z, 370, this.ears);
          if (stand < ripe) this.plant(x, z, 385, this.ears);
          if (stand < 0.28 * ripe) this.plant(x, z, 399, this.ears);
        }
      }
    }
    submit(this.grass);
    submit(this.ears);
    submit(this.reeds);
  }

  hide(): void {
    this.window = '';
    this.cells = this.fields = undefined;
    this.grass.visible = this.ears.visible = this.reeds.visible = false;
  }

  dispose(): void {
    this.hide();
    for (const mesh of [this.grass, this.ears, this.reeds]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.material.dispose();
  }
}
