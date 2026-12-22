// Selection-panel HTML render helpers extracted from selectionPanel.ts
// to keep both files under 500 LOC. The parent file consumes
// renderSelectionIcons, renderSelectionActivity, renderSelectionDetails;
// the rest is private to this module.

import { escapeHtml } from '../../utils/escapeHtml';
import { orderName } from './reservationList';
import { portrait } from '../icons/portrait';
import type { UnitStance } from '../../../game/simulation/unitStance';
import type { UnitFormation } from '../../../game/simulation/unitFormation';
import type {
  EconomyState,
  ResearchableTechnologyType,
  SelectionState,
} from '../../../game/simulation/types';
import {
  formatEntityIcon,
  formatEntityIconAccent,
  formatEntityName,
  formatTechnologyName,
  isUnitType,
} from '../displayNames';
import { selectionGlyph } from '../icons/unitGlyphs';
import { inUnitCardSlotOrder } from '../commandCardKeys';
import { formationGlyph, stanceGlyph } from '../icons/commandGlyphs';
import { inventoryDetail, SELECTION_DETAIL_TOOLTIPS } from '../tooltips';
import { groupMemberHealth, renderGroupPanel, selectionGroupMembers, type GroupHealthReader } from './groupPanel';

const NO_HEALTH: GroupHealthReader = () => null;

function renderSingleSelectionIcon(
  entityType: SelectionState['selectedEntityType'],
  entityId?: number,
): string {
  if (!entityType) {
    return '';
  }

  return `
    <div
      class="hud-selection-unit-list"
      data-selection-unit-icons
      style="--unit-icon-accent: ${formatEntityIconAccent(entityType)}"
    >
      <div class="hud-selection-unit-chip">
        ${portrait(entityType, entityId)}${selectionGlyph(entityType)}
        <div class="hud-selection-unit-badge" data-selection-entity-icon="${entityType}">
          ${formatEntityIcon(entityType)}
        </div>
        <div class="hud-selection-unit-meta">
          <div class="hud-selection-unit-label">${formatEntityName(entityType)}</div>
        </div>
      </div>
    </div>
  `;
}

// A selection of several is DE's group panel, one icon per unit with its
// hit-point bar (work 146 M2, `groupPanel.ts`); until then it was one chip per
// type with an "x3" count and no hit points. `health` reads each unit's hit
// points; the HUD passes the bridge's, and a caller without one draws the bars
// empty.
export function renderSelectionIcons(
  selectionState: SelectionState,
  economyState: EconomyState,
  health: GroupHealthReader = NO_HEALTH,
): string {
  if (selectionState.selectedEntityIds.length === 0) {
    return '';
  }

  if (selectionState.selectedEntityIds.length > 1) {
    return renderGroupPanel(selectionGroupMembers(selectionState), health);
  }

  // Single non-unit selections (buildings, lone owned sheep, relics, ...)
  // keep using the entity-icon big-chip path for HUD consistency; this
  // preserves the `data-selection-entity-icon` contract that existing
  // browser tests rely on.
  if (
    selectionState.selectedEntityType !== null
    && !isUnitType(selectionState.selectedEntityType)
  ) {
    return renderSingleSelectionIcon(selectionState.selectedEntityType);
  }

  // One unit: its portrait, when the economy state lists it.
  const unit = economyState.units.find((candidate) => candidate.id === selectionState.selectedEntityIds[0]);
  if (!unit) {
    return renderSingleSelectionIcon(selectionState.selectedEntityType, selectionState.selectedEntityIds[0]);
  }

  const kind = unit.unitType;
  return `
    <div
      class="hud-selection-unit-list"
      data-selection-unit-icons
      style="--unit-icon-accent: ${formatEntityIconAccent(kind)}"
    >
      <div
        class="hud-selection-unit-chip"
        data-selection-unit-chip="${kind}"
        style="--unit-icon-accent: ${formatEntityIconAccent(kind)}"
      >
        ${portrait(kind, unit.id)}${selectionGlyph(kind)}
        <div class="hud-selection-unit-badge" data-selection-unit-icon="${kind}">
          ${formatEntityIcon(kind)}
        </div>
        <div class="hud-selection-unit-meta">
          <div class="hud-selection-unit-label" data-selection-unit-label="${kind}">
            ${formatEntityName(kind)}
          </div>
        </div>
      </div>
    </div>
  `;
}

// The same small set of signs sits beside the words on wide cards.
const SIGNS: Partial<Record<keyof typeof SELECTION_DETAIL_TOOLTIPS, string>> = {
  health: '<path d="M3 8q-1-6 5-6 3 0 4 3 2-3 5-3 6 0 5 6-.6 4-10 13Q3 13 3 8Z"/>',
  attack: '<path d="m8 14 9-10 5-1-1 5-10 9ZM2 19l5-5 4 4-5 5Z"/><path d="m4 11 10 10" stroke="currentColor" stroke-width="2"/>',
  armor: '<path d="m12 1 9 3v7q-1 7-9 12Q4 18 3 11V4Zm1 4v13q5-3 5-8V6Z" fill-rule="evenodd"/>',
  'pierce-armor': '<path d="M3 2h11v3H6v6q0 5 6 9l5-5 3 2-8 6-3-2q-6-4-6-9Z"/><path d="m10 13 8-8-3-1 8-3-2 9-2-3-8 8Z"/>',
};

function renderSelectionDetail(
  key: 'health' | 'attack' | 'armor' | 'pierce-armor' | 'faction' | 'civ' | 'inventory' | 'rally',
  label: string,
  value: string,
  tooltip = SELECTION_DETAIL_TOOLTIPS[key],
): string {
  const sign = SIGNS[key];
  const symbol = sign ? `<svg aria-hidden="true" viewBox="0 0 24 24">${sign}</svg>` : '';
  return `
    <div class="hud-selection-detail" data-selection-detail="${key}" data-tooltip="${tooltip}">
      <div class="hud-selection-detail-label">${symbol}${label}</div>
      <div class="hud-selection-detail-value" data-selection-detail-value="${key}">${value}</div>
    </div>
  `;
}

const verbDisplay: Readonly<Record<NonNullable<SelectionState['activity']>['verb'], string>> = {
  'gathering': 'Gathering',
  'felling': 'Felling',
  'slaughtering': 'Slaughtering',
  'hunting': 'Hunting',
  'dropping off': 'Dropping off',
  'moving': 'Moving',
  'trading': 'Trading with',
  'attacking': 'Attacking',
  'building': 'Building',
  'repairing': 'Repairing',
  'garrisoning': 'Entering',
  'attack move': 'Attack move',
  'patrolling': 'Patrolling',
  'attacking ground': 'Attacking ground',
  'healing': 'Healing',
  'converting': 'Converting',
  'resting': 'Resting',
  'retrieving': 'Retrieving relic',
  'carrying': 'Carrying relic',
  'packing': 'Packing',
  'unpacking': 'Unpacking',
  // DE's word for a building at work on a unit: "Creating" (string 4310,
  // IDS_ATTRIBUTE_TRAINING), as its production queue says (work 148 M1).
  'training': 'Creating',
  'researching': 'Researching',
  'waiting for housing': 'Waiting for housing',
  'population limit': 'Population limit',
  'garrison full': 'Garrison full',
  'exit blocked': 'Exit blocked',
  'under construction': 'Under construction',
  'idle': 'Idle',
};

function formatActivityLabel(activity: NonNullable<SelectionState['activity']>): string {
  const verb = verbDisplay[activity.verb];
  if (!activity.target) return verb;
  if (activity.target.kind === 'economy-resource') {
    return `${verb} ${activity.target.type}`;
  }
  if (activity.target.kind === 'technology') {
    return `${verb} ${formatTechnologyName(activity.target.type as ResearchableTechnologyType)}`;
  }
  return `${verb} ${formatEntityName(activity.target.type as SelectionState['selectedEntityType'])}`;
}

export function renderSelectionActivity(selectionState: SelectionState): string {
  const a = selectionState.activity;
  const first = !selectionState.queue.length && selectionState.pendingProduction?.[0];
  if (first || a) {
    // One line, cut with an ellipsis, the whole label in its tooltip, as a
    // group's is: "Creating Villager" drew 100.2px in a 102px column on
    // Windows and wrapped on Linux CI, which made the bar scroll (v0.3.276).
    const text = first ? 'Next · ' + escapeHtml(orderName(first)) : formatActivityLabel(a!);
    return `<div class="hud-selection-activity" data-selection-activity data-tooltip="${text}">${text}</div>`;
  }
  const breakdown = selectionState.activityBreakdown;
  if (breakdown && breakdown.entries.length > 0) {
    const tokens = breakdown.entries.map((e) => `${e.count} ${e.label}`);
    if (breakdown.overflow > 0) tokens.push('…');
    // A group's heading holds this to one line (work 146 M2, review round 2);
    // its tooltip carries all of it.
    const text = tokens.join(' · ');
    return `<div class="hud-selection-activity" data-selection-activity-multi data-tooltip="${text}">${text}</div>`;
  }
  return '';
}

// The bar follows the same thresholds as group portraits and the world.
// Use the public card's health, including when a spectator changes sides.
export function renderSelectionHealth({ selectedEntityIds, health }: SelectionState): string {
  if (selectedEntityIds.length !== 1 || !health) return '';
  const view = groupMemberHealth({ currentHp: health.current, maxHp: health.max });
  if (!view || !Number.isFinite(view.percent)) return '';
  return `<div class="hud-selection-health" role="meter" aria-label="Health"
    data-selection-health="${view.tone}" aria-valuemin="0" aria-valuemax="${view.max}"
    aria-valuenow="${view.current}" data-tooltip="Health — ${view.current} of ${view.max} hit points">
      <span style="width: ${view.percent}%"></span>
    </div>`;
}

export function renderSelectionDetails(selectionState: SelectionState): string {
  const details: string[] = [];

  if (selectionState.health) {
    details.push(
      renderSelectionDetail(
        'health',
        'Health',
        `${Math.floor(selectionState.health.current)} / ${selectionState.health.max}`,
      ),
    );
  }

  if (selectionState.attack !== null) {
    details.push(renderSelectionDetail('attack', 'Attack', String(selectionState.attack)));
  }

  if (selectionState.armor !== null) {
    details.push(renderSelectionDetail('armor', 'Melee armor', String(selectionState.armor)));
  }
  if (selectionState.pierceArmor !== null) {
    details.push(
      renderSelectionDetail('pierce-armor', 'Pierce armor', String(selectionState.pierceArmor)),
    );
  }

  if (selectionState.faction) {
    details.push(renderSelectionDetail('faction', 'Faction', selectionState.faction));
  }

  if (selectionState.civ) {
    details.push(renderSelectionDetail('civ', 'Civ', selectionState.civ));
  }

  const point = selectionState.rallyPoint;
  if (point !== undefined) {
    const cell = point ? point.x + ', ' + point.y : 'Right-click';
    const label = point?.inside ? 'Inside' : point?.resourceType ? formatEntityName(point.resourceType) : cell;
    const route = point?.via?.length ? 'Via ' + point.via.map(p => p.x + ', ' + p.y).join(' → ') + '. ' : '';
    const detail = point?.inside ? 'New units stay inside. Press G to release them. '
      : point ? 'Gather point at ' + cell + '. ' : '';
    details.push(renderSelectionDetail('rally', 'Gather point', label, route + detail + SELECTION_DETAIL_TOOLTIPS.rally));
  }
  if (selectionState.inventory) {
    const { label, tooltip } = inventoryDetail(selectionState);
    details.push(renderSelectionDetail('inventory', label, selectionState.inventory, tooltip));
  }

  if (details.length === 0) {
    return '';
  }

  // Supply is already a numeric observation. Keep descriptive inventories
  // such as relics and cargo, and entities with combat stats, on their regular card.
  const { selectedKind, selectedEntityType: type, resourceAmount: amount, resourceMaxAmount: max } = selectionState;
  if (details.length === 1 && selectionState.inventory && selectedKind === 'resource' && type !== 'relic'
    && amount !== null && max !== null && max > 0 && Number.isFinite(max) && Number.isFinite(amount)) {
    const left = 100 * Math.min(1, Math.max(0, amount / max));
    const tone = type === 'tree' ? 'wood' : type === 'gold-mine' ? 'gold' : type === 'stone-mine' ? 'stone' : 'food';
    return `<div class="hud-selection-details" data-selection-details data-selection-supply="${tone}"
      style="--supply-left: ${left}%">${details[0]}</div>`;
  }
  return `<div class="hud-selection-details" data-selection-details>${details.join('')}</div>`;
}

// M6 control: the four AoE2 stances as a toggle row. The unit's CURRENT
// stance is marked pressed rather than hidden, so the row answers "what is
// this unit doing" as well as offering the change.
const STANCE_LABELS: Record<UnitStance, string> = {
  aggressive: 'Aggressive',
  defensive: 'Defensive',
  'stand-ground': 'Stand Ground',
  'no-attack': 'No Attack',
};

const STANCE_TOOLTIPS: Record<UnitStance, string> = {
  aggressive: 'Aggressive — attack anything that comes into view, and give chase.',
  defensive: 'Defensive — fight back against whatever comes within weapon reach, but do not go looking.',
  'stand-ground': 'Stand Ground — hold this cell and shoot what comes in range; never move.',
  'no-attack': 'No Attack — never attack on its own, whatever walks past.',
};

const FORMATION_LABELS: Record<UnitFormation, string> = {
  line: 'Line',
  staggered: 'Staggered',
  box: 'Box',
  flank: 'Flank',
};

const FORMATION_TOOLTIPS: Record<UnitFormation, string> = {
  line: 'Line — a wide rank across the march, melee in front of the shooters.',
  staggered: 'Staggered — the same order spread wide and loose, so one blast cannot cover the group.',
  box: 'Box — a compact square, with the fragile units in the middle of it.',
  flank: 'Flank — two wings with a gap between them, to part around what you are walking into.',
};

// v0.3.187: stance and formation are ICON buttons, as DE's command card is —
// a compact square grid with the meaning in the tooltip. The visible text label
// is gone, so each button carries an `aria-label`; the `hud-command-label` span
// stays in the DOM (visually hidden by `hudCommandPanel.css`) so the accessible
// name, the reachability suite and `textContent` readers are unchanged.
export function renderFormationButtons(
  formationOptions: UnitFormation[],
  current: UnitFormation | null,
): string {
  // DE's grid row Z X C V: Line, Box, Staggered, Flank (work 142 M2b-1).
  return inUnitCardSlotOrder(formationOptions, (formation) => `formation-${formation}`)
    .map(
      (formation) => `
          <button
            class="hud-command-button hud-command-button--stance hud-command-button--icon"
            data-command="formation-${formation}"
            data-tooltip="${FORMATION_TOOLTIPS[formation]}"
            aria-pressed="${String(formation === current)}"
            aria-label="${FORMATION_LABELS[formation]} formation"
            type="button"
          >
            ${formationGlyph(formation)}<span class="hud-command-label">${FORMATION_LABELS[formation]}</span>
          </button>
        `,
    )
    .join('');
}

export function renderStanceButtons(
  stanceOptions: UnitStance[],
  current: UnitStance | null,
): string {
  // DE's grid row A S D F (work 142 M2b-1).
  return inUnitCardSlotOrder(stanceOptions, (stance) => `stance-${stance}`)
    .map(
      (stance) => `
          <button
            class="hud-command-button hud-command-button--stance hud-command-button--icon"
            data-command="stance-${stance}"
            data-tooltip="${STANCE_TOOLTIPS[stance]}"
            aria-pressed="${String(stance === current)}"
            aria-label="${STANCE_LABELS[stance]} stance"
            type="button"
          >
            ${stanceGlyph(stance)}<span class="hud-command-label">${STANCE_LABELS[stance]}</span>
          </button>
        `,
    )
    .join('');
}
