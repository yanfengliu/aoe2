import { buildingAppearance } from '../../../game/content/buildingAppearance';
import { MAX_PLAYERS } from '../../../game/simulation/playerColors';
import type { BuildingType, ProjectedEntityView } from '../../../game/simulation/types';
import { facadeColumns, facadeRows, facadeTypes } from './facadeTypes';

const rows = facadeRows * MAX_PLAYERS;
const percent = (index: number, count: number) => (100 * index / (count - 1)).toFixed(6) + '%';
const tiles = new Map<string, number>(facadeTypes.map((name, i) => [name, i]));

export function createBuildingPainter(host: HTMLElement) {
  const painted = new WeakMap<HTMLElement, { face: HTMLElement; name: string; owner: number }>();
  let requested = false;

  // A building with a regional model is the only reason to load this atlas.
  // Its base portrait stays visible while loading or on a missing file.
  function requestSheet(): void {
    const ImageClass = host.ownerDocument.defaultView?.Image;
    if (requested || !ImageClass) return;
    requested = true;
    const image = new ImageClass();
    image.onload = () => host.classList.add('hud-has-facades');
    image.src = './scenes/facades.webp';
  }

  return (node: HTMLElement, entity?: ProjectedEntityView): void => {
    const previous = painted.get(node);
    const name = entity?.kind === 'building' && !entity.isMemory
      ? buildingAppearance(entity.entityType as BuildingType, entity.architecture, entity.x, entity.y)
      : undefined;
    const tile = name && tiles.get(name);
    if (tile === undefined || !name) {
      if (previous) {
        delete previous.face.dataset.facade;
        previous.face.style.removeProperty('--facade-position');
        previous.face.style.removeProperty('--facade-size');
        painted.delete(node);
      }
      return;
    }

    const owner = entity?.owner ?? 1;
    if (previous?.name === name && previous.owner === owner) return;
    const face = node.querySelector<HTMLElement>('[data-portrait]');
    if (!face) return;
    requestSheet();
    const x = percent(tile % facadeColumns, facadeColumns);
    const row = Math.floor(tile / facadeColumns);
    const base = x + ' ' + percent(row, rows);
    const paint = x + ' ' + percent(row + (owner - 1) * facadeRows, rows);
    face.dataset.facade = name;
    face.style.setProperty('--facade-position', owner > 1 ? paint + ', ' + base : base);
    face.style.setProperty('--facade-size', facadeColumns * 100 + '% ' + rows * 100 + '%');
    painted.set(node, { face, name, owner });
  };
}
