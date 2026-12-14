# Review 9: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/maps.patch` has SHA-256 `3cca54ce491ca23892a51ec99a0b6b73f243772ee2f91d82cc79b1facf6ee68f`.

Local review input `tmp/foundry-review/ui7.patch` has SHA-256 `fa55cd01cd00d94ad3d56d43086071065d0abca007b0d63e92e3c81053eaea24`.

## Reviewers and coverage

Codex review_maps checked procedural generation and saved configuration against the original controls. Codex review_ui rechecked F11–F13 including delayed artwork and the compact layout.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_maps

I approve the player-count correction for supported setup inputs. I checked all twelve base and output blob IDs before and after review on aoe2 main `73bb02632cd257be3f8cf084bdfb46e630952472` with `tmp/foundry-review/maps.patch`, SHA-256 `3cca54ce491ca23892a51ec99a0b6b73f243772ee2f91d82cc79b1facf6ee68f`. The other changes in the shared checkout were outside this review.

I found one minor API edge. Calling `createPrototypeScenario('islands', Number.NaN)` yields no seats, and `createSimulationBridge('islands', { playerCount: Number.NaN })` accepts an empty running match. In `src/game/simulation/mapGeneration/applyStandardPlayerOpening/patches.ts:121–123` the clamp propagates NaN. Standard already had this issue. The other eight maps inherit it through `src/game/simulation/prototypeScenario/dispatch.ts:15–18`. The UI is safe because `src/app/bootstrap/playersParam.ts:14–29` rejects malformed inputs. A common count normalizer for the size, starting positions and Standard outpost would cover direct callers as well.

I compiled the nine map modules from Git in memory and compared the complete generated scenarios with the revised modules. JSON hashes matched across all nine duels and 889 fixed registry entries, requesting eight seats from the revised fixtures. I also checked 72 larger procedural openings with custom seeds for disconnected parties, duplicate spawns and access to each kind of supply. All passed.

For all 54 map and count combinations from three to eight, I passed Two sides through the actual setup query and parameter parsers, alternating Chinese, Mayans and Incas. Across 297 seats the saved team records, civilizations, starting units and resources, AI counts and paths agreed with the choices. I checked every starting footprint against every other spawn, water, and forest, including the correspondence between trees and forest cells. All enlarged fortresses had 85 wall cells and an accessible castle. The scenario roster precedes civilization bonuses at `src/game/simulation/bridge/scenarioSeedOps.ts:264–268`, so Nomad’s three villagers and lack of sheep describe its base roster.

I ran all nine eight-player free-for-all openings on Hard for 70 ticks. Each human move took effect and all 63 AI seats placed buildings. Workers retained their expected land connectivity, including the two separate groups on Islands. In separate eight-player Two sides games I JSON-restored every map at tick 36 with deliberately different setup arguments. Full save objects matched at restore and after both worlds advanced to tick 66. The economies matched too.

I used serial in-memory Node checks with the bridge and builder walk instrument. I did not run the browser, a full suite, hosted checks, late-game balance or a complete amphibious match. I made no checkout edits.

### review_ui

Both material findings are resolved. I checked aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with `tmp/foundry-review/ui7.patch` (SHA-256 `fa55cd01cd00d94ad3d56d43086071065d0abca007b0d63e92e3c81053eaea24`) and the setup dependency `tmp/foundry-review/maps.patch` (SHA-256 `3cca54ce491ca23892a51ec99a0b6b73f243772ee2f91d82cc79b1facf6ee68f`). All 36 UI and 12 map base and output blob IDs matched.

- Setup now passes the chosen count through all eight alternate factories. The Islands browser case switches maps both ways after selecting four players and checks owners 1–4 in the running match and teams 1,1,2,2 in the URL. I read the independent map report at `/private/tmp/aoe2-review-maps/0.md`, which checked actual team records across all 54 larger openings. Setup arrow keys leave modified chords alone. The unchanged group input handles the macOS Ctrl and Ctrl+Shift context menu sequence once and keeps ordinary clicks and keyboard activation available.
- `src/hudAtelier.css:199–204` reserves the same 32px or 22px box for Train’s SVG and portrait. The supplied `tmp/art-study/pick7.log` reports 20 Chromium passes, including setup, delayed image delivery at 1280px and failed delivery at 800px. Both image cases compare button bounds, click Train and check the queue.
- I found no remaining literal colors in the new HUD sheet and verified all 22 referenced HUD variables resolve. Minor test gap in `tests/ui/hudPalette.test.ts:70` where the token scan still skips the new sheet. It can reuse `ALL_SHEETS`.
- The Prior session and From file tabs both warn about older matches before opening them. The dialog tests check both messages. Minor coverage limit for the separate Alt+L → Prior Sessions → Replay shortcut, which loads directly through `createApp.ts:222–223,417` and `MarkerListPanel.ts:215,311` without this notice.

This was a bounded source and evidence recheck. I ran no browser, build, test suite or network check and did not repeat map or replay verification. Later portrait regeneration is outside this review.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F25 | [Invalid seat count](#reports) | Accepted. A non-finite count could defeat the public bound. | Normalize invalid requests at entry and cover all scripts. |
| F26 | [Incomplete palette loop](#reports) | Accepted. The last pass missed a stylesheet. | Run the palette check over every loaded sheet. |
| F27 | [Alternate replay entry](#reports) | Accepted. The annotation shortcut could omit the compatibility advice. | Share the older-recording message with the Alt+L entry point. |

## Verification

Ten focused checks reproduced the invalid-count problem. The revised map and UI set passed 102 tests. The reviewer compared all nine two-player openings and 889 fixed maps and checked all 297 larger-match seats.

## Round outcome

F11–F13, F25–F27 addressed. Continue the long Islands exercise and recheck the affected simulation files.
