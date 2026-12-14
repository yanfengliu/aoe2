import type {
  DebugSnapshotReader,
  HudState,
  RenderState,
  SelectionState,
  SimulationDebugSnapshot,
} from '../../game/simulation/types';

import { writeUnitTraffic } from './unitTrafficText';
import { writeText } from './hudDomWrites';

// The HUD consumes only the counters it labels. A headless HUD can run
// without a renderer or replay controller.
export interface DebugPerformance {
  timing: { samples: number; fps: number; p95Ms: number } | null;
  renderer: {
    metrics: { state: string; drawCalls: number; triangles: number };
    models: { actors: number; scenery: number; silhouettes: number; memory: number; preview: number };
  };
  replay: { playing: boolean; fogOwner: number } | null;
}

function performanceText(
  hud: HudState,
  snapshot: SimulationDebugSnapshot,
  performance?: DebugPerformance,
): string {
  const replay = performance?.replay;
  const status = replay ? `Replay ${replay.playing ? 'playing' : 'paused'} · P${replay.fogOwner}` : 'Live';
  const lines = [`Debug: perf (F2)  ${status}`];
  if (performance) {
    const { timing, renderer: { metrics, models } } = performance;
    if (metrics.state === 'running') {
      lines.push(
        timing
          ? `FPS ${timing.fps.toFixed(1)}  p95 ${timing.p95Ms.toFixed(1)} ms  (${timing.samples} frames)`
          : 'Collecting frame times…',
        `Draw calls ${metrics.drawCalls}   Triangles ${metrics.triangles}`,
        `Actors ${models.actors}   Scenery ${models.scenery}`,
        `Silhouettes ${models.silhouettes}  Memory ${models.memory}  Preview ${models.preview}`,
      );
    } else {
      lines.push(`Renderer ${metrics.state}`);
    }
  }
  lines.push(
    `Tick ${snapshot.tick}   ${snapshot.tickDurationMs.toFixed(2)} ms`,
    `Entities ${snapshot.entityCount}   Projected ${hud.visibleEntities}`,
    `Pending orders   Player ${snapshot.pendingHumanCommands}  System ${snapshot.pendingSystemCommands}`,
  );
  return lines.join('\n');
}

const SNAPSHOT_INTERVAL_MS = 250;

export type DebugOverlayMode =
  | 'off'
  | 'selection-bounds'
  | 'pathing'
  | 'fog-state'
  | 'ai-state'
  | 'perf'
  // Slice 12 Task D: visualize the delta between coarse (integer cell)
  // simulation position and the interpolated render transform so the
  // "unit simulating at A, rendering at B" class of bugs becomes easy
  // to spot live.
  | 'coarse-vs-fine';

export const DEBUG_OVERLAY_CYCLE: DebugOverlayMode[] = [
  'off',
  'selection-bounds',
  'pathing',
  'fog-state',
  'ai-state',
  'perf',
  'coarse-vs-fine',
];

// Slice 11: debug-overlay host. Owns the F2 key listener, cycle pointer,
// and DOM text summary for each mode.
export interface DebugOverlayHandle {
  getMode(): DebugOverlayMode;
  cycleMode(): DebugOverlayMode;
  subscribeModeChange(listener: (mode: DebugOverlayMode) => void): () => void;
  render(
    hudState: HudState,
    selectionState: SelectionState,
    renderState: RenderState | null,
    getSnapshot: DebugSnapshotReader,
    nowMs: number,
  ): void;
  destroy(): void;
}

export function createDebugOverlayController(
  debugOverlay: HTMLElement | null,
  getPerformance?: () => DebugPerformance,
): DebugOverlayHandle {
  let nextSnapshotMs = 0;
  let lastFocus: { unitId: number; render: RenderState; count: number } | undefined;
  // An owned sheep can precede a villager. Use the same viewing player's
  // projection for both orders, without reordering the actual selection.
  const unitsByProjection = new WeakMap<RenderState, Set<number>>();
  function firstVisibleUnit(render: RenderState, ids: number[]): number | undefined {
    if (!render.frame || ids.length === 0) return;
    let units = unitsByProjection.get(render);
    if (!units) {
      units = new Set();
      for (const e of render.entities) {
        if (e.kind === 'unit' && !e.isMemory && e.owner === render.frame.playerId) units.add(e.id);
      }
      unitsByProjection.set(render, units);
    }
    return ids.find(id => units.has(id));
  }
  let debugOverlayMode: DebugOverlayMode = 'off';
  const modeListeners = new Set<(mode: DebugOverlayMode) => void>();

  function applyMode(): void {
    if (!debugOverlay) {
      return;
    }
    debugOverlay.dataset.hudDebugMode = debugOverlayMode;
    nextSnapshotMs = 0;
    lastFocus = undefined;
    writeText(debugOverlay, '');
  }

  function cycleMode(): DebugOverlayMode {
    const currentIndex = DEBUG_OVERLAY_CYCLE.indexOf(debugOverlayMode);
    const next = DEBUG_OVERLAY_CYCLE[(currentIndex + 1) % DEBUG_OVERLAY_CYCLE.length];
    debugOverlayMode = next;
    applyMode();
    for (const listener of modeListeners) {
      listener(debugOverlayMode);
    }
    return debugOverlayMode;
  }

  // Slice 11: F2 toggles the debug overlay through its cycle. The listener
  // attaches to window so it fires whether or not the canvas has focus.
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'F2') {
      return;
    }
    if (event.defaultPrevented) {
      return;
    }
    // Iter-3 V3-23: ignore F2 when typing into a form control. Prevents
    // the overlay from toggling when the player is using the
    // save-load paste-blob textarea, the seed input, or any future
    // input fields.
    const target = event.target;
    if (
      target instanceof HTMLInputElement
      || target instanceof HTMLTextAreaElement
      || target instanceof HTMLSelectElement
      || (target instanceof HTMLElement && target.isContentEditable)
    ) {
      return;
    }
    event.preventDefault();
    cycleMode();
  };
  window.addEventListener('keydown', onKeyDown);

  function render(
    hudState: HudState,
    selectionState: SelectionState,
    renderState: RenderState | null,
    getSnapshot: DebugSnapshotReader,
    nowMs: number,
  ): void {
    if (!debugOverlay || debugOverlayMode === 'off') return;

    if (debugOverlayMode === 'selection-bounds') {
      const count = selectionState.selectedEntityIds.length;
      writeText(debugOverlay, `Debug: selection-bounds (F2)\nSelected: ${count}`);
      return;
    }

    if (debugOverlayMode === 'fog-state') {
      const frame = renderState?.frame;
      const visible = frame?.visibleCells.length ?? 0;
      const explored = frame?.exploredCells.length ?? 0;
      const total = frame ? frame.mapWidth * frame.mapHeight : 0;
      writeText(debugOverlay, [
        'Debug: fog-state (F2)',
        `Visible: ${visible}`,
        `Explored (not visible): ${Math.max(0, explored - visible)}`,
        `Never seen: ${Math.max(0, total - explored)}`,
      ].join('\n'));
      return;
    }

    // A unit sample belongs to exactly one projection. Refresh on a new
    // selection, tick, seek, or change of fog owner, never per animation
    // frame. Keep the aggregate counters on their slower four-Hz clock.
    const mode = debugOverlayMode;
    const inspect = mode === 'pathing' || mode === 'coarse-vs-fine';
    const unitId = inspect && renderState ? firstVisibleUnit(renderState, selectionState.selectedEntityIds) : undefined;
    const focus = unitId !== undefined && renderState ? { unitId, render: renderState } : undefined;
    if (focus && lastFocus?.render === focus.render && lastFocus.unitId === focus.unitId
      && lastFocus.count === selectionState.selectedCount) return;
    if (!focus && !lastFocus && nowMs < nextSnapshotMs) return;
    lastFocus = focus && { ...focus, count: selectionState.selectedCount };
    nextSnapshotMs = nowMs + SNAPSHOT_INTERVAL_MS;
    const snapshot = getSnapshot(focus);
    if (inspect) {
      writeUnitTraffic(debugOverlay, mode, snapshot, selectionState);
    } else if (debugOverlayMode === 'ai-state') {
      const lines = ['Debug: ai-state (F2)'];
      for (const entry of snapshot.aiSummaries) {
        const targets = Object.entries(entry.villagerTargets)
          .map(([resource, count]) => `${resource}:${count}`)
          .join(' ');
        lines.push(
          `P${entry.owner} [${entry.difficulty}] ${entry.plan} attack=${entry.attackGroupSize} ${targets}`,
        );
      }
      writeText(debugOverlay, lines.join('\n'));
    } else {
      writeText(debugOverlay, performanceText(hudState, snapshot, getPerformance?.()));
    }
  }

  return {
    getMode: () => debugOverlayMode,
    cycleMode,
    subscribeModeChange: (listener) => {
      modeListeners.add(listener);
      listener(debugOverlayMode);
      return () => modeListeners.delete(listener);
    },
    render,
    destroy: () => {
      window.removeEventListener('keydown', onKeyDown);
      modeListeners.clear();
    },
  };
}
