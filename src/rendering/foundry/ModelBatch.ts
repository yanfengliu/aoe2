import { BatchedMesh, BufferAttribute, Color, FrontSide, Matrix4, Vector4, type Scene, type DataTexture, type BufferGeometry } from 'three';
import { artwork, type ArtworkId } from './artwork';
import { decodeArtwork, type AnimationFrames, type ArtworkDetail } from './decodeArtwork';
import { builtSurface } from './dressedBuilding';
import { prepareBuilding } from './buildingMesh';
import { markFirelight, markWeather } from './buildingWear';
import { trimBuildingFaces } from './buildingFaces';
import { actorDepth, memoryMaterial, modelMaterial, reflectionMaterial } from './material';
import { flameMaterial, mapFlames } from './flameMaterial';
import { shoalMaterial } from './submerged';
import type { TreeFields } from './treeShade';
import type { PoseAtlas } from './poseAtlas';

interface BatchOptions {
  atlas?: PoseAtlas;
  opacity?: number;
  cue?: boolean;
  surface?: 'flame' | 'memory' | 'reflection' | 'shoal';
  cover?: boolean;
  castShadow?: boolean;
  texture?: DataTexture;
  treeFields?: TreeFields;
}

interface MeshEntry {
  readonly id: number;
  readonly triangles: number;
  readonly fire?: number[][];
  readonly rig?: AnimationFrames;
}

interface Slot {
  readonly index: number;
  readonly matrix: Matrix4;
  geometry: number;
  tint: number;
  light: number;
}

// Three supplies the instance index alongside the depth after culling.
// Its type declarations currently list only the range and depth.
interface CoverRange {
  readonly z: number;
  readonly index?: number;
}

const color = new Color();
const dye = new Vector4();

/** One multidraw per material. Look up geometry by asset and reuse instance
 * slots in presentation order. Reusing a slot with a different asset updates
 * its draw range too, e.g. after fog changes or loading a different match. */
export class ModelBatch {
  private readonly entries = new Map<string, MeshEntry>();
  private readonly slots: Slot[] = [];
  private last?: MeshEntry;
  readonly mesh: BatchedMesh;
  private readonly material;
  private vertexBudget = 16384;
  private indexBudget = 65536;
  private capacity = 64;
  private previousCount = 0;
  private readonly mixedPoses: boolean;
  private readonly swimming: boolean;
  private readonly textured: boolean;
  private readonly weathered: boolean;
  private readonly litPoses: boolean;
  private readonly fireClock = { value: 0 };
  coverStencil = true;
  count = 0;
  triangles = 0;
  matrixWrites = 0;

  constructor(scene: Scene | null, name: string, options: BatchOptions = {}) {
    const { atlas = null, opacity = 1, cue = false, castShadow = false } = options;
    this.swimming = options.surface === 'shoal';
    this.material = options.surface === 'memory' ? memoryMaterial()
      : this.swimming ? shoalMaterial()
      : options.surface === 'flame' ? flameMaterial()
      : options.surface === 'reflection' ? reflectionMaterial()
      : modelMaterial(atlas, opacity, cue, options.cover ?? false, false, options.texture, options.treeFields, this.fireClock);
    this.textured = !!options.texture;
    this.weathered = this.textured && !!options.treeFields;
    this.litPoses = this.textured && atlas !== null;
    this.mesh = new BatchedMesh(this.capacity, this.vertexBudget, this.indexBudget, this.material);
    this.mesh.name = 'Foundry ' + name;
    this.mesh.frustumCulled = false; // individual instance culling stays enabled
    this.mesh.sortObjects = this.material.transparent && options.surface !== 'memory';
    this.mesh.visible = false;
    if (castShadow) {
      this.mesh.castShadow = true;
      this.mesh.receiveShadow = this.textured;
      if (atlas) {
        // Cast from the lit side
        // so boots, thin hooves and single-sided cloth still touch it.
        this.material.shadowSide = FrontSide;
        this.mesh.customDepthMaterial = actorDepth(atlas);
      }
    }
    this.mixedPoses = cue && atlas !== null;
    if (cue) {
      this.mesh.renderOrder = 1;
      this.mesh.setCustomSort(items => items.sort(this.coverOrder));
    }
    scene?.add(this.mesh);
  }

  // The stencil is consumed by the first passing sample. Give selected
  // silhouettes first choice, then the closest. Ordinary alpha blending
  // needs the reverse. Slots are appended and hidden, never removed.
  private readonly coverOrder = (a: CoverRange, b: CoverRange): number => {
    const priority = a.index === undefined || b.index === undefined
      ? 0 : this.slots[b.index].light - this.slots[a.index].light;
    const order = priority || a.z - b.z;
    return this.coverStencil ? order : -order;
  };

  private load(key: ArtworkId, detail?: ArtworkDetail, camera?: 'isometric', fires = 0): MeshEntry {
    const building = builtSurface(key);
    const prepared = building ? prepareBuilding(key, detail) : undefined;
    const { geometry, rig } = prepared ?? decodeArtwork(artwork[key], detail, this.textured ? key : undefined);
    const fire = prepared?.fire;
    if (building && !this.textured) geometry.deleteAttribute('finish');
    if (this.weathered) {
      markWeather(geometry, building);
      if (fires && fire?.length) {
        const [width, , depth] = artwork[key].size;
        markFirelight(geometry, Math.max(width, depth), fire, fires);
      }
    }
    if (camera === 'isometric') trimBuildingFaces(geometry);
    if (this.litPoses || this.swimming) {
      geometry.computeVertexNormals();
      const normals = geometry.getAttribute('normal');
      const packed = Int8Array.from(normals.array, value => Math.round(value * 127));
      geometry.setAttribute('normal', new BufferAttribute(packed, 3, true));
    }
    if (key === 'flame') mapFlames(geometry);
    return this.upload(geometry, rig, fire);
  }

  // Static, opaque sections use this batch's existing light, depth and
  // stencil passes. Each distinct rest mesh uploads once per renderer.
  section(geometry: BufferGeometry): (matrix: Matrix4, tint: number) => void {
    const entry = this.upload(geometry);
    return (matrix, tint) => this.placeEntry(entry, matrix, tint, 1);
  }

  private upload(geometry: BufferGeometry, rig?: AnimationFrames, fire?: number[][]): MeshEntry {
    const vertices = geometry.getAttribute('position').count;
    const indices = geometry.index!.count;
    // The common silhouette batch binds every rigid point to joint zero.
    if (this.mixedPoses && !rig) geometry.setAttribute('joints', new BufferAttribute(new Float32Array(vertices * 3), 3));
    if (vertices > this.mesh.unusedVertexCount || indices > this.mesh.unusedIndexCount) {
      this.vertexBudget = Math.max(this.vertexBudget * 2, this.vertexBudget + vertices);
      this.indexBudget = Math.max(this.indexBudget * 2, this.indexBudget + indices);
      this.mesh.setGeometrySize(this.vertexBudget, this.indexBudget);
    }
    const entry = { id: this.mesh.addGeometry(geometry), triangles: indices / 3, rig, fire };
    geometry.dispose();
    return entry;
  }

  // Read immediately after placing the building, before any moving parts.
  fireSources(): number[][] | undefined {
    return this.last?.fire;
  }

  // The fourth color channel carries the signed tail bend in this pass.
  tailBend(slot: number): number {
    return this.swimming ? this.slots[slot].light : 0;
  }

  rigAt(slot: number): AnimationFrames | undefined {
    const geometry = this.slots[slot]?.geometry;
    for (const entry of this.entries.values()) if (entry.id === geometry) return entry.rig;
    return undefined;
  }

  begin(sampleTimeMs = 0): void {
    this.fireClock.value = sampleTimeMs * 0.001;
    this.count = 0;
    this.triangles = 0;
    this.matrixWrites = 0;
  }

  put(
    key: ArtworkId,
    matrix: Matrix4,
    tint: number,
    light = 1,
    detail?: ArtworkDetail,
    camera?: 'isometric',
    fires = 0,
  ): AnimationFrames | undefined {
    const variant = typeof detail === 'object' ? detail.key : detail;
    const shape = variant !== undefined ? key + ':' + variant : key;
    const view = camera ? shape + ':iso' : shape;
    const model = fires && this.weathered ? view + ':fire' + fires : view;
    let entry = this.entries.get(model);
    if (!entry) {
      entry = this.load(key, detail, camera, fires);
      this.entries.set(model, entry);
    }
    this.placeEntry(entry, matrix, tint, light);
    return entry.rig;
  }

  private placeEntry(entry: MeshEntry, matrix: Matrix4, tint: number, light: number): void {
    this.last = entry;
    const n = this.count++;
    this.triangles += entry.triangles;
    let slot = this.slots[n];
    if (!slot) {
      if (n === this.capacity) this.mesh.setInstanceCount((this.capacity *= 2));
      const index = this.mesh.addInstance(entry.id);
      slot = { index, matrix: new Matrix4(), geometry: entry.id, tint: -1, light: -1 };
      this.slots.push(slot);
    } else if (n >= this.previousCount) {
      this.mesh.setVisibleAt(slot.index, true);
    }
    if (slot.geometry !== entry.id) {
      this.mesh.setGeometryIdAt(slot.index, entry.id);
      slot.geometry = entry.id;
    }
    if (!matrix.equals(slot.matrix)) {
      slot.matrix.copy(matrix);
      this.mesh.setMatrixAt(slot.index, matrix);
      this.matrixWrites++;
    }
    if (tint !== slot.tint || light !== slot.light) {
      color.setHex(tint);
      this.mesh.setColorAt(slot.index, dye.set(color.r, color.g, color.b, light));
      slot.tint = tint;
      slot.light = light;
    }
  }

  end(): void {
    for (let n = this.count; n < this.previousCount; n++) this.mesh.setVisibleAt(this.slots[n].index, false);
    this.previousCount = this.count;
    this.mesh.visible = this.count > 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.customDepthMaterial?.dispose();
    this.mesh.dispose();
    this.material.dispose();
  }
}
