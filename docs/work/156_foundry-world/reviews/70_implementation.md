# Review 70: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/footing51.patch` has SHA-256 `182e47d557c86103db9d208f8dedf8fda09fca94aa0dc2321b765ab855181a71`.

## Reviewers and coverage

Codex review_whole checked bank movement, group spacing, visibility, hit consistency and rewind.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 70, R10. HEAD was `73bb02632cd257be3f8cf084bdfb46e630952472`. Both supplied hashes and six manifest entries matched. Comparing with pre51 reproduced patch SHA-256 `182e47d557c86103db9d208f8dedf8fda09fca94aa0dc2321b765ab855181a71`.

**F73. A spaced walker jumps at a bank seam.** In `src/rendering/shoreFooting.ts:25–44` the tile follows the original sample but the offsets include crowd spacing. Repeat the along-X test with mask 2, two villagers sharing every sample at y=5.75, IDs 1 and 9. Their first root has a stable (−.115,+.115) offset. As x approaches 6, u approaches .885 and v=.865, so the corner pulls x back another .414 tile. At x=6 the tile changes and that pull disappears instantly. Test both walkers across the seam and make the correction continuous without feeding it into travel history.

**F74. Crowds collapse at corners.** In `src/rendering/shoreFooting.ts:18–20,35–36`, both blocked axes compress the entire spacing range eightfold for the fixture at `tests/rendering/shoreFooting.test.ts:59–63`. All 16 roots fit inside 7.04 × 3.52 unzoomed pixels. For IDs 1 and 9 alone, the normal 14.72 px gap falls to 1.84 px, making individual figures hard to see and pick. Decimal uniqueness misses this. Preserve room along the bank and assert a useful projected gap for at least a pair on both terrain types.

Static review only. I checked the single-worker comparison, picking logs, sight filtering, reset paths and bounded terrain index. The supplied 845 rendering and 26 browser checks do not cover these combined cases. I ran no tests or experiments.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F73 | [A shared crossing](#reports) | Accepted. Offsets can jump as two workers cross a corner. | Test pairs at the seam and base the release on the original walk. |
| F74 | [Crew visibility](#reports) | Accepted. A unique coordinate does not guarantee a legible pair. | Hold a projected separation for both domains. |

## Verification

845 renderer and 26 browser tests passed. Real mouse and box selections found the expected woodcutter in the 50-minute save. Ten of thirteen captures were unchanged. The other three showed the worker and associated shadow. Review found the missing combined cases.

## Round outcome

Changes requested. A single follow-up covers F73 and F74.
