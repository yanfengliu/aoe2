import { afterEach, describe, expect, it, vi } from 'vitest';

import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { createVoxelSelectionController } from '../../src/input/voxelSelectionController';
import { voxelEntityHitRegions } from '../../src/rendering/voxel/aoeVoxelHitProxy';

// The recipe's still polygons, standing in for those the renderer presents.
function stillPolygons(displayed: readonly ProjectedEntityView[]) {
  return (ids: ReadonlySet<number>) => new Map(displayed
    .filter((entity) => ids.has(entity.id))
    .map((entity) => [entity.id, voxelEntityHitRegions(entity).map(({ polygon }) => polygon)]));
}

// Cells 0..31 on both axes, in iso pixels: the view these cases had as a cell
// box before work 142 made the double-click look over the view itself.
const WHOLE_FIXTURE_ON_SCREEN = { minX: -1024, minY: -64, maxX: 1024, maxY: 1056 };

// The double-click window is measured between the two clicks' OWN input times
// — the pointerup `timeStamp`s the pointer passes in — and never on a clock
// read while a click is being handled. On a slow page the handler runs late
// (the view renders a frame first, and a slow frame can fall between the two
// clicks), so a handler clock drops a real double-click: on SwiftShader two
// clicks 20 ms apart measured 305 ms (2026-09-23, register entry of that date).
// BOUND: the controller alone, on the double-click fixture's three villagers;
// the pointer controller's hand-off of `event.timeStamp` and the real page are
// covered by tests/browser/double-click-busy-page.spec.ts.
describe('voxel selection controller: the double-click is timed on the input clock', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('offers the one-pixel assist only over bare ground, preserving direct surfaces on occupied ground', () => {
    const bridge = createSimulationBridge('double-click-selection-fixture');
    const villager = findEntity(bridge.getRenderState().entities, 'villager');
    const enemy = { ...villager, id: 90317, owner: 2 };
    let direct = false;
    const controller = createVoxelSelectionController({
      isActive: () => true, getBridge: () => bridge, getDisplayedEntities: () => [villager],
      getVoxelHitEntities: (_x, _y, _purpose, allowNearby = true) => direct || allowNearby ? [enemy] : [],
      getViewIsoBounds: () => WHOLE_FIXTURE_ON_SCREEN, getDrawnPolygons: stillPolygons([villager]),
    });
    const atFeet = () => controller.entitiesAtWorldPosition(villager.x + 0.5, villager.y + 0.5, 0, 0);
    expect(atFeet()).toEqual([villager]);
    expect(controller.entitiesAtWorldPosition(0, 0, 0, 0)).toEqual([enemy]);
    direct = true;
    expect(atFeet()).toEqual([enemy, villager]);
  });

  function doubleClickFixture() {
    const bridge = createSimulationBridge('double-click-selection-fixture');
    const displayed = bridge.getRenderState().entities;
    const villager = findEntity(displayed, 'villager');
    const controller = createVoxelSelectionController({
      isActive: () => true,
      getBridge: () => bridge,
      getDisplayedEntities: () => displayed,
      getVoxelHitEntities: () => [villager],
      getViewIsoBounds: () => WHOLE_FIXTURE_ON_SCREEN,
      getDrawnPolygons: stillPolygons(displayed),
    });
    const click = (pointerTimeMs?: number): boolean => controller.selectEntityAtWorldPosition(
      villager.x + 0.5, villager.y + 0.5, 0, 0, pointerTimeMs,
    );
    return { bridge, click };
  }

  it('selects every villager when the second click lands inside the window, however late it is handled', () => {
    const { bridge, click } = doubleClickFixture();
    // The page handles the two clicks five seconds apart; the player made them 100 ms apart.
    let handlingAt = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => handlingAt);
    expect(click(1_000)).toBe(true);
    expect(bridge.getSelectionState().selectedCount).toBe(1);
    handlingAt = 5_000;
    expect(click(1_100)).toBe(true);
    expect(bridge.getSelectionState()).toMatchObject({ selectedCount: 3, selectedEntityType: 'villager' });
  });

  it('keeps one villager when the clicks are further apart than the window, however quickly they are handled', () => {
    const { bridge, click } = doubleClickFixture();
    vi.spyOn(performance, 'now').mockReturnValue(0);
    expect(click(1_000)).toBe(true);
    expect(click(1_400)).toBe(true);
    expect(bridge.getSelectionState()).toMatchObject({ selectedCount: 1, selectedEntityType: 'villager' });
  });

  it('never reads two clicks without an input time as a double-click', () => {
    const { bridge, click } = doubleClickFixture();
    expect(click()).toBe(true);
    expect(click()).toBe(true);
    expect(bridge.getSelectionState().selectedCount).toBe(1);
  });
});

// A quick double-click on a stacked unit that is ALREADY selected is still a
// double-click (register, 2026-09-24). The first click of the pair repeats the
// earlier click at that point, so it walks the stack, and it used to leave no
// double-click behind: the second click walked the stack again, and a player
// who double-clicked a selected villager in front of the Town Centre got the
// Town Centre, then whatever stood behind it. DE has no stack walk; two quick
// clicks on a unit select every unit of its type on screen, whatever was
// selected before. BOUND: the controller alone, with the villager and the
// Town Centre handed in as the stack; the real page is
// tests/browser/de-command-surface.spec.ts.
describe('voxel selection controller: two quick clicks on a stacked unit that is already selected', () => {
  // The villager stands in front of its Town Centre at iso point (0, 0); at
  // (100, 0) only the Town Centre is under the cursor.
  function stackedFixture() {
    const bridge = createSimulationBridge('double-click-selection-fixture');
    const displayed = bridge.getRenderState().entities;
    const villager = findEntity(displayed, 'villager');
    const townCenter = displayed.find((entity) => entity.entityType === 'town-center' && entity.owner === 1)!;
    const controller = createVoxelSelectionController({
      isActive: () => true,
      getBridge: () => bridge,
      getDisplayedEntities: () => displayed,
      getVoxelHitEntities: (isoX) => (isoX === 0 ? [villager, townCenter] : [townCenter]),
      getViewIsoBounds: () => WHOLE_FIXTURE_ON_SCREEN,
      getDrawnPolygons: stillPolygons(displayed),
    });
    const click = (pointerTimeMs: number): boolean => controller.selectEntityAtWorldPosition(
      villager.x + 0.5, villager.y + 0.5, 0, 0, pointerTimeMs,
    );
    const clickTownCenterOnly = (pointerTimeMs: number): boolean => controller.selectEntityAtWorldPosition(
      townCenter.x + 1.5, townCenter.y + 1.5, 100, 0, pointerTimeMs,
    );
    return { bridge, click, clickTownCenterOnly };
  }

  it('select every unit of its type, as they do when nothing was selected', () => {
    const { bridge, click } = stackedFixture();
    expect(click(20_000)).toBe(true);
    expect(bridge.getSelectionState()).toMatchObject({ selectedCount: 1, selectedEntityType: 'villager' });
    // Five seconds later, the pair. Its first click is a slow repeat, so it walks.
    expect(click(25_000)).toBe(true);
    expect(bridge.getSelectionState().selectedEntityType).toBe('town-center');
    expect(click(25_100)).toBe(true);
    expect(bridge.getSelectionState()).toMatchObject({ selectedCount: 3, selectedEntityType: 'villager' });
  });

  // The order the first fix got wrong (review of v0.3.231): a slow second
  // click walked on to the Town Centre, so the pair's first click walks BACK to
  // the villager. The villager is still on top at the cursor, and DE selects
  // every villager.
  it('select every unit of its type when the pair walks back to it from what an earlier click walked to', () => {
    const { bridge, click } = stackedFixture();
    click(20_000);
    click(21_000);
    expect(bridge.getSelectionState().selectedEntityType).toBe('town-center');
    expect(click(25_000)).toBe(true);
    expect(bridge.getSelectionState().selectedEntityType).toBe('villager');
    expect(click(25_100)).toBe(true);
    expect(bridge.getSelectionState()).toMatchObject({ selectedCount: 3, selectedEntityType: 'villager' });
  });

  // A click on something else between two clicks on the villager breaks the
  // pair, as it does in DE. Before 2026-09-24 a click whose selection could not
  // be half of a double-click left the earlier candidate in place, so these
  // three clicks inside 300 ms selected every villager.
  it('do not pair across a click on something else', () => {
    const { bridge, click, clickTownCenterOnly } = stackedFixture();
    click(30_000);
    expect(clickTownCenterOnly(30_100)).toBe(true);
    expect(bridge.getSelectionState().selectedEntityType).toBe('town-center');
    expect(click(30_200)).toBe(true);
    expect(bridge.getSelectionState()).toMatchObject({ selectedCount: 1, selectedEntityType: 'villager' });
  });

  it('still walk the stack when the second click is slower than the window', () => {
    const { bridge, click } = stackedFixture();
    click(20_000);
    click(25_000);
    expect(click(25_400)).toBe(true);
    expect(bridge.getSelectionState()).toMatchObject({ selectedCount: 1, selectedEntityType: 'villager' });
  });
});

describe('voxel selection controller', () => {
  it('keeps only current hits while preserving their prior semantic order', () => {
    const bridge = createSimulationBridge('tile-selection-cycle-fixture');
    const displayed = bridge.getRenderState().entities;
    const militia = findEntity(displayed, 'militia');
    const house = findEntity(displayed, 'house');
    const sheep = findEntity(displayed, 'sheep');
    const hitOrders = [
      [militia, house, sheep],
      [militia, house, sheep],
      [sheep, house],
      [sheep, house],
    ];
    let hitRead = 0;
    const controller = createVoxelSelectionController({
      isActive: () => true,
      getBridge: () => bridge,
      getDisplayedEntities: () => displayed,
      getVoxelHitEntities: () => hitOrders[Math.min(hitRead++, hitOrders.length - 1)]!,
      getViewIsoBounds: () => WHOLE_FIXTURE_ON_SCREEN,
      getDrawnPolygons: stillPolygons(displayed),
    });

    for (const expectedType of ['militia', 'house', 'sheep', 'house']) {
      expect(controller.selectEntityAtWorldPosition(0.25, 0.25, 0, 0)).toBe(true);
      expect(bridge.getSelectionState().selectedEntityType).toBe(expectedType);
    }
  });

  it('starts a new cycle at a different exact subpoint in the same cell', () => {
    const bridge = createSimulationBridge('tile-selection-cycle-fixture');
    const displayed = bridge.getRenderState().entities;
    const hits = [
      findEntity(displayed, 'militia'),
      findEntity(displayed, 'house'),
    ];
    const controller = createVoxelSelectionController({
      isActive: () => true,
      getBridge: () => bridge,
      getDisplayedEntities: () => displayed,
      getVoxelHitEntities: () => hits,
      getViewIsoBounds: () => WHOLE_FIXTURE_ON_SCREEN,
      getDrawnPolygons: stillPolygons(displayed),
    });

    expect(controller.selectEntityAtWorldPosition(0.25, 0.25, 0, 0)).toBe(true);
    expect(bridge.getSelectionState().selectedEntityType).toBe('militia');
    expect(controller.selectEntityAtWorldPosition(0.75, 0.25, 16, 8)).toBe(true);
    expect(bridge.getSelectionState().selectedEntityType).toBe('militia');
  });

  it.each(['Villager', 'Town Center'])('a %s order reaches a sheep beside another worker', source => {
    const bridge = createSimulationBridge('aoe2-prototype', { renderProjection: 'on-read' });
    const { units, buildings, resources } = bridge.getEconomyState();
    const worker = units.find(u => u.x === 6 && u.y === 8)!;
    const town = buildings.find(b => b.owner === 1 && b.buildingType === 'town-center')!;
    const nearby = units.find(u => u.x === 6 && u.y === 9)!;
    const sheep = resources.find(r => r.resourceType === 'sheep' && r.x === 6 && r.y === 10)!;
    const displayed = bridge.getRenderState().entities;
    const animal = displayed.find(e => e.id === sheep.id)!;
    const other = displayed.find(e => e.id === nearby.id)!;
    const controller = createVoxelSelectionController({
      isActive: () => true, getBridge: () => bridge, getDisplayedEntities: () => displayed,
      getVoxelHitEntities: () => [], getViewIsoBounds: () => WHOLE_FIXTURE_ON_SCREEN,
      getDrawnPolygons: stillPolygons(displayed),
    });
    const x = animal.x + 0.5, y = animal.y + 0.5;
    expect(controller.entitiesAtWorldPosition(x, y).map(e => e.id)).toEqual([sheep.id]);
    expect(bridge.selectEntityById(source === 'Villager' ? worker.id : town.id)).toBe(true);
    const route = vi.spyOn(bridge, 'issueContextCommandAtEntity');
    // At the neighbouring worker's feet the ordinary unit order still wins.
    expect(controller.issueContextCommandAtWorldPosition(other.x + 0.5, other.y + 0.5)).toBe(true);
    expect(route.mock.calls.at(-1)?.[0]).toBe(nearby.id);
    expect(controller.issueContextCommandAtWorldPosition(x, y)).toBe(true);
    expect(route.mock.calls.at(-1)?.[0]).toBe(sheep.id);
    bridge.step(100);
    if (source === 'Villager') {
      expect(bridge.world.getComponent(worker.id, 'gatherer')).toMatchObject({ targetResourceId: sheep.id });
    } else {
      expect(bridge.getSelectionState().rallyPoint).toMatchObject({ x: sheep.x, y: sheep.y, resourceType: 'sheep' });
    }
  });

  it('adds ground and resource stops to the flag when Shift is held', () => {
    const bridge = createSimulationBridge('rally-gather-eligibility-fixture');
    const displayed = bridge.getRenderState().entities;
    const tree = findEntity(displayed, 'tree');
    const controller = createVoxelSelectionController({
      isActive: () => true, getBridge: () => bridge, getDisplayedEntities: () => displayed,
      getVoxelHitEntities: () => [tree], getViewIsoBounds: () => WHOLE_FIXTURE_ON_SCREEN,
      getDrawnPolygons: stillPolygons(displayed),
    });
    expect(bridge.selectEntityAtCell(4, 4)).toBe(true);
    const point = controller.issueContextCommandAtWorldPosition;
    expect(point(2, 10)).toBe(true);
    expect(point(3, 15, undefined, undefined, false, false, true)).toBe(true);
    expect(point(12, 12, 0, 0, false, false, true)).toBe(true);
    expect(bridge.getSelectionState().rallyPoint).toEqual({
      via: [{ x: 2, y: 10 }, { x: 3, y: 15 }], x: 12, y: 12, resourceType: 'tree',
    });
  });

  it.each([false, true])('uses the transport hull in front of fish to board a Villager (Alt %s)', alt => {
    const bridge = createSimulationBridge('boar-hunt-fixture');
    const displayed = bridge.getRenderState().entities;
    const worker = findEntity(displayed, 'villager');
    const ship: ProjectedEntityView = { ...worker, id: 98765, entityType: 'transport-ship' };
    const fish: ProjectedEntityView = { ...findEntity(displayed, 'boar'), entityType: 'fish' };
    const controller = createVoxelSelectionController({
      isActive: () => true, getBridge: () => bridge, getDisplayedEntities: () => [...displayed, ship],
      getVoxelHitEntities: () => [ship, fish], getViewIsoBounds: () => WHOLE_FIXTURE_ON_SCREEN,
      getDrawnPolygons: stillPolygons(displayed),
    });
    expect(bridge.selectUnitsByIds([worker.id])).toBe(true);
    const route = vi.spyOn(bridge, 'issueContextCommandAtEntity').mockReturnValue(true);
    expect(controller.issueContextCommandAtWorldPosition(13.5, 8.5, 0, 0, alt)).toBe(true);
    expect(route).toHaveBeenCalledWith(ship.id, expect.objectContaining({ garrison: alt }));
  });

  it('targets a boar through an overlapping friendly villager for a group command', () => {
    const bridge = createSimulationBridge('boar-hunt-fixture');
    const displayed = bridge.getRenderState().entities;
    const villager = findEntity(displayed, 'villager');
    const boar = findEntity(displayed, 'boar');
    const controller = createVoxelSelectionController({
      isActive: () => true,
      getBridge: () => bridge,
      getDisplayedEntities: () => displayed,
      // Presented silhouettes rank units above resources. The controller must
      // keep that raw hit order for selection while choosing the actionable
      // boar for a selected villager group's context command.
      getVoxelHitEntities: () => [villager, boar],
      getViewIsoBounds: () => WHOLE_FIXTURE_ON_SCREEN,
      getDrawnPolygons: stillPolygons(displayed),
    });

    expect(bridge.selectUnitsInBox(12, 7, 14, 9)).toBe(true);
    expect(bridge.getSelectionState()).toMatchObject({
      selectedCount: 6,
      selectedEntityType: 'villager',
    });
    expect(controller.issueContextCommandAtWorldPosition(13.5, 8.5, 0, 0)).toBe(true);

    bridge.step(100);
    expect(
      bridge
        .getDebugSnapshot()
        .unitPaths.filter(
          (path) => path.commandType === 'attack' && path.toX === 13 && path.toY === 8,
        ),
    ).toHaveLength(6);
  });

  // Work 142 named a group of villagers and a sheep by its count, so its
  // selection type is null; the villager rule above must still hold for it,
  // since a sheep only walks (review round 0).
  it('lets villagers grouped with a sheep act through a friendly villager in front of the target', () => {
    const bridge = createSimulationBridge('selection-controls-fixture');
    const displayed = bridge.getRenderState().entities;
    const inFront = displayed.find((entity) => entity.entityType === 'villager' && Math.floor(entity.x) === 3)!;
    const target = displayed.find((entity) => entity.entityType === 'sheep' && Math.floor(entity.x) === 7)!;
    const controller = createVoxelSelectionController({
      isActive: () => true,
      getBridge: () => bridge,
      getDisplayedEntities: () => displayed,
      getVoxelHitEntities: () => [inFront, target],
      getViewIsoBounds: () => WHOLE_FIXTURE_ON_SCREEN,
      getDrawnPolygons: stillPolygons(displayed),
    });

    expect(bridge.selectUnitsInBox(13, 7, 15, 8)).toBe(true);
    expect(bridge.getSelectionState()).toMatchObject({ selectedCount: 4, selectedEntityType: null });
    expect(controller.issueContextCommandAtWorldPosition(7.5, 7.5, 0, 0)).toBe(true);

    bridge.step(100);
    const villagers = bridge.getSelectionState().selectedEntityIds
      .filter((id) => bridge.world.getComponent(id, 'unit') !== undefined);
    expect(villagers).toHaveLength(3);
    expect(villagers.map((id) => bridge.world.getComponent<{ targetResourceId: number | null }>(id, 'gatherer')?.targetResourceId))
      .toEqual([target.id, target.id, target.id]);
  });
});

// Work 142: a double-click is two quick clicks at ONE place, and it takes the
// units of that type drawn on screen (DE "Learn to play", Lesson 1; the
// platform's double-click rectangle, since DE's own rule for two clicks on two
// units is unsourced). The old rule was "the same ground cell" and "the cell
// box of the view's four corners", which reaches past the screen's edges.
// BOUND: the controller alone, on the selection-controls fixture, with the
// stack and the view handed in; tests/browser/selection-controls.spec.ts
// clicks the real page.
describe('voxel selection controller: a double-click is two clicks at one place, over the screen', () => {
  // The boot framing of an 800x600 view at zoom 1.2, in iso pixels.
  const VIEW = { minX: -333, minY: 70, maxX: 333, maxY: 570 };

  function controlsFixture(hitAt: (isoX: number) => ProjectedEntityView[]) {
    const bridge = createSimulationBridge('selection-controls-fixture');
    const displayed = bridge.getRenderState().entities;
    const controller = createVoxelSelectionController({
      isActive: () => true,
      getBridge: () => bridge,
      getDisplayedEntities: () => displayed,
      getVoxelHitEntities: (isoX) => hitAt(isoX),
      getViewIsoBounds: () => VIEW,
      getDrawnPolygons: stillPolygons(displayed),
      // The old rule read the cell box of the view's corners; handing it in
      // lets a revert of the rule fail on what it selects, not on a missing dep.
      ...({ getViewportCellBounds: () => ({ minX: 0, minY: 0, maxX: 23, maxY: 23 }) } as object),
    });
    const villagers = displayed.filter((entity) => entity.kind === 'unit' && entity.owner === 1 && entity.entityType === 'villager');
    return { bridge, controller, villagers };
  }

  it('reads two quick clicks on two villagers in one cell, apart on screen, as two clicks', () => {
    const shared = (entity: ProjectedEntityView): boolean => Math.floor(entity.x) === 3 && Math.floor(entity.y) === 8;
    const pair: ProjectedEntityView[] = [];
    const { bridge, controller, villagers } = controlsFixture((isoX) => [pair[isoX < 10 ? 0 : 1]!]);
    pair.push(...villagers.filter(shared));
    expect(pair).toHaveLength(2);
    // Both clicks invert to cell (3,8); they are 20 iso px apart.
    expect(controller.selectEntityAtWorldPosition(3.5, 8.5, 0, 0, 1_000)).toBe(true);
    expect(controller.selectEntityAtWorldPosition(3.6, 8.6, 20, 0, 1_050)).toBe(true);
    expect(bridge.getSelectionState()).toMatchObject({ selectedCount: 1, selectedEntityIds: [pair[1]!.id] });
  });

  it('still reads two quick clicks at one place as a double-click', () => {
    const under: ProjectedEntityView[] = [];
    const { bridge, controller, villagers } = controlsFixture(() => under);
    const target = villagers.find((entity) => Math.floor(entity.x) === 13 && Math.floor(entity.y) === 7)!;
    under.push(target);
    expect(controller.selectEntityAtWorldPosition(target.x + 0.5, target.y + 0.5, 0, 0, 1_000)).toBe(true);
    expect(controller.selectEntityAtWorldPosition(target.x + 0.5, target.y + 0.5, 2, 1, 1_050)).toBe(true);
    expect(bridge.getSelectionState().selectedCount).toBeGreaterThan(1);
  });

  it('takes the villagers drawn on screen, and not one beyond the view\'s top edge inside its corners\' cell box', () => {
    const under: ProjectedEntityView[] = [];
    const { bridge, controller, villagers } = controlsFixture(() => under);
    const target = villagers.find((entity) => Math.floor(entity.x) === 13 && Math.floor(entity.y) === 7);
    under.push(target!);
    const offScreen = villagers.find((entity) => entity.x < 1 && entity.y < 1)!;
    expect(offScreen).toBeDefined();
    expect(controller.selectEntityAtWorldPosition(target!.x + 0.5, target!.y + 0.5, 0, 0, 1_000)).toBe(true);
    expect(controller.selectEntityAtWorldPosition(target!.x + 0.5, target!.y + 0.5, 0, 0, 1_050)).toBe(true);
    const selected = bridge.getSelectionState().selectedEntityIds;
    expect(selected).not.toContain(offScreen.id);
    expect([...selected].sort()).toEqual(villagers.filter((entity) => entity.id !== offScreen.id).map((entity) => entity.id).sort());
  });

  // Review round 0: "on screen" is the drawn body, not the box's circle at the
  // feet. A villager whose feet are 15 iso px below the bottom edge shows its
  // body, which reaches more than 20 px above its feet (selectionMembers.test.ts).
  it('takes a villager whose feet are below the bottom edge while its body is on screen', () => {
    const under: ProjectedEntityView[] = [];
    let view = VIEW;
    const bridge = createSimulationBridge('selection-controls-fixture');
    const displayed = bridge.getRenderState().entities;
    const controller = createVoxelSelectionController({
      isActive: () => true,
      getBridge: () => bridge,
      getDisplayedEntities: () => displayed,
      getVoxelHitEntities: () => under,
      getViewIsoBounds: () => view,
      getDrawnPolygons: stillPolygons(displayed),
    });
    const at = (x: number, y: number) => displayed.find((entity) => entity.entityType === 'villager' && Math.floor(entity.x) === x && Math.floor(entity.y) === y)!;
    const target = at(13, 7);
    const below = at(14, 7);
    const belowFeetY = (below.x + 0.5 + below.y + 0.5) * 16;
    view = { minX: -1000, minY: 0, maxX: 1000, maxY: belowFeetY - 15 };
    under.push(target);
    expect(controller.selectEntityAtWorldPosition(target.x + 0.5, target.y + 0.5, 0, 0, 1_000)).toBe(true);
    expect(controller.selectEntityAtWorldPosition(target.x + 0.5, target.y + 0.5, 0, 0, 1_050)).toBe(true);
    expect(bridge.getSelectionState().selectedEntityIds).toContain(below.id);
  });

  // Review round 1: the body is the one the renderer presented, in its pose,
  // facing and gait, not the recipe's still pose. Here the presented polygons
  // of one villager lie wholly outside the view while its still body is inside.
  it('reads the bodies the renderer presented, not the recipe\'s still pose', () => {
    const under: ProjectedEntityView[] = [];
    const bridge = createSimulationBridge('selection-controls-fixture');
    const displayed = bridge.getRenderState().entities;
    const at = (x: number, y: number) => displayed.find((entity) => entity.entityType === 'villager' && Math.floor(entity.x) === x && Math.floor(entity.y) === y)!;
    const target = at(13, 7);
    const presentedElsewhere = at(14, 7);
    const still = stillPolygons(displayed);
    const controller = createVoxelSelectionController({
      isActive: () => true,
      getBridge: () => bridge,
      getDisplayedEntities: () => displayed,
      getVoxelHitEntities: () => under,
      getViewIsoBounds: () => VIEW,
      getDrawnPolygons: (ids) => new Map([...still(ids)].map(([id, polygons]) => [
        id,
        id === presentedElsewhere.id
          ? polygons.map((polygon) => polygon.map((point) => ({ x: point.x, y: point.y + 2_000 })))
          : polygons,
      ])),
    });
    under.push(target);
    expect(controller.selectEntityAtWorldPosition(target.x + 0.5, target.y + 0.5, 0, 0, 1_000)).toBe(true);
    expect(controller.selectEntityAtWorldPosition(target.x + 0.5, target.y + 0.5, 0, 0, 1_050)).toBe(true);
    const selected = bridge.getSelectionState().selectedEntityIds;
    expect(selected).toContain(target.id);
    expect(selected).not.toContain(presentedElsewhere.id);
  });
});

function findEntity(
  entities: readonly ProjectedEntityView[],
  entityType: ProjectedEntityView['entityType'],
): ProjectedEntityView {
  const entity = entities.find((candidate) => candidate.entityType === entityType);
  if (!entity) throw new Error(`Missing ${entityType} fixture entity.`);
  return entity;
}
