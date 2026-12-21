// Save schema 3. Loading must check the shape of an admitted order, without
// asking a gameplay validator whether it could still execute in the new world.
// A stale but well-formed order gets its one submission attempt on the next tick.
import { isGarrisonRelease } from './garrisonRoster';
import type { GameCommands } from '../commands';
import type { PendingCommand } from '../dispatcher';
import { isBuildableBuildingType } from '../prototypeEconomyRules';
import { RESEARCH_COSTS } from '../researchTables';
import { TRAINING_COSTS } from '../trainingCosts';
import { UNIT_FORMATIONS } from '../unitFormation';
import { UNIT_STANCES } from '../unitStance';
import { TIER_3_SLOTS } from './bridgeStateSerialize';
import { HUMAN_PLAYER_ID } from '../prototypeScenario';

// These three never originate at a human facade. Adding a command or a
// field to GameCommands requires an explicit choice in this table.
export type HumanCommandType = Exclude<keyof GameCommands,
  'unit.autoGather' | 'trebuchet.pack' | 'trebuchet.unpack'>;

type Check = (value: unknown) => boolean;
type Fields = Record<string, Check>;
type CommandShapes = {
  [K in HumanCommandType]: { [Field in keyof GameCommands[K]]-?: Check };
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function matches(value: unknown, shape: Fields): boolean {
  return record(value)
    && Object.keys(value).every((key) => Object.hasOwn(shape, key))
    && Object.entries(shape).every(([key, check]) => check(value[key]));
}

const oneOf = (allowed: readonly string[]): Check =>
  (value) => typeof value === 'string' && allowed.includes(value);
const known = (table: object): Check =>
  (value) => typeof value === 'string' && Object.hasOwn(table, value);
const missing: Check = (value) => value === undefined;
const flag: Check = (value) => missing(value) || typeof value === 'boolean';
const integer: Check = (value) => Number.isSafeInteger(value);
const id: Check = (value) => typeof value === 'number' && value >= 0 && integer(value);
const positive: Check = (value) => typeof value === 'number' && value > 0 && integer(value);
const ids: Check = (value) => Array.isArray(value) && value.length > 0 && value.every(id);
const player: Check = (value) => value === HUMAN_PLAYER_ID;
const position: Check = (value) => matches(value, { x: integer, y: integer });
const targeted = { unitId: id, target: position };

const shapes = {
  'unit.move': { ...targeted, queue: flag },
  'entity.delete': { entityId: id, requestedBy: player },
  'unit.attackGround': targeted,
  'unit.attack': {
    unitId: id, targetEntityId: id, targetEntityKind: oneOf(['unit', 'building', 'resource']), auto: missing,
  },
  'monk.dropRelic': { unitId: id, unitGeneration: id, relicId: id, relicGeneration: id },
  'unit.dropOff': { unitId: id },
  'unit.stop': { unitId: id, unitGeneration: id },
  'unit.seekShelter': { unitId: id, unitGeneration: id },
  'unit.gather': { unitId: id, resourceId: id },
  'unit.stance': { unitIds: ids, stance: oneOf(UNIT_STANCES) },
  'unit.formation': { unitIds: ids, formation: oneOf(UNIT_FORMATIONS) },
  'unit.attackMove': targeted,
  'unit.patrol': targeted,
  'unit.context': { ...targeted, garrison: flag },
  'unit.contextAtEntity': { unitId: id, targetEntityId: id, garrison: flag, forceAttack: flag, queue: flag },
  'sheep.move': { sheepId: id, target: position },
  'monk.contextAtEntity': { unitId: id, targetEntityId: id, expectedOwner: missing, intendedTaskKind: missing },
  'queue.train': { buildingId: id, unitType: known(TRAINING_COSTS) },
  'queue.research': { buildingId: id, technologyType: known(RESEARCH_COSTS) },
  'market.action': {
    playerId: player,
    actionType: oneOf(['buy-food', 'sell-food', 'buy-wood', 'sell-wood', 'buy-stone', 'sell-stone']),
  },
  'tribute.send': { playerId: player, toPlayerId: positive, resource: oneOf(['food', 'wood', 'gold', 'stone']), amount: positive },
  'building.placeConfirm': {
    builderId: id, buildingType: isBuildableBuildingType, position, queue: flag,
    additionalBuilderIds: (value) => missing(value) || ids(value),
  },
  'building.setRallyPoint': { buildingId: id, target: position, queue: flag },
  'building.action': {
    buildingId: id, actionType: oneOf(['ungarrison', 'ring-town-bell', 'back-to-work', 'remove-gather-point']),
    release: value => missing(value) || (isGarrisonRelease(value) && value.owner === HUMAN_PLAYER_ID),
  },
} satisfies CommandShapes;

export type HumanCommand = Extract<PendingCommand, { type: HumanCommandType }>;

export function isHumanCommand(command: unknown): command is HumanCommand {
  return record(command) && Object.keys(command).length === 2
    && Object.hasOwn(command, 'type') && Object.hasOwn(command, 'data')
    && typeof command.type === 'string' && Object.hasOwn(shapes, command.type)
    && matches(command.data, shapes[command.type as HumanCommandType]);
}

export function validateHumanCommands(raw: unknown): asserts raw is HumanCommand[] {
  const slot = TIER_3_SLOTS.pendingHumanCommands;
  if (!Array.isArray(raw)) throw new Error(`Save schema 3 requires an array in ${slot}.`);
  for (const [index, command] of raw.entries()) {
    if (!isHumanCommand(command)) throw new Error(`Invalid order in ${slot}[${index}].`);
  }
}
