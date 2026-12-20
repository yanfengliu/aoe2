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

## Verification

The first pass used the animalStrike simulation and rendering suites, shared-gathering browser checks, the render store comparison and paired frames of one worker, a crew and a deer. See the [work record](../work/161_villager-work/plan.md) for the integrated checks.

## Follow-ups

All observed failures so far are in game code. The engine already supports ordered commands, component changes and display time.
