import type { PriorSessionDescriptor } from '../../game/recording/IndexedDBMirror';
import { formatMatchTime } from '../../game/simulation/matchTime';
import { TPS } from '../../game/simulation/prototypeScenario';
import { escapeHtml } from '../utils/escapeHtml';

import { localRecordingTime } from '../../game/recording/sessionTime';

/** Used in both saved-session pickers. A restored match may start well
 * after tick zero. The list only has the descriptor until the user opens it. */
export function sessionSummary(session: PriorSessionDescriptor): string {
  const { recordedAt, startTick, endTick, sessionId, markerCount, closedNormally } = session;
  const when = localRecordingTime(recordedAt);
  const span = endTick - startTick;
  const duration = Number.isSafeInteger(span) && span > 0 ? formatMatchTime(span, TPS) : '—';
  const markers = markerCount === 1 ? '1 marker' : `${markerCount} markers`;
  const details = `${recordedAt} · Ticks ${startTick}–${endTick} · ${sessionId}`;
  return `<span class="session-summary" title="${escapeHtml(details)}">
    <span class="session-summary__when">${escapeHtml(when)}</span>
    <span class="session-summary__duration">${duration}</span>
    <span class="session-summary__details">${closedNormally ? '' : '<span class="marker-list-panel__warn">Interrupted</span> · '}${escapeHtml(markers)}</span>
  </span>`;
}
