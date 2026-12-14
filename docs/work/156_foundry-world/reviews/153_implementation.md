# Review 153: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/grounded124.patch` has SHA-256 `4c02b9b98f3360ab94fb563a6671753a51a42ea6cd38498e11d26263d7a07b5d`.

## Reviewers and coverage

Codex review_whole checked the distance-to-phase conversion, sole selection and locking during simplification, animated contact including action blends, and rider exemptions.

## Reports

### Codex review_whole

**Approved.** Work 156 round 153, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 22 paths and manifest SHA-256 `de81fb5537a1682a1f557815b4ed13f421a439e5c4acaa288db8eb7865b4bc91`. Comparison against pre124 reproduced patch SHA-256 `4c02b9b98f3360ab94fb563a6671753a51a42ea6cd38498e11d26263d7a07b5d`.

No material findings. All 18 human models retain their original full triangles, animation clips and sockets. Each model's 44–70 support points are indexed at both draw levels. A common lower point across all sampled clips remains lower through their convex blends. The final height correction moves every joint together, including those read by attachments and picking. Stride follows the selected body and forward scale. Riders bypass grounding, and mounts and vehicles keep their previous cycle lengths. No gameplay changes.

Static review only. Supplied logs show 52 matching outputs, 390 focused passes including 54 contact and 16 stride cases, and 66 browser passes. The measured 512-actor pose cost increased by about 0.095 ms. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

A 72-sample idle and walk sweep at both detail levels rounds to zero millimetres of ground error. The tighter contact and camera-switch cases passed for all 18 bodies. 390 focused and 66 browser tests passed, plus types, lint, repeatable art and 28 image pairs. Character movement, faces and shadows changed. The empty shroud and two naval controls did not. On the M5, adding ground contact to 512 animated figures took about 0.095 ms per frame after moving support selection into the asset build.

## Round outcome

Approved.
