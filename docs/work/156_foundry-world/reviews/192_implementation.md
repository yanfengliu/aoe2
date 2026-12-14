# Review 192: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/windmill160.patch` has SHA-256 `da957da5847236add50c29a8337dd45762598e81c06aca4b2a5265c25d7e7984`.

## Reviewers and coverage

Codex review_whole checked the gallery, moving parts, fastenings, gameplay and setup transforms, scene exports and test coverage.

## Reports

### Codex review_whole

**Changes requested.** Work 156 round 192, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 23 files and manifest SHA-256 `ec435bc372565546dec4699511d84222989191ddf6cf957c4c062b20f1759a92`. Comparing pre160 with the files and WebP hashes reproduced patch SHA-256 `da957da5847236add50c29a8337dd45762598e81c06aca4b2a5265c25d7e7984`.

**F101 — Adjacent mills swing through each other.** `scripts/foundry/sailcloth.mjs:15–17` extends the spar to 1.56. `src/rendering/foundry/windshaft.ts:27–32` scales by tower dimensions alone. Place two Western mills on level ground centered at (3, 8) and (5, 8). Their legal 2×2 lots touch. At 741 ms the common spin cancels the baked 0.32 rad pitch in the image plane. Packed spar tips reach x = 4.140 and 3.860, overlapping by 0.28 tiles at the same height and depth. The previous Western rotor radius was 0.998. Limit the swept radius to just under half a lot, retaining shaft contact, and check the outermost packed vertex across the six regional scales. The current single-mill tests cannot catch this.

F100 is resolved. The minimum gallery clearance exceeds 0.092 tiles. The hub sits on the axle in play and setup. Only mill and sails changed in the affected packs, totaling 10,942 triangles with owner trim and distinct cloth, wood and metal. Static review of sources, packed data, captures and logs found 63 matching bake entries, 992 unit and 65 browser passes and stable exports. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
F101. The lower sail clears the balcony, but horizontal spars on adjoining mills cross by 0.28 tiles. Reproduced at 741 ms on a pair of two-tile lots. Check the entire swept volume.

## Verification

The two failing original tests now pass. The preview, order and mesh checks passed, as did 992 tests, 65 browser tests, lint and types. The narrow bench held 60 FPS and the village ran at 59.2 FPS.

## Round outcome

Changes requested. Address F101 before proceeding.
