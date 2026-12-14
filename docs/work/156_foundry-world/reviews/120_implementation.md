# Review 120: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/waves94.patch` has SHA-256 `be5984a283cacad1f6c508d75037ef0a12231136bb7b52de0e9cf874b5eae863`.

## Reviewers and coverage

Codex review_whole checked the surface, sight, rewind, rollback and removal of per-tile white lines.

## Reports

### Codex review_whole

**Approved.** Work 156 round 120, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and 32 files in manifest SHA-256 `971678d54d5e5365058e7662957c6ee89c85c67afcdd7ff339f35c477a784081`. Comparing against pre94, including the deleted water detail module, reproduced patch SHA-256 `be5984a283cacad1f6c508d75037ef0a12231136bb7b52de0e9cf874b5eae863`.

No material findings. Both shader tiers exclude unknown terrain, apply fog to the lit surface and derive depth from projected land. The old open-water line geometry and both draw lanes are gone. Wave phase follows displayed time across seeks, while rollback restores the coast texture, its bytes and the prior clock. Ground picking stays planar.

The supplied logs show 131 focused and 20 browser passes. Coverage includes seek and pause, fog-only updates, map replacement and rollback, and zero water instances. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The seaState suite began red. All 131 focused checks and 20 browser tests passed. Each of the 276 game frames in the two crossings was distinct. Hardware opening draws fell from 10 to 8 and software from 9 to 7. Texture count rose by one on both paths. Frame rates are checked separately.

## Round outcome

Approved.
