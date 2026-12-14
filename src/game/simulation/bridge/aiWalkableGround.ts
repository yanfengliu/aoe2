import type { Position } from 'civ-engine';

/** Four-way movement on the current ground. Call only when a candidate
 *  needs a route. Each cell asks the live passability predicate at most
 *  once, including blocked cells reached from several directions. */
export function reachableGroundFrom(
  start: Position | readonly Position[],
  grid: { width: number; height: number },
  isOpen: (x: number, y: number) => boolean,
): (x: number, y: number) => boolean {
  const { width, height } = grid;
  const inBounds = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height;

  const cells = new Uint8Array(width * height);
  const queue = new Int32Array(cells.length);
  let tail = 0;
  const visit = (x: number, y: number): void => {
    const index = y * width + x;
    if (cells[index] !== 0) return;
    if (!isOpen(x, y)) {
      cells[index] = 2; // blocked
      return;
    }
    cells[index] = 1; // reached
    queue[tail++] = index;
  };

  // Any open side of a target building is a valid destination.
  for (const { x, y } of 'x' in start ? [start] : start) {
    if (inBounds(x, y)) visit(x, y);
  }
  for (let head = 0; head < tail; head++) {
    const index = queue[head];
    const x = index % width;
    const y = (index - x) / width;
    if (x > 0) visit(x - 1, y);
    if (x + 1 < width) visit(x + 1, y);
    if (y > 0) visit(x, y - 1);
    if (y + 1 < height) visit(x, y + 1);
  }
  return (x, y) => inBounds(x, y) && cells[y * width + x] === 1;
}
