# Review 45: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/portraits30.patch` has SHA-256 `fe69cce0b98d2361c2d6c077e2d76d5555a4d25edcd8d9a8d94d6bb8d0aba728`.

## Reviewers and coverage

Codex review_whole checked the small-group sizing, identity mapping, binary hashes and UI boundary.

## Reports

The following report is the reviewer's own account.

### Codex review_whole

**Approved.** Work 156 round 45, R10. No material findings in the portrait changes.

The HUD and world model use the same ID-based villager appearance. Selection and modifier clicks still operate on the original IDs and unit types. Commands without IDs keep their default image. The shared appearance helper introduces no renderer dependency or simulation write. The local sheet retains glyph fallback.

I checked §14.2 sizing across 2–60 members. The larger icons and HP rows fit the existing 298 × 94 and compact 398 × 70 pixel reservations, preserving command placement. I inspected all three supplied images. The browser test waits for group removal and still verifies the single portrait, sprite and exact selected ID. The supplied logs show 107 focused and 43 browser passes. Static review only.

Both supplied hashes matched. All 11 text files reconstructed from the prior snapshot matched the manifest. Both WebP hashes matched the binary delta. Patch SHA-256 `fe69cce0b98d2361c2d6c077e2d76d5555a4d25edcd8d9a8d94d6bb8d0aba728`.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | No further review for this change. |

## Verification

The old sheet and UI failed the appearance checks. At 800 and 1280 the old six-person panel displayed 16 px faces. A 21-unit group exposed an unbalanced last row. The corrected layout passed 107 focused tests and 43 browser checks. Tested all 57 model clicks on three saved states without a miss. Five fixed-view comparisons changed only the intended UI tiles and group layout.

## Round outcome

Approved.
