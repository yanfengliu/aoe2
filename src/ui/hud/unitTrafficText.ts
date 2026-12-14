import type { SelectionState, SimulationDebugSnapshot } from '../../game/simulation/types';
import { formatEntityName } from './displayNames/entityNames';

import { writeData, writeText } from './hudDomWrites';

type Mode = 'pathing' | 'coarse-vs-fine';

/** No world lookup here. A masked cell or destination stays masked even
 * though the headless debugger also supplies unfiltered command records. */
export function writeUnitTraffic(
  overlay: HTMLElement,
  mode: Mode,
  snapshot: SimulationDebugSnapshot,
  selection: SelectionState,
): void {
  const pathing = mode === 'pathing';
  const lines = [`Debug: ${mode} (F2)`];
  const unit = snapshot.unitTraffic;
  const point = unit && snapshot.coarseVsFine.find(p => p.id === unit.id);
  if (!unit || !point) {
    lines.push(pathing ? `Active commands: ${snapshot.unitPaths.length}` : `Units tracked: ${snapshot.coarseVsFine.length}`,
      'Select one of your visible units.');
    return writeText(overlay, lines.join('\n'));
  }

  const name = formatEntityName(unit.unitType);
  lines.push(`${name} #${unit.id}   Tick ${snapshot.tick}`);
  const { coarseX: x, coarseY: y, fineX, fineY } = point;
  if (!pathing) {
    const pair = (u: number, v: number) => `${u.toFixed(2)}, ${v.toFixed(2)}`;
    lines.push(`Cell      ${x}, ${y}`, `Position  ${pair(fineX, fineY)}`, `Offset    ${pair(fineX - x, fineY - y)}`);
    return writeText(overlay, lines.join('\n'));
  }
  const command = snapshot.unitPaths.find(p => p.id === unit.id);
  const verb = selection.selectedCount === 1 ? selection.activity?.verb : undefined;
  const task = verb ?? command?.commandType ?? 'no order';
  const target = unit.target ? ` → ${unit.target.x},${unit.target.y}` : '';
  const here = unit.cells[4]?.others ?? 0;
  lines.push(`Cell ${x},${y}   ${task}${target}`);
  if (unit.attemptTicks !== null) {
    const ticks = unit.attemptTicks;
    lines.push(`Move attempts here   ${ticks} tick${ticks === 1 ? '' : 's'}`);
  }
  if (here) lines.push(`Sharing cell with ${here} more`);
  // Keep the nine nodes while the sample changes. Switching modes and
  // clearing selection replace this subtree with ordinary overlay text.
  let panel = overlay.querySelector<HTMLElement>('.traffic-map');
  if (!panel) {
    panel = document.createElement('div');
    panel.className = 'traffic-map';
    const legend = document.createElement('div');
    legend.className = 'traffic-legend';
    legend.textContent = '● Here    × Blocked\n· Open    ? Unseen\nNumbers count units\nx →   y ↓  on the map';
    const grid = document.createElement('div');
    grid.className = 'traffic-grid';
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'Adjacent map cells');
    for (let i = 0; i < 9; i++) grid.append(document.createElement('span'));
    panel.append(grid, legend);
    overlay.replaceChildren(document.createElement('div'), panel);
  }
  writeText(overlay.firstElementChild!, lines.join('\n'));
  const squares = panel.firstElementChild!.children;
  unit.cells.forEach((cell, i) => {
    const square = squares[i] as HTMLElement;
    const kind = !cell ? 'unseen' : i === 4 ? 'here' : !cell.passable ? 'blocked' : cell.others ? 'units' : 'open';
    const marks = { here: '●', blocked: '×', open: '·', unseen: '?', units: String(cell?.others) };
    writeData(square, 'cell', kind);
    writeText(square, marks[kind]);
  });
}
