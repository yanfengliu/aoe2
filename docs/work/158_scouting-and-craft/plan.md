# Give scouts a purpose and make close work and crowds readable

Status: active
Owner: Codex
Created: 2026-12-15
Updated: 2026-12-15

## Problem and outcome

In [the previous match](../157_living-settlements/plan.md) two computer scouts circled small pockets and three siege units shared the same spot. At close zoom some workers made contact with empty air. The aim is to make early exploration useful, show distinct participants in an assault and give gathering a visible point of contact.

## Scope

Codex owns design, tests, implementation, visual checks, integration and verification. Read-only investigations cover scouting and crowd geometry. Keep orders, fog, resource quantities, ranges, collisions, replay format and human control intact. Work in the game. Leave the engine and engine pin alone.

## Approach

Compare visits, knowledge, survival and outcomes on matched maps before and after directing scouts. Prefer known routes and give other tasks priority. Observe approaches to the same target in open space and narrow passages. Use the maintained scene capture and comparison tools before and after changes to workers and terrain. Check that more detail is visible at game scale and bounded in large scenes.

## Acceptance criteria

- [ ] Scouts escape the reproduced corner loop and increase coverage on the map sample without using hidden enemy information or taking over a human seat.
- [ ] Units sharing an approach use separate open contact positions when available and can still act when the only route is narrow.
- [ ] Original models and motion stay registered with the action. Compare fixed, random and unaffected views at full resolution, including fog and software controls.
- [ ] Review the integrated revision independently and pass local and hosted checks.

## Implementation steps

- [x] Measure scout movement and reproduce the overlap.
- [ ] Test and improve exploration and approach choices.
- [ ] Check materials and motion against close views and gameplay.
- [ ] Verify and ship.

## Outcome

The starting point is `6cc98adb5504165e7dd33a4c7b36d5e723d5308f`. Over ten game minutes on eight maps the 18 starting scouts averaged 52 distinct cells, 16 survived and only one seat located a relic. At the northeast corner of the patrol area on `aoe2-canary` a scout visited just two cells in 1,200 ticks.
