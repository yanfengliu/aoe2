# Picture commands and hover help

Status: active
Owner: Codex
Created: 2026-12-20
Updated: 2026-12-20

## Problem and outcome

The owner wants picture commands at the bottom of the screen, with the details on hover. Replacing the text alone would leave every technology with the same book and each trade without a direction.

## Scope

The command groups and build switches, queued research, keyboard help, and the checks on their layout. Keep the top menu labels, selection statistics, placement status, queue progress and command rules.

## Approach

Reuse the original unit and building portraits. Draw distinct technology symbols, tier marks, upgrade chevrons and trade arrows. Look up the same keys as the command handler. Preserve native names and the existing cost and refusal text.

## Acceptance criteria

- [x] Each of the 143 studies has a distinct picture. Trades distinguish both directions.
- [x] Town Center commands show pictures with names and help on pointer hover and keyboard focus.
- [x] Both build pages and late game commands fit. Inspect full resolution before, after and difference frames.
- [ ] Check the slow browser cases on software rendering and verify the combined revision.

## Implementation steps

- [x] Reproduce the shared art and visible names in unit and live browser tests.
- [x] Change card and queue rendering and spell out the bottom deck rule in the specification.
- [ ] Verify layout, hover, keyboard access, placement and production on the built game.

## Outcome

First comparison caught three extra pixels below a full Imperial build palette. Recovered the space in the page row while retaining all 44 pixels of each command.
