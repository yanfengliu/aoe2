# Review 180: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/traders149.patch` has SHA-256 `989f01f9c30bf6d9c900c0151f2dce39e81a8d4c9a2be8bd72659012951a98a4`.

## Reviewers and coverage

Codex review_whole rechecked F98 on all three wheel pairs, plus the new cargo, material and lining.

## Reports

### Codex review_whole

**Changes requested. F98 resolved.** Work 156 round 180, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 13 files and manifest SHA-256 `74f34f7f1677543dbbe445fa3e7cc072825c3b18170799c73a8a470805b133f1`. Comparing pre149 with those files reproduced patch SHA-256 `989f01f9c30bf6d9c900c0151f2dce39e81a8d4c9a2be8bd72659012951a98a4`.

**F99 — One parcel binding and the canvas parcel render as wood.** `scripts/foundry/tradeCart.mjs:17–18` assigns swatches before the donor colors are baked. `src/rendering/foundry/surfaceTypes.ts:103–105` matches only exact swatches. On the packed parcel, the band at X −0.156 to −0.123 relative to the bed is 0x4c3424 leather. Its mirror is 0x4b3324 wood. The parcel itself is 0xbb935b and the expected 0xd2ad79 is absent. Preserve the intended finish across the imported colors. Verify both matching bands and the parcel individually. The whole-cart set at `tests/rendering/tradeGoods.test.ts:14–18` passes with only one correct band.

All three axle meshes now span their hubs. The high pair adds 40 triangles. Only that pair and the cart changed. The assembled cart uses 9,188 triangles. The lined cover and team colors look consistent in the supplied comparisons. Logs show three initial failures, 916 focused passes, 67 browser passes and 60 matching bake entries. Static review only, with setup and HUD exports excluded. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F98 | The large wheel pair had no beam across the center. | Resolved. | A beam now crosses both hubs. The three meshes pass 198 upward and downward rays. |
| F99 | The parcel and one mirrored binding get a wood finish. | Accepted. | Normalize imported tints and check actual material assignments on both sides of the load before re-exporting the selection and setup images. |

## Verification

Three new test failures reproduced. 916 focused tests and 67 browser cases passed after the repair. TypeScript and ESLint passed after specifying a single material in each test mesh. All 60 file checks passed for the mesh rebuild. Of 19 paired captures, ten were identical. 177 models were unchanged. The separate preview export is pending. The previous Nomad comparison contained identical pictures. A fresh scratch export found 17 stale images.

## Round outcome

Changes requested for F99.
