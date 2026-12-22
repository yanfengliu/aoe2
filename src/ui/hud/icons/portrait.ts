import { VILLAGER_MODELS, villagerModel } from '../../../game/content/villagerAppearance';
import { portraitColumns, portraitRows, portraitTypes } from './portraitTypes';

// Only values from the generated catalog can reach HTML, including when
// a label comes from an imported queue. Cache markup for large selections.
const percent = (i: number, length: number) => (100 * i / Math.max(1, length - 1)).toFixed(6) + '%';
const portraits = new Map<string, string>(portraitTypes.map((type, i) => {
  const worker = VILLAGER_MODELS.some(name => name === type);
  const label = worker ? 'villager' : type;
  const appearance = worker ? ` data-appearance="${type}"` : '';
  const col = percent(i % portraitColumns, portraitColumns);
  const row = percent(Math.floor(i / portraitColumns), portraitRows);
  return [type, `<span class="hud-portrait" aria-hidden="true" data-portrait="${label}"${appearance} style="background-size: var(--tile-size, ${portraitColumns * 100}% ${portraitRows * 100}%); background-position: var(--tile-position, ${col} ${row})"></span>`];
}));

export function portrait(type: string, entityId?: number): string {
  // The straw hat identifies the generic training order. As soon as a
  // worker has an identity, show that worker's actual world appearance.
  const tile = type === 'villager'
    ? (entityId === undefined ? 'farmer' : villagerModel(entityId))
    : type;
  return portraits.get(tile) ?? '';
}

/** Leave the inline symbols in place until the local sheet is available.
 * A partial offline install keeps usable commands. */
export function preparePortraits(root: HTMLElement): void {
  const ImageClass = root.ownerDocument?.defaultView?.Image;
  if (!ImageClass) return;
  const image = new ImageClass();
  const attachment = root.firstElementChild;
  image.onload = () => {
    if (root.firstElementChild === attachment) root.classList.add('hud-has-portraits');
  };
  image.src = './scenes/portraits.webp';
}
