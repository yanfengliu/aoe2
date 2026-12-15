# Settlement framing, trade routes and assault decisions

## Camera

### Symptom

At 1920×1080 the opening town lost the ridge and flag at full zoom. At 2560×1440 the explored village occupied only the upper half of the screen.

### Expected vs actual

The camera should remember the town centre through a zoom. At 1.2 the edge of the map pushed the centre from iso Y 320 to 450. At 2.4 the camera still pointed at 450.

### Reproduction

Use `scripts/captureMapScreenshot.mjs` with the default seed, `SIZE=1920x1080` and `ZOOM=2.4`. Compare with the same view at `ZOOM=1.2`. Use `getCameraState` after H and a wheel zoom. A recorded world state alone cannot reproduce the window dimensions or the camera.

### Root cause

Clamping overwrote the requested point. The opening zoom was fixed independently of the available area.

### Fix

Keep each axis of the requested focus until panned. Compute the opening zoom and keyboard reset from both dimensions.

### Verification

Five assertions failed on the original camera and hotkeys. All 24 camera, projection, API and shortcut tests then passed. Real minimap, H, wheel, keyboard, drag and reset inputs returned Y 320 on zoom and reset the smaller viewport to 1.2. The maintained pixel comparison covered 14 views including a random seed and SwiftShader. The wide shot and four small-window controls were identical.

## Market sales during research

In the Standard Arena match, player two sold 500 wood and 100 stone after paying for Imperial research. The workshop never held the 160 wood needed to order a ram during that sample. Reproduce the decision with the Market fixture in `tests/simulation/aiMarketAgeUp.test.ts`. The self-play audit summarizes construction and ages. The command recorder distinguishes actual trades from other spending.

Age eligibility stayed true while the Town Center queue advanced. The old rule interpreted the balance after payment as a shortfall. The recorder showed a wood sale, repeated food purchases and repeated rejected research requests in the three cases. The corrected rule checks the owner's research in progress, including after load. The 111-wood case uses 60 for a farm and keeps 51. The no-food scenario still buys what it needs for the unpaid age.

## Trade and attacks

Use the Standard self-play audit for match outcomes. For a precise decision inspect recorded orders and firing positions. The first Arena comparison after the endgame search still had 96 soldiers fighting at tick 54,000. At tick 41,000, 13 of 21 soldiers were attacking walls as one ram attacked the Town Center. Their standing order survived as long as the wall did, even when a route inside was open.

The same scenario with assault support redirected 34 orders. The Town Center fell at tick 39,539 instead of about 47,925. The attacker lost 68 units over ticks 30,000 through 47,900 against 150 before. Both rams survived to the end. Their actual targets were economic buildings and walls because the Town Center fell before either reached it. The default Arena game finished at tick 49,114. This is evidence for one scenario.

For a trade redirect, compare the attacker's next available action with the one queued. In `aiTradeTargets.test.ts` the unit was mobile at the moment of decision but its outstanding attack started deployment in that tick. The queued order arrived too late to change position. Assert a hit on the original target as well as the absence of a replacement. Keep the walking control. `aiTradeRoutes.test.ts` exercises the independent cases of a blocked first Market, a cap across producer queues and a cart cut off from every home.

## A nearby relic delivery

In the fixed Standard match at v0.4.17 the relic check reported a disappearance at tick 41,012. The command queue at 41,011 showed player two ordering Monk 2479 to deposit in Monastery 2162. Its count rose from one to two at 41,012. The Monk was four cells from the footprint. The command started and finished in a single step, so neither end of the step had an active deposit task.

Use `aiRelicOracle.test.ts` to reproduce in 32 ticks. Check the queued order as well as an active task. Wrong-owner orders still fail. An in-range exchange never counts as long-distance transport. The original 45,000-tick run counted three transported relics and four deposits after a Monastery spilled its contents.

## Browser connection failures

The browser portion of `npm run verify` on Windows recorded six failures on the same preview of v0.4.17. For a boot timeout, open the Playwright trace and check failed requests in the network table before investigating the game. The replay inspector starts at simulation state and cannot see a missing script. The audio test and one command panel case failed at navigation. Four more panel cases fetched the page and some scripts but lost five requests with `net::ERR_ADDRESS_IN_USE`. The other 47 requests in those traces succeeded.

After the browser and the server stopped, 1,122 client connections to port 4793 stayed in TIME_WAIT. Their port set remained identical in two later samples. Counts across address families alone do not prove exhaustion. Use the original audio and panel specs through the real preview, then a complete gate and its receipt, to establish recovery. Keep fresh browser contexts, timeouts and assertions intact.
