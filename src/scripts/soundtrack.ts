// The optional site soundtrack. Off until a visitor turns it on, and nothing is fetched before that.
// The script runs once per visit, so the music carries on between pages; only the header buttons are replaced.
// Each file is matched to the promo video's loudness, so the middle of the slider (gain 1) sounds like the video at full volume.
const TRACKS = [1, 2, 3, 4].map((n) => `/media/music/track-${n}.m4a`);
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

function turnOn() {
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
  ramp(master, level(), 0.8);
  if (!current) start(index, 0.8);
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

// The line is two threads, like the two leaves of the logo. Low, middle and high parts of the music each bend it in their
// own slow wave. It eases flat when the music stops, and nothing is drawn while it is off or the tab is hidden.
const BANDS = [[1, 8], [8, 48], [48, 180]];
const energy = [0, 0, 0];
const peak = [60, 40, 20];
const bins = new Uint8Array(512);
let presence = 0; // 0 flat, 1 fully moving
let phase = 0;
let last = 0;
let colour = '';

function draw(time: number) {
  frame = 0;
  const canvas = document.querySelector<HTMLCanvasElement>('[data-sound-line]');
  if (!canvas || document.hidden) return;
  const ratio = window.devicePixelRatio || 1;
  const width = 48;
  const height = 20;
  if (canvas.width !== Math.round(width * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const g = canvas.getContext('2d')!;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, width, height);
  colour ||= getComputedStyle(canvas).color;

  const step = Math.min(64, last ? time - last : 16);
  last = time;
  const moving = !still.matches;
  presence = moving ? presence + ((on ? 1 : 0) - presence) * Math.min(1, step / 220) : 0.5;
  if (moving && analyser) {
    analyser.getByteFrequencyData(bins);
    BANDS.forEach(([from, to], i) => {
      let sum = 0;
      for (let b = from; b < to; b++) sum += bins[b];
      const mean = sum / (to - from);
      // Measured against its own recent loudest, so quiet tracks move the line as much as loud ones.
      peak[i] = Math.max(mean, peak[i] * 0.999, 20);
      const target = mean / peak[i];
      energy[i] += (target ** 3 - energy[i]) * Math.min(1, step / (target ** 3 > energy[i] ? 90 : 320));
    });
    phase += step / 1000;
  } else energy.fill(0.5);

  g.strokeStyle = colour;
  g.lineCap = 'round';
  for (const [offset, thickness, alpha] of [[1.7, 1, 0.4], [0, 1.75, 1]]) {
    g.lineWidth = thickness;
    g.globalAlpha = alpha;
    g.beginPath();
    for (let x = 2; x <= width - 2; x += 1) {
      const t = (x - 2) / (width - 4);
      const bend =
        energy[0] * 4.6 * Math.sin(t * 6.3 - phase * 1.7 + offset) +
        energy[1] * 2.6 * Math.sin(t * 11 + phase * 2.3 + offset * 1.6) +
        energy[2] * 1.3 * Math.sin(t * 19 - phase * 3.4 + offset * 2.2);
      const y = height / 2 + Math.sin(Math.PI * t) * presence * bend;
      x === 2 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.stroke();
  }
  if (moving && (on || presence > 0.02)) frame = requestAnimationFrame(draw);
}

function animate() {
  cancelAnimationFrame(frame);
  last = 0;
  frame = requestAnimationFrame(draw);
}

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector);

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
  toggle.setAttribute('aria-pressed', String(on));
  toggle.title = on ? 'Turn the music off' : 'Turn on music';
  toggle.dataset.on = on ? '1' : '';
  find('.sound-next')!.hidden = !on;
  find('[data-sound-volume]')!.hidden = !on;
  find<HTMLInputElement>('[data-volume]')!.value = String(volume);
  if (!on) openPanel(false);
  if (analyser) animate();
}

if ('AudioContext' in window) {
  document.addEventListener('click', (event) => {
    const target = event.target as Element;
    if (target.closest('[data-volume-button]')) openPanel(find('[data-sound-panel]')!.hidden);
    else if (!target.closest('[data-sound-panel]')) openPanel(false);
    if (target.closest('[data-sound-toggle]')) on ? turnOff() : turnOn();
    else if (target.closest('[data-sound-next]') && on) start((index + 1) % TRACKS.length, 1);
  });
  // A video with sound takes over. Media events do not bubble, so listen on the way down.
  const videoHeard = (event: Event) => {
    const video = event.target;
    if (video instanceof HTMLVideoElement && !video.paused && !video.muted && video.volume > 0) turnOff();
  };
  document.addEventListener('play', videoHeard, true);
  document.addEventListener('volumechange', videoHeard, true);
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
    if (!document.hidden && analyser) animate();
  });
  // The line takes the theme's accent colour.
  new MutationObserver(() => {
    colour = '';
    if (analyser) animate();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('astro:after-swap', () => {
    colour = '';
    show();
  });
  still.addEventListener('change', show);
  show();
}
