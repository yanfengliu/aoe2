import { expect, test } from '@playwright/test';
import * as game from './helpers/gameTestHelpers';
test.describe('browser gameplay smoke tests - progression and production', () => {
  test('can build an additional Town Center in Castle Age and use it to train a villager', async ({
    page,
  }) => {
    await game.waitForBootWithSeed(page, 'castle-town-center-fixture');

    expect(await game.selectOwnedUnitDirect(page, 1, 'villager')).toBe(true);
    await expect(page.locator('[data-selection-name]')).toHaveText('Villager');
    await page.locator('[data-command="build-town-center"]').click();
    await expect(page.locator('[data-placement-mode]')).toHaveText('Placing: Town Center');

    const townCenterPlacement = await game.findValidPlacementNearTownCenter(page, 'town-center', 1, [{ x: 14, y: 8 }]);
    expect(
      await page.evaluate(
        ({ x, y }) => window.__AOE2_TEST__!.confirmBuildingPlacement(x, y),
        townCenterPlacement,
      ),
    ).toBe(true);
    // Britons TC wood -50% from Castle Age (sourced v0.3.150): 700 - 138.
    await expect(page.locator('[data-hud="wood"]')).toHaveText('562');
    await expect(page.locator('[data-hud="stone"]')).toHaveText('250');

    // A DE Town Center is 1,500 ticks (structures.csv 150 s) plus the walk, so
    // the old 420-tick cap fell out with the foundation still up — and a
    // foundation SELECTS, so the failure surfaced three assertions later as
    // "food 200, expected 150" (an incomplete TC trains nothing).
    await game.advanceUntilBuildingComplete(page, 1, 'town-center', 6_000, townCenterPlacement);
    await game.clickCell(page, 18, 10, 'right');
    await page.evaluate(() => { window.__AOE2_TEST__!.advanceTicks(80, 100); });

    expect(
      await game.selectOwnedBuildingAtDirect(
        page,
        1,
        'town-center',
        townCenterPlacement.x,
        townCenterPlacement.y,
      ),
    ).toBe(true);
    await expect(page.locator('[data-selection-name]')).toHaveText('Town Center');
    await page.locator('[data-command="train-villager"]').click();
    await expect(page.locator('[data-hud="food"]')).toHaveText('150');

    // The counts are taken in the page: the whole snapshot shipped back cost
    // 0.7-0.9 s a round trip on CI (work 123).
    const trained = await page.evaluate(() => {
      const economy = window.__AOE2_TEST__!.advanceTicks(320, 100).economyState;
      return {
        townCenters: economy.buildings.filter(
          (building) => building.owner === 1 && building.buildingType === 'town-center',
        ).length,
        villagers: economy.units.filter(
          (unit) => unit.owner === 1 && unit.unitType === 'villager',
        ).length,
      };
    });

    expect(trained.townCenters).toBe(2);
    expect(trained.villagers).toBe(2);
  });

  test('can build a Watch Tower and let it automatically kill a nearby visible Scout', async ({
    page,
  }) => {
    await game.waitForBootWithSeed(page, 'feudal-watch-tower-fixture');

    expect(await game.selectOwnedUnitDirect(page, 1, 'villager')).toBe(true);
    await expect(page.locator('[data-selection-name]')).toHaveText('Villager');
    await game.clickBuildCommand(page, 'watch-tower');
    await expect(page.locator('[data-placement-mode]')).toHaveText('Placing: Watch Tower');
    // Anchors ordered by distance to the enemy Scout at (18, 8): the tower has
    // to SEE it (line of sight 6) as well as be in range, and the first anchor
    // the helper accepts is the one that gets built. The list leads with cells
    // high on the isometric screen (a small x+y), because the ones lower down
    // are where the command bar sits at this suite's 800x600 and the helper
    // rejects a cell the mouse cannot reach — which is exactly what happened
    // when the bar grew to stop clipping its own contents (v0.3.187).
    const watchTowerPlacement = await game.findValidPlacementNearTownCenter(page, 'watch-tower', 1, [
      { x: 16, y: 8 },
      { x: 15, y: 7 },
      { x: 14, y: 11 },
      { x: 12, y: 10 },
      { x: 12, y: 11 },
      { x: 16, y: 10 },
    ]);
    expect(
      await page.evaluate(
        ({ x, y }) => window.__AOE2_TEST__!.confirmBuildingPlacement(x, y),
        watchTowerPlacement,
      ),
    ).toBe(true);
    await expect(page.locator('[data-hud="stone"]')).toHaveText('75');

    // Waits on the CONDITION rather than a tick count. A fixed budget here was
    // a knife edge — 520 ticks measured the tower finishing at ~400 with the
    // Scout dying at ~600 — so any change to where the builder walks from
    // turned into a mystery failure about combat.
    await game.advanceUntilBuildingComplete(page, 1, 'watch-tower');

    // Completion is the START of the tower's job: it still has to see the
    // Scout and shoot it, so this waits for the KILL rather than assuming a
    // fixed number of ticks covers both the build and the shooting.
    // The 100-tick steps run in one `page.evaluate` (work 123): each used to
    // ship a whole snapshot back, 0.7-0.9 s a round trip on CI.
    const kill = await page.evaluate(() => {
      const api = window.__AOE2_TEST__!;
      const scoutAlive = () => api.getEconomyState().units.some(
        (unit) => unit.owner === 2 && unit.unitType === 'scout',
      );
      const aliveAtStart = scoutAlive();
      let dead = false;
      for (let advanced = 0; advanced < 1_200 && !dead; advanced += 100) {
        api.stepTicks(100, 100);
        dead = !scoutAlive();
      }
      return { aliveAtStart, dead };
    });
    // A Scout that was never there would read as killed.
    expect(kill.aliveAtStart, 'the fixture has an enemy Scout for the tower to kill').toBe(true);
    expect(kill.dead).toBe(true);
  });

  test('can garrison and ungarrison a villager through the Town Center in the live game', async ({
    page,
  }) => {
    await game.waitForPausedBootWithSeed(page, 'aoe2-prototype');

    expect(await game.selectOwnedUnitDirect(page, 1, 'villager')).toBe(true);
    const garrisonedVillagerId = await page.evaluate(
      () => window.__AOE2_TEST__!.getSelectionState().selectedEntityIds[0],
    );
    expect(garrisonedVillagerId).toBeDefined();
    await expect(page.locator('[data-selection-name]')).toHaveText('Villager');
    expect(await page.evaluate(() => window.__AOE2_TEST__!.issueContextCommand(8, 8, true))).toBe(true);

    // Garrisoning WALKS since v0.3.42 — the villager crosses the two cells to
    // the Town Center before it goes inside, which takes about 26 ticks. This
    // test still advanced ONE, so it had been asserting the instant garrison
    // that the walk replaced.
    let snapshot = await page.evaluate(() => window.__AOE2_TEST__!.advanceTicks(60, 100));
    expect(
      snapshot.economyState.units.filter(
        (unit) => unit.owner === 1 && unit.unitType === 'villager',
      ),
    ).toHaveLength(2);

    expect(await page.evaluate(() => window.__AOE2_TEST__!.selectEntityAtCell(8, 8))).toBe(true);
    await expect(page.locator('[data-selection-name]')).toHaveText('Town Center');
    await game.expectSelectionDetail(page, 'inventory', '1 / 15 garrisoned');
    await game.expectSelectionDetail(page, 'attack', '5');
    await page.locator('[data-command="action-ungarrison"]').click();

    snapshot = await page.evaluate(() => window.__AOE2_TEST__!.advanceTicks(1, 100));
    await game.expectSelectionDetail(page, 'inventory', '0 / 15 garrisoned');
    await game.expectSelectionDetailAbsent(page, 'attack');
    const villagersAfterUngarrison = snapshot.economyState.units.filter(
      (unit) => unit.owner === 1 && unit.unitType === 'villager',
    );
    expect(villagersAfterUngarrison).toHaveLength(3);
    const releasedVillager = villagersAfterUngarrison.find(
      (villager) => villager.id === garrisonedVillagerId,
    );
    expect(releasedVillager).toBeDefined();
    expect(releasedVillager!.x === 12 || releasedVillager!.y === 12).toBe(true);
    expect(
      villagersAfterUngarrison.some(
        (villager) =>
          villager.x !== 6 && villager.y !== 8 && Math.abs(villager.x - 8) <= 2 && Math.abs(villager.y - 8) <= 2,
      ),
    ).toBe(true);
  });

  test('the bell arms the Town Center on entry and the last arrow lands after release', async ({ page }) => {
    await game.waitForPausedBootWithSeed(page, 'town-center-defense-fixture');
    await page.keyboard.press('h');
    await expect(page.locator('[data-selection-name]')).toHaveText('Town Center');
    const advance = () => page.evaluate(() => {
      const api = window.__AOE2_TEST__!;
      api.stepTicks(1, 100);
      const state = api.getRenderState();
      return {
        inventory: api.getSelectionState().inventory,
        shots: state.frame!.projectiles,
        scout: state.entities.find(unit => unit.entityType === 'scout' && unit.owner === 2)?.currentHp,
      };
    });
    const bell = page.locator('[data-command="action-ring-town-bell"]');
    await bell.hover();
    await expect(page.locator('[data-hud="tooltip"]')).toContainText('nearest shelter');
    await bell.click();
    let step = await advance();
    expect(step.inventory).toBe('0 / 15 garrisoned');
    await game.expectSelectionDetailAbsent(page, 'attack');
    for (let t = 0; t < 60 && step.inventory === '0 / 15 garrisoned'; t++) {
      expect(step.shots).toHaveLength(0);
      step = await advance();
    }
    await game.expectSelectionDetail(page, 'inventory', '1 / 15 garrisoned');
    await game.expectSelectionDetail(page, 'attack', '5');
    const status = page.locator('[data-selection-activity]');
    await expect(status).toHaveText('Attacking');
    const resume = page.locator('[data-command="action-back-to-work"]');
    await expect(resume).toHaveAccessibleName('Back to Work');
    // Preserve the label for assistive technology. Only the picture is drawn.
    await expect(resume.locator('.hud-command-label')).toHaveCSS('width', '1px');
    await expect(resume.locator('svg')).toBeVisible();
    await resume.hover();
    const tip = page.locator('[data-hud="tooltip"]');
    await expect(tip.locator('strong')).toHaveText('Back to Work');
    await expect(tip.locator('kbd')).toHaveAttribute('data-key', 'F');
    await expect(tip).toContainText('last jobs');
    expect(step.shots).toMatchObject([{ visual: 'arrow', fromBuilding: true }]);
    const shot = step.shots[0]!;
    const initialHp = step.scout!;
    // On the very first tick a released Villager draws the Scout
    // out of the shot. One more step commits the Scout to the wall.
    expect((await advance()).shots.map(s => s.id)).toEqual([shot.id]);
    await page.locator('[data-command="action-ungarrison"]').click();
    const inFlight = await advance();
    await game.expectSelectionDetail(page, 'inventory', '0 / 15 garrisoned');
    await game.expectSelectionDetailAbsent(page, 'attack');
    await expect(status).toHaveText('Idle');
    expect(inFlight.shots.map(s => s.id)).toEqual([shot.id]);
    for (let i = 0; i < 28; i++) {
      step = await advance();
      expect(step.shots.every(s => s.id === shot.id)).toBe(true);
    }
    expect(step.shots).toHaveLength(0);
    expect(step.scout).toBeLessThan(initialHp);
  });

  test('lets a garrisoned Town Center automatically kill a nearby enemy scout', async ({
    page,
  }) => {
    await game.waitForPausedBootWithSeed(page, 'town-center-defense-fixture');

    expect(await game.selectOwnedUnitDirect(page, 1, 'villager')).toBe(true);
    await expect(page.locator('[data-selection-name]')).toHaveText('Villager');
    expect(await page.evaluate(() => window.__AOE2_TEST__!.issueContextCommand(8, 8, true))).toBe(true);

    // The villager spends about 26 of these ticks WALKING into the Town
    // Center (v0.3.42) before its presence adds an arrow, so the budget has to
    // cover the walk and the shooting rather than the shooting alone.
    const snapshot = await page.evaluate(
      () => window.__AOE2_TEST__!.advanceTicks(300, 100),
    );

    expect(
      snapshot.economyState.units.some(
        (unit) => unit.owner === 2 && unit.unitType === 'scout',
      ),
    ).toBe(false);
  });

  test('can build a Market and exchange resources through the live command panel', async ({
    page,
  }) => {
    await game.waitForPausedBootWithSeed(page, 'feudal-market-fixture');

    expect(await game.selectOwnedUnitDirect(page, 1, 'villager')).toBe(true);
    await expect(page.locator('[data-selection-name]')).toHaveText('Villager');
    await page.locator('[data-command="build-market"]').click();
    await expect(page.locator('[data-placement-mode]')).toHaveText('Placing: Market');
    const marketPlacement = await game.findValidPlacementNearTownCenter(page, 'market', 1, [{ x: 17, y: 8 }]);
    expect(
      await page.evaluate(
        ({ x, y }) => window.__AOE2_TEST__!.confirmBuildingPlacement(x, y),
        marketPlacement,
      ),
    ).toBe(true);
    await page.evaluate(() => { window.__AOE2_TEST__!.advanceTicks(1, 100); });
    await expect(page.locator('[data-hud="wood"]')).toHaveText('275');

    // §12.4.2 walk clock (v0.3.160): the builder WALKS to the site now, so the
    // construction window carries the commute on top of the build time.
    await page.evaluate(() => { window.__AOE2_TEST__!.advanceTicks(900, 100); });

    expect(await game.selectOwnedBuildingDirect(page, 1, 'market')).toBe(true);
    await expect(page.locator('[data-selection-name]')).toHaveText('Market');

    const afterBuild = await game.getSnapshot(page);
    await page.locator('[data-command="market-sell-wood"]').click();
    const afterFirstSale = await page.evaluate(
      () => window.__AOE2_TEST__!.advanceTicks(1, 100),
    );
    expect(afterFirstSale.hudState.playerResources.wood).toBe(
      afterBuild.hudState.playerResources.wood - 100,
    );
    expect(afterFirstSale.hudState.playerResources.gold).toBeGreaterThan(
      afterBuild.hudState.playerResources.gold,
    );

    await page.locator('[data-command="market-buy-food"]').click();
    const afterFirstBuy = await page.evaluate(
      () => window.__AOE2_TEST__!.advanceTicks(1, 100),
    );
    expect(afterFirstBuy.hudState.playerResources.food).toBe(
      afterFirstSale.hudState.playerResources.food + 100,
    );
    expect(afterFirstBuy.hudState.playerResources.gold).toBeLessThan(
      afterFirstSale.hudState.playerResources.gold,
    );
  });

  test('can set a rally point on an Archery Range so newly trained units move to it automatically', async ({
    page,
  }) => {
    await game.waitForBootWithSeed(page, 'feudal-skirmisher-fixture');

    expect(await game.selectOwnedBuildingDirect(page, 1, 'archery-range')).toBe(true);
    await expect(page.locator('[data-selection-name]')).toHaveText('Archery Range');
    // The range covers (13, 8) through (15, 10). Choose open ground five steps beyond its door.
    expect(await page.evaluate(() => window.__AOE2_TEST__!.issueContextCommand(13, 16))).toBe(true);
    await page.locator('[data-command="train-skirmisher"]').click();

    const postRallySnapshot = await page.evaluate(() => {
      const api = window.__AOE2_TEST__!;
      let snapshot = api.getSnapshot();
      for (let index = 0; index < 360; index += 1) {
        snapshot = api.advanceTicks(1, 100);
        const ralliedUnit = snapshot.economyState.units.find(
          (unit) =>
            unit.owner === 1
            && unit.unitType === 'skirmisher'
            && unit.x === 13 && unit.y === 16,
        );
        if (ralliedUnit) {
          break;
        }
      }
      return snapshot;
    });

    expect(
      postRallySnapshot.economyState.units.some(
        (unit) =>
          unit.owner === 1
          && unit.unitType === 'skirmisher'
          && unit.x === 13 && unit.y === 16,
      ),
    ).toBe(true);
  });

  test('can place and complete a House with villager build controls', async ({ page }) => {
    test.slow();
    await game.waitForBoot(page);

    expect(await game.selectOwnedUnitDirect(page, 1, 'villager')).toBe(true);
    await expect(page.locator('[data-selection-name]')).toHaveText('Villager');
    await page.locator('[data-command="build-house"]').click();
    await expect(page.locator('[data-placement-mode]')).toHaveText('Placing: House');

    const housePosition = await game.findValidPlacementNearTownCenter(page, 'house');
    await game.clickCell(page, housePosition.x, housePosition.y);
    await expect(page.locator('[data-hud="wood"]')).toHaveText('175');

    const placedSnapshot = await game.getSnapshot(page);
    expect(
      placedSnapshot.economyState.buildings.some(
        (building) =>
          building.owner === 1
          && building.buildingType === 'house'
          && building.x === housePosition.x
          && building.y === housePosition.y
          && building.isComplete === false,
      ),
    ).toBe(true);

    await page.evaluate(() => {
      const api = window.__AOE2_TEST__!;
      for (let index = 0; index < 700; index += 1) {
        const snapshot = api.advanceTicks(1, 100);
        const isComplete = snapshot.economyState.buildings.some(
          (building) =>
            building.owner === 1
            && building.buildingType === 'house'
            && building.isComplete,
        );
        if (isComplete) {
          return snapshot;
        }
      }

      return api.getSnapshot();
    });

    await expect(page.locator('[data-hud="pop"]')).toHaveText('4/10');
    const completedSnapshot = await game.getSnapshot(page);
    expect(
      completedSnapshot.economyState.buildings.some(
        (building) =>
          building.owner === 1
          && building.buildingType === 'house'
          && building.isComplete,
      ),
    ).toBe(true);
  });

});
