# Debugging session — Battle controls, motion and conquest

## Symptom

A defeated army may leave a match running. Marches, work and combat need checking where the rendered stance changes. Group actions and an opponent's victory clock can be hard to find.

## Expected vs actual

A player's remaining forces should determine Conquest. The simulation currently counts every wall and empty supply vessel. The live display currently reads only the human's two victory clocks.

## Reproduction

Use captureMapScreenshot.mjs for matching frames, captureSequence for motion, browser tests for pointer and keyboard interaction, ai:selfplay-audit for battles, replay:inspect and run-oracles for the recorded match.

## Investigation log

On 2026-12-22 the opening, setup, close worker, marching party and wide shots came from the same 0.4.126 production build on D3D11. The existing local stack includes the transport, garrison and relic changes. Its previous receipt covered a5e473b7.

On the transport fixture a packed Trebuchet beside the ship missed a same-pause departure. Cancelling a pickup during packing left the waiting unit stuck 33 ticks before completion. Reproduced on Stop, a replacement destination and sinking. Share the stationary and transition checks with the original movement and Stop paths. All four new regressions passed in transportOrders.test.ts.
