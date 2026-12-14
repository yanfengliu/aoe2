// Slice 5 (replay-load-and-e2e v0.1.12): unifies the three replay-load
// sources (current live session, IDB prior session, file import) under
// one HUD-mounted modal. Uses a native <dialog> element with showModal()
// so the browser provides focus trap, Escape dismissal, and backdrop
// for free.
//
// The dialog default-selects the source most likely to be useful given
// the current state: live session if the recorder has a payload, else
// prior session if any persisted, else file import.

import type { ReplayBundle, ReplayController } from '../../game/replay/ReplayController';
import type { RecordingService } from '../../game/recording/RecordingService';
import type { PriorSessionDescriptor } from '../../game/recording/IndexedDBMirror';
import { SchemaMismatchError } from '../../game/recording/IndexedDBMirrorErrors';
import { canOpenRecordedSession, loadCurrentSessionAsReplay } from '../../game/replay/loadCurrentSession';
import { loadPriorSessionAsReplay } from '../../game/replay/loadPriorSession';
import { readSessionBundleFile, type ParseSessionBundleResult } from '../../game/replay/parseSessionBundleFile';
import { parseScoreLimit, recordedTimer } from '../../game/replay/replayScoreTimer';
import { formatTickLimit } from '../../game/simulation/matchTime';
import { TPS } from '../../game/simulation/prototypeScenario';
import { sessionSummary } from './sessionSummary';
import { escapeHtml } from '../utils/escapeHtml';

export type ReplayLoadSource = 'live' | 'prior' | 'file';

export interface ReplayLoadDialogConfig {
  readonly host: HTMLElement;
  readonly replayController: Pick<ReplayController, 'enterReplay' | 'mode'>;
  readonly recording: Pick<
    RecordingService,
    'bundle' | 'listPriorSessions' | 'loadPriorSessionBundle'
  >;
  readonly toast: { showToast(text: string): void };
}

export interface ReplayLoadDialogHandle {
  open(): Promise<void>;
  close(): void;
  isOpen(): boolean;
  dispose(): void;
}

const TEMPLATE = `
  <div class="replay-load-dialog" data-testid="replay-load-dialog">
    <h2 class="replay-load-dialog__title">Open replay</h2>
    <div class="replay-load-dialog__tabs" role="tablist" aria-label="Recording source">
      <button type="button" data-testid="replay-load-tab-live" data-source="live" role="tab">Live session</button>
      <button type="button" data-testid="replay-load-tab-prior" data-source="prior" role="tab">Prior session</button>
      <button type="button" data-testid="replay-load-tab-file" data-source="file" role="tab">From file</button>
    </div>
    <div class="replay-load-dialog__panels">
      <div class="replay-load-dialog__panel" role="tabpanel" data-source="live" data-testid="replay-load-panel-live">
        <p class="replay-load-dialog__hint" data-testid="replay-load-live-hint">Replay the in-progress live session.</p>
        <button type="button" class="replay-load-dialog__primary" data-testid="replay-load-live-confirm">Start replay</button>
      </div>
      <div class="replay-load-dialog__panel" role="tabpanel" data-source="prior" data-testid="replay-load-panel-prior" hidden>
        <p class="replay-load-dialog__hint" data-testid="replay-load-prior-hint">Choose a saved session. Older matches can play out differently after a game update.</p>
        <div class="replay-load-dialog__prior-list" data-testid="replay-load-prior-list"></div>
      </div>
      <div class="replay-load-dialog__panel" role="tabpanel" data-source="file" data-testid="replay-load-panel-file" hidden>
        <p class="replay-load-dialog__hint" data-testid="replay-load-file-hint">Open an exported .json recording. Older matches can play out differently after a game update.</p>
        <input type="file" aria-label="Choose a recording" accept="application/json,.json" data-testid="replay-load-file-input" />
        <form class="replay-load-dialog__timer" data-testid="replay-score-timer" hidden>
          <strong></strong>
          <button type="button" class="replay-load-dialog__cancel">Change file</button>
          <p class="replay-load-dialog__hint" id="replay-limit-hint">Enter the original time limit for this playtest. The recording doesn’t include it.</p>
          <label for="replay-limit">Time limit in ticks</label>
          <span>
            <input id="replay-limit" type="text" inputmode="numeric" autocomplete="off" aria-describedby="replay-limit-hint" required />
            <output for="replay-limit"></output>
          </span>
          <button type="submit" class="replay-load-dialog__primary" disabled>Start replay</button>
        </form>
      </div>
    </div>
    <div class="replay-load-dialog__footer">
      <button type="button" class="replay-load-dialog__cancel" data-testid="replay-load-cancel">Cancel</button>
    </div>
  </div>
`;

export function createReplayLoadDialog(config: ReplayLoadDialogConfig): ReplayLoadDialogHandle {
  const { host, replayController, recording, toast } = config;

  const dialogEl = document.createElement('dialog');
  dialogEl.className = 'replay-load-dialog__root';
  dialogEl.dataset.testid = 'replay-load-dialog-root';
  dialogEl.setAttribute('aria-label', 'Open replay');
  dialogEl.innerHTML = TEMPLATE;
  host.appendChild(dialogEl);

  const tabButtons = Array.from(
    dialogEl.querySelectorAll<HTMLButtonElement>('[role="tab"][data-source]'),
  );
  const panels = Array.from(
    dialogEl.querySelectorAll<HTMLElement>('.replay-load-dialog__panel[data-source]'),
  );
  for (const tab of tabButtons) {
    const panel = panels.find(el => el.dataset.source === tab.dataset.source)!;
    tab.id = tab.dataset.testid!;
    panel.id = panel.dataset.testid!;
    tab.setAttribute('aria-controls', panel.id);
    panel.setAttribute('aria-labelledby', tab.id);
  }
  const liveConfirmBtn = dialogEl.querySelector<HTMLButtonElement>('[data-testid="replay-load-live-confirm"]')!;
  const liveHintEl = dialogEl.querySelector<HTMLElement>('[data-testid="replay-load-live-hint"]')!;
  const priorListEl = dialogEl.querySelector<HTMLElement>('[data-testid="replay-load-prior-list"]')!;
  const fileInput = dialogEl.querySelector<HTMLInputElement>('[data-testid="replay-load-file-input"]')!;
  const cancelBtn = dialogEl.querySelector<HTMLButtonElement>('[data-testid="replay-load-cancel"]')!;

  let priorSessionsCache: readonly PriorSessionDescriptor[] | null = null;
  let liveBundleHasPayloads = false;
  // A new selection, tab switch or dismissal invalidates outstanding work
  // immediately. Native close events can arrive after the dialog reopens.
  let generation = 0;
  const fileHint = dialogEl.querySelector<HTMLElement>('[data-testid="replay-load-file-hint"]')!;
  const timer = dialogEl.querySelector<HTMLFormElement>('[data-testid="replay-score-timer"]')!;
  const fileName = timer.querySelector('strong')!;
  const limit = timer.querySelector('input')!;
  const duration = timer.querySelector('output')!;
  const start = timer.querySelector<HTMLButtonElement>('button[type=submit]')!;
  let timedFile: ReplayBundle | undefined;

  function invalidateSelection(): number {
    // Do not retain a decoded recording, which can be hundreds of MB.
    generation += 1;
    timedFile = undefined;
    timer.hidden = true;
    fileName.textContent = '';
    limit.value = duration.value = '';
    start.disabled = true;
    fileHint.hidden = fileInput.hidden = false;
    return generation;
  }

  dialogEl.addEventListener('cancel', () => { invalidateSelection(); });
  dialogEl.addEventListener('close', () => {
    if (!dialogEl.open) invalidateSelection();
  });

  const setActiveSource = (source: ReplayLoadSource): void => {
    for (const tab of tabButtons) {
      const active = tab.dataset.source === source;
      tab.dataset.active = String(active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    }
    for (const panel of panels) {
      panel.hidden = panel.dataset.source !== source;
    }
  };

  const renderPriorList = (): void => {
    if (priorSessionsCache === null) {
      priorListEl.innerHTML = '<div class="replay-load-dialog__empty" role="status">Loading saved replays…</div>';
      return;
    }
    if (priorSessionsCache.length === 0) {
      priorListEl.innerHTML =
        '<div class="replay-load-dialog__empty" data-testid="replay-load-prior-empty">No saved replays yet.</div>';
      return;
    }
    priorListEl.innerHTML = priorSessionsCache
      .map((s) => `
        <button type="button" class="replay-load-dialog__prior-row" data-testid="replay-load-prior-row" data-session-id="${escapeHtml(s.sessionId)}">
          ${sessionSummary(s)}
        </button>
      `)
      .join('');
  };

  const loadPriorList = async (): Promise<void> => {
    const myGen = generation;
    let fetched: readonly PriorSessionDescriptor[];
    try {
      fetched = await recording.listPriorSessions();
    } catch (err) {
      if (myGen !== generation || !dialogEl.open) return;
      toast.showToast(`Could not list prior sessions: ${err instanceof Error ? err.message : String(err)}`);
      fetched = [];
    }
    if (myGen !== generation || !dialogEl.open) return;
    priorSessionsCache = fetched;
    renderPriorList();
  };

  const refreshLiveAvailability = (): void => {
    const bundle = recording.bundle();
    liveBundleHasPayloads = bundle != null && canOpenRecordedSession(bundle);
    liveConfirmBtn.disabled = !liveBundleHasPayloads;
    liveHintEl.textContent = liveBundleHasPayloads
      ? 'Replay the in-progress live session.'
      : 'Live session has no recorded commands yet — start a match before replaying.';
  };

  const handleLiveConfirm = (): void => {
    invalidateSelection();
    const result = loadCurrentSessionAsReplay({ replayController, recording });
    if (result.status === 'no-bundle') {
      toast.showToast('No live recording yet — start a match before replaying.');
      return;
    }
    if (result.status === 'no-payloads') {
      toast.showToast('Live session has no replay payloads yet.');
      return;
    }
    if (result.status === 'error') {
      toast.showToast(`Replay failed: ${result.error?.message ?? 'unknown error'}`);
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-use-before-define -- pre-existing; see defect register 2026-08-31
    api.close();
  };

  const handlePriorRowClick = async (e: Event): Promise<void> => {
    if (!(e.target instanceof HTMLElement)) return;
    const row = e.target.closest<HTMLElement>('[data-testid="replay-load-prior-row"]');
    if (!row) return;
    const sessionId = row.dataset.sessionId;
    if (!sessionId) return;
    const myGen = invalidateSelection();
    try {
      const result = await loadPriorSessionAsReplay(
        { replayController, recording },
        sessionId,
        { isCancelled: () => myGen !== generation || !dialogEl.open || replayController.mode === 'replay' },
      );
      if (myGen !== generation || result.status === 'cancelled') return;
      if (result.status === 'no-payloads') {
        toast.showToast('Replay failed: session has no recorded commands; nothing to replay forward');
        return;
      }
      if (result.status === 'error') {
        toast.showToast(`Replay failed: ${result.error?.message ?? 'unknown error'}`);
        return;
      }
      // eslint-disable-next-line @typescript-eslint/no-use-before-define -- pre-existing; see defect register 2026-08-31
      api.close();
    } catch (err) {
      // Bail silently if the user dismissed the dialog mid-await; the
      // SchemaMismatchError / generic error toasts only make sense for
      // the still-open dialog.
      if (myGen !== generation) return;
      if (err instanceof SchemaMismatchError) {
        toast.showToast(`schema mismatch: stored=${err.storedVersion}, current=${err.expectedVersion}`);
      } else {
        toast.showToast(`Replay failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  };

  const enterFile = (bundle: ReplayBundle, gameLength?: number): void => {
    try {
      if (gameLength === undefined) replayController.enterReplay(bundle);
      else replayController.enterReplay(bundle, bundle.metadata.startTick, { gameLength });
      // eslint-disable-next-line @typescript-eslint/no-use-before-define -- event wiring precedes the returned handle
      api.close();
    } catch (err) {
      toast.showToast(`Replay failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  timer.querySelector('button[type=button]')!.addEventListener('click', () => fileInput.click());
  function previewLimit(): void {
    const ticks = parseScoreLimit(limit.value);
    start.disabled = ticks === undefined;
    duration.value = ticks !== undefined ? formatTickLimit(ticks, TPS)
      : limit.value ? 'Use whole ticks above zero' : '';
  }
  limit.addEventListener('input', previewLimit);
  timer.addEventListener('submit', event => {
    event.preventDefault();
    const ticks = parseScoreLimit(limit.value);
    if (!timedFile || ticks === undefined || !dialogEl.open || replayController.mode === 'replay') return;
    enterFile(timedFile, ticks);
  });

  const handleFileChange = async (): Promise<void> => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    const myGen = invalidateSelection();
    const isCancelled = () => myGen !== generation || !dialogEl.open || replayController.mode === 'replay';
    let result: ParseSessionBundleResult | null;
    try {
      result = await readSessionBundleFile(file, isCancelled);
    } catch (err) {
      if (isCancelled()) return;
      toast.showToast(`Could not read file: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
    if (!result || isCancelled()) return;
    if (!result.ok) {
      toast.showToast(`Invalid bundle file: ${result.reason}`);
      return;
    }
    try {
      const bundle = result.bundle as unknown as ReplayBundle;
      const clock = recordedTimer(bundle);
      if (!clock) return enterFile(bundle);
      timedFile = bundle;
      limit.value = String(clock.defaultTicks ?? '');
      previewLimit();
      fileName.textContent = file.name;
      fileHint.hidden = fileInput.hidden = true;
      timer.hidden = false;
      limit.focus();
      limit.select();
    } catch (err) {
      toast.showToast(`Replay failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleTabClick = async (e: Event): Promise<void> => {
    if (!(e.target instanceof HTMLElement)) return;
    // Use closest() so a future child element inside a tab button (icon,
    // label span, etc.) doesn't break the source lookup.
    const tabEl = e.target.closest<HTMLElement>('[data-source]');
    if (!tabEl) return;
    const source = tabEl.dataset.source as ReplayLoadSource | undefined;
    if (!source) return;
    const changed = tabEl.dataset.active !== 'true';
    if (changed) invalidateSelection();
    setActiveSource(source);
    if (source === 'live') {
      // Re-read bundle availability whenever the user switches TO the
      // live tab so the disabled state + hint text reflect any payloads
      // that have arrived since the dialog opened.
      refreshLiveAvailability();
    }
    if (changed && source === 'prior' && priorSessionsCache === null) await loadPriorList();
  };

  const handleDialogKey = (event: KeyboardEvent): void => {
    if (!dialogEl.open) return;
    // Keep the document's game shortcuts out. Native activation, focus
    // traversal and Escape dismissal still need their browser defaults.
    event.stopPropagation();
    const index = tabButtons.findIndex(tab => tab === event.target);
    if (index < 0) return;
    const count = tabButtons.length;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? count - 1
      : event.key === 'ArrowRight' ? (index + 1) % count
        : event.key === 'ArrowLeft' ? (index + count - 1) % count : -1;
    if (next < 0) return;
    event.preventDefault();
    tabButtons[next].focus();
    tabButtons[next].click();
  };
  dialogEl.addEventListener('keydown', handleDialogKey);
  // eslint-disable-next-line @typescript-eslint/no-use-before-define -- calls the dialog handle after initialization
  const handleCancel = (): void => api.close();

  for (const tab of tabButtons) tab.addEventListener('click', handleTabClick);
  liveConfirmBtn.addEventListener('click', handleLiveConfirm);
  priorListEl.addEventListener('click', handlePriorRowClick);
  fileInput.addEventListener('change', handleFileChange);
  cancelBtn.addEventListener('click', handleCancel);

  const api: ReplayLoadDialogHandle = {
    async open(): Promise<void> {
      if (replayController.mode === 'replay' || dialogEl.open) return;
      invalidateSelection();
      // The recorder can change between visits. Remove every old button
      // before the prior tab is reachable, even when Live opens first.
      priorSessionsCache = null;
      renderPriorList();
      refreshLiveAvailability();
      const initial: ReplayLoadSource = liveBundleHasPayloads ? 'live' : 'prior';
      setActiveSource(initial);
      // Show before awaiting storage so the picker owns focus immediately.
      // The open flag also guards repeated opens while the list is loading.
      if (typeof dialogEl.showModal === 'function') {
        dialogEl.showModal();
      } else {
        dialogEl.setAttribute('open', '');
      }
      tabButtons.find(tab => tab.tabIndex === 0)?.focus();
      if (initial === 'prior') await loadPriorList();
    },
    close(): void {
      invalidateSelection();
      if (typeof dialogEl.close === 'function') {
        dialogEl.close();
      } else {
        dialogEl.removeAttribute('open');
      }
    },
    isOpen(): boolean {
      return dialogEl.open;
    },
    dispose(): void {
      // Bump generation so any in-flight async handlers (prior-row IDB
      // fetch, file-read, tab-click listPriorSessions) see a stale
      // capture and bail before reaching `enterReplay` or DOM writes
      // on the now-detached dialog.
      invalidateSelection();
      dialogEl.removeEventListener('keydown', handleDialogKey);
      for (const tab of tabButtons) tab.removeEventListener('click', handleTabClick);
      liveConfirmBtn.removeEventListener('click', handleLiveConfirm);
      priorListEl.removeEventListener('click', handlePriorRowClick);
      fileInput.removeEventListener('change', handleFileChange);
      cancelBtn.removeEventListener('click', handleCancel);
      try { host.removeChild(dialogEl); } catch { /* best-effort */ }
    },
  };
  return api;
}
