// The optional site soundtrack. Off until a visitor turns it on, and nothing is fetched before that.
// The script runs once per visit, so the music carries on between pages; only the header buttons are replaced.
const TRACKS = ['/media/music/track-1.m4a', '/media/music/track-2.m4a', '/media/music/track-3.m4a'];
const LEVEL = 0.6; // the files themselves are matched and quiet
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
    master = ctx.createGain();
    analyser.connect(master).connect(ctx.destination);
  }
  on = true;
  window.clearTimeout(pauseTimer);
  ctx.resume();
  master.gain.value = 0;
  ramp(master, LEVEL, 0.8);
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

function draw(time: number) {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-sound-line]');
  if (!canvas || !on) return;
  const g = canvas.getContext('2d')!;
  const { width, height } = canvas;
  let level = 0.03;
  if (!still.matches) {
    const samples = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(samples);
    level = Math.sqrt(samples.reduce((sum, s) => sum + ((s - 128) / 128) ** 2, 0) / samples.length);
  }
  smooth += (level - smooth) * 0.08;
  const reach = Math.min(height * 0.38, height * 0.08 + smooth * height * 6);
  const phase = still.matches ? 0 : time / 700;
  g.clearRect(0, 0, width, height);
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.strokeStyle = getComputedStyle(canvas).color;
  g.beginPath();
  for (let x = 3; x <= width - 3; x += 2) {
    const t = x / width;
    const y = height / 2 + Math.sin(Math.PI * t) * reach * (Math.sin(t * 8 - phase) * 0.75 + Math.sin(t * 15 + phase * 0.6) * 0.25);
    x === 3 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.stroke();
  if (!still.matches) frame = requestAnimationFrame(draw);
}
let smooth = 0;

function show() {
  const toggle = document.querySelector<HTMLButtonElement>('[data-sound-toggle]');
  if (!toggle) return;
  toggle.hidden = false;
  toggle.setAttribute('aria-pressed', String(on));
  toggle.title = on ? 'Turn the music off' : 'Turn on music';
  toggle.dataset.on = on ? '1' : '';
  document.querySelector<HTMLButtonElement>('[data-sound-next]')!.hidden = !on;
  cancelAnimationFrame(frame);
  if (on) frame = requestAnimationFrame(draw);
}

if ('AudioContext' in window) {
  document.addEventListener('click', (event) => {
    const target = event.target as Element;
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
  document.addEventListener('astro:after-swap', show);
  still.addEventListener('change', show);
  show();
}
