# Picture commands and hover help

Status: complete
Owner: Codex
Created: 2026-12-20
Updated: 2026-12-20

## Problem and outcome

The owner wants picture commands at the bottom of the screen, with the details on hover. Replacing the text alone would leave every technology with the same book and each trade without a direction.

## Scope

The command groups and build switches, queued research, keyboard help, and the checks on their layout. Keep the top menu labels, selection statistics, placement status, queue progress and command rules.

## Approach

Reuse the original unit and building portraits. Draw distinct technology symbols, tier marks, upgrade chevrons and trade arrows. Look up the same keys as the command handler. Preserve native names and the existing cost and refusal text.

## Acceptance criteria

- [x] Each of the 143 studies has a distinct picture. Trades distinguish both directions.
- [x] Town Center commands show pictures with names and help on pointer hover and keyboard focus.
- [x] Both build pages and late game commands fit. Inspect full resolution before, after and difference frames.
- [x] Check the slow browser cases on software rendering and verify the combined revision.

## Implementation steps

- [x] Reproduce the shared art and visible names in unit and live browser tests.
- [x] Change card and queue rendering and spell out the bottom deck rule in the specification.
- [x] Verify layout, hover, keyboard access, placement and production on the built game.

## Outcome

First comparison caught three extra pixels below a full Imperial build palette. Recovered the space in the page row while retaining all 44 pixels of each command.

Shipped picture commands in 0.4.63. All 143 research pictures, directions of trade, page switches, names, keyboard hints, costs and refusal reasons have checks. The before, after and difference images at 1920 by 1080 show changes within the selection and tooltip areas. At 640 by 560 the comparison also includes antialiasing on HUD borders. The slow software rendering checks now read only the pixels or digests needed for each assertion.

Follow-up play found opposing queues blocked on one tile, spoiled meat that kept its original value, and a route review that erased the wait before a Villager could pass. Versions 0.4.64 to 0.4.66 correct those and favour nearby meat on automatic assignments. In the 20,000 tick boot run the longest wait for fish fell from 2,916 to 892 ticks. Of 14,673 consecutive position checks while working on sheep none moved. Every one of the 490 observed cargo gains there was on a dead sheep. The two standard runs still had 54 and 46 medium alerts and no high ones.

Both sides reached Imperial in the 45,000 tick production check. Each producer type worked somewhere in the match. Seat 2 missed a Castle and its Workshop researched without fielding a ram. The builder check judged 29 crew orders across both standard maps after the boot map had room for only one Castle. [Investigation and bounds](../../debugging/2026-12-19-village-food.md).

Full verification on 4aa7e79d passed 7,916 unit and simulation tests and 489 browser cases, with two skipped in each suite. Both dependency audits were clean. Automatic approval review blocked sending the private source diff to the independent CLI reviewers. The local tests, two-map play and frame comparisons are the available checks.
