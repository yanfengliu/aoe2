import type { ProjectedEntityView } from '../../game/simulation/types';
import type { PreparedVoxelEntity } from '../voxel/aoeVoxelEntityPrep';

export interface CropDetail {
  readonly key: string;
  readonly close: boolean;
  readonly scarecrow: boolean;
  readonly rows: number;
}

// One cache key per possible view of a plot, shared across farms and owners.
const views: CropDetail[] = Array.from({ length: 32 }, (_, i) => ({
  key: 'crop' + i,
  close: i >= 16,
  scarecrow: (i & 8) !== 0,
  rows: i & 7,
}));

// Keep farms one independent selection each. Only the tallest marker is
// shared. Resolve neighbors from visible buildings alone, before culling,
// so camera movement and unseen enemy farms cannot change the arrangement.
function cell(x: number, y: number): number {
  return x + 65536 * y;
}

function priority(e: ProjectedEntityView): number {
  const at = cell(e.x, e.y);
  let v = Math.imul(at ^ (at >>> 16), 0x45d9f3b);
  v = Math.imul(v ^ (v >>> 16), 0x45d9f3b);
  return v ^ (v >>> 16);
}

export class CropPlots {
  private readonly live = new Map<number, ProjectedEntityView>();
  private indexed = false;

  begin(): void {
    if (this.indexed) this.live.clear();
    this.indexed = false;
  }

  private carriesPost(e: ProjectedEntityView, items: readonly PreparedVoxelEntity[]): boolean {
    if (!this.indexed) {
      for (const { entity: other } of items) {
        if (other.entityType === 'farm' && !other.isMemory && other.visualVariant !== 'construction')
          this.live.set(cell(other.x, other.y), other);
      }
      this.indexed = true;
    }
    const rank = priority(e);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const neighbor = this.live.get(cell(e.x + dx, e.y + dy));
        if (neighbor && neighbor.owner === e.owner && priority(neighbor) < rank) return false;
      }
    }
    return true;
  }

  detail(e: ProjectedEntityView, items: readonly PreparedVoxelEntity[], close: boolean) {
    if (e.isMemory) return undefined;
    const rows = e.cropRows ?? 7;
    const post = this.carriesPost(e, items);
    if (post && rows === 7) return close ? ('close' as const) : undefined;
    return views[(close ? 16 : 0) + (post ? 8 : 0) + rows];
  }
}
