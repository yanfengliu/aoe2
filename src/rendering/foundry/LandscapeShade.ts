import { DataTexture, LinearFilter, RGFormat } from 'three';
import type { ModelFrame } from './WorldModels';
import { artwork, type ArtworkId } from './artwork';
import { unpackBytes } from './decodeArtwork';
import { modelFor } from './modelSelection';
import { resourceFit } from './modelShape';
import { shadeSteps, shadeSize } from './landscapeLight';
import { SHADOW_PROJECTION as sun } from '../voxel/aoeVoxelDaylight';

interface Chart {
  readonly x: number;
  readonly z: number;
  readonly u: number;
  readonly v: number;
  readonly du: number;
  readonly dv: number;
}

// The first row is solid shade for unmasked shapes. A row per landscape
// model follows, with one filtered tile per sampled rotation.
const ids = (Object.keys(artwork) as ArtworkId[]).filter((id) => artwork[id].shade);
const rows = ids.length + 1;

function atlas() {
  const stride = shadeSize * shadeSteps;
  const height = shadeSize * rows;
  const bytes = new Uint8Array(stride * height * 2);
  bytes.fill(255, 0, 2 * shadeSize * stride);
  for (let i = 0; i < ids.length; i++) {
    const cells = unpackBytes(artwork[ids[i]].shade!.coverage);
    let bit = 0;
    for (let j = 0; j < shadeSteps; j++) {
      for (let y = 0; y < shadeSize; y++) {
        const offset = ((i + 1) * shadeSize + y) * stride + j * shadeSize;
        for (let x = 0; x < shadeSize; x++, bit++) {
          bytes[(offset + x) * 2 + 1] = 85 * ((cells[bit >> 2] >> ((bit & 3) * 2)) & 3);
        }
      }
    }
  }
  const texture = new DataTexture(bytes, stride, height, RGFormat);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Lazily allocated by the software presenter only. Key by submitted
 * piece rather than instance number because the depth order can change. */
export class LandscapeShade {
  private readonly charts = new Map<string, Chart>();
  private map?: DataTexture;

  index(frame: ModelFrame | null) {
    this.charts.clear();
    if (frame)
      for (const { entity: e, parts } of frame.entities) {
        if (e.layer !== 'resource' || e.isMemory) continue;
        const key = modelFor(e);
        if (!key) continue;
        const model = artwork[key],
          shade = model.shade;
        if (!shade) continue;
        const { sy, yaw } = resourceFit(key, e);
        const col = Math.round((yaw * shadeSteps) / (Math.PI * 2)) % shadeSteps;
        const halfHeight = model.size[1] * sy * 0.5;
        const chart = {
          x: e.x + 0.5 + halfHeight * sun.x,
          z: e.y + 0.5 + halfHeight * sun.z,
          u: (col + 0.5) / shadeSteps,
          v: (ids.indexOf(key) + 1.5) / rows,
          du: 1 / (shade.span * sy * shadeSteps),
          dv: 1 / (shade.span * sy * rows),
        };
        for (const part of parts) if (part.surface === 'shadow') this.charts.set(part.key, chart);
      }
    if (!this.map && this.charts.size) this.map = atlas();
    return this.map;
  }

  write(key: string, positions: ArrayLike<number>, uv: Float32Array, index: number): void {
    const chart = this.charts.get(key);
    let offset = index * 6;
    for (let i = 0; i < 3; i++) {
      const p = index * 9 + i * 3;
      uv[offset++] = chart ? chart.u + (positions[p] - chart.x) * chart.du : 0.5;
      uv[offset++] = chart ? chart.v + (positions[p + 2] - chart.z) * chart.dv : 0.5 / rows;
    }
  }

  dispose(): void {
    this.map?.dispose();
    this.map = undefined;
    this.charts.clear();
  }
}
