# Review 186: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/mist154.patch` has SHA-256 `d8e8365f954b9cdec389f1ee3fb31ad221e95c0fa8cad147a858b3935ab0cc8b`.

## Reviewers and coverage

Codex review_whole checked unknown-cell isolation, edge clamping, the two shaders, texture packing, renderer swaps, backward seeks, rollback, detail coverage and frame-cost evidence.

## Reports

### Codex review_whole

**Approved.** Work 156 round 186, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472`, all 12 files and manifest SHA-256 `ac65cd43b0507288c49882c0f0ce0664972036404ebba607965884dba0d11d38`. Comparing pre154 with those files reproduced patch SHA-256 `d8e8365f954b9cdec389f1ee3fb31ad221e95c0fa8cad147a858b3935ab0cc8b`.

No material findings. Both shaders reject unknown owners before shading. Hardware, software and terrain details use the same eight directions and clamp at the bank. The software path retains one derived RGBA byte texture, preserves the source dirt and coverage, and skips rebuilding for brightness-only changes. Rollback rebuilds from restored bytes. Resizing, switching back to blend and disposal release the derived texture.

Static review only. The supplied logs show 102 focused and 55 browser passes. All 69 unknown samples stayed black in each tier. The WebGL comparison checks 81 positions per mask at neutral macro input, leaving the varying tint and drift to scene checks. The SwiftShader cost ratio was 0.795 against blend. Paired scenes showed stable rates but do not isolate worst-case full-map mask rebuilds. I ran no tests or benchmarks.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
No material findings. Short game samples do not isolate the worst case cost of rebuilding a whole visibility texture.

## Verification

Three rendering tests and a live brightness check reproduced the original issues. A new WebGL check caught an incorrect southern diagonal in development. All 20,736 mask samples now agree within one shade. Passed 102 targeted tests and 55 Chromium checks including software cost and context restoration, TypeScript and scoped lint. Compared 24 paired frames. Six controls held exactly and both opening frames changed only along the boundary. Alternating six-second checks held at 60 FPS in the close view and 59.2 in the larger game.

## Round outcome

Approved.
