import type { ProjectedEntityView } from '../../game/simulation/types';

export const SIEGE_SURFACES = ['bolt', 'stone', 'boulder', 'cannonball'] as const;
export const ARSENAL_SURFACES = ['axe', 'scimitar', 'flame'] as const;
export const BASIC_PROJECTILES = { siege: false, arsenal: false };
export type VoxelSurface = 'matte' | 'facet' | 'metal' | 'shadow' | 'memory' | 'ui' | 'arrow' | 'spark'
  | (typeof SIEGE_SURFACES)[number] | (typeof ARSENAL_SURFACES)[number];

export interface VoxelPartAnimation {
  readonly periodMs: number;
  readonly phaseRadians: number;
  readonly translationAmplitude: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
  };
  readonly rotationAmplitude: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
  };
  readonly scaleAmplitude: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
  };
}

export interface VoxelPart {
  readonly key: string;
  readonly surface: VoxelSurface;
  readonly tint: number;
  readonly centerX: number;
  readonly centerY: number;
  readonly centerZ: number;
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly yaw?: number;
  readonly pitch?: number;
  /** World-space heading whose perpendicular horizontal axis receives pitch. */
  readonly pitchHeadingRadians?: number;
  readonly roll?: number;
  readonly animation?: VoxelPartAnimation;
  /** World-space horizontal edge vectors of a sheared ground slab (a cast
   *  shadow's swept edge). When present the part is that parallelogram,
   *  `height` thick, and yaw/pitch/roll do not apply. */
  readonly groundAxes?: {
    readonly x: { readonly x: number; readonly z: number };
    readonly z: { readonly x: number; readonly z: number };
  };
}

export const VOXEL_COLORS = {
  // A translucent shadow can cross into unexplored ground. Neutral
  // black only attenuates the light already there, even on a CPU.
  shadow: 0x000000,
  plaster: 0xd8c79f,
  plasterLight: 0xeadbb7,
  stone: 0xa9a79d,
  stoneLight: 0xc4c0b3,
  stoneDark: 0x6f716d,
  timber: 0x744927,
  timberDark: 0x412d20,
  roofTile: 0x8f4632,
  roofTileDark: 0x643225,
  thatch: 0xc0a35f,
  soil: 0x765331,
  soilDark: 0x493522,
  foliage: 0x39703e,
  foliageDark: 0x24512f,
  foliageLight: 0x5c8c4d,
  skin: 0xd5a77d,
  skinDark: 0xa97455,
  cloth: 0xb9a889,
  leather: 0x5b3c28,
  steel: 0xb9c2c1,
  steelDark: 0x687473,
  gold: 0xd9ae3d,
  window: 0x76979b,
  berry: 0x8b3352,
} as const;

export function requireTint(value: number): number {
  if (!Number.isInteger(value) || value < 0 || value > 0xffffff) {
    throw new RangeError('Projected tint must be an integer from 0x000000 to 0xffffff.');
  }
  return value;
}

function clampChannel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/** Linear blend of two tints: `t` of `toward` over `1-t` of `base`. The
 *  building recipes use it to pull roof materials toward the owner's colour
 *  while keeping the material's own light-dark identity underneath. */
export function mixTint(base: number, toward: number, t: number): number {
  requireTint(base);
  requireTint(toward);
  const channel = (shift: number) => clampChannel(
    ((base >>> shift) & 0xff) * (1 - t) + ((toward >>> shift) & 0xff) * t,
  );
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

export function shade(tint: number, multiplier: number): number {
  requireTint(tint);
  if (!Number.isFinite(multiplier) || multiplier < 0) {
    throw new RangeError('Color multiplier must be a non-negative finite number.');
  }
  const channel = (shift: number) => clampChannel(((tint >>> shift) & 0xff) * multiplier);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

export function memoryTint(tint: number): number {
  const gray = (
    ((tint >>> 16) & 0xff)
    + ((tint >>> 8) & 0xff)
    + (tint & 0xff)
  ) / 3;
  const fade = (shift: number) => clampChannel(((tint >>> shift) & 0xff) * 0.42 + gray * 0.3);
  return (fade(16) << 16) | (fade(8) << 8) | fade(0);
}

export { hash01 } from '../../game/content/visualHash';

// Validate scalars directly. Enumerating temporary records here creates
// two arrays of entries for every slab in every visible unit.
function requireFinite(name: string, value: number): void {
  if (!Number.isFinite(value)) throw new RangeError(`${name} must be finite.`);
}

function requireExtent(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive finite number.`);
  }
}

export function makePart(
  entity: ProjectedEntityView,
  identity: string,
  suffix: string,
  surface: VoxelSurface,
  tint: number,
  centerX: number,
  centerY: number,
  centerZ: number,
  width: number,
  height: number,
  depth: number,
  rotation: { readonly yaw?: number; readonly pitch?: number; readonly roll?: number } = {},
): VoxelPart {
  if (identity.length === 0 || suffix.length === 0) throw new Error('Voxel part keys must not be empty.');
  requireFinite('centerX', centerX);
  requireFinite('centerY', centerY);
  requireFinite('centerZ', centerZ);
  requireExtent('width', width);
  requireExtent('height', height);
  requireExtent('depth', depth);
  if (rotation.yaw !== undefined) requireFinite('yaw', rotation.yaw);
  if (rotation.pitch !== undefined) requireFinite('pitch', rotation.pitch);
  if (rotation.roll !== undefined) requireFinite('roll', rotation.roll);
  const resolvedTint = entity.isMemory ? memoryTint(tint) : requireTint(tint);
  return {
    key: `${identity}:${suffix}`,
    surface: entity.isMemory ? 'memory' : surface,
    tint: resolvedTint,
    centerX,
    centerY,
    centerZ,
    width,
    height,
    depth,
    ...rotation,
  };
}

type Matrix3 = readonly [
  number, number, number,
  number, number, number,
  number, number, number,
];

function multiply3(left: Matrix3, right: Matrix3): Matrix3 {
  return [
    left[0] * right[0] + left[1] * right[3] + left[2] * right[6],
    left[0] * right[1] + left[1] * right[4] + left[2] * right[7],
    left[0] * right[2] + left[1] * right[5] + left[2] * right[8],
    left[3] * right[0] + left[4] * right[3] + left[5] * right[6],
    left[3] * right[1] + left[4] * right[4] + left[5] * right[7],
    left[3] * right[2] + left[4] * right[5] + left[5] * right[8],
    left[6] * right[0] + left[7] * right[3] + left[8] * right[6],
    left[6] * right[1] + left[7] * right[4] + left[8] * right[7],
    left[6] * right[2] + left[7] * right[5] + left[8] * right[8],
  ];
}

function rotationX(angle: number): Matrix3 {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return [1, 0, 0, 0, cosine, -sine, 0, sine, cosine];
}

function rotationY(angle: number): Matrix3 {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return [cosine, 0, sine, 0, 1, 0, -sine, 0, cosine];
}

function rotationZ(angle: number): Matrix3 {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return [cosine, -sine, 0, sine, cosine, 0, 0, 0, 1];
}

/** Column-major transform for a mesh with centred unit bounds: translation * yaw * pitch * roll * scale.
 *  A part with `groundAxes` is a horizontal parallelogram instead: its X and
 *  Z columns are the given edge vectors and rotation fields are ignored. */
export function matrixForPart(part: VoxelPart): readonly number[] {
  if (part.groundAxes) {
    const { x: axisX, z: axisZ } = part.groundAxes;
    return [
      axisX.x, 0, axisX.z, 0,
      0, part.height, 0, 0,
      axisZ.x, 0, axisZ.z, 0,
      part.centerX, part.centerY, part.centerZ, 1,
    ];
  }
  const yaw = part.yaw ?? 0;
  const pitch = part.pitch ?? 0;
  const roll = part.roll ?? 0;
  if (pitch === 0 && roll === 0 && part.pitchHeadingRadians === undefined) {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return [
      c * part.width, 0, s === 0 ? 0 : -s * part.width, 0,
      0, part.height, 0, 0,
      s === 0 ? 0 : s * part.depth, 0, c * part.depth, 0,
      part.centerX, part.centerY, part.centerZ, 1,
    ];
  }
  const baseRotation = multiply3(rotationY(yaw), rotationZ(roll));
  const rotation = part.pitchHeadingRadians === undefined
    ? multiply3(multiply3(rotationY(yaw), rotationX(pitch)), rotationZ(roll))
    : multiply3(
      multiply3(
        multiply3(rotationY(part.pitchHeadingRadians), rotationX(pitch)),
        rotationY(-part.pitchHeadingRadians),
      ),
      baseRotation,
    );
  return [
    rotation[0] * part.width,
    rotation[3] * part.width,
    rotation[6] * part.width,
    0,
    rotation[1] * part.height,
    rotation[4] * part.height,
    rotation[7] * part.height,
    0,
    rotation[2] * part.depth,
    rotation[5] * part.depth,
    rotation[8] * part.depth,
    0,
    part.centerX,
    part.centerY,
    part.centerZ,
    1,
  ];
}

export function compareParts(a: VoxelPart, b: VoxelPart): number {
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}
