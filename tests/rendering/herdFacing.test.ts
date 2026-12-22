import type { ProjectedEntityView } from '../../src/game/simulation/types';
import { ModelContext, resourceFit } from '../../src/rendering/foundry/modelShape';
import { expect, it } from 'vitest';

const animal = (id: number, x: number): ProjectedEntityView => ({
  id, x, y: 5, generation: 1, layer: 'resource', kind: 'resource', entityType: 'boar', owner: null,
  size: 1, elevation: 0, footprintWidth: 1, footprintHeight: 1, selected: false,
  currentHp: null, maxHp: null, tint: 0xfafafa, isMemory: false, visualVariant: 'default',
});

it('keeps neighbouring herd members distinct on spawn and after rewinding the scene', () => {
  const context = new ModelContext();
  const herd = Array.from({ length: 46 }, (_, i) => animal(2150 + i, 5 + i));
  context.begin(herd, 0);
  const yaw = herd.map(view => {
    const heading = context.motion(view, String(view.id))!.heading;
    expect(heading).toBeCloseTo(resourceFit('boar', view).yaw);
    return heading;
  });
  for (let i = 1; i < yaw.length; i++) {
    const dot = Math.cos(yaw[i] - yaw[i - 1]);
    expect(dot).toBeLessThan(0); // more than a quarter turn between consecutive spawns
  }
  const moved = { ...herd[0], x: 5.5 };
  context.begin([moved], 50);
  const walking = context.motion(moved, String(moved.id))!;
  expect(walking.moving).toBe(1);
  expect(walking.heading).toBeCloseTo(Math.PI / 2);
  context.begin(herd, 0);
  expect(herd.map(view => context.motion(view, String(view.id))!.heading)).toEqual(yaw);
  expect(context.motion({ ...moved, isMemory: true }, 'hidden')).toBeUndefined();
});
