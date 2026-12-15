# Keep settlements in view, show work in 3D and improve opponent decisions

Status: active
Owner: Codex
Created: 2026-12-15
Updated: 2026-12-15

## Problem and outcome

Follow [the Natural world release](../156_foundry-world/plan.md) with better framing on large screens, identifiable changes to the village during work, and a more purposeful computer opponent. At 1920×1080 the first zoom could cut off the town roof. In the baseline 15 Standard games all were still running at 45 minutes. Thirteen of 30 players had workshops and only two fielded siege.

## Scope

Codex owns integration and verification on main. The art worker owns the four original cargo meshes and their geometry tests. Codex owns in-game attachment and packaging. The read-only art and opponent surveys identified gaps in camera focus, terrain, gathering, build orders, routes and building targets. Keep the supplied geometry, existing AI, save formats and engine pins. Use original geometry for the new details. No external model service or art rebuild is needed.

## Approach

Use the existing camera and rendering paths, local play and repeatable before and after captures. Use the same match seeds to assess opponent changes. Check tactical decisions directly as well as match outcomes. Keep broad production and research changes in [work 151](../151_ai-train-reasons/plan.md) and [work 152](../152_ai-economy-research/plan.md) separate from local fixes.

## Acceptance criteria

- [x] The starting settlement and nearby resources stay framed across desktop sizes. Zoom and pan keep the intended point reachable.
- [ ] New details are visible through the game camera. Fog, selection, animation, level of detail and the software path remain correct.
- [ ] The computer responds to actual options, routes and targets. Regressions exercise legal alternatives and fallback cases.
- [ ] Compare matched games, play the human seat, check screenshots and performance, review the changes independently and run the repository and hosted gates.

## Implementation steps

- [x] Capture the current game and play 15 Standard matches of 27,000 ticks with three seeds per map on the starting map, Coastal, Gold Rush, Arena and Fortress.
- [x] Improve opening and zoom framing.
- [ ] Model terrain and gathering details.
- [ ] Test and improve opponent decisions.
- [ ] Verify the integrated release.

## Outcome

The baseline is 15a93342503582ea1e32f556ea1c51aae6a03d50. The external playtest was unavailable. Use local browser play and the deterministic match harness.
