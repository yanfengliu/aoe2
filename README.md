# aoe2

A single-player, real-time strategy game built on `civ-engine`. The installed engine runs the world, grid, pathfinding, recording and replay checks. This repository implements the game rules, computer opponents, 3D models and controls.

## Requirements

- Node.js 24 or newer
- The engine archive pinned in `package-lock.json` and `scripts/civ-engine-pin.json` (installed by npm; no sibling engine checkout is required)
- The sibling repo `../voxel` present on disk at the revision recorded in `.github/voxel-commit`, since AoE2's sole world renderer depends on its local `file:` package

## Setup

Run these commands in the game folder. Windows PowerShell users can substitute `npm.cmd` for `npm`.

1. Install and build the reusable renderer package at the pinned revision: `npm --prefix ../voxel ci`
2. Install this project's dependencies: `npm ci --ignore-scripts` (voxel was built above; this avoids rerunning its prepare hook)
3. Install the Playwright Chromium runtime (one-time, used by browser gameplay tests): `npm run test:browser:install`
4. Start the dev server: `npm run dev`

Then open the local Vite URL printed in the terminal. By default this is `http://127.0.0.1:5173`.

The development, test, typecheck, lint, and build commands verify the installed engine and rebuild voxel only when its source is newer than dist. A fresh checkout needs the pinned renderer package and its dependencies installed before those commands run. Existing installations must run the clean-install step after pulling the engine pin; a matching package version alone does not prove matching compiled bytes.

Engine upgrades update the exact commit-named release URL and verified SHA512 in the pin and npm lock together, followed by clean installation, both audits and the full verify gate. The guard checks the manifest, lock, physical package location and both compiled runtime versions; npm checks archive bytes against the lock integrity. GitHub release administrators can remove retained archives, and the rolling download is not an upgrade input.

## Playing a skirmish

Choose a landscape in **Skirmish**, then your civilization, opponents and match rules. The nine maps support two to eight players. **Two sides** puts players on opposing teams. To go straight to the default opening, visit [the standard map](http://127.0.0.1:5173/?seed=aoe2-prototype) on the running dev server.

In **Standard**, defend your team’s Wonder or hold all relics in your team’s Monasteries. The top bar shows who is closest to winning and how long you have. Hover for advice. The result names the winning players. In **Conquest Only**, an empty transport, trade or fishing vessel, Trade Cart, unused foundation, wall, gate, Farm or Fish Trap cannot keep a defeated opponent in the game. A soldier on board still counts.

Natural combines textured terrain, daylight and animated low-poly models on one WebGL canvas. The HUD and minimap stay in screen space. The top strip shows current resources and worker counts. Select a unit or building to open its commands. The map remains clickable in the gaps between panels. Matching refusals share a repeat count. Each attack warning has its own timer. The bar under a portrait gives the same health reading as the group view. If housing runs out, a production building shows what it can still research while its troops wait. A control group keeps members in shelter or aboard ship, so you can use the rest of the group and recall everyone after they return.

Press **Esc** and turn on **Sound** under **Settings** to hear *The Ford at First Light*. The lute and flute give way to a drum when fighting reaches your side. Set **Music** to **Off** to keep only the sounds of the world, orders and warnings.

Once an animal dies, its remaining meat loses one food every four game seconds. Villagers keep everything they have already collected. Shepherds and hunters finish nearby meat before starting another animal.

The bottom command buttons show pictures. Hover or focus one for its name, shortcut where available, and help. On either Villager build page each picture stays under its key. Press Escape to go back to the worker shortcuts without changing tabs or losing your selection. The rows are Q W E R T, A S D F G and Z X C V B. Empty spaces are inactive. On military cards the first row shows available map orders, the second has stances and Stop, and the third holds formations. A gold chevron marks a unit upgrade. Market arrows point down for buying and up for selling. Hover or focus a trade to see what you pay and receive at the current rate.

To advance an age, finish two different qualifying buildings. Hover over the age icon at the Town Center to see which ones count. One Castle is enough for Imperial. Khmer can advance without buildings.

In Feudal Age you can build a Blacksmith, Watch Tower, Stone Wall or Stone Gate without a Barracks. Finish a Barracks for an Archery Range or Stable, a Mill for a Market and a Blacksmith for a Siege Workshop. You keep these unlocks if the building falls. Khmer skip the prerequisite buildings. Age and civilization limits still apply.

Select a Town Center and right-click the map to set its gather point. The flag and the selection panel show where new Villagers will go. Choose a bush, sheep or other harvestable resource to put them to work. You can click a sheep at its feet as well as on its body, even beside a Villager. You can also click the flag or press T and then left-click the target. T twice removes a gather point. Escape cancels aiming. You can set the flag as soon as you place the foundation, including on military buildings and Docks.

Hold Shift and right-click to add up to eight more stops, including on the minimap. Follow the numbers to the flag. Each unit takes a copy when it leaves. To send a worker somewhere after the current job, select the worker and Shift+right-click the destination. The worker visits each stop in order even when someone else takes the last berry. If the first resource is out of reach or a Farm or Fish Trap is taken, the worker delivers any load and follows your next order. The worker skips a missing target, even a second click on the resource that just ran out. With no orders left, the worker looks for similar work nearby.

Hold Shift when placing a building to put it after your builder's current job and earlier orders. For example, queue a House while cutting a tree and the worker will finish that tree first. Place without Shift to replace the route. A rejected placement leaves the route intact.

Shift+right-click on the ground also adds a move after an attack, an attack-move, a Monk task or a walk to shelter. For a Villager in shelter, F resumes work and queued moves. G replaces them with the building's route.

To keep new units inside, right-click the selected building itself or press Alt+T. The panel shows Inside. Press G to release them. Set a different gather point before releasing them to send them out on that side.

Town Centers fire only while Villagers are inside. Use the Town Bell to call them to shelter or Alt+right-click to send selected Villagers inside. A Villager deposits any load as soon as it enters your Town Center. A tower or Castle keeps the goods with the Villager. Each sheltered Villager adds one arrow, up to ten. The selection panel shows Attacking during each volley unless the building is producing a unit or researching an upgrade. Watch the arrows leave the side facing the target and converge on the same point. A flash marks a hit.

Select your building and click a portrait above the command bar to release one occupant. Shift+click sends all of that type out, Ctrl+click sends everyone but that unit, and Ctrl+Shift+click sends the other types. Use G to release everyone or F at the Town Center to send Villagers back to work.

Villagers carry their load until they deposit it or collect a different resource. Right-click an appropriate drop-off to deliver a partial load there before switching jobs. To deliver nearby and resume work, click the crate or press A with a Villager or Fishing Ship selected. Finishing a Town Center, Mill, Farm, Lumber Camp or Mining Camp deposits what its builders are holding at the site.

Right-click fish with a Dock selected to send new Fishing Ships there. The boats return to that spot after unloading at a Dock. A Fishing Ship can resume a Fish Trap and starts fishing when it finishes. Villagers can fish from shore and take their catch to a Dock, Mill or Town Center.

Alt+right-click your Dock to shelter Fishing Ships. Its five berths are shared with ships trained inside. From the Feudal Age, sheltered Fishing Ships let it shoot. Select the Dock and press G to send them back to its flag.

Select units and click the stop sign or press G to stop in place and clear queued orders. Villagers keep their loads and relics stay with their carriers. Stop a strike before the knife lands to spare the animal. Idle soldiers can engage again according to their stance. Use No Attack if you want them to leave an enemy alone. On military cards, click Patrol, Attack Move or Attack Ground and then click the map. Escape cancels aiming.

Select Villagers and press F or click the shield under a roof to send just those workers to shelter. Select your Town Center and press B to ring the bell for everyone. Each worker heads for the closest available shelter by walking distance, allowing for people already on the way. If the door closes, workers try the next shelter or return to their jobs. A direct garrison order also takes the shortest open route to the building. At your Town Center press B again or F to send Villagers back to their previous jobs with their queued orders, even while they are walking to shelter. They remember their waypoints and any gathering job they got as a building finished. G empties the selected building and sends those units to its current gather point, replacing their earlier orders.

Computer Scouts explore different parts of the map and return to patrol the village when wounded. Computer players check both legs of a trade route, pause replacement purchases after a cart is lost, keep a working partner until other reachable buildings fall, bring troops through wall openings and search for survivors at the end of a match. The Town Center sounds the same alarm from either side. A Villager hit by an enemy outside the alarm can still take cover without interrupting other workers. Returning woodcutters can run straight inside, and a Castle Age player saving for Imperial can reinforce its guard against a visible raid.

## Renderer and artwork

The game draws a 3d-maker model library inside the existing Three.js voxel renderer. Regional town centers, castles and monuments identify different building traditions. Workers change tools by task and carry bundles of logs or laden baskets back to the settlement. Woodcutters strike the tree you chose and keep working at its stump. Miners work directly on the receding face of the rock. Riders move with their mounts and ships have distinct silhouettes. The selection panel uses portraits rendered from the same models. Player colors, moving poses, roof fires and occlusion cues derive from the current player's view.

Battering Rams carry a hanging timber with an iron head. The Capped Ram adds bands around the roof and the Siege Ram carries overlapping plates. The wheels stop outside the wall while the beam swings.

A lethal hit brings down the walls and roof that are still standing. Incomplete buildings fall with their scaffolds. You can move or rebuild on the plot while the dust clears.

The isometric camera frames the opening village for the desktop window. Zooming in near an edge returns to the requested point. Elevation still renders on a level plane. Clicks use the posed triangles of the last presented models and the matching shapes for procedural objects. Input waits during WebGL recovery or a pending revision. Supported graphics cards cast sunlight shadows from the moving models. Software rendering uses projected shadows. The renderer ignores old `?renderer=` options.

The game ships the baked meshes and illustrations. Normal installation, testing and play need no 3d-maker checkout or model download. [Art credits](public/world-art.txt) list free Polyfork works under CC BY 4.0, source pages, modifications, motion credits and the Form Foundry license. The same file opens from **Art credits** on the setup screen. Keep it with builds and redistributed art.

### Optional art rebuild

To change the models, prepare [3d-maker](https://github.com/yanfengliu/3d-maker) in the sibling folder `../3d-maker`. The tested revision is `ac9763e679cd6d2bcde9b973961ce1c333930a44`. From this game folder run the following commands after setup.

```sh
npm --prefix ../3d-maker ci
npm --prefix ../3d-maker run build
npm --prefix ../3d-maker run dataset
npm run art:refresh
```

The sibling build and dataset commands create `dist/studio-sdk.js` and `dataset/polyfork/free-assets.json`. The first bake needs curl and network access for uncached free GLBs. It checks their SHA-256 digests against [the input pins](scripts/foundry/sources.json) before caching or parsing. A stale source fails the bake. Verify its origin before changing any pin.

The refresh command runs both steps. `npm run art:build` writes the mesh packs and credits. `npm run art:previews` then renders all setup illustrations, portrait sheets and player colors in Playwright Chromium. To verify them without writing files, run `npm run art:previews -- --check` on the same graphics backend. Different GPUs can produce different pixels. Run `npm run build` after changing the generated resources.

## Controls

Selection:

- Left click to select a unit, building, or resource
- Repeated left click at the same visible overlap cycles the distinct unit, building, and resource groups currently under the pointer
- Double click a friendly unit to select all visible friendly units of the same type on screen
- Left click and drag to box-select friendly units
- In a group, click a portrait to select just that unit. Ctrl+click removes it. Shift+click keeps that type. Ctrl+Shift+click removes that type.

Orders:

- Right click to issue a context-sensitive order to the current selection
- Right-click a relic with a Monk or Missionary, then right-click your Monastery to store it. The carrier takes the brass sphere into one hand beside the relic and hands it over at the Monastery wall. Click Drop Relic or press Q to put one relic down beside its carrier. Drop or store it before healing or converting.
- Villagers and Fishing Ships take the shorter route around obstacles to reach a resource. They keep the target on long trips. After a minute trying to leave the same tile they look for similar work nearby. Builders, repairers and workers delivering to a building you pick also take the shortest open route to its edge. When two sides are equally close, workers can split up and stay on their side.
- Villagers can walk past builders, repairers, Monks and ranged units working in a narrow passage. A worker waiting for a blocked route home lets others pass and delivers the load when a route opens. A ram at the only opening keeps its place. Workers queue up to the gap and take turns entering from opposite sides. Your workers line up while waiting so they can enter as soon as the way is clear. Even when constant deliveries fill a corner, workers waiting on the side path get a turn. Builders wait until they reach the site to swing their hammers. If construction would seal their last exit, they walk across the open foundation before starting work.
- The computer keeps wood for a House before buying a Dark Age Mining Camp when Villagers in training will need the space.
- A unit behind a building shows through in its player colour, including a Villager behind a ladder. You can still see the full health bar of a selected or injured unit.
- Builders without a queued order help at nearby unfinished buildings. They prefer sites with an active crew and look for a route clear of known enemy fire all the way to a working spot, including across an empty foundation. They look for work at the new building first. One builder stays to tend a Farm, and Lumber Camp builders start on nearby trees. A Mining Camp crew skips deposits it cannot reach and avoids mines in range of enemy defences.
- Mill builders look for nearby berries, carcasses, free farms and shore fish. For work the game chooses, Villagers try to stay clear of known enemy defences on the way out and back. A direct right-click still takes the short route. The Town Bell prefers a shelter they can reach safely. To hunt a live sheep or deer, send a Villager to it. The Villager raises a knife and strikes. A move order before impact spares the animal. After it falls, the group gathers meat there. Up to eight Villagers take separate places around the animal and cut where it fell. A new arrival walks into a free spot while the others keep their places.
- Villagers fell a tree with two axe blows before they gather wood. Two Villagers can share those blows. With Sappers, one blow is enough. Send another Villager to the stump to help. Computer players now research Double-Bit Axe when they have enough to cover their other orders.
- Right-click a resource with a villager to gather, or a damaged building you own to repair it. `Alt`+right-click an eligible Town Center, Watch Tower or Castle to take shelter even when it needs repair.
- Hover or focus a building to see its purpose, price and availability. Choose a card, then a clear map tile.
- DE's default command keys: with a villager selected, `Q` opens the Economic buildings and `W` the Military ones, and the next key builds (`Q` `Q` a House, `W` `Q` a Barracks); with the Town Center selected, `Q` trains a Villager, `A` researches Loom and `B` rings the Town Bell; with soldiers selected, `R` arms attack-move, `Q` patrol and `T` attack-ground (siege that throws stones), `A` `S` `D` `F` set the stance and `Z` `X` `C` `V` the formation; a Fishing Ship builds a Fish Trap on `Q`
- Hold Shift while clicking a training button or pressing its shortcut to train up to five units. With a Town Center selected, `Shift+Q` queues as many as five Villagers. Each building has room for 15 orders including research. The number beside the pictures counts individual orders.
- Press `.` for the next idle Villager or `,` for the next idle soldier. Hold Shift with either key to select everyone idle in that group. Click **Idle villagers** above the command bar to find the next one or Shift-click it to select all. Units you just assigned while paused already count as busy.
- Press `Ctrl+Comma` for your army or `Alt+Comma` for soldiers on screen. These group shortcuts keep your view in place and select up to 60 units.
- Right-click an enemy unit or building with an armed unit to attack. Fishing Ships, Transport Ships and traders cannot fight. Transport Ships can patrol and sail in formation.
- Right-click a Transport Ship with land units selected to board. Alt+right-click lets a Villager board a damaged ship instead of repairing it. Hold Ctrl on the hull to use only that ship. Select a loaded ship and right-click a beach to sail and put everyone ashore. Shift+right-click queues the trip after pickup. You can also press Q or click the Unload picture and left-click the shore. Escape or right-click cancels aiming. Passengers who cannot fit on the beach stay aboard. Trebuchets pack before boarding. Monks keep their relics on board. If the ship sinks, look for the relic on the nearest open shore.

Camera:

- Arrow keys to pan
- Middle-mouse drag to pan directly
- Mouse hover near a screen edge to pan in that direction when the game is fullscreen or the browser window fully fills the monitor
- Mouse wheel to zoom, or Ctrl+Backspace to restore the opening zoom for your window size

Annotations:

- `Alt+M` opens the annotation form for the current selection or tick
- `Alt+L` opens the marker list. Choose a prior session and **Export** to keep a local replay file.

## Saves and diagnostics

- **F3** pauses live play. Orders accepted while paused are saved in order and submitted on the next live tick, before computer orders. The game checks them again then. An order can fail if its unit has disappeared or conditions changed.
- Version 0.4 writes schema 3 saves. It opens schema 1 and 2 saves with an empty human order queue. Keep your old file if you need to play on an earlier build. Older readers cannot read schema 3.
- **F2** cycles the debug overlay. Performance mode shows frames per second and the 95th percentile of the last 120 frame intervals, rendering counts and commands waiting for a tick.
- For a reproducible issue, note the map, game speed and tick. Save the match or export the recording. `window.render_game_to_text()` returns a JSON summary of the current view. `window.advanceTime(ms)` reports how many ticks ran or why stepping was refused. A replay has its own clock.

## Test fixtures

A URL parameter such as `?seed=aoe2-prototype` starts the deterministic opening. Try `?seed=unit-showcase-fixture` to inspect the roster. See the [scenario registry](src/game/simulation/prototypeScenario/scenarioRegistry.ts) and [fixture sources](src/game/simulation/fixtures).

Add `?civ=<name>` to choose your (the human player's) civilization — e.g. `?civ=Goths` for cheaper infantry, `?civ=Britons` for faster shepherds. The name is case-insensitive and matched against the 30 AoE2 civilizations; an unknown name falls back to the default (Britons).

## Watching replays (including LLM playtest campaigns)

Use the in-game timeline for the live session, a stored session or an imported recording.

1. Find the session bundle. Campaign runs write it next to their `--out` prefix as `<out>.json` (e.g. `output/campaign-2/envelope.json.json`); the small `<out>.envelope.json` sibling is run stats, and `<out>.llm-trace.jsonl` holds the agent's per-decision reasoning — worth reading alongside the replay, since each line carries the tick range it played out in.
2. Start the app (`npm run dev`), open the **☰ game menu** (or press Esc), and choose **Watch a Replay…**.
3. Pick the **From file** tab and select the bundle `.json`. The dialog also offers the current live session and prior sessions persisted in IndexedDB.
4. Drive playback with the bottom timeline panel (scrub bar) or hotkeys: `Space` play/pause, `←`/`→` step one tick, `Home`/`End` jump to start/end, `Alt+T` toggle the timeline panel, `Esc` exit replay.
5. To spectate a specific player, cycle the fog-of-war perspective with the timeline panel's **Fog: P\<n\>** button (or `Alt+F`). LLM-playtest agents play as player 1 (the human slot, so player 2's in-game AI is a real opponent), so `Fog: P1` — the default — already shows the agent's base and army. The toggle changes only the rendered fog — the HUD's resource panels stay on player 1, and replays default back to player 1's view on entry.

A replay can exceed the browser's single-string limit. The exporter and **From file** handle large recordings in parts. Playback still needs enough memory for the decoded match. The [renderer and recording notes](docs/design/world-presentation.md) explain the limits and how to compare builds.

Recordings depend on the engine and game rules used to make them. Older matches can play out differently after an update. Keep the original bundle. Use its matching build to reproduce a historical result when possible.

```sh
npm run replay:inspect -- recording.json --verify
npm run replay:inspect -- recording.json --trace
npm run replay:inspect -- recording.json --ticks 0,500,900 --detail 900 1
```

Use `--verify` to check checkpoints, events, submissions (including rejections) and executions. It returns a nonzero status on a mismatch, malformed evidence or incomplete coverage. A successful check covers the evidence in that file.

Use `--trace` to perform those checks and compare the changes published at every tick. It costs more and reports even an extra write of an unchanged value. The first five differing ticks show a field path and the recorded and replayed entity IDs when present. A trace can differ while every checkpoint agrees. Older recordings can show an extra write to the empty human order queue after input between checkpoints. New recordings publish that queue every tick.

The last command shows economy snapshots and details for player 1 at tick 900. The inspector can see all players regardless of fog.

For a timed playtest, pass the original score limit from the run configuration, for example `npm run replay:inspect -- recording.json --verify --game-length 20000`. The value is the absolute tick in the match. A recording can stop early or begin after a save. Its duration does not tell you the limit. The inspector checks for timer registration and requires this value for custom timers. For the three fixed scenarios, change the suggested limit if the original playtest overrode it. Recordings without an active timer stay untimed, even on those maps. A pass only establishes consistency through the recorded interval. In **Watch a Replay… → From file**, enter the same limit when asked. Only the selected recording uses this value. The browser cannot recover a custom timer from a save.

## See also

- [Official spec](design/spec-final.md)
- [Historical Phaser implementation plan](docs/work/102_phaser-prototype/historical/design/implementation-plan.md)

## Part of a fleet

This repo is one of ~two dozen sibling repos kept side by side under a single `github/` working folder. Fleet-wide setup, the governance canon, and the recursive self-improvement loop live in **[fleet](https://github.com/yanfengliu/fleet)** — on a fresh machine, clone that repo and run `npm run clone-fleet` to rehydrate every repo (including this one) and the shared canon.
