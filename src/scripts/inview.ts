/** Brings a showcase that has just started into view, unless its top is already high on the screen. */
export function bringIntoView(box: HTMLElement) {
  const { top, bottom } = box.getBoundingClientRect();
  if (top < 0 || (top > window.innerHeight * 0.3 && bottom > window.innerHeight)) box.scrollIntoView({ block: 'start' });
}
