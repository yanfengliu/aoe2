# Villager work from arrival to the next order

## Symptom

The sheep died before the Villager swung. A woodcutter hit a freestanding block beside the tree. A builder finished a House and ignored a nearby construction site.

## Expected vs actual

The installed Early Economy tutorial shows the order of actions. In cm1.wmv at 15–17 s, the sheep stands until the Villager reaches and strikes it. Near 43–55 s the worker works directly against the tree. The [official builder fix](https://www.ageofempires.com/news/aoe2de-hotfix-45185/) covers nearby construction, including sites placed in fog.

## Reproduction

Start with getDebugSnapshot for approach and time, then check the projected worker, target, carry and selected commands together on the live bridge. The replay tools do not show the renderer's hand or the position of its cutting edge. Use the maintained captureMapScreenshot and diffMapScreenshots scripts at 1920 by 1080, zoom 2.4. Use the HUD load of a settled save to avoid measuring movement smoothing during a long jump.

## Hypotheses

Compare contact with life state before testing the walking blend or the grip. Check whether an additional log is a node in the economy or only scenery. Distinguish idling on a completed site from failure to reach the next one.

## Investigation log

- In shared-gathering-sheep-fixture one Villager reached the first sheep at tick 64. The game already showed a carcass. Delay alone left 56% of the walking pose at impact. One model also raised the hand without the blade.
- The shared selection counted the dead sheep and lost the construction palette. The group diff caught this when single-selection tests passed.
- In shared-gathering-tree-fixture one Villager at tick 97 struck a separate block while the original tree stood untouched. Eight workers at tick 140 each had their own surface. The same path drew extra rock at a mine.
- On auto-mine-camp-fixture two builders on a House at (10, 14) stopped after completion while another built one at (13, 14). Farm and Lumber Camp builders also had no follow-up job.

- The first longer matches after adding felling time found a delivery at tick 407 on gather-island-food-fixture. Both workers went to (13, 7) on the far side of a woodline at (13, 8) from a Town Center at (8, 8). The first seat on the boot map also reached Castle Age but lost 30 of its 31 sampled military units. Use the live economy trace to check the approach, drop and match outcome together.
- Through the fall the axe held its lowest pose, then jumped through 53% of its cycle on the first harvest frame. A 60 Hz approach test measures the recovery as well as the two contacts.

## Root cause

Arrival ran the first gathering step on the same tick. The animation remembered recent walks even with both feet planted. Sheep keep their entity when they die. Group selection only dropped destroyed entities. Loose pieces were deliberately added as a substitute for contact. Only the Shift construction chain and two drop sites had a next-order rule.

## Fix

A cancellable eight-tick first stroke runs through impact before a three-tick fall. During the approach, standing at the work site releases the walking blend. Check the shared clock and the animated blade in the actual scene. A group drops the fallen sheep, retaining the remaining Villagers and livestock.

The completion callback creates the Farm first and records normal local gather orders. Builders who remain free continue through the usual site chain. Checks on an abandoned site, a cancelled link and a replay from before completion cover the transition.

Use the assigned surface to place the feet and aim the tool. A tree remembers a completed first cut, even if its Villager leaves. A second hit, or one with Sappers, starts its fall. A resource in an older save that already gave wood is on the ground. On the solo fixture the walk ends at 64 and the axe lands at 74 and 94. Wood stays at 100 through the fall. Earlier experiments used the first three wood as the trigger, which let a standing tree give wood.

A woodcutter who freely chose an edge took seven steps instead of five around two blocked cells. Compare four-way path lengths at trees, skipping any edge whose lower bound cannot win. Keep the established tie order, prefer the current cell and leave plain moves and legacy replay routes alone. The island fixture now delivers at 389. Before adding axe research the winner reached Castle at 19,500 and the match ended at 30,867.

Five pick swings out of 528 tool contacts missed the lowest shelf of limestone. Lowering every swing moved workers too far from full deposits. Keep the same shaft length and lower the right wrist only for the final layer. A change of layer invalidates the chosen stance. The second sweep found no gap over 0.04 tiles.

Neither seat trained siege in the high-resource lab. The first player's army grew to 126 by tick 33,000 while the seat had only 13 wood. Neither player ever bought a Lumber Camp upgrade. Use the existing purchase budget to buy Double-Bit Axe with available resources. Both players produced a ram. In the combat match a Battering Ram and a Capped Ram died at (47, 26), hitting the Town Center at (48, 24). A follow-up beyond 45,000 ticks found the Town Center gone by 49,000 and conquest by 51,300. The contact positions came from getDebugSnapshot().unitPaths and the live economy trace.

In the full frame at the second hit, the status had changed to Gathering wood while the tree still stood upright. Use the same nine-tick test for both the label and the first work tick.

Older saves record gather progress without a cut. On the tree at (14, 16), loading progress 18 at tick 64 put the two hits at 77 and 78. The same fault appeared with 11, 20.4 and 25. Treat already elapsed work beyond the first hit on an uncut tree as a new swing. Keep a recorded notch and the time the next axe still needs. Before the change, replaying a historical first trip took 65 working ticks for one wood and left a sheep with a permanent impact stamp. Verify that recordings from before pending human commands still take 26 work ticks for the first wood and 24 for the first Briton sheep food.

A worker at (12, 10) building a House at (12, 8) prevented another from passing for 25 seconds. On both starting maps this also happened beside a Barracks for 50 seconds. At tick 93 in the small passage the walker remained at (11, 10) for construction, House repair and ram repair. The queue counted every active order as movement even though no step was due. Let the other worker pass as soon as the builder reaches an edge. A second builder waiting to reach another House swung at the grass. Keep the hammer down until the assigned site gives the worker a direction.

Two lines could step into the same open gap at once. Reserving that destination caught this case but left a second one in an occupied gap. On tick 1460 of a 24-worker wood order, followers 2172 and 2173 behind a queue at (27, 18) both claimed a turn because each saw the same blocked pair and itself. Neither was part of the loop. Check that the blockers lead back to the caller before admitting it.

The traffic contest used one order to the first visible tree and the original four idle workers on the far side. At 4,000 ticks the old route delivered 460 wood. Only 17 cutters had crossed back by 3,000 ticks. Holding each waiting worker immobile until a full tile of delay had elapsed left 27.7% of travel samples stalled for 30 seconds. Closing up within the worker's own cell as soon as the same leg repeats brings this to 20.6%. The last of the 24 crossed back at tick 1,682, with 690 wood delivered by tick 4,000. None entered together. A second run with the existing late arrivals triggered relief 63 times for nine workers and zero times for inactive workers.

On the standard two-computer opening, the first player spent its last 100 wood on a Mining Camp at tick 6,422. Two Villagers were in training and there was room for four. At tick 7,381 it was housed with 20 wood. The woodcutters were repeatedly leaving a contested area. No House started until tick 8,102. Account for the paid queue before spending the last wood on this optional camp. The House now starts at 6,902 and finishes at 7,244. Test that the same camp still goes up at 125 wood or when three places will remain.

The construction coverage test reached the Stable with all twelve builders standing at (5, 6), the only working position for a Watch Tower. A Bombard Tower at (5, 5) had just closed their only exit. The preview correctly refused every Stable on the map. Before the first blow, use the remaining walkable opening and let the assigned crew cross. On the isolated tower test twelve builders at (12, 12) walked to (11, 11), (12, 10) and (13, 11), four per side. Test the same exit after reload, with an early builder already on the outside and with a two-tile House.

The combat budget change revealed a different queue. In 20,000 ticks on aoe2-prototype with both computer players, workers 2489 and 2503 waited at (50, 23) and (51, 23) until tick 11,890. Every trip from the north ended at the Town Center wall at (49, 23). The next trip turned back through (49, 22). The same three cells kept admitting workers from the north while the entrance on the east never got a vote. Reproduced both call orders in movementTrafficCorner. Waiters enter the same election as the main line after more than 750 ticks of continuous requests. Workers farther back still have to wait. The longest sampled wait fell from 2,559 to 789 ticks.

At close zoom the first Town Center arrow still had rectangular ends. The rendered snapshot used ten boxes per arrow and three cubes for damage. The first change gave arrows and sparks their own geometry. A 16-frame capture caught a redraw failure at the next shot. With another live Town Center the snapshot reducer rejected the second volley at tick 26 and the second flash at tick 28. The renderer had retired both batch identities on the first quiet frame. Keep the two empty batches across frames and check their admission through repeated attacks.

In town-center-defense-fixture, releasing the only Villager the moment the arrow launched at tick 14 drew the Scout from (11, 7) to (12, 7) before impact. The miss left it at 45 HP in both live and on-read modes. Release one tick later and the Scout stays at (11, 7). The arrow deals three damage. The browser test checks the hit and the absence of later launches. The saved ranged encounter puts the target four tiles from the wall to keep the real-time attack warning off the minimap during pixel comparisons.

## Verification

The first pass used the animalStrike simulation and rendering suites, shared-gathering browser checks, the render store comparison and paired frames of one worker, a crew and a deer. See the [work record](../work/161_villager-work/plan.md) for the integrated checks.

## Command icon help

A 1920 × 1080 capture of the Town Center bell showed the shortcut and effect but omitted the command name. All three orders and all six trades shared that omission. Market clicks also moved the exchange rate without showing the player what they could get. Check the real rendered help on hover and focus, then click and read the balance and next quote.

## Alarm and release

After sending a worker to the first bush, ring the bell once it has two food. The worker used to leave with the food but no order, or enter after the alarm ended. The command discarded both the previous job and the record of who was still approaching. Preserve the job across entry and resume it only after a successful exit. Test a sealed tower above the work site too. A short distance to the tower says nothing about a route to its door.

## Cargo and completion

When a loaded worker started mining, the swing changed the resource label and added one to the old amount. The first new amount now comes entirely from the mine. The completion rule uses the same credit as an ordinary deposit. Check two Mills on open ground with the berry fixture. A site accepted under fog can be cancelled and refunded as the worker approaches, so check that both foundations stand before interpreting an incomplete chain.

## Work at the coast

Use naval-fixture and click the farther fish at (17,10) with a Fishing Ship. The entity route fell through to move. The cell route gathered for one trip and then replaced the order on delivery. At tick 355 of the return check the boat chose the closer fish instead. A separate move to (17,11) reached open water and later drifted to (14,11) because the land slot check rejected every water cell. Keep that check on land.

A corner-only shoreline passed placement and shore fishing tests but both the launch and work searches used only side cells. Cover the corner in a saved coastal scenario. Two Villagers delivering berries and shore fish on the same tick need separate sets of food depots. A nearby House crew even helped a trap and either right-click path let a Villager resume it. Test the land and water builders together.

## New recruits and exits

On the prototype map train indoors, move the flag to the bush at (5,10) and release the recruit. The front exit put the worker on the far side and took 244 ticks to the first berry. Choosing the near exit put the worker at (7,10) and took 70 ticks. The existing egress test still runs.

At the showcase Dock, G first chose water at (8,24) and then the land slot fallback moved the boat to (7,24). Reusing the ordinary ship spawn fixed the terrain. Five ships leaving together then exposed two hulls at exactly (8,24.5). Compare the whole crew after release and after both individual and group orders. Avoid choosing a spot that another friendly ship has already been sent to occupy.

## Stationary frames

On aoe2-prototype, the presentation revision stayed at one for 30 paused callbacks but both framesDrawn and runtime frames climbed from five to 35. Guard just the animation loop draw. Require a matching view and presented hit state. Repeat with H, a step, a camera move, resize, device recovery and a forced draw. A forced draw can have different GPU counters when its shadow is already current, so compare the overlay and text for one frame.

## Unarmed units

Place opposing Fishing Ships one cell apart by a fish. A boat switched from gathering on tick one to attacking by tick three. Its attack was zero but armor guaranteed one point of damage. A transport did the same. Ctrl and right-click also admitted attacks by traders. Check the unit's weapon before taking a fight, including when resuming a game. Check that unarmed boats still have their working orders and that transports keep patrol and formation controls.

## Dock shelter

The old Dock accepted land workers but refused its own Fishing Ships. Ring the Town Bell with a Villager beside a Dock and a Town Center farther inland. Send loaded boats in from the water. Check for zero arrows in the Dark Age or after release, a partial crew after a Transport Ship trains inside, full crews across ages and a restored volley during reload. The first danger map also marked a Dark Age Dock as dangerous. Start avoidance in Feudal.

## Distant patrols

The existing playtest reports included repeated retreats. Tried marking a visible raider's four-cell warning area on automatic economic trips. This reduced a proxy for repeated retreats, the second and subsequent move orders sampled per Villager over 20,000 ticks. In one version the count fell from 202 to 31 on default-seed and from 169 to eight on aoe2-prototype.

The 45,000-tick no-attack test lost one side's Castle. The first change in the match came three ticks after a Scout appeared at (37,21). A woodcutter at (15,8) had an 81-step walk to the tree at (6,15) around the back of the town. The Scout closed the only passage, at (33,21). The worker had to choose another tree. Two sides later needed the same Castle site. Reserving sites for larger buildings either lost a producer or caused more repeated moves. Restricting patrols to the worker's gathering range kept the first trip but did not restore the producer. Stopped the experiment after five failed coverage checks. Keep the current routes and all producer checks. No change to the shipped AI.

## Building arrows

Launch five arrows with the same recorded origin and impact. One arrow was visible in the image. At close range even that was behind the building. Check the shafts on each side, a full crew, a single crew member and the instant of impact. The first layout also made the shafts look like pairs. Compare the staggered version at play scale and close zoom.

## Foundation controls

The construction checks rejected even a flag. Both the panel and command admission now recognize a producer from the training table. A House took hidden flags once built. Human clicks on non-producers now leave no command, preserving the interpretation of existing recordings. The first comparison also showed training, bell and research buttons on the unfinished card. Hide those controls through the common selection query until construction finishes.

## Multiple gather points

Shift on ground tried to move the building. Shift on a resource replaced the earlier flag. A unit sent west through two stops to an eastern tree left from the east. A ground waypoint added to the unit could then cut ahead of the tree or pull the Villager away with three wood left. Copy the route at departure, exit near its first stop and put later ground clicks at the back of the mixed queue. Verified on foot and afloat, through a save and a change of flag, and with one of two builders due to walk on. In the first browser setup the second and third clicks landed on the bottom controls. At full size both hit the map. Also exercised the minimap at 1280 × 800.

## Building requirements

With no Barracks the build menu hid the Blacksmith, Watch Tower and both stone defences, even after the Feudal Age. A Barracks alone offered a Market. A lost Barracks took the Stable and Archery Range with it. Compared empty bases across ages and followed each prerequisite through first placement, completion and loss. Remember completed prerequisites on removal so loading an earlier save still credits standing buildings. Keep the distinct building count for age advancement separate. The Khmer card wrongly repeated the general rule despite the exception in the simulation.

## Age counts

Two Mills, two Blacksmiths or two Monasteries each opened the next age. Count distinct completed types for age research and the refusal text. A second foundation cannot contribute early. The same bases with a different completed type advance, even after saving. One Castle and the Khmer exception still work.

## Build icon positions

The early Military page let a click on the second slot place an Outpost. The key for that slot, W, is for an Archery Range. The buttons were sorted by key, then all empty positions were removed. Use the same key table to lay out the Villager pages with gaps. Keep the original counts for tooltips and the Fishing Ship card small. At three desktop sizes compare real mouse positions with keys, including a Dark Age gap and an Imperial Range.

## Taking the long way around a resource

The first open side was north even when west was two steps closer. Reusing the measured tree walk for all workers also cost one computer player its siege output. Kept the computer's other routes. A pair at (7,14) bound for (5,16) chose two sides of a sheep but both ended on (6,16) when a distance tie changed mid-walk. Using the map coordinates for that tie keeps the pair on separate sides through a reload.

## Mining after construction

A wall of four trees boxed in gold at (18,14). The crew at (15,15) still wanted gold after 120 ticks even though stone at (14,18) was accessible. In a second layout the crew chose the same deposit in range of an enemy Town Center. The mine order bypassed the visibility, enemy range and route checks that Mill builders use. Share those checks and fall through to building help when no mine works.

## A knife drawn a whole tile from a sheep

A direct jump from tick 1 to tick 62 left a pair drawn walking in place while cutting. Loading at tick 62 put them beside the body. Both endpoints of the short walk were inside the distance guard, so one frame after the jump still had velocity. Observe a completed approach on seeks longer than the five ticks a live frame can contain. Fixing only the feet left both tools facing the last walking direction. Start the animation from the same work pose as a fresh load as well. Keep the distance guard on walks. A build order alone proves no arrival.

## Passing a stationary ranged unit

At (11,10), a Villager could not pass a friendly Archer firing, an attacking Mangonel or a Monk healing from (12,10). The order lasted much longer than travel. Use the same task range to release the passage after arrival. Include Teuton heal range. A trial that also released contact attackers let a second ram push past the leader in the single-file attack test. Preserve melee reservations.

## Walking to shelter

The boot match failed the defence check after the traffic fix. Seven villagers died near the opponent's Castle. In a trace of 45,000 ticks the first three started from the home woodline. A Villager at (6,15) trying to shelter in the Town Center at (8,8) went through (18,21) past a Spearman. A later retreat took the worker to (21,19). Four more deaths followed after tick 44,400. The same run with the previous rules for stationary Monks and ranged attackers had three such losses.

The alarm used straight-line separation only. Counting ten grid steps instead would have blocked a winding path inside town. Keep every cell of the automatic shelter walk within ten of the Town Center footprint. Refuse a blocked route before reserving the place. Keep direct player orders separate. On the corner test the direct order now takes four steps and finishes on tick 51 instead of 120. The bell now sends a worker to the open tower on the same side of a wall.

The route home for a distant worker fleeing an attacker has different risks. Changing that order too produced 103 deaths instead of 36. Left it alone. In the no-attack lab changing the computer's entrance order lost the Watch Tower and Champion. At tick 24,851 a worker at (49,34) went east instead of south. The original route passed an entrance on step fourteen, the same length as the new walk. Kept ordinary ordering for the computer inside town. The production census and both arrival and all-clear checks pass unchanged.

## Cuts after the fall

The first stroke was on target. After the fall the animal rolled around its feet. A fresh draw also spread workers onto larger rings, even moving a lone worker across the sheep between ticks 71 and 72. Read the submitted blade triangles against the body after the fall. The second worker on the eight-person test missed by 0.454 tiles. On approach, through a strike, and after a fresh draw, keep workers the same distance away. Roll about the torso, match the selection hull to the body and let the right wrist angle the blade down. Check the downstroke and the lift for each body and worker, and hold the crew in place. The first complete circle blocked the view of the animal. Leave the front sector open to the camera.

## Choosing a side for work

Behind the shelter test wall, A delivered one wood on tick 51. Right-clicking the same Town Center took until 120. Repairing it took just as long. A House builder going to help at a Barracks took 133 ticks. When only two corners of a Dock touched water a Fishing Ship passed the closer corner to reach the first one in the list. Unloading took 41 ticks and shelter 49. Starting an empty site missed the issue because its footprint remains open until the first builder actually starts work. Always measure the first progress tick or actual payment. The work verb alone records the order. Compare true walks for workers on their own buildings. Leave the choice of drop-off, ordinary movement and computer routing unchanged.

## Returning through a closed wall

A miner had ten gold and no way back to the Town Center. Another Villager walking past stopped on (11,10) for the whole 400-tick observation. The delivery order reserved (12,10) even though there was no path and the miner could make no step. During the wait between path checks let others pass. Open the wall after the walk and check that the stockpile receives the ten gold once. Repeat through a reload. The first change hid the miner during the retry tick too. Local review caught that both it and an oncoming walker could advance in opposite directions on the same tick. Count the miner when it can next ask to walk.

## Standing at the edge of a gap

On the last substep a Villager could still be to one side of the lane. It waited there for ten ticks, then used its first admittance to line up. One already centred also wasted the turn, with no step credit. Let the worker finish lining up on its own side while waiting. On the test lane all three starting offsets crossed on the first open tick, including on reload. Expanding this to all units moved three self-play checks. The army peaked at six, no relic collector survived and the second Castle did no research. Keep this change to player workers. Recheck the original 750-tick priority, crossing counts, wood actually delivered and the longer games.

## A one-minute walk

A Villager going from (3,16) to a gold deposit at (57,16) stopped at (51,16) on tick 600. A Fishing Ship rounding a peninsula stopped at (53,16). Both had open routes. At the limit, read the existing movement clock and count the attempts from this cell. A worker trying to leave one cell for the full minute still tries another node or stops. If the next job is through the same gap, request that step now. Waiting until the next tick would reset the 750-tick clock on each switch. A second mine on open ground can take another first step, so pin the test to the same narrow exit for both mines.

## Reaching a safe bush

The bush was safe. The worker walked through (18,15) inside the Watch Tower's range and was down from 25 to 10 health on the second trip. Both the Mill order and a direct click carried the same flag to keep the worker on the job. Keep that flag and mark work the game chose. Use the known defence map in both directions and when probing candidates before the job begins. A direct click clears it.

The shelter check still lost five health. The worker was already wounded inside the Town Center, before resuming work. Find a way in outside known enemy fire when possible. Compare all safe approaches before considering the shortest exposed one for the bell. The nearer shelter across a ford cost five health while a tower in the other direction had a safe entrance.

## Joining an exposed crew

A House builder joined a Barracks crew from the other side of the new House. The work spot at (19,16) was safe but the Villager took the northern walk and lost five health crossing (17,15). Check the whole walk before accepting a site and on each new step. Only the site picked for automatic help needs that rule. Remember which site it was across a save, shelter and Back to Work. A staffed site across an exposed ford should lose to an unattended foundation the worker can reach safely.

## A first Mining Camp

The worker had a full load at tick 260 with no site to deliver to. The first Mining Camp opened on 354. A traveller coming the other way had permission to cross on tick 380, when the miner got that same crossing. Local review traced the double approval to a missing drop-off id. Count a carrier due to retry even before it has chosen the first site. A different case with no retry clock also allowed a late starter to reverse a granted crossing. Honour the first grant. An older test used two such approvals to set up a jam. Start one worker with an order so the test exercises the jam without that contradiction, and cover the two late starters separately.

## A builder behind the ladder

In the Barracks walk at tick 311 the near ladder crossed the helper at (19.37,16.87). The old cover test missed this narrow strip outside the masonry. The helper had no silhouette and solid pieces cut through the health meter. At 2.32 zoom the Town Center hid all of a selected Villager's green bar in the roof fixture. Use the same deck and rail positions as the mesh to test for cover. Draw live unit health bars at the depth of the screen overlay. Keep the roof controls, ring and building meters unchanged.

## The last step to a carcass

The eight-person check originally changed a one-person group to eight at the same display time, with a fresh spacing history and a reused pose. That left a stale direction. Isolate independent frames. Test real staggered arrivals separately. With three sent 22 ticks apart, at six frames per tick, the last Villager moved another 54 pixels at normal zoom after the legs had stopped walking. The true path was finished but the final shift to the free cutting position was still under way. Count that distance for the gait and keep the hands off the work cycle until the feet stop. Check the first strike, the feet already planted, a paused redraw and the first settled cutting stroke.

## A safe approach can end on the wrong edge

Two trees and the newly finished House leave one way out through the next House. The helper chose the closest edge. Building from there would seal the worker in, so the exit check sent them to the opposite side without considering the tower. At tower x=14 the worker abandoned the job at tick 282 and died at 339. At x=13 the worker crossed back and forth every three or four ticks with no progress. Check for a working side with a way out before volunteering. Reuse that walk for the final crossing, including for a second builder checking whether to wait. Compare the direct order, which still permits exposure.

## Seeking past the last step

With workers ordered 22 ticks apart, jump from 86 to 92 on the last approach. At both ticks the same three workers are on the same simulation cells. The worker joining the group was still stepping round the body when the clock jumped. The animation forgot the step but the spacing check returned early because the raw coordinates matched. The knife came out and the worker resumed walking a frame later. With a twenty tick jump the workers ended up in different places from a fresh draw. Apply the same fresh sighting rule to every gathering member of the crew before testing for movement. Measure all three poses after the jump, paused, and as playback resumes.

## A queued job can lose to an automatic choice

Right-click an interior tree at (21,21) and Shift+right-click the tree at (20,25). The first has no work spot. On tick 220 the tree at (20,21) had lost five wood and the chosen tree was untouched. The same detour happens when another worker gets the Farm or Fish Trap first or when a worker waits a full minute in one cell. Finishing a resource checked for a queued order but giving up on the approach skipped the check. Let the normal end of the order deliver any partial load, then run the queue. Check both the destination and the amount left on the free alternative. Include a reload during the approach and a control with no queue.

## Resource counter browser time

CI 50748048367 completed every assertion on the seventh browser shard. One case at 1920 by 1080 took 40.9 seconds of a 60 second limit. In a local run the longest part after loading the lobby was waiting for a Villager to reach the first sheep in draw order. The opening walk and strike took 47 ticks on the bridge. The same worker took 22 ticks to reach the nearby sheep and hit it. Use the visible body of the nearer sheep and check the worker starts gathering. Click both House cards at their enabled and uncovered centres and use the same point for the long walk and placement. Keep the lobby, eight-cell distance, both activity readings during the walk, the House order, all three viewports and the time limits. A separate check of the new sheep's ground point exposed a click hitting a nearby worker.

## An opening sheep at a Villager's feet

On the skirmish map, click the feet of the sheep at (6,10) with a Town Center or the Villager at (6,8) selected. The drawn body and the ground directly under the sheep identified 2161. The right-click's wider area around Villager 2206 accepted the same ground point and made the worker walk or set the flag to (6,9). Reproduced both misses at 800, 1280 and 1920. Look at the exact ground hit before using that extra room for a friendly unit on a resource order. Keep the body hit first and try the neighbouring worker's own feet too.

## Deleted orders and the last step in line

The review of Shift orders found two more ways to get stuck. Queue another mine in the same direction after 599 attempts in one cell. The worker got the new mine but missed the movement request on the last tick, losing its place in line. Start the order on the changeover tick if there is no delivery outstanding. Repeat the first step only when still approaching a resource through the same passage. In a second example a deleted target behind an occupied Farm kept the worker from trying a free one. Check the generation before counting a waiting job for automatic work or for the eight-order limit. Keep a later move in either case.

## A load kept in the Town Center

At tick 132 the first forager has two food. B brings it inside at 208 and all eight are safe by 293. The stock was still 200 when the player sent them back out. Deposit at admission, including on an order given from the door. A worker on the approach or turned away by a full building must still carry its load. Follow the next work past an interrupted delivery. Pause the Shift queue inside. Back to Work resumes it. G sends the Villager out on a new order.

Extending the automatic delivery to computer raids too made both sides skip the Crossbowman. No living collector remained for the last two relics. In the separate high-resource game the Halberdier appeared, but Elite Throwing Axeman and two technologies were lost. Treat depositing as part of player orders, using the existing distinction between player jobs and computer assignments. The computer's automatic defence keeps goods for normal delivery. On a full computer Town Center, fifteen workers kept three stone each while the three outside contributed nine stone.

## Looking up the House card during a change of work

The CI screenshot at 800 by 600 showed a ready House. In the trace the snapshot before call 59 has Slaughtering, the locator finds an enabled button at 11815 ms, and the snapshot after call 61 draws a new House button under Gathering food at 11871 ms. A separate mouse check paused each size at the windup and advanced through contact. The old button was disconnected at (0,0), and the new one was reachable at the original point. Holding the mouse down kept the original button connected and placement opened on release. Perform the lookup and measurement in the same task in the browser.

## First Shift move and repeated targets

The last gatherer asks about queued work just before removing the resource. At that point a repeated click on the same bush still passes a check for a live target. Ignore the ending resource for the entire crew when deciding whether another job waits. Preserve the old check for historical recordings. A later tree still takes priority.

A separate check accepted the first ground waypoint after gathering, building or repair. With a garrison, targeted attack, attack-move or Monk task underway it replaced the task. Put these waypoints in the existing mixed queue. Ordinary movement still uses its own legs. Trade and repeated fire at a fixed position have no completion signal.

## A moving relic with a stone base

The mixed-order capture at tick 161 showed a pedestal travelling beside the Monk. The simulation correctly tracks the resource in the same integer cell as the carrier and allows movement over it. That cell is too coarse for the display. Filter the display list after applying sight, attach only the brass assembly at the palm, and leave the item and its single owner in the simulation. Check the empty, loaded, lost and deposited states on both rigs. The first forearm position left less than 0.4 metres between the top and the centreline during one step. Turning the forearm slightly out gives the sphere room while keeping the base within six centimetres of the palm.

## Skipping a waypoint when a coworker finishes first

One worker takes the last berry while another approaches with empty hands. The second Villager becomes idle part way through the economy pass. When processed later in that pass it takes a queued walk. Walking uses the unit command and leaves the gathering task idle, so the same worker immediately took another job. Reversing the workers hid the bug. Once the first dispatch starts a non-gathering order, let that order finish. Verify both directions in the original queued orders fixture, with and without a reload. The worker must reach (11,16) before working on the second bush.

## Responding to a raid

In a test of shorter relic reach, a player bought 19 carts that died. During a raid by six Knights, it stopped at three soldiers. On open ground a Castle killed both carts, yet by tick 605 both replacements were already on order. Limit a new purchase after a raid, carry the delay across a save and keep other carts trading. Count only visible attackers around the base for the guard and keep its existing age and villager reserves.

A Militia four cells east of the Town Center met no resistance and killed a worker by tick 78. From the west both workers were inside and the Militia was dead. The eight-cell alarm and ten-cell walk were both measured from the north-west corner. Use the centre for the first and the nearest edge for the second. Across the new centre the final inside cells are x=14 and x=29 at y=14. Both x=13 and x=30 are visible but outside. The old outside visitor at (28,14) is seven cells away.

The returning woodcutter escaped a Militia to the perimeter but started a fresh job while there was room inside. The shelter check excluded all standing orders, including this retreat. The woodcutter still walked outside at (25,13) on tick 222. Pass only an inbound move to the alarm. Do not interrupt a garrison order on the next decision.

## Pickup from a distance and the walk around a relic

The old rule gave an empty Monk three cells of open space to pick up a relic in the test and a carrier four cells to deliver it. The rule used the same range as healing. Move pickup and delivery to contact for human and computer orders. Give traffic and the computer’s search the same answer. A separate walk from (28,26) to collect at (30,26) went north and then east twice, taking until tick 35. Searching all usable edges for a shortest path reduced the walk to (29,26), pickup to tick 13 and delivery to tick 64. The saved pending order starts the same walk on tick two as a live one.

The same test could deliver to the outline of an unstarted Monastery at (27,9). The computer rejected unfinished targets during planning, but the player could fill one and get income. Check completion when assigning and executing the order. A saved pending click still leaves the sphere with its Monk.

## Damage from beyond the town alarm

Longbowmen stood ten tiles from the centre of the town at ticks 34,000 to 37,000. They were in sight but beyond the eight-tile alarm. Nearby workers died while working at (44,28). By tick 45,000 there were no workers on the map but five still inside. Count the shelter as well as the field.

In the small example the first shot misses a moving woodcutter. The worker reaches a tree by (24,11) and takes the first hit at tick 67. Save on tick 68. Even after the next decision the worker kept cutting. With the Archer still firing the worker had one hit point at tick 227. Listen where damage is dealt. Reading the transient UI list would miss the call on loading. Give the injured worker the usual chance to get inside. Check the other worker is still gathering and check that both versions of the retiring woodcutter's order at tick 162 turn into a shelter order at tick 192 and admission by tick 222.

## The first Villager entering moves the controls

The two volley captures at 0 and 5 show Train Villager changing height. At 1920 the top of Train Villager and the two research buttons jumps from y=1011 to y=961. An unmoved click misses. At 640 the train button stays in place but the bell and flag move from 413 to 451. Keep existing buttons on the edge the deck grows from. Check the rectangles on approach, inside and on release. Click the original screen point and require a new Villager in the queue at six widths.

## An outside hit holds a full garrison

End a raid after the worker orders. At tick 100 fifteen people have taken the fifteen places. A distant Archer shoots an excluded worker once and leaves. At 152 the town held all fifteen, even though the same raid without that hit let everyone out. With room for an eighteenth Villager an individual hit held seventeen others too. Test both through the actual damage and shelter systems. Release unaffected workers after a raid using the same order as a group of clicked portraits.

An adjacent worker could enter immediately and then lose the first Shift move issued in the same pause. The queue saw neither a walking order nor an active job. Check for a garrison as well and follow the saved orders through Back to Work and a selective release. Revalidate the portrait clicked even when it is the one person staying inside. Ctrl on a stale icon must never release the rest.

A second release race. From the same Teuton village start a worker nineteen quarter steps from the door. One Archer hit at tick 82, seventeen inside at 150 and eighteen at 151. At 152 the all-clear let everyone out, including the worker still in danger. Name the people due to leave at the decision while any injury is recent. Reopen the save at 151 too. In the browser hold Ctrl and the mouse button through two arrivals. Only the original neighbours of the portrait should leave.

## Dropping and recovering a relic

The carrier kept the relic and began healing on the way home. A second relic could also replace delivery with an ordinary walk. Check the carrying map when accepting and applying a task, including in a restored game. A successful Drop Relic cancels the old trip. Exercise a blocked unit, two carriers competing for the same square, a paused group, a second press, a second pickup, a recording and a drop followed by healing without an intervening tick.

The mounted unit picked up the original relic and set it down, but a right-click on the new base went to its horse. Pull the exact hit through the selected carrier only. The six first width checks then showed a stance moving under the new button. Put the command last. At 640 the two separators alone used more than the remaining width. A finer sweep also caught the change at 721 through 731 before the ordinary layout fit at 734. Keep compact spacing through 740, checking both sides.

## A passing rider and the Watch Tower

The full test at 8bf920f4 found the first tower order missing in `aiBuilderWalk.test.ts`. The rider at (44,16) is seven cells from the corrected Town Center centre. It no longer qualified as the distant sighting this test used before 0.4.115. A passing Scout should stay out of the alarm record. That filter also hid a visible rider from the Watch Tower planner. Keep that rider available to the builder on the current decision while the workers stay outside. Leave the original fixture and expected builder, site and timing intact. Both cases failed before the fix and 56 scouting and building checks passed after it.

## Interrupted patrol and three overlapping targets

At 8bf920f4 the patrol route survived a successful drop or the next healing order. The patrol system saw no walking order and restarted it. A right click through a Missionary could also skip the patient in front of the relic. End the route only once the replacement succeeds. Skip the selected carriers up to the first different object. A failed drop keeps the route and reports an occupied tile even when the other order lands on the same tick. Six assertions reproduced these issues before the change.

## A shelter filling or disappearing on the way

Call two groups to a five-place tower with one Archer. Existing commands were invisible to the second group. Count the walks to a current shelter and reconsider automatically chosen doors when a building disappears, a route closes or another unit takes the last place. Four checks reproduced workers stranded on the way or at the full tower. With a fallback the last forager goes to the Town Center and deposits two food. Without one the forager keeps the two food and resumes the original bush. Explicit Alt orders stay specific. An overflow of two orders gave two consecutive identical notices. Report that once per tick.

After choosing a building the keyboard state and hover keys disagreed. Military Buildings still advertised W Q on Barracks after W, or suppressed F when the shortcuts had returned to the worker. Keep visibility and shortcuts together in the panel, with a separate flag for the open keys so the building pictures stay put.

## Two orders on the same tick

The edge case was the end of construction while the new gathering assignment was still in the queue. With a bell the pending berries overrode shelter. With F or Alt+right-click the pending job vanished. The failure reproduced for all three at the Town Center door and on a longer walk. On another map a nearby Militia provoked a pending attack that beat the bell. Recheck the active job after handling the player orders. Pause an incoming job if the builder actually found shelter. The selected builder now shelters while the other builders mine, including across a folded replay tick.

Move orders held their remaining waypoints in a different place from mixed Shift orders. Saving the walk and each leg restores their order on recall. An enemy Monk taking the tower changes its owner without changing the entity reference. Check the owner before taking a step. Two browser checks showed that the open page still owned F after Escape. Added a layer for build shortcuts below placement and armed orders.

## Holding fire and stopping at the last tick

The simulation had no Stop command for the card. Before the change G at tick 71 left a carcass and the hunter kept working. After G, a full-health sheep stands in front of the idle Villager. A forager on a partial load also stops, keeps the food and takes a new job on the next right-click. Stop uses the actor generation, matches the owner again at execution and leaves the reload, carried goods and standing stance alone.

The former military card compressed its pictures into two rows. New orders use the keyboard columns and the same buttons for pointer and keyboard input. Tested aim, cancel, changes of selection and both ways to start all three ground orders. Kept G on the University and Bombard Tower slots after entering their build pages.

## Pending food, rejected orders and aiming

At Mill completion a shelter gesture kept the pending job but a later Shift click removed it. Reproduced with the Town Bell, F and Alt. Preserve the job behind a queued target or walk. Recheck a plain replacement when the shelter handler has run. An on-map Stop cancels the new job. The same Stop arriving after entry cannot affect the occupant. At 155 ticks after recall a wrong walk to (13,21) became gathering at (22,17).

A converted Militia retained its previous patrol. A Monk's Patrol button disappeared on pickup but its cursor survived. A fresh right-click on the minimap left Attack Move armed, or moved an armed gather point. Clear each old order where it ends. Two unchanged pickup frames illustrate why the browser also has to check the armed order.

## The waypoint between Houses

Building placement kept a separate list of sites. A plain placement left an earlier mixed queue intact. A Shift placement jumped over that queue, and a logging crew abandoned its tree. Reproduced all three at the bridge, plus a charge for a site beyond the order limit. In the browser the ordinary replacement left one House unfinished. With Shift both roofs went up before the worker visited the waypoint.

Keep runs of adjacent build orders on the current construction command and enqueue later mixed orders in click order. Recheck capacity before charging. An earlier shelter order can put the builder inside within that tick. Do not take away a paused harvest in that case. After the change the worker who took a new job returns to the first roof, and a Shift placement follows the waypoint. At 125 ticks all eight woodcutters are still working their chosen tree. At 900 the House is finished and only that tree is gone.

## Same-tick orders at the door and construction sites, 2026-12-21

Pressing Alt on a distant tower, Stop and then F from a Town Center doorway on the Mill completion tick revived a cancelled job. Rejecting every idle job lost six valid returns from shelter. Distinguish a Stop that took effect outside from a rejected one after the unit had entered. Save before running the orders and check both paths after Back to Work.

Ownership changes leave the target reference valid. In four tests builders continued an enemy House from the approach, at the site, in a chain and after a Mill. The ram test recorded 45.83 to 89.58 HP after conversion in 90 ticks. Check the owner again at work and when advancing the queue. Preserve trade with another owner. A carrier with no finished depot also waited forever for its own queued Lumber Camp. Try the next surviving order only when it can take that load. Late capture pairs in tmp/villager-work show the new route to the camp and back to the tree, and a Mill builder returning to berries instead of building for the enemy.

The first complete 0.4.124 run found seven failures. The replay and minimap doubles lacked current command controls. The cargo test ordered both Mills with Shift while still gathering berries, so the first job waited correctly. Redirect the worker to the first Mill with a plain click, queue the second and keep both three-food assertions. Confirm one Escape exits replay in Chromium with the live Military shortcuts open at entry.

## Crew orders at a missing House

After a queued House was deleted, six out of eight Mill builders stood idle. The final builder ran the completion callback before the stale order had been cleared for everyone. Repeated at different sites so different workers finished the roof. Recheck each pending site for ownership, construction and the type of the worker. Also preserve a Shift-click on an existing Lumber Camp as construction. Otherwise a villager with ten wood and nowhere to deliver can never finish it. Both scenarios work on reload.

## Transport pickup and landing

A right-click on the hull sent a soldier to (13, 10) and left him on foot. A cell order could put him aboard from (9, 14). At the far shore the ship still needed another click. Route both forms to the vessel and wait for edge contact. Keep a pickup active even at rest so both Shift and Stop work. Tested five passengers with the ship two cells offshore. All five were aboard at tick 100 and on separate cells in the destination by tick 148 with a queued crossing. The recorded walk and landing also match the simulation on replay without another snapshot.

## Unload by picture or key

After adding the picture the tests still failed on the final click. The camera returns fractions and the command needs integer cell coordinates. Use the tile under the pointer on the left-click, as the other ground orders do. Re-ran the complete trip with Escape, a cancellation by right-click and a final left-click for both inputs.

## Orders during a crossing

Reassigned a ship with five reservations after Stop, a move or Patrol before stepping. All three left the new recruit at (10, 13). Fixed immediate release on replacement. The same garrison label served both a building and a ship. That made a worker ignore the bell and lose the crossing when another worker returned to work. Kept the two destinations separate. An arriving Monk now holds his relic, which returns to the nearest free land if the ship sinks. A Trebuchet at (9, 10) had moved to (10, 10) before it packed. One already beside the hull boarded instantly while deployed. Both now pack first.

The computer steered around one Fish Trap, but a row on x = 29 or x = 22 from y = 13 through 17 stopped the boat. Filter both approaches by water reach before choosing a site. The original militia order worked when the ship was selected first and failed when it was last. Exclude the host from its own boarding party. A Villager sees a hull over fish and the UI now names it. A sheep in a group no longer gets an Unload order.

## Follow-ups

All observed failures so far are in game code. The engine already supports ordered commands, component changes and display time.

At 800 × 600 the new row took the right-click on the next berry bush in both the F and G tests. Keep the original clicks. Put compact portraits in the spare 72 pixels above the minimap. In a mixed shelter the remaining Villagers changed places with the Archers on the first release. Keep a fixed type order and size by capacity. Confirmed all 25 centres are clickable at 640 × 560 and 1280 × 720.
