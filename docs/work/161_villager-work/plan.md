# Villager strikes and nearby construction help

Status: active
Owner: Codex
Created: 2026-12-20
Updated: 2026-12-20

## Problem and outcome

A sheep fell on arrival before a swing. A woodcutter hit a separate log. A builder finishing a job ignored a nearby crew.

## Scope

Villager work from the approach through the first contact, harvest or build completion and next order. Check related tools, work surfaces, persistence and commands.

## Approach

Check the installed game and published rules. Use the real simulation clock and visible resource. Preserve deliberate queues and resource orders. Keep headless before and after captures, review geometry and exercise the controls.

The longer match exposed a missed production building. Check the computer's wood income, its choice of upgrades and the resulting unit roster. Keep the same age, unit, builder, producer and battle checks.

## Acceptance criteria

- [x] A villager visibly strikes before the animal falls. No meat comes from a live animal.
- [x] Tools strike the assigned resource. No substitute trunk appears.
- [x] A free builder helps nearby after completion without displacing a queued order or normal gathering.
- [ ] Check the surrounding work transitions, including replays, save and restore and real inputs.

## Implementation steps

- [x] Reproduce the reports and record the reference.
- [x] Verify worker contact and the transition to harvesting.
- [x] Verify builder continuation and interruptions.
- [ ] Run the game, gate the changes and check CI.

## Outcome

The installed Early Economy tutorial (cm1.wmv at 15–17 s and 43–55 s) shows when a sheep falls and where a woodcutter stands. The [published builder rule](https://www.ageofempires.com/news/aoe2de-hotfix-45185/) includes foundations in fog. Reference use was limited to timing and behavior.

The first strike uses eight simulation ticks. The first worker's arrival at tick 64 now leads to impact at 72, the fallen pose at 75 and the first food at 87. Checked all three rigs, the selected group after a kill and the walk at six frames per tick. The live HUD and the on-read render store agree through the last falling frame. Headless 1920 by 1080 comparisons show changes to workers, the animal, selection and group commands. Some rounded HUD corners differ by one channel level.

Free builders use the existing queued construction path. After player orders and local gathering, prefer a crew to an unattended site. Check reachability per worker. A diagonal site within five tiles qualifies. A deleted Shift link no longer blocks the next job. The tests place two Houses with desktop controls, check the resulting group, then verify automatic farming and woodcutting. The computer already assigns an economic job to free builders in the same tick.

The [game data pinned by the combat tests](https://github.com/HSZemi/aoe2dat/blob/c0cec9ba/data/full.json.xz) matched the fixture checksum. Units 123 and 218 use a two-second attack cycle and a 1.5-second task cycle. The [community test of ordinary trees and Sappers](https://forums.ageofempires.com/t/monk-and-hill-bonus-question/114655) supplies the hit counts. Use the first hit halfway through the attack, keep a landed notch on the tree and let a second woodcutter finish it. A partly harvested tree in an old save is already down. The nine-tick fall and pivot about the original root are our presentation choices.

At both zooms the axe and pick now reach the visible resource. The scene no longer contains a separate log or chunk of ore. Saved and live views agree on the tree falling. The second worker can right-click the stump and work on the same wood. A full-rate run also checked the final approach and both swings from the first worker’s side.

Next to trees, choose the shortest reachable safe path over the four sides. On the island fixture the first delivery moved from tick 407 to 389. The crew and selection checks include the final frame of the tree falling. A sweep of 528 tool contacts found five misses at the last shelf of limestone. Lowering just the last pick swing for the right hand brought all 528 within 0.04 tiles of the assigned surface.

The installed Promisory escrow.per (1102–1144) informed when an established village buys Double-Bit Axe. This game spends spare income after earlier commitments. It does not reserve an unaffordable upgrade. Tests cover a raid, a village below ten, an age advance, a House and the next Villager.

In the high-resource 45,000-tick match both seats advanced to Imperial Age and all recorded producers stayed active. The census changed from 15 buildings, 16 units and 31 technologies to 14, 20 and 34. The second player built a Castle instead of a Watch Tower. A tower appeared in the combat match. The union added Battering Ram, Cavalier, Mangonel and Throwing Axeman, plus Cavalier, Double-Bit Axe and Plate Mail Armor research. Both players gained research at their Lumber Camp and the second gained Castle research, Castle training and siege training. The second lost Two-Handed Swordsman and its upgrade. Hoardings and Sappers moved from the first to the second player. No previously observed unit or technology disappeared from the union.

The compatibility pass covered the first gathering cycle in older saves, including fractional progress, then a second save between axe hits. Old recordings without an input slot keep the original harvest rules. Live matches use the new work sequence.

Working builders, House repairers and ram repairers no longer hold up a walker until the job ends. Waiting to approach a House no longer triggers hammer blows. The traffic tests cover opposite entrances, a queue behind a head-on pair, construction after reload, a crowd of 24, and saving during a wait and replaying 240 ticks of the same movement and deliveries. The gallery includes the two House passages.

On 20,000 ticks of computer play on each starting map, sample every ten ticks a Villager who just requested a step. The share of such samples still on the same tile after at least ten seconds fell from 34.4% to 5.3% on default-seed and from 20.3% to 17.5% on aoe2-prototype. The peaks were 76.4 and 255.9 seconds. Two workers stuck behind the Barracks at (50, 23) and (51, 23) account for the much longer wait on the second map. The queue at this turn needs a place in the same election as the workers delivering to the Town Center.

The traffic change initially left one player housed for 97.3 seconds in combat. Keep a House affordable when the Villagers already queued will need it before spending on a Dark Age Mining Camp. The House finished at tick 7,244 before the old stall started at 7,381. The revised combat test reached Castle Age at ticks 23,250 and 23,750. The separate relic test saw two deliveries. Both seats in the 45,000-tick economy check reached Imperial Age with the same lists of active producers. The first player fielded Battering Rams and Capped Rams, the second Capped Rams. The match shifted to 14 building types, 21 units and 34 technologies. The first player dropped Mangonel and Elite Skirmisher research and gained Plate Barding and Sappers. The second added Skirmisher, Elite Skirmisher, Two-Handed Swordsman and its upgrade, Plate Barding and Plate Mail Armor, dropping Hoardings and Sappers. The combined roster gained both skirmishers, lost Mangonel and traded Hoardings for Plate Barding. These are changes in purchases after the change in deliveries. The production rules and prices stay the same.

At this bend the first waiting worker got no vote, even after 750 ticks. Include only immediate entrances with a confirmed prior request after that limit. At 20,000 ticks the shares now measure 5.3% and 15.3%, with peaks of 76.4 and 78.9 seconds. The number of one-second samples with at least 75 seconds of waiting on the boot map fell from 470 to 60. The other map held at nine. Long waits are still possible. The late-arrival test kept its 63 admissions across nine workers and zero false admissions.

After the bend change the 45,000-tick combat run reached Castle at 23,250 and 21,500 ticks. There were 11 and 29 Villager deaths with none under enemy defences. The relic match ended at 34,423 ticks with two relics stored. The high-resource lab saw 217 builder orders. The first player researched Blast Furnace instead of Sappers and the second researched Sappers. The lists of units, buildings and producers stayed the same. The total set of technologies stayed the same.

The [open foundation rule](https://www.ageofempires.com/news/age-of-empires-ii-definitive-edition-update-185872/) allows a crew to walk over the footprint until construction starts. Our crew now crosses first when starting a building would close the only exit from its tile. The separate four cases include a House, one Villager, a mixed crew and twelve Villagers split over the three available sides of a tower. A wall still goes up on the chosen side. The content check reaches the Stable again and builds all 25 types.

The final 60,000-tick conquest audit used Coastal, Gold Rush, Arena and Fortress. All eight players reached Castle Age and five reached Imperial Age. Enemy static defences accounted for zero of 312 lost Villagers. Three matches ended by conquest within that limit. The fourth, Fortress, ended by conquest at tick 94,819 in the longer run.

The browser checks put a House up to make room for another Villager. After training started a right-click moved the gather point from ground to a Berry Bush. The Villager took food from that bush and brought it to the Town Center. Placing a Mill started foraging without another order.

At 16–18 seconds in the installed Land Battles lesson (cm6.wmv), the archers carry thin arrows. For this game an arrow is one coloured model with a narrow wooden shaft, two bindings, three vanes and a single pointed blade. Three tapered sparks mark damage. In the headless test H selects the Town Center, the mouse reveals help on the bell and clicks it, and releasing the Villager with a shot in the air removes the attack stat and stops later shots. The first arrow still resolves against the original tile.

After the second volley test caught a missing projectile, the renderer now keeps the empty arrow and impact batches alive between shots. All 1,925 rendering checks and 27 browser cases passed. The 27 controlled pairs at 1920 × 1080 show changes only on the arrows and hit flashes at normal and close zoom.

Hover and keyboard help now give the command name before the effect for the bell, Ungarrison and Back to Work. Each Market trade shows both amounts and updates in place. Tested against the stockpile for the supported civilizations, including sales at the changed exchange rate and the Guilds fee. Across six 1920 × 1080 comparisons the changed pixels stay in the tooltip and its shadow. One check caught the shortcut badge wrapping the last word of a trade to the next line. The 18-pixel heading clears the badge. All 34 browser cases, 507 focused tests and 173 architecture tests passed.

Automatic approval review previously denied the external CLI review because sending private source could expose it. Keep the review local and inspect the exact changes and fixture results before landing.

The first nine commits through f9d68fc2 (0.4.74) reached main. The verification receipt matched the clean tree with 7,991 unit and 497 browser checks passed, two skips in each suite. The two dependency audits returned zero vulnerabilities. At 20,001 ticks the corpus had zero high findings in either match, with 40 medium and nine low on the default seed and 46 medium and nine low on the boot map. Both replay traces agreed at all 21 checkpoints. The hosted corpus check passed.

The [published return-to-work change](https://www.ageofempires.com/news/age-of-empires-ii-definitive-edition-update-108769/) includes a return to the same job or idle location. The installed English help (41015 and 41111) distinguishes recalling workers from releasing a building and explains a second bell. In 0.4.75 a worker remembers the interrupted job from the beginning of the walk. The selected building's flag directs Ungarrison. The browser checks cover both keys, including a second bell before arrival and a flag on a different bush. The second bush needs a camera move to clear the panel at 800 × 600. All 468 focused checks, 173 architecture checks and 33 browser checks passed. Eight 1920 × 1080 pairs show the controls and help, workers returning to their destinations, their jobs, the counts and the minimap.

In 0.4.76 three carried food used to become four gold on the first mining swing. The [official update](https://www.ageofempires.com/news/age-of-empires-ii-definitive-edition-update-108769/) also addresses resource conversion. The [job change example](https://www.reddit.com/r/aoe2/comments/1sb66jt/) and [builders' deliveries](https://www.reddit.com/r/aoe2/comments/177nv76/) describe the distinction between changing a resource and finishing an economic building. Tested the first productive swing, keeping food from one source to another, a cancelled trip, a worker still on the road, one with a second Mill queued and the five types of completion. Across the six 1920 × 1080 pairs, two frames before the change of state are identical and the later changes stay in the inventory number or the food total and load.

After removing the extra resources, the combat test peaked at nine soldiers. One player was still saving for Imperial with 1,735 wood, 844 food and eight farms feeding 40 Villagers. The installed Promisory buildings.per (4322–4402) limits empty fields. Trade.per (418–430, 509–523) takes prices into account. Once the building plan is met, use spare wood for another field and check the live price before buying food. Preserve the 400 wood reserve and the full gold cost of the next age. This keeps the earlier decision against raising the farm cap in Feudal Age.

The 45,000-tick combat test reached Castle at ticks 28,750 and 20,250 with peak armies of 11 and 13. Three of 38 Villager deaths were under static defences. Two relics reached a Monastery. The lab reached Imperial with both players. It gained the Watch Tower, Arbalest, Champion, Elite Throwing Axeman, their upgrades, Bearded Axe and Hoardings. It lost Cavalier and its upgrade. At tick 19,500 the first player already had Bracer and Arbalest in research. From there to 45,000 none of the 250-tick samples had 300 food and 300 gold together for Cavalier. That player also lost Blast Furnace and Plate Barding, which the second player kept. The counts are 15 buildings, 23 units and 38 technologies. Every producer, construction choice and activity floor passed unchanged.

CI run 50683914111 passed the recruitment assertions and failed the time budget on browser shard 6. The rally check took 20.7 s on the hosted renderer. Keep all five browser journeys and the same limit. Run at 1024 × 768, move the camera to keep the target above the panel after H, watch the bush and job inside the page and return just the result. In three local SwiftShader repetitions the recruitment check took 6.7, 6.6 and 6.4 s. All 15 passed.

0.4.76 passed the full gate on 13a6d4a3 with 8,032 Vitest and 500 Playwright checks, two skipped in each. Both dependency audits were clean. Each 20,001-tick recording replayed all 21 checkpoints without divergence or high findings. The default match reported 57 medium and nine low findings. The boot match reported 44 and eight. Of the 81 flagged Villager intervals 54 still included pickups. Across 60,000 ticks per map every player reached Castle, six reached Imperial, none of the 343 Villager deaths was under static defences and all four matches ended in conquest. The finishing ticks were 40,125 on Gold Rush, 50,050 on Coastal, 52,075 on Arena and 57,073 on Fortress.

0.4.77 adds the delivery described by installed help 3923. Right-click with a partial load to use that specific building. The test for the farther Mill caught the missing order, including through a bell or save. The browser delivered two food exactly once. Passed 476 focused checks, 173 architecture checks and nine Playwright checks. Five 1920 × 1080 pairs show the trip, worker and minimap position, action, inventory and stockpile. The original tick 159 baseline also changed the filtering of six command icons. Repeated the baseline from 13a6d4a3 with the same bundle hashes and the same tick. The icon region is now identical to the other nine frames.

0.4.78 adds [Drop Off Resources](https://www.ageofempires.com/news/age-of-empires-ii-definitive-edition-update-107882/) with A from the installed definitive profile, command 400021. The command returns a Villager or Fishing Ship to its job. Q then A still starts a Farm. Both the button and the key delivered two food at tick 76 of the test, reached the same bush at 152 and picked another berry at 183. A first assertion checked at tick 173, during the swing. Now check the exact deposit, empty hands and the next pickup separately. Passed 1,175 focused, 173 architecture and 99 distinct browser checks after the timing correction. Both delivery paths match live state between replay checkpoints. The eight 1920 × 1080 pairs show the crate, load and trip. Placement is identical. The extra hover pair includes the help and command card, where the browser can filter the same six portraits differently between paints.

0.4.79 keeps right-click and adds the flag to every production building. The installed definitive profile uses T for both 19002 and 19121. The [removal example](https://forums.ageofempires.com/t/how-to-remove-gather-point/174664) uses that key twice. Covered an obscured sheep, aiming, cancelling, another selection, removal during a pause, a new point in the same tick, restoration and replay. The minimap test double needed the new cursor state. All 1,063 focused checks, 173 architecture checks and 100 browser checks passed. Of 12 full-size comparisons, 11 changed only the command area, and clearing the flag also changed its label and map marker. Two further pairs show the set and remove help.

CI 50688346034 passed the game assertions, then flagged four browser checks on shards 3, 6 and 8. Keep the time limits and the same inputs. Check housing and training a ninth Villager separately from redirecting a new recruit in the normal opening, with an extra assertion that training is already in progress. Separate stances from formations and exercise each tooltip across two redraws in its own run. The opening Scout needs no pan. Both lumberjacks and the target fit at the default viewport. All 21 checks passed across three local SwiftShader repetitions. The longest took 4.8 seconds.

0.4.79 passed the full gate on df0e97a4 with 8,055 Vitest and 512 Playwright checks and two skips in each. Both dependency audits were clean. Both 20,001-tick runs replayed all 21 checkpoints without divergence or high findings. The default match returned 57 medium and nine low findings. The boot match returned 44 and nine. The hosted corpus passed on run 50693703198.

0.4.80 follows the [manual on fishing and traps](https://manuals.plus/m/bede02f48ca7b2aae252168379555520636b871dcd6c6fdba8ba2766ea0186e2.pdf#page=31). The [pinned unit data](https://github.com/HSZemi/aoe2dat/blob/c0cec9ba/data/full.json.xz) lists drop sites for 13, 56, 57, 120, 122, 214, 590 and 592. Docks accept fish. A boat uses a Dock even with a Mill nearby. Fishing Ships keep the ordered patch between trips and work their completed traps. Both the landing and the return trip now work for diagonal shores. In the browser the flag and a manual right-click picked the farther fish and A banked the partial catch. All 75 browser checks passed. The 21 full-size pairs cover movement, fog, fishing, the builders, their tasks, income, inventory, workforce and minimap. Three controls stayed identical. With the last Dock gone only the crate changed beyond a single channel level.

CI 50693703232 on df0e97a4 passed the game assertions. Shard 7 then flagged a replay selection check at 20.7 seconds against the 20 second headroom limit. Keep the budget. Replay the live recording for that check, with the separate previous-session case still exercising the saved copy. The check still follows the selected resource ID across fog and back to its changed supply. Nine local repetitions on SwiftShader took at most 3.8 seconds for that case.

0.4.81 adds Set Gather Point on Self and release to the new flag. The installed profile lists Alt+T. See [the manual](https://manuals.plus/m/bede02f48ca7b2aae252168379555520636b871dcd6c6fdba8ba2766ea0186e2.pdf#page=35), [exit direction](https://www.ageofempires.com/news/aoe-ii-de-update-58259/) and [building capacity data](https://github.com/SiegeEngineers/aoe2techtree/blob/ef614bb8aecfda4705dcb0c04c2bc7d5d6d1058d/data/data.json). Holding a paid recruit at 100% when the interior fills is our rule. Cover all nine producers, blocked exits, population, saves and releases. A Villager released toward the bush picked food at 70 ticks instead of 244.

Five ships now launch on separate water tiles, settle at their destination and keep valid formation positions. The Archery Range test's old destination lay inside the building. Its new target is five steps outside and the Skirmisher must reach it exactly. All 432 focused checks, 173 architecture checks and 111 browser checks passed. Of fifteen 1920 × 1080 pairs the launch and group changes affect the ships, their minimap marks and the switch from moving to idle. The other ten show the flag, recruit, blocked queue, garrison count or attack. Sails can overlap in perspective at a narrow outlet.

0.4.82 stops redrawing stationary pictures. Keep the regular simulation and camera callback. Force the next handoff on a change of view, accepted hit state, page visibility, device, bridge or explicit request. In a 1280 × 720 paused opening on SwiftShader, 30 idle callbacks went from 30 draws to zero. Selecting the Town Center, advancing, panning and resizing each redrew once. In four full-size pairs there was no world change. On the busy frame only 31 pixels around the HUD differed, all by one channel level.

Passed 2,123 rendering, application and capture checks, 173 architecture checks and the focused browser checks. The old animation test depended on repeated paused draws. Keep the same minimum redraw count, pixel and resource checks by requesting frames. Compare F2 counters on the same frame as the text readout, after the forced redraw. Ten software ground visits still time 100 actual frames with pixel fences. The median single-sample to blend ratio was 0.661.

The full 0.4.82 verification receipt matched 5df4029d. It records 8,100 unit and integration checks and 518 browser cases passed, two skipped in each. Both npm audits found zero vulnerabilities. Both 20,001-tick playtests replayed with all 21 checkpoints matching and no high severity reports. The reports still showed delays around narrow routes and workers turning back when an enemy was in sight.

0.4.83 keeps unarmed units out of combat. A Fishing Ship ordered to fish was attacking by tick three. Its target now keeps all 60 HP. The Fishing Ship has three food at tick 82. An old attack ends on resume and still plays in a historical replay. The Transport Ship keeps formation controls and Patrol. Passed 851 affected, 173 architecture and 41 browser checks, typecheck and lint. Seven 1920 × 1080 pairs show the units, their selection and order controls, food worker count and minimap marks changing. Sails on adjacent cells can overlap.
