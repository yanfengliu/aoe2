# Review 11: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/models9.patch` has SHA-256 `12d8254546aca187670504d442d9b5f27008017ecda8494933c346cf1c9e384b`.

Local review input `tmp/foundry-review/art9.patch` has SHA-256 `006ccc7017cbb6d264ac91e77ce2eea607355ae4655bf739fab92577de64fd9b`.

## Reviewers and coverage

The independent reviewers repeated the exact failed interactions and asset checks. Codex review_models inspected presentation and Codex review_bake inspected art production.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_models

I approve the repairs to the five material findings and the direct-reset issue from my first review. Target was aoe2 main `73bb02632cd257be3f8cf084bdfb46e630952472` plus `tmp/foundry-review/models9.patch` (SHA-256 `12d8254546aca187670504d442d9b5f27008017ecda8494933c346cf1c9e384b`). I verified all 64 post-image hashes before rechecking the fixes.

- Picking uses the presented transforms and joint rows in `src/rendering/foundry/ModelSurfaces.ts:55–113`. My independent CPU projection found all 287 sampled visible surface points in the hit results. Each of the six original points selected and commanded the right entity. At (−176, 239) the controller now prioritizes bush #2168 over stone #2178, and villager #2205 gathered food after 20 steps of 100 ms.
- All 256 samples across 16 ships and 16 headings left more than four iso pixels between the meter and the model. The fishing ship’s bar moved to height 2.14 above a 1.89-high model. Switching the shadow map on and off took the fallback from 998 patches to zero and back to the identical set. I inspected the shared pose rows in the depth and color shaders.
- I projected the submitted triangles and checked frontmost samples for player dye. All 93 units, two additional villager variants, sheep, both walls and the fish trap had visible markings that differed between owners 1 and 2. All 16 ships had distinct projected silhouettes.
- Across the 650 ms strike cutoff, the boar, knight, militia and villager changed no sampled silhouette pixels. The largest body or hand matrix change was below 0.000001. Both wall types spanned a full tile along each run and both axes at a corner. The adapter cleared model and hit state on reset.

I inspected the regression tests and ran focused Node probes only. A final integration check with a stand-in runtime confirmed rollback, memory exclusion and moving-hand picking. At final hash verification, the owner had added the read-only shadow status and browser assertions in two files. I verified that was the only difference from the reviewed patch. No browser, GPU, FPS, gates or CI checks in this recheck. I made no checkout edits.

### Codex review_bake

**All three prior material findings are resolved.** I verified all 53 file blobs against `art9.patch` (SHA-256 `006ccc7017cbb6d264ac91e77ce2eea607355ae4655bf739fab92577de64fd9b`) on main at `73bb02632cd257be3f8cf084bdfb46e630952472` before and after the checks.

- **Roster.** The original draw probe at owner 1, id 2, default heading, 43 and 1279 ms now gives 93 distinct submissions for 93 units. The model and attachment lists alone also distinguish all 93. All five previous collisions disappeared, including Mameluke and Heavy Camel. The livery test now compares the submitted geometry counts and dyes for the whole roster.
- **Portraits.** I inspected the revised WebP and projected actual posed vertices with the portrait camera at 43 ms. The head socket now sits 54 pixels down the 120-pixel tile. Across all 41 standing portraits, zero of 31,172 head-dominant vertices fell outside the revised crop using projected geometry bounds to estimate the silhouette. Using the old formula on the same poses reproduced the 43 and 102 clipped vertices for the two Teutonic Knight portraits. Both helmets are fully visible on the new sheet. The generator checks head framing while baking. All 128 keys match in order.
- **Source pins.** Normal builds now check the digest through `readMesh` before cache insertion and before handing bytes to the parser. In a private temporary folder, an unpinned read skipped the download callback, a real source with one bit changed and header intact was refused without creating a file, a correct copy was cached and reused, and a corrupted cache hit failed before returning bytes. The final set check remains in place. The new pipeline test covers both mismatch paths.
- **Stale packs.** All ten packs match the imports and contain 132 distinct keys with no repeats. The new pipeline test checks both the file inventory and key inventory.

This bounded recheck used local files and lightweight probes only. I did not run builds, full gates or browser automation. Rebuild documentation remains with the implementer.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No new finding | See the reviewer’s scope above | No change |

## Verification

The six presentation fixes passed recheck. The assembly probe distinguished all 93 units and the five prior matches of variants. Early integrity checks rejected changed bytes. A hardware run passed 62 of 63 browser checks. The expected count omitted the two shadow textures. After exposing shadow status, the eight hardware renderer tests and two software controls passed, including WebGL recovery. Another 25 interface and debug cases passed.

## Round outcome

F18–F23 and F28–F31 resolved. The README covers the optional build prerequisites in F32. Subsequent art refinements and performance work receive an integrated check.
