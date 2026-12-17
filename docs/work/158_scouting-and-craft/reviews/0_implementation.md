# Review 0: implementation

## Target

Game changes from `6cc98adb5504165e7dd33a4c7b36d5e723d5308f` to `8911241671c2e24e5824bef2bc6f3c8f484082ab` on main. These reviews cover the graphics and replay changes. Opponent decisions and subsequent fixes have separate checks.

## Reviewers and coverage

Two independent read-only Codex reviewers inspected the exact range. They ran local probes. The coordinator owns the rendering comparisons, match checks and full gates. No external vendor reviewed this round.

## Reports

### Codex settlement_structure_review

Independent R10 review of `6cc98adb5504165e7dd33a4c7b36d5e723d5308f..8911241671c2e24e5824bef2bc6f3c8f484082ab`

- **Material — owner colors disappear under damage.** `breakBuilding.ts:111–147` can remove every marked face. `material.ts:34–36` applies owner color solely through heraldry. In isometric `WorldModels`, the tested house and mill both lost all indexed heraldry at 26% HP. Fifteen previously marked models lost it at some damage level. Preserve a visible low-mounted marking and test damaged variants against `design/spec-final.md:2146`.
- **Material — software shadows survive collapse.** `buildingShape.ts:180–181,197` clips only for construction. Six buildings cast identical projected shadows at full and 5% HP. The Town Center fell from 4.32 to 2.03 units while all 18 shadow matrices stayed identical. Adjust the lightweight profile for damage and test repair.
- **Minor — debris crosses plot edges.** `damageDebris.ts:101–104,125–130` omits radius clearance. A stone bend’s rubble reached 0.5231 tiles from center and a stone pier’s reached 0.5146 on half-tile lots.

Read-only review covered health, progress, fog, repair, picking and tests. In-memory probes inspected 63 models and confirmed repair restored original geometry. Scenery buffers reached 94 MiB after sampling all western building types and selected damage stages. Cache entries persist until disposal. No browser, GPU profiling or full gates ran.

### Codex replay_game_review

Reviewed `6cc98adb5504165e7dd33a4c7b36d5e723d5308f..8911241671c2e24e5824bef2bc6f3c8f484082ab` against civ-engine `eb3b741bac6a83356a296e401c710337b2975d9f`.

**Material finding.** Opening a replay now expands and retains every compressed tick. Engine `src/session-replayer.ts:92` calls `src/session-continuity.ts:40–46`, where reading `diff.tick` triggers the game’s full `structuredClone` in `src/game/recording/recordedRows.ts:83–94`. An in-memory reproduction using the exact game function and installed engine cloned all 1,024 diffs at construction, retaining 17.1 MB for a shared 128-row fixture before any seek. Preserve lazy bodies while validating the actual diff tick. Add a test for zero body reads during construction and ordinary verification, plus detached edits and mismatched tick rejection.

**Minor finding.** `scripts/captureMapScreenshot.mjs:124` omits the fixed-port client for setup captures. `scripts/captureSetupMap.mjs:19` uses Playwright’s separate API request socket, which can still fail under port exhaustion.

Reviewed CLI verdicts, coverage, submission identity, trace reporting, tests, dependency locks and capture cleanup. `node scripts/check-engine.mjs` passed. Node and browser exports reported 2.15.8 and Vite reported 6.4.6. No browser, full gates or AI review performed.

## Findings and disposition

- F0. Accepted. `df961d84d242c2eb8e1aa0550be3fbf28ca3911e` leaves the replay header available and copies a section only when the reader first inspects it.

- F1. Accepted. The plot boundary includes the stone or beam radius in `2fbade2992d0c64d6044cb48eb31b77f55ae88f8`.
- F2. Accepted. `cc4b439549db128871a424138964142ad6bb2b7a` restores torn colours when the original faces disappear. The follow-up also checks occlusion.
- F3. Accepted. `8ed9b6248aea5b9830399b6c74e7011f62ab1dba` measures the remaining indexed triangles for fallback shadows.
- F4. Accepted. `1214b2ae661a1bf4d0aa1fd03880b4b633b983c6` sends the map preview freshness read through the same optional connection.

## Verification

The coordinator checked the repairs above with affected tests, architecture, typecheck and lint. The recorded 36,099-tick match passed ordinary verification on the matching game source before and after F0. Both runs used civ-engine 2.15.8. After parsing, opening the replay took 12,611 ms before and 164 ms after on this machine. The measured retained heap increase dropped from about 1,702 MB to 69 MB. Each measurement was a single run. This excludes the cost of reading the original file and inspecting every section explicitly.

The debris, colours and shadow changes have six, fifteen and eight paired captures respectively. The simplified shadow comparisons include an unchanged healthy village and an unchanged hardware render. A real setup capture selected Arena on one observed TCP connection. Full integrated gates are separate.

## Round outcome

The first repairs passed their checks. [Integration review](2_integration.md) covers the remaining visibility issue and the independent checks.
