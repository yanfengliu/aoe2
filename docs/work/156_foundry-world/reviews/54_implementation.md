# Review 54: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/routes37.patch` has SHA-256 `f0d6c292a917428bef0d4beca967675e4e5b2c3afce17757d1df2850ca836e4d`.

## Reviewers and coverage

Codex review_whole checked only F70, F71 and their tests.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 54, R10. F70 and F71 are resolved. The shared activity reader now includes fishing ships on gathering and deposit trips. It checks the standing route only for attack-move legs, so a fight still names the target and a manual move ends the patrol label.

The regression tests cover both display modes, order changes and combat resumption. The supplied comparison shows the corrected labels. I found the three failing cases in `label37r-red.log` and all 81 passes in `test37r.log`.

Both supplied hashes matched. All eight files reconstructed from pre37r match the manifest and checkout. Static recheck only. Patch SHA-256 `f0d6c292a917428bef0d4beca967675e4e5b2c3afce17757d1df2850ca836e4d`.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F70 | Working ship shown as idle. | Fixed. | Gathering, drop-off and group labels verified. |
| F71 | Active patrol loses its label. | Fixed. | Keep the route during combat, report combat while engaged and drop the route on manual move. |

## Verification

Three new cases failed on the prior tree. All 81 focused tests, type checks, lint and the build passed after the change. Eight paired views covered ship work, patrol and combat. The regular attack move and active combat matched exactly. On the dock return frame the diff also found a few changes in the edge of the portrait and build icon inside the HUD. The world matched.

## Round outcome

Approved.
