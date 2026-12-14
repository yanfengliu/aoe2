# Review 3: implementation

## Target

aoe2 main at `73bb02632cd257be3f8cf084bdfb46e630952472` with the uncommitted changes identified in the reports.

Local review input `tmp/foundry-review/round3.patch` has SHA-256 `81bd2de740a2c86aa3d181f82200234be1ca8cd7b5f7069f553729e3f8003f2b`.

## Reviewers and coverage

Codex review_gates checked the CI workflow, benchmark collection, rasterizer selection and related tests.

## Reports

The following reports are the reviewers’ own accounts.

## Codex independent review of browser and CI tooling

I compared the ten assigned paths against main `73bb02632cd257be3f8cf084bdfb46e630952472`. Each diff matched its section of `round3.patch` (SHA-256 `81bd2de740a2c86aa3d181f82200234be1ca8cd7b5f7069f553729e3f8003f2b`). The SHA-256 of the ten `shasum -a 256` lines sorted by relative path with `LC_ALL=C sort -k 2` was `723282f4919e13faeb3bc3112371277aab324f2b462bc064277281fc52e5709a`.

### Material finding

**G1 – Require evidence of Metal for macOS GPU captures.** `scripts/captureMapScreenshot.mjs:247–253` converts a null renderer to the string `"null"`. The existing verifier in `scripts/captureRasteriser.mjs:60–81` accepts any nonempty GPU answer outside three CPU patterns. Extending it to Darwin allows an unknown, software or non-Metal renderer to pass, even though `tests/browser/suite-renders-on-the-gpu.spec.ts:100–105` rejects such answers. Pass the expected platform or backend into the capture check, require Metal on Darwin GPU captures and reject software. Add negative cases beside `tests/scripts/captureRasteriser.test.ts:41–45` for null, non-Metal and software answers while retaining the Windows and SwiftShader cases.

### Minor notes

**G2 – Stale comments.** `.github/workflows/ci.yml:251` still says ubuntu-latest and `tests/browser/suite-renders-on-the-gpu.spec.ts:21–27` still says Windows only. The older guidance in `docs/policies/rules/browser-specs.md:13` also predates the Mac default.

### Checks and limits

The Ubuntu apt failure predates this patch. Both system-library install paths now run in the same pinned browser job (`.github/workflows/ci.yml:222–226,338–344`). Four shards, headroom checks, Linux SwiftShader, the explicit CPU override and the Windows adapter check remain in place. The two art script targets exist (`package.json:7–8`). Root dependency declarations match the lock, all changes are dev-only, and the new or upgraded entries have consistent package URLs, SHA-512 fields and dependency ranges. Playwright stays at 1.59.1 (`package-lock.json:1004,3007,3026`). Scoped `git diff --check` passed. Static review only. I did not fetch packages, verify tarball contents, run audits, tests, browsers or builds, or recheck hosted CI. Those checks remain with the integrator.

## Findings and disposition

| ID | Finding | Disposition and reason | Repair or follow-up |
|---|---|---|---|
| F9 | [Missing renderer accepted](#reports) | Accepted. A null renderer hid an unknown platform. | Require positive Metal evidence on macOS and preserve missing renderer values. |
| F10 | [Outdated platform comments](#reports) | Accepted. Comments contradicted the actual runner. | Correct platform and runner notes. |

## Verification

Read the existing capture records and checked platform cases. See the first tooling report for execution limits.

## Round outcome

Recheck the two changes on a bounded diff.
