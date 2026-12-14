import type { ThreeFrameContext, ThreeRenderMetrics } from 'voxel/three';

interface Runtime {
  frame(context: ThreeFrameContext): void;
  metrics(): ThreeRenderMetrics;
}

/** The voxel runtime restores the last presented snapshot before the next
 * accepted one. Our terrain, figures and their selection surfaces may already
 * belong to a new map or fog perspective. Finish that handoff inside the same
 * browser callback, at the same animation time. */
export class WorldFramePresenter {
  private restoring = false;
  private count = 0;

  get draws(): number {
    return this.count;
  }

  contextRestored(): void {
    this.restoring = true;
  }

  draw(runtime: Runtime, nowMs: number, deltaMs: number): ThreeRenderMetrics {
    runtime.frame({ nowMs, deltaMs, frameIndex: this.count });
    this.count++;
    const metrics = runtime.metrics();
    if (!this.restoring || metrics.state !== 'running') return metrics;
    this.restoring = false;
    if (metrics.acceptedEpoch === null || metrics.acceptedRevision === null
      || (metrics.acceptedEpoch === metrics.presentedEpoch && metrics.acceptedRevision === metrics.presentedRevision)) {
      return metrics;
    }
    runtime.frame({ nowMs, deltaMs: 0, frameIndex: this.count });
    this.count++;
    return runtime.metrics();
  }
}
