# Review 118: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/moves92.patch` has SHA-256 `fa03f36868e72bc851512ceb28863dce9eeb0319250401b8b0d8a2722c02f1b8`.

## Reviewers and coverage

Codex review_whole checked traffic bookkeeping, the first mover, waiting, starvation relief and replay equivalence.

## Reports

### Codex review_whole

**Approved.** Work 156 round 118, R10. Verified HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and six files in manifest SHA-256 `90a235abf06d04c468af5d0a49b72c659bbffe09d65e72edce20f589c73c6810`. Comparing against pre92 reproduced patch SHA-256 `fa03f36868e72bc851512ceb28863dce9eeb0319250401b8b0d8a2722c02f1b8`.

No material findings. The first caller contributes its updated progress clock to the snapshot before recording the attempted direction. Contenders read the same election clocks. Waiting and standalone calls still publish directly. The bridge commits admitted traffic fields with position and carry even on fractional steps.

Supplied evidence shows 525 relief admissions with zero phantom admissions. The 420-tick saves match with 4,563 steps and 44,442 versus 30,256 transform writes. Both run orders matched at all nine checkpoints apiece. These comparisons support state equivalence for the sampled segments. Static review only. I ran no tests or replays.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The write-count test first found 38 extra writes. All 35 focused and 49 wider checks passed, including traffic relief. Writes fell from 44,442 to 30,256 in 420 ticks with identical saves. Both orders of the 1,800-tick comparison agreed on every state. TypeScript and ESLint passed.

## Round outcome

Approved.
