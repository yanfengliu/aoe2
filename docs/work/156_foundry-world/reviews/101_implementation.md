# Review 101: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/focus76b.patch` has SHA-256 `6b9eb6404ed717f7446333504d328a93d7ec441e1797ce54a5480ff846fb597e`.

## Reviewers and coverage

Codex review_whole rechecked only F81 and F82 and their browser regressions.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved. F81 and F82 resolved.** Work 156 round 101, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all seven targets in manifest SHA-256 `25f53fc1919e60f8549826027c4c5b723c25c95dd68bdf10d8efab74ec3ec34a`. Comparing against pre76b reproduced patch SHA-256 `6b9eb6404ed717f7446333504d328a93d7ec441e1797ce54a5480ff846fb597e`.

F81. A replay body pick checks the current projection and generation before selecting the fog owner's unit by reference. The test picks a player 2 villager absent from player 1's view, follows it through End and verifies the card and grid disappear on returning to player 1.

F82. Both F2 views now use the first eligible projected unit in selection order. The browser checks sheep alone and both mixed orders, preserving the selected IDs. The supplied images show the same villager in both orders.

Both original failures appear in pt76d.log. The supplied green logs show 611 unit and 35 browser passes. Static recheck only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F81 | Player 2 could see but could not inspect a villager. | Fixed. | Check the current projection on replay picks and withdraw the card and sample when hidden. |
| F82 | Mixed selection order hid the worker. | Fixed. | Search the selection in order for the first visible unit belonging to the viewer. |

## Verification

Both cases failed in the browser before the fixes. On the production build, 611 unit, replay, input and architecture checks and 35 browser tests passed. The recheck includes live body clicks, mixed selection order and a second player’s replay pick across an End seek and visibility switch.

## Round outcome

Approved.
