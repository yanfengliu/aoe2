// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';

import type {
  EconomyState,
  PlayerResources,
  SelectionState,
} from '../../src/game/simulation/types';
import {
  createSelectionPanel,
  renderBuildButtons,
} from '../../src/ui/hud/selectionPanel';

const POOR_RESOURCES: PlayerResources = { food: 200, wood: 174, gold: 100, stone: 200 };
const READY_RESOURCES: PlayerResources = { food: 200, wood: 175, gold: 100, stone: 200 };
// The simulation prices every drawn command (SelectionState.commandCosts); the
// panel quotes those figures and prices nothing itself.
const BUILD_PRICES: Record<string, Partial<PlayerResources>> = { house: { wood: 25 }, barracks: { wood: 175 } };
const priceOf = (buildingType: string): Partial<PlayerResources> | undefined => BUILD_PRICES[buildingType];

function villagerSelection(overrides: Partial<SelectionState> = {}): SelectionState {
  return {
    selectedEntityId: 1,
    selectedEntityIds: [1],
    selectedCount: 1,
    selectedKind: 'unit',
    selectedEntityType: 'villager',
    selectedEntityTypes: ['villager'],
    owner: 1,
    health: { current: 25, max: 25 },
    attack: 3,
    armor: 0,
    pierceArmor: 0,
    faction: 'Player',
    civ: 'Britons',
    inventory: 'Empty',
    activity: { verb: 'idle', target: null },
    activityBreakdown: null,
    x: 10,
    y: 10,
    tileX: 10,
    tileY: 10,
    tileEntityIndex: 0,
    tileEntityCount: 1,
    resourceAmount: null,
    resourceMaxAmount: null,
    actionOptions: [],
    stanceOptions: [],
    formationOptions: [],
    formation: null,
    stance: null,
    buildOptions: ['house', 'barracks'],
    marketOptions: [],
    trainOptions: [],
    visibleResearchOptions: [],
    researchOptions: [],
    unavailableCommands: [],
    commandCosts: [
      { kind: 'build', id: 'house', cost: { wood: 25 } },
      { kind: 'build', id: 'barracks', cost: { wood: 175 } },
    ],
    queue: [],
    placementMode: null,
    ...overrides,
  };
}

function economyState(resources: PlayerResources): EconomyState {
  return {
    ages: { 1: 'dark-age' },
    playerResources: { 1: resources },
    population: { 1: { current: 1, cap: 5, rawSupply: 5 } },
    villagers: [],
    resources: [],
    units: [{
      id: 1,
      owner: 1,
      unitType: 'villager',
      x: 10,
      y: 10,
      reloadTicks: 20,
      task: 'moving',
      attackDamage: 3,
      attackRange: 1,
      armor: 0,
    }],
    buildings: [],
  };
}

describe('villager build palette', () => {
  it('shows visible costs, live readiness, and the active placement without hiding labels', () => {
    const host = document.createElement('div');
    host.innerHTML = renderBuildButtons(
      ['house', 'barracks'],
      POOR_RESOURCES,
      'house',
      priceOf,
    );

    const house = host.querySelector<HTMLButtonElement>('[data-command="build-house"]')!;
    const barracks = host.querySelector<HTMLButtonElement>('[data-command="build-barracks"]')!;
    expect(house.textContent).toContain('Build House');
    expect(house.querySelector('[data-build-cost-resource="wood"]')?.textContent).toContain('25');
    expect(house.dataset.commandAffordable).toBe('true');
    expect(house.getAttribute('aria-pressed')).toBe('true');
    expect(house.textContent).toContain('Ready');

    expect(barracks.textContent).toContain('Build Barracks');
    expect(barracks.querySelector('[data-build-cost-resource="wood"]')?.textContent).toContain('175');
    expect(barracks.dataset.commandAffordable).toBe('false');
    expect(barracks.textContent).toContain('Short');
    expect(barracks.disabled).toBe(false);
    expect(barracks.getAttribute('aria-label')).toMatch(/175 wood.*short/i);
  });

  it('groups build commands semantically and refreshes affordability for unchanged selection state', () => {
    const host = document.createElement('div');
    document.body.append(host);
    let economy = economyState(POOR_RESOURCES);
    const beginBuildingPlacement = vi.fn(() => true);
    const deliver = vi.fn(() => true);
    const shelter = vi.fn(() => true);
    const panel = createSelectionPanel(host, {
      getEconomyState: () => economy,
      gatherPoint: { active: () => false, press: vi.fn() },
      unitOrders: { active: () => null, press: vi.fn() },
      issueDropRelic: vi.fn(() => true),
      issueSeekShelter: shelter,
      issueDropOffResources: deliver,
      issueAction: vi.fn(() => true),
    setSelectionStance: vi.fn(() => true),
    setSelectionFormation: vi.fn(() => true),
      queueTrainUnit: vi.fn(() => true),
      queueResearch: vi.fn(() => true),
      issueMarketAction: vi.fn(() => true),
    sendTribute: vi.fn(() => true),
    getTributeTargets: vi.fn(() => ({ owners: [2], feeRate: 0.3 })),
      beginBuildingPlacement,
      cancelBuildingPlacement: vi.fn(() => true),
      getEntityHealth: vi.fn(() => null),
      getPopulation: vi.fn(() => null),
      keepSelected: vi.fn(),
    });
    const selection = villagerSelection();

    const deposit = () => host.querySelector<HTMLButtonElement>('[data-command="drop-off"]')!;
    panel.update({ ...selection, dropOff: 'empty' }, POOR_RESOURCES);
    const seek = () => host.querySelector<HTMLButtonElement>('[data-command="seek-shelter"]')!;
    expect(seek().getAttribute('aria-label')).toBe('Seek Shelter');
    expect(seek().getAttribute('aria-keyshortcuts')).toBe('F');
    expect(seek().textContent?.trim()).toBe('');
    expect(seek().querySelector('svg')).not.toBeNull();
    seek().click();
    expect(shelter).toHaveBeenCalledOnce();
    expect(deposit().disabled).toBe(true);
    deposit().click();
    expect(deliver).not.toHaveBeenCalled();
    panel.update({ ...selection, dropOff: 'loaded' }, POOR_RESOURCES);
    expect(deposit().disabled).toBe(false);
    expect(deposit().querySelector('svg')).not.toBeNull();
    expect(deposit().textContent?.trim()).toBe('');
    expect(deposit().getAttribute('aria-label')).toBe('Drop Off Resources');
    expect(deposit().getAttribute('aria-keyshortcuts')).toBe('A');
    deposit().click();
    expect(deliver).toHaveBeenCalledTimes(1);
    panel.update(selection, POOR_RESOURCES);
    expect(deposit()).toBeNull();
    const group = host.querySelector<HTMLElement>('[data-command-group="build"]')!;
    expect(group).not.toBeNull();
    expect(group.getAttribute('aria-labelledby')).toBeTruthy();
    expect(group.textContent).toContain('Build');
    // DE's two build pages: the palette opens on Economic, so the Barracks is
    // one tab away rather than on screen (spec §14.1). The count describes the
    // page that is showing.
    expect(group.dataset.buildPage).toBe('economic');
    expect(group.dataset.commandGroupCount).toBe('1');
    expect(host.querySelector('[data-command="build-house"]')).not.toBeNull();
    expect(host.querySelector('[data-command="build-barracks"]')).toBeNull();
    expect(host.querySelector('[data-command-group="train"]')).toBeNull();

    host.querySelector<HTMLButtonElement>('button[data-build-page="military"]')!.click();
    const militaryGroup = host.querySelector<HTMLElement>('[data-command-group="build"]')!;
    expect(militaryGroup.dataset.buildPage).toBe('military');
    expect(seek().hasAttribute('aria-keyshortcuts')).toBe(false);
    expect(host.querySelector('[data-command="build-house"]')).toBeNull();

    expect(panel.buildShortcuts.isOpen()).toBe(true);
    panel.buildShortcuts.dismiss();
    expect(panel.buildShortcuts.isOpen()).toBe(false);
    expect(seek().getAttribute('aria-keyshortcuts')).toBe('F');
    expect(host.querySelector('[data-command="build-barracks"]')?.getAttribute('data-key')).toBe('W Q');
    host.querySelector<HTMLButtonElement>('button[data-build-page="military"]')!.click();
    const before = host.querySelector<HTMLButtonElement>('[data-command="build-barracks"]')!;
    expect(before.dataset.key).toBe('Q');
    expect(before.getAttribute('aria-keyshortcuts')).toBe('Q');
    expect(host.querySelector('button[data-build-page="economic"]')?.hasAttribute('data-key')).toBe(false);
    expect(before.dataset.commandAffordable).toBe('false');
    before.focus();
    before.click();
    expect(beginBuildingPlacement).toHaveBeenCalledExactlyOnceWith('barracks');

    economy = economyState(READY_RESOURCES);
    panel.update(selection, READY_RESOURCES);
    const after = host.querySelector<HTMLButtonElement>('[data-command="build-barracks"]')!;
    expect(after.dataset.commandAffordable).toBe('true');
    // The visible page stays in place but choosing a building returns the keys to the worker.
    expect(after.dataset.key).toBe('W Q');
    expect(seek().getAttribute('aria-keyshortcuts')).toBe('F');
    expect(after.textContent).toContain('Ready');
    expect(document.activeElement).toBe(after);

    const surplusResources = { ...READY_RESOURCES, wood: 176 };
    economy = economyState(surplusResources);
    panel.update(selection, surplusResources);
    expect(host.querySelector('[data-command="build-barracks"]')).toBe(after);
    expect(document.activeElement).toBe(after);
    host.querySelector<HTMLButtonElement>('button[data-build-page="military"]')!.click();
    expect(seek().hasAttribute('aria-keyshortcuts')).toBe(false);
  });

  // Placement mode is announced inside the Build group's heading. Rendered as
  // a sibling of the command deck it took its width out of the build palette,
  // the only section of the bar that shrinks (defect register, 2026-09-02);
  // the browser suite measures the pixels, this pins the structure.
  it('announces placement inside the build group instead of adding a section to the bar', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const panel = createSelectionPanel(host, {
      getEconomyState: () => economyState(READY_RESOURCES),
      gatherPoint: { active: () => false, press: vi.fn() },
      unitOrders: { active: () => null, press: vi.fn() },
      issueDropRelic: vi.fn(() => true),
      issueSeekShelter: vi.fn(() => true),
      issueDropOffResources: vi.fn(() => true),
      issueAction: vi.fn(() => true),
      setSelectionStance: vi.fn(() => true),
      setSelectionFormation: vi.fn(() => true),
      queueTrainUnit: vi.fn(() => true),
      queueResearch: vi.fn(() => true),
      issueMarketAction: vi.fn(() => true),
      sendTribute: vi.fn(() => true),
      getTributeTargets: vi.fn(() => ({ owners: [], feeRate: 0 })),
      beginBuildingPlacement: vi.fn(() => true),
      cancelBuildingPlacement: vi.fn(() => true),
      getEntityHealth: vi.fn(() => null),
      getPopulation: vi.fn(() => null),
      keepSelected: vi.fn(),
    });

    panel.update(villagerSelection({ placementMode: 'house' }), READY_RESOURCES);
    expect(host.querySelector('[data-command="seek-shelter"]')).toBeNull();

    const status = host.querySelector<HTMLElement>('[data-placement-mode]')!;
    expect(status.textContent).toBe('Placing: House');
    const heading = status.closest('.hud-command-group__heading');
    expect(heading, 'the status lives in a group heading').not.toBeNull();
    expect(heading!.closest('[data-command-group]')?.getAttribute('data-command-group')).toBe('build');
    expect(heading!.querySelector('.hud-placement-status__hint')?.textContent).toBe('Choose a clear map tile');
    expect(heading!.querySelector('.hud-command-group__title')?.textContent).toBe('Build');
    expect(
      [...host.children].some((child) => child.matches('.hud-placement-status')),
      'no placement status as a direct child of the panel',
    ).toBe(false);
    expect(host.querySelector('[data-command="build-house"]')?.getAttribute('aria-pressed')).toBe('true');

    panel.update(villagerSelection(), READY_RESOURCES);
    expect(host.querySelector('[data-placement-mode]')).toBeNull();
  });
});
