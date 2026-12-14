# Review 38: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/escape26.patch` has SHA-256 `11093e4d72b9a87182b3ab304f87ad8a1618b9183b319b9b777e28cf43c0e4a0`.

## Reviewers and coverage

Codex review_whole checked only the F63 repair against the round 37 working files.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 38, R10 recheck of F63 only. No remaining finding.

`src/app/bootstrap/escapeLayers.ts:93–104,137–147` gives native dialogs priority, dismisses a live result before opening the menu, and leaves replay handling intact. Escape now uses the same persistent dismissal as Close. `tests/browser/match-result-announcement.spec.ts:208–235` presses Escape from focused Close, verifies Resume focus and an unobstructed click, checks the footer stays visible after Resume, and still exercises Escape from a replay result.

I verified `escape26.patch` SHA-256 `11093e4d72b9a87182b3ab304f87ad8a1618b9183b319b9b777e28cf43c0e4a0` and all eight entries in `escape26.sha256` against both the checkout and an in-memory reconstruction from `pre26el`. The supplied logs report 52 Vitest and 19 Chromium passes. Static recheck only. I did not rerun tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No remaining findings. | The regression now follows the hint through a working Return to Game button. | None. |

## Verification

The eight hashes, working diff, status and reviewer hash matched. The regression passed with 52 focused tests, 19 browser tests, type checking and lint. I also verified the live card through Escape, Return to Game and a resize in Chrome and WebKit at 800 × 600 and 1390 × 820.

## Round outcome

Approved. F63 resolved.
