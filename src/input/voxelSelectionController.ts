// Renderer-neutral click selection and right-click command dispatch.
// Recent-click bookkeeping stays local so exact-cycle and same-type
// double-click behavior survives renderer or bridge replacement.

import type { SimulationBridge } from '../game/simulation/createSimulationBridge';
import { HUMAN_PLAYER_ID } from '../game/simulation/prototypeScenario';
import type {
  ProjectedEntityView, SelectionState, UnitType,
} from '../game/simulation/types';
import {
  findCommandTargetEntityAtWorldPointInEntities,
  findEntityAtWorldPointInEntities,
  findEntitiesAtWorldPointInEntities,
} from './entityHitTest';
import type { VoxelHitPurpose } from '../rendering/voxel/aoeVoxelHitProxy';
import type { VoxelIsoPoint } from '../rendering/voxel/aoeVoxelGeometry';
import { worldToIso } from '../rendering/isometricProjection';
import { isUnitType } from './unitTypeMap';
import { isDragSelectableEntity } from '../rendering/isoViewHelpers';
import { isDrawnInView, isVillagerGroup } from './selectionMembers';
import {
  CELL_SIZE,
  DOUBLE_CLICK_WINDOW_MS,
  type RecentExactSelectionClick,
  type RecentFriendlyUnitClick,
} from '../rendering/viewTypes';

export interface VoxelSelectionControllerDeps {
  isActive: () => boolean;
  getBridge: () => SimulationBridge;
  // Read fresh so a stale array is never captured across frames.
  getDisplayedEntities: () => ProjectedEntityView[];
  getVoxelHitEntities: (
    isoX: number,
    isoY: number,
    purpose: VoxelHitPurpose,
    allowNearby?: boolean,
  ) => ProjectedEntityView[];
  /** The polygons the renderer presented for these entities (pose and
   *  animation time included), in iso pixels: the bodies a double-click
   *  looks for on screen. */
  getDrawnPolygons: (ids: ReadonlySet<number>) => ReadonlyMap<number, readonly (readonly VoxelIsoPoint[])[]>;
  /** The view on screen, in iso pixels: what a double-click looks over. */
  getViewIsoBounds: () => {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  };
}

/** The keys held at a selecting left click (work 146, spec §9.4). */
export interface SelectionClickModifiers {
  /** Shift adds to the selection ("Learn to play", Lesson 1). */
  readonly shift: boolean;
  /** Ctrl takes a selected unit out (forums.ageofempires.com t/74555). */
  readonly ctrl: boolean;
}

export interface VoxelSelectionController {
  selectEntityAtWorldPosition(
    worldX: number,
    worldY: number,
    isoX?: number,
    isoY?: number,
    /**
     * When the player clicked: the pointer event's own `timeStamp`, in ms.
     * Present only for a pointer click, and the ONLY clock the double-click
     * window is measured on.
     *
     * It must not be a clock read while the click is being handled. Before
     * v0.3.223 the view passed the last rendered frame's time; v0.3.223 read
     * `performance.now()` inside the handler instead, which still measured the
     * page rather than the player: the view renders a frame before this runs,
     * and a slow frame between two clicks delays the second one's handling. On
     * SwiftShader (2026-09-23) two clicks 20 ms apart measured 305 ms, because
     * the second click's own render took 297 ms, and CI dropped the gesture on
     * both attempts of run 35896557214. An input timestamp is taken when the
     * input happens, so a busy page cannot stretch it.
     */
    pointerTimeMs?: number,
    modifiers?: SelectionClickModifiers,
  ): boolean;
  issueContextCommandAtWorldPosition(
    worldX: number,
    worldY: number,
    isoX?: number,
    isoY?: number,
    garrison?: boolean,
    forceAttack?: boolean,
    queueMove?: boolean,
  ): boolean;
  /**
   * What a left click at this point would choose from, front first — the
   * presented bodies under it, then the ground under it — without selecting
   * anything. The stack `selectEntityAtWorldPosition` cycles through.
   */
  entitiesAtWorldPosition(
    worldX: number,
    worldY: number,
    isoX?: number,
    isoY?: number,
  ): ProjectedEntityView[];
  clearRecentSelectionClicks(): void;
}

export function createVoxelSelectionController(
  deps: VoxelSelectionControllerDeps,
): VoxelSelectionController {
  const { isActive, getBridge, getDisplayedEntities } = deps;

  let recentExactSelectionClick: RecentExactSelectionClick | null = null;
  let recentFriendlyUnitClick: RecentFriendlyUnitClick | null = null;

  function selectEntityAtWorldPosition(
    worldX: number,
    worldY: number,
    isoX?: number,
    isoY?: number,
    pointerTimeMs?: number,
    modifiers?: SelectionClickModifiers,
  ): boolean {
    if (!isActive()) {
      return false;
    }

    const targetEntities = entitiesAtWorldPosition(worldX, worldY, isoX, isoY);
    if (modifiers?.ctrl || modifiers?.shift) {
      const point = isoX === undefined || isoY === undefined ? worldToIso(worldX, worldY) : { x: isoX, y: isoY };
      return modifierClick(targetEntities[0], point, pointerTimeMs, modifiers.ctrl);
    }
    if (targetEntities.length === 0) {
      clearRecentSelectionClicks();
      getBridge().clearSelection();
      return false;
    }

    // A DOUBLE-click outranks the stacked-entity cycle below, and this order is
    // the whole fix. Both gestures are "click the same place again", and the
    // cycle's test is purely positional while the double-click's is a 300 ms
    // window, so the cycle was taking every fast repeat: double-clicking a
    // villager standing in front of the Town Centre selected the TOWN CENTRE,
    // and one standing on a sheep selected the SHEEP (play-test 2026-09-11,
    // `16-dblclick-villagers.png`). Select-all-of-type is what a DE player
    // means by two quick clicks; a slower repeat still walks the stack.
    //
    // Only a POINTER click can be half of a double-click, and only a pointer
    // click carries `pointerTimeMs`. A caller that is not the pointer —
    // `selectEntityAtCell`, and the harness scans built on it — has no tempo,
    // so it neither claims a double-click nor records one; without that, a
    // scan firing four selections inside one `page.evaluate` reads as a 0 ms
    // double-click every time and the stack cycle becomes unreachable.
    // BOUND: the double-click is therefore only exercised through real pointer
    // input, which is where `de-command-surface.spec.ts` and
    // `double-click-busy-page.spec.ts` drive it.
    const exactPoint = isoX === undefined || isoY === undefined
      ? worldToIso(worldX, worldY)
      : { x: isoX, y: isoY };
    if (
      pointerTimeMs !== undefined
      && trySelectSameTypeOnDoubleClick(exactPoint.x, exactPoint.y, pointerTimeMs)
    ) {
      clearRecentSelectionClicks();
      return true;
    }

    const selectionState = getBridge().getSelectionState();
    const currentSelectedId = selectionState.selectedCount === 1
      ? selectionState.selectedEntityId
      : null;
    const repeatedExactClick = wasRepeatedExactSelectionClick(exactPoint.x, exactPoint.y);
    const exactClickStack = orderCurrentSelectionCycleEntities(
      targetEntities,
      repeatedExactClick ? recentExactSelectionClick?.entityGroups ?? [] : [],
    );
    let targetEntity = targetEntities[0]!;
    if (currentSelectedId !== null && repeatedExactClick) {
      // Search the stable visible+ground stack circularly after the current
      // entity. Equivalent friendly units are skipped so their repeated click
      // remains the same-type double-click gesture, while mixed stacks still
      // reach every distinct kind/type/owner group and wrap predictably.
      const currentIndex = exactClickStack.findIndex(
        (candidate) => candidate.id === currentSelectedId,
      );
      if (currentIndex >= 0 && exactClickStack.length > 1) {
        const current = exactClickStack[currentIndex]!;
        for (let offset = 1; offset < exactClickStack.length; offset += 1) {
          const candidate = exactClickStack[
            (currentIndex + offset) % exactClickStack.length
          ]!;
          if (
            candidate.kind !== current.kind
            || candidate.entityType !== current.entityType
            || candidate.owner !== current.owner
          ) {
            targetEntity = candidate;
            break;
          }
        }
      }
    }

    if (!getBridge().selectEntityById(targetEntity.id)) {
      clearRecentSelectionClicks();
      getBridge().clearSelection();
      return false;
    }

    recentExactSelectionClick = {
      isoX: exactPoint.x,
      isoY: exactPoint.y,
      entityGroups: exactClickStack.map(selectionCycleGroup),
    };

    // Every click decides what a second click inside the window selects all
    // of: the type of the player's own unit (or owned sheep) on top at the
    // cursor, which is what a plain click there selects, whether this click
    // walked the stack or not. DE has no stack walk, and two quick clicks on a
    // unit select every unit of its type whatever was selected before. So the
    // pair's first click counts when it walks AWAY from that unit, as it does
    // when the unit was already selected, and when it walks BACK to it from
    // something an earlier click walked to. Taking the unit the click walked
    // from, or the entity it walked to, gets one of those two wrong (register,
    // 2026-09-24). A click on anything else breaks the pair, and so does a
    // click with no input time.
    recentFriendlyUnitClick = pointerTimeMs === undefined
      ? null
      : friendlyUnitClick(targetEntities[0]!, exactPoint.x, exactPoint.y, pointerTimeMs);
    return true;
  }

  // DE's modifier clicks (work 146, spec §9.4). Ctrl takes the unit on top out
  // of the selection if it is in it (forums.ageofempires.com t/74555, 2020),
  // and otherwise changes nothing (a DE player holding Ctrl, Steam 2019: "only
  // the ones i already selected remain"); Ctrl wins over Shift. Shift adds what
  // a box would take ("Learn to play", Lesson 1), selects from nothing as a
  // plain click does, and otherwise changes nothing: on the ground, on a unit
  // already selected, on anything a box cannot take. A modifier click never
  // walks the stack; two quick Shift clicks at one place add the type on screen.
  function modifierClick(
    target: ProjectedEntityView | undefined,
    point: { x: number; y: number },
    pointerTimeMs: number | undefined,
    ctrl: boolean,
  ): boolean {
    recentExactSelectionClick = null;
    const bridge = getBridge();
    const selectedIds = bridge.getSelectionState().selectedEntityIds;
    if (ctrl) {
      recentFriendlyUnitClick = null;
      return target !== undefined && selectedIds.includes(target.id) && bridge.removeFromSelection([target.id]);
    }
    // The ground is never half of a double-click, as for a plain click (review round 0).
    if (target === undefined) {
      recentFriendlyUnitClick = null;
      return false;
    }
    if (pointerTimeMs !== undefined && trySelectSameTypeOnDoubleClick(point.x, point.y, pointerTimeMs, true)) {
      clearRecentSelectionClicks();
      return true;
    }
    recentFriendlyUnitClick = pointerTimeMs === undefined ? null : friendlyUnitClick(target, point.x, point.y, pointerTimeMs);
    if (selectedIds.length === 0) return bridge.selectEntityById(target.id);
    return bridge.addUnitsToSelection([target.id]);
  }

  function entitiesAtWorldPosition(
    worldX: number,
    worldY: number,
    isoX?: number,
    isoY?: number,
  ): ProjectedEntityView[] {
    const groundTargets = findEntitiesAtWorldPointInEntities(
      getDisplayedEntities(),
      worldX * CELL_SIZE,
      worldY * CELL_SIZE,
      CELL_SIZE,
    );
    const voxelTargets = isoX === undefined || isoY === undefined
      ? []
      : deps.getVoxelHitEntities(isoX, isoY, 'selection', groundTargets.length === 0);
    return uniqueEntities([...voxelTargets, ...groundTargets]);
  }

  function issueContextCommandAtWorldPosition(
    worldX: number,
    worldY: number,
    isoX?: number,
    isoY?: number,
    garrison = false,
    forceAttack = false,
    queueMove = false,
  ): boolean {
    if (!isActive()) {
      return false;
    }

    const map = deps.getBridge().getMapSize();
    const clampedCellX = clamp(Math.floor(worldX), 0, map.width - 1);
    const clampedCellY = clamp(Math.floor(worldY), 0, map.height - 1);
    const displayed = getDisplayedEntities();
    const voxelTargets = isoX === undefined || isoY === undefined
      ? []
      : deps.getVoxelHitEntities(isoX, isoY, 'command');
    const selection = getBridge().getSelectionState();
    const x = worldX * CELL_SIZE, y = worldY * CELL_SIZE;
    const selectedCarrier = (e: ProjectedEntityView) =>
      (e.entityType === 'monk' || e.entityType === 'missionary') && selection.selectedEntityIds.includes(e.id);
    const groundTarget = (entities: ProjectedEntityView[]) => {
      const hit = findCommandTargetEntityAtWorldPointInEntities(entities, x, y, CELL_SIZE);
      if (hit?.kind !== 'unit' || hit.owner !== HUMAN_PLAYER_ID) return hit;
      // The extra click area around a friendly unit can cover the feet
      // of a sheep. Respect the exact ground hit when assigning work.
      const exact = findEntityAtWorldPointInEntities(entities, x, y, CELL_SIZE);
      if (exact?.kind !== 'resource' && exact?.entityType !== 'farm') return hit;
      return selection.rallyPoint !== undefined || isVillagerGroup(selection.selectedEntityIds, displayed)
        || (exact.entityType === 'relic' && selectedCarrier(hit))
        || (selection.selectedEntityType === 'fishing-ship' && exact.entityType === 'fish') ? exact : hit;
    };
    // The rider's head can hide the base of a relic just put down.
    // Only see through the selected carrier. A different friendly
    // unit under the pointer can still be a patient.
    const top = voxelTargets[0];
    const throughCarrier = top && selectedCarrier(top);
    const behind = throughCarrier ? voxelTargets.find(e => !selectedCarrier(e)) : undefined;
    const base = throughCarrier && !behind ? findEntityAtWorldPointInEntities(displayed, x, y, CELL_SIZE) : null;
    const under = behind ?? (base?.entityType === 'relic' ? base : null);
    const targetEntity = under ?? chooseVillagerContextTarget(voxelTargets, selection, displayed)
      ?? groundTarget(displayed) ?? groundTarget(getBridge().getRenderState().entities);

    if (
      targetEntity
      // Shift (v0.3.141): the same held Shift that queues a ground waypoint
      // queues an ENTITY order — gather after gather, kill after kill.
      && getBridge().issueContextCommandAtEntity(targetEntity.id, { garrison, forceAttack, queue: queueMove })
    ) {
      return true;
    }

    // Ground fallback. `clampedCell*` is the click inverted through the FLAT
    // ground plane, which is exactly what spec §9.3 asks for: clicking a
    // building's base resolves to its footprint (walk up to it), clicking its
    // roof resolves to the cell behind it (walk behind it), because the iso
    // projection maps higher screen points to deeper ground.
    // Shift (v0.3.125): a held Shift makes the ground click a QUEUED waypoint.
    if (queueMove && selection.rallyPoint !== undefined) {
      return getBridge().issueContextCommand(clampedCellX, clampedCellY, false, true);
    }
    if (queueMove) {
      return getBridge().issueMoveCommand(clampedCellX, clampedCellY, { queue: true });
    }
    return getBridge().issueContextCommand(clampedCellX, clampedCellY, garrison);
  }

  // Two quick clicks at ONE place: within the radius a repeated click at the
  // same point uses, not merely in one ground cell — two quick clicks on two
  // villagers standing in one cell are two clicks (work 142; DE's own rule is
  // unsourced, and the platform's double-click rectangle is a few pixels). The
  // pair takes every unit of the type with any part of its body drawn inside
  // the view, as DE's double-click takes the units on screen; not the cell box
  // of the view's corners, which reaches past every edge, nor the box's circle
  // at the feet, which misses a body standing over the bottom edge.
  function trySelectSameTypeOnDoubleClick(
    isoX: number,
    isoY: number,
    pointerTimeMs: number,
    /** Shift held: the type joins the selection rather than replacing it. */
    add = false,
  ): boolean {
    const recentClick = recentFriendlyUnitClick;
    if (
      recentClick === null
      || !withinSamePlace(recentClick.isoX, recentClick.isoY, isoX, isoY)
      || pointerTimeMs - recentClick.atMs > DOUBLE_CLICK_WINDOW_MS
    ) {
      return false;
    }

    const sameType = (entity: ProjectedEntityView): boolean => entity.entityType === recentClick.unitType
      && (recentClick.unitType === 'sheep' ? entity.kind === 'resource' : entity.kind === 'unit');
    const view = deps.getViewIsoBounds();
    const candidates = getDisplayedEntities()
      .filter((entity) => isDragSelectableEntity(entity, HUMAN_PLAYER_ID) && sameType(entity));
    const drawn = deps.getDrawnPolygons(new Set(candidates.map((entity) => entity.id)));
    const onScreen = candidates
      .filter((entity) => isDrawnInView(drawn.get(entity.id) ?? [], view))
      .sort((left, right) => left.y - right.y || left.x - right.x || left.id - right.id);
    const ids = onScreen.map((entity) => entity.id);
    return add ? getBridge().addUnitsToSelection(ids) : getBridge().selectUnitsByIds(ids);
  }

  // The first half of a double-click, if this entity can be one: one of the
  // player's own units or owned sheep. Anything else answers null.
  function friendlyUnitClick(
    entity: ProjectedEntityView,
    isoX: number,
    isoY: number,
    pointerTimeMs: number,
  ): RecentFriendlyUnitClick | null {
    if (entity.owner !== HUMAN_PLAYER_ID) return null;
    const isUnit = entity.kind === 'unit' && isUnitType(entity.entityType);
    const isOwnedSheep = entity.kind === 'resource' && entity.entityType === 'sheep';
    if (!isUnit && !isOwnedSheep) return null;
    return {
      atMs: pointerTimeMs,
      isoX,
      isoY,
      unitType: isOwnedSheep ? 'sheep' : (entity.entityType as UnitType),
    };
  }

  function clearRecentSelectionClicks(): void {
    recentExactSelectionClick = null;
    recentFriendlyUnitClick = null;
  }

  function wasRepeatedExactSelectionClick(isoX: number, isoY: number): boolean {
    if (!recentExactSelectionClick) return false;
    return withinSamePlace(recentExactSelectionClick.isoX, recentExactSelectionClick.isoY, isoX, isoY);
  }

  return {
    selectEntityAtWorldPosition,
    issueContextCommandAtWorldPosition,
    entitiesAtWorldPosition,
    clearRecentSelectionClicks,
  };
}


function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// "The same place" for both gestures that repeat a click: the stack walk and
// the double-click. 4 iso pixels is 4.8 screen pixels at 1.2 zoom.
const SAME_PLACE_RADIUS_ISO_PX = 4;

function withinSamePlace(fromX: number, fromY: number, toX: number, toY: number): boolean {
  const deltaX = toX - fromX;
  const deltaY = toY - fromY;
  return deltaX * deltaX + deltaY * deltaY <= SAME_PLACE_RADIUS_ISO_PX * SAME_PLACE_RADIUS_ISO_PX;
}

function uniqueEntities(entities: readonly ProjectedEntityView[]): ProjectedEntityView[] {
  const seen = new Set<number>();
  return entities.filter((entity) => {
    if (seen.has(entity.id)) return false;
    seen.add(entity.id);
    return true;
  });
}

function orderCurrentSelectionCycleEntities(
  entities: readonly ProjectedEntityView[],
  priorGroups: readonly string[],
): ProjectedEntityView[] {
  const currentByGroup = new Map<string, ProjectedEntityView>();
  for (const entity of entities) {
    const group = selectionCycleGroup(entity);
    if (!currentByGroup.has(group)) currentByGroup.set(group, entity);
  }

  const orderedGroups = [
    ...priorGroups.filter((group) => currentByGroup.has(group)),
    ...[...currentByGroup.keys()].filter((group) => !priorGroups.includes(group)),
  ];
  return orderedGroups.map((group) => currentByGroup.get(group)!);
}

function chooseVillagerContextTarget(
  rawHits: readonly ProjectedEntityView[],
  selectionState: SelectionState,
  displayed: readonly ProjectedEntityView[],
): ProjectedEntityView | null {
  const firstHit = rawHits[0];
  if (!firstHit) return null;
  if (selectionState.rallyPoint !== undefined && firstHit?.kind === 'unit' && firstHit.owner === HUMAN_PLAYER_ID) {
    return rawHits.find(hit => hit.kind === 'resource' || hit.entityType === 'farm') ?? firstHit;
  }
  // The members, not the group's type: villagers with a sheep among them are
  // a group with no type since work 142, and still a villager group here.
  if (!isVillagerGroup(selectionState.selectedEntityIds, displayed)) {
    return firstHit;
  }

  // A friendly villager may visually stand in front of the resource or enemy
  // that a villager group is trying to act on. Friendly units have no villager
  // context action of their own, so prefer the first actionable hit beneath
  // them. Keep the raw presented-hit order for every other selection type so
  // Monk healing and selection semantics remain unchanged.
  return rawHits.find(
    (entity) => entity.kind !== 'unit' || entity.owner !== HUMAN_PLAYER_ID,
  ) ?? firstHit;
}

function selectionCycleGroup(entity: ProjectedEntityView): string {
  return `${entity.kind}:${entity.entityType}:${entity.owner ?? 'neutral'}`;
}
