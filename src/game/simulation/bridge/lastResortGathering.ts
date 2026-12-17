import type { Position } from 'civ-engine';
import type { GathererComponent, UnitComponent } from '../types';
import { isInsideDefenceReach, type StaticDefenceView } from './enemyDefenceRange';
import type { GameWorld } from './pureHelpers';

// A villager may have to risk a trip when even changing resource kind
// has failed. Rebuild that commitment lazily from the owner's live jobs.
// The ordinary fan-out counts include other owners and are a ranking
// preference, so they cannot say whether this seat has a worker at risk.
export class LastResortGathering {
  private readonly trips = new Map<number, number>();

  beginPass(): void {
    this.trips.clear();
  }

  claim(world: GameWorld, owner: number, id: number, defences: readonly StaticDefenceView[]): boolean {
    const trip = this.trips.get(owner);
    if (trip !== undefined) return trip === id;
    for (const worker of world.query('unit', 'gatherer')) {
      const unit = world.getComponent<UnitComponent>(worker, 'unit');
      if (unit?.owner !== owner || unit.unitType !== 'villager') continue;
      const job = world.getComponent<GathererComponent>(worker, 'gatherer')!;
      // The target survives until the return load has been deposited.
      if (job.task === 'idle' || job.targetResourceId === null) continue;
      const pos = world.getComponent<Position>(job.targetResourceId, 'position');
      if (!pos || !isInsideDefenceReach(pos, defences)) continue;
      this.trips.set(owner, worker);
      return worker === id;
    }
    this.trips.set(owner, id);
    return true;
  }
}
