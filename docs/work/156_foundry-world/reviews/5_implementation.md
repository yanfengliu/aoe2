# Review 5: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/ui4.patch` has SHA-256 `d4ae021b806afc1feb3290fda5a6fc3e0f875e1902942be0797bd8e27f682448`.

Local review input `tmp/foundry-review/cli.patch` has SHA-256 `f47e2082ef252508247bbf8645d9c5d551eecf5e9522db0e4330864aa17d3cef`.

## Reviewers and coverage

Codex review_ui inspected the setup and HUD code and captures. Codex review_pause probed replay verification. Neither reviewer owned the respective implementation.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_ui

I checked aoe2 on main at `73bb02632cd257be3f8cf084bdfb46e630952472` plus `tmp/foundry-review/ui4.patch`, SHA-256 `d4ae021b806afc1feb3290fda5a6fc3e0f875e1902942be0797bd8e27f682448`. All 32 files matched the patch's output blob IDs when checked. Scope covered `src/main.ts`, `src/{setup,styles,hudAtelier}.css`, `src/app/bootstrap/setupScreen.ts`, `src/ui/hud/{selectionPanel.ts,createHudController.ts,icons/portrait*.ts,selectionPanel/}` (portrait wiring only in createHudController), `scripts/foundry/{postcards,portraits,illustrate,previewLand}.mjs`, `public/scenes/`, `tests/browser/{setup-screen,foundry-hud}.spec.ts` and `tests/ui/selectionGroupPanelDom.test.ts`. I excluded pause ownership and F2.

#### Material findings

- The setup still allows a match with no opponent. This predates the patch. `setupScreen.ts:119–142` offers 2–8 players on every map. `prototypeScenario/dispatch.ts:13–16` drops the count for all eight alternate maps registered at `scenarioRegistry.ts:417–431`. Islands, four players and Two sides yields teams 1,1,2,2. Only owners 1 and 2 start, and `bridge/createWorld.ts:215–220` gives both team 1. Limit the choices to each map's actual capacity through every map control. Verify the generated player and team counts after switching from a four-player Standard match to a variant.
- A delayed portrait load can move the command under the pointer. The Town Center's Train button sizes to its contents. Its 17px SVG (`hudIcons.css:89`) gives way to a 32px portrait on a wide display or 22px compact (`hudAtelier.css:138–151,197–201`) when `portrait.ts:23–26` marks the sheet ready. This increases the space before Research by 15px or 5px where the deck fits. Reserve the same footprint for the fallback and the portrait. Delay the sheet in a browser test, then fulfill or abort it and check button positions and usable icons. I inferred the shift from CSS.

#### Minor notes and coverage

- `hudAtelier.css:7–8,162,182,210,233` introduces literal HUD colors despite the shared palette rule. `tests/ui/hudPalette.test.ts` omits the new sheet. Move these values into the HUD palette and include the sheet in its checks.
- The supplied captures in `tmp/benchmarks/{hud2,hud3,hud3s,screen6}` showed readable setup controls, a clear minimap and the corrected empty status at the top of the reserved band. I inspected the portrait atlas. Static review found no additional blocker in native keyboard and mouse activation, macOS Ctrl and Ctrl+Shift handling, right-click exclusion, cancellation or listener cleanup. Previews use offline renders. Missing portraits retain SVG commands on initial load, and a missing preview leaves the map name and controls available. The lobby defers WebGL startup. Game import and startup errors go to the existing alert.
- I ran no browser, hardware probe, build, network check or gate. The captures cover selected views only. I did not reproduce delayed or failed loads, macOS input or WebGL failure interactively.

### review_pause

I reviewed work 156's inspector on aoe2 main `73bb02632cd257be3f8cf084bdfb46e630952472` plus `tmp/foundry-review/cli.patch` (SHA-256 `f47e2082ef252508247bbf8645d9c5d551eecf5e9522db0e4330864aa17d3cef`). Scope was `scripts/replay-inspect.mjs`, `scripts/replay-inspect-lib.mjs` and `tests/scripts/replayInspect.test.ts`. The working library matched the patch byte-for-byte. The working wrapper had one comment edit and the test file one additional nonzero-start control outside the patch.

#### Material findings

- **A stale positive end tick hides a recorded tail.** In `scripts/replay-inspect-lib.mjs:20–29,48–55`, the early return bypasses repair when `endTick > 0`. Start the tail fixture at 3 with ticks 4 and 5, a checkpoint at 4, and the legacy live-export value `endTick = startTick = 3`. I got PASS for (3,4] and an out-of-range error sampling 5. With checkpoints at 4 and 5 and a parked move at 4, the engine instead checked through 5 while the game adapter stopped at 3, causing a spurious queue divergence. Resolve one horizon for both consumers on complete recordings, covering the persisted checkpoint and recorded ticks. Keep incomplete sources persisted-bound. Test both outcomes.
- **Rows can escape comparison.** At `scripts/replay-inspect-lib.mjs:47–55,77–86`, engine coverage concerns indexed ticks. Append a second terminal checkpoint to the ordinary fixture and change only owner 1 food from 500 to 890123 in that copy. `--verify --ticks 2` returned 0, printed PASS and displayed 890123. The engine compares the first endpoint, skips an equal-tick segment and opens the last copy. Prepending a duplicate tick with an unexpected event, deleting an empty events array or appending an execution after the horizon also passed independently. Before a strict pass require unambiguous in-range checkpoints, unique tick entries with event arrays and in-range executions. Test conflicting duplicates and missing evidence.
- **Submission evidence can contradict execution.** At `scripts/replay-inspect-lib.mjs:77–86`, changing the parked move's recorded result to a rejection while retaining its successful execution at tick 2 still returned PASS. The engine resubmits payloads, ignores recorded results and strips execution sequence IDs for comparison. A sole command after the horizon also converted a no-payload recording to PASS. Validate recorded submission identities, bounds and acceptance against linked executions within the recorded stream. Require an applicable payload for forward verification. Preserve valid rejections, nonzero initial sequences and pending terminal gestures.

#### Minor notes

`scripts/replay-inspect-lib.mjs:71–73,175–177` retains two argument-handling issues. `--detail 1 --ticks 2` selects owner NaN. An out-of-range detail seek throws after printing PASS. Parse the optional owner only when present and handle seek failures explicitly.

#### Coverage and limits

I compared the original inspector with the patch, traced the engine and game adapter, and ran serial in-process probes with real SessionRecorder worlds and the real streamed parser reading virtual file bytes. Ordinary, terminal and intermediate parked orders passed. Legacy unflagged sampling and detail worked. Contradictory parked input failed in both modes. Empty, payload-free, gapped, incomplete and ordinary uncovered-tail controls failed as expected. Combined state, event and execution differences reported the earliest execution. No suite, gates, browser or large corpus run. I would withhold strict verification sign-off pending the material fixes.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F11 | [Missing opponents](#reports) | Accepted. The count selector could leave an all-allied match. | Support the selected count on each map and verify seats and routes. |
| F12 | [Button moves after load](#reports) | Accepted. The compact button shifted five pixels. | Reserve the final icon dimensions and delay or abort the response in browser tests. |
| F13 | [HUD palette](#reports) | Accepted. A new stylesheet escaped the guard. | Use shared variables and include the sheet in palette tests. |
| F14 | [Early replay cutoff](#reports) | Accepted. Metadata cannot hide recorded rows. | Require consistent positive terminal metadata. |
| F15 | [Skipped rows](#reports) | Accepted. Duplicate and unindexed entries concealed evidence. | Validate ordering and full coverage. |
| F16 | [Contradictory submissions](#reports) | Accepted. A forged rejection could pass. | Compare submission and execution records. |
| F17 | [Detail arguments](#reports) | Accepted. Optional owner and failed seek handling were ambiguous. | Parse the owner only when supplied and fail before reporting success. |

## Verification

Browser tests reproduced the late portrait shift before it was fixed. Eighteen passed after reserving the footprint. A four-seat Islands test failed on the previous setup. The inspector regression set reproduced 23 failures before repairs.

## Round outcome

Recheck revised UI, map scripts and inspector after corrections.
