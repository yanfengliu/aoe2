import type {
  GeometryResourceV1,
  InstanceBatchV1,
  InstanceTransformAnimationV1,
  MaterialResourceV1,
} from 'voxel/core';
import { MAX_ACTIVE_INSTANCE_ANIMATIONS_V1 } from 'voxel/core';
import { DensePaletteChunk, meshVisibleFaces } from 'voxel/meshing';

import { ARROW_KEY, BOLT_KEY, SPARK_KEY, arrowGeometry, boltGeometry, sparkGeometry } from './aoeVoxelProjectileGeometry';
import { BOULDER_KEY, CANNONBALL_KEY, STONE_KEY, siegeRounds } from './aoeVoxelSiegeRounds';
import { AXE_KEY, FLAME_KEY, SCIMITAR_KEY, arsenalGeometry } from './aoeVoxelArsenalGeometry';
import { resolveShadowLevels } from './aoeVoxelCastShadows';
import { LAND_FACET_KEY, landFacetGeometry } from './aoeVoxelTerrainFacets';
import {
  BASIC_PROJECTILES,
  compareParts,
  matrixForPart,
  type VoxelPart,
  type VoxelSurface,
} from './aoeVoxelRecipeTypes';
import {
  SHADOW_OPACITY,
  SHADOW_WEDGE_GEOMETRY_KEY,
  shadowWedgeGeometry,
} from './aoeVoxelShadowWedge';

export const CUBE_GEOMETRY_KEY = 'aoe2:geometry:centered-cube';

// Each surface shares a mesh and material across its instances.
const GEOMETRY_KEYS = {
  matte: CUBE_GEOMETRY_KEY,
  facet: LAND_FACET_KEY,
  metal: CUBE_GEOMETRY_KEY,
  shadow: SHADOW_WEDGE_GEOMETRY_KEY,
  memory: CUBE_GEOMETRY_KEY,
  ui: CUBE_GEOMETRY_KEY,
  arrow: ARROW_KEY,
  bolt: BOLT_KEY,
  stone: STONE_KEY,
  boulder: BOULDER_KEY,
  cannonball: CANNONBALL_KEY,
  axe: AXE_KEY,
  scimitar: SCIMITAR_KEY,
  flame: FLAME_KEY,
  spark: SPARK_KEY,
} as const satisfies Record<VoxelSurface, string>;

const MATERIAL_KEYS = {
  matte: 'aoe2:material:matte',
  facet: 'aoe2:material:matte',
  metal: 'aoe2:material:metal',
  shadow: 'aoe2:material:shadow',
  memory: 'aoe2:material:memory',
  ui: 'aoe2:material:ui',
  arrow: 'aoe2:material:arrow',
  bolt: 'aoe2:material:arrow',
  stone: 'aoe2:material:granite',
  boulder: 'aoe2:material:granite',
  cannonball: 'aoe2:material:iron-shot',
  axe: 'aoe2:material:arrow',
  scimitar: 'aoe2:material:arrow',
  flame: 'aoe2:material:arrow',
  spark: 'aoe2:material:ui',
} as const satisfies Record<VoxelSurface, string>;

const SURFACES = [
  'matte',
  'facet',
  'metal',
  'shadow',
  'memory',
  'ui',
  'arrow',
  'spark',
] as const satisfies readonly VoxelSurface[];

function material(
  key: string,
  overrides: Partial<MaterialResourceV1> = {},
): MaterialResourceV1 {
  return {
    kind: 'material',
    key,
    incarnation: 1,
    revision: 1,
    shading: 'lambert',
    color: { r: 255, g: 255, b: 255, a: 255 },
    vertexColors: false,
    transparent: false,
    opacity: 1,
    doubleSided: false,
    roughness: 1,
    metalness: 0,
    ...overrides,
  };
}

const MATERIALS: readonly MaterialResourceV1[] = [
  material(MATERIAL_KEYS.matte),
  material(MATERIAL_KEYS.metal, { shading: 'standard', roughness: 0.48, metalness: 0.5 }),
  material(MATERIAL_KEYS.shadow, {
    shading: 'unlit',
    transparent: true,
    opacity: SHADOW_OPACITY,
    doubleSided: true,
  }),
  material(MATERIAL_KEYS.memory, {
    transparent: true,
    opacity: 0.5,
  }),
  material(MATERIAL_KEYS.arrow, { shading: 'unlit', vertexColors: true, doubleSided: true }),
  material(MATERIAL_KEYS.ui, {
    shading: 'unlit',
  }),
];

function centeredCubeGeometry(): GeometryResourceV1 {
  const chunk = new DensePaletteChunk({
    origin: { x: 0, y: 0, z: 0 },
    size: { x: 1, y: 1, z: 1 },
    voxels: new Uint16Array([1]),
  });
  const mesh = meshVisibleFaces(chunk);
  if (!mesh.bounds) throw new Error('Unit-cube meshing unexpectedly produced no bounds.');
  return {
    kind: 'geometry',
    key: CUBE_GEOMETRY_KEY,
    incarnation: 1,
    revision: 1,
    topology: 'triangles',
    positions: mesh.positions,
    normals: mesh.normals,
    indices: mesh.indices,
    // Group-less geometry lets each instance batch select its own material.
    groups: [],
    bounds: {
      min: { x: mesh.bounds.min[0], y: mesh.bounds.min[1], z: mesh.bounds.min[2] },
      max: { x: mesh.bounds.max[0], y: mesh.bounds.max[1], z: mesh.bounds.max[2] },
    },
    pivot: { x: 0.5, y: 0.5, z: 0.5 },
  };
}

const CUBE_GEOMETRY = centeredCubeGeometry();
const LAND_FACET_GEOMETRY = landFacetGeometry();
const ARROW = arrowGeometry();
const SPARK = sparkGeometry();

function copyMaterial(resource: MaterialResourceV1): MaterialResourceV1 {
  return { ...resource, color: { ...resource.color } };
}

function copyGeometry(source: GeometryResourceV1): GeometryResourceV1 {
  return {
    ...source,
    positions: source.positions.slice(),
    normals: source.normals.slice(),
    ...(source.colors ? { colors: source.colors.slice() } : {}),
    indices: source.indices.slice() as Uint16Array | Uint32Array,
    groups: source.groups.map((group) => ({ ...group })),
    bounds: { min: { ...source.bounds.min }, max: { ...source.bounds.max } },
    pivot: { ...source.pivot },
  };
}

let siegeMeshes: GeometryResourceV1[] | undefined;
let arsenalMeshes: GeometryResourceV1[] | undefined;

function copySiegeResources() {
  siegeMeshes ??= [boltGeometry(), ...siegeRounds()];
  return [
    material(MATERIAL_KEYS.stone, { vertexColors: true }),
    // At play zoom the normal can turn several degrees per pixel. Three
    // adds that variation to roughness, so start with a polished finish.
    material(MATERIAL_KEYS.cannonball, { shading: 'standard', roughness: .22, metalness: .62 }),
    ...siegeMeshes.map(copyGeometry),
  ];
}

export function copyAoeVoxelResources(projectiles = BASIC_PROJECTILES): readonly (
  | MaterialResourceV1
  | GeometryResourceV1
)[] {
  return [
    ...MATERIALS.map(copyMaterial),
    copyGeometry(CUBE_GEOMETRY),
    shadowWedgeGeometry(),
    copyGeometry(LAND_FACET_GEOMETRY),
    copyGeometry(ARROW),
    copyGeometry(SPARK),
    ...(projectiles.siege ? copySiegeResources() : []),
    ...(projectiles.arsenal ? (arsenalMeshes ??= arsenalGeometry()).map(copyGeometry) : []),
  ];
}

function packedAnimation(parts: readonly VoxelPart[]): InstanceTransformAnimationV1 | undefined {
  if (!parts.some((part) => part.animation !== undefined)) return undefined;
  const periodsMs = new Float32Array(parts.length);
  const phasesRadians = new Float32Array(parts.length);
  const translationAmplitudes = new Float32Array(parts.length * 3);
  const rotationAmplitudesRadians = new Float32Array(parts.length * 3);
  const scaleAmplitudes = new Float32Array(parts.length * 3);
  // Write into the final arrays once. Unanimated slots already contain zeroes.
  for (let i = 0; i < parts.length; i += 1) {
    const animation = parts[i]!.animation;
    if (!animation) continue;
    periodsMs[i] = animation.periodMs;
    phasesRadians[i] = animation.phaseRadians;
    const at = i * 3;
    const { translationAmplitude, rotationAmplitude, scaleAmplitude } = animation;
    translationAmplitudes[at] = translationAmplitude.x;
    translationAmplitudes[at + 1] = translationAmplitude.y;
    translationAmplitudes[at + 2] = translationAmplitude.z;
    rotationAmplitudesRadians[at] = rotationAmplitude.x;
    rotationAmplitudesRadians[at + 1] = rotationAmplitude.y;
    rotationAmplitudesRadians[at + 2] = rotationAmplitude.z;
    scaleAmplitudes[at] = scaleAmplitude.x;
    scaleAmplitudes[at + 1] = scaleAmplitude.y;
    scaleAmplitudes[at + 2] = scaleAmplitude.z;
  }
  return {
    schemaVersion: 'voxel.instance-transform-animation/1',
    periodsMs, phasesRadians, translationAmplitudes, rotationAmplitudesRadians, scaleAmplitudes,
  };
}

function identityOf(part: VoxelPart): string {
  return part.key.slice(0, part.key.lastIndexOf(':'));
}

/** Whether a part can take an engine-side animation at all: land scatter, transparencies and overlays stay static. */
export function animatableSurface(surface: VoxelSurface): boolean {
  return surface === 'matte' || surface === 'metal';
}

/** The parts whose animation the engine runs this frame: every animatable one while the budget holds, otherwise
 *  whole identities in key order until it runs out. */
export function enabledAnimationKeys(parts: readonly VoxelPart[]): ReadonlySet<string> {
  const groups = new Map<string, VoxelPart[]>();
  for (const part of parts) {
    if (!part.animation || !animatableSurface(part.surface)) continue;
    const identity = identityOf(part);
    const group = groups.get(identity) ?? [];
    group.push(part);
    groups.set(identity, group);
  }
  let remaining = MAX_ACTIVE_INSTANCE_ANIMATIONS_V1;
  const enabled = new Set<string>();
  for (const group of groups.values()) {
    if (group.length > remaining) continue;
    for (const part of group) enabled.add(part.key);
    remaining -= group.length;
  }
  return enabled;
}

/** One instance batch of `surface` parts, in the order given. An animated batch carries the parts' animation
 *  tuples; any other drops them. */
export function makeInstanceBatch(
  key: string,
  surface: VoxelSurface,
  animated: boolean,
  parts: readonly VoxelPart[],
  revision: number,
  previous?: { readonly parts: readonly VoxelPart[]; readonly matrices: Float32Array },
): InstanceBatchV1 {
  const matrices = new Float32Array(parts.length * 16);
  const colors = new Uint8Array(parts.length * 4);
  const instanceKeys: string[] = new Array<string>(parts.length);
  let from = 0;
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index]!;
    // The retained lanes keep surviving keys in order. Skip removals, then use the previous packed pose
    // only for the exact same immutable part. The tail of newly added keys is always posed afresh.
    if (previous) {
      while (from < previous.parts.length && previous.parts[from]!.key !== part.key) from += 1;
    }
    if (previous && previous.parts[from] === part) {
      for (let i = 0; i < 16; i += 1) matrices[index * 16 + i] = previous.matrices[from * 16 + i]!;
      from += 1;
    } else {
      matrices.set(matrixForPart(part), index * 16);
    }
    const tint = part.tint;
    colors[index * 4] = (tint >>> 16) & 0xff;
    colors[index * 4 + 1] = (tint >>> 8) & 0xff;
    colors[index * 4 + 2] = tint & 0xff;
    colors[index * 4 + 3] = 255;
    instanceKeys[index] = part.key;
  }
  const animation = animated ? packedAnimation(parts) : undefined;
  return {
    key,
    incarnation: 1,
    revision,
    geometryKey: GEOMETRY_KEYS[surface],
    materialKey: MATERIAL_KEYS[surface],
    instanceKeys,
    matrices,
    colors,
    ...(animation ? { animation } : {}),
  };
}

function makeBatch(
  surface: VoxelSurface,
  lane: 'static' | 'animated',
  parts: readonly VoxelPart[],
  revision: number,
): InstanceBatchV1 {
  return makeInstanceBatch(
    lane === 'static' ? `aoe2:batch:${surface}-parts` : `aoe2:batch:${surface}-animated-parts`,
    surface,
    lane === 'animated',
    parts,
    revision,
  );
}

export function makePartBatches(
  input: readonly VoxelPart[],
  revision: number,
): InstanceBatchV1[] {
  const parts = [...input].sort(compareParts);
  const seen = new Set<string>();
  const surfaces = new Set<VoxelSurface>(SURFACES);
  for (const part of parts) {
    if (seen.has(part.key)) throw new Error(`Duplicate voxel instance key: ${part.key}`);
    seen.add(part.key);
    surfaces.add(part.surface);
  }
  const enabled = enabledAnimationKeys(parts);
  const batches: InstanceBatchV1[] = [];
  for (const surface of surfaces) {
    let surfaceParts = parts.filter((part) => part.surface === surface);
    // Instances draw in array order. The translucent shadow lane is lifted
    // onto per-caster depth levels and ordered top-down, so that where two
    // casters' shadows overlap the lower slab fails the depth test: the pixel
    // blends exactly once and the pair cannot z-fight into stripes.
    if (surface === 'shadow') surfaceParts = resolveShadowLevels(surfaceParts);
    const staticParts = surfaceParts
      .filter((part) => !enabled.has(part.key))
      .map((part) => part.animation ? { ...part, animation: undefined } : part);
    batches.push(makeBatch(surface, 'static', staticParts, revision));
    if (animatableSurface(surface)) {
      batches.push(makeBatch(
        surface,
        'animated',
        surfaceParts.filter((part) => enabled.has(part.key)),
        revision,
      ));
    }
  }
  return batches;
}
