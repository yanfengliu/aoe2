# Review 2: integration

## Target

Check only the repairs from [round 0](0_implementation.md) and [round 1](1_implementation.md). The exact final revisions in each area appear in the reports.

## Reviewers and coverage

Three read-only Codex reviewers checked the graphics, replay and capture, and opponent fixes respectively. Their access included the primary checkout, installed engine, tests and simulation bridge. The reviewers did not run the full suite or assess subsequent changes.

## Reports

### Codex structure_fixes

Reviewed `2fbade2992d0c64d6044cb48eb31b77f55ae88f8`, `cc4b439549db128871a424138964142ad6bb2b7a` and `8ed9b6248aea5b9830399b6c74e7011f62ab1dba` through the last revision.

**Material finding — owner colors can still disappear.** `fallenColours.ts:7–28` and `fallenColours.test.ts:12–33` count front-facing painted triangles even when masonry hides them. At 20% HP, `stoneWall` showed zero visible dye on both axes at 2× and 8×. Three.js rays through painted triangle interiors confirmed 0/615 and 0/570 unobstructed samples. Forcing the fallback cloth in memory restored visible samples on both axes. Add a depth-aware test for this case and preserve visible colors when the mounting is obscured.

The debris fix reserves the full radius and checks indexed vertices across building models, directions and seeds. The shadow fix measures surviving edges and tests six structures, partial construction, repairs and fog. No further material finding on either fix.

Read-only source review, in-memory projection and raycasts. No browsers or full gates.

### Codex replay_game_review

Both findings are resolved through `1214b2ae661a1bf4d0aa1fd03880b4b633b983c6`.

- Replay fix `df961d84d242c2eb8e1aa0550be3fbf28ca3911e` passed an in-memory 1,024-tick, four-segment replay on civ-engine 2.15.8. Construction and ordinary verification read zero stored state sections. Trace read all 1,024 once each. Private edits stayed isolated, and mismatched original and edited diff ticks both failed validation.
- Capture fix `1214b2ae661a1bf4d0aa1fd03880b4b633b983c6` passed five mocked setup cases. The optional client handled the image check without a Playwright API request. Native mode remained intact. Stale preview bytes, stale build bytes and HTTP 404 each prevented capture.

Both commits passed `git diff --check`. No network, browser or full gates run during this follow-up.

### Codex ai_release_review

Verified `72e0e840adc186a96c5cbd8c40c41b0bda18e523` and `a15f0e038b619539dbdab523603acd3a2efbf6f5`. Both findings are resolved.

- The live Scout walked (13,13) → (12,13) → (11,13), increasing its distance from the Spearman from five to seven cells. The regression test checks intermediate positions for both new and existing orders.
- With a Mill ordered, the AI declined the sale at 360 and 459 wood. At 460 it sold one batch and retained 235 wood and 135 gold after purchases. The test also checks that the Workshop queues the ram.

Reviewed both patches and tests, reran the original bridge reproductions and checked that simulation sources matched the revision. No material issues remain in these cases. No broader gates or match sweeps ran.

## Findings and disposition

- F0, F1, F3, F4, F5 and F6. The reviewers found the reported cases resolved.
- F2. The painted area test missed occlusion. The coordinator reproduced the case and added a depth test across every wall and gate variant, turn and damage stage.

## Verification

The coordinator checked `37cb5e71c009126e3f60c85caeb797b9d58522d0`. Before the repair 23 views fell below 16 pixels of visible dye at 2×. The depth check now passes all 220 combinations of eleven pieces, two rotations and ten states, including plain panels. The 159 focused tests, 173 architecture tests, typecheck and lint passed. The live comparisons use the same saves and camera settings before and after. Unrelated controls include an intact row, a work site and a tower with no changed pixels. On one distant battle view twelve pixels differed by a single channel step. The full local and hosted checks follow separately.

## Round outcome

The coordinator fixed the remaining part of F2 and tested the whole class after the independent check. The reviewers did not inspect the last repair.
