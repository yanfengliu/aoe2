// Fallback between AI scouting orders. Bounces a scout's velocity off its WanderBounds,
// rotates it away from impassable cells, and steps the unit one subgrid
// step per tick — without going through the command queue. A scout on a
// player-controlled slot (the human owner without a forced AI state) skips
// this loop so manual move orders keep full control; a forced-AI human
// slot (all-AI playtests) wanders like any other AI owner.

import type { Position } from 'civ-engine';
import type {
  UnitComponent,
  UnitTransformComponent,
  VelocityComponent,
  WanderBoundsComponent,
} from '../../types';
import {
  clamp,
  gridPositionFromUnitTransform,
  mapSizeOf,
  stepUnitTransformToward,
  type GameWorld,
} from '../pureHelpers';
import { UNIT_SUBGRID_RESOLUTION, UNIT_SUBGRID_STEP_PER_TICK } from '../pureHelpers';
import { unitBaseSpeedPercent } from '../../prototypeUnitRules/unitBaseSpeed';
import { aiStatesCodec, unitCommandsCodec } from '../bridgeStateSerialize';
import type { UnitAttackFeedRuntime } from '../bridgeState';
import { markUnitAttackMovementStartedForEntity } from '../unitAttackAnimationFeed';

type CivWorld = GameWorld;

/**
 * Turn the wanderer away from whatever just refused it.
 *
 * Shared by both refusal paths. A blind 90-degree rotation is not enough: at a
 * wander-box edge the bounds reflection flips the rotated heading straight back
 * into the wall it just hit — a two-state livelock that froze the canary-seed
 * scout at (38,18) for 2502 ticks beside its own forward house
 * (docs/debugging/2026-07-09-pinned-units-oracle.md). When even the escape
 * probe finds nothing, keep rotating so the scout re-probes as soon as the box
 * opens (a unit steps away, a building falls).
 */
function repickHeading(
  velocity: VelocityComponent,
  slottedPosition: { fineX: number; fineY: number },
  position: Position,
  bounds: WanderBoundsComponent,
  canStep: (x: number, y: number) => boolean,
  stepUnits: number,
): void {
  const escape = pickEscapeHeading(
    {
      fineX: slottedPosition.fineX,
      fineY: slottedPosition.fineY,
      position,
      bounds,
      stepUnits,
    },
    velocity,
    canStep,
  );
  if (escape) {
    velocity.dx = escape.dx;
    velocity.dy = escape.dy;
    return;
  }
  const rotatedDx = -velocity.dy;
  velocity.dy = velocity.dx;
  velocity.dx = rotatedDx;
}

export interface ScoutMovementSystemDeps {
  world: GameWorld;
  legacyMatchRules?: boolean;
  humanPlayerId: number;
  accessor: import('../bridgeStateAccessor').BridgeStateAccessor;
  unitAttackFeed: UnitAttackFeedRuntime;
  hasPendingUnitCommand: (unitId: number) => boolean;
  isCellPassableForUnit: (
    entityId: number,
    x: number,
    y: number,
    activeWorld: CivWorld,
  ) => boolean;
  setPositionAndSyncOccupancy: (
    entityId: number,
    position: Position,
    activeWorld?: CivWorld,
  ) => void;
  getUnitTargetTransformForPosition: (
    entityId: number,
    position: Position,
  ) => UnitTransformComponent;
}

export function registerScoutMovementSystem(deps: ScoutMovementSystemDeps): void {
  const {
    world,
    humanPlayerId,
    accessor,
    unitAttackFeed,
    isCellPassableForUnit,
    setPositionAndSyncOccupancy,
    getUnitTargetTransformForPosition,
  } = deps;

  world.registerSystem({
    name: 'prototypeScoutMovement',
    phase: 'update',
    after: ['prototypePlayerCommands'],
    execute(activeWorld) {
      const unitCommands = accessor.get(unitCommandsCodec);
      const aiStates = accessor.get(aiStatesCodec);
      for (const id of activeWorld.query('position', 'velocity', 'wanderBounds')) {
        if (unitCommands.has(id) || deps.hasPendingUnitCommand(id)) {
          continue;
        }

        const position = activeWorld.getComponent<Position>(id, 'position');
        const velocity = activeWorld.getComponent<VelocityComponent>(id, 'velocity');
        const bounds = activeWorld.getComponent<WanderBoundsComponent>(id, 'wanderBounds');
        const transform = activeWorld.getComponent<UnitTransformComponent>(id, 'unitTransform');
        if (!position || !velocity || !bounds) {
          continue;
        }

        const unit = activeWorld.getComponent<UnitComponent>(id, 'unit');
        // A human-controlled slot keeps manual-only movement; a forced-AI
        // human slot (all-AI playtests) has an AI state and wanders.
        if (
          !unit
          // The mesoamerican opening unit is an Eagle Warrior in the Scout's
          // slot (spec §11.1), and it patrols the same way.
          || (unit.unitType !== 'scout' && unit.unitType !== 'eagle-warrior')
          || (unit.owner === humanPlayerId && !aiStates.has(unit.owner))
        ) {
          continue;
        }

        // Periodic deterministic patrol kick: pure diagonal bounce plus a
        // fixed escape order is a deterministic billiard, and inside a
        // blocker pocket it can settle into a closed orbit — the forward
        // scout circled 5 cells of (46,17) for 2963 ticks with the south
        // exit open (prove-rerun 3, wide-box oracle verdict). A staggered
        // heading rotation every WANDER_HEADING_REFRESH_TICKS (angle cycling
        // 90/180/270) breaks any such cycle while keeping runs replayable.
        // Wander moves the fine transform DIRECTLY rather than through the
        // step executor, so the per-unit base speed has to be applied here
        // too. §12.4.2 clock (v0.3.160): the base step is fractional (0.32),
        // so a whole-unit wander step is issued only every Nth tick — the
        // reciprocal of the per-tick entitlement — instead of 3 units every
        // tick. A carry across bounce reflections still has no meaning, so
        // the throttle is tick-modulo rather than banked.
        const wanderHundredths = Math.max(1, Math.round(
          UNIT_SUBGRID_STEP_PER_TICK * unitBaseSpeedPercent(unit.unitType),
        ));
        const wanderInterval = Math.max(1, Math.round(100 / wanderHundredths));
        if (activeWorld.tick % wanderInterval !== 0) continue;
        const wanderStepUnits = 1;
        const probeStep = deps.legacyMatchRules ? UNIT_SUBGRID_STEP_PER_TICK : wanderStepUnits;
        // Crossing both cell boundaries at once needs a walkable side.
        // Otherwise touching land diagonally can strand a rider across
        // water or let it slip between two walls. Heading probes must use
        // the same rule as the step that will actually be taken.
        const open = (x: number, y: number) => isCellPassableForUnit(id, x, y, activeWorld);
        const canStep = (x: number, y: number) => open(x, y) && (
          deps.legacyMatchRules || x === position.x || y === position.y
          || open(x, position.y) || open(position.x, y)
        );

        // Periodic deterministic patrol kick, clocked in MOVES scaled x3 so a
        // heading leg covers the same fine DISTANCE as the old 3-units-a-tick
        // design. Kicking on the raw tick clock while moves slowed 6x cut
        // every leg below one cell, and the billiard closed into a sub-cell
        // orbit that never escaped (measured: fine cycle of period 16 inside
        // one cell, stranded scout frozen for 2,600 ticks).
        applyWanderKick(velocity, Math.floor(activeWorld.tick / (wanderInterval * 3)), id);
        const slottedPosition = getUnitTargetTransformForPosition(id, position);
        const currentFineX = transform?.fineX ?? slottedPosition.fineX;
        const currentFineY = transform?.fineY ?? slottedPosition.fineY;

        // An auto-aggression chase can strand the scout OUTSIDE its box.
        // Widening the effective box to include the current cell makes the
        // edge reflection below ratchet the scout back home step by step:
        // outward steps reflect off the moving edge, inward steps shrink it,
        // so the scout walks back at normal speed — clamping to the real box
        // instead teleported it to the box edge in one tick (multi-cell
        // jump, 2026-07-10 review finding). A scout walled off behind
        // impassable terrain patrols in place until the wall opens; the
        // pinned-units oracle reports that state. aiScoutPhase can
        // subsequently find a longer route outside this patrol box.
        const insideBox =
          position.x >= bounds.minX && position.x <= bounds.maxX
          && position.y >= bounds.minY && position.y <= bounds.maxY;
        const effectiveBounds: WanderBoundsComponent = insideBox ? bounds : {
          minX: Math.min(bounds.minX, position.x),
          maxX: Math.max(bounds.maxX, position.x),
          minY: Math.min(bounds.minY, position.y),
          maxY: Math.max(bounds.maxY, position.y),
        };

        // The box is stated in CELLS and enforced in FINE units, and the two
        // edges do not convert the same way. `min * RESOLUTION` is genuinely
        // the first fine slot of the first legal cell, but `max * RESOLUTION`
        // is the first slot of the LAST legal cell, not its last — cell 32
        // spans fine 128..131. Using it as the ceiling pinned a scout on that
        // edge to one fine coordinate: every outward step was flipped by the
        // reflection and snapped back by the clamp, and it covered three cells
        // in 1,200 ticks. `scoutWanderCorner.test.ts` holds three of the four
        // corners. The fourth needs a route beyond these bounds.
        const fineMinX = effectiveBounds.minX * UNIT_SUBGRID_RESOLUTION;
        const fineMaxX = (effectiveBounds.maxX + 1) * UNIT_SUBGRID_RESOLUTION - 1;
        const fineMinY = effectiveBounds.minY * UNIT_SUBGRID_RESOLUTION;
        const fineMaxY = (effectiveBounds.maxY + 1) * UNIT_SUBGRID_RESOLUTION - 1;

        const nextX = currentFineX + velocity.dx * wanderStepUnits;
        const nextY = currentFineY + velocity.dy * wanderStepUnits;

        if (nextX < fineMinX || nextX > fineMaxX) {
          velocity.dx *= -1;
        }
        if (nextY < fineMinY || nextY > fineMaxY) {
          velocity.dy *= -1;
        }

        if (transform) {
          // Try the full step first, then shorter ones. A wanderer hemmed in by
          // impassable neighbours makes progress by moving WITHIN its own cell
          // until the heading kick turns it, and a step that jumps straight
          // over the cell boundary never gets that chance — a Scout at 3 fine
          // units froze solid against a wall that a 2-unit step walked away
          // from, purely because 2 happened to leave it inside the cell.
          const candidateFor = (stepUnits: number) => ({
            ...transform,
            fineX: clamp(currentFineX + velocity.dx * stepUnits, fineMinX, fineMaxX),
            fineY: clamp(currentFineY + velocity.dy * stepUnits, fineMinY, fineMaxY),
          });
          const staysInCell = (grid: { x: number; y: number }) => (
            grid.x === position.x && grid.y === position.y
          );
          let candidateTransform = candidateFor(wanderStepUnits);
          let nextGridPosition = gridPositionFromUnitTransform(
            candidateTransform,
            mapSizeOf(activeWorld),
          );
          // Keep the free axis moving along the bank until an opening.
          // Older patrols did so only when trying to re-enter the box.
          const entering = !insideBox && nextGridPosition.x >= bounds.minX && nextGridPosition.x <= bounds.maxX
            && nextGridPosition.y >= bounds.minY && nextGridPosition.y <= bounds.maxY;
          if ((entering || !deps.legacyMatchRules) && !staysInCell(nextGridPosition)
              && !canStep(nextGridPosition.x, nextGridPosition.y)) {
            const blockedY = entering ? position.y < bounds.minY || position.y > bounds.maxY
              : nextGridPosition.y !== position.y && !open(position.x, nextGridPosition.y);
            const blockedX = entering ? position.x < bounds.minX || position.x > bounds.maxX
              : nextGridPosition.x !== position.x && !open(nextGridPosition.x, position.y);
            const along = {
              ...candidateTransform,
              fineX: blockedX ? currentFineX : candidateTransform.fineX,
              fineY: blockedY ? currentFineY : candidateTransform.fineY,
            };
            const cell = gridPositionFromUnitTransform(along, mapSizeOf(activeWorld));
            if (blockedX !== blockedY && (along.fineX !== currentFineX || along.fineY !== currentFineY)
                && (staysInCell(cell) || canStep(cell.x, cell.y))) {
              candidateTransform = along;
              nextGridPosition = cell;
              if (!entering) {
                if (blockedX) velocity.dx *= -1;
                if (blockedY) velocity.dy *= -1;
              }
            }
          }
          // Whether the FULL step was refused. A shortened step can still make
          // progress, but the heading must be re-picked either way: publishing
          // a sub-cell wiggle and calling it movement is what lets a hemmed-in
          // scout orbit inside one cell forever (canary scout 2257, block 3).
          const blockedAtFullStep = !staysInCell(nextGridPosition)
            && !canStep(nextGridPosition.x, nextGridPosition.y);
          if (blockedAtFullStep) {
            for (let stepUnits = wanderStepUnits - 1; stepUnits >= 1; stepUnits -= 1) {
              const shorter = candidateFor(stepUnits);
              const grid = gridPositionFromUnitTransform(shorter, mapSizeOf(activeWorld));
              if (staysInCell(grid) || canStep(grid.x, grid.y)) {
                candidateTransform = shorter;
                nextGridPosition = grid;
                break;
              }
            }
          }
          if (staysInCell(nextGridPosition)) {
            activeWorld.setComponent(id, 'unitTransform', candidateTransform);
            if (
              candidateTransform.fineX !== transform.fineX
              || candidateTransform.fineY !== transform.fineY
            ) markUnitAttackMovementStartedForEntity(unitAttackFeed, id, activeWorld);
            if (blockedAtFullStep) {
              repickHeading(velocity, deps.legacyMatchRules ? slottedPosition : candidateTransform,
                position, effectiveBounds, canStep, probeStep);
            }
          } else if (canStep(nextGridPosition.x, nextGridPosition.y)) {
            activeWorld.setComponent(id, 'unitTransform', candidateTransform);
            markUnitAttackMovementStartedForEntity(unitAttackFeed, id, activeWorld);
            setPositionAndSyncOccupancy(id, nextGridPosition, activeWorld);
          } else {
            // Impassable next cell (a building footprint, a resource, bad
            // terrain — units crowd-share cells and do not block).
            // The candidate was never published. Recenter toward the
            // occupancy-assigned slot by at most one normal movement step,
            // then probe from the position actually reached. The bounded recenter
            // preserves the deterministic phase change that avoids closed
            // obstacle orbits; publishing the slot in one jump would visibly
            // teleport whenever the fine transform is farther away.
            const recenteredTransform = stepUnitTransformToward(
              transform,
              slottedPosition,
              wanderStepUnits,
            );
            if (
              recenteredTransform.fineX !== transform.fineX
              || recenteredTransform.fineY !== transform.fineY
            ) {
              activeWorld.setComponent(id, 'unitTransform', {
                ...transform,
                fineX: recenteredTransform.fineX,
                fineY: recenteredTransform.fineY,
              });
              markUnitAttackMovementStartedForEntity(unitAttackFeed, id, activeWorld);
            }
            // A blind 90°
            // rotation is not enough: at a wander-box edge the bounds
            // reflection flips the rotated heading straight back into the
            // wall it just hit — a two-state livelock that froze the
            // canary-seed scout at (38,18) for 2502 ticks beside its own
            // forward house (docs/debugging/2026-07-09-pinned-units-oracle.md).
            repickHeading(velocity, deps.legacyMatchRules ? slottedPosition : recenteredTransform,
              position, effectiveBounds, canStep, probeStep);
          }
          continue;
        }

        const nextPosition = {
          x: clamp(position.x + velocity.dx, effectiveBounds.minX, effectiveBounds.maxX),
          y: clamp(position.y + velocity.dy, effectiveBounds.minY, effectiveBounds.maxY),
        };
        if (canStep(nextPosition.x, nextPosition.y)) {
          if (nextPosition.x !== position.x || nextPosition.y !== position.y) {
            markUnitAttackMovementStartedForEntity(unitAttackFeed, id, activeWorld);
          }
          setPositionAndSyncOccupancy(id, nextPosition, activeWorld);
        } else {
          // Same livelock guard as the transform path, emulated from the
          // slot-derived fine coordinates the reflection above already used —
          // a grid-only destination check would re-pick headings the fine
          // reflection cancels (review probe: unreachable in production, but
          // this keeps one escape semantics for both paths).
          const escape = pickEscapeHeading(
            {
              fineX: slottedPosition.fineX,
              fineY: slottedPosition.fineY,
              position,
              bounds: effectiveBounds,
              stepUnits: probeStep,
            },
            velocity,
            canStep,
          );
          if (escape) {
            velocity.dx = escape.dx;
            velocity.dy = escape.dy;
          } else {
            const rotatedDx = -velocity.dy;
            velocity.dy = velocity.dx;
            velocity.dx = rotatedDx;
          }
        }
      }
    },
  });
}

type Heading = { dx: number; dy: number };

// Rotate `velocity` in place when (tick + id) hits the refresh cadence;
// returns whether a kick was applied. The angle cycles 90° -> 180° -> 270°
// across successive kicks so a closed patrol orbit would have to be
// invariant under all three interleaved rotations to survive. Pure and
// tick-derived: identical inputs kick identically (replay/save safe).
const WANDER_HEADING_REFRESH_TICKS = 400;
export function applyWanderKick(velocity: Heading, tick: number, unitId: number): boolean {
  const stagger = tick + unitId;
  if (stagger === 0 || stagger % WANDER_HEADING_REFRESH_TICKS !== 0) return false;
  const turns = 1 + ((stagger / WANDER_HEADING_REFRESH_TICKS - 1) % 3);
  for (let i = 0; i < turns; i++) {
    const rotatedDx = -velocity.dy;
    velocity.dy = velocity.dx;
    velocity.dx = rotatedDx;
  }
  return true;
}

export interface EscapeProbe {
  fineX: number;
  fineY: number;
  position: Position;
  bounds: WanderBoundsComponent;
  // A scheduled wander step moves one fine unit. Older recordings tested
  // the smaller fraction per tick, often seeing no way out from mid-cell.
  stepUnits?: number;
}

// CW rotations of the current heading first (it just hit a wall — try
// turning), the current heading last (a bounds reflection may still rescue
// it). Deterministic order keeps runs replayable.
function candidateHeadings(velocity: Heading): Heading[] {
  return [
    { dx: -velocity.dy, dy: velocity.dx },
    { dx: -velocity.dx, dy: -velocity.dy },
    { dx: velocity.dy, dy: -velocity.dx },
    { dx: velocity.dx, dy: velocity.dy },
  ];
}

// Emulate up to UNIT_SUBGRID_RESOLUTION ticks of the wander stepping above
// (bounds reflection + clamp included) for one candidate heading. Viable iff
// the path reaches a DIFFERENT, passable grid cell before ever landing on an
// impassable one. Phase-aware on purpose: which axis crosses its cell
// boundary first depends on the sub-cell fine coordinates, so a diagonal can
// legally "staircase" past a blocked corner that a naive no-corner-cutting
// rule would reject; and a heading the reflection would flip straight back
// into a wall is rejected — assigning it recreates the two-state livelock.
export function headingEscapes(
  probe: EscapeProbe,
  heading: Heading,
  isPassable: (x: number, y: number) => boolean,
): boolean {
  // The SAME cell→fine conversion the wander step uses. This function exists to
  // emulate that step, so a different ceiling here means every heading choice
  // at a max edge is made against a model the game does not run — which is
  // what happened when the step's ceiling was corrected and this was not.
  // Measured: making the two agree took a scout at the far corner from 35 to
  // 57 distinct cells in 1,200 ticks.
  const minFineX = probe.bounds.minX * UNIT_SUBGRID_RESOLUTION;
  const maxFineX = (probe.bounds.maxX + 1) * UNIT_SUBGRID_RESOLUTION - 1;
  const minFineY = probe.bounds.minY * UNIT_SUBGRID_RESOLUTION;
  const maxFineY = (probe.bounds.maxY + 1) * UNIT_SUBGRID_RESOLUTION - 1;
  let { fineX, fineY } = probe;
  const step = probe.stepUnits ?? UNIT_SUBGRID_STEP_PER_TICK;
  let { dx, dy } = heading;
  for (let i = 0; i < UNIT_SUBGRID_RESOLUTION; i++) {
    if (
      fineX + dx * step < minFineX
      || fineX + dx * step > maxFineX
    ) {
      dx = -dx;
    }
    if (
      fineY + dy * step < minFineY
      || fineY + dy * step > maxFineY
    ) {
      dy = -dy;
    }
    fineX = clamp(fineX + dx * step, minFineX, maxFineX);
    fineY = clamp(fineY + dy * step, minFineY, maxFineY);
    // No map clamp here: `fineX`/`fineY` were just clamped to the probe's own
    // wander bounds, which are inside the map by construction, so the cell is
    // already on it — and this helper is pure, with no world to ask.
    const cell = {
      x: Math.floor(fineX / UNIT_SUBGRID_RESOLUTION),
      y: Math.floor(fineY / UNIT_SUBGRID_RESOLUTION),
    };
    if (cell.x === probe.position.x && cell.y === probe.position.y) continue;
    return isPassable(cell.x, cell.y);
  }
  return false;
}

export function pickEscapeHeading(
  probe: EscapeProbe,
  velocity: Heading,
  isPassable: (x: number, y: number) => boolean,
): Heading | null {
  for (const heading of candidateHeadings(velocity)) {
    if (headingEscapes(probe, heading, isPassable)) return heading;
  }
  return null;
}

