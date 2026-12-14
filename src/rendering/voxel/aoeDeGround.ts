// One textured mesh shares the scene and depth buffer with the models.
// Analytic ground picking uses the top face at y=0. The four edges run
// down to y=-1. The shader reads the changing fog, while the geometry
// changes only when the map size changes.
//
// It draws in one of two tiers (aoeDeGroundTier.ts): the full blend, or one surface sample per pixel where the
// renderer is a CPU rasteriser. The tier is a define in the one material, so each tier is its own program.

import {
  BufferGeometry,
  type Camera,
  type Texture,
  type WebGLRenderer,
  ClampToEdgeWrapping,
  DataArrayTexture,
  DataTexture,
  Float32BufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshLambertMaterial,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
  Vector2,
} from 'three';

import { DE_GROUND_KIND_CODE, type DeGroundData } from './aoeDeGroundData';
import {
  DE_GROUND_DETAIL_SIZE,
  DE_GROUND_LAYERS,
  DE_GROUND_MACRO_SIZE,
  deGroundDetailBytes,
  deGroundMacroBytes,
} from './aoeDeGroundDetail';
import { writeRimMasks } from './aoeDeGroundRim';
import { DE_GROUND_PROGRAM_KEY, spliceDeGroundShader, type DeGroundUniforms } from './aoeDeGroundShader';
import type { AoeVoxelCameraView } from './aoeCameraSync';
import { Meadow } from './Meadow';
import type { DeGroundTier } from './aoeDeGroundTier';
import type { TreeFields } from '../foundry/treeShade';
import { seaChart, type SeaChart, WaveClock } from './seaState';
import { RIPPLE_SIZE, windRipples } from './windRipples';

/** The map's top face and its four edge faces, in world units: a cell (x, z) spans [x, x+1] x [z, z+1]. */
export function createDeGroundGeometry(width: number, height: number): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const quad = (corners: readonly (readonly [number, number, number])[], normal: readonly [number, number, number]) => {
    const first = positions.length / 3;
    for (const corner of corners) {
      positions.push(...corner);
      normals.push(...normal);
    }
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  // Wound counter-clockwise seen from outside, so each face's front looks along its normal.
  quad([[0, 0, 0], [0, 0, height], [width, 0, height], [width, 0, 0]], [0, 1, 0]);
  quad([[0, -1, height], [width, -1, height], [width, 0, height], [0, 0, height]], [0, 0, 1]);
  quad([[width, -1, height], [width, -1, 0], [width, 0, 0], [width, 0, height]], [1, 0, 0]);
  quad([[width, -1, 0], [0, -1, 0], [0, 0, 0], [width, 0, 0]], [0, 0, -1]);
  quad([[0, -1, 0], [0, -1, height], [0, 0, height], [0, 0, 0]], [-1, 0, 0]);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

function detailTexture(): DataArrayTexture {
  const texture = new DataArrayTexture(
    deGroundDetailBytes(),
    DE_GROUND_DETAIL_SIZE,
    DE_GROUND_DETAIL_SIZE,
    DE_GROUND_LAYERS.length,
  );
  texture.format = RGBAFormat;
  texture.type = UnsignedByteType;
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function macroTexture(): DataTexture {
  const texture = new DataTexture(deGroundMacroBytes(), DE_GROUND_MACRO_SIZE, DE_GROUND_MACRO_SIZE, RGBAFormat);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function mapTexture(bytes: Uint8Array, width: number, height: number): DataTexture {
  const texture = new DataTexture(bytes, width, height, RGBAFormat, UnsignedByteType);
  // texelFetch still reads the exact kind, including the unknown sentinel.
  // The cheaper shader also interpolates the two land coverage channels.
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function rippleTexture(): DataTexture {
  const texture = new DataTexture(windRipples(), RIPPLE_SIZE, RIPPLE_SIZE, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function coastTexture(data: DeGroundData): DataTexture {
  const texture = new DataTexture(seaChart(data).data, data.width, data.height, RGBAFormat);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Open water and unrevealed ground have the same fetch. A change of
// soil, vegetation or visibility alone leaves the chart intact.
function coastChanged(previous: Uint8Array, next: Uint8Array): boolean {
  const land = (kind: number) => kind !== 0 && kind !== DE_GROUND_KIND_CODE.water;
  for (let i = 0; i < next.length; i += 4) {
    if (land(previous[i]!) !== land(next[i]!)) return true;
  }
  return false;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  // Compare one RGBA texel per read. DataView also accepts unaligned slices.
  const left = new DataView(a.buffer, a.byteOffset, a.byteLength);
  const right = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let i = 0;
  for (; i + 4 <= a.length; i += 4) if (left.getUint32(i) !== right.getUint32(i)) return false;
  for (; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export class AoeDeGround {
  /** Added to the scene the runtime borrows; hidden while another ground draws. */
  readonly mesh: Mesh<BufferGeometry, MeshLambertMaterial>;
  private readonly uniforms: DeGroundUniforms;
  private readonly mapSize = new Vector2(1, 1);
  private detail: DataArrayTexture | null = null;
  private macro: DataTexture | null = null;
  private cells: DataTexture | null = null;
  private rimCells: DataTexture | null = null;
  private fields: DataTexture | null = null;
  private ripples: DataTexture | null = null;
  private coast: DataTexture | null = null;

  /** CPU hull sampling reads the very same bytes as the shader. */
  get coastField(): SeaChart | undefined {
    return this.coast?.image as SeaChart | undefined;
  }
  private meadow?: Meadow;
  private readonly waves = new WaveClock();
  private width = 0;
  private height = 0;
  private drawnTier: DeGroundTier = 'blend';
  private deferredDisposals: Set<{ dispose(): void }> | null = null;

  constructor(
    reflections?: { draw(renderer: WebGLRenderer, camera: Camera, pixel: Vector2): Texture | null },
    private readonly treeFields?: TreeFields,
  ) {
    const material = new MeshLambertMaterial({ color: 0xffffff });
    this.uniforms = {
      deCells: { value: null },
      deFields: treeFields?.mask ?? { value: null },
      deDetail: { value: null },
      deMacro: { value: null },
      deMapSize: { value: this.mapSize },
      deRipples: { value: null },
      deCoast: { value: null },
      deWavePhase: { value: this.waves.phase },
      deDrift: { value: this.waves.drift },
      deReflected: { value: null },
      deScreenPixel: { value: new Vector2() },
    };
    material.onBeforeCompile = (shader) => spliceDeGroundShader(shader, this.uniforms);
    material.customProgramCacheKey = () => `${DE_GROUND_PROGRAM_KEY}:${this.drawnTier}`;
    // Read-only diagnostics: the textures the shader samples, so a test can see what the ground was given.
    material.userData.deGroundUniforms = this.uniforms;
    this.mesh = new Mesh(createDeGroundGeometry(1, 1), material);
    this.mesh.name = 'aoe2-de-ground';
    if (reflections) this.mesh.onBeforeRender = (renderer, _scene, camera) => {
      const pixel = this.uniforms.deScreenPixel.value;
      pixel.set(0, 0);
      this.uniforms.deReflected.value = this.tier === 'blend' ? reflections.draw(renderer, camera, pixel) : null;
    };
    this.mesh.visible = false;
  }

  /** Whether the ground is in the picture. */
  get visible(): boolean {
    return this.mesh.visible;
  }

  /** Which shader draws the ground. */
  get tier(): DeGroundTier {
    return this.drawnTier;
  }

  /** Draws with the given tier from the next frame. A change builds that tier's program once. */
  setTier(tier: DeGroundTier): void {
    if (tier === this.drawnTier) return;
    this.drawnTier = tier;
    this.bindCells();
    if (this.treeFields) this.treeFields.singleSample.value = tier === 'single-sample';
    const material = this.mesh.material;
    material.defines = tier === 'single-sample' ? { DE_GROUND_SINGLE_SAMPLE: '' } : {};
    material.needsUpdate = true;
  }

  /** A derived texture for the one-sample shader only. Rebuild from the
   * restored cells on rollback, without extending the resource transaction. */
  private bindCells(): void {
    if (!this.cells || this.drawnTier === 'blend') {
      this.rimCells?.dispose();
      this.rimCells = null;
      this.uniforms.deCells.value = this.cells;
      return;
    }
    const { width, height } = this;
    const image = this.rimCells?.image;
    if (!this.rimCells || image?.width !== width || image.height !== height) {
      this.rimCells?.dispose();
      this.rimCells = mapTexture(new Uint8Array(4 * width * height), width, height);
    }
    writeRimMasks(this.rimCells.image.data as Uint8Array, this.cells.image.data as Uint8Array, width, height);
    this.rimCells.needsUpdate = true;
    this.uniforms.deCells.value = this.rimCells;
  }

  /** Keep the outgoing ground alive until a bridge's whole presentation commits. */
  beginUpdate(): { commit(): void; rollback(): void } {
    if (this.deferredDisposals) throw new Error('Natural ground already has an unfinished bridge update.');
    const previous = { cells: this.cells, fields: this.fields, geometry: this.mesh.geometry,
      width: this.width, height: this.height, mapX: this.mapSize.x, mapY: this.mapSize.y,
      visible: this.mesh.visible,
      coast: this.coast, time: this.waves.timeMs,
      chart: this.coast?.image,
      cellBytes: this.cells ? new Uint8Array(this.cells.image.data as Uint8Array) : null,
      fieldBytes: this.fields ? new Uint8Array(this.fields.image.data as Uint8Array) : null };
    const deferred = new Set<{ dispose(): void }>();
    this.deferredDisposals = deferred;
    let active = true;
    return {
      commit: () => {
        if (!active) return;
        active = false;
        this.deferredDisposals = null;
        for (const resource of deferred) resource.dispose();
      },
      rollback: () => {
        if (!active) return;
        active = false;
        this.deferredDisposals = null;
        if (this.coast !== previous.coast) this.coast?.dispose();
        this.waves.set(previous.time);
        this.coast = previous.coast;
        this.uniforms.deCoast.value = this.coast;
        if (this.coast && previous.chart && this.coast.image !== previous.chart) {
          this.coast.image = previous.chart;
          this.coast.needsUpdate = true;
        }
        if (this.cells !== previous.cells) this.cells?.dispose();
        if (this.fields !== previous.fields) this.fields?.dispose();
        if (this.mesh.geometry !== previous.geometry) this.mesh.geometry.dispose();
        this.cells = previous.cells;
        this.fields = previous.fields;
        this.mesh.geometry = previous.geometry;
        this.width = previous.width;
        this.height = previous.height;
        this.mapSize.set(previous.mapX, previous.mapY);
        this.mesh.visible = previous.visible;
        this.uniforms.deFields.value = this.fields;
        if (this.cells && previous.cellBytes) {
          (this.cells.image.data as Uint8Array).set(previous.cellBytes);
          this.cells.needsUpdate = true;
        }
        this.bindCells();
        if (this.fields && previous.fieldBytes) {
          (this.fields.image.data as Uint8Array).set(previous.fieldBytes);
          this.fields.needsUpdate = true;
        }
      },
    };
  }

  private releasePrevious(resource: { dispose(): void } | null): void {
    if (!resource) return;
    if (this.deferredDisposals) this.deferredDisposals.add(resource);
    else resource.dispose();
  }

  /** Takes this frame's cells and fields. Uploads only what changed. */
  update(data: DeGroundData, displayTimeMs = 0): void {
    this.waves.set(displayTimeMs);
    // Bake each map-independent surface once, on first use.
    if (!this.detail && data.width > 0 && data.height > 0) {
      this.detail = detailTexture();
      this.macro = macroTexture();
      this.ripples = rippleTexture();
      this.uniforms.deRipples.value = this.ripples;
      this.uniforms.deDetail.value = this.detail;
      this.uniforms.deMacro.value = this.macro;
    }
    if (data.width !== this.width || data.height !== this.height || !this.cells || !this.fields || !this.coast) {
      this.releasePrevious(this.coast);
      this.coast = coastTexture(data);
      this.uniforms.deCoast.value = this.coast;
      this.releasePrevious(this.cells);
      this.releasePrevious(this.fields);
      this.cells = mapTexture(data.cells.slice(), data.width, data.height);
      this.fields = mapTexture(data.fields.slice(), data.width, data.height);
      this.uniforms.deFields.value = this.fields;
      this.mapSize.set(data.width, data.height);
      this.releasePrevious(this.mesh.geometry);
      this.mesh.geometry = createDeGroundGeometry(data.width, data.height);
      this.width = data.width;
      this.height = data.height;
      this.bindCells();
    } else {
      const cells = this.cells.image.data as Uint8Array;
      if (!sameBytes(cells, data.cells)) {
        if (coastChanged(cells, data.cells)) {
          // Replace the chart atomically. The ship batch caches its
          // identity and rollback can restore it without copying it.
          this.coast.image = seaChart(data);
          this.coast.needsUpdate = true;
        }
        cells.set(data.cells);
        this.cells.needsUpdate = true;
        this.bindCells();
      }
      const fields = this.fields.image.data as Uint8Array;
      if (!sameBytes(fields, data.fields)) {
        fields.set(data.fields);
        this.fields.needsUpdate = true;
      }
    }
    this.mesh.visible = data.width > 0 && data.height > 0;
  }

  frame(view: AoeVoxelCameraView): void {
    if (!this.mesh.visible || !this.mesh.receiveShadow || this.tier !== 'blend'
      || !this.cells || !this.fields || !(view.zoom > 0.92)) {
      this.meadow?.hide();
      return;
    }
    this.meadow ??= new Meadow(this.mesh);
    this.meadow.update(view, this.cells, this.fields, this.waves.timeMs);
  }

  dispose(): void {
    this.meadow?.dispose();
    this.mesh.removeFromParent();
    this.uniforms.deReflected.value = null;
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.detail?.dispose();
    this.macro?.dispose();
    this.ripples?.dispose();
    this.ripples = null;
    this.uniforms.deRipples.value = null;
    this.coast?.dispose();
    this.coast = null;
    this.uniforms.deCoast.value = null;
    this.cells?.dispose();
    this.fields?.dispose();
    this.detail = null;
    this.macro = null;
    this.cells = null;
    this.bindCells();
    this.fields = null;
    this.uniforms.deFields.value = null;
  }
}
