// Production queue system: every tick, the head entry of every owned
// building's queue ticks down. When the entry is a unit and the population
// allows, a new unit is spawned at the building's spawn slot. When the
// entry is a technology, `applyTechnology` (in `bridge/technologyOps`)
// fans out the side-effects.

import { bonusVisionRadius } from '../../teamCombatBonuses';
import type { Position } from 'civ-engine';
import { unitDomain } from '../../unitDomain';
import type {
  BuildingComponent,
  ResearchableTechnologyType,
  ResourceComponent,
  TrainableUnitType,
  VisionSourceComponent,
} from '../../types';
import type { GameWorld } from '../pureHelpers';
import { unitVisionRadius } from '../../prototypeUnitRules';
import { productionCapacity } from '../../prototypeBuildingRules';
import { followRallyPoint, rallyInside } from '../rallyOrders';
import type { BridgeStateAccessor } from '../bridgeStateAccessor';
import { playerCivilizationsCodec, playerTeamsCodec,
  garrisonedByBuildingCodec,
  inFlightTechByOwnerCodec,
  playerResourcesCodec,
  populationCodec,
  productionQueuesCodec,
  rallyPointsCodec,
} from '../bridgeStateSerialize';

export interface ProductionQueueSystemDeps {
  world: GameWorld;
  legacyReplay?: boolean;
  // Phase 2D: population migrated to world.state.aoe2.* via accessor.
  // Phase 2D: rallyPoints + productionQueues + inFlightTechByOwner migrated
  // to world.state.aoe2.* via accessor.
  accessor: BridgeStateAccessor;
  findBuildingSpawnPosition: import('../bridgeHelpers').FindBuildingSpawnPosition;
  addUnitEntity: (
    owner: number,
    unitType: TrainableUnitType,
    spawnPosition: Position,
    visionSource: VisionSourceComponent,
    inside?: boolean,
  ) => number;
  garrisonUnit: import('../garrisonOps').GarrisonOps['garrisonUnit'];
  issueUnitMoveCommand: (unitId: number, target: Position) => boolean;
  isHarvestableResource: (resourceId: number, resource: ResourceComponent) => boolean;
  isLandCell: (x: number, y: number) => boolean;
  applyTechnology: (owner: number, technologyType: ResearchableTechnologyType) => void;
}


// Spanish (sourced v0.3.149): +20 gold for each completed technology,
// age-ups included — paid at BOTH research-completion sites below.
function paySpanishTechGold(
  accessor: import('../bridgeStateAccessor').BridgeStateAccessor,
  owner: number,
): void {
  if (accessor.get(playerCivilizationsCodec).get(owner) !== 'Spanish') return;
  const stockpile = accessor.get(playerResourcesCodec).get(owner);
  if (stockpile) {
    stockpile.gold += 20;
    accessor.markDirty(playerResourcesCodec);
  }
}

export function registerProductionQueueSystem(deps: ProductionQueueSystemDeps): void {
  const {
    world,
    accessor,
    findBuildingSpawnPosition,
    addUnitEntity,
    applyTechnology,
  } = deps;

  world.registerSystem({
    name: 'prototypeProductionQueues',
    phase: 'update',
    after: ['prototypePlayerCommands'],
    execute() {
      const productionQueues = accessor.get(productionQueuesCodec);
      let dirty = false;
      for (const [buildingId, queue] of productionQueues.entries()) {
        if (queue.length === 0) {
          continue;
        }

        const building = world.getComponent<BuildingComponent>(buildingId, 'building');
        const position = world.getComponent<Position>(buildingId, 'position');
        if (!building || !position) {
          productionQueues.set(buildingId, []);
          dirty = true;
          continue;
        }

        const entry = queue[0];
        if (entry.kind === 'unit') {
          const populationState = accessor.get(populationCodec).get(building.owner);
          if (!populationState || !entry.unitType) {
            continue;
          }

          if (populationState.current >= populationState.cap) {
            entry.isBlocked = true;
            dirty = true;
            // A population-blocked unit at the FRONT must not stall a
            // pop-NEUTRAL research queued behind it. Otherwise a player that
            // queued a unit it cannot yet house (a rich AI filling its pop with
            // military, or a capped human) permanently blocks its own age-up /
            // upgrade research — the AI never advances an age despite ample
            // resources (grounded: ai-planner-fixture Feudal stall after the
            // wood-locality fix enriched the economy, 2026-07-02). Advance the
            // first queued research in place; complete + remove it when done.
            const researchIndex = queue.findIndex(
              (e) => e.kind === 'technology' && e.technologyType,
            );
            if (researchIndex > 0) {
              const research = queue[researchIndex];
              research.isBlocked = false;
              if (research.remainingTicks > 0) {
                research.remainingTicks -= 1;
              }
              if (research.remainingTicks <= 0 && research.technologyType) {
                applyTechnology(building.owner, research.technologyType);
                paySpanishTechGold(accessor, building.owner);
                accessor
                  .get(inFlightTechByOwnerCodec)
                  .get(building.owner)
                  ?.delete(research.technologyType);
                queue.splice(researchIndex, 1);
              }
            }
            continue;
          }
        }

        entry.isBlocked = false;
        dirty = true;
        if (entry.remainingTicks > 0) {
          entry.remainingTicks -= 1;
          if (entry.remainingTicks > 0) {
            continue;
          }
        }

        if (entry.kind === 'unit' && entry.unitType) {
          const rallyPoint = accessor.get(rallyPointsCodec).get(buildingId);
          const inside = !deps.legacyReplay && rallyInside(rallyPoint, position, building.buildingType);
          // A full garrison, like a blocked gate, leaves the paid unit ready
          // at 100%. Releasing the occupants or moving the flag opens it.
          const room = !inside || (accessor.get(garrisonedByBuildingCodec).get(buildingId)?.length ?? 0)
            < productionCapacity(building.buildingType, accessor.get(playerCivilizationsCodec).get(building.owner));
          const spawnPosition = inside ? position
            : findBuildingSpawnPosition(position, building.buildingType, { domain: unitDomain(entry.unitType), rally: rallyPoint });
          if (!room || !spawnPosition) {
            entry.isBlocked = true;
            entry.remainingTicks = 0;
            continue;
          }

          const unitId = addUnitEntity(building.owner, entry.unitType, spawnPosition, {
            playerId: building.owner,
            radius: unitVisionRadius(entry.unitType)
              + bonusVisionRadius(
                accessor.get(playerTeamsCodec),
                accessor.get(playerCivilizationsCodec),
                building.owner,
                entry.unitType,
                unitVisionRadius(entry.unitType),
              ),
          }, inside);
          if (inside) {
            if (!deps.garrisonUnit(unitId, buildingId, true)) throw new Error('Reserved production space unavailable');
          } else if (rallyPoint) {
            followRallyPoint(deps, unitId, building.owner, entry.unitType, rallyPoint);
          }
        }

        if (entry.kind === 'technology' && entry.technologyType) {
          applyTechnology(building.owner, entry.technologyType);
          paySpanishTechGold(accessor, building.owner);
          // Phase 2D: inFlightTechByOwner is Tier-2 — runtime cache only,
          // NOT flushed. No markDirty call.
          accessor.get(inFlightTechByOwnerCodec).get(building.owner)?.delete(entry.technologyType);
        }

        queue.shift();
      }
      if (dirty) {
        accessor.markDirty(productionQueuesCodec);
      }
    },
  });
}
