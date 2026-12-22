# Battle controls, motion and conquest

Status: active
Owner: Codex
Created: 2026-12-22
Updated: 2026-12-22

## Problem and outcome

A player can clear an entire army and be left looking for a wall. An allied Wonder can give its own side a defeat. A unit can jump across the screen on its last frame. Make a match's orders and outcome clear, with continuous movement through the last visible action.

## Scope

Integrate the preceding 25 commits and the associated crossing corrections. Work on the existing game, its own art and control scheme. Keep simulation authority in the game and visual movement in the renderer. Preserve saves and respect the current player's sight.

## Approach

Use installed command names and match rules, real keystrokes and pointer input, the existing match recorder and the full production camera. Compare identical ticks with hardware and software rendering. Exercise competing conditions, late-game searches, worker contact and the end of a match.

## Acceptance criteria

- The existing transport and worker changes pass their checks and the outgoing history reaches main.
- Compose original music that supports the action and leaves alerts clear. Polish the HUD, resource bar, selection, map and command feedback. Controls remain useful while paused, in a crowded village and at compact desktop sizes.
- A match ends for the right side and the player can see a pending victory in time to respond.
- A visible loss stays where the unit stood and proceeds smoothly between ticks and through the end of play.
- Verify affected tests, headless interactions, self-play, full local gates and remote checks.

## Implementation steps

- Review and verify the queued work and finish the transport follow-up.
- Reproduce and correct battle, victory and command issues in small steps. Review the real views and test saves, replay and input.
- Verify and deliver the integrated game.

## Outcome

Opened on 09d48f7d. Production build passed. Initial inspections covered the opening town, a close view, moving group, map overview and skirmish setup.

Delivered the first 25 commits and four follow-ups at f5fe68ff. Both remote checks passed. Compared the new fall, interface, score and weapons in the offline gallery. Tested team outcomes under live controls and replay, a scout retreat and a line of workers passing in both directions. A second self-play inspection found a one-cell bend and a scout on a cut-off shore. Resolve those and exercise training in batches while retaining the current save format.

Addressed the blocked melee positions behind the 1,596-tick and 322-tick waits at the Lumber Camp, a Scout’s blocked exit, a ram’s inference about a hidden wall and the queue display in old recordings. Verified both the short and extended detours, including another wall around the corner. The headless Ford playthrough ended at 22,020 ticks with all 23 recorded segments accounted for. External playtesting was unavailable because automatic review declined sending screenshots to an external service. The local run used the real mouse, keys and a second computer player.

On a repeat of the 45,000-tick conquest check, the second player lost four workers within the static defence margin. Two were chopping the same woodline before retreat and two were on the same stone edge. Visible mobile enemies now influence the next automatic assignment. The longer match reached Castle Age on both sides and ended by conquest at tick 48,113. Two deaths remained inside the census margin. Gates and delivery apply to the integrated build.
