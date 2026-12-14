# Review 12: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/maps2.patch` has SHA-256 `621bc66d82fbf292ca115393987e771427640a94578b24a4974661378dbbc590`.

Local review input `tmp/foundry-review/maps3.patch` has SHA-256 `b36475b85d6ffd58f40838d903a4c5380bc5c90b0731a368067a8b54424d0273`.

## Reviewers and coverage

Codex review_maps revisited invalid requests and checked the extended Islands openings and diplomacy correction, including actual disembarkation records.

## Reports

The following reports are the reviewers’ own accounts.

### Codex review_maps

Approved. I rechecked the invalid count, Islands wood supply and allied visitor corrections on aoe2 main `73bb02632cd257be3f8cf084bdfb46e630952472`. All 16 base and output blob IDs matched the retained `tmp/foundry-review/maps3.patch`, SHA-256 `b36475b85d6ffd58f40838d903a4c5380bc5c90b0731a368067a8b54424d0273`. The earlier `maps2.patch` differed only in the reserve-tree assertion. The final assertion correctly uses the same Manhattan distance as `src/game/simulation/bridge/systems/dropOffAnchor.ts:84–86`.

The direct-count finding is resolved. `src/game/simulation/mapGeneration/constants.ts:43–48` normalizes NaN to two before choosing dimensions, positions and the Standard outpost. All nine setup scripts, three fixed fixtures and a custom procedural seed produced the same full scenario hashes as their original duels. A direct NaN Islands bridge opened with two owners and a 60×36 world.

I probed each three- through eight-player Islands layout through the live passability grid. The reserves added at `standardVariantMaps.ts:337–349` amounted to 49 trees per seat. Every home could harvest at least 14 neutral reserve trees within camp range, every forest tile had a tree, and every worker retained a land route to its own shore. I read the implementer’s eight-player Two sides trace and counted 150 landings by 125 distinct units on the opposite island through tick 24,000. I checked the first against the saved world at tick 14,145. The match was still running at the end of that probe.

For `src/game/simulation/bridge/systems/aiSystem.ts:167–174,273–300`, I exercised owner 3 with nonconsecutive allies. A visiting ally caused no sighting or shelter order. The same hostile visitor did, and a simultaneous hostile unit with a higher ID still registered behind the ally. A separate visibility-filter control confirmed an unseen hostile visitor was ignored.

These were bounded, serial in-memory checks. I did not rerun the long match, browser or full suite and made no checkout edits.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F33 | [Friendly visitors](#reports) | Accepted. An ally approached a town and sent all 25 of its workers home. | Use enemy relations in base sightings and cover an allied visitor, hostility, towers and free-for-all. |
| F34 | [No fleet in a full Islands game](#reports) | Accepted. Eight settlements exhausted the nearby timber before they could afford docks. | Give larger Islands openings mirrored reachable reserve groves. Keep two-seat generation unchanged. |

## Verification

The matched tick 6000 save showed a different result at tick 7125. The corrected town kept all 25 workers outside. At tick 8055 it had collected 3717 resources against 2939. The revised Hard eight-player two-team match ran from tick 0 through 24000, with 150 observed landings and 289 kills. The previous run, resumed from tick 12000, had none by tick 24000. The match was still in progress. All 41 focused checks passed.

## Round outcome

F25, F33 and F34 verified within these controls. The run demonstrates viable crossings. It does not establish late-game balance or an eventual winner.
