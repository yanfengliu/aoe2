// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';

import { MAX_PLAYERS } from '../../src/game/simulation/playerColors';
import { architectureStyleFor } from '../../src/game/simulation/architectureStyles';
import type { BuildingType, ProjectedEntityView, RenderState, SelectionState } from '../../src/game/simulation/types';
import { modelFor } from '../../src/rendering/foundry/modelSelection';
import { facadeColumns, facadeRows, facadeTypes } from '../../src/ui/hud/icons/facadeTypes';
import { portrait } from '../../src/ui/hud/icons/portrait';
import { createPortraitPainter } from '../../src/ui/hud/selectionPanel/portraitOwner';

function building(type: BuildingType, civ: string): ProjectedEntityView {
  return {
    id: 9, generation: 0, entityType: type, kind: 'building', layer: 'building', x: 3, y: 2, owner: 1,
    footprintWidth: 2, footprintHeight: 2, size: 1, tint: 0x2020ff, architecture: architectureStyleFor(civ),
    visualVariant: 'complete', selected: true, currentHp: 50, maxHp: 50, isMemory: false,
  };
}

function selected(type: BuildingType) {
  const host = document.createElement('div');
  host.innerHTML = '<div class="hud-selection-unit-chip">' + portrait(type) + '</div>';
  const face = host.querySelector<HTMLElement>('[data-portrait]')!;
  const selection = { selectedEntityIds: [9], selectedEntityType: type } as SelectionState;
  let view: RenderState;
  const draw = createPortraitPainter(host, () => view);
  const paint = (...entities: ProjectedEntityView[]) => {
    view = { entities } as RenderState;
    draw(selection);
  };
  return { face, paint };
}

describe('the building shown on a selection', () => {
  it('covers every regional model and lot with one tile, retaining the command type', () => {
    const seen = new Map<string, string>();
    for (const type of ['town-center', 'house', 'monastery', 'castle', 'wonder'] as const) {
      const { face, paint } = selected(type);
      for (const civ of ['Britons', 'Teutons', 'Turks', 'Japanese', 'Italians', 'Mayans']) {
        const view = building(type, civ);
        for (let x = 0; x < (type === 'house' ? 48 : 1); x++) {
          view.x = x;
          paint(view);
          expect(face.dataset.portrait).toBe(type);
          if (civ === 'Britons' && type !== 'house') {
            expect(face.dataset.facade).toBeUndefined();
            continue;
          }
          const model = modelFor(view)!;
          expect(face.dataset.facade).toBe(model);
          seen.set(model, face.style.getPropertyValue('--facade-position'));
        }
      }
    }
    expect([...seen.keys()].sort()).toEqual([...facadeTypes].sort());
    expect(new Set(seen.values()).size).toBe(seen.size);
    expect(facadeRows).toBe(Math.ceil(seen.size / facadeColumns));
  });

  it('restores the base icon without leaking a hidden selection or its team', () => {
    const { face, paint } = selected('town-center');
    const view = building('town-center', 'Chinese');
    paint(view);
    const position = () => face.style.getPropertyValue('--facade-position');
    const base = position();
    const positions = new Set([base]);
    for (let owner = 2; owner <= MAX_PLAYERS; owner++) {
      paint({ ...view, owner });
      expect(position().split(', ')[1]).toBe(base);
      positions.add(position());
    }
    expect(positions.size).toBe(MAX_PLAYERS);
    for (const hidden of [[], [{ ...view, isMemory: true }]]) {
      paint(...hidden);
      expect(face.dataset.facade).toBeUndefined();
      expect(position()).toBe('');
      expect(face.parentElement?.dataset.portraitOwner).toBe('unknown');
      paint(view);
      expect(position()).toBe(base);
    }
  });
});
