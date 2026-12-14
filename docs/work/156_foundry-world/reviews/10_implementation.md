# Review 10: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/art8.patch` has SHA-256 `8d580372317edbad8dd86f2e2fba93e65b9463544b774bc62b778e0985bdf684`.

## Reviewers and coverage

Codex review_bake checked free-source provenance and the actual assembly of the roster independently from the asset author.

## Reports

The following reports are the reviewers’ own accounts.

### review_bake

I reviewed the art compiler, packs, attribution, runtime asset selection and decoding, HUD previews and coverage tests on main at `73bb02632cd257be3f8cf084bdfb46e630952472`. All 46 file blobs matched `art8.patch` (SHA-256 `8d580372317edbad8dd86f2e2fba93e65b9463544b774bc62b778e0985bdf684`). The draw probe also used the companion runtime in the shared checkout at review time.

#### Material findings

- **Five groups of units draw identically.** `src/rendering/foundry/modelSelection.ts` lines 89–103 and the companion `outfit.ts` signature choices leave only 87 distinct submissions across 93 unit types. This includes Mameluke and Heavy Camel, which the same player can field. The other collisions are Elite Longbowman and Elite Plumed Archer, Huskarl and Berserk, Elite Cataphract and Elite Tarkan, and Elite Woad Raider, Elite Huskarl and Elite Berserk. To reproduce, iterate every key of `ALL_UNIT_TYPES` in `WorldModels` with owner 1, id 2, centered at the origin and default heading at 43 and 1279 ms. Group by submitted model keys, transforms, colors and sampled joint rows across both times. The groups above match even with scale and tint included. Preserve a visible distinguishing feature for each signature when upgrading. Add a roster comparison alongside the owner and ship tests, then refresh the derived portraits.
- **The bust crop cuts off tall helmets.** `scripts/foundry/portraits.mjs` lines 28–31 use a fixed square for every unmounted human. The current sheet visibly crops the Teutonic Knight and its elite upgrade. Projecting the packed templar vertices with the same idle pose and camera at 43 ms puts 43 of 198 head-dominant vertices above the base tile and 102 of 198 above the elite tile. The elite head pivot is only 12.3 pixels from the top of a 120-pixel tile. Use the projected head socket to position the close-up and verify head clearance across tiers before regenerating the sheet.
- **Source validation happens after parsing and caching.** `scripts/foundry/studio.mjs` lines 31–40 write downloaded bytes after a header check and pass cached or new bytes to the loader. Only after baking all groups does `build.mjs` compare the pin set. An altered GLB with an intact header enters the parser and persists on disk, so retries continue using it. In normal builds compare the pinned digest before either cache insertion or parsing. Retain the final check for removed IDs. Cover both a stale cache entry and a changed download with a small offline fixture. The actual local inputs all match their pins.

#### Minor notes

- A fresh sibling checkout lacks `dist/studio-sdk.js` and `dataset/polyfork/free-assets.json` because both are ignored. Document the tested 3d-maker revision `ac9763e679cd6d2bcde9b973961ce1c333930a44`, its install, build and dataset steps, and the need for curl and network access on cache misses. Preview generation additionally needs a browser and can vary by rasterizer. Distinguish pack reproducibility from preview appearance.
- The split writer overwrites active groups only. Shrinking a future batch can leave unreferenced pack files. A directory check against the generated imports would catch that. All ten current packs are referenced.

#### Checks and limits

- All 42 pinned GLBs matched their local SHA-256 values, free catalog entries, zero prices, unauthenticated download URLs, triangle counts, credited titles and page links. The local free index identifies CC BY 4.0. Credits include that license, a modification statement and the sibling license. All 37 credited recipe IDs occur in the copied studio SDK, which matches the sibling distribution. No paid source or external GLB buffer or image reference surfaced in this local audit.
- Ten JSON packs total 3,473,877 bytes with a largest file of 447,344 bytes. I checked 121 models, 331,845 triangles, 796 shadow slabs, 26 rigs and 80 clips for structural consistency, including index bounds, joint limits and sample lengths. Both available consecutive bake manifests agree with each other and all 12 current hashes. The game build and tests consume the checked-in packs without the sibling toolchain.
- All 128 portrait keys match the expected order. The 16 ship types produced distinct submissions. I inspected the existing portrait sheet and harbor image. No browser, network fetch, gate run, rebake or checkout write was performed. The provenance assessment relies on the local catalog and source bytes.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F28 | [Repeated silhouettes](#reports) | Accepted. Differences between some unit types disappeared in game. | Add fitted headwear, standards and role details. Compare complete assemblies at equal scale and color. |
| F29 | [Cropped helmets](#reports) | Accepted. Fixed framing lost the tops of two helmets. | Follow the head socket, enforce clearance and regenerate portraits. |
| F30 | [Late digest check](#reports) | Accepted. Invalid downloads could enter the cache and loader. | Check the pin before both cache insertion and parsing. Exercise modified bytes with a valid header offline. |
| F31 | [Orphaned groups](#reports) | Accepted. A smaller future bake might leave stale packs. | Check the delivered pack inventory against the generated list. |
| F32 | [Rebuild instructions](#reports) | Accepted. The SDK and catalog need preparation. | Document the tested tools, pinned sibling revision and rebuild steps in the README. |

## Verification

The local roster probe found 93 distinct appearances even with sizing ignored. The targeted pipeline and rendering set passed 46 tests, plus type and lint checks.

## Round outcome

Recheck assembly, framing and pins on the new bake. Record the optional rebuild route in the release instructions.
