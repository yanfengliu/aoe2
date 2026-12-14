// @vitest-environment jsdom
import { expect, it } from 'vitest';

import { renderTributeButtons } from '../../src/ui/hud/selectionPanel/buttons';

it('aligns four tribute choices per recipient, without renumbering players', () => {
  const panel = document.createElement('div');
  const targets = [2, 4, 5, 6, 7, 8];
  panel.innerHTML = renderTributeButtons(targets, 0.2);
  const groups = panel.querySelectorAll('[role="group"]');
  expect(groups).toHaveLength(targets.length);
  groups.forEach((group, row) => {
    const player = targets[row];
    expect(group.getAttribute('aria-label')).toBe(`Player ${player}`);
    const buttons = group.querySelectorAll('button');
    expect(buttons).toHaveLength(4);
    for (const [index, resource] of ['food', 'wood', 'gold', 'stone'].entries()) {
      const button = buttons[index];
      expect(button.dataset.command).toBe(`tribute-${player}-${resource}`);
      expect(button.dataset.tooltip).toContain(`Send 100 ${resource} to Player ${player}`);
      expect(button.dataset.tooltip).toContain('costs 120');
      expect(button.getAttribute('aria-label')).toBe(`Send 100 ${resource} to Player ${player}`);
    }
  });
});
