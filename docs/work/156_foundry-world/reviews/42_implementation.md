# Review 42: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/pose28r.patch` has SHA-256 `c696e9c2506fffc65b21511b080551fdb1cea5660c057942e64568453a55a7c2`.

## Reviewers and coverage

Codex review_whole checked only the motion repair from round 41.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 42, R10 recheck limited to the round 41 motion finding.

`displayedUnitSpacing.ts:7–15,206–211` associates shifted views with the original interpolated sample by weak reference. `aoeVoxelEntityPrep.ts:260–292` uses that sample only for live unit animation. Mesh placement and pose reuse still use the displayed entity. `displayedUnitSpacing.test.ts:113–136` exercises multiple displaced frames through the preparer, checking stationary work, attack facing, moving neighbour and displayed identity.

Patch and manifest hashes matched. All three files matched directly and after in-memory reconstruction from `pre28r`. The supplied logs show both exact failures before repair, then all nine spacing tests and 135 focused tests passing. Static review only. Click and frame-step logs predate the repair.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F66 | Visual separation should preserve stationary work and facing. | Resolved. | Both cases exercise smoothing and animation preparation. |

## Verification

135 focused tests and 42 browser tests passed. Side views confirmed the builder retained a work pose and exposed a separate fault in the sampled armature.

## Round outcome

Approved. The art pipeline follow-up checks the baked poses separately.
