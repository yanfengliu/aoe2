import type {
  ProjectedEntityView,
  ProjectedFrameView,
  ProjectedUnitDeathView,
} from '../../game/simulation/types';
import { createProjectileParts } from './aoeVoxelProjectileParts';
import type { PlacementPreviewViewState, SelectionBoxState } from '../viewTypes';
import { ISO_TILE_HEIGHT } from '../isometricProjection';
import { VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT, staticVoxelPartsForEntity } from './aoeVoxelGeometry';
import type { VoxelPart, VoxelSurface } from './aoeVoxelRecipeTypes';

export interface VoxelOverlayEntity {
  readonly entity: ProjectedEntityView;
  readonly identity: string;
  readonly ground: number;
  readonly visualTop: number;
  /** The entity's fully posed recipe parts for this snapshot (orientation/gait/attack already baked in). */
  readonly parts: readonly VoxelPart[];
}

export interface AoeVoxelOverlayInput {
  readonly frame: ProjectedFrameView | null;
  readonly projectileAlpha?: number;
  readonly placementPreview: PlacementPreviewViewState | null;
  readonly selectionPreviewEntityIds: readonly number[];
  /** Live drag bounds in canvas CSS pixels. The camera can move during a drag. */
  readonly selectionBox?: Readonly<SelectionBoxState> | null;
  /** World-space edges for the standalone voxel adapter. */
  readonly selectionMarqueeWorldCorners?: readonly {
    readonly x: number;
    readonly z: number;
  }[] | null;
  readonly hitEntityIdentities?: readonly string[];
}

export const EMPTY_VOXEL_OVERLAYS: AoeVoxelOverlayInput = {
  frame: null,
  placementPreview: null,
  selectionPreviewEntityIds: [],
};

// Camera-ray displacement shared by every screen-locked ui overlay (drag
// marquee, behind-building silhouettes): moving a part by (OFFSET, LIFT,
// OFFSET) keeps it pixel-fixed on screen while depth-testing in front of any
// authored building shorter than LIFT world units. The occlusion test suite
// guards LIFT against every completed building recipe's tallest part.
export const SCREEN_LOCKED_DEPTH_LIFT = 8;
export const SCREEN_LOCKED_DEPTH_OFFSET = SCREEN_LOCKED_DEPTH_LIFT
  * VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT / ISO_TILE_HEIGHT;

function part(
  key: string,
  surface: VoxelSurface,
  tint: number,
  centerX: number,
  centerY: number,
  centerZ: number,
  width: number,
  height: number,
  depth: number,
  yaw?: number,
): VoxelPart {
  return {
    key,
    surface,
    tint,
    centerX,
    centerY,
    centerZ,
    width,
    height,
    depth,
    ...(yaw === undefined ? {} : { yaw }),
  };
}

function selectionParts(
  entities: readonly VoxelOverlayEntity[],
  previewIds: readonly number[],
): VoxelPart[] {
  const preview = new Set(previewIds);
  return entities.flatMap(({ entity, identity, ground }) => {
    if ((!entity.selected && !preview.has(entity.id)) || entity.isMemory) return [];
    const tint = entity.selected ? 0xf2cf5b : 0x6ed6ff;
    const width = entity.kind === 'building'
      ? entity.footprintWidth
      : Math.max(0.72, entity.size);
    const depth = entity.kind === 'building'
      ? entity.footprintHeight
      : Math.max(0.72, entity.size);
    const centerX = entity.x + (entity.kind === 'building' ? width / 2 : 0.5);
    const centerZ = entity.y + (entity.kind === 'building' ? depth / 2 : 0.5);
    const thickness = 0.075;
    const y = ground + 0.055;
    const prefix = `ui:selection:${identity}`;
    return [
      part(`${prefix}:north`, 'ui', tint, centerX, y, centerZ - depth / 2, width, 0.07, thickness),
      part(`${prefix}:south`, 'ui', tint, centerX, y, centerZ + depth / 2, width, 0.07, thickness),
      part(`${prefix}:west`, 'ui', tint, centerX - width / 2, y, centerZ, thickness, 0.07, depth),
      part(`${prefix}:east`, 'ui', tint, centerX + width / 2, y, centerZ, thickness, 0.07, depth),
    ];
  });
}

function healthParts(entities: readonly VoxelOverlayEntity[]): VoxelPart[] {
  return entities.flatMap(({ entity, identity, visualTop }) => {
    if (
      entity.isMemory
      || entity.kind === 'tile'
      || entity.currentHp === null
      || entity.maxHp === null
      || entity.maxHp <= 0
      || (!entity.selected && entity.currentHp >= entity.maxHp)
    ) return [];
    const ratio = Math.max(0, Math.min(1, entity.currentHp / entity.maxHp));
    const width = entity.kind === 'building'
      ? Math.min(1.2, Math.max(0.72, entity.footprintWidth * 0.36))
      : Math.max(0.42, entity.size * 0.58);
    const fillWidth = Math.max(0.025, width * ratio);
    const centerX = entity.x + (entity.kind === 'building' ? entity.footprintWidth / 2 : 0.5);
    const centerZ = entity.y + (entity.kind === 'building' ? entity.footprintHeight / 2 : 0.5);
    const y = visualTop + 0.18;
    const fillTint = ratio > 0.6 ? 0x77d26a : ratio > 0.3 ? 0xdab85a : 0xd76464;
    const prefix = `ui:health:${identity}`;
    // Screen right follows the map diagonal (+x, -z). Lift the fill
    // along the camera ray so its screen height stays put.
    const yaw = Math.PI / 4;
    const left = (fillWidth - width) * .5 * Math.SQRT1_2;
    const offset = .019;
    const lift = offset * ISO_TILE_HEIGHT / VOXEL_VERTICAL_PIXELS_PER_WORLD_UNIT;
    return [
      part(`${prefix}:background`, 'ui', 0x15242a, centerX, y, centerZ, width + .055, .099, .019, yaw),
      part(`${prefix}:fill`, 'ui', fillTint, centerX + left + offset, y + lift,
        centerZ - left + offset, fillWidth, .061, .011, yaw),
    ];
  });
}

function marqueeParts(
  corners: AoeVoxelOverlayInput['selectionMarqueeWorldCorners'],
): VoxelPart[] {
  if (!corners || corners.length !== 4) return [];
  const lift = SCREEN_LOCKED_DEPTH_LIFT;
  const screenLockedDepthOffset = SCREEN_LOCKED_DEPTH_OFFSET;
  return corners.map((start, index) => {
    const end = corners[(index + 1) % corners.length]!;
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    const length = Math.max(0.04, Math.hypot(dx, dz));
    return part(
      `ui:marquee:${String(index)}`,
      'ui',
      0x6ed6ff,
      (start.x + end.x) / 2 + screenLockedDepthOffset,
      lift,
      (start.z + end.z) / 2 + screenLockedDepthOffset,
      length,
      0.075,
      0.055,
      Math.atan2(-dz, dx),
    );
  });
}

function placementParts(preview: PlacementPreviewViewState | null): VoxelPart[] {
  if (!preview?.active) return [];
  const tint = preview.isValid ? 0x66d17a : 0xe35b55;
  const prefix = [
    'ui:placement',
    preview.buildingType,
    String(preview.cellX),
    String(preview.cellY),
  ].join(':');
  const parts: VoxelPart[] = [];
  for (let z = 0; z < preview.height; z += 1) {
    for (let x = 0; x < preview.width; x += 1) {
      parts.push(part(
        `${prefix}:cell:${String(x)}:${String(z)}`,
        'ui',
        tint,
        preview.cellX + x + 0.5,
        0.07,
        preview.cellY + z + 0.5,
        0.82,
        0.08,
        0.82,
      ));
    }
  }
  if (!preview.isValid) {
    parts.push(part(
      `${prefix}:blocked`,
      'ui',
      0xff4a45,
      preview.cellX + preview.width / 2,
      0.48,
      preview.cellY + preview.height / 2,
      0.14,
      0.82,
      0.14,
    ));
  }
  return parts;
}

// Death collapse (v0.3.119): rebuild the dead unit's OWN recipe as a corpse
// that tips over and sinks across the feed window — a fall, not a debris
// pile. Deterministic: progress comes from the displayed tick, the
// fall heading from a hash of the death id, so the same death always falls
// the same way in replays and saves alike.
export const DEATH_FEED_WINDOW_TICKS = 10;

export function deathProgress(death: ProjectedUnitDeathView, tick: number): number {
  return (tick - death.tick + (death.settlingTicks ?? 0)) / DEATH_FEED_WINDOW_TICKS;
}

// Like live units, the feed carries projected roots. The body recipe
// adds the half-cell offset when it places the model in world space.
export function deathEntity(death: ProjectedUnitDeathView): ProjectedEntityView {
  const { id, generation, unitType, owner, tint, size, x, y } = death;
  return {
    id, generation, entityType: unitType, kind: 'unit', layer: 'unit', owner, tint, size, x, y,
    footprintWidth: 1, footprintHeight: 1, currentHp: 0, maxHp: 1,
    selected: false, isMemory: false, visualVariant: 'default',
  };
}

function deathParts(frame: ProjectedFrameView | null, alpha = 0): VoxelPart[] {
  if (!frame) return [];
  return frame.recentUnitDeaths.flatMap((death) => {
    const prefix = `ui:death:${String(death.id)}:${String(death.tick)}`;
    const progress = deathProgress(death, frame.tick + alpha);
    if (progress < 0 || progress >= 1) return [];
    // A hashed horizontal fall direction, stable per death.
    const heading = ((death.id * 2654435761) >>> 16) % 628 / 100;
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    // Ease-in: most of the topple happens in the first half of the window,
    // then the body lies flat and settles — a 23-degree lean reads as a
    // standing unit, so a linear ramp hid the whole event (capture-proven).
    const theta = Math.min(1, progress ** 0.55) * 1.45;
    const sink = Math.max(0, progress - 0.6) / 0.4 * 0.35;
    const body = staticVoxelPartsForEntity(deathEntity(death), prefix)
      // The recipe's cast shadow makes no sense under a toppling body,
      // and a dying soldier DROPS his gear — a spear riding the fall reads
      // as a flying plank (the first capture proved it), so weapons, tools,
      // and shields vanish with the killing blow.
      .filter((bodyPart) => !/(?:shadow|spear|sword|bow|shield|tool|polearm|halberd|javelin|blade|banner|quiver|crest)/u.test(bodyPart.key))
      .map((bodyPart) => ({
        ...bodyPart,
        // Tip: height leans into the fall direction, the body flattens.
        centerX: bodyPart.centerX + Math.sin(theta) * bodyPart.centerY * fx,
        centerZ: bodyPart.centerZ + Math.sin(theta) * bodyPart.centerY * fz,
        centerY: Math.max(0.04, bodyPart.centerY * Math.cos(theta) - sink),
        pitch: (bodyPart.pitch ?? 0) + theta,
        pitchHeadingRadians: Math.atan2(fx, fz),
      }));
    // The old debris joins late, as the body settles into the ground.
    const debris = progress > 0.5
      ? [
        part(`${prefix}:debris-a`, 'ui', death.tint, death.x + 0.35, 0.12, death.y + 0.42, 0.18, 0.14, 0.18),
        part(`${prefix}:debris-b`, 'ui', 0x6d4430, death.x + 0.58, 0.08, death.y + 0.58, 0.14, 0.1, 0.2),
      ]
      : [];
    return [...body, ...debris];
  });
}

function hitParts(
  entities: readonly VoxelOverlayEntity[],
  hitIdentities: readonly string[],
): VoxelPart[] {
  const active = new Set(hitIdentities);
  return entities.flatMap(({ entity, identity, visualTop }) => {
    if (!active.has(identity) || entity.isMemory) return [];
    const x = entity.x + (entity.kind === 'building' ? entity.footprintWidth / 2 : 0.5);
    const z = entity.y + (entity.kind === 'building' ? entity.footprintHeight / 2 : 0.5);
    // Splay the three glints in the camera plane, clear of the
    // health bar. Like the arrows, they are tapered geometry.
    const spark = (name: string, color: number, offset: number, rise: number, length: number, roll: number) => ({
      ...part('ui:hit:' + identity + ':' + name, 'spark', color,
        x + offset, visualTop + rise, z - offset, .034, length, .034, Math.PI / 4),
      roll,
    });
    return [
      spark('spark-a', 0xffcd7a, -.104, .303, .161, .83),
      spark('spark-b', 0xfa9e48, .1, .282, .137, -1.01),
      spark('spark-c', 0xfff4cb, .009, .37, .193, -.09),
    ];
  });
}

export function createAoeVoxelOverlayParts(
  entities: readonly VoxelOverlayEntity[],
  input: AoeVoxelOverlayInput,
  voxelFigures = true,
): VoxelPart[] {
  return [
    ...(voxelFigures ? selectionParts(entities, input.selectionPreviewEntityIds) : []),
    ...(voxelFigures ? marqueeParts(input.selectionMarqueeWorldCorners) : []),
    ...(voxelFigures ? healthParts(entities) : []),
    ...placementParts(input.placementPreview),
    ...hitParts(entities, input.hitEntityIdentities ?? []),
    ...(voxelFigures ? deathParts(input.frame, input.projectileAlpha) : []),
    // Spec §10.4: shots in the air, positioned for this frame's tick.
    ...createProjectileParts(input.frame, input.projectileAlpha, entities),
  ];
}
