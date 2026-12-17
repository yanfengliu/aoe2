# Keep settlements in view, show work in 3D and improve opponent decisions

Status: complete
Owner: Codex
Created: 2026-12-15
Updated: 2026-12-17

## Problem and outcome

Follow [the Natural world release](../156_foundry-world/plan.md) with better framing on large screens, identifiable changes to the village during work, and a more purposeful computer opponent. At 1920×1080 the first zoom could cut off the town roof. In the baseline 15 Standard games all were still running at 45 minutes. Thirteen of 30 players had workshops and only two fielded siege.

## Scope

Codex owns integration and verification on main. The art worker created four original cargo models and four woodlot models with geometry tests. The opponent worker covered the initial land trade routes and measured the Arena assault. Codex owns integration, packaging and follow-up fixes. The read-only art and opponent surveys identified gaps in camera focus, terrain, gathering, build orders, routes and building targets. Keep the supplied geometry, existing AI, save formats and engine pins. Use original geometry for the new details. No external model service or art rebuild is needed.

## Approach

Use the existing camera and rendering paths, local play and repeatable before and after captures. Use the same match seeds to assess opponent changes. Check tactical decisions directly as well as match outcomes. Keep broad production and research changes in [work 151](../151_ai-train-reasons/plan.md) and [work 152](../152_ai-economy-research/plan.md) separate from local fixes.

## Acceptance criteria

- [x] The starting settlement and nearby resources stay framed across desktop sizes. Zoom and pan keep the intended point reachable.
- [x] New details are visible through the game camera. Fog, selection, animation, level of detail and the software path remain correct.
- [x] The computer responds to actual options, routes and targets. Regressions exercise legal alternatives and fallback cases.
- [x] Compare matched games, play the human seat, check screenshots and performance, review the changes independently and run the repository and hosted gates.

## Implementation steps

- [x] Capture the current game and play 15 Standard matches of 27,000 ticks with three seeds per map on the starting map, Coastal, Gold Rush, Arena and Fortress.
- [x] Improve opening and zoom framing.
- [x] Model terrain and gathering details.
- [x] Test and improve opponent decisions.
- [x] Verify the integrated release.

## Outcome

The baseline is `15a93342503582ea1e32f556ea1c51aae6a03d50`. The new opening scale, wildflowers, loads, mine faces, hearths and cut timber have 75 comparisons with before, after and difference images in the local gallery. Eight alternating samples of the same saved settlement at 1440×900 and 1920×1080 held 60 FPS on the test GPU. The comparison was between the new framing alone and the full art at v0.4.12. It does not bound slower devices.

A local player-one match at `3f30eccb1343853bf0f02b5921f86e6eb7607e3a` reached Castle Age, survived a cavalry raid and ended with a computer conquest at 60:09. The recorder verified 36,099 transitions across 37 segments with no gaps or divergence. The online playtest was unavailable. Local observation used the same browser host and a human seat with fog. Of 324 attempted commands, 311 were accepted. The diagnostics reported 89 movement warnings and nine timing outliers, none high severity. Some movement warnings covered active harvesting or a defensive wait. Two patrol scouts circled within small areas for 7,226 and 2,450 ticks. Pursue exploration and crowded-unit readability separately.

In 30 paired Standard games with six seeds per map, 24 ended by 90 minutes versus 16 at baseline. The 15 initial games went from nine to eleven and the 15 held-out games from seven to thirteen. Of the 24, eighteen ended by conquest and six by relics. No seed that previously finished hit the limit. Results vary by map and time to victory increased for some seeds. Both seats use the same logic, so these figures measure match completion. They do not measure a win rate against the previous version.

[Implementation review](reviews/0_implementation.md) and [integration review](reviews/1_integration.md) led to checks for multiple Market queues, a cut return route, a unit starting deployment during an order change, material ranges and click-radius examples. The final timing correction is `51ccb0cbb83457a5b2976bfe785ca436b312f459`. At `6cc98adb5504165e7dd33a4c7b36d5e723d5308f` a fresh set of 30 full runs matched the preceding 30 records on every outcome, tick and owner metric. The 7,524 passing unit tests included the corrected same-tick deposit check and a production census traced to the first age payment. Two tests were skipped. Six Chromium traces showed connection failures during page load. The integrated release at `edec9697c58653528e11da82bbaaae719c0edd17` passed full local verification with 7,759 passing unit tests and 483 passing browser tests. Each suite skipped two tests. The [corpus](https://github.com/yanfengliu/aoe2/actions/runs/49994306805) passed and [CI](https://github.com/yanfengliu/aoe2/actions/runs/49994306746) passed on retry. The [follow-up review](../158_scouting-and-craft/reviews/4_implementation.md) covers the two separate failures on the first CI attempt. [Work 158](../158_scouting-and-craft/plan.md) continues the scouting and close-view work.
