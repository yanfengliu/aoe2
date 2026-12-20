import { expect, it } from 'vitest';
import { TIER_3_SLOTS } from '../../src/game/simulation/bridge/bridgeStateSerialize';
import { createReplayWorldOnly } from '../../src/game/simulation/replay/createReplayWorldOnly';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { worldStateOf } from './saveBlobTestUtils';
import { villagerIdsOf } from './postConstructionAutoGatherTestKit';

// A historical recording lacks the pending-human-input slot. It predates
// axe and knife strikes. Live play, including a loaded save, uses both.
it.each([['tree', 26], ['sheep', 24]] as const)(
  'retains the original first %s cycle in recordings without a human input slot', (kind, ticks) => {
    const seed = 'shared-gathering-' + kind + '-fixture';
    const game = createSimulationBridge(seed, { renderProjection: 'on-read' });
    const node = game.getEconomyState().resources.find(r => r.x === 14 && r.y === 16)!;
    expect(node.resourceType).toBe(kind);
    const worker = villagerIdsOf(game, 1)[0]!;
    game.selectEntityById(worker);
    expect(game.issueContextCommandAtEntity(node.id)).toBe(true);
    game.step(100);
    const save = game.saveGame();
    delete worldStateOf(save)[TIER_3_SLOTS.pendingHumanCommands];
    const world = createReplayWorldOnly(save.worldSnapshot, { seed });
    const job = () => world.getComponent(worker, 'gatherer')!;
    for (let i = 0; i < 150 && job().task === 'to-resource'; i++) world.step();
    for (let n = 1; n < ticks; n++) {
      expect(job().task).toBe('gathering');
      expect(job().carriedAmount).toBe(0);
      world.step();
    }
    expect(job().carriedAmount).toBe(1);
    const resource = world.getComponent(node.id, 'resource');
    expect(resource?.amount).toBe(node.amount - 1);
    expect(resource?.treeFall).toBeUndefined();
    expect(resource?.carcass).toBeUndefined();
    expect(resource?.strikeTick).toBeUndefined();
  },
);
