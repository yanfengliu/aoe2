# Review 31: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/history25b.patch` has SHA-256 `46d65fe07e3c8ed0b3371d9b290069651e128570c4474dbf28a99b30b1f0d76f`.

## Reviewers and coverage

Codex review_io checked the F58 repair and the concurrency regression cases.

## Reports

The following report is the reviewer's own account.

### Codex review_io

Work 156 round 31. Approve F58. Verified main 73bb02632cd257be3f8cf084bdfb46e630952472, staged tree ef7488c7edd88ea716aeea29b7b0472cbc855a26, history25b.patch SHA-256 46d65fe07e3c8ed0b3371d9b290069651e128570c4474dbf28a99b30b1f0d76f, history25b.sha256 SHA-256 5a2cdce6a250c87fc9fc005123ffdc93961dec560b0ca29a3868a0bc115c3f77 and all five manifest files.

src/game/recording/IndexedDBMirrorReads.ts:59–86,184–243 and IndexedDBMirrorQueries.ts:22–31 use the same all-store readonly transaction for metadata, every tick page and the remaining streams. Assembly waits for completion and abort rejects. IndexedDBMirrorReads.ts:153–163 embeds the attachment bytes from that transaction, closing the separate sidecar read window.

tests/recording/previousSessionMemory.test.ts:22–34,100–144 queues a second connection’s append at page two, verifies the 96-tick image for both inspection and export, then checks the 97-tick image and changed attachment on the next export. Lines 146–158 check abort and retry. No residual consistency finding. Static recheck of F58 only. No tests, gates or builds run.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F58 | [Prior sessions during concurrent writes](#reports) | Resolved. Metadata, paged rows, snapshots and sidecar bytes now share one read transaction. | Keep the two-connection and abort cases. |

## Verification

All 102 focused tests, type checking and lint passed. In Chrome and WebKit a second connection changed a marker and attachment between tick pages. The current export included both old values and the next export included both new values. All 420 ticks of an eight-player export verified. The mean extra Chromium heap during inspection fell from 122.27 MB to 48.45 MB in two runs per version.

## Round outcome

Approved for this scope.
