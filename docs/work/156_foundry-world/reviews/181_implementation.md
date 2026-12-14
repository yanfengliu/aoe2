# Review 181: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/previews149.patch` has SHA-256 `a1689b5b6bc5c69acc08d8011018b4b0130207abb27bdebe62408c905473f7fc`.

## Reviewers and coverage

Codex review_whole checked F99 on the parcel and the two bindings, the checked-in images against the affected list, the read-only mode, invalid target handling and the repeat export.

## Reports

### Codex review_whole

**Approved. F99 resolved.** Work 156 round 181, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 26 files and manifest SHA-256 `23050d4516bb589cafbe4ff6f2f6f36d95325f147ea17ad449d5d0a6631b6cf4`. Comparing pre149p with those files, including both hashes for every changed WebP, reproduced patch SHA-256 `a1689b5b6bc5c69acc08d8011018b4b0130207abb27bdebe62408c905473f7fc`.

Both indexed parcel bindings now use leather and the parcel uses cloth. The cart’s geometry, team masks and ambient shading are unchanged. The regression checks each side independently. All 17 files reported stale match the exact set refreshed. The two type indices, neutral overlay and facade sheet remained byte-identical. I inspected the HUD and Nomad comparisons. The checker validates mixed target lists before saving, compares missing or differing files together and skips output writes in check mode.

Static review only. Supplied logs show the original parcel failure, unchanged outputs during verification, a clean local comparison, nine scenes matching in both orders, 1,016 focused passes, 100 browser passes and 60 matching bake entries. Pixel equality is local to the renderer. I ran no tests or exports.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F99 | The donor’s vertex colors shifted both bindings and the parcel away from their intended finishes. | Resolved. | Normalize the imported marks and verify both leather straps and the cloth beneath them on decoded geometry. |

## Verification

A new material test reproduced wood in place of the canvas. The verifier reported 17 stale previews without changing any of the 21 files. The combined refresh changed those 17. All local images and lookup tables matched on a fresh rendering. All nine scenes matched in both export orders. 60 file digests matched across a mesh bake. TypeScript, lint, 1016 focused tests, 100 browser cases and 23 screenshot pairs passed. Setup changes were confined to the illustrations. Of the packed models only the cart changed, with 178 unchanged.

## Round outcome

Approved.
