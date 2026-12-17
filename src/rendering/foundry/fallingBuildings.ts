import { Matrix4, Vector3 } from 'three';
import { isWallLineBuilding } from '../../game/simulation/gates';
import { TPS } from '../../game/simulation/prototypeScenario';
import { COLLAPSE_TICKS, type ProjectedBuildingLossView } from '../../game/simulation/renderViewTypes';
import type { BuildingType, ProjectedEntityView, ProjectedFrameView } from '../../game/simulation/types';
import { smoothstep } from '../voxel/voxelMath';
import type { PreparedVoxelEntity } from '../voxel/aoeVoxelEntityPrep';
import { artwork, type ArtworkId } from './artwork';
import { prepareBuilding } from './buildingMesh';
import { wallJunctions, wallModel, type WallAxis } from './buildingShape';
import { markFirelight, markWeather } from './buildingWear';
import { collapseParts, type StructuralPiece } from './collapseParts';
import { fallTransform, impactDust } from './collapseMotion';
import { drawRubble, salvage } from './collapseRubble';
import { buildingCondition, siteModel, standing, type ConstructionStage } from './constructionStage';
import { decodeArtwork } from './decodeArtwork';
import { builtSurface } from './dressedBuilding';
import { addFire, type RoofEffects } from './fire';
import type { ModelBatch } from './ModelBatch';
import { modelFor } from './modelSelection';
import { roofDye, seatBuilding } from './placeBuilding';
import { setWindmillRotor, windshaft } from './windshaft';

interface Section extends Omit<StructuralPiece, 'geometry'> {
  put: ReturnType<ModelBatch['section']>;
  matrix: Matrix4;
}

interface Ruin {
  mix: ReturnType<typeof salvage>;
  sections: Section[];
  hearths: readonly number[][];
  sockets: Matrix4[];
  axle?: Matrix4;
}

const place = new Matrix4();

function closest(sections: Section[], point: Vector3) {
  let best = Infinity, picked = sections[0];
  for (const section of sections) {
    const distance = section.center.distanceToSquared(point);
    if (distance < best) {
      best = distance;
      picked = section;
    }
  }
  return picked?.matrix ?? place;
}

const rotor = new Matrix4();
const pin = new Vector3();

function bake(batch: ModelBatch, key: ArtworkId, fires: number, stage?: ConstructionStage): Ruin {
  const solid = builtSurface(key);
  const built = solid ? prepareBuilding(key, stage) : undefined;
  const geometry = built?.geometry ?? decodeArtwork(artwork[key], stage, key).geometry;
  markWeather(geometry, solid);
  if (fires && built?.fire?.length) {
    const [width, , depth] = artwork[key].size;
    markFirelight(geometry, Math.max(width, depth), built.fire, fires);
  }
  const mix = salvage(geometry);
  const sections = collapseParts(geometry).map(({ geometry: part, ...shape }) => ({
    ...shape, matrix: new Matrix4(), put: batch.section(part),
  }));
  geometry.dispose();
  const hearths = built?.fire ?? artwork[key].hull?.fire ?? [];
  const sockets = hearths.map(coords => closest(sections, pin.fromArray(coords)));
  let axle: Matrix4 | undefined;
  if (key === 'mill' && standing(stage)) {
    const { origin, size } = artwork.mill;
    axle = closest(sections, pin.set(-origin[0] - size[0] / 2, windshaft.height - origin[1],
      windshaft.front - origin[2] - size[2] / 2));
  }
  return { sections, hearths, sockets, axle, mix };
}

// Keep the geometry with the batch that uploaded it. Two houses with
// identical framing use the same sections, even in simultaneous collapses.
const cache = new WeakMap<ModelBatch, Map<string, Ruin>>();

function drawLoss(
  batch: ModelBatch, effects: RoofEffects, loss: ProjectedBuildingLossView,
  axis: WallAxis | undefined, time: number, dye: number,
): number {
  const view = loss.building;
  const key = wallModel(siteModel(view) ?? modelFor(view), axis);
  if (!key) return 0;
  const stage = buildingCondition(view);
  const fires = view.visualVariant === 'damaged' ? (view.footprintWidth >= 3 ? 3 : 2) : 0;
  const variant = key + ':' + (stage?.key ?? '') + ':' + fires;
  let entries = cache.get(batch);
  if (!entries) cache.set(batch, (entries = new Map()));
  let ruin = entries.get(variant);
  if (!ruin) entries.set(variant, (ruin = bake(batch, key, fires, stage)));
  const { footprintWidth: w, footprintHeight: d, architecture } = view;
  seatBuilding(place, key, view.x + w / 2, view.y + d / 2, w, d, 0, architecture, axis);
  const tint = roofDye(architecture, dye);
  time += (loss.settlingTicks ?? 0) * 1000 / TPS;
  const seconds = time / 1000 - loss.tick / TPS;
  for (const piece of ruin.sections) {
    piece.put(fallTransform(piece.matrix, place, piece, loss, seconds), tint);
  }
  if (ruin.axle && seconds < 1.27) {
    const turn = (loss.tick / TPS + 0.24 * (1 - Math.exp(-seconds / 0.24))) * -0.432;
    setWindmillRotor(rotor, ruin.axle, turn, artwork.mill, artwork.sails);
    rotor.elements[13] -= 2.8 * smoothstep((seconds - 0.55) / 0.7);
    batch.put('sails', rotor, tint);
  }
  drawRubble(batch, loss, ruin.mix, seconds, tint);
  impactDust(effects.smoke, loss, seconds);
  if (!fires || seconds >= 0.68) return 0;
  const size = Math.min(0.95, Math.max(0.46, Math.max(w, d) * 0.273));
  return addFire(effects, key, place, time, fires,
    size * (1 - smoothstep(seconds / 0.68)), ruin.hearths, ruin.sockets);
}

function overlaps(a: ProjectedEntityView, b: ProjectedEntityView) {
  return a.x < b.x + b.footprintWidth && b.x < a.x + a.footprintWidth
    && a.y < b.y + b.footprintHeight && b.y < a.y + a.footprintHeight;
}

export interface FallingLot {
  loss: ProjectedBuildingLossView;
  axis?: WallAxis;
  viewer: number;
}

export function fallingLots(
  frame: ProjectedFrameView | null | undefined, items: readonly PreparedVoxelEntity[],
  time: number, covered: Set<number>, previous?: readonly FallingLot[],
): FallingLot[] | undefined {
  if (!frame?.recentBuildingLosses?.length) return;
  const { recentBuildingLosses: losses, playerId: viewer } = frame;
  const lots = items.filter(item => item.entity.layer === 'building').map(item => item.entity);
  const result: FallingLot[] = [];
  const ticks = time * TPS / 1000;
  for (const loss of losses) {
    const age = ticks - loss.tick + (loss.settlingTicks ?? 0);
    if (age < 0 || age >= COLLAPSE_TICKS) continue;
    const b = loss.building;
    // The footprint is already free. Never cover a new building or
    // scaffold on the same ground, even if the engine reused its ID.
    if (lots.some(e => overlaps(b, e)) || losses.some(o => o.tick > loss.tick && overlaps(b, o.building))) continue;
    let axis: WallAxis | undefined;
    if (isWallLineBuilding(b.entityType as BuildingType)) {
      // Join the wall once, when this viewer first sees it fall. A neighbor
      // can vanish into fog or be replaced while these stones are airborne.
      axis = previous?.find(p => p.viewer === viewer && p.loss.tick === loss.tick
        && p.loss.building.id === b.id && p.loss.building.generation === b.generation)?.axis
        ?? wallJunctions([...lots, ...losses.filter(o => o.tick >= loss.tick).map(o => o.building)]).get(b.id);
    }
    result.push({ loss, axis, viewer });
    if (age > TPS) continue;
    // Just nominate nearby units. Actual occlusion is still determined by
    // the moving triangles in the depth and cover passes.
    for (const { entity: unit } of items) {
      if (unit.layer !== 'unit') continue;
      const dx = unit.x - b.x - b.footprintWidth / 2;
      const dz = unit.y - b.y - b.footprintHeight / 2;
      const reach = (b.footprintWidth + b.footprintHeight) / 2;
      if (Math.abs(dx - dz) < reach + 1.4 && dx + dz < reach && dx + dz > -reach - 7) covered.add(unit.id);
    }
  }
  return result;
}

export function drawFallingBuildings(
  batch: ModelBatch, effects: RoofEffects, lots: FallingLot[] | undefined,
  time: number, dye: (e: ProjectedEntityView) => number,
): number {
  let fires = 0;
  if (lots) for (const { loss, axis } of lots) fires += drawLoss(batch, effects, loss, axis, time, dye(loss.building));
  return fires;
}
