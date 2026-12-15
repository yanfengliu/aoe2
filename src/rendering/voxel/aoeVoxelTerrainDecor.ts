// Land-cell decoration drawn from small procedural variant libraries —
// grass tufts, wildflowers, scattered flecks, pebbles and hill stones —
// selected and parameterized per tile by position hashes. Deterministic:
// equal cells always decorate identically; nothing here reads time.
import type { ProjectedEntityView, TerrainKind } from '../../game/simulation/types';
import { hash01, makePart, shade, VOXEL_COLORS, type VoxelPart } from './aoeVoxelRecipeTypes';

// Each blade has a bearing around the root, a lean away from the stem,
// and a height relative to its neighbours. Stagger the shorter leaves
// between the taller ones so the same clump works from either diagonal.
type BladeSpec = readonly [bearing: number, lean: number, length: number];
const TUFT_VARIANTS: readonly (readonly BladeSpec[])[] = [
  [[.06,.49,1], [2.94,.66,.9], [1.65,.8,.66], [4.87,.4,.71]],
  [[0,.89,.72], [.96,.57,.9], [1.86,.21,1.14], [3.26,.61,.91], [4.83,.7,.61]],
  [[.1,.67,.8], [1.31,.48,.94], [2.21,.78,.83], [3.42,.55,.91], [4.62,.84,.62], [5.22,.24,1.08]],
  [[0,.19,1.22], [1.73,.61,.85], [3.24,.7,.64], [5.44,.91,.7]],
  [[.51,.9,.72], [1.65,.68,.71], [3.19,.82,.69], [4.45,.77,.79], [5.69,.33,.84]],
];

interface StoneSpec {
  readonly dx: number;
  readonly dz: number;
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  /** Stacked stones sit on top of the formation's first stone. */
  readonly stacked?: boolean;
}

// Stone formation library: boulder+shard, twin boulders, slab cluster, cairn.
// Sizes ≤0.26×0.20 and offsets ≤0.10 keep rotated corners inside the cell.
const ROCK_VARIANTS: readonly (readonly StoneSpec[])[] = [
  [
    { dx: -0.03, dz: 0.02, width: 0.24, height: 0.2, depth: 0.18 },
    { dx: 0.1, dz: -0.06, width: 0.12, height: 0.13, depth: 0.1 },
  ],
  [
    { dx: -0.07, dz: 0, width: 0.19, height: 0.16, depth: 0.15 },
    { dx: 0.08, dz: 0.05, width: 0.17, height: 0.14, depth: 0.14 },
  ],
  [
    { dx: -0.08, dz: -0.05, width: 0.2, height: 0.07, depth: 0.14 },
    { dx: 0.06, dz: 0.02, width: 0.24, height: 0.06, depth: 0.16 },
    { dx: -0.02, dz: 0.09, width: 0.16, height: 0.08, depth: 0.12 },
  ],
  [
    { dx: 0, dz: 0, width: 0.22, height: 0.14, depth: 0.18 },
    { dx: 0.004, dz: 0.012, width: 0.14, height: 0.1, depth: 0.12, stacked: true },
  ],
];

const STONE_TINTS = [VOXEL_COLORS.stone, VOXEL_COLORS.stoneLight, VOXEL_COLORS.stoneDark] as const;

function rotated(dx: number, dz: number, yaw: number): { dx: number; dz: number } {
  const cosine = Math.cos(yaw);
  const sine = Math.sin(yaw);
  return { dx: dx * cosine + dz * sine, dz: -dx * sine + dz * cosine };
}

/** Pebble scatter shared by grass and hills: 1-4 squashed stones. */
function pebbleParts(
  entity: ProjectedEntityView,
  identity: string,
  prefix: string,
  x: number,
  z: number,
): VoxelPart[] {
  const parts: VoxelPart[] = [];
  const count = 1 + Math.floor(hash01(x, z, 179) * 4);
  const anchorX = 0.3 + hash01(x, z, 181) * 0.4;
  const anchorZ = 0.3 + hash01(x, z, 191) * 0.4;
  for (let index = 0; index < count; index += 1) {
    // Salt block 300+ is reserved for pebbles: it must stay disjoint from the
    // 131-262 land/rock streams so co-resident decorations never correlate.
    const salt = 300 + index * 11;
    const size = 0.035 + hash01(x, z, salt) * 0.046;
    const grey = STONE_TINTS[Math.floor(hash01(x, z, salt + 1) * STONE_TINTS.length)]!;
    parts.push(makePart(
      entity,
      identity,
      `${prefix}-${String(index)}`,
      'facet',
      shade(grey, 0.92 + hash01(x, z, salt + 2) * 0.16),
      x + anchorX + (hash01(x, z, salt + 3) - 0.5) * 0.24,
      size * 0.3,
      z + anchorZ + (hash01(x, z, salt + 4) - 0.5) * 0.24,
      size,
      size * 0.6,
      size * (0.75 + hash01(x, z, salt + 5) * 0.5),
      { yaw: hash01(x, z, salt + 6) * Math.PI },
    ));
  }
  return parts;
}

// Flowering herbs share the static land mesh. A patch tends to have one
// colour, but its plants and their spacing depend only on the individual
// cell. Revealing another tile or clearing a lot cannot move a neighbour.
const BLOOMS = [0xfff6ce, 0xffd459, 0xd2befc] as const;

function wildflowers(
  entity: ProjectedEntityView, identity: string, x: number, z: number,
): VoxelPart[] | undefined {
  const patch = hash01(Math.floor(x / 4), Math.floor(z / 4), 351);
  if (hash01(x, z, 352) >= (patch < .32 ? .165 : .028)) return;
  const colour = BLOOMS[Math.floor(hash01(Math.floor(x / 3), Math.floor(z / 3), 353) * BLOOMS.length)]!;
  const cx = x + .34 + .32 * hash01(x, z, 354);
  const cz = z + .34 + .32 * hash01(x, z, 355);
  const count = hash01(x, z, 356) < .45 ? 4 : 3;
  const start = hash01(x, z, 357) * Math.PI * 2;
  const parts: VoxelPart[] = [];
  for (let i = 0; i < count; i++) {
    const salt = 360 + 8 * i;
    const yaw = start + (i + .38 * hash01(x, z, salt)) * Math.PI * 2 / count;
    const roll = -.13 - hash01(x, z, salt + 1) * .3;
    const length = .132 + hash01(x, z, salt + 2) * .084;
    const base = rotated(.036 + hash01(x, z, salt + 3) * .072, 0, yaw);
    const rootX = cx + base.dx, rootZ = cz + base.dz;
    const lean = rotated(-Math.sin(roll) * length, 0, yaw);
    const rise = length * Math.cos(roll);
    const diameter = .057 + hash01(x, z, salt + 4) * .039;
    const leafYaw = yaw + (i % 2 ? 1 : -1) * 1.14;
    const leaf = rotated(.051, 0, leafYaw);
    const n = String(i);
    parts.push(
      makePart(entity, identity, 'wildflower-leaf-' + n, 'facet', i % 2 ? 0x749f37 : 0x92b84a,
        rootX + leaf.dx, .041, rootZ + leaf.dz, .033, .134, .023, { yaw: leafYaw, roll: -.87 }),
      makePart(entity, identity, 'wildflower-stem-' + n, 'facet', 0x62852f,
        rootX + lean.dx / 2, rise / 2 - .001, rootZ + lean.dz / 2, .014, length, .012, { yaw, roll }),
      makePart(entity, identity, 'wildflower-bloom-' + n, 'facet', shade(colour, .9 + hash01(x, z, salt + 5) * .18),
        rootX + lean.dx, rise + .007, rootZ + lean.dz, diameter, .031, diameter * .93, { yaw }),
    );
  }
  return parts;
}

function grassParts(
  entity: ProjectedEntityView,
  identity: string,
  x: number,
  z: number,
): VoxelPart[] {
  const plants = wildflowers(entity, identity, x, z);
  if (plants) return plants;
  const parts: VoxelPart[] = [];
  if (hash01(x, z, 131) < 0.55) {
    const count = hash01(x, z, 132) < 0.25 ? 2 : 1;
    for (let index = 0; index < count; index += 1) {
      const salt = 133 + index * 13;
      const light = hash01(x, z, salt) < 0.7;
      parts.push(makePart(
        entity,
        identity,
        `grass-fleck-${String(index)}`,
        'facet',
        shade(entity.tint, light ? 1.1 + hash01(x, z, salt + 1) * 0.12 : 0.82),
        x + 0.18 + hash01(x, z, salt + 2) * 0.64,
        // Sparse instance swaps can change submission order. Keep co-cell
        // flecks off the same plane, even when their footprints touch.
        0.007 + index * 0.002,
        z + 0.18 + hash01(x, z, salt + 3) * 0.64,
        0.052 + hash01(x, z, salt + 4) * 0.07,
        0.006,
        0.021 + hash01(x, z, salt + 5) * 0.031,
        { yaw: (hash01(x, z, salt + 6) - 0.5) * 0.72 },
      ));
    }
  }
  if (hash01(x, z, 137) < 0.24) {
    const variant = Math.floor(hash01(x, z, 139) * TUFT_VARIANTS.length);
    const blades = TUFT_VARIANTS[variant]!;
    const anchorX = 0.28 + hash01(x, z, 149) * 0.44;
    const anchorZ = 0.28 + hash01(x, z, 151) * 0.44;
    const clusterYaw = hash01(x, z, 157) * Math.PI * 2;
    const heightJitter = 0.62 + hash01(x, z, 163) * 0.25;
    const palette = [
      0x94b841,
      0x83af49,
      0xb9ce5b,
      shade(entity.tint, 1.29),
      shade(entity.tint, 1.14),
    ] as const;
    for (const [index, [bearing, lean, length]] of blades.entries()) {
      const salt = 167 + index * 17;
      const height = Math.min(0.225, 0.128 * length * heightJitter
        + hash01(x, z, salt) * 0.042);
      const width = 0.011 + hash01(x, z, salt + 2) * 0.007;
      const yaw = clusterYaw + bearing + (hash01(x, z, salt + 4) - 0.5) * 0.37;
      const roll = -(lean + (hash01(x, z, salt + 5) - 0.5) * 0.23);
      // Rotate about the root rather than the centre of the blade.
      const radial = 0.008 + 0.009 * lean - Math.sin(roll) * height * 0.5;
      const offset = rotated(radial, 0, yaw);
      // Keep part of the five-sided base in the ground even at full lean.
      const foot = height * 0.5 * Math.cos(roll) + width * 0.33 * Math.abs(Math.sin(roll));
      parts.push(makePart(
        entity,
        identity,
        `grass-tuft-v${String(variant)}-${String(index)}`,
        'facet',
        palette[Math.floor(hash01(x, z, salt + 1) * palette.length)]!,
        x + anchorX + offset.dx,
        Math.min(height * 0.45, foot - 0.001),
        z + anchorZ + offset.dz,
        width,
        height,
        0.004 + hash01(x, z, salt + 3) * 0.005,
        {
          yaw,
          roll,
        },
      ));
    }
  }
  if (hash01(x, z, 173) < 0.1) parts.push(...pebbleParts(entity, identity, 'grass-pebble', x, z));
  return parts;
}

function hillParts(
  entity: ProjectedEntityView,
  identity: string,
  x: number,
  z: number,
): VoxelPart[] {
  const parts: VoxelPart[] = [];
  const noise = hash01(x, z, 79);
  if (noise < 0.58) {
    parts.push(makePart(
      entity,
      identity,
      'hill-strata-dark',
      'facet',
      shade(entity.tint, 0.98 + hash01(x, z, 81) * 0.17),
      x + 0.28 + hash01(x, z, 82) * 0.44,
      0.006,
      z + 0.28 + hash01(x, z, 83) * 0.44,
      0.065 + noise * 0.23,
      0.006,
      0.036 + hash01(x, z, 84) * 0.025,
      { yaw: hash01(x, z, 89) * Math.PI },
    ));
  }
  if (hash01(x, z, 211) < 0.3) {
    const variant = Math.floor(hash01(x, z, 223) * ROCK_VARIANTS.length);
    const anchorX = 0.3 + hash01(x, z, 227) * 0.4;
    const anchorZ = 0.3 + hash01(x, z, 229) * 0.4;
    const formationYaw = hash01(x, z, 233) * Math.PI;
    let seatY = 0;
    for (const [index, stone] of ROCK_VARIANTS[variant]!.entries()) {
      const salt = 239 + index * 19;
      const scale = 0.85 + hash01(x, z, salt) * 0.3;
      const offset = rotated(stone.dx, stone.dz, formationYaw);
      const height = stone.height * scale * .66;
      // The crown slopes away from its peak. Seat the upper stone inside
      // that slope through the whole range of scale and rotation jitter.
      const centerY = stone.stacked ? seatY + height * 0.42 : height * 0.46;
      if (index === 0) seatY = height * 0.7;
      parts.push(makePart(
        entity,
        identity,
        `hill-rock-v${String(variant)}-${String(index)}`,
        'facet',
        shade(
          STONE_TINTS[Math.floor(hash01(x, z, salt + 1) * STONE_TINTS.length)]!,
          0.9 + hash01(x, z, salt + 2) * 0.2,
        ),
        x + anchorX + offset.dx,
        centerY,
        z + anchorZ + offset.dz,
        Math.min(0.26, stone.width * scale * .828),
        height,
        Math.min(0.2, stone.depth * scale),
        { yaw: formationYaw + (hash01(x, z, salt + 3) - 0.5) * 0.4 },
      ));
    }
  }
  if (hash01(x, z, 173) < 0.12) parts.push(...pebbleParts(entity, identity, 'hill-pebble', x, z));
  return parts;
}

function forestParts(
  entity: ProjectedEntityView,
  identity: string,
  x: number,
  z: number,
): VoxelPart[] {
  const parts: VoxelPart[] = [];
  const noise = hash01(x, z, 79);
  const accent = hash01(x, z, 83);
  if (noise < 0.42) {
    parts.push(makePart(
      entity,
      identity,
      'forest-leaf-litter',
      'facet',
      accent < 0.5 ? VOXEL_COLORS.soilDark : VOXEL_COLORS.foliageDark,
      x + 0.5,
      0.01,
      z + 0.5,
      0.26,
      0.022,
      0.11,
      { yaw: (hash01(x, z, 89) - 0.5) * 0.72 },
    ));
  }
  if (accent < 0.16) {
    parts.push(makePart(entity, identity, 'forest-log', 'facet', VOXEL_COLORS.timberDark, x + 0.5, 0.065, z + 0.5, 0.42, 0.14, 0.13, { yaw: noise * Math.PI }));
  }
  return parts;
}

export function landDecorParts(
  entity: ProjectedEntityView,
  identity: string,
  kind: TerrainKind,
  x: number,
  z: number,
): VoxelPart[] {
  if (kind === 'grass') return grassParts(entity, identity, x, z);
  if (kind === 'hill') return hillParts(entity, identity, x, z);
  if (kind === 'forest') return forestParts(entity, identity, x, z);
  return [];
}
