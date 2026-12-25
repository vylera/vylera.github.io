// The desktop section: its page is put in a frame on "Open the desktop", never before.
document.addEventListener('astro:page-load', () => {
  const root = document.querySelector<HTMLElement>('[data-os]');
  if (!root || root.dataset.bound) return;
  root.dataset.bound = '1';
  const open = root.querySelector<HTMLButtonElement>('[data-open]')!;
  const shut = root.querySelector<HTMLButtonElement>('[data-shut]')!;
  let frame: HTMLIFrameElement | undefined;

  const close = () => {
    frame?.remove();
    frame = undefined;
    open.hidden = false;
    shut.hidden = true;
    open.focus({ preventScroll: true });
  };
  open.addEventListener('click', () => {
    frame = document.createElement('iframe');
    frame.src = '/desktop/index.html';
    frame.title = 'The simulated Linux desktop';
    frame.className = 'absolute inset-0 w-full h-full border-0';
    frame.setAttribute('data-lenis-prevent', '');
    root.querySelector('[data-stage]')!.append(frame);
    frame.addEventListener('load', () => {
      // The whole desktop should be on screen, taskbar included.
      root.querySelector('.window-frame')!.scrollIntoView({ block: 'center' });
      frame?.focus({ preventScroll: true });
    });
    open.hidden = true;
    shut.hidden = false;
  });
  shut.addEventListener('click', close);

  const heard = (e: MessageEvent) => {
    if (e.origin === location.origin && e.source === frame?.contentWindow && e.data === 'veyra-desktop-close') close();
  };
  addEventListener('message', heard);
  document.addEventListener('astro:before-swap', () => removeEventListener('message', heard), { once: true });
});
