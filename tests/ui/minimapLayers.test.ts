// Work 156, map plan 150 rank 4. Count actual terrain and fog fills and
// compare the composited drawing commands to a fresh draw with no backing
// canvases. Browser checks cover rasterization and pointer input separately.
import { describe, expect, it } from 'vitest';

import type { ProjectedEntityView, RenderState } from '../../src/game/simulation/types';
import { drawMinimap, type MinimapCameraState } from '../../src/ui/hud/minimap';

function screens(caching = true) {
  const stats = { cells: 0, fog: 0, copies: 0 };
  const buffers: ReturnType<typeof surface>[] = [];
  function surface() {
    const commands: string[] = [];
    let transform = '';
    let lost = false;
    const canvas = Object.assign(new EventTarget(), {
      width: 220, height: 160, dataset: {} as Record<string, string>,
    }) as unknown as HTMLCanvasElement;
    const context = {
      canvas,
      fillStyle: '', strokeStyle: '', lineWidth: 1,
      isContextLost: () => lost,
      setTransform(...m: number[]) { transform = m.join(','); },
      clearRect() { commands.length = 0; },
      fillRect(...v: number[]) {
        if (v[2] === 1.06 && v[3] === 1.06) stats.cells++;
        if (this.fillStyle === 'rgba(10, 16, 18, 0.58)') stats.fog++;
        commands.push([this.fillStyle, transform, ...v].join(' '));
      },
      drawImage(from: HTMLCanvasElement, ...args: number[]) {
        const layer = buffers.find(b => b.canvas === from)!;
        expect([from.width, from.height, transform, ...args])
          .toEqual([canvas.width, canvas.height, '1,0,0,1,0,0', 0, 0]);
        commands.length = 0; // fully opaque backing
        for (const command of layer.commands) commands.push(command);
        stats.copies++;
      },
      beginPath() { commands.push('begin'); },
      moveTo(...args: number[]) { commands.push('move ' + args); },
      lineTo(...args: number[]) { commands.push('line ' + args); },
      closePath() { commands.push('close'); },
      fill() { commands.push('fill ' + this.fillStyle); },
      stroke() { commands.push('stroke ' + this.strokeStyle + ' ' + this.lineWidth); },
      arc(...args: number[]) { commands.push('arc ' + args); },
    };
    Object.assign(canvas, { getContext: () => context });
    return { canvas, commands, setLost(value: boolean) { lost = value; } };
  }

  const target = surface();
  if (caching) {
    Object.assign(target.canvas, {
      ownerDocument: {
        createElement: () => {
          const layer = surface();
          buffers.push(layer);
          return layer.canvas;
        },
      },
    });
  }
  return { ...target, stats, buffers };
}

function world(width: number, height: number) {
  const entities: ProjectedEntityView[] = Array.from({ length: width * height }, (_, i) => ({
    id: i + 1, x: i % width, y: Math.floor(i / width), entityType: 'grass',
    kind: 'tile', layer: 'terrain', tint: 0x5a8f52 + i, owner: null,
    size: 1, footprintWidth: 1, footprintHeight: 1, visualVariant: 'default',
    selected: false, currentHp: null, maxHp: null, isMemory: false,
  }));
  const indexes = entities.map((_, i) => i);
  const unit: ProjectedEntityView = {
    ...entities[0], id: entities.length + 1, kind: 'unit', layer: 'unit',
    entityType: 'villager', owner: 1, tint: 0x3fa7ff,
  };
  entities.push(unit);
  const frame = {
    tick: 44, playerId: 1, seed: 'map', mapWidth: width, mapHeight: height,
    visibleCells: indexes.filter(i => i % 3 === 0), exploredCells: indexes.filter(i => i % 3 !== 2),
    recentUnitDeaths: [], projectiles: [],
  };
  return { frame, entities, tick: frame.tick } satisfies RenderState;
}

const camera: MinimapCameraState = {
  scrollX: 2, scrollY: 3, width: 800, height: 600, zoom: 1,
  viewWidth: 800, viewHeight: 600, viewX: 0, viewY: 0,
  viewCorners: [{ cellX: 0, cellY: 0 }, { cellX: 30, cellY: 0 },
    { cellX: 30, cellY: 15 }, { cellX: 0, cellY: 15 }],
};

function compare(target: ReturnType<typeof screens>, state: RenderState, signal = 0) {
  const fresh = screens(false);
  const warning = signal ? { x: 3, y: 5, intensity: signal, ripple: signal } : null;
  const view = signal ? camera : null;
  drawMinimap(fresh.canvas, state, view, warning);
  drawMinimap(target.canvas, state, view, warning);
  expect(target.commands).toEqual(fresh.commands);
  expect(target.canvas.dataset).toEqual(fresh.canvas.dataset);
}

describe('minimap terrain and fog layers', () => {
  it.each([[60, 36], [120, 120]])('refills no cells on unchanged %i by %i ground', (w, h) => {
    const screen = screens();
    const state = world(w, h);
    compare(screen, state);
    const cells = state.frame.exploredCells.length;
    expect(screen.stats).toMatchObject({ cells, fog: cells / 2 });
    const next = structuredClone(state);
    next.tick = ++next.frame.tick;
    next.entities.at(-1)!.x += 2;
    next.frame.exploredCells.reverse();
    next.frame.visibleCells.reverse();
    compare(screen, next, .5);
    expect(screen.stats).toMatchObject({ cells, fog: cells / 2 });
    next.frame.visibleCells[0] = 1;
    compare(screen, next, .8);
    expect(screen.stats).toMatchObject({ cells, fog: cells });
    const before = screen.stats.copies;
    compare(screen, next);
    expect(screen.stats).toEqual({ cells, fog: cells, copies: before + 1 });
  });

  it('uses ordered, detached values on mutation, load, rewind and a paused fog switch', () => {
    const screen = screens();
    const state = world(6, 4);
    compare(screen, state);
    state.entities[2].tint = 0xffffff; // unexplored
    compare(screen, state);
    expect(screen.stats.cells).toBe(16);
    state.entities[0].tint = 0xffffff;
    compare(screen, state);
    [state.entities[0], state.entities[1]] = [state.entities[1], state.entities[0]];
    compare(screen, state);
    state.entities[0].x += .125;
    compare(screen, state);
    state.entities.splice(3, 1);
    compare(screen, state);
    state.frame.exploredCells[1] = 2;
    compare(screen, state);
    state.frame.playerId = 2;
    state.frame.visibleCells.length = 0;
    state.frame.exploredCells.length = 0;
    compare(screen, state);
    const again = world(4, 6);
    again.tick = again.frame.tick = 0;
    compare(screen, again);
    compare(screen, world(6, 4));
  });

  it('refits a resized backing and recovers after a buffer is lost', () => {
    const screen = screens();
    const state = world(6, 4);
    compare(screen, state);
    screen.canvas.width = 160;
    screen.canvas.height = 120;
    const resized = screens(false);
    resized.canvas.width = 160;
    resized.canvas.height = 120;
    drawMinimap(resized.canvas, state, null, null);
    drawMinimap(screen.canvas, state, null, null);
    expect(screen.commands).toEqual(resized.commands);
    expect(screen.stats.cells).toBe(32);
    const latest = screen.buffers.at(-1)!;
    latest.commands.length = 0;
    latest.setLost(true);
    drawMinimap(screen.canvas, state, null, null);
    expect(screen.commands).toEqual(resized.commands);
    latest.setLost(false);
    latest.canvas.dispatchEvent(new Event('contextrestored'));
    drawMinimap(screen.canvas, state, null, null);
    expect(screen.commands).toEqual(resized.commands);
  });
});
