# Review 167: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/pilgrims138.patch` has SHA-256 `e898230e8dce3602674531c3c623b25768bb07e03534e833022ac5e40bc87093`.

## Reviewers and coverage

Codex review_whole checked joint layout, grounded stride, garment clearance, seated poses, presentation determinism and regression coverage.

## Reports

### Codex review_whole

**Approved.** Work 156 round 167, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 17 paths and manifest SHA-256 `327092f6dce727b23e0543e44066803cd4325d3a82a7ca94e412bf1185c4ec10`. Comparing pre138 with those files reproduced patch SHA-256 `e898230e8dce3602674531c3c623b25768bb07e03534e833022ac5e40bc87093`.

No material findings. Only friar (Monk) and monk (Missionary) changed by model ID. The offline arm solve uses the same stride as the renderer. All eight robe pivots and the hand attachment contribute to both meshes. All 24 walking samples vary at every pivot, within the 32-joint limit. The mounted body retains its saddle fit. Both models retain all 47 sole anchors, and dye stays on cloth. Clip sampling uses the existing pose atlas with no additional runtime state.

Static review only. I checked the supplied motion frame and two game views. Regression tests cover the staff support interval, sleeve separation, front and rear ankle clearance through 48 walking phases, repeat sampling of the censer and the full mounted roster. Logs show five initial failures, two heel failures, 639 focused passes, 66 browser passes and 57 matching bake entries. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

All 639 focused tests and 66 browser scenarios passed. Typecheck, lint, the production build and all 57 pack comparisons passed. The two new outfits changed only friar and monk among 171 models. Of 30 paired captures, 18 were identical. The other differences followed the two costumes and their shadows. Checked motion with the camera study and sampled 48 walking poses.

## Round outcome

Approved.
