# Review 113: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/shelter88.patch` has SHA-256 `030a5c7369932debf6609bff63b306eb49ac14f3113fa550e40da0b4c2db68be`.

## Reviewers and coverage

Codex review_whole checked sighting order, capacity and reservations in construction, the all-clear and replay compatibility.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 113, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and 12 files in manifest SHA-256 `84cc3f665561914997e7cf76a9abf7c6a72299b034f813184556704b14c41cba`. Comparing against pre88 reproduced patch SHA-256 `030a5c7369932debf6609bff63b306eb49ac14f3113fa550e40da0b4c2db68be`.

**F87 — Construction can interrupt shelter during grace.** At quiet intervals three and four, `aiSystemDefensePhase.ts:68–70` returns before reserving workers still walking in (lines 82–95). Claims are fresh every decision. With only the detouring villager outside, make an ordinary building affordable at interval three. The fallback in `aiSystemGating.ts:165–184` accepts any unclaimed non-builder, including this villager. Construction can now replace the shelter order before the all-clear. Reserve active responders throughout grace and test that funded case. The detour fixture starts with zero resources.

**F88 — Dock construction can conflict with the alarm or return order.** `aiSystem.ts:231–232` runs the ferry first. On a funded crossing without a Dock, `aiFerryPhase.ts:214–225` can claim the only positioned villager. The shelter loop checks live commands but ignores this pending claim (`aiSystemDefensePhase.ts:104–114`). On the all-clear, a sole inbound villager can likewise be picked by the ferry fallback and then receive the new move at line 91. The later command replaces the Dock build after placement. Resolve shelter and return-order reservations before the first builder selection in current games. Test a simultaneous crossing and alarm or release, keeping the legacy order intact.

Visible enemy priority, player capacity arithmetic and the legacy branch otherwise look consistent. The supplied logs show 87 focused and three self-play passes. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F87 | The construction fallback can take a responding worker during the quiet intervals. | Accepted. | Keep its reservation until the all-clear. Test a funded decision. |
| F88 | A pending Dock can conflict with a shelter order. | Accepted. | Resolve reservations before the first builder choice and test a simultaneous crossing request. |

## Verification

The quota, alarm, grace and civilization cases passed in 87 focused tests. The conquest and relic files passed on the all-clear change. The original detour test had no wood to exercise the competing build.

## Round outcome

Changes requested for F87 and F88.
