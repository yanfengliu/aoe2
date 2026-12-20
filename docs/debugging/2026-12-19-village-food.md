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
