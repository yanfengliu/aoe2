# Review 83: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/orders59.patch` has SHA-256 `d4fe5274c8d536794cefa9e095f1cb8a8f8333c213464b3ac8032347623fb0bd`.

## Reviewers and coverage

Codex review_whole checked the production cards, queue, market layout and regression coverage.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Changes requested.** Work 156 round 83, R10. HEAD matched `73bb02632cd257be3f8cf084bdfb46e630952472`. All nine files matched manifest SHA-256 `d47baa17843462b3fd42864b81b501f5fede5f7f0adc8cc7141d15b3a710757f`. Comparing with pre59 including both new files reproduced patch SHA-256 `d4fe5274c8d536794cefa9e095f1cb8a8f8333c213464b3ac8032347623fb0bd`.

**F79.** `src/ui/hud/selectionPanel/buttons.ts:97,185` hardcodes the accessible name to the action and subject even when the bridge supplies a refusal. At boot select the Town Center. The disabled Feudal Age button reads “Research Feudal Age” with no prerequisite in its name. It cannot receive keyboard focus and the hover description is transient. The old implicit name shared this gap. The new explicit names must include the reason under `design/spec-final.md:2075`. Append the escaped reason when present and test both a locked age before hover and an unaffordable train option. Keep the short names when available.

The recipient rows preserve bridge order and command IDs. Group dispatch, shortcuts and queue bindings remain intact. The supplied logs show 488 UI and 91 browser checks passing, including queue positioning. The separate keyboard probe reached all 28 tribute buttons both ways at three widths. Its transfer was 130 gold charged and 100 gold delivered to P8. Correct “food” at `docs/work/156_foundry-world/plan.md:58`. Static review only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F79 | Some accessible names omitted the reason an order was unavailable. | Accepted. Both cases reproduced in Chromium. | Append the reason for training, research and market actions. Correct the gold verification note. |

## Verification

488 UI and 91 browser tests passed before review. The new tests then reproduced both missing reasons and confirmed that the building palette already supplied its reason.

## Round outcome

Changes requested.
