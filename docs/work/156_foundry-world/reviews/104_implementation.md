# Review 104: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/shadows78.patch` has SHA-256 `669e42900ebf3811ec1be4b430a00a143d2f3f6d30b3d482692c6c6a85c42dc3`.

## Reviewers and coverage

Codex review_whole checked the ordered mesh, adapter boundary, resource budgets, rollback and checks against the external presenter.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 104, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and all 14 targets in manifest SHA-256 `a470372c8c85216ab4fc7ab1e69a962f3cf21c46814eb59629c178697a0e9814`. Comparing against pre78 reproduced patch SHA-256 `669e42900ebf3811ec1be4b430a00a143d2f3f6d30b3d482692c6c6a85c42dc3`.

No material findings. Only the built-in renderer separates the wedge batch. Injected runtimes retain the full detached snapshot. The stream preserves corner order, linear tint, face passes, depth state and sort bounds. The accepted frame stages its own shadow reference, restored on rollback. Empty frames clear the draw range, tier changes invalidate retained parts, and growth and disposal release geometry. The two scene budgets now include the projected triangles alongside the eleven lanes.

Both new comparisons first failed. Supplied logs show 833 unit and 34 browser passes, including context recovery. Both card hashes occurred in each build. Static review only. I ran no tests or captures.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | The game exposes projected triangles separately so both original scene budgets still count those submissions. |

## Verification

Two failing renderer tests on the baseline and two missing counters reproduced before repair. All 833 rendering tests and 34 browser cases passed, including device recovery and the SwiftShader ground gate. TypeScript, Vite, ESLint and whitespace checks passed. Six paired production runs per view gave 32–35% lower frame times on the opening and 44–46% lower in a busy town. Each of five world image pairs was byte-identical. Fourteen maintained scene comparisons found only 31 changed card edge pixels in one view. Repeating that scene 24 times reproduced each of the two image hashes in each build.

## Round outcome

Approved.
