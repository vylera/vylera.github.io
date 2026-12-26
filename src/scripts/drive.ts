// The drive swap section: the 3D code is fetched on the first "Try it", never before.
import type { State } from '../showcase/driveScene';
import { fullScreen } from './fullscreen';
import { bringIntoView } from './inview';

const WORDS: Record<string, string> = { ok: 'working', failed: 'red light', busy: 'rebuilding', empty: 'empty', out: 'pulled out' };

function bind(root: HTMLElement) {
  const $ = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const still = $<HTMLImageElement>('[data-still]');
  const canvas = $<HTMLCanvasElement>('[data-canvas]');
  const start = $<HTMLButtonElement>('[data-start]');
  const tools = $<HTMLElement>('[data-tools]');
  const cover = $<HTMLButtonElement>('[data-cover]');
  const rowFull = $<HTMLButtonElement>('[data-full][data-row]');
  fullScreen($<HTMLElement>('[data-box]'), root.querySelectorAll<HTMLButtonElement>('[data-full]'));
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
    // The job is done: say where the rest of it is.
    if (state.rebuilt === 100 && state.health === 'healthy' && !note.querySelector('a')) {
      const link = document.createElement('a');
      link.href = 'https://github.com/vylera/veyra-labs/releases/tag/v0.5.0';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.className = 'underline underline-offset-2 text-ink';
      link.textContent = 'get the full app, free ↗';
      note.replaceChildren('Job done. Start over to run it again, or ', link);
    }
  }

  function close() {
    scene?.dispose();
    scene = undefined;
  }

  // A canvas keeps a lost context for good, so starting over takes a new one.
  async function open() {
    start.disabled = cover.disabled = true;
    start.textContent = 'Loading…';
    $('[data-say]').textContent = 'Loading…';
    try {
      const { driveScene } = await import('../showcase/driveScene');
      await document.fonts.load('700 52px "Source Sans 3 Variable"').catch(() => {});
      if (!root.isConnected) return;
      const fresh = root.querySelector<HTMLCanvasElement>('[data-canvas]')!;
      fresh.hidden = false;
      scene = driveScene(fresh, window.matchMedia('(prefers-reduced-motion: reduce)').matches, show);
      still.hidden = true;
      start.disabled = cover.disabled = false;
      start.textContent = 'Start over';
      cover.hidden = true;
      controls.hidden = false;
      tools.hidden = false;
      note.textContent = 'Tap a drive to work it, and drag to look around.';
      const box = $<HTMLElement>('[data-box]');
      // A button that was pressed with the keyboard lost focus while it was disabled: carry on at the first bay.
      if (document.activeElement === document.body) bays[0].focus({ preventScroll: true });
      // The sentence that says what to do, and the buttons, are under the picture.
      if (!box.hasAttribute('data-filled')) bringIntoView(box);
    } catch (error) {
      console.error(error);
      root.querySelector<HTMLCanvasElement>('[data-canvas]')!.hidden = true;
      start.hidden = cover.hidden = rowFull.hidden = true;
      note.textContent = 'This browser cannot draw the 3D bench, so here is a picture of it.';
    }
  }

  const restart = () => {
    close();
    const old = root.querySelector<HTMLCanvasElement>('[data-canvas]')!;
    old.replaceWith(old.cloneNode());
    open();
  };
  // Starts the bench only if it has not been started, for the picture and the full screen button.
  const first = () => !scene && !start.disabled && open();
  start.addEventListener('click', () => (scene ? restart() : open()));
  cover.addEventListener('click', first);
  rowFull.addEventListener('click', first);
  $('[data-restart]').addEventListener('click', restart);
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
