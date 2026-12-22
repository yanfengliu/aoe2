// One tick of an ATTACK command (spec §10): trebuchet gating, wildlife,
// unit-vs-unit delivery (with blast and the Persian team bonus), and
// unit-vs-building delivery (the hit's damage from `buildingHitDamage`, where
// `attackOnBuilding` adds Sappers and the Goth and team bonuses; capture of
// kills, and building destruction). Moved VERBATIM from playerCommandsSystem
// for the 500-LOC budget — one role, "advance an attack one tick"; the
// system's loop now reads as a dispatch table.

import type { EntityRef, Position } from 'civ-engine';
type CivWorld = GameWorld;
import type {
  BuildingComponent,
  GathererComponent,
  ResourceComponent,
  UnitComponent,
} from '../../types';
import type { BridgeStateAccessor } from '../bridgeStateAccessor';
import type { UnitCommand } from '../sharedTypes';
import {
  aiStatesCodec,
  buildingHealthStatesCodec,
  combatStatesCodec,
  playerCivilizationsCodec,
  playerTeamsCodec,
  projectilesCodec,
  researchedTechnologiesCodec,
  unitCommandsCodec,
  wildlifeStatesCodec,
} from '../bridgeStateSerialize';
import {
  deliverUnitAttackOnAnimal,
  deliverUnitAttackOnBuilding,
  deliverUnitAttackOnUnit,
} from '../attackDelivery';
import type { BlastAnimals } from '../blastDamage';
import { teamAntiArcherBonus } from '../../teamCombatBonuses';
import { buildingHitDamage } from '../buildingHitDamage';
import { EMPTY_TECH_SET } from '../../economyTechEffects';
import { manhattanDistance, type GameWorld } from '../pureHelpers';
import { unitMinAttackRange } from '../../prototypeUnitRules';
import type { UnitMovementPlan } from '../movementTypes';
import type { RecordPlayerHit } from '../playerHitFeed';
import { isHiddenUnstartedFoundation } from '../unstartedFoundations';
import { ramApproachStep } from './ramApproach';
import { isPlayerTaskedVillager } from '../gatherCarryOn';

export interface AttackStepDeps {
  activeWorld: CivWorld;
  legacyMatchRules?: boolean;
  accessor: BridgeStateAccessor;
  id: number;
  unit: UnitComponent;
  position: Position;
  command: UnitCommand;
  currentEntityId: (world: CivWorld, ref: EntityRef | null | undefined) => number | null;
  clearUnitCommand: (id: number) => void;
  findUnitRangePlan: (
    id: number, target: Position, range: number, world: CivWorld,
  ) => UnitMovementPlan | null;
  findBuildingApproachPlan: (
    id: number, buildingId: number, range: number, world: CivWorld,
  ) => UnitMovementPlan | null;
  distanceToBuilding: (buildingId: number, from: Position) => number;
  isCellPassableForUnit?: (id: number, x: number, y: number, world: CivWorld) => boolean;
  moveUnitOneSubgridStep: (id: number, step: Position, world: CivWorld) => void;
  advanceTrebuchetTransition: (id: number) => void;
  isTrebuchetStationary: (id: number) => boolean;
  isTrebuchetSilent: (id: number) => boolean;
  beginTrebuchetUnpack: (id: number) => unknown;
  recordUnitAttack: (attackerId: number, targetId: number) => void;
  recordPlayerHit: RecordPlayerHit;
  markOutOfBandRenderChange: () => void;
  ensurePlayerScoreCounters: (owner: number) => { unitsKilled: number };
  destroyUnitEntity: (id: number) => void;
  killWildlifeEntity: (id: number) => void;
  destroyBuildingEntity: import('../entityDestroyOps').EntityDestroyOps['destroyBuildingEntity'];
  /** A hunter whose animal is dead gathers its carcass: the gather order a
   *  right-click gives (setUnitGatherCommandDirect), false for a unit that
   *  cannot gather or an animal that left nothing to gather (work 131). */
  gatherKilledAnimal: (unitId: number, resourceId: number) => boolean;
}

export function runAttackCommandStep(deps: AttackStepDeps): boolean {
  const {
    activeWorld, accessor, id, unit, position, command,
    currentEntityId, clearUnitCommand,
    findUnitRangePlan, findBuildingApproachPlan, distanceToBuilding,
    moveUnitOneSubgridStep,
    advanceTrebuchetTransition, isTrebuchetStationary, isTrebuchetSilent,
    beginTrebuchetUnpack,
    recordUnitAttack, recordPlayerHit, markOutOfBandRenderChange,
    ensurePlayerScoreCounters, destroyUnitEntity, killWildlifeEntity,
    destroyBuildingEntity, gatherKilledAnimal,
  } = deps;
  {

          const attackerCombat = accessor.get(combatStatesCodec).get(id);
          const targetId = currentEntityId(activeWorld, command.targetEntityRef);
          // What a blast needs besides the units: who is on whose side, and
          // the animals it can catch.
          const teams = accessor.get(playerTeamsCodec);
          const animals: BlastAnimals = {
            states: accessor.get(wildlifeStatesCodec),
            kill: killWildlifeEntity,
            markDirty: () => accessor.markDirty(wildlifeStatesCodec),
          };
          if (targetId === null || !attackerCombat || !command.targetEntityKind) {
            clearUnitCommand(id);
            return true;
          }

          if (attackerCombat.cooldownTicks > 0) {
            attackerCombat.cooldownTicks -= 1;
            accessor.markDirty(combatStatesCodec);
          }

          if (unit.unitType === 'trebuchet' && advanceTrebuchetTransition(id)) {
            return true;
          }

          if (command.targetEntityKind === 'unit') {
            const targetPosition = activeWorld.getComponent<Position>(targetId, 'position');
            const targetUnit = activeWorld.getComponent<UnitComponent>(targetId, 'unit');
            const targetCombat = accessor.get(combatStatesCodec).get(targetId);
            if (!targetPosition || !targetUnit || !targetCombat || targetUnit.owner === unit.owner) {
              clearUnitCommand(id);
              return true;
            }

            if (manhattanDistance(position, targetPosition) > attackerCombat.attackRange) {
              if (isTrebuchetStationary(id)) {
                return true;
              }
              const unitRangePlan = findUnitRangePlan(
                id,
                targetPosition,
                attackerCombat.attackRange,
                activeWorld,
              );
              if (!unitRangePlan) {
                clearUnitCommand(id);
                return true;
              }
              moveUnitOneSubgridStep(id, unitRangePlan.nextStep, activeWorld);
              return true;
            }

            if (
              manhattanDistance(position, targetPosition) < unitMinAttackRange(unit.unitType)
            ) {
              return true;
            }

            if (unit.unitType === 'trebuchet' && isTrebuchetSilent(id)) {
              beginTrebuchetUnpack(id);
              return true;
            }

            if (attackerCombat.cooldownTicks > 0) {
              return true;
            }

            // The blow (spec §10.2): a melee strike lands now, a shot on its
            // impact tick, blasting there if it is the mangonel line's (§10.4,
            // §10.7); a demolition charge goes off here and spares its side.
            recordUnitAttack(id, targetId);
            const primaryDied = deliverUnitAttackOnUnit({
              world: activeWorld,
              combatStates: accessor.get(combatStatesCodec),
              projectiles: accessor.get(projectilesCodec),
              tick: activeWorld.tick,
              // Ballistics/Thumb Ring derive from these at the launch site (§10.4).
              attackerTechs:
                accessor.get(researchedTechnologiesCodec).get(unit.owner) ?? EMPTY_TECH_SET,
              targetDestination:
                accessor.get(unitCommandsCodec).get(targetId)?.target ?? null,
              attacker: { id, unitType: unit.unitType, owner: unit.owner, combat: attackerCombat },
              teamUnitBonus: teamAntiArcherBonus(
                accessor.get(playerTeamsCodec),
                accessor.get(playerCivilizationsCodec),
                unit.owner,
                unit.unitType,
                targetUnit.unitType,
              ),
              target: {
                id: targetId,
                unitType: targetUnit.unitType,
                position: targetPosition,
                combat: targetCombat,
              },
              destroyUnit: destroyUnitEntity,
              addKill: (owner) => ensurePlayerScoreCounters(owner).unitsKilled++,
              markCombatDirty: () => { accessor.markDirty(combatStatesCodec); accessor.markDirty(projectilesCodec); },
              markRender: markOutOfBandRenderChange,
              teams,
              animals,
              recordPlayerHit,
            });
            if (primaryDied) clearUnitCommand(id);
            return true;
          }

          if (command.targetEntityKind === 'resource') {
            const targetPosition = activeWorld.getComponent<Position>(targetId, 'position');
            const targetResource = activeWorld.getComponent<ResourceComponent>(targetId, 'resource');
            const targetWildlife = accessor.get(wildlifeStatesCodec).get(targetId);
            // A hunter whose animal is dead gathers its carcass, as DE's do
            // (spec §6.4). The computer's does so without the player's
            // standing order: what it does after that is the computer's.
            const gatherCarcass = (): boolean => {
              if (!gatherKilledAnimal(id, targetId)) return false;
              if (!isPlayerTaskedVillager(unit.owner, unit.unitType, accessor.get(aiStatesCodec).has(unit.owner))) {
                const gatherer = activeWorld.getComponent<GathererComponent>(id, 'gatherer');
                if (gatherer) gatherer.hasExplicitGatherOrder = false;
              }
              return true;
            };
            if (!targetPosition || !targetResource || !targetWildlife?.isAlive) {
              // Its animal died to someone else's blow — another hunter's, a
              // Town Center's arrow. Anyone but a villager stands down.
              if (!targetWildlife?.isAlive && gatherCarcass()) return true;
              clearUnitCommand(id);
              return true;
            }

            if (manhattanDistance(position, targetPosition) > attackerCombat.attackRange) {
              if (isTrebuchetStationary(id)) {
                return true;
              }
              const wildlifeRangePlan = findUnitRangePlan(
                id,
                targetPosition,
                attackerCombat.attackRange,
                activeWorld,
              );
              if (!wildlifeRangePlan) {
                clearUnitCommand(id);
                return true;
              }
              moveUnitOneSubgridStep(id, wildlifeRangePlan.nextStep, activeWorld);
              return true;
            }

            if (
              manhattanDistance(position, targetPosition) < unitMinAttackRange(unit.unitType)
            ) {
              return true;
            }

            if (unit.unitType === 'trebuchet' && isTrebuchetSilent(id)) {
              beginTrebuchetUnpack(id);
              return true;
            }

            if (attackerCombat.cooldownTicks > 0) {
              return true;
            }

            // The unit's own attack, as at anything else: a shooter looses its
            // shot, which lands later and can miss, and a mangonel line's
            // stone blasts where it lands (spec §10.7). Until v0.3.238 this
            // took the damage off the animal at once, with no shot and no
            // blast, whatever the attacker was.
            recordUnitAttack(id, targetId);
            const animalDied = deliverUnitAttackOnAnimal({
              world: activeWorld,
              combatStates: accessor.get(combatStatesCodec),
              projectiles: accessor.get(projectilesCodec),
              tick: activeWorld.tick,
              attackerTechs:
                accessor.get(researchedTechnologiesCodec).get(unit.owner) ?? EMPTY_TECH_SET,
              attacker: { id, unitType: unit.unitType, owner: unit.owner, combat: attackerCombat },
              target: { id: targetId, position: targetPosition },
              destroyUnit: destroyUnitEntity,
              addKill: (owner) => ensurePlayerScoreCounters(owner).unitsKilled++,
              markCombatDirty: () => { accessor.markDirty(combatStatesCodec); accessor.markDirty(projectilesCodec); },
              markRender: markOutOfBandRenderChange,
              teams,
              animals,
              recordPlayerHit,
            });
            // The blow that killed it: the hunter gathers what it killed.
            if (animalDied && !gatherCarcass()) clearUnitCommand(id);
            return true;
          }

          const targetPosition = activeWorld.getComponent<Position>(targetId, 'position');
          const targetBuilding = activeWorld.getComponent<BuildingComponent>(targetId, 'building');
          const targetHealth = accessor.get(buildingHealthStatesCodec).get(targetId);
          if (!targetPosition || !targetBuilding || !targetHealth || targetBuilding.owner === unit.owner) {
            clearUnitCommand(id);
            return true;
          }
          // No order can name an enemy's foundation nobody has started building
          // (work 121); one an older save holds is dropped here, at the step
          // every attack on a building passes, as the Monk lane drops a task.
          if (isHiddenUnstartedFoundation(accessor, targetId, targetBuilding.owner, unit.owner)) {
            clearUnitCommand(id);
            return true;
          }

          if (distanceToBuilding(targetId, position) > attackerCombat.attackRange) {
            if (isTrebuchetStationary(id)) {
              return true;
            }
            const buildingApproachPlan = findBuildingApproachPlan(
              id,
              targetId,
              attackerCombat.attackRange,
              activeWorld,
            );
            if (!buildingApproachPlan) {
              clearUnitCommand(id);
              return true;
            }
            const step = ramApproachStep(deps, targetId, attackerCombat.attackRange, buildingApproachPlan.nextStep);
            moveUnitOneSubgridStep(id, step, activeWorld);
            return true;
          }

          if (
            distanceToBuilding(targetId, position) < unitMinAttackRange(unit.unitType)
          ) {
            return true;
          }

          if (unit.unitType === 'trebuchet' && isTrebuchetSilent(id)) {
            beginTrebuchetUnpack(id);
            return true;
          }

          if (attackerCombat.cooldownTicks > 0) {
            return true;
          }

          // The hit's damage is the one building seam's (work 140): the
          // attacker's DE attacks and the building's DE armor, both read
          // fresh from their owners' state when the blow lands.
          const attackerTechs =
            accessor.get(researchedTechnologiesCodec).get(unit.owner) ?? EMPTY_TECH_SET;
          recordUnitAttack(id, targetId);
          const previousHp = targetHealth.currentHp;
          deliverUnitAttackOnBuilding({
            world: activeWorld,
            combatStates: accessor.get(combatStatesCodec),
            projectiles: accessor.get(projectilesCodec),
            tick: activeWorld.tick,
            attacker: { id, unitType: unit.unitType, owner: unit.owner, combat: attackerCombat },
            attackerTechs,
            target: { id: targetId, position: targetPosition },
            landBlowOnBuilding: (blow, buildingId) => {
              targetHealth.currentHp -= buildingHitDamage(activeWorld, accessor, blow, buildingId) ?? 0;
              accessor.markDirty(buildingHealthStatesCodec);
            },
            destroyUnit: destroyUnitEntity,
            addKill: (owner) => ensurePlayerScoreCounters(owner).unitsKilled++,
            markCombatDirty: () => { accessor.markDirty(combatStatesCodec); accessor.markDirty(projectilesCodec); },
            markRender: markOutOfBandRenderChange,
            teams,
            animals,
            recordPlayerHit,
          });

          if (targetHealth.currentHp <= 0) {
            destroyBuildingEntity(targetId, { previousHp, origin: position });
            clearUnitCommand(id);
          }
          return true;
        }
  return true;
}
