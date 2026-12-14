# Review 86: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/ripples61.patch` has SHA-256 `da6208a4af2a708ad0132b8c3086c7c29b7732bc496191859bb415a7aad7fe5c`.

## Reviewers and coverage

Codex review_whole checked the shared ripple, the rename of the mesh builder, lighting at unknown ground and the regression tests.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 86, R10. No material findings. HEAD matched `73bb02632cd257be3f8cf084bdfb46e630952472`. All nine files matched manifest SHA-256 `34ebbaba7b044632b309b444629367b75429f85cc2af4f6e177b33b60cbd6238`. Comparing against pre61 including the renamed geometry source reproduced patch SHA-256 `da6208a4af2a708ad0132b8c3086c7c29b7732bc496191859bb415a7aad7fe5c`.

The two water batches share one eight-triangle mesh. Bounds and animation leave room inside the cell. Four geometries, six materials and twelve standing batches preserve the animation budget. Shroud changes rebuild dimensions from the original recipe, retain positive scale and phase, and flow through the existing sparse updates and epoch resets. Lost sight removes the details.

The supplied logs show the initial crossing regression, 29 geometry and adapter checks, 38 fog and update checks and 15 browser checks passing on their respective green runs. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

29 mesh and adapter checks, 38 terrain and visibility checks and 15 browser checks passed. In the narrow crossing the peak luma at (891, 555) fell from 220 to 39. At (183, 202) the open water remained at 252. Ten paired captures kept the minimap unchanged.

## Round outcome

Approved.
