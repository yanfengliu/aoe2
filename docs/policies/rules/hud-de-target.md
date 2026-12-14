# The HUD is inside the Definitive Edition target (2026-09-25, owner), and there is one HUD (the coordinator's reading); replaces "HUD styling: modern, not medieval" (2026-08-18)

One of [this repo's local rules](../local-rules.md), where "above" and "below" mean earlier and later in its list.

The owner included the HUD in the visual target on 2026-09-25 and chose one presentation on 2026-12-12. Natural uses a single minimal interface for the whole game.

The map and interface share original art and credited low-poly models. Keep familiar controls and readable captions. The owner's December 2026 direction supersedes the old chrome experiments.

**How to apply:** follow the H1–H7 areas in `docs/threads/current/de-look/PLAN.md` and the current specification. What holds for any chrome: every HUD colour comes from the tokens in `styles.css:root` (`--hud-surface*`, `--hud-hairline*`, `--hud-text*`, `--hud-accent`, the per-resource hues, and the radius/elevation scales), no HUD rule gets a raw colour literal, and text holds 4.5:1 and labels 3:1 against the worst backdrop the panel shows (`tests/ui/hudPalette.test.ts`). That test's ban on the old wood-and-stone literals and its reduced-transparency check guard the modern chrome; H1 revises them, and nothing removes them before it. `hudChrome.css` owns the chassis, `hudCommandPanel.css` the components inside it, `hudIcons.css` glyph sizing.

Authoritative description: `design/spec-final.md` §14.1 "HUD chrome".
