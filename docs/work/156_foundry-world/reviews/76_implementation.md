# Review 76: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/counters53b.patch` has SHA-256 `db47f4a71b98285ba3ea10428922d3bf467d89452b7d7271346b9081870a8886`.

## Reviewers and coverage

Codex review_whole checked the compact clocks and resource label treatment, mixed groups and the new small-window checks.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 76, R10. HEAD matched `73bb02632cd257be3f8cf084bdfb46e630952472`. All seven files matched manifest SHA-256 `06f95997f30601ffaa971bb7b48cd6f3a86ef88a1c60a2b29215500e16c8f79e`. Comparing with pre53b reproduced patch SHA-256 `db47f4a71b98285ba3ea10428922d3bf467d89452b7d7271346b9081870a8886`.

**F78. A long group title can clip portraits and shift orders.** At 640×560 select 30 Elite Throwing Axemen. The heading from `src/ui/hud/displayNames/entityNames.ts:185` exceeds the measured 200px column even after letter spacing. The new layout assumes one line at `src/hudAtelier.css:324–335` but inherits the two-line clamp at `src/hudCommandPanel.css:840`. Five portrait rows need 148px, the heading and activity 59px, and the row gap, frame and padding another 12px. That totals 219px inside a 202px panel. The last row extends below the panel and the stance controls can move when 29 survivors become 28 and the portraits lose a row. The 60-unit case needs 213px. Hold the compact name to one line with its existing tooltip or reserve room for both. Assert visible panel bounds, hit targets and stable commands for a long name. The current Militia test compares portraits to the grid itself and the supplied sweep uses short names.

No other material finding. Supplied Chromium and WebKit probes and captures show readable compact resources, worker counts, speed and both clocks with the menu pinned. Static review only. I ran no browser or project tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F78 | A long group title can push portraits and stance orders out of view. | Accepted. With an extra line the largest grid exceeds the band. | Keep the full title in the tooltip and exercise long text in the narrow layout. |

## Verification

The initial three failures measured 153px of strip overflow, a 0px group title and a 51px title. The revised layout passed all five focused tests, the 104-case browser run, 38 UI tests, lint and build. Chromium and WebKit showed both clocks alongside the resource totals in the size sweep. The geometry sweep covered 108 group layouts with short names.

## Round outcome

Counters accepted. Recheck F78 on its own.
