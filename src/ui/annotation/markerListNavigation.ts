// Alt+L opens a non-modal panel. Only navigation within it should override
// game shortcuts. A button still receives its native Enter and Space clicks.
export function markerListNavigation(root: HTMLElement, close: () => void) {
  const closeButton = root.querySelector<HTMLButtonElement>('.marker-list-panel__close')!;
  const controls = () => Array.from(root.querySelectorAll<HTMLButtonElement>('button:enabled'))
    .filter(button => !button.closest('[hidden]'));
  let opener: HTMLElement | null = null;
  let previousRows: string | undefined;

  function onKey(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === ' ' || event.key === 'Enter') {
      event.stopPropagation();
      return;
    }
    if (!['ArrowUp', 'ArrowDown', 'Escape'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      close();
      return;
    }
    const buttons = controls();
    const current = buttons.findIndex(button => button === document.activeElement);
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    buttons[current + delta]?.focus();
  }

  root.addEventListener('keydown', onKey);
  closeButton.addEventListener('click', close);
  return {
    open() {
      opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      root.scrollTop = 0;
      (root.querySelector<HTMLButtonElement>('button[data-marker-id]') ?? closeButton).focus();
    },
    beforeHiding(section: HTMLElement) {
      if (section.contains(document.activeElement)) closeButton.focus();
    },
    close() {
      if (opener?.isConnected && root.contains(document.activeElement)) opener.focus();
      opener = null;
    },
    // Polling replaces changed rows only. Keep the same logical selection
    // across insertions even when an imported id contains CSS syntax.
    update(list: HTMLElement, rows: string) {
      if (previousRows === rows) return;
      const active = document.activeElement;
      const id = active instanceof HTMLElement && list.contains(active) ? active.dataset.markerId : undefined;
      previousRows = rows;
      list.innerHTML = rows;
      if (id !== undefined) {
        const next = Array.from(list.querySelectorAll('button')).find(button => button.dataset.markerId === id);
        (next ?? closeButton).focus();
      }
    },
    dispose() {
      root.removeEventListener('keydown', onKey);
      closeButton.removeEventListener('click', close);
      opener = null;
    },
  };
}
