// macOS Chromium sends a primary-button contextmenu between pointerdown
// and pointerup for Ctrl+click, then omits click. Only that sequence needs
// a fallback. Ordinary mouse and keyboard activations still use click.
function member(event: MouseEvent): HTMLElement | null {
  return event.target instanceof Element ? event.target.closest<HTMLElement>('[data-selection-member]') : null;
}

export function listenForGroupPanelClicks(
  panel: HTMLElement,
  activate: (icon: HTMLElement, event: MouseEvent) => void,
): () => void {
  const doc = panel.ownerDocument;
  let press: { icon: HTMLElement; pointerId: number; redirected: boolean } | undefined;
  let handledId: string | undefined;

  function reset(): void {
    press = undefined;
    handledId = undefined;
  }
  function down(event: PointerEvent): void {
    reset();
    if (event.button !== 0 || !event.ctrlKey) return;
    const icon = member(event);
    if (icon) press = { icon, pointerId: event.pointerId, redirected: false };
  }
  function context(event: MouseEvent): void {
    if (!press || !event.ctrlKey || event.button !== 0 || (event.buttons & 1) === 0) return;
    if (member(event) !== press.icon) return;
    event.preventDefault();
    press.redirected = true;
  }
  function up(event: PointerEvent): void {
    if (!press || event.pointerId !== press.pointerId) return;
    const { icon, redirected } = press;
    press = undefined;
    if (!redirected || event.button !== 0 || !event.ctrlKey || member(event) !== icon) return;
    handledId = icon.dataset.selectionMember;
    activate(icon, event);
  }
  function click(event: MouseEvent): void {
    if (event.button !== 0) return;
    const icon = member(event);
    if (!icon) return;
    // If a host also emits the mouse click, this press already acted.
    // Keyboard clicks have zero detail and the next press resets the id.
    const duplicate = event.detail > 0 && handledId === icon.dataset.selectionMember;
    reset();
    if (!duplicate) activate(icon, event);
  }

  panel.addEventListener('pointerdown', down);
  panel.addEventListener('contextmenu', context);
  panel.addEventListener('click', click);
  doc.addEventListener('pointerup', up, true);
  doc.addEventListener('pointercancel', reset, true);
  doc.defaultView?.addEventListener('blur', reset);
  return () => {
    reset();
    panel.removeEventListener('pointerdown', down);
    panel.removeEventListener('contextmenu', context);
    panel.removeEventListener('click', click);
    doc.removeEventListener('pointerup', up, true);
    doc.removeEventListener('pointercancel', reset, true);
    doc.defaultView?.removeEventListener('blur', reset);
  };
}
