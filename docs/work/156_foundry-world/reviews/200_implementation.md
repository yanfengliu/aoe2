# Review 200: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/craft167.patch` has SHA-256 `bae9c046351a5f2cd930c9fad43664ba49330ebfa9d258f38c27eaba47873d83`.

## Reviewers and coverage

Codex review_whole checked the three workshop yards, adaptation, player colours, shared parts, geometry and regression coverage.

## Reports

### Codex review_whole

**Changes requested.** Work 156 round 200, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 25 paths and manifest SHA-256 `87a97567ff4978f65515561aac8538881800e5dcf7113666df1dcab97b642526`. Comparing pre167 with these files and WebP hashes reproduced patch SHA-256 `bae9c046351a5f2cd930c9fad43664ba49330ebfa9d258f38c27eaba47873d83`.

**F102 — Most forge bricks render with wood grain.** Of five chimney shades in `scripts/foundry/ironworks.mjs:12,25`, only `0x795141` is assigned stone in `src/rendering/foundry/surfaceTypes.ts:99–107`. The other four satisfy the wood fallback at line 179. The packed forge contains 840 of 1,056 brick triangles in these shades, including 48 of 64 brick vertices above y=2.01. This applies plank grain and stronger gloss across exposed masonry (`surfaceShader.ts:30,41,77`). The flue test filters out non-stone vertices at `tests/rendering/craftYards.test.ts:54`. Map all five forge brick shades to stone and assert their finishes before that filter.

No other material findings. Only forge, range and workshop changed among 33 packed models. Their 11,440, 11,712 and 11,416 triangles fit centered 3×3 plots. The supplied views show clear entrances, ownership marks and complete roofs. All 65 bake hashes matched. Logs show 1,220 unit and 70 browser passes, repeatable exports and stable sampled rates. Static review only. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F102 | Four brick shades reach the wood fallback. | Confirmed in 840 of 1,056 triangles. | Mark the five brick pigments as stone on the forge and verify every shade. |

## Verification

Five checks failed on the old yards. The owner-color test separately failed on the workshop. An initial build passed 1,219 of 1,220 tests. Added the matching banner to the second post. The following two runs passed 1,220 targeted tests, then 70 browser checks, types, and lint. The 21 paired views included six identical controls. Only the range, forge and workshop changed among the 181 meshes. The close view held 60 fps and the village 59.2 fps in both runs with the new artwork. Review found a material error beyond the original tests.

## Round outcome

Changes requested for F102.
