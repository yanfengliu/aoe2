// @vitest-environment jsdom
import { expect, it } from 'vitest';

import { createRallyFlag } from '../../src/ui/hud/rallyFlag';
import { worldToIso } from '../../src/rendering/isometricProjection';

it('draws ordered stops at cell centres and removes them with the selection', () => {
  const root = document.createElement('div');
  const indicator = createRallyFlag(root);
  const point = { x: 14, y: 9, via: [{ x: 9, y: 8 }, { x: 12, y: 8 }] };
  const camera = { viewX: 12, viewY: 40, zoom: 1.2 };
  indicator.update(point, camera, []);
  const marker = root.querySelector<HTMLElement>('[data-rally-point]')!;
  const path = root.querySelector<HTMLElement>('[data-rally-route]')!;
  expect(marker.hidden).toBe(false);
  expect(path.hidden).toBe(false);
  expect(Array.from(path.querySelectorAll('text'), el => el.textContent)).toEqual(['1', '2']);
  const expected = () => [...point.via, point].map(p => {
    const v = worldToIso(p.x + .5, p.y + .5);
    return [Math.round((v.x - camera.viewX) * camera.zoom), Math.round((v.y - camera.viewY) * camera.zoom)].join(',');
  }).join(' ');
  const stops = () => path.querySelector('polyline')!.getAttribute('points');
  expect(stops()).toBe(expected());
  camera.viewX = -58;
  camera.zoom = 1.8;
  indicator.update(point, camera, []);
  expect(stops()).toBe(expected());
  indicator.update({ x: 3, y: 5 }, camera, []);
  expect(path.hidden).toBe(true);
  expect(marker.hidden).toBe(false);
  indicator.update(point, camera, []);
  indicator.update(undefined, camera, []);
  expect(path.hidden).toBe(true);
  expect(marker.hidden).toBe(true);
  indicator.destroy();
  expect(root.children).toHaveLength(0);
});
