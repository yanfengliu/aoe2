# Review 43: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/poses29.patch` has SHA-256 `1dcd4333a09c4cfe731c50ad708b050fb812c81c58f2cfa2fe901bc3bf2f9847`.

## Reviewers and coverage

Codex review_whole checked sampled human poses, work clips and their selection.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 43, R10, poses29 only.

- **Medium.** `src/rendering/foundry/WorldModels.ts:162–165,201–207` hides the work verb from clip selection during a hit but still calculates gathering weight and attaches equipment from the original verb. A hunter can strike and immediately gather the carcass (`attackCommandStep.ts:261,279–280`, `entityReadProbes.ts:72–82`). At rest, foraging forces the strike weight to 1 even late in recovery and attaches a fruit basket to the striking hand. In the packed villager and farmer clips the hand reaches 91% of head height at attack phase 0.55, versus 64% in harvest. Gate work weight and equipment with the same effective verb used to pick the clip. Compare simultaneous attack and foraging with attack alone at partial recovery, then check the basket and picking hand when the strike ends.

I verified both hashes and all 11 files against the checkout and an in-memory reconstruction from `pre29`. The four actor manifests also match the supplied second bake. Only 17 action clips changed and six worker clips were added. Geometry, sockets, idle, walks and riding clips are unchanged. The bake restores bone quaternions after each procedural sample. Runtime selects predecoded clips through the existing atlas. I inspected all four comparisons and the supplied logs reporting 304 focused and 49 browser passes. No independent run or bake.

Patch SHA-256 `1dcd4333a09c4cfe731c50ad708b050fb812c81c58f2cfa2fe901bc3bf2f9847`.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F67 | A hunter can start gathering before the hit animation ends. | Accepted. Equipment and weight still came from the new job. | Round 44 uses the same precedence for clip, weight and outfit. |

## Verification

The original rig failed head and hand tests. After correction two groups of five maintained comparisons showed changes only on working and active actors. The idle opening was identical. All 304 focused tests and 49 browser tests passed. A second bake reproduced all ten packs, the registry and credits exactly.

## Round outcome

Changes requested. See round 44.
