// How the AI spends its VILLAGERS: the per-age split across food, wood, gold
// and stone, the villager count each age grows to, how many of them farm, and
// the comparison the decision loop uses to notice a split has changed.
//
// Split out of `ai.ts`, which the Feudal stone allocation pushed past its
// 500-LOC budget. These four are one role — the economy plan — and they are
// the numbers most often revisited when an AI-vs-AI run stalls, so they are
// easier to find together than scattered among unit mixes and attack groups.

import type { AgeType, EconomyResourceKind } from './types';
import { AI_SURPLUS_TRADE } from './aiMarketPlanning';
import { DE_DARK_AGE_VILLAGERS, deDarkAgeSplit } from './aiDarkAgeBoom';

// Baseline villager allocation target for a given age. FU4 rebalanced
// these toward a Dark-Age food-first opening (match canonical AoE2
// early-game), a Feudal lean on food + wood for military production,
// a Castle Age gold + stone pivot so age-up funds can actually
// accumulate, and an Imperial Age tilt toward gold for the unit mix.
// These targets were picked to reach Castle Age within roughly 5000
// ticks on the `ai-planner-fixture` (see `tests/simulation/aiPlayer.test.ts`).
// Feudal keeps at least two villagers on gold so military production
// (archer / skirmisher cost gold) doesn't stall waiting on a single
// gold villager.
// The Dark-Age knobs, named rather than buried in the switches below, because
// they are the pair that decides when the AI reaches Feudal and they can only
// be understood together. `scripts/ai-dark-age-sweep.mjs` sweeps them.
//
// The values below were left alone until work 141 replaced the split with DE's
// (further down). A 2026-08-29 attempt to tune them for a faster
// Feudal was measured, adopted, and then withdrawn, and the reason is the
// useful part: a sixteen-row sweep on `default-seed` said food weight
// dominates and 6:3 improved both owners there (9,400/12,100 against
// 10,100/12,200) — but on `aoe2-prototype`, which is DEFAULT_SEED and the map
// a player actually boots, the same row is 800 ticks WORSE (13,300 against
// 12,500). Across five seeds it helps two and hurts two. The stated mechanisms
// were seed-local too: on one seed a HIGHER cap beat 10 for both owners, and
// on another a food-heavier split was worse than 4:3 outright.
//
// So the finding is not a number, it is a shape: these knobs interact with a
// map's resource layout, and any future adoption needs a row that does not
// regress `aoe2-prototype`, ranked on the WORST owner across several seeds
// rather than the best owner on one. Two further traps found the same day —
// 6:2 (75% food) wins the ranking and starves the AI of the wood for its
// 60-wood farms, caught by `gatherDomain.test.ts`; and 7:1 starves the
// Barracks, a Feudal PREREQUISITE, so the extra food cannot be spent. Both
// were measured under the old House rule and latch; DE's 3:1, also 75% food,
// passes `gatherDomain.test.ts` under work 141's.
//
// THE SPLIT IS NOW DE'S (work 141). The 4:3 above starved the Town Center:
// with six villagers two farmed food (the third food slot went unfilled
// because the no-inversion guard below would not move a wood villager), and
// the Town Center sat idle 44-60 s a minute from 1:00 to 4:59 on the boot map
// waiting for 50 food. DE's own AI gathers 75% food and 25% wood, and no gold,
// while it has fewer than 12 villagers in the Dark Age (Promisory dawn.per
// 72-78, every level below Hardest). Under this plan's Dark Age cap of 10 it
// never has more. From 12 villagers to the Feudal click DE's split is
// dawn.per's: it picks each villager's resource one at a time (80-385) and
// writes the split from those counts (402-409). Under the usual strategy no
// gatherers.per rule sets one before the click: 11-20 and 79-87 skip the flush
// blocks, and the usual block's Dark Age rules (589-662) wait for the Feudal
// research. Work 141 M2 models it with the per-level villager counts.
// Work 144 M2: the Dark Age grows to DE's `darkvills` and splits by DE's
// `feudal-war` assignment from 12 villagers (`aiDarkAgeBoom.ts`); the weights
// below are the under-12 split.
export const DARK_AGE_TUNING = {
  villagerCap: DE_DARK_AGE_VILLAGERS,
  weights: { food: 3, wood: 1, gold: 0, stone: 0 } as Partial<Record<EconomyResourceKind, number>>,
};

/** What the split reads besides the age: the villagers held, and whether the
 *  Feudal Age is clicked or its food banked (DE's flush rule). */
export interface DarkAgeSplitInputs {
  villagers: number;
  feudalClicked: boolean;
  foodBanked: boolean;
  /** The farms, while only farms feed the seat; otherwise null (`aiDarkAgeBoom.ts`). */
  farmsOnly?: number | null;
}

export function villagerTargetsForAge(
  age: AgeType,
  dark: DarkAgeSplitInputs = { villagers: 0, feudalClicked: false, foodBanked: false },
): Partial<Record<EconomyResourceKind, number>> {
  switch (age) {
    case 'dark-age':
      return deDarkAgeSplit(dark.villagers, { ...dark, underTwelve: DARK_AGE_TUNING.weights });
    case 'feudal-age':
      // Food-dominant: the Castle age-up costs 800 food : 200 gold (4:1).
      // Grounded 2026-07-04 by replaying the default-seed corpus — the old
      // {food:5,gold:2} split mined gold the AI never spent (hoarded to ~1551)
      // while food stayed pinned at ~20-76 and it never banked the 800 food to
      // leave Feudal. Weighting food 7 : gold 1 makes food income outpace spend
      // so the age-up reserve can accumulate; gold 1 still supplies the Feudal
      // gold sink (only archers cost gold, 45 each) + the Castle's 200-gold half
      // comfortably — the old weight-2 split over-mined gold ~8x over.
      // Stone 1 (v0.3.47): the split allocated ZERO stone here, so a Feudal
      // AI's stockpile stayed at 0 for the whole age and everything Feudal
      // stone buys was unreachable. The Watch Tower is the AI's only
      // defensive building and its build path is gated on affording 125
      // stone, so that path ran every decision tick and could never fire;
      // the AI also reached Castle Age with nothing banked toward the
      // 650-stone Castle it wants immediately. At the Feudal cap of 22
      // villagers a weight of 1 in 13 puts one or two on stone, which is
      // what a Feudal build order going for a tower or a Castle does. Food
      // stays dominant — the 800-food age-up is still what Feudal is for.
      // Wood 6, raised from 4 together with the age-prerequisite wood reserve
      // (2026-08-30) — the two only work as a pair and were measured as one.
      // Alone, more wood villagers changed nothing on any seed, because the
      // spearman ate every 25 wood the moment it arrived; alone, the reserve
      // bought buildings by halving the army. Together they put the BOOT MAP
      // into the Castle Age at tick 20,500 with peak military UP (8 to 9) and
      // unit variety up from four types to six. Swept 4/5/6/7/8 against the
      // reserve across three seeds; 6 gives the earliest boot-map Castle.
      return { food: 7, wood: 6, gold: 1, stone: 1 };
    case 'castle-age':
      return { food: 4, wood: 4, gold: 3, stone: 1 };
    case 'imperial-age':
      return { food: 4, wood: 3, gold: 5, stone: 1 };
  }
}

// Total villager count the AI grows its economy to in each age (the HARD cap on
// TC villager production; the per-resource `villagerTargetsForAge` distribution
// then spreads them proportionally). The previous inline caps (Dark 6 / Feudal
// + Castle 14 / Imperial 50) starved the AI's economy: with ~14 villagers
// through Castle Age it could not fund a real army or age up efficiently and
// plateaued (found by AI-vs-AI grounding). These scale toward AoE2-realistic
// counts — still conservative (military trains first each decision tick, from
// what is left above the age-up cost and, since work 141, above the next
// villager's cost, so a higher cap grows the economy without starving the age-up
// and the soldiers asked for while a villager is due leave its food). It never
// shrinks from one age to the next (the Feudal bound equals the Castle Age's
// since work 144 M2; `aiVillagerCap.test.ts` says why). Food supply from natural
// resources bounds this in very long games until the AI builds farms (a separate
// follow-up).
export function villagerCapForAge(age: AgeType): number {
  switch (age) {
    case 'dark-age':
      return DARK_AGE_TUNING.villagerCap;
    case 'feudal-age':
      // DE's Feudal rule trains until the Castle Age is banked, with no count of
      // its own (units.per 409-415), so the Feudal bound is the Castle Age's
      // (work 144 M2, the coordinator's decision 6; it was 22).
      return 40;
    case 'castle-age':
      return 40;
    case 'imperial-age':
      return 60;
  }
}

// Priority-ordered build targets the AI should pursue. The bridge walks
// this list, finds the first one it is missing, and sends an idle
// villager to place it. Order encodes the AoE2 "Barracks rush" opening
// — Barracks goes up FIRST so the AI has a military presence before
// committing wood to drop-off camps. Rush fixtures with no resources
// nearby still lay down a Barracks and train Militia, which the
// baseline AI-rush browser test depends on. After the Barracks, gather
// drop-offs and the Feudal / Castle prerequisites go up in the usual
// order. The bridge filters by age / research gate before picking.
//
// Once the AI has advanced past Dark Age, the remaining Dark-Age drop-
// off builds (lumber / mining camp) are skipped — they aren't Feudal
// prerequisites and their absence shouldn't delay the Castle-Age gate.
// Feudal-prereq buildings (Blacksmith / Archery Range / Stable / Market)
// are always a priority for age-up gating.
// Keep this floor even when the next age is already funded.
export const MINIMUM_FARMS = 2;

/**
 * How many farms an AI of this age should be keeping, given its villager count.
 *
 * Berries, sheep, and boar are FINITE. Without farms the AI's food income falls
 * to zero the moment its opening patch is eaten, and it can then never afford
 * the 800 food for Castle Age — which is exactly where every observed match
 * stalled: Feudal Age, food 14, forever, with a Barracks it could not use.
 *
 * Roughly a third of the villager force on farms is the AoE2 shape, floored so
 * that a small early economy still puts two down and capped so the AI does not
 * spend its whole wood income on soil. The Dark Age's farms are DE's own rule
 * (`aiDarkAgeBoom.ts`).
 *
 * DE's own count (`maxfarms`, Promisory init.per 1660-1671: the villagers the
 * split puts on food, less those natural food employs) was measured here in work
 * 144 M2 and NOT adopted: without DE's farm-build conditions beside it, it asked
 * for up to 18 farms at 60 wood each, and the castle configuration lost Ages
 * under it (fortress's owner 1 reached the Castle Age on 0 of 5 seeds, against
 * 4 of 5). Plan 106's farm card takes the count and the conditions together.
 */
export function targetFarmCount(age: AgeType, villagerCount: number): number {
  if (age === 'dark-age') return 0;
  return Math.max(MINIMUM_FARMS, Math.min(8, Math.floor(villagerCount / 3)));
}

// Shallow-equal check used by the bridge when deciding whether to
// rewrite the stored villagerTargets entry on this tick. Avoids an
// otherwise-constant re-allocation churn during long simulations.
export function villagerTargetsEqual(
  a: Partial<Record<EconomyResourceKind, number>>,
  b: Partial<Record<EconomyResourceKind, number>>,
): boolean {
  const kinds: EconomyResourceKind[] = ['food', 'wood', 'gold', 'stone'];
  for (const kind of kinds) {
    if ((a[kind] ?? 0) !== (b[kind] ?? 0)) {
      return false;
    }
  }
  return true;
}

// With the building plan funded, give the rest of the Castle Age food
// allocation a field. Keep working wood, count unfinished farms and let
// the crew catch up before a fourth empty field (Promisory buildings.per).
export function needsMoreCastleFarms(
  work: { villagers: number; farmsPlaced: number; idleFarms: number; naturalFoodGatherers: number; hasWoodDropSite: boolean },
  wood: number,
  price: number,
): boolean {
  return work.hasWoodDropSite && work.idleFarms < 3
    && work.farmsPlaced + work.naturalFoodGatherers < Math.floor(work.villagers / 3)
    && wood >= AI_SURPLUS_TRADE.keep + price;
}
