# Legacy worktree junction guard

One of [this repo's local rules](../local-rules.md).

Only `node scripts/controlWorktree.mjs` may remove a legacy linked worktree or its branch during authorized cleanup; inspect `remove <name-or-path> --dry-run` first, never remove a worktree manually or override a refusal, and never run `npm ci` while `node_modules` is a link.

**Why:** on 2026-09-03 `git worktree remove --force` followed a `civ-engine` junction and emptied `../civ-engine/.git` down to `refs/` (defect register, 2026-09-05), and on 2026-09-22 plain `git worktree remove` did the same under git 2.42.0.windows.2 because `lstat` treats a junction as a directory. `scripts/controlWorktree.mjs` unlinks junctions non-recursively, re-scans the tree and `.git/worktrees/<id>`, and refuses if any link remains or unmerged work would be lost (`tests/scripts/controlWorktree.test.ts`). `scripts/check-engine.mjs` accepts a git-listed linked worktree's `node_modules` junction only when it resolves to the primary checkout's `node_modules` and matches the worktree's own pin, manifest, and lockfile (owner decision, 2026-11-11).
