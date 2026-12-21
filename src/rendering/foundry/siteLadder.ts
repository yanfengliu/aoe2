import type { ProjectedEntityView } from '../../game/simulation/types';
import { projectVoxelPointToIso } from '../voxel/aoeVoxelGeometry';
import { buildingScale, wallPiece } from './buildingScale';
import { constructionStage, siteModel } from './constructionStage';

const firstLadder = 0.346;

export function frontDeck(width: number, height: number, course: number) {
  const deck = Math.min(height * 0.73, height - 0.257, Math.max(0.26, height * course - 0.15));
  const reach = width / 2;
  return { deck, reach, near: reach - (deck < firstLadder ? 0.077 : 0.192), start: -reach * 0.836 };
}

export function siteLadder(start: number, deck: number) {
  if (deck < firstLadder) return;
  return {
    foot: start + 0.197, rail: 0.092, top: deck + 0.093,
    lean: (y: number) => 0.155 - (0.116 * y) / deck,
  };
}

// A single pole cannot hide a body. A ladder can. Test the strip between
// its two rails and let the scene depth restrict the tint to actual wood.
export function ladderCover(e: ProjectedEntityView, ground: number) {
  const stage = constructionStage(e);
  if (!stage) return;
  const key = siteModel(e);
  if (!key || wallPiece(key)) return;
  const width = e.footprintWidth;
  const { height } = buildingScale(key, width, width);
  const { deck, near, start } = frontDeck(width, height, stage.course);
  const ladder = siteLadder(start, deck);
  if (!ladder) return;
  const { foot, top, rail, lean } = ladder;
  // The model is built at its nominal height, then scaled for this style.
  const rise = buildingScale(key, width, e.footprintHeight, e.architecture).height / height;
  const end = (x: number, y: number) => projectVoxelPointToIso({
    x: e.x + width / 2 + foot + x, y: ground + y * rise, z: e.y + e.footprintHeight / 2 + near + lean(y),
  });
  return [end(-rail, 0), end(rail, 0), end(rail, top), end(-rail, top)];
}
