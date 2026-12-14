# Review 189: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/paving157.patch` has SHA-256 `f4e683179a1b90224714806ec4081c4e86dafc2385169c83866b14032b136194`.

## Reviewers and coverage

Codex review_whole checked both buildings in the pack, the flagstones and outer profile, entrance fit, dimensions, triangle budget, shots, tests and approval evidence.

## Reports

### Codex review_whole

**Approved.** Work 156 round 189, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 19 files and manifest SHA-256 `7d909530da62b17e8d69089d38cfa8a026528f6febdef961a8a9d6c4940a851f`. Comparing pre157 with those files and WebP hashes reproduced patch SHA-256 `f4e683179a1b90224714806ec4081c4e86dafc2385169c83866b14032b136194`.

No material findings. Only town and Wonder changed among the 21 packed models. Both retain their bounds, origin and hull. Comparing indexed triangles above 0.19 model units found identical positions, colours and ownership markings. The curb shares adjoining profiles, closes at the corners and reaches ground level. The supplied views show clear entrances. Town uses 11,682 triangles and Wonder uses 11,954, leaving 46 triangles on the latter.

Static review only. Logs show both new cases failing before the change, then 965 unit and 65 browser passes, 62 matching bake entries and stable exports in both scene orders. The two-height ray checks sample all sides but omit the extreme corners. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

Two failing ray tests on the former uniform slab. The new curb passed 965 targeted tests, 65 browser checks, types, lint, repeat bake and previews including the reversed order. Five control captures matched exactly out of 22 pairs. The town center and Wonder changed, along with their portraits, the opening illustration and slight WebP recompression in the facade sheet. The other 178 models matched. Close runs stayed at 60 FPS. The busy village ran at 59.0 and 58.8 versus 59.0 and 59.0.

## Round outcome

Approved.
