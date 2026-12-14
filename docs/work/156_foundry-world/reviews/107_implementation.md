# Review 107: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/supply82.patch` has SHA-256 `fed9f8c3d2ecfbbdf71ea9db73f9ec28d660f3caa30f60b9c7bbd92020327383`.

## Reviewers and coverage

Codex review_whole rechecked F84 and the effects of enabling direct model picks from the current replay perspective.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested for a side effect of the F84 repair.** Work 156 round 107, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all nine targets in manifest SHA-256 `61cc04d6b4bfa881516bb97dc9ccfa909c6a3ef69b9bf2a417a92e4ce3d5d16a`. Comparing against pre82 reproduced patch SHA-256 `fed9f8c3d2ecfbbdf71ea9db73f9ec28d660f3caa30f60b9c7bbd92020327383`.

The selected berry card now hides in live and replay fog, retains the reference and restores the current amount on return. However, `makeReplayBridge.ts:295–301` newly permits direct picks of all models outside player 1 sight. Pick an unseen-by-player-1 Town Center under player 2 fog and switch back. The reference survives, but lines 256–264 mask only single units and selections with a resource amount. A Town Center has no resource amount, so its current health and garrison remain visible through fog (`selectionStateOps.ts:281–296,312`, `selectionEntityDetails.ts:116,130`). Apply the same projection check to every single replay card. Cover that direct pick, switch and return.

The supplied logs show three failing unit cases and a browser failure before repair, then 978 unit and 76 browser passes. I inspected fog82a.png. Static recheck only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F84 | Selected supply behind fog. | Closed. | The card is absent outside sight and returns with the correct amount. |
| F85 | The new direct pick also allows a Town Center, whose card stays open when changing to a perspective without sight. | Accepted. | Check all single replay cards against the active projection. |

## Verification

Three failing unit cases and a failing browser case preceded the fix. The focused suites passed 978 unit and 76 browser tests. Checks include an allied resource, live loss of sight, hidden replay seek, return and a click in player two’s base. The ten visual pairs showed changes only on the four hidden cards. Type checking and focused lint passed.

## Round outcome

F84 resolved. Address the missed building case in the direct replay selection path.
