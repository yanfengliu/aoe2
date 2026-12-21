# AGENTS.md — aoe2

## What this is

An AoE2-style RTS in TypeScript, built on the sibling `civ-engine` repo. Spec-driven: `design/spec-final.md` plus `design/stats/` is the authoritative game definition — kept complete enough that an agent can implement and iterate the whole game from it without further user clarification.

This repo's own rules live in [docs/policies/local-rules.md](docs/policies/local-rules.md). They add repository constraints consistent with the fleet constitution below.

<!-- FLEET-CANON:BEGIN sha=8b44e3e9b42d generated from ../fleet/FLEET.md by `npm run sync-canon` — do not edit inside this block; this repo's own rules go in docs/policies/local-rules.md -->
## Fleet constitution

Local rules cannot weaken `../fleet/FLEET.md`. [R13]

- Main agent owns delivery. Use subagents for independent work when they save main-thread tokens or improve speed or quality. Summarize bulky results. Keep small or tightly coupled tasks local. [R2, R3]
- `main` in primary checkout only. No side branches or linked worktrees. Check status first. Commit only your paths. Never revert or overwrite others' work. [R7]
- Push small coherent commits directly to `main`. Ask before force-pushing, history rewrites, deploying/publishing, major architecture/dependency/format/security changes, external actions or rule edits (propose in `../fleet/canon-candidates.md`). [R8, R14]
- Pass fast checks on intermediate commits. Pass full gates and inspect outgoing commits before push. Follow CI to completion. [R14, R15]
- Batch independent reads. Script routine work or lower effort. Back off after empty polls. At milestones trim stale context, keep evidence. [R5, R6]
- For substantial or high-risk changes, use independent review when available. Review the exact revision against the task's criteria; `../fleet/docs/skills/multi-cli-review.md` provides the review mechanics. [R10]
- Desktop only unless specified. Verify visuals headlessly at full resolution. Stop after 5 failed attempts per root cause. [R11, R16]
- Test or lint invariants and owner defects. Log owner defects in `docs/learning/defect-register.md`. Gitignore raw output. No binaries >512 KiB, files >1 MiB or `docs/devlog/`. Keep multi-session plans/reviews in `docs/work/`. [R9, R17, R23, R24]
- Node 24 baseline; plain words, one line per paragraph. Reviewers never hardcode CLI versions or model IDs; use the latest flagship model at highest thinking effort with fallback per `../fleet/docs/skills/multi-cli-review.md`. [R25, R28, R29]
<!-- FLEET-CANON:END -->

## Gates

`npm run verify` (defined in `package.json`) is THE full gate, wrapped with `node scripts/verify-receipt.mjs start` and `write`; verify a landing with `node scripts/verify-receipt.mjs check` (a run cut short through WMI exits 0; register, 2026-10-11). On intermediate code commits, run affected tests plus `npx vitest run tests/architecture --reporter=dot`, `npm run typecheck`, and `npm run lint`, and note skipped heavy gates in the commit message. Dependency audit gate: `npm audit --audit-level=high` (full tree and `--omit=dev`).

## Session start

Run `npm run ci:status` first. It checks CI and playtest-corpus on main, including failed attempts followed by reruns. Address a red remote gate first. Read `docs/learning/lessons.md`, and use `git log --first-parent -10` for recent history.

## Invariants & boundaries

- `design/spec-final.md` is authoritative. Persist every user-described rule, mechanic, content change, UX expectation, or constraint into it as part of the same task — a task is not done until the spec reflects the rule, and the spec must stay internally consistent (edit conflicting language rather than letting two rules coexist). (Established 2026-05-08 — a complete spec is what enables autonomous iteration.)
- Do not modify the `civ-engine` repo. If a missing engine feature blocks the task, report the blocker and continue safe independent work within scope.
- Record engine weaknesses in `docs/engine-feedback/current.md` as you work; before writing, audit the current file's freshness and prune stale or already-addressed items.
- Stay current with civ-engine: when the engine ships an update, check `../civ-engine/docs/changelog.md`, keep the CI engine-dist chain green (it fetches civ-engine's prebuilt tarball — engine must be green and pushed first), adapt call sites, and re-run the gates before other work.
- The playtest LLM model policy — one model for every harness call, the current pin, and the wholesale-swap procedure — is governed by `design/spec-final.md` §15.7; never bump the playtest pin anywhere else.
- TDD for behavior changes: tests first, testing the contract (app experience and mechanisms), not the code.
- A visual change is not verified until a before screenshot, the change, an after screenshot, and a pixel diff exist alongside the normal gates, and the diff shows the delta confined to the region the change was meant to touch. `scripts/captureMapScreenshot.mjs` + `scripts/diffMapScreenshots.mjs` are the maintained pair (`SEED`/`LABEL` env vars reach any scenario); one-off capture scripts are not.
- Playtest runs and observation tools report; they never generate or apply product fixes or touch Git. The manually invoked `playtest:canary` developer drill is a retained exception: it temporarily applies a checked-in seeded bug and restores its clean baseline. It measures oracle sensitivity, never selects or ships a fix.

## Conventions

- `package.json` version: bump `c` per non-breaking user-visible change, `b` (reset `c`) per breaking change, `a` only when the user says so; one bump per coherent shipped change; pure refactors/doc sweeps bump nothing.
- Keep current cross-cutting decisions and rejected approaches in `docs/design/`.
- Debugging: one file per session, copied from `docs/debugging/template.md`, which owns the copy-and-cleanup mechanics; when a later session invalidates an old conclusion, update that old doc rather than leaving it to mislead. An existing instrument comes FIRST, before any probe of your own — the rule stands, and the three tools this bullet used to name were each wrong in a different way, so they are corrected below rather than repeated. What exists, and the question each answers, is in [docs/debugging/instruments.md](docs/debugging/instruments.md). Every scratch probe under `tmp/probes/` carries a `// harness:` line naming the tool that answers its question, or `none` with the reason (a question about which cell a unit chose lives in bridge closure state that a replay re-simulates from a snapshot, so only the live bridge answers it); the hook in `.claude/settings.json` refuses to write or run a probe without that line.
- New work records: plans and every authored review round use permanent `docs/work/<id>_<theme>/` folders and the common fleet allocator. `plan.md` owns current status and shipping outcomes. During the bounded September 29 historical migration, active legacy threads retain the closure and freshness rule below; imported active wrappers and their owner threads are updated together. Docs-only commits under `docs/work/` run `tests/architecture/checkoutLineEndings.test.ts` and `tests/architecture/workDocsIntegration.test.ts`.
- Review threads: syntheses land in `docs/threads/current/<objective>/<date>/<n>/REVIEW.md` (synthesis only — no raw CLI output; temp captures go to gitignored `tmp/review-runs/`); `DESIGN.md`/`PLAN.md` live at the objective root. A thread closes in the commit that ships or drops its objective, never in a later sweep: `git mv` it to `docs/threads/done/`, add a closure line under the title (`Closed YYYY-MM-DD: <version or decision>`), fix every pointer to the old path, and give each leftover a home (the lessons queue, the register, or an explicit drop with its reason). Every task ends with a look at `docs/threads/current`: a thread the task advanced gets a dated status line (what moved, what is still open); one whose objective has shipped or been dropped is moved. The rule and its evidence are in `docs/policies/local-rules.md`. Archived threads carry synthesis only — strip any `raw/` when moving to `done/` (raw has zero downstream reuse; the `REVIEW.md` is the durable, cited record).
- Change README only when the public surface or player-visible features change. TypeScript types such as `SimulationBridge` are the API reference.
