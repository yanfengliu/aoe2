# Review 6: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/models6.patch` has SHA-256 `59baaf0b5f70c84e3dad3fd4d3d0d9bcaddd008a07d0ddaa50ba64f9cf547924`.

## Reviewers and coverage

Codex review_models compared actual geometry, pose and transforms against picking, animation, resetting and layout. The reviewer did not implement the renderer.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_models

I reviewed aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` plus `tmp/foundry-review/models6.patch` (SHA-256 `59baaf0b5f70c84e3dad3fd4d3d0d9bcaddd008a07d0ddaa50ba64f9cf547924`). All 48 files matched the patch's post-image hashes. Scope was the Three runtime under `src/rendering/foundry/`, its voxel and `AoeVoxelGameView` integration, the corresponding rendering tests and `tests/browser/voxel-renderer.spec.ts`. I recommend changes before landing.

- **Commands can target a different resource.** `src/rendering/voxel/aoeVoxelEntityPrep.ts:229–230,260` and `src/rendering/voxel/aoeVoxelAdapter.ts:161–172,293–305` keep old unit and resource geometry for picking, shadows and height after replacing the drawn bodies. I projected the posed batch triangles on the opening `aoe2-prototype` frame. The visible berries at iso (−176, 239) belong to #2168, but the only hit is stone #2178. Select villager #2205, call the real controller at (4.71875, 10.21875, −176, 239), then step 20 × 100 ms. The villager gathers stone. A click inside a visible tree crown at (287, 288) hits nothing. At rest the fishing ship’s health bar sits at 0.77 on a 1.89-high model. Use the displayed geometry and transforms to derive the interaction and overlay shapes, with regression tests for overlap, motion and interior clicks through `src/input/voxelSelectionController.ts:303–331`.
- **Player color disappears.** `src/rendering/foundry/material.ts:29–31` applies the player dye only through the heraldry channel. That channel is zero everywhere on farmer (one villager in three, including #2205), catapult, trireme, dragonBoat, fishTrap, stockade, stoneWall and sheep. `src/rendering/foundry/WorldModels.ts:213` also submits white for owned sheep. Check visible color on every assembled player-owned variant.
- **Distinct ship roles look identical.** At equal owner, identity and pose, the complete geometry, transforms and color agree for trade cog and transport ship, galley and demolition ship, war galley and fast fire ship. `src/rendering/foundry/modelSelection.ts:70–76` and `src/rendering/foundry/WorldModels.ts:142–154` give each pair the same hull and equipment. Test these pairs in the assembled roster.
- **Strike recovery jumps.** `src/rendering/foundry/WorldModels.ts:171–173,200–212` uses a weight that stays 1 for 650 ms before dropping to 0 (`src/rendering/voxel/aoeVoxelUnitAttackSampling.ts:43–58`). A boar at (5, 5) striking toward +X at tick 10 stays at x=5.645 until 1649.999 ms and snaps to 5.5 at 1650.001 ms. Rider tilt also drops abruptly. Blend by phase and test the drawn matrices or pose rows. `src/rendering/voxel/AoeVoxelWorldRenderer.ts:384–398` reads legacy hit parts, so existing browser strike checks can pass despite this defect.
- **Walls leave visible gaps.** `src/rendering/foundry/buildingShape.ts:18–26` rotates only when depth exceeds width. Both walls occupy one square cell (`src/game/content/buildingFootprints.ts:31–35`). Adjacent segments along Z leave 0.756 tiles open for palisades and 0.432 for stone. Check both axes and corners.

One minor issue remains in `src/rendering/voxel/aoeVoxelAdapter.ts:348–364`. It clears hits on a direct reset but still returns the prior epoch's model frame. The game renderer constructs a fresh adapter, so I found no live fog leak through that method.

I inspected the supplied realms1all and proof6 captures. Single-process Node checks exercised all 93 unit types, resources and 150 regional building combinations through batch growth, removal, memory, reordering and rewind. Visibility, geometry IDs, indices, transforms and colors survived. The real renderer with a stand-in runtime passed interaction fencing, bridge rollback, switching to memory-only views, restoration and disposal. I did not run a browser, GPU/FPS measurements, gates or CI, or review the compiler and low-level terrain or delta algorithms. No repository edits.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F18 | [Misdirected orders and ship bars](#reports) | Accepted. A proxy could give a worker the wrong job. | Use the current batch transform and weighted pose for hit testing. Use model heights and silhouettes for the overlays. |
| F19 | [Color loss](#reports) | Accepted. Owned pieces could look neutral. | Dye the relevant parts including captured sheep. Assert assembled color coverage. |
| F20 | [Ambiguous ships](#reports) | Accepted. Roles shared whole models. | Add individual hulls or superstructures and compare the assembled fleet. |
| F21 | [Attack discontinuity](#reports) | Accepted. Legacy parts hid an abrupt return. | Recover continuously by phase and sample actual actor and attachment transforms. |
| F22 | [Wall gaps](#reports) | Accepted. A single-cell lot has no direction. | Use adjoining segments for orientation and corner coverage. Exercise both axes. |
| F23 | [Frame after reset](#reports) | Accepted. Adapter clients could inspect stale rows. | Clear the model frame with interaction state on reset. |

## Verification

An independent screen projection on the initial repair sampled 71,941 pixels and 3,787 interior points. All sampled surfaces had hits. Priority still favors a selectable unit over a structure. Added targeted rendering and gameplay checks.

## Round outcome

Recheck the fixes against an exact renderer snapshot.
