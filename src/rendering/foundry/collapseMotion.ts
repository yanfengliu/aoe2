import { Matrix4, Vector3 } from 'three';
import { hash01 } from '../../game/content/visualHash';
import type { ProjectedBuildingLossView } from '../../game/simulation/renderViewTypes';
import { smoothstep } from '../voxel/voxelMath';
import type { StructuralPiece } from './collapseParts';
import type { Smoke } from './Smoke';

const axis = new Vector3();
const pivot = new Vector3();
const offset = new Vector3();
const rotation = new Matrix4();
const cloud = new Matrix4();

function halfHeight(m: Matrix4, span: Vector3) {
  const a = m.elements;
  return (Math.abs(a[1]) * span.x + Math.abs(a[5]) * span.y + Math.abs(a[9]) * span.z) / 2;
}

/** Each section keeps its shape throughout the fall. The side struck
 * loses support first. Higher pieces travel farther before meeting the
 * rubble. The ground hides what breaks below the settling surface. */
export function fallTransform(
  out: Matrix4, base: Matrix4, piece: Omit<StructuralPiece, 'geometry'>,
  loss: ProjectedBuildingLossView, seconds: number,
): Matrix4 {
  const { tier, sector, center, size } = piece;
  const { x, y } = loss.building;
  const seed = hash01(x, y, 887 + sector + 7 * tier);
  const sign = sector % 2 === 0 ? -1 : 1;
  offset.set(sector < 2 ? sign : 0, 0, sector < 2 ? 0 : sign).transformDirection(base);
  const px = loss.push?.x ?? 0;
  const pz = loss.push?.y ?? 0;
  const along = px * offset.x + pz * offset.z;
  const release = tier === 0 ? 0.35 : (tier === 1 ? 0.083 : 0.16) + along * 0.057 + seed * 0.105;
  const age = seconds - release;
  if (age <= 0) return out.copy(base);

  pivot.copy(center).applyMatrix4(base);
  const top = pivot.y + halfHeight(base, size);
  const rest = Math.min(top, tier === 0 ? 0.106 : 0.19 + seed * 0.21);
  const gravity = 14;
  const flight = Math.max(0.16, Math.sqrt(2 * (top - rest) / gravity));
  const phase = Math.min(1, age / flight);
  const travel = phase * phase;
  const after = Math.max(0, age - flight);
  const rebound = tier && top > rest + 0.12 && after < 0.14 ? 7 * after * (0.14 - after) : 0;
  const skew = (seed - 0.5) * 0.65;
  const dx = -offset.x + px * 0.54 - offset.z * skew;
  const dz = -offset.z + pz * 0.54 + offset.x * skew;
  const turn = tier === 0 ? 0 : (tier === 1 ? 0.95 : 0.52) * (0.74 + 0.51 * seed);

  axis.set(-dz, 0, dx).normalize();
  rotation.makeRotationAxis(axis, (travel + rebound) * turn);
  out.copy(base);
  offset.setFromMatrixPosition(base).sub(pivot);
  out.setPosition(offset).premultiply(rotation);
  offset.setFromMatrixPosition(out);
  const spread = tier === 0 ? 0 : (0.18 + seed * 0.22) * phase;
  // As the footing breaks up it disappears under the heap in pieces.
  const crush = tier === 0 ? 0.145 * smoothstep((seconds - 0.49) / 0.23) : 0;
  const height = top - (top - rest) * travel + rebound - crush;
  const settle = smoothstep((seconds - 1.14 - seed * 0.15) / 0.44);
  return out.setPosition(
    pivot.x + offset.x + dx * spread,
    height - halfHeight(out, size) + offset.y - (rest + 0.18) * settle,
    pivot.z + offset.z + dz * spread,
  );
}

export function impactDust(smoke: Smoke, loss: ProjectedBuildingLossView, seconds: number): void {
  const { x, y, footprintWidth: w, footprintHeight: h } = loss.building;
  const width = Math.min(4, Math.max(w, h));
  const count = 4 + Math.ceil(width * 2);
  for (let i = 0; i < count; i++) {
    const seed = hash01(x, y, 259 + i);
    const age = (seconds - 0.09 - seed * 0.58) / (0.85 + seed * 0.28);
    if (age <= 0 || age >= 1) continue;
    const angle = (i + 0.48 * seed) * Math.PI * 2 / count;
    const drift = 0.23 + 0.19 * seed + age * 0.23;
    const radius = (0.3 + width * 0.18) * (0.44 + Math.sqrt(age) * 1.58);
    const opacity = 0.49 * smoothstep(age * 6) * (1 - smoothstep((age - 0.12) / 0.88));
    cloud.makeScale(radius, radius * (0.62 + seed * 0.47), radius).setPosition(
      x + w * (0.5 + drift * Math.cos(angle)) - age * age * 0.27,
      0.025 + (0.62 + seed * 0.27) * age, y + h * (0.5 + drift * Math.sin(angle)),
    );
    smoke.put(cloud, i % 2 === 0 ? 0xc3ac8e : 0xd5c4ac, opacity);
  }
}
