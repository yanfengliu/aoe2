# Debugging session — Town Center, Mill and food workers

## Symptom

The owner reported silent rally clicks, live animals yielding meat, fruit baskets and shuffling around sheep, an idle Mill crew and an empty Town Center shooting crude arrows.

## Expected vs actual

A worker should stay beside a carcass to collect meat. A rally point should be visible. Only Villagers inside a Town Center let it fire.

## Reproduction

Use the live bridge, getDebugSnapshot and displayed position smoother on shared-gathering-fixture, and the maintained capture script with town-center-defense-fixture. The former compares the commanded and drawn crews through delivery. The latter shows the result of ringing the bell.

## Investigation log

The six shepherds gathered at fixed fine positions, all north of the sheep. On the first load one worker delivered at tick 265 and resumed on 266. An empty Town Center fired at tick 1, before the first Villager entered at tick 14.

## Root cause

Town Center fire counted a base shot and every occupant. The selection panel read the base damage even without a shooter.

## Fix and verification

townCenterShelter.test.ts checks the volley, entry, exit, attack display and previously launched arrow. The original game failed the empty-building count and attack tests.

Food previously used the same picking action for berries and meat. At first contact a sheep or deer now becomes a stationary carcass, and only a butcher uses the short blade. Six workers reached two sides and held through their first load. A neighbour joining or leaving no longer moves a settled butcher in workerDirection.test.ts. A Mill now uses the recorded auto-gather command for each builder, verified across reload. The first flag capture showed the horizontal margin of the canvas as an offset. Mounting it on the map keeps it aligned in both aspect ratios. Verified a fresh recruit by ID after a starting worker died before training finished.

After a chase, a scout at (52, 33) turned at the first blocked step toward row 32 and visited two cells for 1200 ticks. The original game passed the patrol test. Removing the free arrow reproduced that route. Follow the bank to the opening when the scout is outside one edge. Retain the corner tests and the minimum visits in every patrol block.

Restrict the detour to a blocked step into the patrol area. Applying it to every obstacle in the return journey delayed the first garrison volley from tick 2553 to 4253. At the boundary the scout clears the bank and the original combat checks pass. At 640 by 560 the Castle summary took five lines. Pairing short and long values keeps the command deck within the fixed band.

The bottom commands shared the book and trade glyphs. Check each technology and action in the built card. The Imperial build panel extended three pixels too far after the page switch grew. Removing its bottom padding preserves the targets. A Fishing Ship showed Q Q because the card used the Villager's page prefix for every builder. Derive the hint and key handler from the same selection rule.

Replayed the boot game to tick 4802 after the movement warnings. At (51,28) eleven gatherers faced two clear exits. Worker 2161 on the eastbound line would let 2255 ahead, 2255 yielded to 2168 going west, and 2168 yielded to 2161. In a three-worker lane neither processing order admitted anyone. Considering only the leaders gives the westbound worker the turn in both orders. The standard games both reached Castle Age after the change.

The unit table gives sheep, deer and boar a decay rate of 0.25. Removing the shepherd left the full 100 on the sheep after 1200 ticks, and the deer kept all 30. With a stored next loss the deer now vanishes at 1200. A six-worker test accounts separately for the crew's cargo and two lost units after 80 ticks. Existing hunting tests assumed the whole animal could be delivered. They now check the recoverable amount and the rounding on the last load. The return-trip fixture needs enough meat left to visit twice.

The full pass caught a pending order whose worker had no heading at the start of the tick. Keep its position in the line until its own attempt. The existing late activation test and both opposing order tests cover this together.

After spoilage the first Town Center hits landed at 4627. The census had stopped at 3200. Start its 1200 ticks on the first arrow in flight. The trigger is the independent projectile slot, so a missing hit in the feed still fails. Keep the later 6000 ticks and every attacker check.

Meat was left behind as soon as a kill turned the animal neutral. The next assignment chose a live owned sheep first, and the wider search even accepted sheep belonging to another player. Cover both the shepherd's next animal and the computer's next food job, with blocked and fully staffed alternatives. In the first 45,000 tick replay after the change both owners again built Markets and Siege Workshops, traded and researched Capped Ram.

An opening raid struck Castle 2231 during construction at ticks 21477 to 21537. Builders added more health than the attackers took. Count the construction health still due alongside current health, rounding the same way a completed site does. This catches a hit even when the Castle ends the tick healthier. The coverage check still compares both directions.

The same replay instrument saw 2,916 ticks without changing cell while heading for fish. At 7500, 8300 and 9000 Villagers 2480 and 2507 were still at (11,7) heading east. Their wait clocks reset every 400 ticks, before the 750 tick relief rule could ever help. Both the crowded node review at 400 and the reroute at 600 skipped movement even if the new walk began with the same step. Request that step during the review. Cover a retained resource, a new one through the passage and a new one in the other direction.

After the fix the longest wait en route to fish was 892 ticks. In 14,673 comparisons while gathering from a sheep, no worker changed fine position. All 490 cargo increases in those comparisons were on a dead sheep. The default matches had no high warnings. They still had 54 and 46 medium warnings.

On tick 6330 the builder probe said the AI sent 2499 instead of the closer 2167 or 2193. Both already had moves to (10,12) ahead of the Mining Camp in the same command queue. The probe now counts withdrawals and garrison orders among the reservations it observes before judging the builder.

The 45,000 tick match kept both seats in Imperial and every producer type active across the two seats. Seat 2 reached Castle with 1,216 stone at tick 12500 and built the Workshop and Monastery. As it traded for Imperial its stone fell from 1,242 to 55 between ticks 13000 and 13200. It lost its Market by 24500, stopped short of a Castle and trained no ram. Seat 1 fielded a Capped Ram and researched the Castle upgrades. The recorded producer sets remain exact per seat. This does not establish how much the AI should save toward a Castle.

At tick 12555 the second seat could afford its Castle but no guarded four by four site fit. Even a diagnostic search spanning the whole map found none. This left 14 crew orders, seven of them for the one Castle. The second standard map gave 15 more in 20,000 ticks, with both Castles complete. Check every builder on both maps, keep the original map's 100 accepted placement floor and count at least 20 helpers across the two with real crew work required on each. Only the boot game supplies the exact content census.
