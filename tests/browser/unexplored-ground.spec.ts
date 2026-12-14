import { expect, test, type Page } from '@playwright/test';

import * as game from './helpers/gameTestHelpers';

// A 12% tint once let a contrast stretch reveal the lake in black fog.
// Sample the game canvas itself so this covers the shader and tone curve.
// Bound: one map (`aoe2-prototype`) at one tick, one camera (zoom 0.7 at
// 1280x720), cell centres only, and deep cells only: the rim of the explored
// area is gated by the non-interference test in
// tests/rendering/aoeVoxelFogFairness.test.ts, and the minimap's fog by the
// draw-call test in tests/ui/minimap.test.ts, not here.

interface UnexploredGround {
  readonly cells: number;
  readonly kinds: readonly string[];
  readonly colours: readonly string[];
  readonly maxChannel: number;
}

async function sampleUnexploredGround(page: Page): Promise<UnexploredGround> {
  return page.evaluate(async () => {
    const api = window.__AOE2_TEST__!;
    const state = api.getRenderState();
    const frame = state.frame!;
    const width = frame.mapWidth;
    const explored = new Set(frame.exploredCells);
    const kinds = new Map(state.entities
      .filter((entity) => entity.layer === 'terrain')
      .map((entity) => [entity.y * width + entity.x, entity.entityType]));
    const deep = (cx: number, cy: number): boolean => {
      for (let dy = -3; dy <= 3; dy += 1) {
        for (let dx = -3; dx <= 3; dx += 1) {
          const x = cx + dx;
          const y = cy + dy;
          if (x < 0 || y < 0 || x >= width || y >= frame.mapHeight) return false;
          if (explored.has(y * width + x)) return false;
        }
      }
      return true;
    };
    // Cell centres are affine in the cell index, so three projections place
    // them all (each worldToScreen call re-presents the frame).
    const origin = api.worldToScreen(0, 0);
    const alongX = api.worldToScreen(1, 0);
    const alongY = api.worldToScreen(0, 1);
    const capture = api.captureWorldFrame();
    const image = new Image();
    image.src = capture.dataUrl;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(image, 0, 0);
    // One read of the whole frame, indexed below: the same pixels the
    // per-cell 1x1 reads returned, without a canvas readback per cell.
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    const rect = document.querySelector('.voxel-world-canvas')!.getBoundingClientRect();
    const scale = image.width / rect.width;
    const seenKinds = new Set<string>();
    const colours = new Set<string>();
    let maxChannel = 0;
    let cells = 0;
    for (let y = 0; y < frame.mapHeight; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (!deep(x, y)) continue;
        const px = Math.round((origin.x + (alongX.x - origin.x) * x + (alongY.x - origin.x) * y - rect.left) * scale);
        const py = Math.round((origin.y + (alongX.y - origin.y) * x + (alongY.y - origin.y) * y - rect.top) * scale);
        if (px < 0 || py < 0 || px >= image.width || py >= image.height) continue;
        const at = (py * image.width + px) * 4;
        const r = pixels[at]!;
        const g = pixels[at + 1]!;
        const b = pixels[at + 2]!;
        colours.add(`${String(r)},${String(g)},${String(b)}`);
        maxChannel = Math.max(maxChannel, r!, g!, b!);
        seenKinds.add(String(kinds.get(y * width + x)));
        cells += 1;
      }
    }
    return { cells, kinds: [...seenKinds].sort(), colours: [...colours], maxChannel };
  });
}

test('deep unexplored cells draw black across terrain kinds', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');
  await page.evaluate(() => window.__AOE2_TEST__!.setCameraZoom(0.7));
  await game.waitForRenderedFrames(page, 2);
  const ground = await sampleUnexploredGround(page);
  const seen = JSON.stringify(ground);
  // The sample has to span terrain kinds, or one colour would prove nothing
  // (measured 2026-09-23: 799 cells of forest, grass, hill and water).
  expect(ground.cells, `deep unexplored cells on screen, ${seen}`).toBeGreaterThanOrEqual(100);
  expect(ground.kinds, `terrain kinds under the sample, ${seen}`).toContain('water');
  expect(ground.kinds.length, `terrain kinds under the sample, ${seen}`).toBeGreaterThanOrEqual(2);
  expect(ground.colours, `unexplored ground is black, ${seen}`).toEqual(['0,0,0']);
  expect(ground.maxChannel).toBe(0);
});
