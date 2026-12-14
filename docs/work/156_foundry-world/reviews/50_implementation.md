# Review 50: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/scenes35d.patch` has SHA-256 `94123bf8665b0262a8432740cf6e83bb1e26d89dbab242b70905fa0f725826b0`.

## Reviewers and coverage

Codex review_whole checked the four new compositions, materials, setup capture path and controls, and all seven regenerated images.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 50, R10. No material findings.

I inspected the nine setup captures and both comparison sheets. Arena’s open ring around a town is distinct from Fortress’s hilltop keep and gate. A visible channel separates the two settlements on Islands. Coastal has a single continuous shore. Labels and controls remain legible at 1366 × 768.

The offline renderer uses the game’s own meshes, seeded scenes and a per-scene palette. Setup keeps local WebPs and its existing runtime. The capture helper checks the served image against both source and build. The tests cover pairwise composition, the water channel and setup behavior. Supplied logs show seven browser and 22 focused passes.

Both supplied hashes and all 14 files matched pre35 plus the delta, including seven binary pairs. All nine delivered previews also match the supplied full export byte for byte. I reviewed the same-backend order check statically and did not rerun exports or tests. Patch SHA-256 `94123bf8665b0262a8432740cf6e83bb1e26d89dbab242b70905fa0f725826b0`.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | No additional review needed. |

## Verification

Arena and Fortress originally scored 0.935 in the grayscale comparison, and the Islands center crop contained no water. Both checks passed after the scene updates. Comparing full and reduced exports exposed a shared material cache. The check in npm run art:previews -- --check-order matched all nine files across fresh contexts in opposite drawing orders on this Mac. Three further images had small changes in their ground shading. Pixel diffs at 1366×768 stayed within the map picture. The Arena and Fortress pairs also passed at 800×600 and 1920×1080. The controls were unchanged.

The build, lint including script host globals, 22 focused tests and all seven setup browser cases passed. The backend comparison covers one browser and GPU. It does not promise identical encoding across graphics stacks.

## Round outcome

Approved.
