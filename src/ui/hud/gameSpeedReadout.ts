// The top bar's game speed (work 149, spec §4.5): DE's game-time display shows
// the current speed in brackets with the clock, so the Time chip does too. It
// is written at boot, on every press of the numpad's speed keys, and when a
// replay starts or ends; a replay plays at its own pace, so it hides there.

import { formatGameSpeed } from '../../game/simulation/matchOptions';
import { HUD_CHIP_TOOLTIPS } from './tooltipCopy';
import { formatMatchTime } from './displayNames';
import { writeData, writeText } from './hudDomWrites';

/** Only the player's manual pause belongs here. Menus and replay each
 * display their own state. Keep the live region off the changing timer. */
export function createClockReadout(root: ParentNode) {
  const time = root.querySelector<HTMLElement>('[data-hud="time"]');
  const label = root.querySelector<HTMLElement>('[data-hud-chip="time"] .hud-label');
  if (label) label.setAttribute('role', 'status');
  return (tick: number, rate: number, paused: boolean) => {
    if (time) writeText(time, formatMatchTime(tick, rate));
    if (!label) return;
    writeText(label, paused ? 'Paused' : 'Time');
    writeData(label, 'paused', String(paused));
  };
}

export function showGameSpeed(root: ParentNode, multiplier: number, replaying: boolean): void {
  const chip = root.querySelector<HTMLElement>('[data-hud-chip="time"]');
  if (chip) writeData(chip, 'tooltip', replaying
    ? 'Replay time. Press Space to play or pause. Use the timeline to jump to a moment.'
    : HUD_CHIP_TOOLTIPS.time);
  const readout = root.querySelector<HTMLElement>('[data-hud="speed"]');
  if (!readout) return;
  readout.textContent = formatGameSpeed(multiplier);
  readout.hidden = replaying;
}
