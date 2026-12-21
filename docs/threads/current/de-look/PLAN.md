# Natural world and minimal HUD

**2026-12-12 · Work 156.** The owner chose a single art direction. Natural applies to every match, load, replay, screenshot and preview. A previous browser preference has no effect. The current [world specification](../../../../design/spec-final.md) and [work 156](../../../work/156_foundry-world/plan.md) supersede earlier plans for a selectable presentation. The original 2026-09 survey, measurements and implementation sequence are available in this file at revision `73bb02632cd257be3f8cf084bdfb46e630952472`.

**2026-12-15 · [Work 157](../../../work/157_living-settlements/plan.md).** Large desktop windows frame the opening resource ring. Zoom and resize recover the intended focus near map edges. Compared flowers, carried goods, cut wood, exposed ore and chimney smoke at the new framing. Tested the hardware and software paths and played to conquest. Three machines on one cell were hard to count during the final attack. Crowded formations and shoreline detail remain open.

**2026-12-17 · [Work 158](../../../work/158_scouting-and-craft/plan.md).** Approaching siege engines now occupy different open positions. Compared reeds at the waterline, masonry, roof wear, lifting gear and damaged buildings through repairs. Inspected both orientations of marked walls behind their posts. Combat losses keep the visible structure and its materials through collapse, including walls and the last building of a match. Three ram tiers have distinct carriages and a two-link swing. Checked wheel placement at the bank and through a narrow attack. Worker contact in crowded scenes and the full integrated checks remain open.

**2026-12-20 · [Work 159](../../../work/159_village-food/plan.md).** A gather point now marks the destination of recruits. Checked a six-person crew around a fallen sheep, food on the way home and the shot of a sheltered Villager. Fixed the flag offset on a letterboxed canvas and kept the capacity line visible when the building arms. Contact on other crowded sites and shoreline detail remain open.

**2026-12-20 · [Work 160](../../../work/160_command-icons/plan.md).** The bottom commands and build page buttons now show pictures. Checked distinct technology tiers, directional Market arrows and hover help at play size. Crowded routes to food and shoreline detail remain open.

**2026-12-20 · [Work 161](../../../work/161_villager-work/plan.md).** The first stroke on sheep and deer now uses the same clock as the fall. Contact tests cover all three villager appearances. Woodcutters now fell the original tree. Miners and woodcutters use the face of the visible resource at the height of the tool. Both zoom levels have contact tests. A builder waiting to approach a site keeps the hammer still. Compared a crew leaving a one-tile enclosure before raising a tower. The Town Center arrow now has a pointed metal blade and swept vanes. Repeated shots and impact glints have a rendering test through the full snapshot reducer. Order and Market tooltips now name the icon and the Market shows both sides of each trade. Flag and crate icons cover production and drop-off orders. On the water, ships leave a corner Dock on separate cells and keep their line across a bay. Worker and trader cards omit the unarmed attack stat. Transport Ships retain formations. The Dock shows the number sheltered and displays attack only when it can shoot. The Town Center, Watch Tower, Castle and Dock now show separate shafts from the wall facing the target. The flag and its commands work on production foundations before training opens. Numbered stops mark the route to a gather point as the camera pans and zooms. Build cards show the Feudal defences and tell you which structures each building unlocks. Khmer cards omit those requirements. Age tooltips now explain the need for different building types and the Khmer exception.

## What ships together

- One isometric scene with a shared depth buffer, low-poly models, a warm daylight rig and textured terrain. The player should be able to tell a unit's owner, role, direction and behaviour at normal zoom. Check group colours on both light and dark parts of the map.
- Build models with 3d-maker and project-authored geometry. Track the licensed pieces and any modifications in the [art credits](../../../../public/world-art.txt). Use original interface and map artwork.
- Keep ground, footprints, nearby work, shadows and selection consistent at the waterline, in crowded settlements and behind large buildings. The [renderer notes](../../../design/world-presentation.md) describe visibility, movement and restoration.
- The software path samples fewer terrain layers to keep the same scene playable. Full blending and mapped sun shadows depend on hardware capability. Keep unexplored land black in both paths. Never expose unseen models or resources through picking.

## Interface and follow-up

H1–H2 cover chrome and layout. Keep panels quiet, use the common theme tokens and return unused space to the map. H3–H5 cover portraits, workforce information and typography. Share the model library between the map and portraits. Keep resource counts aligned and labels legible with long values. H6 covers map visibility and interaction. H7 covers pointers, selection and health. Respect exploration, ownership and interaction priority wherever input moves between the HUD, minimap and world.

Work 148 established the in-match menu and keyboard order. Work 156 carries the smaller settings area, compact commands, alerts, match setup and replay controls. Check the smallest supported window, standard laptops and a large display using the mouse and keyboard. Verify that production queues and the longest building list remain reachable.

## Checks still relevant to future changes

- Compare the actual paused scene at opening and late in a match. Include several zooms, player counts, terrain types and regions. Run the maintained screenshot and diff tools on hardware and software for shader work.
- Recheck shadow and fog boundaries, per-owner map knowledge, loading, recovery after a lost graphics context, replay seeking and command input. Test each changed silhouette where players will actually click it.
- Measure loaded towns, forests and landings as well as the opening view. Keep expensive work proportional to changes in the visible world. Check unchanging pictures for unnecessary uploads.
- Continue to assess cursor feedback, minimap readability, ambient life and water motion in live play. Treat the current work plan as the integration and acceptance record.
