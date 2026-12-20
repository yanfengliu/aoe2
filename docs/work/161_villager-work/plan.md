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

The longer match exposed a missed production building. Check the computer's wood income, its choice of upgrades and the resulting unit roster. Keep the same age, unit, builder, producer and battle checks.

## Acceptance criteria

- [x] A villager visibly strikes before the animal falls. No meat comes from a live animal.
- [x] Tools strike the assigned resource. No substitute trunk appears.
- [x] A free builder helps nearby after completion without displacing a queued order or normal gathering.
- [ ] Check the surrounding work transitions, including replays, save and restore and real inputs.

## Implementation steps

- [x] Reproduce the reports and record the reference.
- [x] Verify worker contact and the transition to harvesting.
- [x] Verify builder continuation and interruptions.
- [ ] Run the game, gate the changes and check CI.

## Outcome

The installed Early Economy tutorial (cm1.wmv at 15–17 s and 43–55 s) shows when a sheep falls and where a woodcutter stands. The [published builder rule](https://www.ageofempires.com/news/aoe2de-hotfix-45185/) includes foundations in fog. Reference use was limited to timing and behavior.

The first strike uses eight simulation ticks. The first worker's arrival at tick 64 now leads to impact at 72, the fallen pose at 75 and the first food at 87. Checked all three rigs, the selected group after a kill and the walk at six frames per tick. The live HUD and the on-read render store agree through the last falling frame. Headless 1920 by 1080 comparisons show changes to workers, the animal, selection and group commands. Some rounded HUD corners differ by one channel level.

Free builders use the existing queued construction path. After player orders and local gathering, prefer a crew to an unattended site. Check reachability per worker. A diagonal site within five tiles qualifies. A deleted Shift link no longer blocks the next job. The tests place two Houses with desktop controls, check the resulting group, then verify automatic farming and woodcutting. The computer already assigns an economic job to free builders in the same tick.

The [game data pinned by the combat tests](https://github.com/HSZemi/aoe2dat/blob/c0cec9ba/data/full.json.xz) matched the fixture checksum. Units 123 and 218 use a two-second attack cycle and a 1.5-second task cycle. The [community test of ordinary trees and Sappers](https://forums.ageofempires.com/t/monk-and-hill-bonus-question/114655) supplies the hit counts. Use the first hit halfway through the attack, keep a landed notch on the tree and let a second woodcutter finish it. A partly harvested tree in an old save is already down. The nine-tick fall and pivot about the original root are our presentation choices.

At both zooms the axe and pick now reach the visible resource. The scene no longer contains a separate log or chunk of ore. Saved and live views agree on the tree falling. The second worker can right-click the stump and work on the same wood. A full-rate run also checked the final approach and both swings from the first worker’s side.

Next to trees, choose the shortest reachable safe path over the four sides. On the island fixture the first delivery moved from tick 407 to 389. The crew and selection checks include the final frame of the tree falling. A sweep of 528 tool contacts found five misses at the last shelf of limestone. Lowering just the last pick swing for the right hand brought all 528 within 0.04 tiles of the assigned surface.

The installed Promisory escrow.per (1102–1144) informed when an established village buys Double-Bit Axe. This game spends spare income after earlier commitments. It does not reserve an unaffordable upgrade. Tests cover a raid, a village below ten, an age advance, a House and the next Villager.

In the high-resource 45,000-tick match both seats advanced to Imperial Age and all recorded producers stayed active. The census changed from 15 buildings, 16 units and 31 technologies to 14, 20 and 34. The second player built a Castle instead of a Watch Tower. A tower appeared in the combat match. The union added Battering Ram, Cavalier, Mangonel and Throwing Axeman, plus Cavalier, Double-Bit Axe and Plate Mail Armor research. Both players gained research at their Lumber Camp and the second gained Castle research, Castle training and siege training. The second lost Two-Handed Swordsman and its upgrade. Hoardings and Sappers moved from the first to the second player. No previously observed unit or technology disappeared from the union.

The compatibility pass covered the first gathering cycle in older saves, including fractional progress, then a second save between axe hits. Old recordings without an input slot keep the original harvest rules. Live matches use the new work sequence.

Automatic approval review previously denied the external CLI review because sending private source could expose it. Keep the review local and inspect the exact changes and fixture results before landing.
