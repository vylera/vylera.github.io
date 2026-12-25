// Starts the arrivals described in styles/motion.css as the visitor reaches them. It works from the shape of
// a page, so new sections move like the others without being marked up. Each element is animated once and
// then left exactly as it was. Without this script, or with reduced motion, everything is simply there.

// Arrive in one piece. Anything with a fill or a border is a box, and a box does not fill up line by line.
const WHOLE = '.reveal, .window-frame, .margin-note, figure, article, pre, .flex-wrap, [role="tablist"], [role="tabpanel"], [data-stage], [data-track], .border, [class*="bg-"]';
const CONTAINERS = 'div, ol, ul, dl';
const STEP = 70; // between things that arrive together
const LONGEST = 420;
const COUNT_TIME = 1100;

let watching: IntersectionObserver[] = [];

/** The pieces of a section, in reading order. */
function pieces(parent: Element): HTMLElement[] {
  return [...parent.children].flatMap((child) => {
    if (!(child instanceof HTMLElement)) return [];
    const open = child.matches(CONTAINERS) && child.childElementCount > 0 && !child.matches(WHOLE);
    return open ? pieces(child) : [child];
  });
}

/** Calls `act` once for each element when it comes into view. `order` counts those that arrive together. */
function whenSeen(elements: Element[], act: (element: HTMLElement, order: number) => void) {
  const observer = new IntersectionObserver(
    (entries) => {
      let order = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        act(entry.target as HTMLElement, order++);
      }
    },
    { rootMargin: '0px 0px -40px 0px' },
  );
  elements.forEach((element) => observer.observe(element));
  watching.push(observer);
}

const below = (element: Element) => element.getBoundingClientRect().top > window.innerHeight;

function rise(element: HTMLElement, order: number) {
  // Jumped past and now scrolled back up to: it should not look as if it has only just been made.
  if (element.getBoundingClientRect().top < 0) return element.removeAttribute('data-rise');
  element.style.setProperty('--delay', `${Math.min(order * STEP, LONGEST)}ms`);
  element.dataset.rise = 'in';
  const done = (event: AnimationEvent) => {
    if (event.target !== element || event.animationName !== 'arrive') return;
    element.removeEventListener('animationend', done);
    element.removeAttribute('data-rise');
    element.style.removeProperty('--delay');
  };
  element.addEventListener('animationend', done);
}

/** A whole number such as 73 or 500+ counts up to itself. */
function count(element: HTMLElement) {
  const [, digits, rest] = element.textContent!.trim().match(/^(\d+)(\+?)$/)!;
  const end = Number(digits);
  const final = element.textContent;
  const start = performance.now();
  const step = (now: number) => {
    const t = Math.min((now - start) / COUNT_TIME, 1);
    element.textContent = t < 1 ? `${Math.round(end * (1 - (1 - t) ** 3))}${rest}` : final;
    if (t < 1 && element.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

document.addEventListener('astro:before-swap', () => {
  watching.forEach((observer) => observer.disconnect());
  watching = [];
});

document.addEventListener('astro:page-load', () => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const sections = [...document.querySelectorAll<HTMLElement>('main section')].filter((s) => !s.querySelector('h1'));

  // Only what is still below the window is hidden first, so nothing on screen ever blinks.
  // Tab panels are left alone: they have their own way of appearing when a tab is picked.
  const waiting = sections.flatMap(pieces).filter((element) => below(element) && !element.matches('[role="tabpanel"]'));
  waiting.forEach((element) => (element.dataset.rise = ''));
  whenSeen(waiting, rise);

  const lines = sections.filter((s) => s.classList.contains('border-t') && below(s));
  lines.forEach((section) => (section.dataset.line = ''));
  whenSeen(lines, (section) => (section.dataset.line = 'in'));

  const numbers = [...document.querySelectorAll<HTMLElement>('main li > span:first-child')].filter(
    (span) => /^\d+\+?$/.test(span.textContent!.trim()) && below(span),
  );
  numbers.forEach((span) => (span.style.fontVariantNumeric = 'tabular-nums'));
  whenSeen(numbers, count);
});
