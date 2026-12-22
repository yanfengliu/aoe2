// Command-card button markup: research / action / market / train / tribute.
// One role — turn an option list into `data-command` buttons — split from
// selectionPanel.ts, which owns panel state and stays under the 500-LOC cap.
//
// Every button keeps the `data-command="<kind>-<id>"` hook and the text label:
// the click handler and the browser reachability suite both key on them.

import { TRAINING_BATCH_SIZE } from '../../../game/simulation/productionProgress';
import { technologyPicture } from '../icons/technologyPicture';
import { portrait } from '../icons/portrait';
import { ownerTint } from '../../../game/simulation/playerColors';
import { tintToCss } from '../minimapLayers';
import type {
  ActionType,
  SelectionState,
  CommandCost,
  EconomyResourceKind,
  MarketActionType,
  ResearchableTechnologyType,
  TrainableUnitType,
} from '../../../game/simulation/types';
import {
  formatActionName,
  formatEntityName,
  formatMarketActionName,
  formatTechnologyName,
} from '../displayNames';
import {
  formatActionTooltip,
  formatMarketActionTooltip,
  formatResearchTooltip,
  formatTrainTooltip,
  withRefusal,
} from '../tooltips';
import { escapeHtml } from '../../utils/escapeHtml';
import type { UnitCardOrder } from '../../../game/simulation/types';
import { unitOrderGlyph, deliveryGlyph, dropRelicGlyph, gatherPointGlyph, shelterGlyph } from '../icons/commandGlyphs';
import { actionGlyph, marketActionGlyph, resourceGlyph } from '../icons/glyphs';
import { unitGlyphRole, unitRoleGlyph } from '../icons/unitGlyphs';
import { TRIBUTE_AMOUNT, tributeCost } from '../../../game/simulation/tributeRules';

/**
 * Why each drawn command refuses, keyed by its `data-command` hook. Built
 * by the panel from `selectionState.unavailableCommands`; the reasons
 * themselves are the bridge's, so a tooltip cannot disagree with the
 * validator that would reject the click.
 */
export type CommandReasons = ReadonlyMap<string, string>;

const NO_REASONS: CommandReasons = new Map();

/**
 * What each drawn command costs, keyed by its `data-command` hook. Built by
 * the panel from `selectionState.commandCosts`: the simulation prices every
 * command from the seam its charge reads, so the figure a tooltip quotes is
 * the figure the click takes (spec §14.2). The HUD never prices one itself.
 */
export type CommandCosts = ReadonlyMap<string, CommandCost>;

const NO_COSTS: CommandCosts = new Map();

export function commandCostsByHook(costs: readonly CommandCost[]): CommandCosts {
  return new Map(costs.map((entry) => [`${entry.kind}-${entry.id}`, entry]));
}

// Native disabled controls never receive keyboard focus. Include the
// refusal in their accessible name even before a tooltip is visible.
function commandMarkup(name: string, reason: string | undefined, tooltip: string): string {
  const label = reason ? `${name}. ${reason}` : name;
  const hook = reason ? ` data-command-reason="${escapeHtml(reason)}"` : '';
  return `aria-label="${escapeHtml(label)}" data-tooltip="${escapeHtml(tooltip)}"${hook}`;
}

// Keep locked studies visible so the player can inspect their prerequisites.
export function renderResearchButtons(
  visibleResearchOptions: ResearchableTechnologyType[],
  availableResearchOptions: ResearchableTechnologyType[],
  reasons: CommandReasons = NO_REASONS,
  costs: CommandCosts = NO_COSTS,
  civ?: string | null,
): string {
  return visibleResearchOptions
    .map((technologyType) => {
      const name = formatTechnologyName(technologyType);
      const isAvailable = availableResearchOptions.includes(technologyType);
      const reason = reasons.get(`research-${technologyType}`);
      const tooltip = formatResearchTooltip(technologyType, costs.get(`research-${technologyType}`)?.cost, reason, civ);
      return `
          <button
            class="hud-command-button hud-command-button--icon"
            data-command="research-${technologyType}"
            ${commandMarkup(`Research ${name}`, reason, tooltip)}
            type="button"
            ${isAvailable ? '' : 'disabled aria-disabled="true" data-command-locked="true"'}
          >
            ${technologyPicture(technologyType)}<span class="hud-command-label"><span class="hud-command-verb">Research </span>${name}</span>
          </button>
        `;
    })
    .join('');
}

export function renderGatherPointButton(active: boolean, hasPoint: boolean): string {
  const remove = active && hasPoint;
  const name = remove ? formatActionName('remove-gather-point') : active ? 'Cancel Gather Point' : 'Set Gather Point';
  const help = remove ? formatActionTooltip('remove-gather-point') : active
    ? 'Left-click the destination. Hold Shift to add a stop. Press Escape or right-click to cancel.'
    : 'Choose where new units go. Right-click a destination or use this flag, then left-click. Shift+right-click adds a stop. Alt+T keeps new units inside.';
  return `<button type="button" class="hud-command-button hud-command-button--icon"
    data-command="set-gather-point" aria-pressed="${active}" ${commandMarkup(name, undefined, name + '\n' + help)}>
    ${remove ? actionGlyph('remove-gather-point') : gatherPointGlyph()}</button>`;
}

export function renderDropRelicButton(): string {
  const name = 'Drop Relic';
  const help = 'Set one relic down beside its carrier. Drop or store it before trying to heal or convert.';
  return `<button class="hud-command-button hud-command-button--icon" type="button" data-command="drop-relic"
    ${commandMarkup(name, undefined, name + '\n' + help)}>${dropRelicGlyph()}</button>`;
}

// The active cursor is drawn on the same picture that armed it.
const orderHelp = {
  stop: ['Stop', 'Stop the current task and clear queued orders. Workers keep their loads. Soldiers keep their stance.'],
  unload: ['Unload', 'Click the shore to sail there and unload passengers. Shift queues the crossing. Esc cancels.'],
  patrol: ['Patrol', 'Click a destination to patrol between here and there. Esc cancels.'],
  'attack-move': ['Attack Move', 'Click a destination to advance and engage enemies on the way. Esc cancels.'],
  'attack-ground': ['Attack Ground', 'Click a spot to bombard it until ordered away. The blast can hurt allies. Esc cancels.'],
} as const;

export function renderUnitOrder(
  order: UnitCardOrder, active: boolean, compact = false,
): string {
  const [name, help] = orderHelp[order];
  const classes = compact ? 'hud-build-page-tab' : 'hud-command-button hud-command-button--icon';
  const pressed = order === 'stop' ? '' : ` aria-pressed="${active}"`;
  return `<button type="button" class="${classes}" data-command="${order}"${pressed}
    ${commandMarkup(name, undefined, name + '\n' + help)}>${unitOrderGlyph(order, compact)}</button>`;
}

export function renderSeekShelterButton(): string {
  const name = 'Seek Shelter';
  const help = 'Send only the selected Villagers to nearby shelter. Use Back to Work at a Town Center to resume their jobs.';
  return `<button class="hud-build-page-tab" type="button" data-command="seek-shelter"
    ${commandMarkup(name, undefined, name + '\n' + help)}>${shelterGlyph()}</button>`;
}

// Workers share the two build tabs' height, leaving the building grid in place.
export function renderDropOffButton(status: NonNullable<SelectionState['dropOff']>, compact: boolean): string {
  const name = 'Drop Off Resources';
  const help = 'Deliver the current load to the nearest drop-off and return to work.';
  const reason = status === 'unavailable' ? 'Build a place to drop off these resources.'
    : status === 'empty' ? 'No resources in hand.' : undefined;
  const classes = compact ? 'hud-build-page-tab' : 'hud-command-button hud-command-button--icon';
  return `<button class="${classes}" type="button" data-command="drop-off"
    ${commandMarkup(name, reason, withRefusal(name + '\n' + help, reason))}
    ${reason ? 'disabled aria-disabled="true"' : ''}>${deliveryGlyph(compact)}</button>`;
}

export function renderActionButtons(actionOptions: ActionType[]): string {
  return actionOptions
    .map((actionType) => {
      const name = formatActionName(actionType);
      const tooltip = `${name}\n${formatActionTooltip(actionType)}`;
      return `
          <button
            class="hud-command-button hud-command-button--icon"
            data-command="action-${actionType}"
            ${commandMarkup(name, undefined, tooltip)}
            type="button"
          >
            ${actionGlyph(actionType)}<span class="hud-command-label">${name}</span>
          </button>
        `;
    })
    .join('');
}

export function renderMarketButtons(
  marketOptions: MarketActionType[],
  reasons: CommandReasons = NO_REASONS,
  costs: CommandCosts = NO_COSTS,
): string {
  return marketOptions
    .map((actionType) => {
      const name = formatMarketActionName(actionType);
      const hook = `market-${actionType}`;
      const reason = reasons.get(hook);
      const trade = formatMarketActionTooltip(actionType, costs.get(hook));
      const tooltip = withRefusal(`${name}\n${trade}`, reason);
      return `
          <button
            class="hud-command-button hud-command-button--icon"
            data-command="${hook}"
            ${commandMarkup(name, reason, tooltip)}
            type="button"
          >
            ${marketActionGlyph(actionType)}<span class="hud-command-label">${name}</span>
          </button>
        `;
    })
    .join('');
}

// M7 UI-icons (v0.1.72): the command-card "Train <Name>" buttons get a per-role
// procedural UNIT glyph before the label (reusing the v0.1.44 selection-panel
// art), mirroring renderBuildButtons. Augment-not-replace: the
// `data-command="train-<type>"` hook and the "Train <Name>" text are preserved
// (the text sits in a `hud-command-label` span so textContent is unchanged).
// Exported so it is unit-testable in isolation.
export function renderTrainButtons(
  trainOptions: TrainableUnitType[],
  reasons: CommandReasons = NO_REASONS,
  costs: CommandCosts = NO_COSTS,
): string {
  return trainOptions
    .map(
      (unitType) => {
        const name = formatEntityName(unitType);
        const reason = reasons.get(`train-${unitType}`);
        const tooltip = withRefusal(formatTrainTooltip(unitType, costs.get(`train-${unitType}`)?.cost), reason);
        return `
          <button
            class="hud-command-button hud-command-button--icon"
            data-command="train-${unitType}" data-train-batch="${TRAINING_BATCH_SIZE}"
            ${commandMarkup(`Train ${name}`, reason, tooltip)}
            type="button"
          >
            ${portrait(unitType)}${unitRoleGlyph(unitGlyphRole(unitType), 'hud-command-glyph')}<span class="hud-command-label"><span class="hud-command-verb">Train </span>${name}</span>
          </button>
        `;
      },
    )
    .join('');
}


// Tribute (spec §6.8): a 100-of-a-resource button per other player, hosted on
// the Market's card because tribute needs a Market. The tooltip carries the
// real price — amount plus the sender's CURRENT fee — so the button never
// costs more than it says.
const TRIBUTE_RESOURCES: readonly EconomyResourceKind[] = ['food', 'wood', 'gold', 'stone'];

export function renderTributeButtons(targets: readonly number[], feeRate: number): string {
  const cost = tributeCost(TRIBUTE_AMOUNT, feeRate);
  const feeLabel = feeRate > 0 ? `costs ${String(cost)} (${String(Math.round(feeRate * 100))}% fee)` : 'no fee';
  return targets.map((owner) => {
    const buttons = TRIBUTE_RESOURCES.map((resource) => {
      const action = `Send ${TRIBUTE_AMOUNT} ${resource} to Player ${owner}`;
      return `
        <button
          class="hud-command-button hud-command-button--icon"
          data-command="tribute-${owner}-${resource}"
          aria-label="${action}"
          data-tooltip="${action} — ${feeLabel}."
          type="button"
        >
          ${resourceGlyph(resource, 'hud-command-glyph')}<span class="hud-command-label">${TRIBUTE_AMOUNT} ${resource}<span class="hud-tribute-target"> → P${owner}</span></span>
        </button>
      `;
    }).join('');
    if (targets.length === 1) return buttons;

    const tint = tintToCss(ownerTint({ human: 0x6eb8ff, enemy: 0xff8069 }, owner));
    return `
      <div class="hud-tribute-row" role="group" aria-label="Player ${owner}">
        <svg width="22" height="22" viewBox="0 0 24 24" style="color: ${tint}" aria-hidden="true" data-tooltip="Player ${owner}"><path fill="currentColor" d="M4 2h2v1q4-2 8 0t7 0v11q-3 2-7 0t-8 0v8H4z"/></svg>
        ${buttons}
      </div>
    `;
  }).join('');
}
