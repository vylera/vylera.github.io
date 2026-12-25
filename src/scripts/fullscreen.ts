// Full screen for a showcase. The browser's own where it is allowed, and otherwise the whole window.
// Esc leaves it, and so does any of its buttons.
import './fullscreen.css';

export function fullScreen(box: HTMLElement, buttons: Iterable<HTMLButtonElement>) {
  const on = () => box.hasAttribute('data-filled');

  function mark(full: boolean) {
    box.toggleAttribute('data-filled', full);
    box.toggleAttribute('data-lenis-prevent', full);
    for (const button of buttons) button.textContent = full ? 'Leave full screen' : 'Full screen';
  }

  // Must be called straight from a click, or the browser refuses.
  async function enter() {
    if (on()) return;
    mark(true);
    try {
      await box.requestFullscreen();
    } catch {
      // A manual popover sits above the whole page without moving the element, so a frame inside is not reloaded.
      box.popover = 'manual';
      box.showPopover?.();
    }
  }

  function leave() {
    if (!on()) return;
    if (document.fullscreenElement === box) document.exitFullscreen().catch(() => {});
    box.removeAttribute('popover');
    mark(false);
    box.scrollIntoView({ block: 'nearest' });
  }

  for (const button of buttons) button.addEventListener('click', () => (on() ? leave() : enter()));
  const changed = () => {
    if (on() && !box.popover && document.fullscreenElement !== box) leave();
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && on() && !e.defaultPrevented) leave();
  };
  document.addEventListener('fullscreenchange', changed);
  document.addEventListener('keydown', key);
  document.addEventListener('astro:before-swap', () => {
    leave();
    document.removeEventListener('fullscreenchange', changed);
    document.removeEventListener('keydown', key);
  }, { once: true });

  return { on, enter, leave };
}
