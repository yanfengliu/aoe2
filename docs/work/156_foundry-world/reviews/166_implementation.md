# Review 166: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/rangers137.patch` has SHA-256 `3cbe1432dd2e3ea61105fdd1e386687c6aede557270886f8f5645e3de1ee9fc0`.

## Reviewers and coverage

Codex review_whole checked body selection, fitted clothing and accessories, cloak motion and shared joints, owner colors and both levels of detail.

## Reports

### Codex review_whole

**Approved.** Work 156 round 166, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 42 paths and manifest SHA-256 `f947c04a5fa4aeca8612e5bdef3253de0f0f6f5ffe4dbca345ad9c7ceccd126a`. Comparing pre137 with those files reproduced patch SHA-256 `3cbe1432dd2e3ea61105fdd1e386687c6aede557270886f8f5645e3de1ee9fc0`.

No material findings. Both Longbowman ranks use the moving cloak and one separate back case. All five additional joints vary across idle, walk and action samples. The original 22 joint tracks, sockets and mounted archer fit are unchanged. Both models retain all 45 sole anchors at field detail, within 0.02 mm of prior positions. Both have 11,848 close triangles, valid finish spans and three dye strengths. The shared Anatomy change preserves owner keys while ordinary colors retain shading. Among the 63 packed entries compared by ID, only archer changed and longbow replaced the separate greenMantle.

Static review only. I inspected the supplied front, rear, dye and motion views. Logs show 13 initial failures, two dye failures, 621 focused passes, 66 browser passes and 57 matching bake entries. Both builds reached 60 fps close and 59–59.2 fps in the village. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| — | No material findings. | Accepted. | None. |

## Verification

The initial tests caught 13 failures. Both extra dye checks failed before fixing the shade assignment. The final 621 focused tests, 66 browser cases, TypeScript, targeted lint and build passed. All 57 outputs matched on rebake. Compared by ID, 169 models matched and the moving longbow outfit replaced the standalone cloak alongside the new archer. Both have 11,848 close triangles. Of 78 matched views, 29 controls were unchanged. Checked the others around archers, their attachments and shadows. The same low camera study shows red sleeves and collars after correcting 213 points that retained blue. No remaining unmarked shades of those keys in the packs. The close camera held 60 FPS on this host with the village at 59 to 59.2.

## Round outcome

Approved.
