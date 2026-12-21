import type { ProjectedEntityView, SelectionState } from '../../game/simulation/types';
import { knownProjectedEntityLists } from '../../game/simulation/projectedEntityLists';
import { worldToIso } from '../../rendering/isometricProjection';

interface Camera {
  viewX: number;
  viewY: number;
  zoom: number;
}

// Anchor the foot of the pole to the cell centre. A fixed screen size
// keeps the fork and the gold border legible at the widest zoom.
export function createRallyFlag(root: HTMLElement) {
  const flag = document.createElement('div');
  flag.dataset.rallyPoint = '';
  flag.hidden = true;
  flag.setAttribute('aria-hidden', 'true');
  flag.innerHTML = `<svg width="58" height="68" viewBox="0 0 58 68" fill="none" stroke-linejoin="round">
    <ellipse cx="18" cy="58" rx="15" ry="7" fill="var(--hud-surface-shade)" stroke="var(--hud-solid)" stroke-width="4"/>
    <ellipse cx="18" cy="58" rx="15" ry="7" stroke="var(--hud-gold)" stroke-width="2" stroke-dasharray="14 3"/>
    <path d="M18 58V7" stroke="var(--hud-solid)" stroke-width="5" stroke-linecap="round"/>
    <path d="M18 58V7" stroke="var(--hud-accent)" stroke-width="2"/>
    <path d="M19 10Q27 6 36 10T54 10L46 20L54 29Q46 33 36 29T19 29Z"
      fill="var(--hud-portrait-dark)" stroke="var(--hud-solid)" stroke-width="4"/>
    <path d="M19 10Q27 6 36 10T54 10L46 20L54 29Q46 33 36 29T19 29Z"
      fill="var(--hud-portrait-mid)" stroke="var(--hud-gold)" stroke-width="1.8"/>
    <path d="M36 11Q44 15 51 12L44 20L51 29Q45 31 36 28Z" fill="var(--hud-portrait-dark)"/>
    <path d="M28 12L33 18L28 24L23 18Z" fill="var(--hud-text)"/>
    <circle cx="18" cy="6" r="3.5" fill="var(--hud-gold)" stroke="var(--hud-solid)" stroke-width="1.7"/>
  </svg>`;
  // The map has its own letterboxed viewport. Share its origin, clipping
  // and fullscreen container instead of using the full-window HUD.
  const map = root.ownerDocument.getElementById('game-root') ?? root;
  const route = root.ownerDocument.createElement('div');
  route.dataset.rallyRoute = '';
  route.hidden = true;
  route.setAttribute('aria-hidden', 'true');
  map.append(route, flag);

  let previous = '';
  function showRoute(stops: string[]) {
    const points = stops.join(' ');
    if (route.hidden) route.hidden = false;
    if (previous === points) return;
    previous = points;
    // Only projected, rounded numbers enter the SVG. The large flag marks
    // the destination. Small numbered pins distinguish the earlier stops.
    const pins = stops.slice(0, -1).map((at, i) => `<g transform="translate(${at})">
      <circle r="11" fill="var(--hud-solid)" stroke="var(--hud-gold)" stroke-width="2"/>
      <text text-anchor="middle" y="4.5" fill="var(--hud-text)" font-size="13" font-weight="bold">${i + 1}</text>
    </g>`).join('');
    route.innerHTML = `<svg width="100%" height="100%" fill="none" stroke-linejoin="round">
      <polyline points="${points}" stroke="var(--hud-solid)" stroke-width="4" opacity=".75"/>
      <polyline points="${points}" stroke="var(--hud-gold)" stroke-width="2" stroke-dasharray="6 4"/>
      ${pins}
    </svg>`;
  }
  const update = (point: SelectionState['rallyPoint'], camera: Camera | null, entities: readonly ProjectedEntityView[]) => {
    if (!camera || !point) {
      if (!flag.hidden) flag.hidden = true;
      if (!route.hidden) route.hidden = true;
      return;
    }
    // Livestock can stand off-centre. Keep the flag at its feet while
    // it occupies this cell, then return to the recorded ground point.
    const atCell = point.resourceType && (knownProjectedEntityLists(entities)?.others ?? entities)
      .find(e => !e.isMemory && e.entityType === point.resourceType
        && Math.floor(e.x) === point.x && Math.floor(e.y) === point.y);
    const iso = worldToIso((atCell?.x ?? point.x) + .5, (atCell?.y ?? point.y) + .5);
    const x = Math.round((iso.x - camera.viewX) * camera.zoom) - 18;
    const y = Math.round((iso.y - camera.viewY) * camera.zoom) - 58;
    const at = 'translate(' + x + 'px, ' + y + 'px)';
    if (flag.style.transform !== at) flag.style.transform = at;
    if (flag.hidden) flag.hidden = false;
    if (point.via?.length) {
      const stops = point.via.map(p => {
        const v = worldToIso(p.x + .5, p.y + .5);
        return [Math.round((v.x - camera.viewX) * camera.zoom), Math.round((v.y - camera.viewY) * camera.zoom)].join(',');
      });
      showRoute([...stops, [x + 18, y + 58].join(',')]);
    } else if (!route.hidden) route.hidden = true;
  };
  return { update, destroy: () => { route.remove(); flag.remove(); } };
}
