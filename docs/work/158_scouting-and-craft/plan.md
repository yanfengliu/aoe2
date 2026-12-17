# Give scouts a purpose and make close work and crowds readable

Status: active
Owner: Codex
Created: 2026-12-15
Updated: 2026-12-17

## Problem and outcome

In [the previous match](../157_living-settlements/plan.md) two computer scouts circled small pockets and three siege units shared the same spot. At close zoom some workers made contact with empty air. The aim is to make early exploration useful, show distinct participants in an assault and give gathering a visible point of contact.

The owner also found the buildings too regular. Prioritise hand-cut silhouettes, textures that show material-specific wear, real progress under scaffolding and damage that responds to attacks and repairs.

## Scope

Codex owns design, tests, implementation, visual checks, integration and verification. Read-only investigations cover scouting and crowd geometry. Keep orders, fog, resource quantities, ranges, collisions, replay format and human control intact. The owner authorized joint work with civ-engine. Engine work 91 owns shared replay and execution costs. Verify the released engine distribution before advancing the game pin.

## Approach

Compare visits, knowledge, survival and outcomes on matched maps before and after directing scouts. Prefer known routes and give other tasks priority. Observe approaches to the same target in open space and narrow passages. Use the maintained scene capture and comparison tools before and after changes to workers and terrain. Check that more detail is visible at game scale and bounded in large scenes.

Check the roof courses, openings, foundations and team colours across all six building sets. Use the visible state of each site, including saves and replays. Keep a neutral memory under fog. Check where a material or silhouette changes and preserve the frame cost and picking behaviour.

## Acceptance criteria

- [x] Scouts escape the reproduced corner loop and increase coverage on the map sample without using hidden enemy information or taking over a human seat.
- [x] Units sharing an approach use separate open contact positions when available and can still act when the only route is narrow.
- [x] Building materials and shape show use and wear. Construction follows work completed even if a site takes damage. Damage changes the structure, and repair restores it.
- [ ] Original models and motion stay registered with the action. Compare fixed, random and unaffected views at full resolution, including fog and software controls.
- [ ] Review the integrated revision independently and pass local and hosted checks.

## Implementation steps

- [x] Measure scout movement and reproduce the overlap.
- [x] Test and improve exploration and approach choices.
- [ ] Recover late match performance and check worker routes near hostile buildings.
- [ ] Check materials and motion against close views and gameplay.
- [x] Check the replay diagnostics against a recorded match and verify the updated engine distribution.
- [ ] Verify and ship.

## Outcome

The starting point is `6cc98adb5504165e7dd33a4c7b36d5e723d5308f`. Over ten game minutes on eight maps the 18 starting scouts averaged 52 distinct cells, 16 survived and only one seat located a relic. At the northeast corner of the patrol area on `aoe2-canary` a scout visited just two cells in 1,200 ticks.

The revised scouts averaged 251 distinct cells each, 17 survived and eight seats located a relic. Three units reached separate sides of the same building in the open while the single entrance continued to work. The 30 paired 90-minute games on the initial scout revision fell from 24 endings to 19. The smaller army adjustment reduced total worker losses from 2,153 to 1,978 but finished only 18 games. One Coastal match contained 70 of the 78 deaths under defences. At tick 50,525 sixty workers set off toward a single boar beside a hostile Town Center. Limiting emergency trips to one at a time left 57 workers alive. The matched games now have 1,907 worker losses including 16 near defences. They still have 18 endings. A review of the twelve unfinished games found slow attacks on walls, unaffordable siege production and farms left fallow after the wood ran out.

At `7e55ca7748d0ccec9a394b44031ab33d7431ad42` a building rises in nine courses after the initial site. The walls and roof can break separately from the crew’s scaffold. A check across 2,268 combinations of site progress and damage found all 756 flame positions on surviving faces. The 43 matched in-game views include three healthy views of a house, a completed settlement and an initial foundation with no pixel differences. Repairs restore the original geometry. [The implementation review](reviews/0_implementation.md) led to checks of damaged plots, visible team colours and software shadows. [The follow-up](reviews/2_integration.md) includes the depth test for walls across both orientations. The lighting checks cover detached flames, surfaces left standing and repaired buildings.

The [opponent review](reviews/1_implementation.md) led to tests for shortcuts under fire and a Mill ordered before a ram trade. Through `132fb1cd0478b209aa69ea4a0aaf78874283d945` the revised escorts and reinforcement orders completed 18 of 30 games with ten workers lost near static defences, down from 38 at the original baseline. Check the latest corrections on the same maps before drawing conclusions about match strength.

The retained civ-engine 2.15.8 distribution at `eb3b741bac6a83356a296e401c710337b2975d9f` passed its upstream checks. The recorded game from `3f30eccb1343853bf0f02b5921f86e6eb7607e3a` passed all 37 replay segments and 36,099 transitions using those game rules. The inspector checked 1,201 submissions, including 154 rejected, and 1,047 executions. Strict trace also finds three empty human-queue writes at ticks 1, 9,875 and 31,381. Live input drained the queue between ticks. The replay had already consumed those orders. With changed scout logic, trace locates the first actual movement difference at tick one instead of waiting for the first thousand-tick checkpoint. The save and recording formats are unchanged. The changes through `edec9697c58653528e11da82bbaaae719c0edd17` passed local verification and the hosted corpus. The [fourth review](reviews/4_implementation.md) records the two CI failures that passed on retry and the corrections made before the next delivery.

At `0bdaffacc3c534877ac7a4040e1eb1b2462d4b0c`, walls hold their axis when a neighbor falls. The final building finishes collapsing after victory while the game stays on its last tick. Closing the result card at tick 1 and advancing the view by 420 and 1,950 ms previously gave identical pictures. The new images show the fall and the cleared ground with identical surroundings. Sampling rendered surfaces also caught solid stone under a predominantly timber house. The final models leave splintered boards under the house and broken masonry under the castle. Controlled captures and ray tests cover damaged buildings and construction sites.

The game now uses the verified civ-engine 2.16.0 archive at `081a42198315100ae773b1f9ba8b2a7d03cac8b1`. Both fog representations produced identical saves and rendered states. Compare performance on both paths with the same engine. The 0.4.45 release passed [CI](https://github.com/yanfengliu/aoe2/actions/runs/50006497941) and [playtest-corpus](https://github.com/yanfengliu/aoe2/actions/runs/50006497789).

The [command and collector review](reviews/5_implementation.md) covers the exact command queue, reload order and retreat. A new recording at `0af99d5d0744d305b04754b18f5a2dd774e3344e` passed the strict trace across nine segments. Both seats brought a relic home on the starting map. Check the wider sample before judging the effect on the opponent. The 45,000-tick census changed when the collectors took different paths. In the repeat comparison on the quiet map the second economy ended with 60 workers instead of 34 and the two seats completed 30 distinct technologies instead of 33.

The [siege review](reviews/6_implementation.md) covers the wall approach, running gear, moving beam and several attackers sharing one opening. At `f227319bc6e45a986efaa00b3a798029e3561916` the three orders produce three separate carriages. Comparing 133 matched frames and three still controls also checked the first blow and movement through the gap. The 252 affected tests, 173 architecture checks, typecheck, lint and build passed. Remaining work includes late-game decisions, tool contact, the visibility comparison and release verification.
