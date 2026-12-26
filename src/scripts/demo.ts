// Drives the demo section: loads the engine on the first Start, then passes keys to it and shows what it says.
import '@xterm/xterm/css/xterm.css';
import type { Terminal } from '@xterm/xterm';
import { fullScreen } from './fullscreen';
import { bringIntoView } from './inview';

interface Engine {
  Start(id: string, seed: number, columns: number, rows: number): string;
  Write(data: string): string;
  Resize(columns: number, rows: number): string;
  Hint(): string;
  Submit(): string;
}
interface Problem { id: string; title: string; ticket: string; hints: number }
interface Result {
  card: { resolved: boolean; score: number; checks: { label: string; passed: boolean; collateral: boolean }[]; breakdown: { label: string; points: number }[] };
  rootCause: string;
  takeaways: string[];
  approaches: { how: string; when: string }[];
}

const download = 'https://github.com/vylera/veyra-labs/releases/tag/v0.5.0';
let engine: Promise<Engine> | undefined;

// Whoever is showing the page now, so a download started before leaving still reports to it.
let report = (_bytes: number) => {};
let received = 0;
// Set when a file cannot be had. Others may still be arriving, and must not write over the message.
let lost = false;

/** A file of the server, fetched here so that progress is counted and a failure is noticed: the runtime itself
    waits for ever for a file that never arrives. */
async function fetched(at: string, integrity: string, failed: (why: unknown) => void, tries = 3): Promise<Response> {
  try {
    const response = await fetch(at, { integrity });
    if (!response.ok || !response.body) throw new Error(`${response.status} ${at}`);
    const reader = response.body.getReader();
    const counted = new ReadableStream<Uint8Array>({
      async pull(out) {
        try {
          const { done, value } = await reader.read();
          if (done) return out.close();
          received += value.byteLength;
          if (!lost) report(received);
          out.enqueue(value);
        } catch (error) {
          failed(error);
          out.error(error);
        }
      },
    });
    return new Response(counted, response);
  } catch (error) {
    if (tries > 1) return fetched(at, integrity, failed, tries - 1);
    failed(error);
    throw error;
  }
}

// The runtime can be created only once per visit, however often the page is shown.
function load(progress: (bytes: number) => void): Promise<Engine> {
  report = progress;
  engine ??= (async () => {
    const url = new URL('/demo/_framework/dotnet.js', location.origin).href;
    const { dotnet } = await import(/* @vite-ignore */ url);
    received = 0;
    let fail: (why: unknown) => void = () => {};
    const broken = new Promise<never>(
      (_, reject) =>
        (fail = (why) => {
          lost = true;
          reject(why);
        }),
    );
    // Only the large files are fetched here; the runtime's scripts load as usual.
    const loader = (_type: string, _name: string, at: string, integrity: string) =>
      at.endsWith('.wasm') ? fetched(at, integrity, fail) : null;
    const runtime = await Promise.race([dotnet.withResourceLoader(loader).create(), broken]);
    const exports = await runtime.getAssemblyExports(runtime.getConfig().mainAssemblyName);
    return exports.VeyraLabs.Demo.Demo as Engine;
  })();
  // A failure is kept: the runtime cannot be started twice, so only a reload tries again.
  return engine;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  made.className = className;
  made.textContent = text;
  return made;
}

function bind(root: HTMLElement) {
  const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const [intro, lab, result, hints, screen, status] = ['intro', 'lab', 'result', 'hints', 'terminal', 'status'].map((n) => $(`[data-${n}]`));
  const start = $<HTMLButtonElement>('[data-start]');
  const hint = $<HTMLButtonElement>('[data-hint]');
  const input = $<HTMLInputElement>('[data-input]');
  const choices = [...root.querySelectorAll<HTMLInputElement>('[name="demo-problem"]')];
  let server: Engine | undefined;
  let ladder = 0;
  let busy = false;
  let terminal: Terminal | undefined;
  let resized: ResizeObserver | undefined;

  const send = (data: string) => {
    if (!server || !terminal) return;
    terminal.write(server.Write(data));
    terminal.scrollToBottom();
  };

  async function openTerminal() {
    if (terminal) return;
    const [{ Terminal }, { FitAddon }] = await Promise.all([import('@xterm/xterm'), import('@xterm/addon-fit')]);
    const narrow = window.matchMedia('(max-width: 640px)').matches;
    const made = new Terminal({
      fontFamily: "'JetBrains Mono Variable', ui-monospace, monospace",
      fontSize: narrow ? 12 : 13,
      cursorBlink: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      screenReaderMode: true,
      theme: { background: '#121411', foreground: '#e8e6dd', cursor: '#86c2a2', green: '#8fcb8c', blue: '#8ecae6', yellow: '#dcb05a', red: '#ea8b73' },
    });
    const fit = new FitAddon();
    made.loadAddon(fit);
    await document.fonts.load("13px 'JetBrains Mono Variable'").catch(() => {});
    if (!root.isConnected) return made.dispose();
    made.open(screen);
    fit.fit();
    // Shift+Tab is left to the browser, so the terminal never traps the keyboard.
    made.attachCustomKeyEventHandler((e) => !(e.key === 'Tab' && e.shiftKey));
    made.onData(send);
    made.onResize(({ cols, rows }) => server && made.write(server.Resize(cols, rows)));
    // On touch screens the field below types; tapping the terminal should not open a second keyboard.
    if (window.matchMedia('(pointer: coarse)').matches && made.textarea) made.textarea.inputMode = 'none';
    resized = new ResizeObserver(() => screen.clientWidth && fit.fit());
    resized.observe(screen);
    terminal = made;
  }

  async function begin() {
    if (busy) return;
    const id = choices.find((c) => c.checked)!.value;
    const first = lab.hidden;
    busy = true;
    // The terminal's own code is fetched beside the server, not after it.
    const terminalCode = Promise.all([import('@xterm/xterm'), import('@xterm/addon-fit')]);
    terminalCode.catch(() => {});
    for (const control of root.querySelectorAll<HTMLButtonElement>('[data-start], [data-cover], [data-restart], [data-hint], [data-submit], [name="demo-problem"]'))
      control.disabled = true;
    const size = `Loading the server (${root.dataset.download} MB)…`;
    status.textContent = server ? '' : size;
    // The row above is out of sight at full screen, so the cover says it too.
    const say = $('[data-say]');
    if (!server) say.textContent = size;
    try {
      server = await load((bytes) => {
        const part = Math.round((100 * bytes) / Number(root.dataset.unpacked));
        status.textContent = say.textContent = part < 100 ? `${size} ${part}%` : 'Starting the server…';
      });
      if (!root.isConnected) return;
      intro.hidden = true;
      lab.hidden = false;
      start.textContent = 'Start over';
      await openTerminal();
      if (!root.isConnected || !terminal) return;
      const problem = JSON.parse(server.Start(id, Math.floor(Math.random() * 1_000_000), terminal!.cols, terminal!.rows)) as Problem;
      ladder = problem.hints;
      $('[data-title]').textContent = problem.title;
      $('[data-ticket]').textContent = problem.ticket;
      hints.textContent = '';
      result.hidden = true;
      input.value = '';
      terminal!.reset();
      send('');
      if (!window.matchMedia('(pointer: coarse)').matches) terminal!.focus();
      else if (first) $('[data-title]').focus({ preventScroll: true });
      status.textContent = '';
      // The ticket and the terminal start below the picker, often out of sight.
      if (first && !$('[data-box]').hasAttribute('data-filled')) bringIntoView(lab);
    } catch (error) {
      console.error(error);
      intro.hidden = false;
      lab.hidden = true;
      start.textContent = 'Start the server';
      status.textContent = 'The demo could not be started. Reload the page to try again, or download the app.';
    } finally {
      busy = false;
      say.textContent = 'Start the server';
    for (const control of root.querySelectorAll<HTMLButtonElement>('[data-start], [data-cover], [data-restart], [data-hint], [data-submit], [name="demo-problem"]'))
      control.disabled = false;
    }
  }

  function show(r: Result) {
    result.textContent = '';
    result.hidden = false;
    const heading = element('h3', `font-serif text-2xl mb-3 ${r.card.resolved ? 'text-good' : 'text-warn'}`,
      r.card.resolved ? `Fixed: ${r.card.score} / 100` : 'Not fixed yet');
    heading.tabIndex = -1;
    const checks = element('ul', 'list-none p-0 m-0 mb-3 space-y-1');
    for (const check of r.card.checks)
      checks.append(element('li', check.passed ? 'text-ink' : 'text-warn',
        `${check.passed ? '✓' : '✗'} ${check.label}${check.collateral ? ' (side effect check)' : ''}`));
    result.append(heading, checks);

    if (!r.card.resolved) {
      result.append(element('p', 'text-muted m-0', 'Carry on in the terminal and check again. The cause and the other ways to fix it appear once it works.'));
    } else {
      if (r.card.breakdown.length > 1)
        result.append(element('p', 'text-sm text-muted mb-3', r.card.breakdown.map((l) => `${l.label} (${l.points > 0 ? '+' : ''}${l.points})`).join(' · ')));
      result.append(element('p', 'label mt-4 mb-1', 'What was wrong'), element('p', 'text-ink m-0 break-words', r.rootCause));
      if (r.approaches.length) {
        result.append(element('p', 'label mt-4 mb-1', 'Ways to fix it'));
        const ways = element('ul', 'list-none p-0 m-0 space-y-2');
        for (const way of r.approaches) {
          const li = element('li', 'border-l-2 border-line pl-3');
          li.append(element('span', 'block text-ink font-semibold', way.how), element('span', 'block text-sm text-muted', way.when));
          ways.append(li);
        }
        result.append(ways);
      }
      if (r.takeaways.length) {
        result.append(element('p', 'label mt-4 mb-1', 'Worth remembering'));
        const list = element('ul', 'list-disc pl-5 m-0 text-ink space-y-1');
        for (const t of r.takeaways) list.append(element('li', '', t));
        result.append(list);
      }
    }

    const more = element('div', 'flex flex-wrap items-center gap-3 mt-5 pt-4 border-t border-line');
    const link = element('a', 'btn-primary', 'Get the full app, free ↗');
    link.href = download;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    more.append(link);
    const current = choices.findIndex((c) => c.checked);
    if (r.card.resolved && current < choices.length - 1) {
      const next = element('button', 'btn-secondary cursor-pointer', 'Try the next problem');
      next.type = 'button';
      next.addEventListener('click', async () => {
        choices[current + 1].checked = true;
        await begin();
        lab.scrollIntoView();
      });
      more.append(next);
    }
    more.append(element('span', 'text-sm text-muted', 'More problems, a written explanation of your fix, real virtual machines and optional local AI.'));
    result.append(more);
    heading.focus({ preventScroll: true });
    result.scrollIntoView({ block: 'nearest' });
  }

  // Without WebAssembly the download would end at 100% and nothing would happen.
  if (typeof WebAssembly !== 'object') {
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-start], [data-cover], [data-full]')) button.hidden = true;
    for (const choice of choices) choice.disabled = true;
    status.textContent = 'This browser cannot run the server. It needs WebAssembly.';
    return;
  }

  start.addEventListener('click', begin);
  intro.addEventListener('click', begin);
  fullScreen($('[data-box]'), root.querySelectorAll<HTMLButtonElement>('[data-full]'));
  // Full screen above the picture starts the server too.
  $('[data-full][data-row]').addEventListener('click', () => {
    if (lab.hidden) begin();
  });
  $('[data-restart]').addEventListener('click', begin);
  for (const choice of choices)
    choice.addEventListener('change', () => {
      if (!lab.hidden) begin();
    });
  hint.addEventListener('click', () => {
    const text = server?.Hint();
    if (text) hints.append(element('li', '', text));
    hint.disabled = hints.children.length >= ladder;
  });
  root.querySelectorAll('[data-submit]').forEach((b) => b.addEventListener('click', () => server && show(JSON.parse(server.Submit()) as Result)));
  // These buttons leave the focus where it is, so a phone's keyboard stays open between commands.
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-key], [data-form] button'))
    button.addEventListener('pointerdown', (e) => e.preventDefault());
  // What is waiting in the field goes first, so Tab completes it and Enter runs it.
  root.querySelectorAll<HTMLButtonElement>('[data-key]').forEach((b) =>
    b.addEventListener('click', () => {
      send(input.value + b.dataset.key!);
      input.value = '';
    }),
  );
  $('[data-form]').addEventListener('submit', (e) => {
    e.preventDefault();
    // In nano the text goes into the file as typed; at the prompt it is run.
    send(input.value + (terminal?.buffer.active.type === 'alternate' ? '' : '\r'));
    input.value = '';
  });

  document.addEventListener('astro:before-swap', () => {
    resized?.disconnect();
    terminal?.dispose();
    terminal = undefined;
  }, { once: true });
}

document.addEventListener('astro:page-load', () => {
  const root = document.querySelector<HTMLElement>('[data-demo]');
  if (!root || root.dataset.bound) return;
  root.dataset.bound = '1';
  bind(root);
});
