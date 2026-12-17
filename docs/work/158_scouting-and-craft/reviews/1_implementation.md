# Review 1: implementation

## Target

Opponent decisions on main from `6cc98adb5504165e7dd33a4c7b36d5e723d5308f` through `132fb1cd0478b209aa69ea4a0aaf78874283d945`. [Round 0](0_implementation.md) covers earlier presentation and replay changes.

## Reviewers and coverage

Independent read-only Codex reviewer ai_release_review inspected the exact changes and exercised group movement and purchases through the simulation bridge. The coordinator owns the longer paired matches. No external review ran.

## Reports

### Codex ai_release_review

Reviewed `6cc98adb5504165e7dd33a4c7b36d5e723d5308f..132fb1cd0478b209aa69ea4a0aaf78874283d945` against the game spec and tests. Two material issues reproduced in the live simulation bridge.

- **Scouts cross visible danger on a safe-looking move.** `aiScoutRoute.ts:41` retains only an endpoint. `aiScoutPhase.ts:43,60` accepts it and `playerCommandsSystem.ts:195` replans without threat clearance. In the `scout-watch` fixture, a wounded Scout at (13,13) facing a stationary Spearman at (16,11) chose (12,10). Its actual walk came within three cells despite a passable six-step detour keeping five cells clear. Preserve safe intermediate steps and test the cells actually visited.
- **An earlier building purchase can consume the first ram’s reserve.** `aiSystem.ts:242,251` schedules construction before production. `aiEscrowPhase.ts:133,136` tests the sale and opens its budget against the original stockpile. With 360 wood and five extra Houses in `ai-siege-ram-sale-fixture`, the AI ordered a Mill, a wood sale and a Spearman. At tick two it had 135 wood and 135 gold. The ram needs 160 wood. Deduct prior construction commitments from both checks and test the competing orders.

Reviewed visibility, patrol and combat roles, raid handling, gathering, ram approaches, wall support, reinforcements and legacy replay guards. No other material findings. Verified the simulation source matched the reviewed revision. No files changed, full gates or match sweeps run.

## Findings and disposition

- F5. Accepted. `72e0e840adc186a96c5cbd8c40c41b0bda18e523` shortens the leg when a shortcut or a tie could cross danger.
- F6. Accepted. `a15f0e038b619539dbdab523603acd3a2efbf6f5` deducts earlier construction from both the sale check and the purchases that follow.

## Verification

At F5 the coordinator reproduced a four-cell gap on the first step of both a fresh order and a move already in progress. Both now keep clear. All 72 focused tests passed. The F6 regression failed at 360 and 459 wood before the repair. With 460 wood the Mill, sale and subsequent ram all still work. The 168 focused tests, architecture, typecheck and lint passed. Full verification follows on the integrated tree.

## Round outcome

The coordinator fixed both findings and requested [a bounded check](2_integration.md) of the two reproductions.
