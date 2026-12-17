import { Color, InstancedBufferAttribute, InstancedMesh, Matrix4, type Scene } from 'three';
import { ISO_TILE_HEIGHT } from '../isometricProjection';
import { VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT as rise } from '../voxel/aoeVoxelGeometry';
import { artwork } from './artwork';
import { decodeArtwork } from './decodeArtwork';
import { smokeMaterial } from './material';

interface Puff {
  matrix: Matrix4;
  tint: number;
  alpha: number;
  depth: number;
}

const color = new Color();

// Embers, fires and cooking smoke all use the same centred volume. Supply
// RGBA per instance alongside the transform so a single chimney doesn't
// need three multidraw textures and a full model geometry pool.
export class Smoke {
  private readonly rows: Puff[] = [];
  private readonly visible: Puff[] = [];
  private readonly material = smokeMaterial();
  private mesh: InstancedMesh;
  private changed = false;
  count = 0;
  matrixWrites = 0;

  constructor(private readonly scene: Scene) {
    this.mesh = this.create(32);
  }

  get triangles(): number {
    return this.count * (this.mesh.geometry.index!.count / 3);
  }

  private create(capacity: number): InstancedMesh {
    const { geometry } = decodeArtwork(artwork.smoke);
    geometry.center();
    geometry.setAttribute('color', new InstancedBufferAttribute(new Float32Array(capacity * 4), 4));
    const mesh = new InstancedMesh(geometry, this.material, capacity);
    mesh.name = 'Foundry smoke';
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.count = 0;
    this.scene.add(mesh);
    return mesh;
  }

  begin(): void {
    this.count = 0;
    this.matrixWrites = 0;
    this.changed = false;
  }

  put(matrix: Matrix4, tint: number, alpha: number): void {
    const i = this.count++;
    const row = this.rows[i] ??= { matrix: new Matrix4(), tint: -1, alpha: 0, depth: 0 };
    if (row.tint === tint && row.alpha === alpha && row.matrix.equals(matrix)) return;
    this.changed = true;
    row.matrix.copy(matrix);
    row.tint = tint;
    row.alpha = alpha;
    // The camera points down the same diagonal at every pan and zoom.
    const m = matrix.elements;
    row.depth = m[12] + m[14] + m[13] * ISO_TILE_HEIGHT / rise;
  }

  end(): void {
    const n = this.count;
    if (!this.changed && this.mesh.count === n) return;
    const capacity = this.mesh.instanceMatrix.count;
    if (n > capacity) {
      this.release();
      this.mesh = this.create(Math.max(n, capacity * 2));
    }
    const mesh = this.mesh;
    mesh.count = n;
    mesh.visible = n > 0;
    if (!n) return;
    // Stable back-to-front blending, including intersecting fire and sparks.
    this.visible.length = n;
    for (let i = 0; i < n; i++) this.visible[i] = this.rows[i];
    this.visible.sort((a, b) => a.depth - b.depth);
    const colors = mesh.geometry.getAttribute('color') as InstancedBufferAttribute;
    for (let i = 0; i < n; i++) {
      const { matrix, tint, alpha } = this.visible[i];
      mesh.setMatrixAt(i, matrix);
      color.setHex(tint);
      colors.setXYZW(i, color.r, color.g, color.b, alpha);
    }
    this.matrixWrites = n;
    for (const buffer of [mesh.instanceMatrix, colors]) {
      buffer.clearUpdateRanges();
      buffer.addUpdateRange(0, n * buffer.itemSize);
      buffer.needsUpdate = true;
    }
  }

  private release(): void {
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh.geometry.dispose();
  }

  dispose(): void {
    this.release();
    this.material.dispose();
  }
}
