import { BatchedMesh, DataTexture, Matrix4, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { TPS } from '../../src/game/simulation/prototypeScenario';
import type { ProjectedEntityView, ProjectedFrameView, ProjectedUnitDeathView } from '../../src/game/simulation/types';
import { WorldModels } from '../../src/rendering/foundry/WorldModels';
import { createAoeVoxelPresentationCoordinator } from '../../src/rendering/voxel/AoeVoxelPresentationCoordinator';
import { AoeVoxelAdapter } from '../../src/rendering/voxel/aoeVoxelAdapter';
import { createAoeVoxelOverlayParts, EMPTY_VOXEL_OVERLAYS } from '../../src/rendering/voxel/aoeVoxelOverlayParts';
import { selectOwnedUnitDirect } from '../simulation/createSimulationBridge.helpers';

const tick = 49;
const ms = 1000 / TPS;
const soldier: ProjectedEntityView = {
  id: 17, generation: 3, kind: 'unit', layer: 'unit', entityType: 'militia', owner: 2,
  x: 15.5, y: 17, tint: 0xca311a, size: .72, footprintWidth: 1, footprintHeight: 1,
  currentHp: 4, maxHp: 40, selected: false, isMemory: false, visualVariant: 'default',
};
const hit: ProjectedUnitDeathView = {
  id: soldier.id, generation: soldier.generation, tick, owner: 2, unitType: 'militia',
  x: soldier.x, y: soldier.y, tint: soldier.tint, size: soldier.size, witnessedBy: [1],
};
const frame = (time: number, deaths: ProjectedUnitDeathView[] = [hit]): ProjectedFrameView => ({
  tick: Math.floor(time), seed: 'unit loss', playerId: 1, mapWidth: 60, mapHeight: 36,
  visibleCells: [], exploredCells: [], projectiles: [], recentUnitDeaths: deaths,
});

function battlefield() {
  const adapter = new AoeVoxelAdapter({ models: true });
  const scene = new Scene();
  const models = new WorldModels(scene);
  const actors = scene.getObjectByName('Foundry actors') as BatchedMesh;
  const vehicles = scene.getObjectByName('Foundry rigid units') as BatchedMesh;
  const matrix = (slot = 0, batch = actors) => batch.getMatrixAt(slot, new Matrix4());
  // These are the joint rows the colour and depth passes will read.
  function skin() {
    const depth = actors.customDepthMaterial!;
    const shader = { uniforms: {}, vertexShader: '' } as Parameters<typeof depth.onBeforeCompile>[0];
    depth.onBeforeCompile(shader, null as never);
    const image = (shader.uniforms.poseRows.value as DataTexture).image;
    return (image.data as Float32Array).slice(0, image.width * 4 * models.stats().actors);
  }
  function draw(time: number, entities: readonly ProjectedEntityView[] = [], view = frame(time)) {
    adapter.createSnapshot(entities, time * ms, { ...EMPTY_VOXEL_OVERLAYS, frame: view });
    models.update(adapter.modelFrame());
    return models.stats();
  }
  return { draw, models, adapter, matrix, skin, vehicles };
}

describe('witnessed unit losses', () => {
  it('starts the Heresy fall on the first observable death tick at the last visible sub-cell position', () => {
    const bridge = createSimulationBridge('monk-convert-heresy-fixture');
    const unit = bridge.getEconomyState().units.find(u => u.owner === 2 && u.unitType === 'militia')!;
    expect([unit.x, unit.y]).toEqual([15, 17]);
    expect(selectOwnedUnitDirect(bridge, 1, 'monk')).toBe(true);
    expect(bridge.issueContextCommandAtEntity(unit.id)).toBe(true);
    const view = () => bridge.getRenderState().entities.find(e => e.id === unit.id);
    const initial = view()!;
    let last = initial;
    for (let i = 0; i < 100; i++) {
      bridge.step(ms);
      const next = view();
      if (!next) break;
      last = next;
    }
    const after = bridge.getRenderState().frame!;
    const death = after.recentUnitDeaths.find(d => d.id === unit.id)!;
    expect([last.x, last.y]).toEqual([initial.x, initial.y]);
    expect(death).toMatchObject({ tick: after.tick, generation: last.generation, x: last.x, y: last.y });
    const { draw, matrix, models } = battlefield();
    try {
      draw(after.tick - 1, [last], { ...after, tick: after.tick - 1, recentUnitDeaths: [] });
      const live = matrix();
      expect(draw(after.tick, [], after).falls).toBe(1);
      expect(matrix()).toEqual(live);
    } finally {
      models.dispose();
    }
  });

  it('uses the same feet and facing for a fresh view, including a long jump to the impact tick', () => {
    const { draw, matrix, models, adapter } = battlefield();
    try {
      draw(tick - 20, [{ ...soldier, x: 15 }], frame(tick - 20, []));
      expect(draw(tick)).toMatchObject({ actors: 1, falls: 1, markers: 0 });
      const at = matrix();
      expect(new Vector3().setFromMatrixPosition(at).toArray()).toEqual([16, 0, 17.5]);
      adapter.resetForBridgeSwap();
      draw(tick);
      expect(matrix()).toEqual(at);
      adapter.resetForBridgeSwap();
      draw(tick - 1, [soldier], frame(tick - 1, []));
      expect(matrix()).toEqual(at);
    } finally {
      models.dispose();
    }
  });

  it.each(['militia', 'scout', 'trade-cart', 'galley'] as const)(
    'keeps the displayed stance and all moving parts of a %s on impact', unitType => {
      const { draw, matrix, skin, models, vehicles, adapter } = battlefield();
      const live = { ...soldier, entityType: unitType, x: 15.28, y: 16.88 };
      const death = { ...hit, unitType };
      const bodies = () => Array.from({ length: models.stats().actors }, (_, i) => matrix(i));
      const vehicleParts = () => unitType === 'trade-cart' || unitType === 'galley'
        ? [matrix(0, vehicles), matrix(1, vehicles), matrix(2, vehicles)] : [];
      try {
        draw(tick - 2, [{ ...live, x: 15 }], frame(tick - 2, []));
        draw(tick - .2, [live], frame(tick - .2, []));
        const before = bodies(), parts = vehicleParts(), pose = skin();
        expect(adapter.modelFrame()!.entities[0].animationState!.locomotionWeight).toBeGreaterThan(.5);
        expect(draw(tick, [], frame(tick, [death])).falls).toBe(1);
        expect(bodies()).toEqual(before);
        expect(vehicleParts()).toEqual(parts);
        expect(skin()).toEqual(pose);
        expect(adapter.latestHitState()!.entities).toEqual([]);
        const at = () => (bodies()[0] ?? vehicleParts()[0]);
        const start = at();
        draw(tick + 2.31, [], frame(tick + 2.31, [{ ...death }]));
        const tipped = at();
        expect(tipped.determinant()).toBeCloseTo(start.determinant(), 5);
        expect(tipped.elements[5]).toBeLessThan(start.elements[5]);
        draw(tick + 2.46, [], frame(tick + 2.46, [death]));
        expect(at().elements[5]).toBeLessThan(tipped.elements[5]);
        expect(draw(tick + 2.46, [], frame(tick + 2.46, [death])).matrixWrites).toBe(0);
      } finally {
        models.dispose();
      }
    },
  );

  it('carries an attack through the handoff and lets the arms relax, with no weapon or target', () => {
    const { draw, matrix, skin, models, adapter } = battlefield();
    const attackAnimation = { tick: tick - 1, sourceX: 15.5, sourceY: 17, targetX: 16.5, targetY: 17 };
    try {
      draw(tick - .6, [{ ...soldier, attackAnimation }], frame(tick - .6, []));
      const before = matrix(), striking = skin();
      expect(before.elements[12]).toBeGreaterThan(16.05);
      expect(draw(tick)).toMatchObject({ actors: 1, scenery: 0, markers: 0, falls: 1 });
      expect(matrix()).toEqual(before);
      expect(skin()).toEqual(striking);
      expect(adapter.latestHitState()!.entities).toEqual([]);
      draw(tick + 4);
      expect(skin()).not.toEqual(striking);
      expect(draw(tick + 5, [], frame(tick + 5, [])).actors).toBe(0);
    } finally {
      models.dispose();
    }
  });

  it('holds a worker at the last displayed place when the projection and its mining stance differ', () => {
    const { draw, matrix, skin, models } = battlefield();
    const worker = { ...soldier, entityType: 'villager' as const, x: 15.17, activeVerb: 'mining' as const };
    try {
      expect(draw(tick - .25, [worker], frame(tick - 1, [])).scenery).toBeGreaterThan(0);
      const before = matrix(), striking = skin();
      const death = { ...hit, unitType: 'villager' as const };
      expect(draw(tick, [], frame(tick, [death])).scenery).toBe(0);
      expect(matrix()).toEqual(before);
      expect(skin()).toEqual(striking);
      // The grip has to fade with the fall, including the first frame
      // after contact when the pick has already disappeared.
      draw(tick + .1, [], frame(tick + .1, [{ ...death }]));
      const next = skin();
      expect(Math.max(...next.map((v, i) => Math.abs(v - striking[i]!)))).toBeLessThan(.04);
      draw(tick + 3.5, [], frame(tick + 3.5, [{ ...death }]));
      expect(matrix().elements[12]).toEqual(before.elements[12]);
      expect(skin()).not.toEqual(striking);
    } finally {
      models.dispose();
    }
  });

  it('draws a standalone accepted frame even without an extra sample clock', () => {
    const { adapter, matrix, models } = battlefield();
    try {
      adapter.createSnapshot([], undefined, { ...EMPTY_VOXEL_OVERLAYS, frame: frame(tick + 3) });
      models.update(adapter.modelFrame());
      expect(models.stats().falls).toBe(1);
      const at = matrix();
      expect(at.elements[12]).toBe(16);
      adapter.createSnapshot([], (tick + 3) * ms, { ...EMPTY_VOXEL_OVERLAYS, frame: frame(tick + 3) });
      models.update(adapter.modelFrame());
      expect(matrix()).toEqual(at);
    } finally {
      models.dispose();
    }
  });

  it('cannot inherit another viewer, generation, teleport, or a unit that was absent before death', () => {
    const { draw, matrix, models, adapter } = battlefield();
    try {
      for (const invalid of ['viewer', 'generation', 'teleport', 'absent', 'swap', 'rewind']) {
        adapter.resetForBridgeSwap();
        const time = invalid === 'rewind' ? tick + 1 : tick - 1;
        draw(time, [{
          ...soldier, x: invalid === 'teleport' ? 6 : 15.25,
          generation: invalid === 'generation' ? 2 : soldier.generation,
        }], { ...frame(time, []), playerId: invalid === 'viewer' ? 2 : 1 });
        if (invalid === 'absent') expect(draw(time + .7, [], frame(time, [])).falls).toBe(0);
        if (invalid === 'swap') adapter.resetForBridgeSwap();
        draw(tick);
        expect(matrix().elements[12], invalid).toBe(16);
      }
    } finally {
      models.dispose();
    }
  });

  it('settles after the last live tick while a pause, rollback and forced draw keep their own clocks', () => {
    const { adapter, matrix, models } = battlefield();
    const last = frame(tick);
    const pictures: Array<Matrix4 | null> = [];
    const presentation = createAoeVoxelPresentationCoordinator({
      getBridge: () => ({ getRenderState: () => ({ entities: [], tick, frame: last }), getRenderInterpolationAlpha: () => .2 }),
      isActive: () => true, centerCameraOnWorldPosition: () => undefined,
      getPlacementPreviewState: () => null, getSelectionBoxState: () => null,
      present: (views, time, overlays) => {
        expect(time).toBeCloseTo((tick + .2) * ms);
        expect(overlays.projectileAlpha).toBe(.2);
        expect(overlays.frame?.tick).toBe(tick);
        adapter.createSnapshot(views, time, overlays);
        models.update(adapter.modelFrame());
        pictures.push(models.stats().falls ? matrix() : null);
      },
    });
    try {
      presentation.syncFromBridge();
      presentation.syncFromBridge(false, 275);
      expect(pictures).toHaveLength(2);
      expect(pictures[1]!.elements[5]).toBeLessThan(pictures[0]!.elements[5]);
      presentation.syncFromBridge(); // paused
      expect(pictures).toHaveLength(2);
      const restore = presentation.resetForBridgeSwap();
      presentation.syncFromBridge(true);
      expect(pictures.at(-1)).toEqual(pictures[0]);
      restore();
      presentation.syncFromBridge(true);
      expect(pictures.at(-1)).toEqual(pictures[1]);
      presentation.syncFromBridge(false, 750);
      expect(pictures.at(-1)).toBeNull();
      const ended = pictures.length;
      presentation.syncFromBridge(false, 20);
      expect(pictures).toHaveLength(ended);
      presentation.syncFromBridge(true);
      expect(pictures.at(-1)).toBeNull();
      expect(last).toEqual(frame(tick));
    } finally {
      models.dispose();
    }
  });

  it('settles simultaneous building and unit losses independently, then resets on a seek', () => {
    const building: ProjectedEntityView = {
      ...soldier, id: 7, entityType: 'house', kind: 'building', layer: 'building', visualVariant: 'complete',
    };
    let time = tick;
    const pictures: number[][] = [];
    const presentation = createAoeVoxelPresentationCoordinator({
      getBridge: () => ({
        getRenderState: () => ({
          entities: [], tick: time,
          frame: { ...frame(time, [{ ...hit, tick: time - 3 }]), recentBuildingLosses: [{ tick: time, building }] },
        }),
        getRenderInterpolationAlpha: () => 0,
      }),
      isActive: () => true, centerCameraOnWorldPosition: () => undefined,
      getPlacementPreviewState: () => null, getSelectionBoxState: () => null,
      present: (_views, _time, { frame: f }) => {
        pictures.push([f!.recentUnitDeaths.length, f!.recentBuildingLosses!.length]);
      },
    });
    presentation.syncFromBridge();
    presentation.syncFromBridge(false, 700);
    presentation.syncFromBridge(false, 1100);
    presentation.syncFromBridge(false, 80);
    time -= 15;
    presentation.syncFromBridge();
    expect(pictures).toEqual([[1, 1], [0, 1], [0, 0], [1, 1]]);
  });

  it('keeps the standalone body at the same sub-cell root and samples the visible fraction of the tick', () => {
    const tunic = (alpha: number, time = tick) => createAoeVoxelOverlayParts([], {
      ...EMPTY_VOXEL_OVERLAYS, frame: frame(time), projectileAlpha: alpha,
    }).find(p => p.key.endsWith('infantry-tunic'));
    const start = tunic(0)!;
    expect([start.centerX, start.centerZ]).toEqual([16, 17.5]);
    expect(tunic(.8)!.centerY).toBeLessThan(tunic(.3)!.centerY);
    expect(tunic(0, tick - 1)).toBeUndefined();
    expect(tunic(0, tick + 10)).toBeUndefined();
  });
});
