// The optional site soundtrack. Off until a visitor turns it on, and nothing is fetched before that.
// The script runs once per visit, so the music carries on between pages; only the header buttons are replaced.
// Each file is matched to the promo video's loudness, so the middle of the slider (gain 1) sounds like the video at full volume.
// Played in this order, then round again. The third take is the calmest, so it starts.
const TRACKS = [3, 1, 2, 4].map((n) => `/media/music/track-${n}.m4a`);
const VOLUME_KEY = 'vylera-volume';
const FADE = 3; // crossfade between tracks, seconds
const PRELOAD = 12; // the next track is fetched this long before the current one ends

type Playing = { source: AudioBufferSourceNode; gain: GainNode; ends: number };

let ctx: AudioContext | undefined;
let analyser: AnalyserNode;
let master: GainNode;
let current: Playing | undefined;
let index = 0;
let on = false;
let changing = false;
let held = false; // the music was on when a video with sound took over, and comes back after it
let resumeTimer = 0;
let frame = 0;
let timer = 0;
let pauseTimer = 0;
const loaded = new Map<number, Promise<AudioBuffer>>();
const still = window.matchMedia('(prefers-reduced-motion: reduce)');
let volume = 50;
try {
  const saved = Number(localStorage.getItem(VOLUME_KEY) ?? 50);
  if (saved >= 0 && saved <= 100) volume = saved;
} catch {}
const level = () => volume / 50;

const load = (i: number) => {
  let buffer = loaded.get(i);
  if (!buffer) {
    buffer = fetch(TRACKS[i])
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status} ${TRACKS[i]}`))))
      .then((data) => ctx!.decodeAudioData(data));
    buffer.catch(() => loaded.delete(i));
    loaded.set(i, buffer);
  }
  return buffer;
};

const ramp = (gain: GainNode, to: number, seconds: number) => {
  const now = ctx!.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(to, now + seconds);
};

async function start(i: number, fade: number) {
  if (changing) return;
  changing = true;
  try {
    const buffer = await load(i);
    const source = ctx!.createBufferSource();
    const gain = ctx!.createGain();
    source.buffer = buffer;
    gain.gain.value = 0;
    source.connect(gain).connect(analyser);
    source.start();
    ramp(gain, 1, fade);
    if (current) {
      ramp(current.gain, 0, fade);
      current.source.stop(ctx!.currentTime + fade + 0.05);
    }
    current = { source, gain, ends: ctx!.currentTime + buffer.duration };
    index = i;
    // Keep only what is playing in memory.
    for (const key of loaded.keys()) if (key !== i) loaded.delete(key);
  } catch {
    turnOff();
  } finally {
    changing = false;
  }
}

function watch() {
  if (!on || !current) return;
  const left = current.ends - ctx!.currentTime;
  const next = (index + 1) % TRACKS.length;
  if (left < PRELOAD) load(next).catch(() => {});
  if (left < FADE) start(next, Math.max(0.2, left));
}

function turnOn(fade = 0.8) {
  held = false;
  window.clearTimeout(resumeTimer);
  if (!ctx) {
    ctx = new AudioContext();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.85;
    analyser.minDecibels = -90;
    analyser.maxDecibels = -20;
    master = ctx.createGain();
    analyser.connect(master).connect(ctx.destination);
  }
  on = true;
  window.clearTimeout(pauseTimer);
  ctx.resume();
  master.gain.value = 0;
  ramp(master, level(), fade);
  if (!current) start(index, fade);
  timer = window.setInterval(watch, 500);
  show();
}

function turnOff() {
  if (!on) return;
  on = false;
  window.clearInterval(timer);
  ramp(master, 0, 0.3);
  // Suspending keeps the place in the track for next time.
  pauseTimer = window.setTimeout(() => ctx!.suspend(), 350);
  show();
}

// Off, the canvas is a music note drawn like the logo's strokes. Turning the music on lets the note's flag flow out into a
// line of two threads that the low, middle and high parts of the music bend; turning it off draws it back into the note.
const BANDS = [[1, 8], [8, 48], [48, 180]];
const energy = [0, 0, 0];
const peak = [60, 40, 20];
const bins = new Uint8Array(512);
const MORPH = 650; // milliseconds from note to line
let shape = 0; // 0 note, 1 line
let phase = 0;
let last = 0;

type Point = [number, number];
const curve = (p: Point[], t: number): Point => {
  const u = 1 - t;
  return [0, 1].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]) as Point;
};
// The flag, and the thinner thread beside it, in the note's 20 by 20 box.
const FLAGS: Point[][] = [
  [[9.6, 2.6], [10.4, 7.2], [18.4, 6.4], [15.2, 13]],
  [[9.6, 5.6], [11.4, 8.8], [15.6, 8.6], [15.2, 12]],
];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function draw(time: number) {
  frame = 0;
  const canvas = find<HTMLCanvasElement>('[data-sound-line]');
  if (!canvas || document.hidden) return;
  const step = Math.min(64, last ? time - last : 16);
  last = time;
  const moving = !still.matches;
  const goal = on ? 1 : 0;
  shape = moving ? Math.max(0, Math.min(1, shape + (on ? step : -step) / MORPH)) : goal;
  const m = shape * shape * (3 - 2 * shape);

  // The button grows with the shape, and the pause symbol grows in beside the line.
  const width = mix(20, 48, m);
  const height = 20;
  const ratio = window.devicePixelRatio || 1;
  canvas.style.width = `${width}px`;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const pause = find<HTMLElement>('.sound-pause');
  if (pause) {
    pause.style.width = `${14 * m}px`;
    pause.style.marginRight = `${6 * m}px`;
    pause.style.opacity = String(m);
  }

  if (moving && on && analyser) {
    analyser.getByteFrequencyData(bins);
    BANDS.forEach(([from, to], i) => {
      let sum = 0;
      for (let b = from; b < to; b++) sum += bins[b];
      const mean = sum / (to - from);
      // Measured against its own recent loudest, so quiet tracks move the line as much as loud ones.
      peak[i] = Math.max(mean, peak[i] * 0.999, 20);
      const target = (mean / peak[i]) ** 3;
      energy[i] += (target - energy[i]) * Math.min(1, step / (target > energy[i] ? 90 : 320));
    });
    phase += step / 1000;
  } else if (!moving) energy.fill(0.5);

  const g = canvas.getContext('2d')!;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.lineCap = 'round';
  const ink = getComputedStyle(canvas.closest('button')!).color;
  const accent = getComputedStyle(canvas).color;

  // Stem and head draw back into the flag as it flows away.
  const rest = Math.max(0, 1 - m * 1.8);
  if (rest > 0) {
    g.globalAlpha = rest;
    g.strokeStyle = g.fillStyle = ink;
    g.lineWidth = 1.7;
    g.beginPath();
    g.moveTo(9.6, 2.6);
    g.lineTo(9.6, mix(2.6, 15, rest));
    g.stroke();
    g.beginPath();
    g.ellipse(6.6, 15.4, 3.7 * rest, 2.9 * rest, -0.38, 0, Math.PI * 2);
    g.fill();
  }

  [1, 0].forEach((thread) => {
    const offset = thread * 1.7;
    const points = 32;
    for (const [colour, alpha] of [[ink, 1 - m], [accent, m]] as const) {
      if (alpha <= 0) continue;
      g.strokeStyle = colour;
      g.globalAlpha = alpha * (thread ? 0.4 : 1);
      const path: Point[] = [];
      for (let i = 0; i <= points; i++) {
        const t = i / points;
        const bend =
          energy[0] * 4.6 * Math.sin(t * 6.3 - phase * 1.7 + offset) +
          energy[1] * 2.6 * Math.sin(t * 11 + phase * 2.3 + offset * 1.6) +
          energy[2] * 1.3 * Math.sin(t * 19 - phase * 3.4 + offset * 2.2);
        const flag = curve(FLAGS[thread], t);
        path.push([mix(flag[0], 2 + t * (width - 4), m), mix(flag[1], height / 2 + Math.sin(Math.PI * t) * bend, m)]);
      }
      // The faint thread is one even stroke, so it has no darker joints. The main one is thick where the flag leaves
      // the stem and thins to its tip, until it evens out into the line.
      const tapered = !thread && m < 1;
      g.beginPath();
      path.forEach(([x, y], i) => {
        if (!tapered) return i ? g.lineTo(x, y) : g.moveTo(x, y);
        if (!i) return;
        g.lineWidth = mix(mix(2.6, 0.9, i / points), 1.75, m);
        g.beginPath();
        g.moveTo(...path[i - 1]);
        g.lineTo(x, y);
        g.stroke();
      });
      if (!tapered) {
        g.lineWidth = thread ? 1 : 1.75;
        g.stroke();
      }
    }
  });
  g.globalAlpha = 1;
  if (moving && (on || shape > 0)) frame = requestAnimationFrame(draw);
}

function animate() {
  cancelAnimationFrame(frame);
  last = 0;
  frame = requestAnimationFrame(draw);
}

const find = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector);

function openPanel(open: boolean) {
  const panel = find('[data-sound-panel]');
  if (!panel) return;
  panel.hidden = !open;
  find('[data-volume-button]')!.setAttribute('aria-expanded', String(open));
}

function show() {
  const toggle = find<HTMLButtonElement>('[data-sound-toggle]');
  if (!toggle) return;
  toggle.hidden = false;
  toggle.setAttribute('aria-label', on ? 'Pause music' : 'Play music');
  toggle.dataset.on = on ? '1' : '';
  find('.sound-next')!.hidden = !on;
  find('[data-sound-volume]')!.hidden = !on;
  find<HTMLInputElement>('[data-volume]')!.value = String(volume);
  if (!on) openPanel(false);
  animate();
}

const audible = (video: HTMLVideoElement) => !video.paused && !video.ended && !video.muted && video.volume > 0;

// The music returns once no video is making sound. The short wait rides out a video that pauses only to jump elsewhere.
function comeBack() {
  window.clearTimeout(resumeTimer);
  resumeTimer = window.setTimeout(() => {
    if (held && ![...document.querySelectorAll('video')].some(audible)) turnOn(2);
  }, 400);
}

if ('AudioContext' in window) {
  document.addEventListener('click', (event) => {
    const target = event.target as Element;
    if (target.closest('[data-volume-button]')) openPanel(find('[data-sound-panel]')!.hidden);
    else if (!target.closest('[data-sound-panel]')) openPanel(false);
    if (target.closest('[data-sound-toggle]')) {
      if (on) turnOff();
      else {
        // Choosing the music over a playing video pauses the video.
        document.querySelectorAll('video').forEach((video) => audible(video) && video.pause());
        turnOn();
      }
    }
    else if (target.closest('[data-sound-next]') && on) start((index + 1) % TRACKS.length, 1);
  });
  // Only one of them ever sounds. A video with sound takes over, however it was started. Media events do not bubble,
  // so listen on the way down.
  const videoHeard = (event: Event) => {
    const video = event.target;
    if (!(video instanceof HTMLVideoElement) || !audible(video) || !on) return;
    turnOff();
    held = true;
  };
  const videoStopped = (event: Event) => {
    if (event.target instanceof HTMLVideoElement && !event.target.muted) comeBack();
  };
  document.addEventListener('play', videoHeard, true);
  document.addEventListener('volumechange', videoHeard, true);
  document.addEventListener('pause', videoStopped, true);
  document.addEventListener('ended', videoStopped, true);
  document.addEventListener('input', (event) => {
    const slider = event.target;
    if (!(slider instanceof HTMLInputElement) || !slider.matches('[data-volume]')) return;
    volume = Number(slider.value);
    if (on) ramp(master, level(), 0.05);
    try {
      localStorage.setItem(VOLUME_KEY, String(volume));
    } catch {}
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || find('[data-sound-panel]')?.hidden !== false) return;
    openPanel(false);
    find('[data-volume-button]')!.focus();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) animate();
  });
  // The line takes the theme's accent colour.
  new MutationObserver(() => {
    animate();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('astro:after-swap', () => {
    show();
    comeBack();
  });
  still.addEventListener('change', show);
  show();
}
