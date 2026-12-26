import { fullScreen } from './fullscreen';

// The desktop section: its page is put in a frame on "Open the desktop", never before.
document.addEventListener('astro:page-load', () => {
  const root = document.querySelector<HTMLElement>('[data-os]');
  if (!root || root.dataset.bound) return;
  root.dataset.bound = '1';
  const $ = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const open = $<HTMLButtonElement>('[data-open]');
  const cover = $<HTMLButtonElement>('[data-cover]');
  const tools = $<HTMLElement>('[data-tools]');
  const box = $<HTMLElement>('[data-box]');
  const wait = $<HTMLElement>('[data-wait]');
  // The recording's picture is fetched only where the recording is shown, and only as it comes near.
  const video = $<HTMLVideoElement>('video');
  const near = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      video.poster = video.dataset.poster!;
      near.disconnect();
    },
    { rootMargin: '600px' },
  );
  near.observe(video);
  document.addEventListener('astro:before-swap', () => near.disconnect(), { once: true });
  const full = fullScreen(box, root.querySelectorAll<HTMLButtonElement>('[data-full]'));
  let frame: HTMLIFrameElement | undefined;
  let escaped = 0;

  const close = () => {
    full.leave();
    frame?.remove();
    frame = undefined;
    wait.hidden = true;
    cover.hidden = false;
    tools.hidden = true;
    open.textContent = 'Open the desktop';
    open.focus({ preventScroll: true });
  };
  // Without WebAssembly the desktop would load to 100% and stay there.
  if (typeof WebAssembly !== 'object') {
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-open], [data-cover], [data-full]')) button.hidden = true;
    wait.textContent = 'This browser cannot run the desktop. It needs WebAssembly.';
    wait.hidden = false;
    return;
  }
  const show = () => {
    if (frame) return;
    frame = document.createElement('iframe');
    frame.src = '/desktop/index.html';
    frame.title = 'The simulated Linux desktop';
    frame.className = 'absolute inset-0 w-full h-full border-0';
    frame.setAttribute('data-lenis-prevent', '');
    $('[data-stage]').append(frame);
    // Shown while the frame fetches the desktop. After that its own page says how far the server is.
    wait.hidden = false;
    frame.addEventListener('load', () => {
      wait.hidden = true;
      // Esc pressed inside the desktop is noted, so that it leaves full screen before it closes anything.
      frame?.contentWindow?.addEventListener('keydown', (e) => e.key === 'Escape' && (escaped = performance.now()), true);
      // The whole desktop should be on screen, taskbar included.
      if (!full.on()) box.scrollIntoView({ block: 'center' });
      frame?.focus({ preventScroll: true });
    });
    cover.hidden = true;
    tools.hidden = false;
    open.textContent = 'Close the desktop';
  };
  open.addEventListener('click', () => (frame ? close() : show()));
  cover.addEventListener('click', show);
  // Full screen above the picture opens the desktop too.
  $('[data-full][data-row]').addEventListener('click', show);
  $('[data-shut]').addEventListener('click', close);

  const heard = (e: MessageEvent) => {
    if (e.origin === location.origin && e.source === frame?.contentWindow && e.data === 'veyra-desktop-close') {
      if (full.on() && performance.now() - escaped < 300) full.leave();
      else close();
    }
  };
  addEventListener('message', heard);
  document.addEventListener('astro:before-swap', () => removeEventListener('message', heard), { once: true });
});
