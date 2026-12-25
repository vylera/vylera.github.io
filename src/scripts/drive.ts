// The drive swap section: the 3D code is fetched on the first "Try it", never before.
import type { State } from '../showcase/driveScene';

const WORDS: Record<string, string> = { ok: 'working', failed: 'red light', busy: 'rebuilding', empty: 'empty', out: 'pulled out' };

function bind(root: HTMLElement) {
  const $ = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const still = $<HTMLImageElement>('[data-still]');
  const canvas = $<HTMLCanvasElement>('[data-canvas]');
  const start = $<HTMLButtonElement>('[data-start]');
  const restart = $<HTMLButtonElement>('[data-restart]');
  const controls = $<HTMLElement>('[data-controls]');
  const message = $<HTMLElement>('[data-message]');
  const note = $<HTMLElement>('[data-note]');
  const bays = [...root.querySelectorAll<HTMLButtonElement>('[data-bay]')];
  const spare = $<HTMLButtonElement>('[data-spare]');
  let scene: { act: (what: number | 'spare') => void; dispose: () => void } | undefined;

  function show(state: State) {
    // Only a new sentence is announced, not every step of a rebuild.
    if (message.textContent !== state.message) message.textContent = state.message;
    state.bays.forEach((bay, i) => {
      bays[i].dataset.state = bay;
      bays[i].setAttribute('aria-label', `Bay ${i + 1}, ${WORDS[bay]}`);
    });
    spare.disabled = !state.spare;
    spare.style.opacity = state.spare ? '' : '0.4';
  }

  function close() {
    scene?.dispose();
    scene = undefined;
  }

  // A canvas keeps a lost context for good, so starting over takes a new one.
  async function open() {
    start.disabled = true;
    start.textContent = 'Loading…';
    try {
      const { driveScene } = await import('../showcase/driveScene');
      await document.fonts.load('700 52px "Source Sans 3 Variable"').catch(() => {});
      if (!root.isConnected) return;
      const fresh = root.querySelector<HTMLCanvasElement>('[data-canvas]')!;
      fresh.hidden = false;
      scene = driveScene(fresh, window.matchMedia('(prefers-reduced-motion: reduce)').matches, show);
      still.hidden = true;
      start.hidden = true;
      controls.hidden = false;
      restart.hidden = false;
      note.textContent = 'Tap a drive to work it, and drag to look around.';
    } catch (error) {
      console.error(error);
      root.querySelector<HTMLCanvasElement>('[data-canvas]')!.hidden = true;
      start.hidden = true;
      note.textContent = 'This browser cannot draw the 3D bench, so here is a picture of it.';
    }
  }

  start.addEventListener('click', open);
  restart.addEventListener('click', () => {
    close();
    const old = root.querySelector<HTMLCanvasElement>('[data-canvas]')!;
    old.replaceWith(old.cloneNode());
    open();
  });
  bays.forEach((button, i) => button.addEventListener('click', () => scene?.act(i)));
  spare.addEventListener('click', () => scene?.act('spare'));
  canvas.hidden = true;
  document.addEventListener('astro:before-swap', close, { once: true });
}

document.addEventListener('astro:page-load', () => {
  const root = document.querySelector<HTMLElement>('[data-drive]');
  if (!root || root.dataset.bound) return;
  root.dataset.bound = '1';
  bind(root);
});
