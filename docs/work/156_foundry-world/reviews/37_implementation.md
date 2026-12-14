# Review 37: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/card26.patch` has SHA-256 `a4f8890d30b80490b22c3dbc8fe64d92963a4caca25a25ca574a21eced65ff30`.

## Reviewers and coverage

Codex review_whole inspected the result card, summary, menu, size constraints and tests.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

Work 156, round 37, R10. **Changes requested** for the live score card hint.

- **Medium** — `src/ui/hud/matchResultOverlay.ts:57–60,117–124` tells the player to press Esc for the menu while the result is covering it. Finish a live timer draw and press Esc with Close focused. The fallback in `src/app/bootstrap/escapeLayers.ts:111` opens the menu and `src/ui/hud/gameMenu.ts:113` focuses Resume. The result stays up, intercepting clicks at z-index 118 over the menu at 50 (`src/hudResult.css:2–10`, `src/styles.css:940–948`). The stack predates this patch, but the rewritten hint still directs the player into it. Say “Close, then press Esc for the menu” and exercise that sequence, or dismiss the card on live Esc before showing the menu. Verify Resume receives focus and can actually be clicked. `tests/browser/match-result-announcement.spec.ts:208–225` checks only the live wording and presses Esc in replay.

I found no other material issue in the requested scope. I traced score and winner refresh, timer formatting, selection and replay placement, and native dialog focus return. I inspected the three supplied Chrome and WebKit captures and focused test changes. Static review only. I did not run the app or tests.

I verified SHA-256 for `card26.patch` (`a4f8890d30b80490b22c3dbc8fe64d92963a4caca25a25ca574a21eced65ff30`) and `card26.sha256` (`d6d7036c1a49908d84e1bc8baa13057fdcfb317bf78d125c1522c84e697cd230`). All 14 files matched the manifest both in the checkout at intake and reconstructed in memory from `pre26e` plus the patch.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F63 | Escape focused an occluded menu button at a live game result. | Accepted. The player could follow the hint and then lose access to the menu. | Dismiss the live card through the same path as Close, then open the menu. Cover live and replay controls in a browser. |

## Verification

I verified the input and report hashes. The first 78 focused and 28 browser checks had missed the keyboard case. I reproduced the overlay collision in a browser before the repair.

## Round outcome

Changes requested. Round 38 covers F63.
