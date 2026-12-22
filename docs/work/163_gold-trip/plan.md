# A gold run through summer pasture

Status: active
Owner: Codex
Created: 2026-12-22
Updated: 2026-12-22

## Problem and outcome

The opening has a visible four-tile grass pattern and inconsistent command pictures. A tree can intercept a right-click on the gold. With the normal HUD, select the first idle Villager and right-click a seam. The order must read immediately. Watch the worker wind past the Town Center, dig, carry a load home and deposit exactly ten gold. The treasury must stay still during the walk.

## Scope

Use the existing desktop browser game, Natural daylight, world meshes and ten simulation ticks per game second. Keep the public save format and controls intact. Retain current ground knowledge under fog. Make the command pictures readable at their actual sizes. Keep locally runnable sources for all new art and captures.

## Approach

At first light the red roof and lapis flags hold the middle. The selected worker in blue takes the eye left to a small area of warm mineral glints. Let passages of cooler grass frame groups of drier, straw-coloured stems. Keep the sky fill, high sun at (-22,36,-18) and fixed isometric angle. At the desk use dark enamel, cut metal and one clear silhouette per action. References and estimates are in [the field notes](design.md).

## Acceptance criteria

- [x] At 1920 by 1080 with debug off, check the normal view and the 2.4× view at tick 108. Gold must be distinct from stone and addressable by a click. Inspect the outcrop against overlapping trees and look for repeated gold stripes.
- [ ] Watch a 20-second run at 2×. Locate the pick at the striking face on consecutive frames, check the feet for skating, and verify that a loaded return is different from the empty trip. Compare first credit, last stroke and deposit to the simulation.
- [x] At ticks 342 and 373 test cargo, reserve and treasury, with zero tolerance for lost or early gold. Repeat at 30, 60 and 120 Hz and test a change of mine, early delivery and reset.
- [x] Compare grass under the army and across the opening at near and far zoom. Check the same landmarks at different camera positions, limit repeat contrast and avoid drifting texture, seams, hidden ground and obscured silhouettes.
- [x] Inspect the actual icon sheet and selections on the 1920, 1280 and 800 pixel layouts. Icons must retain distinct shapes, visual weight and legible states using only the existing button area.
- [ ] Target a median under 16.7 ms and p95 under 25 ms for at least 150 moving frames at 1080p on the RTX 4090. Measure first playable frame and warm motion separately from encoding. Inspect the alternate software tier and reserve a different seed and a late extraction for delivery.

## Implementation steps

- [x] Capture the original scene, alternate mine, return, full deposit and wider ground conditions. Record inputs, motion, assumptions and initial defects.
- [ ] Compare a landscape pass and command pictures on the original inputs. Collect three independent blind reviews at the first credible version and again at final inspection.
- [ ] Repair interaction, surface and contact. Test the playable loop, sound, timing and controls. Compare successive changes to the best earlier version.
- [ ] Rebuild, profile, play and check the complete game. Preserve matched evidence and milestone links.

## Outcome

Baseline at d64f5203. The primary comparison is on aoe2-prototype. The normal ground in the boot shot has a cloudy yellow-green motif even around unrelated objects. The gold target under the crown at (5,12) required a click 14 pixels to the right and 15 pixels above its projected centre. At tick 108 the tip is near the lip of an outcrop whose crown reads as a broad stripe. Several commands look flat or interchangeable beside the model portraits.

First comparison and field correction completed through 0.4.141. See [the blind review](reviews/0_implementation.md) and [field notes](design.md). The full contact sheet exposes thinner secondary study pictures and low contrast in compact unit portraits. Follow those through in the next picture pass. Keep the gold seam and mouse contact as the deciding interaction.

## Idle villagers and audio

The owner found the person and number ambiguous and asked for the speaker to move into the menu. The game needs one live idle count with a readable name. Preserve the 44 px mouse target, next and all actions, disabled state at zero and existing keyboard shortcuts. Hover and keyboard focus should describe the actions. An idle button should never cover the minimap. The Settings switch in the game menu controls the master output and the existing Music level stays independent. A new player still starts muted. Remove the second per-frame positioning loop.

Compare identical idle, hover, selected and menu views on the prototype map at tick 1, including the compact and software-rendered layouts. Exercise the real Escape, Enter and pointer paths, initial silence, audio graph release, reload and a change of selection. Existing match saves and recorded commands stay unchanged.

At 0.4.142 the Idle villagers count gained its visible name. Sound now lives beside Music in the game menu. See [the follow-up](reviews/1_implementation.md) for the inactive state. The wider set at 0.4.146 passed 8,760 unit checks and 616 browser checks with two skips in each suite. Retest the new inactive case with the full build before delivery.

The garrison and standings now reserve the same space for Idle villagers. The [contact follow-up](reviews/2_implementation.md) covers the moving grip, rate, reach and cut transitions. For the next moving check, keep the reaction visible above the near lip, inspect the third worker on the adjacent stone and check how accurately the live sound follows the pick.
