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

## Acceptance criteria

- [x] A villager visibly strikes before the animal falls. No meat comes from a live animal.
- [ ] Tools strike the assigned resource. No substitute trunk appears.
- [x] A free builder helps nearby after completion without displacing a queued order or normal gathering.
- [ ] Check the surrounding work transitions, including replays, save and restore and real inputs.

## Implementation steps

- [x] Reproduce the reports and record the reference.
- [ ] Verify worker contact and the transition to harvesting.
- [x] Verify builder continuation and interruptions.
- [ ] Run the game, gate the changes and check CI.

## Outcome

The installed Early Economy tutorial (cm1.wmv at 15–17 s and 43–55 s) shows when a sheep falls and where a woodcutter stands. The [published builder rule](https://www.ageofempires.com/news/aoe2de-hotfix-45185/) includes foundations in fog. Reference use was limited to timing and behavior.

The first strike uses eight simulation ticks. The first worker's arrival at tick 64 now leads to impact at 72, the fallen pose at 75 and the first food at 87. Checked all three rigs, the selected group after a kill and the walk at six frames per tick. The live HUD and the on-read render store agree through the last falling frame. Headless 1920 by 1080 comparisons show changes to workers, the animal, selection and group commands. Some rounded HUD corners differ by one channel level.

Free builders use the existing queued construction path. After player orders and local gathering, prefer a crew to an unattended site. Check reachability per worker. A diagonal site within five tiles qualifies. A deleted Shift link no longer blocks the next job. The tests place two Houses with desktop controls, check the resulting group, then verify automatic farming and woodcutting. The computer already assigns an economic job to free builders in the same tick.

Automatic approval review previously denied the external CLI review because sending private source could expose it. Keep the review local and inspect the exact changes and fixture results before landing.
