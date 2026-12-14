import {
  bundleHotspots,
  type BundleHotspot,
  type Marker,
  type SessionMetadata,
} from 'civ-engine';

import { writeAttribute, writeText } from '../../ui/hud/hudDomWrites';
import { replaySourceCaption } from '../recording/sessionTime';
import { formatMatchTime } from '../simulation/matchTime';
import { TPS } from '../simulation/prototypeScenario';
import type { ReplayBundle, ReplayController } from './ReplayController';

export interface TimelinePanel {
  mount(host: HTMLElement): void;
  show(): void;
  hide(): void;
  toggleVisibility(): void;
  isVisible(): boolean;
  refresh(): void;
  dispose(): void;
}

export interface TimelinePanelConfig {
  readonly controller: ReplayController;
}

interface MountedElements {
  root: HTMLDivElement;
  range: HTMLInputElement;
  rail: HTMLDivElement;
  playLabel: HTMLSpanElement;
  fogLabel: HTMLSpanElement;
  tick: HTMLSpanElement;
  clock: HTMLSpanElement;
  source: HTMLSpanElement;
  pins: HTMLDivElement;
  stepBack: HTMLButtonElement;
  playToggle: HTMLButtonElement;
  stepForward: HTMLButtonElement;
  fogOwner: HTMLButtonElement;
  exit: HTMLButtonElement;
}

const CATEGORY_COLORS: Record<string, string> = {
  general: '#78aaf0',
  combat: '#e07b61',
  economy: '#d4b35f',
  pathfinding: '#7fc18a',
  ui: '#c992e8',
};

const HOTSPOT_COLORS: Record<BundleHotspot['severity'], string> = {
  low: '#78aaf0',
  medium: '#d4b35f',
  high: '#df6262',
};

export function replayTimelineUpperBound(metadata: SessionMetadata): number {
  const nominalEnd = metadata.incomplete
    ? metadata.persistedEndTick
    : metadata.endTick;
  const firstFailedTick = metadata.failedTicks
    ?.filter((tick) => tick <= nominalEnd)
    .sort((left, right) => left - right)[0];
  return firstFailedTick === undefined
    ? nominalEnd
    : Math.max(metadata.startTick, firstFailedTick - 1);
}

export function replayCanReachTick(bundle: ReplayBundle, targetTick: number): boolean {
  return targetTick <= bundle.metadata.startTick || bundle.commands.length > 0;
}

export function replayCanAdvanceFrom(bundle: ReplayBundle, currentTick: number): boolean {
  return currentTick < replayTimelineUpperBound(bundle.metadata)
    && replayCanReachTick(bundle, currentTick + 1);
}

// Only static paths from this file enter the template. All source labels,
// marker text and other recording data are assigned through DOM properties.
function icon(path: string, name = ''): string {
  return `<svg class="${name}" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;
}

export function createTimelinePanel(config: TimelinePanelConfig): TimelinePanel {
  const { controller } = config;
  let host: HTMLElement | null = null;
  let mounted: MountedElements | null = null;
  let visible = false;
  let rangeHasPendingCoalescedScrub = false;
  let renderedPinsFor: {
    readonly bundle: ReplayBundle;
    readonly startTick: number;
    readonly endTick: number;
  } | null = null;
  const teardownCallbacks: Array<() => void> = [];

  const render = (): void => {
    if (!mounted) return;
    const bundle = controller.bundle;
    const metadata = controller.bundleMetadata;
    const replayActive = controller.mode === 'replay' && bundle !== null && metadata !== null;
    const hidden = !replayActive || !visible;
    if (mounted.root.hidden !== hidden) mounted.root.hidden = hidden;
    if (!replayActive || !metadata || !bundle) {
      if (mounted.pins.childElementCount) mounted.pins.replaceChildren();
      renderedPinsFor = null;
      return;
    }
    if (!visible) {
      return;
    }

    const startTick = metadata.startTick;
    const endTick = replayTimelineUpperBound(metadata);
    const currentTick = clampTick(controller.currentTick, startTick, endTick);
    const canAdvance = replayCanAdvanceFrom(bundle, currentTick);
    const playing = controller.isPlaying();

    writeAttribute(mounted.range, 'min', String(startTick));
    writeAttribute(mounted.range, 'max', String(endTick));
    if (mounted.range.value !== String(currentTick)) mounted.range.value = String(currentTick);
    const progress = `${tickPercent(currentTick, startTick, endTick)}%`;
    if (mounted.rail.style.getPropertyValue('--elapsed') !== progress) {
      mounted.rail.style.setProperty('--elapsed', progress);
    }
    setDisabled(mounted.range, endTick <= startTick || !replayCanReachTick(bundle, endTick));
    writeText(mounted.tick, `${currentTick} / ${endTick}`);
    const clock = `${formatMatchTime(currentTick, TPS)} / ${formatMatchTime(endTick, TPS)}`;
    writeText(mounted.clock, clock);
    writeAttribute(mounted.range, 'aria-valuetext', `${clock}, tick ${currentTick} of ${endTick}`);
    const source = metadata.sourceLabel ?? metadata.sourceKind ?? 'Replay';
    if (mounted.source.title !== source) {
      writeText(mounted.source, replaySourceCaption(source));
      mounted.source.title = source;
      // The dedicated label is hidden at compact widths.
      mounted.clock.title = source;
      writeAttribute(mounted.range, 'aria-description', replaySourceCaption(source));
    }
    const action = playing ? 'Pause' : 'Play';
    writeText(mounted.playLabel, action);
    writeAttribute(mounted.playToggle, 'data-playing', String(playing));
    writeAttribute(mounted.playToggle, 'data-tooltip', `${action} replay (Space)`);
    setDisabled(mounted.playToggle, !playing && !canAdvance);
    writeAttribute(mounted.playToggle, 'aria-label', `${action} replay playback`);
    setDisabled(mounted.stepBack, currentTick <= startTick);
    setDisabled(mounted.stepForward, !canAdvance);
    writeText(mounted.fogLabel, `Fog: P${controller.fogOwner}`);
    writeAttribute(mounted.fogOwner, 'aria-label', `Cycle fog of war, viewing player ${controller.fogOwner}`);
    setDisabled(mounted.fogOwner, controller.fogOwnerCandidates().length < 2);
    if (
      renderedPinsFor?.bundle !== bundle
      || renderedPinsFor.startTick !== startTick
      || renderedPinsFor.endTick !== endTick
    ) {
      renderPins(mounted.pins, bundle, startTick, endTick, controller);
      renderedPinsFor = { bundle, startTick, endTick };
    }
  };

  const commitPendingRangeScrub = (): void => {
    if (!rangeHasPendingCoalescedScrub) return;
    rangeHasPendingCoalescedScrub = false;
    controller.commitPendingScrub();
    render();
  };

  const handleRangeInput = (): void => {
    if (!mounted) return;
    const tick = Number(mounted.range.value);
    if (!Number.isFinite(tick)) return;
    const bundle = controller.bundle;
    if (!bundle || !replayCanReachTick(bundle, tick)) return;
    rangeHasPendingCoalescedScrub = true;
    controller.scrubTo(tick, { coalesce: true });
    render();
  };

  const handlePlayToggle = (): void => {
    if (controller.isPlaying()) {
      controller.pause();
    } else if (controller.bundle && replayCanAdvanceFrom(controller.bundle, controller.currentTick)) {
      controller.play();
    }
    render();
  };

  const handleFogOwnerClick = (): void => {
    controller.cycleFogOwner();
    render();
  };

  const buildDom = (): MountedElements => {
    const root = document.createElement('div');
    root.className = 'timeline-panel';
    root.dataset.testid = 'timeline-panel';
    root.hidden = true;
    root.setAttribute('role', 'group');
    root.setAttribute('aria-label', 'Replay controls');
    root.innerHTML = `
      <div class="timeline-panel__controls">
        <button type="button" data-testid="timeline-step-back" aria-label="Step replay back one tick"
          aria-keyshortcuts="ArrowLeft" data-tooltip="Step back one tick (Left arrow)">
          ${icon('M4 4h2v12H4z M16 4v12l-9-6z')}
        </button>
        <button type="button" class="timeline-panel__play" data-testid="timeline-play-toggle"
          aria-keyshortcuts="Space"><span hidden>Play</span>${icon('M6 3.4 17 10 6 16.6z', 'play')}${
            icon('M5 4h3.5v12H5z M11.5 4H15v12h-3.5z', 'pause')}</button>
        <button type="button" data-testid="timeline-step-forward" aria-label="Step replay forward one tick"
          aria-keyshortcuts="ArrowRight" data-tooltip="Step forward one tick (Right arrow)">
          ${icon('M14 4h2v12h-2z M4 4v12l9-6z')}
        </button>
      </div>
      <span class="timeline-panel__progress">
        <span class="timeline-panel__clock" data-testid="timeline-clock"></span>
        <span class="timeline-panel__tick" data-testid="timeline-tick"></span>
      </span>
      <div class="timeline-panel__track-wrap">
        <input class="timeline-panel__range" data-testid="timeline-range" type="range" min="0" max="0"
          value="0" step="1" aria-label="Replay timeline" aria-keyshortcuts="Home End" />
        <div class="timeline-panel__pins" data-testid="timeline-pins"></div>
      </div>
      <span class="timeline-panel__source" data-testid="timeline-source" dir="auto"></span>
      <div class="timeline-panel__options">
        <button type="button" data-testid="timeline-fog-owner" aria-keyshortcuts="Alt+F"
          data-tooltip="Cycle the player’s fog of war (Alt+F)">${icon(
            'M1.5 10Q10 -3 18.5 10 10 23 1.5 10z M13 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0z',
          )}<span>Fog: P1</span></button>
        <button type="button" data-testid="timeline-exit" aria-label="Exit replay mode"
          aria-keyshortcuts="Escape" data-tooltip="Return to the match (Esc)">${
            icon('M8 3H3v14h5 M8 10h10 M14 6l4 4-4 4')}Exit</button>
      </div>
    `;
    return {
      root,
      rail: mustQuery(root, '.timeline-panel__track-wrap', HTMLDivElement),
      playLabel: mustQuery(root, '[data-testid="timeline-play-toggle"] span', HTMLSpanElement),
      fogLabel: mustQuery(root, '[data-testid="timeline-fog-owner"] span', HTMLSpanElement),
      range: mustQuery(root, '[data-testid="timeline-range"]', HTMLInputElement),
      clock: mustQuery(root, '[data-testid="timeline-clock"]', HTMLSpanElement),
      tick: mustQuery(root, '[data-testid="timeline-tick"]', HTMLSpanElement),
      source: mustQuery(root, '[data-testid="timeline-source"]', HTMLSpanElement),
      pins: mustQuery(root, '[data-testid="timeline-pins"]', HTMLDivElement),
      stepBack: mustQuery(root, '[data-testid="timeline-step-back"]', HTMLButtonElement),
      playToggle: mustQuery(root, '[data-testid="timeline-play-toggle"]', HTMLButtonElement),
      stepForward: mustQuery(root, '[data-testid="timeline-step-forward"]', HTMLButtonElement),
      fogOwner: mustQuery(root, '[data-testid="timeline-fog-owner"]', HTMLButtonElement),
      exit: mustQuery(root, '[data-testid="timeline-exit"]', HTMLButtonElement),
    };
  };

  return {
    mount(nextHost: HTMLElement): void {
      if (mounted) return;
      host = nextHost;
      mounted = buildDom();
      host.appendChild(mounted.root);
      mounted.range.addEventListener('input', handleRangeInput);
      mounted.range.addEventListener('change', commitPendingRangeScrub);
      mounted.range.addEventListener('pointerup', commitPendingRangeScrub);
      mounted.stepBack.addEventListener('click', controller.stepBackward);
      mounted.stepForward.addEventListener('click', controller.stepForward);
      mounted.playToggle.addEventListener('click', handlePlayToggle);
      mounted.fogOwner.addEventListener('click', handleFogOwnerClick);
      mounted.exit.addEventListener('click', controller.exitReplay);
      teardownCallbacks.push(controller.onModeChange((mode) => {
        visible = mode === 'replay';
        render();
      }));
      teardownCallbacks.push(controller.onTickChange(render));
      render();
    },
    show(): void {
      if (controller.mode !== 'replay') return;
      visible = true;
      render();
    },
    hide(): void {
      visible = false;
      render();
    },
    toggleVisibility(): void {
      if (controller.mode !== 'replay') return;
      visible = !visible;
      render();
    },
    isVisible(): boolean {
      return visible && controller.mode === 'replay';
    },
    refresh(): void {
      render();
    },
    dispose(): void {
      for (let index = teardownCallbacks.length - 1; index >= 0; index -= 1) {
        teardownCallbacks[index]();
      }
      teardownCallbacks.length = 0;
      if (mounted) {
        mounted.range.removeEventListener('input', handleRangeInput);
        mounted.range.removeEventListener('change', commitPendingRangeScrub);
        mounted.range.removeEventListener('pointerup', commitPendingRangeScrub);
        mounted.stepBack.removeEventListener('click', controller.stepBackward);
        mounted.stepForward.removeEventListener('click', controller.stepForward);
        mounted.playToggle.removeEventListener('click', handlePlayToggle);
        mounted.fogOwner.removeEventListener('click', handleFogOwnerClick);
        mounted.exit.removeEventListener('click', controller.exitReplay);
        mounted.root.remove();
      }
      mounted = null;
      host = null;
      visible = false;
      rangeHasPendingCoalescedScrub = false;
      renderedPinsFor = null;
    },
  };
}

function setDisabled(control: HTMLInputElement | HTMLButtonElement, disabled: boolean) {
  if (control.disabled !== disabled) control.disabled = disabled;
}

function renderPins(
  pins: HTMLDivElement,
  bundle: ReplayBundle,
  startTick: number,
  endTick: number,
  controller: ReplayController,
): void {
  pins.replaceChildren();
  for (const marker of bundle.markers) {
    pins.appendChild(createMarkerPin(marker, bundle, startTick, endTick, controller));
  }
  for (const hotspot of bundleHotspots(bundle, { includeMarkers: false })) {
    pins.appendChild(createHotspotPin(hotspot, bundle, startTick, endTick, controller));
  }
}

function createMarkerPin(
  marker: Marker,
  bundle: ReplayBundle,
  startTick: number,
  endTick: number,
  controller: ReplayController,
): HTMLButtonElement {
  const category = markerCategory(marker);
  const canReach = marker.tick >= startTick
    && marker.tick <= endTick
    && replayCanReachTick(bundle, marker.tick);
  const pin = document.createElement('button');
  pin.type = 'button';
  pin.disabled = !canReach;
  pin.className = 'timeline-panel__pin timeline-panel__pin--marker';
  pin.dataset.testid = 'timeline-marker-pin';
  pin.dataset.markerId = marker.id;
  pin.dataset.markerCategory = category;
  pin.style.left = `${tickPercent(marker.tick, startTick, endTick)}%`;
  pin.style.setProperty('--timeline-pin-color', CATEGORY_COLORS[category] ?? CATEGORY_COLORS.general);
  pin.title = `Marker ${marker.id} at tick ${marker.tick}${marker.text ? `: ${marker.text}` : ''}`;
  pin.setAttribute('aria-description', pin.title);
  pin.setAttribute('aria-label', `Jump to marker at tick ${marker.tick}`);
  if (canReach) {
    pin.addEventListener('click', () => controller.jumpToMarker(marker.id));
  }
  return pin;
}

function createHotspotPin(
  hotspot: BundleHotspot,
  bundle: ReplayBundle,
  startTick: number,
  endTick: number,
  controller: ReplayController,
): HTMLButtonElement {
  const canReach = hotspot.tick >= startTick
    && hotspot.tick <= endTick
    && replayCanReachTick(bundle, hotspot.tick);
  const pin = document.createElement('button');
  pin.type = 'button';
  pin.disabled = !canReach;
  pin.className = 'timeline-panel__pin timeline-panel__pin--hotspot';
  pin.dataset.testid = 'timeline-hotspot-pin';
  pin.dataset.hotspotKind = hotspot.kind;
  pin.dataset.hotspotSeverity = hotspot.severity;
  pin.dataset.hotspotTick = String(hotspot.tick);
  pin.style.left = `${tickPercent(hotspot.tick, startTick, endTick)}%`;
  pin.style.setProperty('--timeline-pin-color', HOTSPOT_COLORS[hotspot.severity]);
  pin.title = hotspot.message;
  pin.setAttribute('aria-description', hotspot.message);
  pin.setAttribute('aria-label', `Jump to ${hotspot.severity} hotspot at tick ${hotspot.tick}`);
  if (canReach) {
    pin.addEventListener('click', () => controller.scrubTo(hotspot.tick));
  }
  return pin;
}

function markerCategory(marker: Marker): string {
  const data = marker.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return 'general';
  const category = (data as Record<string, unknown>).category;
  if (typeof category !== 'string') return 'general';
  const normalized = category.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return normalized || 'general';
}

function tickPercent(tick: number, startTick: number, endTick: number): number {
  if (endTick <= startTick) return 0;
  const clamped = clampTick(tick, startTick, endTick);
  return ((clamped - startTick) / (endTick - startTick)) * 100;
}

function clampTick(tick: number, startTick: number, endTick: number): number {
  return Math.max(startTick, Math.min(endTick, Math.round(tick)));
}

function mustQuery<T extends HTMLElement>(
  root: ParentNode,
  selector: string,
  ctor: { new (...args: never[]): T },
): T {
  const element = root.querySelector(selector);
  if (!(element instanceof ctor)) {
    throw new Error(`TimelinePanel expected ${selector}`);
  }
  return element;
}
