# Review 71: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/footing51b.patch` has SHA-256 `b8c4616796c3411fa7492cc7563914f17c90ef10bcafb4004b22386ebe80bd58`.

## Reviewers and coverage

Codex review_whole rechecked only the spacing and motion fixes for F73 and F74.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved. F73 and F74 resolved.** Work 156 round 71, R10. HEAD was `73bb02632cd257be3f8cf084bdfb46e630952472`. Both supplied hashes and both manifest entries matched. Comparing against pre51b reproduced patch SHA-256 `b8c4616796c3411fa7492cc7563914f17c90ef10bcafb4004b22386ebe80bd58`.

F73 now releases the inset as the original step reaches the seam. The test follows each spaced walker by ID on both axes through three bank patterns, checking terrain and a 0.055-tile frame limit. F74 preserves inward spacing and bends the outward shift into the remaining room. The reported pair now has about 11.8 projected pixels of separation. Both land and ship cases require over 10 pixels.

Static recheck only. The supplied logs show all three new cases failed before the repair, then 33 focused checks passed. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F73 | [Shared seam crossing](#reports) | Resolved. | Test both walkers on both axes and three bank patterns. |
| F74 | [Projected spacing](#reports) | Resolved for the reported pair. | Two figures now have 11.80 pixels between them. A fully coincident 16-unit group is still very tight. |

## Verification

The three new cases failed before the change. The revised implementation passed 848 renderer tests and 22 browser checks. The 50-minute save selected the correct worker with a real click and a small marquee after changing selection. The active view now uses Natural only at the owner's request. The shoreline test also covers ships and replay rewinds.

## Round outcome

Approved.
