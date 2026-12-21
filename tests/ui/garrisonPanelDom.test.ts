// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { SelectionState } from '../../src/game/simulation/types';
import { createGarrisonPanel } from '../../src/ui/hud/selectionPanel/garrisonPanel';

function stand() {
  const bottom = document.createElement('div');
  const panel = document.createElement('div');
  bottom.append(panel);
  const release = vi.fn();
  const health = vi.fn(() => ({ currentHp: 12, maxHp: 25 }));
  const roster = createGarrisonPanel(panel, health, release);
  const ref = (id: number) => ({ id, generation: 1 });
  const contents: NonNullable<SelectionState['garrison']> = {
    owner: 1, building: ref(10), capacity: 15,
    occupants: [
      { ref: ref(1), type: 'villager' }, { ref: ref(2), type: 'archer' },
      { ref: ref(3), type: 'villager' }, { ref: ref(4), type: 'militia' },
    ],
  };
  roster.update(contents);
  const icon = () => bottom.querySelector<HTMLButtonElement>('[data-selection-member="1"]')!;
  return { bottom, icon, health, contents, roster, release, ref };
}

describe('Garrisoned unit icons', () => {
  it.each([
    { ctrlKey: false, shiftKey: false, ids: [1] },
    { ctrlKey: false, shiftKey: true, ids: [1, 3] },
    { ctrlKey: true, shiftKey: false, ids: [2, 3, 4] },
    { ctrlKey: true, shiftKey: true, ids: [2, 4] },
  ])('releases $ids with Ctrl=$ctrlKey Shift=$shiftKey', ({ ctrlKey, shiftKey, ids }) => {
    const { icon, roster, release, ref, bottom } = stand();
    try {
      expect(icon().dataset.tooltip).toContain('Ctrl+Shift');
      expect(icon().textContent?.trim()).toBe('');
      icon().dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey, shiftKey }));
      expect(release).toHaveBeenCalledExactlyOnceWith({
        building: ref(10), anchor: ref(1), owner: 1, units: ids.map(ref),
      });
    } finally {
      roster.destroy();
    }
    expect(bottom.querySelector('[data-selection-member]')).toBeNull();
  });

  it('keeps the remaining portraits in order when the first Villager goes out', () => {
    const { roster, bottom, contents } = stand();
    try {
      const order = () => [...bottom.querySelectorAll<HTMLElement>('[data-selection-member]')].map(b => b.dataset.selectionMember);
      expect(order()).toEqual(['1', '3', '2', '4']);
      roster.update({ ...contents, occupants: contents.occupants.slice(1) });
      expect(order()).toEqual(['3', '2', '4']);
    } finally {
      roster.destroy();
    }
  });

  it('updates hit points without losing the click, ignores stale icons and empty matches', () => {
    const { icon, health, contents, roster, release } = stand();
    try {
      const first = icon();
      health.mockReturnValue({ currentHp: 21, maxHp: 25 });
      roster.update(contents);
      expect(icon()).toBe(first);
      expect(first.querySelector('[data-selection-member-hp]')?.getAttribute('data-selection-member-hp')).toBe('21/25');
      expect(first.getAttribute('aria-label')).toContain('Ungarrison Villager, 21');
      roster.update({ ...contents, occupants: [contents.occupants[0]!] });
      first.click();
      icon().dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));
      expect(release).not.toHaveBeenCalled();
      roster.update(undefined);
      expect(icon()).toBeNull();
    } finally {
      roster.destroy();
    }
  });
});
