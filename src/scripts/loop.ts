// Runs an animation one step at a time, only while its element is on screen, the tab is visible and
// the visitor has not paused it. Everything is stopped before the page is swapped out.
let stops: (() => void)[] = [];

document.addEventListener('astro:before-swap', () => {
  stops.forEach((stop) => stop());
  stops = [];
});

export const stillPreferred = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** `tick` does one step and returns how many milliseconds to wait before the next. */
export function loopWhileVisible(root: HTMLElement, tick: () => number) {
  const button = root.querySelector<HTMLButtonElement>('[data-pause]')!;
  let timer = 0;
  let inView = false;
  let paused = false;
  let wait = 0;
  const step = () => {
    wait = tick();
    timer = window.setTimeout(step, wait);
  };
  const run = () => {
    clearTimeout(timer);
    if (inView && !paused && !document.hidden) timer = window.setTimeout(step, wait);
  };
  const seen = new IntersectionObserver(
    ([entry]) => {
      inView = entry.isIntersecting;
      // Lets styles rest their own animations too.
      root.toggleAttribute('data-offscreen', !inView);
      run();
    },
    { threshold: 0.3 },
  );
  seen.observe(root);
  button.hidden = false;
  button.textContent = 'Pause';
  button.onclick = () => {
    paused = !paused;
    button.textContent = paused ? 'Play' : 'Pause';
    run();
  };
  document.addEventListener('visibilitychange', run);
  const controls = {
    pause() {
      paused = true;
      button.textContent = 'Play';
      run();
    },
  };
  stops.push(() => {
    clearTimeout(timer);
    seen.disconnect();
    document.removeEventListener('visibilitychange', run);
  });
  return controls;
}
