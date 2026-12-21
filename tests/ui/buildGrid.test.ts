// @vitest-environment jsdom
// The hotkey rows run Q W E R T, A S D F G, Z X C V B. Hidden buildings
// leave inert spaces, so learning a key also teaches the mouse position.
import { expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { selectOwnedUnitDirect } from '../simulation/createSimulationBridge.helpers';
import { mountSelectionPanel } from './shownPrice.helpers';

function readPages(seed: string, ship = false) {
  const game = createSimulationBridge(seed);
  expect(selectOwnedUnitDirect(game, 1, ship ? 'fishing-ship' : 'villager')).toBe(true);
  const panel = mountSelectionPanel(game);
  const grid = () => {
    panel.refresh();
    const cells = panel.host.querySelectorAll<HTMLElement>('.hud-build-menu > *');
    return Array.from(cells, cell => {
      if (cell.dataset.command) return cell.dataset.command.slice('build-'.length);
      expect(cell.getAttribute('aria-hidden')).toBe('true');
      expect(cell.matches('button,[tabindex],[data-tooltip]')).toBe(false);
      return null;
    });
  };
  try {
    const economic = grid();
    panel.host.querySelector<HTMLButtonElement>('[data-build-page="military"]')!.click();
    return { economic, military: grid() };
  } finally {
    panel.destroy();
  }
}

it('the Dark Age palisade, gate and Outpost stay under S, X and A', () => {
  const { economic, military } = readPages('aoe2-prototype');
  expect(military).toEqual([
    'barracks', null, null, null, null,
    'outpost', 'palisade-wall', null, null, null,
    null, 'palisade-gate', null, null, null,
  ]);
  expect(economic.slice(0, 6)).toEqual(['house', 'mill', 'mining-camp', 'lumber-camp', 'dock', 'farm']);
  expect(economic).toHaveLength(military.length);
});

it('a missing Siege Workshop or Market leaves a gap before the next building', () => {
  const { economic, military } = readPages('castle-town-center-fixture');
  expect(economic.slice(6, 11)).toEqual(['blacksmith', null, 'monastery', 'university', 'town-center']);
  expect(military).toEqual([
    'barracks', null, null, null, null,
    'outpost', 'palisade-wall', 'stone-wall', 'watch-tower', null,
    'stone-gate', 'palisade-gate', 'castle', null, null,
  ]);
});

it('the fully unlocked pages have the same keys and only three rows', () => {
  const { economic, military } = readPages('builder-cap-fixture');
  expect(economic).toHaveLength(15);
  expect(economic.slice(6, 12)).toEqual(['blacksmith', 'market', 'monastery', 'university', 'town-center', 'wonder']);
  expect(military).toEqual([
    'barracks', 'archery-range', 'stable', 'siege-workshop', null,
    'outpost', 'palisade-wall', 'stone-wall', 'watch-tower', null,
    'stone-gate', 'palisade-gate', 'castle', null, null,
  ]);
});

it('the Fishing Ship keeps its single Fish Trap command', () => {
  expect(readPages('fish-trap-fixture', true).economic).toEqual(['fish-trap']);
});
