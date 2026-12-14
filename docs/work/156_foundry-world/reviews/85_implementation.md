# Review 85: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/facets60.patch` has SHA-256 `a46d22111de467f6a453209d442d9e635225b47c8e959cf88caa708ef10cc902`.

## Reviewers and coverage

Codex review_whole checked the new mesh, instancing, fog boundaries and regression coverage.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 85, R10. No material findings. HEAD matched `73bb02632cd257be3f8cf084bdfb46e630952472`. All ten files matched manifest SHA-256 `0b33fb9b800f086bd79a6e70268d437c03de6c19e10db748b1657c38dc4cf8c3`. Comparing against pre60 including the new mesh reproduced patch SHA-256 `a46d22111de467f6a453209d442d9e635225b47c8e959cf88caa708ef10cc902`.

The nine-triangle mesh has a centered pivot, separate face normals and independent snapshot buffers. Its static terrain batch replaces the old cube batch and reuses the matte material. Three geometries, six materials and twelve standing batches agree with the browser metric. Visible cell filtering, shroud shading, sparse opaque updates, epoch resets and picking remain consistent.

The supplied sweep checked 11,082 stacked stones and the comparison shows the new silhouettes. Logs show 807 renderer checks and 16 focused checks passing. The browser run had one stale geometry count and all nine rechecks passed after correction. Static review only. I ran no tests or performance measurements.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

807 renderer and architecture tests passed. The initial 21 browser cases caught a stale geometry count. The corrected browser test still requires 12 batches and six materials. All nine renderer and water checks then passed. The final 16 terrain tests check support, bounds, normals and buffer isolation.

## Round outcome

Approved.
