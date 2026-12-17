import type { BuildingComponent, BuildingType, UnitComponent, UnitType } from '../../types';
import type { UnitMixEntry } from '../../ai';
import { populationCodec, productionQueuesCodec } from '../bridgeStateSerialize';
import { ownerHardPopCap } from '../ownerPopCap';
import { UNIT_LINE_UPGRADES } from '../unitLineUpgrades';
import { trainableInSameLine, unitLineOf } from '../unitLines';
import type { AiPhaseDeps, AiOwnerContext } from './aiSystemTypes';

// Technology completion upgrades both existing troops and those still at
// their producer. Count the owner's queues even if the unit cannot spawn.
function beneficiaries(deps: AiPhaseDeps, { activeWorld, owner }: AiOwnerContext) {
  const units = new Set<UnitType>();
  for (const id of activeWorld.query('unit')) {
    const u = activeWorld.getComponent<UnitComponent>(id, 'unit');
    if (u?.owner === owner) units.add(u.unitType);
  }
  for (const [id, queue] of deps.accessor.get(productionQueuesCodec)) {
    if (activeWorld.getComponent<BuildingComponent>(id, 'building')?.owner !== owner) continue;
    for (const entry of queue) if (entry.kind === 'unit' && entry.unitType) units.add(entry.unitType);
  }
  return units;
}

// At the hard ceiling a House cannot free a slot. A unit line with no
// beneficiary and no place in the replacement army can wait. Use the same
// list for Market savings and for purchases. Player menus keep every option.
// While short of Imperial, the same rule keeps unused lines from
// spending the savings that training a small guard just protected.
export function researchForArmy(
  deps: AiPhaseDeps, ctx: AiOwnerContext, mix: UnitMixEntry[], shortOfImperial: boolean,
) {
  const { owner } = ctx;
  const full = ctx.currentAge === 'imperial-age' && ctx.populationBlocked
    && (deps.accessor.get(populationCodec).get(owner)?.current ?? 0) >= ownerHardPopCap(deps.accessor, owner);
  let fielded: Set<UnitType> | undefined;
  return (producer: BuildingType) => {
    const options = deps.getResearchOptions(owner, producer);
    if (deps.legacyReplay || !(full || shortOfImperial) || !options.some(tech => UNIT_LINE_UPGRADES[tech])) return options;
    const have = fielded ??= beneficiaries(deps, ctx);
    const offers = deps.getTrainOptions(owner, producer);
    const castleUnit = producer === 'castle' ? offers.find(u => u !== 'trebuchet') : undefined;
    return options.filter(tech => {
      const upgrade = UNIT_LINE_UPGRADES[tech];
      if (!upgrade || upgrade.from.some(unit => have.has(unit))) return true;
      const line = unitLineOf(upgrade.to);
      if (castleUnit && unitLineOf(castleUnit) === line) return true;
      return mix.some(choice => choice.producer === producer && unitLineOf(choice.unitType) === line
        && trainableInSameLine(choice.unitType, offers) !== undefined);
    });
  };
}
