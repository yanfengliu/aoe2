# Review 3: shelter, field combat and relics

## Target

Check the combat and shelter changes following the fixed-seed Castle Age run. Check the two collectors that could pursue the same relic through enemy fire on the Standard map.

## Reviewers and coverage

Independent read-only Codex reviewers exercised specific saved positions and live simulation orders. Each report names its revision. The full verification suite runs separately.

## Reports

### Codex shelter_review

At `8242a94331eca0b27792c8e1d945083c0d754589` the same raid that had 39 Villagers repairing without wood at tick 100 now sheltered 15 Britons or 25 Teutons, with zero repairs. Direct human orders at damaged Town Centers, Castles and Watch Towers still repaired normally, Alt sent units inside, and allied and hostile clicks kept their distinct meanings. Two extra Villagers could fill no more than the buildings' 15, 20 or 5 places. Replaying a schema 2 order retained the old repair behavior. An older schema 3 recording with that combination of orders can diverge.

### Codex raid_review

At `ecd82143a0800cc5496810ffd77c43b524e7acbd` a Briton Elite Longbowman with 13 range and eight sight could keep firing at a hidden worker 12 cells away, passing over a visible Man-at-Arms three cells away. At `a173fb141565fa74588b2e614e702b564cb1b6c6` both fresh and existing orders hit the visible soldier, reducing its health from 45 to 27 in 70 steps. The hidden worker kept 25 health on a fresh order. On a standing order one arrow already in flight landed at step 23, leaving the worker at 15 for the rest of the test.

### Codex monk_review

At `2a8124e58ece4c3eed1097b47e76adb09679fe59` both relics reached the Monastery with either fresh or existing pickup orders. After a Champion killed the first collector, the idle Missionary picked up the relic 30 ticks later and stored it by tick 100. Stale references and enemy orders left the relic available. Help became eligible only after a continuous stall beyond 750 ticks. Schema 2 kept its prior orders.

## Findings and disposition

Fixed the bow range issue with a visibility check and tests for new and existing orders. The other two checks found no blocking issue. Older recordings still depend on the rules in force when the match was played.

## Verification

In the 45,000-tick Castle Age run the first player reached a peak of 25 troops. In a separate Standard run, both relics reached a Monastery and no carrier remained at the horizon. In 551 samples, extra orders for a relic already being fetched by the same owner fell from 232 to zero. The second seat still lost many Monks, with 27 disappearing between samples against 23 before the change. The check establishes that pickup work was shared. Tactical losses remain a separate problem.

## Round outcome

The independent recheck confirmed the visibility repair. These checks covered the listed revisions only.
