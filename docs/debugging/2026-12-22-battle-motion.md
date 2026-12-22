# Debugging session — Battle controls, motion and conquest

## Symptom

A defeated army may leave a match running. Marches, work and combat need checking where the rendered stance changes. Group actions and an opponent's victory clock can be hard to find.

## Expected vs actual

A player's remaining forces should determine Conquest. The simulation currently counts every wall and empty supply vessel. The live display currently reads only the human's two victory clocks.

## Reproduction

Use captureMapScreenshot.mjs for matching frames, captureSequence for motion, browser tests for pointer and keyboard interaction, ai:selfplay-audit for battles, replay:inspect and run-oracles for the recorded match.

## Investigation log

On 2026-12-22 the opening, setup, close worker, marching party and wide shots came from the same 0.4.126 production build on D3D11. The existing local stack includes the transport, garrison and relic changes. Its previous receipt covered a5e473b7.

On the transport fixture a packed Trebuchet beside the ship missed a same-pause departure. Cancelling a pickup during packing left the waiting unit stuck 33 ticks before completion. Reproduced on Stop, a replacement destination and sinking. Share the stationary and transition checks with the original movement and Stop paths. All four new regressions passed in transportOrders.test.ts.

The full verification on f8a11d3c measured five zero rectangles during a Town Center garrison walk at 1121 pixels. In the retained trace the deck changed between the lookup and the read (call 31144). Before and after that update the live card still had all five buttons. Read the mounted deck and all positions together after a render, keep the fixed click, and exercise a held mouse button through an entire garrison change. All 21 browser checks passed across three repetitions.

A recording ended at the wrong instant when the human lost their last unit on the same tick as a teammate won. The first countdown key was also treated as the winning side in tied loads. Check the surviving side and the actual deadline, retain the original individual system for previous recordings and test split deposits on a side. Compared all 23 segments in three old recordings.

In a five-cell bottleneck a worker carrying food waited up to 2,235 ticks. Refreshing the next leg reset starvation and a line of fresh arrivals kept the exit full. Retain the waiting step, let the oldest loaded worker advance first after 50 ticks and test both directions. All 24 unloaded by tick 3,000. The longest wait in that run was 478 ticks. A fresh 36,674-tick recording still had four delayed farmers. They all went through (49,22), the only enclosed cell on a bend by the Town Center. A scout also crossed a diagonal onto (17,18) with all cardinal exits underwater. Track both in separate reproductions.

On the recorded Ridge map a diagonal step between blocked banks stranded a rider at (18, 19). In the same match four workers on a two-way bend never increased their load. After the corner check and turn-taking change, the 24-worker test made 118 deliveries, up from 66. Granary ended on a relic victory at tick 32,494 and all 33 replay segments verified. All 49 workers flagged in Granary had at least 20 increases in cargo.

In the selection-cap fixture a paused tick followed immediately by Alt+Comma missed every soldier. Repeating after two frames selected 50. The shortcut now shares the mouse path's check that the latest hit regions are ready. The same local browser check selected 50 twice and confirmed that Alt+T behind F1 left the gather point unset.

At 1121 pixels a late Town Center left the queue only 79 pixels. The label broke inside a word and the capacity fell out of view. Keep room for the count when a long command row is present. Compare the same three stacks and the pending state across the compact and wide layouts.

During the first integrated verification the first player failed to advance on the boot map. The resource ledger stayed fixed at 356 food, 45 wood, 80 gold and 200 stone. The scout stuck at 11,19 could not get home. With the same 20,000 ticks and a return leg through the only safe exit, the first player delivered loads, advanced to Feudal and then to Castle. Keeping the opening search local for 300 ticks avoids four rapid orders. Tying later turns to staggered reviews trapped the rider again. The next decision can therefore continue a return outside the patrol. A later independent review found the same short admission radius error in melee traffic. The six-step corner now has a second strike at the open face. The full-width barrier tests explicitly give the commanding side sight of its ends when the test needs that knowledge. A separate test changes only a hidden gap. The Atheism regression now grants the opposing player a real Wonder. It previously wrote an invalid clock against a Castle that load validation correctly pruned.

For the 45,000-tick non-attacking lab both owners reached Imperial. The changed movement and scouting produce a Watch Tower, Cavalier, Mangonel, Cavalier upgrade and Ring Archer Armor. They no longer produce Arbalest, Champion, Elite Throwing Axeman or Halberdier and their upgrades in this particular match. The price-free tests cover those types separately. No production building required by the lab went silent.

## Guarded work

A controlled pair moved the opposing rider from (11,19) to (38,19), leaving all other inputs unchanged. With the rider stationary near the fish, food stayed at 23 between ticks 14,000 and 17,000. Sending new jobs beyond visible danger raised it to 211 at 17,000. With the rider away the original isolated town reached Castle Age. The revised conquest check on the normal seed ended at tick 48,113. Deaths within the census margin fell from four to two. A first attempt added one cell beyond actual weapon range and disrupted a second worker in the test where a single archer shoots into town. Use the actual reach or the alert distance, whichever is greater.

## Idle villager shortcut

The old control had a farmer and a number without a label. A second, equally prominent button toggled Sound, duplicating a switch in the game menu. On the old build the tests found the duplicate, failed to find a label at 640 pixels and received no in-game tooltip. Keep the one menu switch. Let its existing input handler open or close the audio graph and report the stored choice. The map shows the idle count with a fixed number field. Focus or hover shows what a click and Shift-click do. Check an actual walk onto the map to release the tooltip. Do not rely on a browser title delay or hover alone for the meaning of the button.

## Turned rock and shadow colour

In the integrated run two work directions failed and the unit recipe digest moved. The immediate cause of the stance error was choosing one miner's nearest face before checking the next approach. For simultaneous arrivals keep three alternatives. A sideways step also needs a parallel blade ray. The new three-pick test measures all three distances against submitted mesh triangles at both zooms. The original direction and release assertions pass.

For the recipe digest, replayed 744 cases with only the 13,321 shadow parts recoloured to the former green-black. All eight previous digests returned. Recorded the seven new digests for the neutral shadows after this isolation. Geometry and animation in the recipe were unchanged.

## The first portrait

Holding Control over the first occupant of the Town Center at 1920 pixels timed out after 30 seconds in the full browser pass. Restoring hit testing on a disabled Idle villagers button had exposed a pre-existing overlap. The roster began at x 78 while the button ended at 170.1. With a unit selected, the scorecard began at 68. Both bounds checks failed on the previous build.

Reserve the button's full width and the same gap in both places. Check 1120 and 1121 separately because the roster moves from above the minimap to above Selection. The original case and the related 36 interactions passed. I also filled a copy of the two-player draw grid to eight seats. It overflowed horizontally by 42 pixels at 640, so the grid now falls back to one column when two cannot fit. The compact score check uses the same synthetic expansion. No outcome or score changed.

## Last hit and interrupted work

On e76f713c the third check of the mining work found that the frame cadence could remove a visible impact. A render at 340 followed by 342 jumped from (5.442,11.558) to (5.25,11.75) at the tenth credit. An early return ordered at 133 still played a hit at 134 without increasing the load. Track the last local load and confirm a gain on the predicted credit tick. Between one and five ticks the same corrected position now holds through the full-load contact. After six ticks read the destination as a seek.

The full suite also found a regression when a worker fell on the same frame. The new arm solver only ran when attaching equipment. Dropping the pick also discarded the grip at the first instant of the fall. Blend the arm correction out with effort and verify the actual joint rows on impact and 10 ms later. Move the record spacing defaults to the central HUD token declarations.
