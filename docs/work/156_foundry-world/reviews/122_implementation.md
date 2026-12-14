# Review 122: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the report.

Local review input `tmp/foundry-review/tier95.patch` has SHA-256 `5850f8a576d9184a4b0bf49b6ab524e52194f1b8e2beaac468c950936ba496be`.

## Reviewers and coverage

Codex review_whole rechecked F90 only, including the limits on draft and the dimensions of flags.

## Reports

### Codex review_whole

**Approved. F90 resolved.** Work 156 round 122, R10. Verified main HEAD `73bb02632cd257be3f8cf084bdfb46e630952472` and four files in manifest SHA-256 `a6c98f64c81ba086ba16a86dee5d3721087019fab6d193221c6ce1e0129be5b8`. Comparison with pre95b reproduced patch SHA-256 `5850f8a576d9184a4b0bf49b6ab524e52194f1b8e2beaac468c950936ba496be`.

The floating matrix and draft limit now use the tier’s vertical scale. Horizontal sampling is unchanged. This matches the loss pose’s scale and keeps elite pennants uniform. The new matrix check covers all live ship tiers and elite pennants. It failed on the original galley, then passed with all 83 focused cases. The loss transition was checked by inspection. Static F90 recheck only. I ran no tests.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F90 | Preserve the hull and flag scale through the full floating animation. | Resolved and independently checked. | The test checks every available ship and the scale of its standard. |

## Verification

The new test first caught the galley height changing by 0.01676. All 83 cases passed after the correction. Type checking and targeted lint passed.

## Round outcome

Approved.
