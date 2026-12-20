// M6 control: which ground order the next left click will spend.
//
// AoE2's attack-move and patrol share one interaction — press a key, then
// click where you want it. That means one piece of state, not a flag per order
// type: with two booleans, pressing R and then Q leaves both set and the click
// has to arbitrate. Held here rather than in the view so the hotkey registry
// and the pointer controller are looking at the same thing.

import type { EntityRef } from 'civ-engine';
import type { SimulationBridge } from '../game/simulation/createSimulationBridge';
import type { SelectionState } from '../game/simulation/types';

export type GroundOrderKind = 'attack-move' | 'patrol' | 'attack-ground' | 'gather-point';

export class ArmedGroundOrder {
  private source?: EntityRef;
  private armed: GroundOrderKind | null = null;

  /** Arms `kind`, replacing whatever was armed before. */
  arm(kind: Exclude<GroundOrderKind, 'gather-point'>): void {
    this.source = undefined;
    this.armed = kind;
  }

  // Only the building that armed the cursor can receive this click.
  // The second T removes its point, including one set earlier this tick.
  pressFlag(game: SimulationBridge, id: number): void {
    const selection = game.getSelectionState();
    if (selection.rallyPoint === undefined || selection.selectedEntityId !== id) return;
    if (this.get(game, selection) === 'gather-point') {
      this.disarm();
      if (selection.rallyPoint) game.issueAction('remove-gather-point');
      return;
    }
    const ref = game.world.getEntityRef(id);
    if (!ref) return;
    this.source = ref;
    this.armed = 'gather-point';
  }

  get(game: SimulationBridge, selection?: SelectionState): GroundOrderKind | null {
    if (this.armed === 'gather-point') {
      const current = selection ?? game.getSelectionState();
      if (!this.source || !game.world.isCurrent(this.source) || current.rallyPoint === undefined
        || current.selectedEntityId !== this.source.id) this.disarm();
    }
    return this.armed;
  }

  /** Clears the arming — a spent click, a right-click, or Escape. */
  disarm(): void {
    this.armed = null;
    this.source = undefined;
  }
}
