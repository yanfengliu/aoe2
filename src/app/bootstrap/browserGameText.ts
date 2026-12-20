// A compact description for a browser driving the game. The projection has
// already applied this perspective's sight, including shared vision. The full
// economy and debug snapshots also contain opponents behind fog, so neither
// belongs here. Read only when the client asks for text.
import { HUMAN_PLAYER_ID } from '../../game/simulation/prototypeScenario';
import { knownProjectedEntityLists } from '../../game/simulation/projectedEntityLists';
import type { ProjectedEntityView, SelectionState } from '../../game/simulation/types';
import { isoToWorld, worldToIso } from '../../rendering/isometricProjection';
import type { CameraState } from '../../rendering/viewTypes';
import type { AoeVoxelGameView } from '../AoeVoxelGameView';
import type { BrowserTestApi } from './browserTestApi';

const ENTITY_LIMIT = 32;

function rounded(n: number): number {
  return Math.round(n * 100) / 100;
}

function objects(entities: readonly ProjectedEntityView[]) {
  return knownProjectedEntityLists(entities)?.others ?? entities;
}

// The current projection decides what may be reported. Only take a position
// from the displayed pose of the same live generation. A walk can otherwise
// put a unit a fraction of a tile ahead of its picture.
function visibleEntities(projected: readonly ProjectedEntityView[], displayed: readonly ProjectedEntityView[]) {
  const poses = new Map<number, ProjectedEntityView>();
  for (const item of objects(displayed)) {
    if (!item.isMemory && (item.kind === 'unit' || item.kind === 'resource')) poses.set(item.id, item);
  }
  const visible: ProjectedEntityView[] = [];
  for (const item of objects(projected)) {
    if (item.isMemory || item.kind === 'tile') continue;
    const pose = poses.get(item.id);
    visible.push(pose && pose.generation === item.generation && (pose.x !== item.x || pose.y !== item.y)
      ? { ...item, x: pose.x, y: pose.y } : item);
  }
  return visible;
}

function describe(entity: ProjectedEntityView) {
  return {
    id: entity.id, kind: entity.kind, type: entity.entityType, owner: entity.owner,
    x: rounded(entity.x), y: rounded(entity.y),
    hp: entity.currentHp === null ? undefined : [entity.currentHp, entity.maxHp],
    activity: entity.activeVerb,
    footprint: entity.kind === 'building' ? [entity.footprintWidth, entity.footprintHeight] : undefined,
    construction: entity.visualVariant === 'construction' || undefined,
  };
}

function describeSelection(visible: ProjectedEntityView[], selection: SelectionState) {
  // A replay can retain a selection while switching to another player's
  // vision. Never report a hidden id, position, task, or queue from it.
  const primary = visible.find((entity) => entity.id === selection.selectedEntityId);
  if (!primary) return null;
  const ids = new Set(selection.selectedEntityIds);
  const members = visible.filter((entity) => ids.has(entity.id)).map((entity) => entity.id);
  const own = primary.owner === HUMAN_PLAYER_ID;
  return {
    ...describe(primary),
    count: members.length,
    ids: members,
    amount: primary.kind === 'resource' ? selection.resourceAmount : undefined,
    rallyPoint: own ? selection.rallyPoint : undefined,
    activity: own ? selection.activity : undefined,
    stance: own ? selection.stance : undefined,
    formation: own ? selection.formation : undefined,
    queue: own && selection.queue.length ? selection.queue.map(({ label, remainingTicks, isBlocked }) =>
      ({ label, remainingTicks, isBlocked })) : undefined,
  };
}

function inView(entities: ProjectedEntityView[], camera: CameraState) {
  const shown = [];
  for (const entity of entities) {
    // The ground point at the centre of the footprint, in canvas CSS pixels.
    const point = worldToIso(entity.x + entity.footprintWidth / 2, entity.y + entity.footprintHeight / 2);
    const screenX = Math.round((point.x - camera.viewX) * camera.zoom);
    const screenY = Math.round((point.y - camera.viewY) * camera.zoom);
    if (screenX < 0 || screenY < 0 || screenX >= camera.width || screenY >= camera.height) continue;
    // Dense woods shouldn't crowd units, buildings and rarer resources out.
    const priority = entity.selected ? 0 : entity.kind !== 'resource' ? 1 : entity.entityType === 'tree' ? 3 : 2;
    const distance = (screenX - camera.width / 2) ** 2 + (screenY - camera.height / 2) ** 2;
    shown.push({ entity, screenX, screenY, priority, distance });
  }
  shown.sort((a, b) => a.priority - b.priority || a.distance - b.distance);
  return {
    onScreen: shown.length,
    entities: shown.slice(0, ENTITY_LIMIT).map(({ entity, screenX, screenY }) =>
      ({ ...describe(entity), screenX, screenY })),
  };
}

export function browserGameText(api: BrowserTestApi, view: AoeVoxelGameView, paused: boolean): string {
  const { entities, frame } = api.getRenderState();
  const visible = visibleEntities(entities, view.getDisplayedProjection());
  const camera = view.getCameraState();
  const center = camera && isoToWorld(camera.viewX + camera.viewWidth / 2, camera.viewY + camera.viewHeight / 2);
  const hud = api.getHudState();
  const selection = api.getSelectionState();
  const { groundTier, metrics, models } = api.getWorldRendererState();
  const { actors, scenery, silhouettes, memory, preview } = models;
  const { outcome, winCondition, wonderCountdownTicks, relicCountdownTicks } = hud.matchState;
  return JSON.stringify({
    mode: api.replay.getReplayMode(), paused, tick: hud.tick, ticksPerSecond: hud.fpsTarget,
    halted: Boolean(hud.engineHalted || view.getFrameHalt()),
    speed: api.getSimulationSpeed(), outcome, winCondition, wonderCountdownTicks, relicCountdownTicks,
    player: {
      id: HUMAN_PLAYER_ID, age: hud.currentAge, resources: hud.playerResources,
      workers: hud.resourceWorkers, population: { current: hud.population.current, cap: hud.population.cap },
    },
    coordinates: 'Cells from top corner (0,0), +x down-right, +y down-left. Screen pixels from canvas top left, ground centres.',
    map: api.getMapSize(), fogOwner: frame?.playerId,
    camera: camera && center && {
      x: rounded(center.cellX), y: rounded(center.cellY), zoom: rounded(camera.zoom),
      width: camera.width, height: camera.height,
    },
    selected: describeSelection(visible, selection),
    placement: selection.placementMode, armedOrder: api.getArmedGroundOrder(),
    visuals: { groundTier, actors, scenery, silhouettes, memory, preview, drawCalls: metrics.drawCalls, triangles: metrics.triangles },
    ...(camera ? inView(visible, camera) : { onScreen: 0, entities: [] }),
  });
}
