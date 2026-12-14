# Investigating the two recorded AI matches

## Symptom

The December 13 UTC corpus run reports 115 local movement warnings. The starting map’s first player finishes in the Feudal Age with 2296 food and 635 gold.

## Expected and observed

Both matches should finish, their replays should cover every tick and the report should help distinguish a worker carrying supplies along a short route from one waiting on a blocked task.

## Reproduction

Run `npm run playtest:corpus`. Use `npm run replay:inspect -- <recording.json> --verify --game-length 20000 --ticks 0,1200,4000,8000,12000,16000,20000,20001 --detail 16000 1` on each result. The maintained inspector checks playback, economy summaries and woodcutters. The movement check in `pinnedUnitsOracle.ts` identifies the intervals. Neither reports how often a specific worker gained or unloaded resources during each warning.

## Investigation log

- 2026-12-13 02:08 UTC. Both matches completed, passing the age and match gates. The reports contain 61 and 54 medium findings and nine low timing outliers apiece.
- 02:09 UTC. Both recordings verified with 20,001 transitions and 21 checkpoints each. No differences in state, events or command executions. At tick 16,000 both first players were sending woodcutters to six trees.
- 02:16 UTC. A trace of new buildings, farm food increases and the owner's wood balance showed eight new farms costing 480 wood between the Blacksmith and Archery Range. Two automatic refills used 120 more. Player one held over 1,600 food throughout.
- 02:20 UTC. A saved Feudal village with two farms spent its first 60 wood on a third farm despite funding the age and its food buffer. The first test failed on that purchase. The computer holds the wood only for a necessary hall. It uses the Town Center’s qualification check, civilization price and buffer amount. For extra farms it requires enough to pay the price and retain the buffer. The Town Center itself checks the two amounts separately. All 21 focused tests passed.
- 02:22–02:30 UTC. Ran the maintained `playAuditMatch` and `formatReport` once per seed in fresh processes on two frozen source copies. Standard difficulty and victory, both seats driven, 27,000 ticks each. Matched three seeds per map across the starting map, Coastal, Gold Rush, Arena and Fortress. All scenario digests matched.

| Measure over 30 players | Prior | Saving for research buildings |
| --- | ---: | ---: |
| Reached Castle Age | 27 | 27 |
| Reached Imperial Age | 12 | 14 |
| Sum of peak armies | 258 | 266 |
| Villagers lost | 441 | 457 |
| Losses within potential enemy defence range | 0 | 9 |
| Samples under two completed farms after first reaching two | 56 | 52 |

The four earlier Castle Ages saved 6,250 ticks in total on 250-tick samples. The other 26 results did not move, including three players still short of Castle Age at the horizon. These are observed games, not a forecast of win rates. All nine losses inside possible defence range occurred on the starting map, six at the same building location. Proximity alone does not identify the attacker.

- 02:30–02:44 UTC. Two longer checks failed with only the budget change. The conquest game missed its Crossbowman and the standard game missed a Villager relic delivery. I kept both tests and their limits. A builder trace later confirmed that a Castle opposite the work crew completed before the crew could finish its own. Earlier, the second player's woodcutters spent their trips in a queue beside a newly built House.
- The first site test reproduced a legal House taking the last passing space. On the same tick-12,000 save from the starting map, both trials used the same budget rule. At tick 12,150, the trial with the preference placed a House at (56, 28) instead of (41, 23). The next site was one ring farther from the search origin. At 14,000 the original three-cell passage contained 12 workers including seven returning with 70 wood. The trial had one returning with 10. By 15,000 the plot had been built on again. This is a local preference at order time.
- Sampled player two's woodcutters through tick 16,500. Positive changes in the load totaled 699 and 865 wood respectively. Time still trying to leave a cell after 120 ticks fell from 22,222 to 5,987 worker-ticks. Beyond 500 ticks it fell from 5,383 to 652. The longest individual wait still reached 765 ticks. The trial matched a fresh game with both changes at 14,000, 15,000 and 16,000 on units, positions, transforms, gathering, buildings and resources.
- 02:55 UTC. The same 15 scenario digests matched with both changes. Of 30 players, 27 reached Castle Age, seven earlier than the original and none later. Fourteen reached Imperial. The summed peak army was 265 and samples below two farms fell to 48. Losses rose to 477, none in possible enemy defence range. The site rule changed outcomes in two games relative to the budget-only version. Losses fell from 11 to 6 on the starting map and rose from 16 to 41 on Coastal. On Coastal the second player reached Castle Age at 16,500 instead of 25,500. Its opponent lost five workers before tick 16,500.
- The report now adds movement evidence. Re-ran the original two recordings under temporary prefixes. Compared the prefix of each annotated row to the original, retaining all 115 medium and 18 low findings. Of the 115 movement warnings, 75 had a cargo increase, 111 had a peak wait and some had both. Villager 2255 on the starting map gained cargo 70 times in 2,959 recorded updates. Villager 2519 had no gains in 1,392 updates and a wait of 777 ticks. These are recorded changes, with possible gaps in observation.
- 02:57 UTC. Both original long tests passed with the budget and House changes. In the standard match the AI delivered relics at ticks 22,624 and 23,272 and won at 33,271. The conquest match produced Crossbowmen and ran all 45,000 ticks.
- 03:04 UTC. The reviewer's end-of-recording example reproduced two missing observations. The note now includes the last recorded cargo and wait samples for the same worker still in the box. The oracle already counts position updates inside its chosen radius, so the report can identify a final exit without guessing the radius. A replacement, removal or actual exit still closes the interval before that step.

### The alarm and the way back to work

- A trace on Coastal matched the complete earlier audit record. Starting from its tick-19,000 save reproduced every world snapshot field at ticks 19,500, 19,600 and 20,000. The lowest visible enemy ID was 15 cells from the Town Center when another visible enemy was seven cells away. The alarm threshold is eight. At 16,500 the same Town Center had ten indoors and 13 incoming for its 15 places. Both mistakes reproduced on a grass map.
- The first trial counted incoming orders and preferred a visible enemy within eight cells. The second Coastal raid's first sample with somebody inside moved from 20,480 to 19,450. That trial failed the conquest test as the first player to reach Castle Age only fielded eight at once against the required ten. At ticks 25,112 to 28,892 a more distant enemy kept restarting the all-clear. At 27,002 all four surviving workers were inside and food stood at one. A second case had workers taking a detour long after the all-clear.
- The revised computer remembers the close sighting through the four-interval grace period. On the all-clear it releases occupants and sends approaching workers a move to their current cell. The Coastal tick-15,800 save peaked at 15 incoming and sheltered combined and cleared after tick 16,410 instead of 16,890 on ten-tick samples. The tick-19,000 save lost 23 workers through 21,000 instead of 26. Captures used identical cameras in each pair.
- A separate matched trial from the conquest save at 25,022 showed the cost of returning to work. The last four workers left at 25,232. Four of the five workers then alive died on long trips. The planned route from (51, 28) to the only work cell beside a Farm at (47, 27) measured 116 steps. Another exit at (47, 26) was already beside it. This remains an exit choice problem.
- The full conquest game from the start reached peak armies of 19 and 22. The standard test recorded four relic trips. Both files passed without changing their thresholds. A final capacity test reproduced the computer stopping at 15 in a Teuton Town Center. A single rule now gives the HUD, player orders, building entry and AI the same capacity. All 87 tests across 15 focused files passed.

| 15 paired matches, 27,000 ticks | Before alarm changes | With new alarm and all-clear |
| --- | ---: | ---: |
| Reached Feudal Age | 30 | 29 |
| Reached Castle Age | 27 | 27 |
| Reached Imperial Age | 14 | 11 |
| Sum of peak armies | 265 | 263 |
| Villagers lost | 477 | 424 |
| Losses in possible enemy defence range | 0 | 2 |
| Samples below two farms after reaching two | 48 | 29 |

Fewer losses did not guarantee faster development. One Gold Rush player missed Feudal at the horizon. One Coastal player missed Castle while another on Arena reached it.

## One order per responding worker

With enough wood for a building, the construction fallback took a worker still responding on the third quiet decision (tick 90). A Dock on a new crossing could also claim the only available worker before the alarm. Idle gatherers on their way to shelter still qualified for a group hunt. All three cases failed in the new tests before the fix.

Current games now reserve responders before builder selection, including the grace and release decisions. Hunt assignment honors reservations and standing commands. Older replay rules preserve the historical phase order. The focused suite passed 116 tests. Reloads from Coastal ticks 15,800 and 19,000 ran for 1,200 and 2,000 ticks. At 19,500, 19,600 and 20,000, saves still matched the previous alarm fix byte for byte.

## Town exits on divided ground

In the saved starting village at tick 25,022, the computer releases worker 2501 on tick 25,232. The farm at (47, 27) has one working cell to the north. The original plan went 116 steps from (51, 28) to (47, 26) and the target changed before the villager could arrive. Starting on that working cell gives immediate food. At tick 27,002, the same match had three workers, 45 food and 30 wood against one, one and ten. That comparison changes only the exit rule.

The hand-built wall in the regression test reproduced the wrong side. Use a bounded search from eligible work cells to compare the normal exit with other safe perimeter cells. Keep the normal position in an open base, for an enemy farm, when the job is inside a defence or when the worker could get trapped. A player giving a direct order keeps the usual position even on the divided map. All 128 focused checks passed, as did the three longer relic and Castle Age checks.

The 15 paired games used the original reference and the whole set of changes through this fix. Villager losses fell from 441 to 334. Castle Age counts stayed at 27, Imperial fell from 12 to 9 and Feudal from 30 to 29. Peak army totals went from 258 to 248 and samples under two farms from 56 to 41. In the third Gold Rush game, owner one lost all 26 workers before Feudal.

## Remote wood lines

The self-play ledger puts the first loss at (9, 25) on tick 6,970. The town anchor is (8, 8), well outside alarm range. At 6,910 all 25 villagers were on wood. Two visible militia came up to the forest and workers kept gathering while taking damage. No lumber camp had finished yet and the farm rule needs it. A camp completed too late to rescue the economy.

Check visible danger near the worker, separately from the bell. No new persistent state is necessary. Use a normal move, respect active orders and don't interrupt the other jobs in town. The isolated test first reproduced the missing walk. The hidden, allied, civilian, distant and blocked cases stayed put. From the same tick 6,002 save this left 24 versus zero villagers at 9,000, with 18 on food and a finished lumber camp. A fresh run reached Feudal on the 11,500 sample and Castle on the 18,750 sample. The building order was unchanged.

Over the same 15 games, 30 reached Feudal, 27 Castle and 10 Imperial (previously 29, 27 and 9). Villager losses rose from 334 to 379, below the original 441. No measured losses were within enemy defence range. The low farm count fell from 41 to 28. Several matches changed direction, including a different Gold Rush player missing Castle and a second Arena player losing more workers. The comparison measures this sample only.

A second decision could still interrupt the walk. With one worker and 600 wood, the queue took the worker for a building at tick 30. The move itself is enough to identify a trip to the edge of this Town Center. Renew the decision's reservation for that move. In the same trace sight ends on tick 69, the worker reaches the perimeter on 207, the order clears on 214 and construction is requested after arrival. The test checks the position and command directly. A pause inside the Town Center after arrival explains the later builder order at 420.
