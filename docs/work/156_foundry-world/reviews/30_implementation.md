# Review 30: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/history25.patch` has SHA-256 `7125bee7e106e4bfb37460f82f0a1769e9c20b1303ec4927b341d117eaa32c12`.

## Reviewers and coverage

Codex review_io checked the prior session list, paged inspection and export, with attention to independence and storage consistency.

## Reports

The following report is the reviewer's own account.

### Codex review_io

Work 156 round 30. Request one consistency fix. Verified main 73bb02632cd257be3f8cf084bdfb46e630952472, staged tree ef7488c7edd88ea716aeea29b7b0472cbc855a26, history25.patch SHA-256 7125bee7e106e4bfb37460f82f0a1769e9c20b1303ec4927b341d117eaa32c12, history25.sha256 SHA-256 e5eb1a88f5ca902b1142832efc411fc8198b5e0988e74bca5c63d3d0c6812631 and all nine files at review start.

**P2. A concurrent writer can leave prior replay and export with inconsistent tick coverage.** src/game/recording/IndexedDBMirrorReads.ts:60–87 keeps the tick pages consistent, but lines 155–167 and 183–213 read metadata, other streams and sidecar bytes in separate transactions. This existing split now spans the entire page loop. Another tab can append to an unfinished session or discard it while that loop runs. RecordingService.ts:409–443 serializes only the local service.

To reproduce, seed an unfinished session with ticks 1–96 from tick 0. At the second tick getAll in tests/recording/previousSessionMemory.test.ts:22–32, queue another open mirror’s flushAll with tick 97 and checkpoint 97. The all-store writer at IndexedDBMirror.ts:351–355 waits for the tick read and precedes the later snapshot read. IndexedDBMirrorReads.ts:126–140 can then produce endTick 96 and persistedEndTick 97 with only 96 rows, which replayTickBounds.ts:30–35 rejects. Use one readonly transaction covering the session stores and reuse the attachment bytes in those rows. Assert an intact pre-write result or explicit rejection.

No further material findings. Key-only listing, sparse and nonzero starts, exact and partial page endings, abort handling, isolated reader edits and prior export bypassing lazy copies look sound for stable sessions. Static review only. No tests, browser, benchmarks, builds or gates run.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F58 | [Prior sessions during concurrent writes](#reports) | Accepted. Independent transactions let streams cross a write boundary. | Read all stores in one transaction and test inspection and export during a write. |

## Verification

The first 100 focused tests passed. A new second-connection test reproduced the split on both paths. It observed an end at 96 and a checkpoint at 97.

## Round outcome

One consistency repair required.
