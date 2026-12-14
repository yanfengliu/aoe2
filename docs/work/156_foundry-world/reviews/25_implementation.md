# Review 25: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/hud16.patch` has SHA-256 `cdec93944c72852124ba645ced9b29652b1a6f26fcf76ee74137344234e7ab2f`.

## Reviewers and coverage

Codex review_io verified compact touch targets, timer teardown, repeated responses, the raid driver and the boot texture expectation.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_io

Approve the bounded HUD16 changes. No material new findings. Verified main 73bb02632cd257be3f8cf084bdfb46e630952472, tmp/foundry-review/hud16.patch SHA-256 cdec93944c72852124ba645ced9b29652b1a6f26fcf76ee74137344234e7ab2f and all 12 patch postimage identifiers.

- src/hudAtelier.css:360–417 keeps the fixed selection band from hudCommandPanel.css. The transparent compact wrapper passes input to the map while painted direct children opt back into hit testing. Train, research and queue panels retain their existing layout. Inspected the 800px and 1056px command, gap and queue assertions alongside the painted-surface and band checks.
- src/ui/hud/toast.ts:43–92 replaces only matching active untyped replies and keeps separate alert ticks and successes. Clearing cancels active and fading timers and resets counts. src/app/bootstrap/createApp.ts:260,418–421 and createHudController.ts:264 wire this to load, replay transitions and teardown.
- tests/browser/attack-warning.spec.ts:77–80,189–208 detects refused stepping, releases the menu pause and checks old and new world warnings. tests/browser/voxel-renderer.spec.ts:98–110 accounts for the single shared contact texture on the default sun-shadow path, consistent with GroundContacts.ts and WorldModels.ts.

Static review only. No tests, browser, build or gates run. Actual hit targets, positions, raid timing and GPU counts remain for integrated checks. The texture assertion covers the default boot scene, without forced tier overrides or an army-size comparison.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No new finding | See the reviewer’s scope above | No change |

## Verification

The original compact card left 15px free beside its deck. Tests failed at 800px and 1056px. A 60-case browser run then showed a 12px overflow for all villagers and 8px for the mixed selection at 800 and 1024. With corrected group spacing, 92 Chromium tests passed. They include 60 portraits, hit testing of painted cards and open map, long queues, tick-specific attacks, loading and replay. The test driver explicitly dismisses the menu, checks every 10-tick request and finds the raid after loading. Another 35 tests passed for notifications and app lifecycle. Before and after captures changed only region x=816–1055 y=87–253 for a triple refusal at 1056×720. The compact spacing change left the 800×600 town card and 1440×900 villager card pixel-identical.

## Round outcome

Approved for this scope.
