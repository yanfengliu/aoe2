import type { HudState, MatchState } from '../../game/simulation/types';
import { escapeHtml } from '../utils/escapeHtml';
import {
  formatOutcomeHeadline,
  formatPlayerLabel,
  formatWinConditionLabel,
  isFinished,
  resolveMatchWinner,
  resultSummary,
} from './matchOutcomeText';
import { createMatchResultOverlay, type MatchResultOverlay } from './matchResultOverlay';

// The post-game footer card: the RECORD of how the match ended, which stays in
// the corner after the result overlay (`matchResultOverlay`) is dismissed.
//
// Until 2026-09-06 it was the only thing a finished match produced, and it
// built its label out of `winCondition` alone — so a player who had just lost
// by conquest read "Conquest Victory". The outcome is now the first thing it
// renders and every label below it is derived with the outcome in hand
// (`matchOutcomeText`), so a win and a loss cannot print the same string.

// Slice 8: render the post-game summary markup. Preserves the
// `[data-hud="match-summary-text"]` / `-win-condition` / `-score` selectors
// so browser tests keep finding the status row via the leading text node.
export function renderMatchSummary(matchState: MatchState, humanPlayerId: number): string {
  const { outcome } = matchState;
  if (!isFinished(outcome)) {
    return '';
  }
  const label = formatWinConditionLabel(matchState.winCondition, outcome);
  const title = label
    ? `<span data-hud="match-summary-win-condition">${escapeHtml(label)}</span>`
    : escapeHtml(formatOutcomeHeadline(outcome));
  const parts = [
    `<div data-hud="match-summary-outcome" data-match-outcome="${outcome}">${title}</div>`,
    `<div data-hud="match-summary-text">${escapeHtml(resultSummary(matchState))}</div>`,
  ];
  const winner = resolveMatchWinner(matchState, humanPlayerId);
  if (winner) {
    parts.push(`<div data-hud="match-summary-winner">${escapeHtml(winner.line)}</div>`);
  }
  if (matchState.scores) {
    const rows = Object.entries(matchState.scores)
      .sort(([leftOwner], [rightOwner]) => Number(leftOwner) - Number(rightOwner))
      .map(([owner, score]) => {
        const id = Number(owner);
        const won = winner?.owners.includes(id) ? ' data-match-result-winner="true"' : '';
        return `<div data-hud="match-summary-score"${won}>`
          + `${escapeHtml(formatPlayerLabel(id, humanPlayerId))} <span>${escapeHtml(String(score))}</span></div>`;
      })
      .join('');
    if (rows) parts.push(`<div class="hud-footer__scores">${rows}</div>`);
  }
  return parts.join('');
}

export interface PostGameSummaryHandle {
  update(hudState: HudState, replay?: boolean): void;
  isOpen(): boolean;
  dismiss(): void;
  destroy(): void;
}

// Slice 8: the summary host. Hides itself while the match is running and
// renders the card (outcome / status text / win condition / winner / per-owner
// score) once the match has an outcome. It also owns the result overlay, which
// is the surface the player actually notices; both read the same
// `matchOutcomeText` helpers so they cannot disagree about the same match.
export function createPostGameSummary(
  matchSummaryElement: HTMLElement | null,
  hudRoot: HTMLElement | null,
  humanPlayerId: number,
): PostGameSummaryHandle {
  const overlay: MatchResultOverlay = createMatchResultOverlay(hudRoot, humanPlayerId);

  let writtenHtml = '';
  function update(hudState: HudState, replay = false): void {
    const el = matchSummaryElement;
    overlay.update(hudState.matchState, replay);
    if (!el) {
      return;
    }
    const shouldShowSummary =
      isFinished(hudState.matchState.outcome)
      && hudState.matchState.summary.trim().length > 0;
    // Called every frame: written only when it differs (hudDomWrites.ts says why).
    if (el.hidden !== !shouldShowSummary) el.hidden = !shouldShowSummary;
    if (shouldShowSummary) {
      // The HUD pattern keeps everything inside the single footer element so
      // the existing `[data-hud="match-summary"]` selector in browser tests
      // still finds the status text. Compared with what was last written, not
      // with `innerHTML`, whose serialisation need not match the source.
      const html = renderMatchSummary(hudState.matchState, humanPlayerId);
      if (html !== writtenHtml || !el.firstChild) {
        el.innerHTML = html;
        writtenHtml = html;
      }
    } else if (el.firstChild) {
      el.replaceChildren();
      writtenHtml = '';
    }
  }

  return {
    update,
    isOpen: () => overlay.element()?.hidden === false,
    dismiss: overlay.dismiss,
    destroy: overlay.destroy,
  };
}
