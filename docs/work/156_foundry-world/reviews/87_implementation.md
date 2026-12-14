# Review 87: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/engine63.patch` has SHA-256 `eab605138db68654980fa01638426c31c88015c727ba2f179e4eeb8222485534`.

## Reviewers and coverage

Codex review_whole checked the retained runtime update, the lockfile, the pin and the garrison replay regression.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 87, R10. No material findings in the engine upgrade. HEAD matched `73bb02632cd257be3f8cf084bdfb46e630952472`. All five files matched manifest SHA-256 `13e7a444f6868078c73315f3d845107b057a9d756fdeaa907217e1018a80d5bf`. Comparing against pre63 reproduced patch SHA-256 `eab605138db68654980fa01638426c31c88015c727ba2f179e4eeb8222485534`.

The dependency, lockfile and pin agree on 2.13.1 at `36c350fae0da7e222d1ac1f50ae69a9814f400cf`. The local archive matched its SHA-512 integrity and all 442 packaged files matched the installed engine. The reader now sorts changed component rows by numeric entity ID. The regression forces replay from tick changes and compares both position and sight order. The previous install appended villager 2205. The supplied logs show the regression and 347 targeted checks passing, with 417 paired checkpoints over 26,449 ticks across eight scenarios.

Static review only. I ran no tests and did not query remote CI. This review covers ordering. The separately identified missing game mutations remain outside its scope.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The new regression failed on 2.9.0 and passed on 2.13.1. Both audits, the Node and browser entry point checks, TypeScript, the production build, 347 integration and replay tests, and 15 browser checks passed. Alternating the order of the two installations in 64-tick blocks gave identical saved worlds and views at 417 checkpoints across eight games.

## Round outcome

Approved. The next change handles values the game mutates without telling the recorder.
