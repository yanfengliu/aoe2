import {
  DataTexture, InstancedBufferAttribute, InstancedMesh, LinearFilter, Matrix4, MeshBasicMaterial, PlaneGeometry, type Scene, Vector3,
} from 'three';
import type { AnimationFrames } from './decodeArtwork';
import type { PoseAtlas } from './poseAtlas';
import { halfTrack } from './rolling';

// A small amount of the ambient sky is blocked under the figure even
// when its soles fall between two samples of the directional shadow map.
// Bake a smooth footprint once. One instanced draw covers every actor.
function penumbra(): DataTexture {
  const width = 32;
  const pixels = new Uint8Array(width * width * 4);
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const u = (2 * x + 1) / width - 1;
      const v = (2 * y + 1) / width - 1;
      const falloff = Math.max(0, 1 - u * u - v * v);
      // Three reads the green channel of an alpha map.
      pixels[(y * width + x) * 4 + 1] = Math.round(255 * falloff * falloff);
    }
  }
  const map = new DataTexture(pixels, width, width);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

export class GroundContacts {
  private readonly shape = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly material = new MeshBasicMaterial({
    color: 0x10170e, transparent: true, depthWrite: false, opacity: 0.32, vertexColors: true, alphaMap: penumbra(),
  });
  private readonly foot = new Matrix4();
  private tones?: InstancedBufferAttribute;
  private readonly transform = new Matrix4();
  private readonly scale = new Vector3();
  private mesh?: InstancedMesh;
  private active = false;

  constructor(private readonly scene: Scene) {}

  get count(): number {
    return this.mesh?.count ?? 0;
  }

  // The first pass reserves one spot per entity. An army of carts also
  // needs two per axle. Grow only when used and keep the earlier stamps.
  private reserve(count: number): InstancedMesh {
    const capacity = this.mesh?.instanceMatrix.count ?? 0;
    if (this.mesh && count <= capacity) return this.mesh;
    const size = Math.max(count, 2 * capacity, 64);
    // Per-instance alpha lets a foot leave the ground without changing
    // its apparent size. The diffuse colour remains the same in all rows.
    const rgba = new Uint8Array(size * 4).fill(255);
    if (this.tones) {
      rgba.set(this.tones.array);
      this.shape.dispose();
    }
    this.tones = new InstancedBufferAttribute(rgba, 4, true);
    this.shape.setAttribute('color', this.tones);
    const next = new InstancedMesh(this.shape, this.material, size);
    next.count = this.count;
    if (this.mesh && next.count) next.instanceMatrix.array.set(this.mesh.instanceMatrix.array);
    this.release();
    this.mesh = next;
    next.name = 'Foundry contacts';
    next.frustumCulled = false;
    next.renderOrder = -1;
    next.visible = false;
    this.scene.add(next);
    return next;
  }

  begin(active: boolean, limit: number): void {
    this.active = active;
    if (this.mesh) {
      this.mesh.count = 0;
      this.mesh.visible = false;
      this.mesh.instanceMatrix.clearUpdateRanges();
      this.tones!.clearUpdateRanges();
    }
    if (active && limit > 0) this.reserve(limit);
  }

  // Measure from the stationary axle seat, independent of the spoke
  // angle. Half tracks in metres match the tyres in foundry/axles.mjs.
  axle(
    body: Matrix4, pair: 'highAxle' | 'lowAxle' | 'cartAxle', seat: { x: number; z: number },
    yaw: number, scale: number,
  ): void {
    if (!this.active) return;
    const track = halfTrack(pair);
    for (let sign = -1; sign <= 1; sign += 2) {
      const foot = this.scale.set(seat.x + sign * track, 0, seat.z).applyMatrix4(body);
      this.put(foot.x, foot.y, foot.z, yaw, .45 * scale, .68 * scale);
    }
  }

  // The broad penumbra stays under a galloping horse. The smaller,
  // darker contacts follow the feet and fade through the swing phase.
  feet(body: Matrix4, rig: AnimationFrames, atlas: PoseAtlas, slot: number, ground: number, yaw: number): void {
    if (!this.active || !rig.feet) return;
    const scale = this.scale.setFromMatrixScale(body);
    const x = scale.x, y = scale.y, z = scale.z;
    for (const pad of rig.feet) {
      const point = this.scale.set(pad.x, pad.y, pad.z)
        .applyMatrix4(atlas.joint(slot, pad.joint, this.foot)).applyMatrix4(body);
      const lift = Math.max(0, (point.y - ground) / y);
      const near = Math.max(0, 1 - lift / .12);
      const weight = near * near * (3 - 2 * near);
      this.put(point.x, ground, point.z, yaw, pad.width * x, pad.length * z, weight);
    }
  }

  put(x: number, ground: number, z: number, yaw: number, width: number, length: number, weight = 1): void {
    if (!this.active) return;
    const mesh = this.reserve(this.count + 1);
    this.transform.makeRotationY(yaw).scale(this.scale.set(width, 1, length)).setPosition(x, ground + 0.006, z);
    this.tones!.setW(mesh.count, weight);
    mesh.setMatrixAt(mesh.count++, this.transform);
  }

  end(): void {
    if (!this.mesh?.count) return;
    this.mesh.visible = true;
    this.tones!.addUpdateRange(0, this.mesh.count * 4);
    this.tones!.needsUpdate = true;
    this.mesh.instanceMatrix.addUpdateRange(0, this.mesh.count * 16);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private release(): void {
    if (!this.mesh) return;
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh = undefined;
  }

  dispose(): void {
    this.release();
    this.shape.dispose();
    this.material.alphaMap?.dispose();
    this.material.dispose();
  }
}
