// The minimap has two opaque backings. New sight often moves the fog
// without revealing any new ground, so rebuild just that wash over the
// clean terrain. Markers, alerts and the camera never enter either image.
import type { ProjectedEntityView, ProjectedFrameView } from '../../game/simulation/types';
import type { MinimapLayout } from './minimap';

const UNEXPLORED_STYLE = '#000000';
const EXPLORED_FOG_STYLE = 'rgba(10, 16, 18, 0.58)';

export function tintToCss(tint: number): string {
  return `#${tint.toString(16).padStart(6, '0')}`;
}

interface Layers {
  terrain: CanvasRenderingContext2D;
  fogged: CanvasRenderingContext2D;
  mapWidth: number;
  mapHeight: number;
  playerId: number | null;
  sight: Uint8Array;
  tiles: number[];
  fog: number[];
}

const backings = new WeakMap<HTMLCanvasElement, Layers>();

function reset(context: CanvasRenderingContext2D): void {
  context.setTransform(1, 0, 0, 1, 0, 0);
}

function project(context: CanvasRenderingContext2D, layout: MinimapLayout): void {
  context.setTransform(layout.hw, layout.hh, -layout.hw, layout.hh, layout.originX, layout.originY);
}

function backingFor(canvas: HTMLCanvasElement, frame: ProjectedFrameView): Layers | undefined {
  if (!canvas.ownerDocument || !canvas.width || !canvas.height) return;
  const { mapWidth, mapHeight } = frame;
  const old = backings.get(canvas);
  if (old && old.mapWidth === mapWidth && old.mapHeight === mapHeight
    && old.terrain.canvas.width === canvas.width && old.terrain.canvas.height === canvas.height) {
    if (!old.terrain.isContextLost?.() && !old.fogged.isContextLost?.()) return old;
    backings.delete(canvas);
    return;
  }

  function buffer() {
    const image = canvas.ownerDocument.createElement('canvas');
    image.width = canvas.width;
    image.height = canvas.height;
    const invalidate = () => backings.delete(canvas);
    image.addEventListener('contextlost', invalidate);
    image.addEventListener('contextrestored', invalidate);
    return image.getContext('2d');
  }
  const terrain = buffer();
  const fogged = buffer();
  if (!terrain || !fogged || terrain.isContextLost?.() || fogged.isContextLost?.()) return;
  const layers: Layers = {
    terrain, fogged, mapWidth, mapHeight, playerId: null,
    sight: new Uint8Array(mapWidth * mapHeight), tiles: [], fog: [],
  };
  backings.set(canvas, layers);
  return layers;
}

// Keep the exact ordered draw arguments. Inputs can change in place,
// or be replaced with equivalent lists after a seek. Never read a hidden
// tile's tint. Overlapping antialiased edges make tile order significant.
function updateTiles(
  tiles: number[], entities: readonly ProjectedEntityView[], sight: Uint8Array, width: number,
): boolean {
  let dirty = false;
  let i = 0;
  for (const entity of entities) {
    if (entity.layer !== 'terrain') continue;
    const { x, y } = entity;
    if (!sight[Math.floor(y) * width + Math.floor(x)]) continue;
    if (tiles[i] !== x || tiles[i + 1] !== y || tiles[i + 2] !== entity.tint) {
      tiles[i] = x;
      tiles[i + 1] = y;
      tiles[i + 2] = entity.tint;
      dirty = true;
    }
    i += 3;
  }
  if (tiles.length === i) return dirty;
  tiles.length = i;
  return true;
}

function updateFog(fog: number[], sight: Uint8Array): boolean {
  let dirty = false;
  let i = 0;
  for (let cell = 0; cell < sight.length; cell++) {
    if (sight[cell] !== 1) continue;
    if (fog[i] !== cell) {
      fog[i] = cell;
      dirty = true;
    }
    i++;
  }
  if (fog.length === i) return dirty;
  fog.length = i;
  return true;
}

export function drawMinimapGround(
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  frame: ProjectedFrameView,
  layout: MinimapLayout,
  entities: readonly ProjectedEntityView[],
): void {
  const layers = backingFor(canvas, frame);
  const { mapWidth, mapHeight, playerId } = frame;
  const sight = layers?.sight ?? new Uint8Array(mapWidth * mapHeight);
  const tiles = layers?.tiles ?? [];
  const fog = layers?.fog ?? [];
  sight.fill(0);
  for (const cell of frame.exploredCells) sight[cell] = 1;
  for (const cell of frame.visibleCells) if (sight[cell]) sight[cell] = 2;

  const paintTerrain = updateTiles(tiles, entities, sight, mapWidth) || layers?.playerId !== playerId;
  const paintFog = updateFog(fog, sight) || paintTerrain;
  reset(context);
  if (paintTerrain) {
    const base = layers?.terrain ?? context;
    reset(base);
    base.clearRect(0, 0, canvas.width, canvas.height);
    base.fillStyle = '#081012';
    base.fillRect(0, 0, canvas.width, canvas.height);

    // One black diamond closes seams in unexplored regions. Only the
    // opaque terrain tiles overlap to hide antialiasing between neighbours.
    project(base, layout);
    base.fillStyle = UNEXPLORED_STYLE;
    base.fillRect(0, 0, mapWidth, mapHeight);
    const overdraw = 0.03;
    for (let i = 0; i < tiles.length; i += 3) {
      base.fillStyle = tintToCss(tiles[i + 2]);
      base.fillRect(tiles[i] - overdraw, tiles[i + 1] - overdraw, 1 + overdraw * 2, 1 + overdraw * 2);
    }
    reset(base);
  }
  if (paintFog) {
    const ground = layers?.fogged ?? context;
    if (layers) {
      reset(ground);
      ground.drawImage(layers.terrain.canvas, 0, 0);
    }
    project(ground, layout);
    // At exact bounds the translucent fog never doubles up at the seams.
    ground.fillStyle = EXPLORED_FOG_STYLE;
    for (const cell of fog) {
      ground.fillRect(cell % mapWidth, Math.floor(cell / mapWidth), 1, 1);
    }
    reset(ground);
  }
  if (layers) {
    layers.playerId = playerId;
    context.drawImage(layers.fogged.canvas, 0, 0);
  }
}
