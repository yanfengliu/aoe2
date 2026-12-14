# Review 194: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/stable161.patch` has SHA-256 `1d66b636b1a9866315f7f14e14231fdeb79fd6f1ce9df93628c92401c97c1f2f`.

## Reviewers and coverage

Codex review_whole checked the stable and horse geometry, assembly, pose, hit range, team identity and fog, the two viewing distances and reproducibility.

## Reports

### Codex review_whole

**Approved.** Work 156 round 194, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, 25 files and manifest SHA-256 `8b3c99be6fd9c3c003828be50e8c973c5f023f4bf7dc2885af8d5f9ce2385374`. Comparing pre161s with the working files and WebP hashes reproduced patch SHA-256 `1d66b636b1a9866315f7f14e14231fdeb79fd6f1ce9df93628c92401c97c1f2f`.

No material findings. Only the stable changed and the paddock horse was added in the affected packs. Together they use 11,535 triangles up close and 8,275 at field detail. Both preserve head and tail movement. The credited stall, vent and trough adaptations retain a 3.09 × 2.887 yard. Owner markings stay on the building. The actor shares the stable’s hit range and stays off the unit list. Damage retains the horse while fog memory, construction and placement omit it.

Static review of sources, packed artwork, captures and logs only. Evidence includes four initial failures, 997 unit and 65 browser passes, 63 matching bake entries and stable exports in both orders. The click test checks both outlines, though its central hit alone could also land on the building. I ran no tests, exports or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

Three initial failures and one for the covered trough. The final 997 targeted unit and 65 browser tests, type check and focused lint passed. Bake, terrace exports and reverse export order matched. Of 18 paired captures six matched exactly. The others cover new stable geometry, shade, panels and a small lossy icon encoding delta. The other 179 models did not change. Paired village runs both held 59.2 fps. A future test can distinguish the height of a hit on the horse from the wall behind it.

## Round outcome

Approved.
