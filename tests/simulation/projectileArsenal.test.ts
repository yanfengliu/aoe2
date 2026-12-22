import { describe, expect, it } from 'vitest';
import { createSimulationBridge } from '../../src/game/simulation/createSimulationBridge';
import { projectileFlightTicks, projectileLaunchDelayTicks } from '../../src/game/simulation/projectileRules';
import type { ProjectedProjectileView, UnitType } from '../../src/game/simulation/types';

const seed = 'projectile-arsenal-fixture';
const guns = ['hand-cannoneer', 'janissary', 'elite-janissary', 'conquistador', 'elite-conquistador'];
const blades = ['mameluke', 'elite-mameluke'];
const axes = ['throwing-axeman', 'elite-throwing-axeman'];
const fire = ['fire-ship', 'fast-fire-ship'];

describe('projectile arsenal', () => {
  it('shows the first attacks in separate lanes on the real launch and flight clocks', () => {
    const game = createSimulationBridge(seed, { renderProjection: 'on-read' });
    const { units } = game.getEconomyState();
    const shooters = units.filter(unit => unit.owner === 1);
    const targets = units.filter(unit => unit.owner === 2);
    const expected = [...guns, ...axes, ...blades, ...fire].sort();
    expect(shooters.map(unit => unit.unitType).sort()).toEqual(expected);
    expect(targets).toHaveLength(expected.length);
    const first = new Map<UnitType, ProjectedProjectileView>();
    for (let step = 1; step <= 14; step++) {
      game.step(100);
      const frame = game.getRenderState().frame!;
      const seen = new Set<string>();
      for (const shot of frame.projectiles) {
        const source = shooters.find(u => u.x === shot.originX && u.y === shot.originY);
        if (!source) throw Error(`Unexpected shot from ${shot.originX}, ${shot.originY}`);
        const target = targets.find(u => u.x > source.x && u.y === source.y)!;
        const kind = source.unitType;
        seen.add(kind);
        if (first.has(kind)) continue;
        first.set(kind, shot);
        const visual = fire.includes(kind) ? 'flame' : blades.includes(kind) ? 'scimitar'
          : axes.includes(kind) ? 'axe' : 'musketball';
        expect(shot.visual, kind).toBe(visual);
        expect(shot.launchTick, kind).toBe(1 + projectileLaunchDelayTicks(kind));
        expect(shot.impactTick - shot.launchTick, kind).toBe(projectileFlightTicks(kind, source, target));
        // A single missed shot may scatter. The intended target and the
        // ground under its hull or feet must still lie wholly in sight.
        expect(Math.hypot(shot.aimX - target.x, shot.aimY - target.y), kind).toBeLessThanOrEqual(2);
        for (let y = target.y - 1; y <= target.y + 1; y++) {
          for (let x = target.x - 1; x <= target.x + 1; x++) {
            expect(frame.visibleCells.includes(y * frame.mapWidth + x), kind).toBe(true);
          }
        }
      }
      if (step === 6) for (const kind of [...guns, ...blades, ...fire]) expect(seen.has(kind), kind).toBe(true);
      if (step === 12) for (const kind of axes) expect(seen.has(kind), kind).toBe(true);
    }
    expect([...first.keys()].sort()).toEqual(expected);
  });
});
