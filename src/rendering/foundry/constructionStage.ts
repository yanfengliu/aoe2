import type { BuildingType, ProjectedEntityView } from '../../game/simulation/types';
import { buildingModel } from './modelSelection';
import type { ArtworkId } from './artwork';

export interface ConstructionStage {
  readonly key: string;
  readonly course: number;
  readonly close?: never;
}

// One initial yard and nine shared cuts of the actual building. No
// geometry per tick, plot, crew or exact hit point count.
const levels = [0, 0.131, 0.225, 0.322, 0.415, 0.504, 0.588, 0.681, 0.782, 0.911];
const stages = levels.map((course, i) => ({ key: 'course' + i, course }));

export function constructionStage(e: ProjectedEntityView): ConstructionStage | undefined {
  if (e.isMemory || e.visualVariant !== 'construction' || e.buildProgress === undefined || e.entityType === 'farm')
    return;
  const stage = Math.min(9, Math.floor(e.buildProgress * 10));
  return stage > 0 ? stages[stage] : undefined;
}

export function siteModel(e: ProjectedEntityView): ArtworkId | undefined {
  return constructionStage(e) ? buildingModel(e.entityType as BuildingType, e.architecture, e.x, e.y) : undefined;
}
