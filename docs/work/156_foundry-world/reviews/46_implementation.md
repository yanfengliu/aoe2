# Review 46: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/bank32.patch` has SHA-256 `8641a190094fdd2148ee6f33a91997aa0f4e48978b78629939bc496702f207a8`.

## Reviewers and coverage

Codex review_whole checked the worker and tool poses, packed tracks, terrain faces, visibility and tests.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 46, R10. No material regression found in the work grips or Natural banks.

Both supplied hashes matched. All eight files reconstructed in memory from pre31/pre32 matched the manifest and checkout at 73bb0263. Patch SHA-256 `8641a190094fdd2148ee6f33a91997aa0f4e48978b78629939bc496702f207a8`.

The tool offsets account for packing and rotation at the wrist. The matron keeps her embedded basket and opposite tool socket. Only fruitBasket geometry and the farmer and villager harvest tracks changed in the baked data. The grip tests sample deformed palms through 20 phases. One nonblocking gap in `tests/rendering/foundryRoster.test.ts` is that a basket shifted sideways away from the body could still pass its height and clearance checks.

Both ground tiers preserve the original fog multiplier after bank coloring, including zero for unknown cells. The bank reuses existing samples. The browser contract checks the active tier, unknown pixels, land and water colors and depth falloff. I inspected both supplied comparison images. Static review only, with no independent test run or GPU measurement.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. The basket height and body clearance could both pass with a lateral translation. | Accepted as a test gap. | Add an independent handle contact check with the next geometry tests. |

## Verification

Before the grip repair, the tests found detached props. They now check 220 poses. All 299 focused checks passed. The first motion trial grazed the body. The adjusted reach cleared all 60 measured samples. Before the bank change, both terrain tiers failed the new browser test. Forty focused tests and all seven terrain browser checks passed with the finished banks. The default view took 0.827 times the alternate style’s frame cost on SwiftShader. The seven paired captures included four map edges. The three controls, including the alternate style, were pixel-identical.

## Round outcome

Approved.
