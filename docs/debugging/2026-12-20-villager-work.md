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

## Root cause

Arrival ran the first gathering step on the same tick. The animation remembered recent walks even with both feet planted. Sheep keep their entity when they die. Group selection only dropped destroyed entities. Loose pieces were deliberately added as a substitute for contact. Only the Shift construction chain and two drop sites had a next-order rule.

## Fix

A cancellable eight-tick first stroke runs through impact before a three-tick fall. During the approach, standing at the work site releases the walking blend. Check the shared clock and the animated blade in the actual scene. A group drops the fallen sheep, retaining the remaining Villagers and livestock.

The completion callback creates the Farm first and records normal local gather orders. Builders who remain free continue through the usual site chain. Checks on an abandoned site, a cancelled link and a replay from before completion cover the transition.

## Verification

The first pass used the animalStrike simulation and rendering suites, shared-gathering browser checks, the render store comparison and paired frames of one worker, a crew and a deer. See the [work record](../work/161_villager-work/plan.md) for the integrated checks.

## Follow-ups

All observed failures so far are in game code. The engine already supports ordered commands, component changes and display time.
