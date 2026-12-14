# Preserve allocation 134: refined-voxel-art

Status: active
Owner: Codex integration owner
Created: 2026-10-18
Updated: 2026-12-11

## Problem and outcome

Preserve this permanent allocation while landing the separate work135 documentation. Allocation identity does not establish product acceptance.

## Scope

Allocation and actual ownership/status metadata only. The refined-art implementation remains unmerged with its existing owner. No implementation, gate result or release is promoted here. Original primary and staged owner plans remain preserved outside this minimal record.

## Approach

Retain the allocator's ID/theme and existing integration ownership. Import no implementation or release packet as an allocation dependency.

## Acceptance criteria

- The permanent ID/theme and truthful open status are retained.
- Other owners' source, staging, evidence and release decisions remain unchanged.

## Implementation steps

- Record the allocation-only boundary in this LF plan.
- Leave implementation and release follow-up with the existing owner.

## Outcome

**2026-12-11 · [Work 156](../156_foundry-world/plan.md).** The owner requested 3d-maker art in work 156. Its new geometry, regional sets and credits are built directly on main. No historical refined-building branch was imported. The disposition of that earlier candidate remains separate.

Active and unmerged. The refined-art implementation remains unmerged with its existing owner. No implementation, gate result or release is promoted here. This scoped documentation landing grants no art, UI or game acceptance.

2026-11-04 ([work 138](../138_worktree-retirement/plan.md)): the refined-art implementation's checkouts were removed through `scripts/controlWorktree.mjs`. The integrated draft and a newer draft of this plan are in `retained/branch-completion-1017`. Earlier lanes are in `retained/refined-voxel-art-1017`, `retained/refined-buildings-preview-1017` and `retained/villager-form-search-1017`. Whether the art lands, continues or is dropped is the owner's call, with a recommendation in work 138's decision table.

2026-11-05 ([work 138](../138_worktree-retirement/plan.md), owner decision): the three earlier lanes were deleted: `retained/refined-voxel-art-1017` (tip `d657c99a`), `retained/refined-buildings-preview-1017` (`ab0b3759`) and `retained/villager-form-search-1017` (`8c351fad`). `retained/branch-completion-1017`, which holds their later versions, stays until the owner decides whether this work continues.
