import { expect, test } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';

test('a selected Castle loses live details when the last scout leaves', async ({ page }) => {
  await game.waitForPausedBootWithSeed(page, 'fog-memory-castle-edge-fixture');
  await page.evaluate(() => window.__AOE2_TEST__!.centerCameraOnWorldPosition(20, 16));
  await game.waitForRenderedFrames(page, 2);
  await game.clickWorldPosition(page, 20.5, 16.5);
  expect(await game.getSelectionState(page)).toMatchObject({ selectedEntityType: 'scout', owner: 1 });
  await game.clickWorldPosition(page, 27.5, 11.5, 'right');
  await game.clickWorldPosition(page, 18.5, 16.5);
  expect(await game.getSelectionState(page)).toMatchObject({ selectedEntityType: 'castle', owner: 2 });
  const health = page.locator('[data-selection-detail-value="health"]');
  await expect(health).toBeVisible();
  const memory = await page.evaluate(() => {
    const api = window.__AOE2_TEST__!;
    api.stepTicks(160, 100);
    api.getSnapshot();
    return api.getRenderState().entities.find(entity =>
      entity.kind === 'building' && entity.entityType === 'castle' && entity.owner === 2)?.isMemory;
  });
  expect(memory).toBe(true);
  await expect(health).toHaveCount(0);
  await expect(page.getByRole('meter', { name: 'Health', exact: true })).toHaveCount(0);
  expect(await game.getSelectionState(page)).toMatchObject({ selectedCount: 0, health: null, queue: [] });
});
