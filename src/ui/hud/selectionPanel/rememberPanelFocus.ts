// Capture the identity of the focused control before a command-card rebuild.
export function rememberPanelFocus(el: HTMLElement): () => void {
  const focusedElement = el.contains(document.activeElement)
    && document.activeElement instanceof HTMLElement
    ? document.activeElement
    : null;
  const focusedCommand = focusedElement?.dataset.command ?? null;
  const focusedBuildPage = focusedElement?.dataset.buildPage ?? null;
  const focusedMember = focusedElement?.dataset.selectionMember ?? null;

  return () => {
    if (focusedCommand) {
      const replacement = [...el.querySelectorAll<HTMLButtonElement>('[data-command]')]
        .find((button) => button.dataset.command === focusedCommand);
      replacement?.focus({ preventScroll: true });
    } else if (focusedBuildPage) {
      // Switching pages replaces the tab that was clicked; keyboard focus has
      // to survive it or a Tab-driven player is thrown back to the top.
      el.querySelector<HTMLButtonElement>(`button[data-build-page="${focusedBuildPage}"]`)
        ?.focus({ preventScroll: true });
    } else if (focusedMember) {
      // A group panel icon keeps the focus by its unit across a redraw, while
      // the unit is still selected (review round 1).
      [...el.querySelectorAll<HTMLButtonElement>('[data-selection-member]')]
        .find((icon) => icon.dataset.selectionMember === focusedMember)
        ?.focus({ preventScroll: true });
    }
  };
}
