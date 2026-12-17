import { constructionEarnedHp } from '../../game/simulation/bridge/constructionHealth';
import type { BuildingType, ProjectedEntityView } from '../../game/simulation/types';
import { buildingModel } from './modelSelection';
import type { ArtworkId } from './artwork';

export interface ConstructionStage {
  readonly key: string;
  readonly course: number;
  readonly damage?: number;
  readonly close?: never;
}

// One initial yard and nine shared cuts of the actual building. No
// geometry per tick, plot, crew or exact hit point count.
const levels = [0, 0.131, 0.225, 0.322, 0.415, 0.504, 0.588, 0.681, 0.782, 0.911];
const stages: ConstructionStage[] = levels.map((course, i) => ({ key: 'course' + i, course }));

export function constructionStage(e: ProjectedEntityView): ConstructionStage | undefined {
  if (e.isMemory || e.visualVariant !== 'construction' || e.buildProgress === undefined || e.entityType === 'farm')
    return;
  const stage = Math.min(9, Math.floor(e.buildProgress * 10));
  return stage > 0 ? stages[stage] : undefined;
}

// A site can be healthy at 15% of its finished HP. Compare with what the
// builders have earned so far. Damage never changes their course or makes
// a memory reveal a hit. A few shared cuts bound geometry as HP changes.
const thresholds = [0.97, 0.85, 0.72, 0.6, 0.48, 0.4, 0.27, 0.16, 0.075];
const wounds = [...stages, { key: 'built', course: 1 }].map(({ key, course }) =>
  thresholds.map((_, i) => ({ key: key + '-hit' + (i + 1), course, damage: i + 1 })),
);

export function buildingCondition(e: ProjectedEntityView): ConstructionStage | undefined {
  const site = constructionStage(e);
  if (e.isMemory || e.entityType === 'farm' || e.currentHp == null || !e.maxHp) return site;
  if (e.visualVariant === 'construction' && !site) return;
  const full = site ? constructionEarnedHp(e.maxHp, e.buildProgress!, 1) : e.maxHp;
  const fraction = e.currentHp / full;
  if (!(fraction < thresholds[0])) return site;
  let hit = 0;
  while (hit + 1 < thresholds.length && fraction < thresholds[hit + 1]) hit++;
  if (!site) return wounds[stages.length][hit];
  // An unfinished site has nine courses. Limit the additional variants
  // at each course to a nick, a breach and a collapsed section.
  return wounds[stages.indexOf(site)][hit < 3 ? 1 : hit < 6 ? 4 : 7];
}

export function standing(stage?: ConstructionStage): boolean {
  return !stage || (stage.course === 1 && (stage.damage ?? 0) < 3);
}

export function siteModel(e: ProjectedEntityView): ArtworkId | undefined {
  return constructionStage(e) ? buildingModel(e.entityType as BuildingType, e.architecture, e.x, e.y) : undefined;
}
