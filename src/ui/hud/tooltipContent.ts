// Keep shortcut badges separate from the command description.
function writeCopy(tooltip: HTMLElement, text: string): void {
  const breakAt = text.indexOf('\n');
  if (breakAt < 0) {
    tooltip.textContent = text;
    return;
  }
  const title = document.createElement('strong');
  title.className = 'hud-tooltip__title';
  title.textContent = text.slice(0, breakAt);
  tooltip.replaceChildren(title, document.createTextNode(text.slice(breakAt)));
}

export function renderTooltipContent(tooltip: HTMLElement, target: Element, text: string): void {
  writeCopy(tooltip, text);
  const key = target.getAttribute('data-key');
  if (key) {
    const badge = document.createElement('kbd');
    badge.dataset.key = key;
    tooltip.prepend(badge);
  }
  const batch = target.getAttribute('data-train-batch');
  if (batch && !target.hasAttribute('data-command-reason')) {
    const hint = document.createElement('span');
    hint.className = 'hud-tooltip__batch';
    const modifier = document.createElement('kbd');
    modifier.textContent = 'Shift';
    hint.append('\n', modifier, ` Train up to ${batch} at once`);
    tooltip.append(hint);
  }
}
