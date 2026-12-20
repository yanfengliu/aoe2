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
