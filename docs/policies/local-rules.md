# Local rules — aoe2

Repo-scoped rules the owner asked for. Fleet-wide rules live in `../fleet/FLEET.md`; this file is only for things true of *this* repo.

Each line names a rule and links its file, which holds the rule in full, why it exists and its evidence; open that file when the work reaches the rule. Entries refer to one another by title, and "above" and "below" mean earlier and later in this list.

- [What "done" means for this project (2026-09-03/04, owner, standing)](rules/done.md): Build to completion matching Age of Empires II: Definitive Edition, tested by whether it plays and feels like DE.
- [Legacy worktree junction guard](rules/worktrees.md): Only `scripts/controlWorktree.mjs` may remove legacy checkouts (`remove --dry-run` first) because recursive removal follows junctions; never run `npm ci` while `node_modules` is a link.
- [The HUD is inside the Definitive Edition target (2026-09-25, owner)](rules/hud-de-target.md): One HUD matching the Definitive Edition target as defined in `design/spec-final.md` §14.1.
- [The HUD holds its shape, and live-game chrome stays clear of the minimap (2026-09-02, owner)](rules/hud-shape.md): Modes and queues must not move, shrink, or hide active controls, and no floating gameplay chrome may cover the minimap.
- [Every feature is playtested the way a human plays (2026-08-23, owner)](rules/playtest-like-a-human.md): A feature is done only after a full match has been played with it; restoring scheduled/CI LLM playtests or provider secrets is the owner's call.
- [Behaviour matches the real Age of Empires II (2026-08-23, owner)](rules/behaviour-matches-de.md): Match Definitive Edition costs, rates, counters, tech-tree gating, controls, and consequences (`design/stats/` first, then spec).
- [A map-generation change is measured against the maps it cannot reach (2026-09-04)](rules/map-generation-controls.md): A/B every map-generation change on the full seed set; unreachable maps are the control and must stay byte-identical.
- [A feature's cost is its own share of tick time, never whole-match ticks per second (2026-09-05)](rules/feature-cost.md): Measure feature cost by its own tick-time share via interleaved A/B, never whole-match ticks per second.
- [A thread is closed by the task that closes it, and every task ends with a look at the open ones (2026-09-05, owner)](rules/threads.md): End every task by updating dated status lines on advanced `docs/threads/current/` threads and closing shipped or dropped ones.
- [The defect register rolls over, and a live defect never rolls over (2026-09-05)](rules/defect-register.md): `docs/learning/defect-register.md` keeps the 12 most recent CLOSED entries plus every OPEN entry, newest first.
- [A browser spec asserts on frames rendered or on game state, never on ground covered inside a wall-clock window (2026-09-06)](rules/browser-specs.md): Poll for real game state or `waitForRenderedFrames` instead of fixed `waitForTimeout` motion assertions.
- [A coverage floor names a PRODUCER, and a census is compared both ways (2026-09-10)](rules/coverage-floor.md): Self-play coverage floors name the producer rather than a specific purchase, and censuses compare both ways.
- [Informational visual gallery and DE comparison (2026-10-17, owner)](rules/visual-gallery.md): Maintain an ignored gallery at `tmp/visual-gallery/index.md` refreshed at meaningful milestones with vertical image stacks.
