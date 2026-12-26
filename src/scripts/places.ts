// The place viewer. A place opens as its still picture; the six sides are fetched when somebody first turns it,
// or picks it, and drawn as a cube around the eye. Where the browser cannot draw that, the stills remain.
import { fullScreen } from './fullscreen';

// The still is 1280 by 720 and 100 degrees wide.
const REACH = 640 / Math.tan((50 * Math.PI) / 180);

// The pictures are numbered front, right, back, left, up, down. These are their places on a WebGL cube.
const SIDES = ['POSITIVE_Z', 'POSITIVE_X', 'NEGATIVE_Z', 'NEGATIVE_X', 'POSITIVE_Y', 'NEGATIVE_Y'] as const;

// One triangle over the whole canvas. Each point looks along its own line from the eye into the cube.
const POINTS = `attribute vec2 at; varying vec2 p; void main() { p = at; gl_Position = vec4(at, 0.0, 1.0); }`;
const COLOURS = `precision highp float; varying vec2 p; uniform vec2 reach, angle; uniform samplerCube room;
void main() {
  vec3 ray = vec3(p * reach, -1.0);
  float a = angle.x, b = angle.y;
  ray = vec3(ray.x, ray.y * cos(b) - ray.z * sin(b), ray.y * sin(b) + ray.z * cos(b));
  ray = vec3(ray.x * cos(a) - ray.z * sin(a), ray.y, ray.x * sin(a) + ray.z * cos(a));
  gl_FragColor = textureCube(room, vec3(ray.xy, -ray.z));
}`;

/** A canvas that draws one place from six pictures, or nothing where there is no WebGL. */
function viewer() {
  const canvas = document.createElement('canvas');
  canvas.className = 'places-view';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl');
  if (!gl) return;
  const program = gl.createProgram()!;
  for (const [kind, source] of [[gl.VERTEX_SHADER, POINTS], [gl.FRAGMENT_SHADER, COLOURS]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const reach = gl.getUniformLocation(program, 'reach');
  const angle = gl.getUniformLocation(program, 'angle');
  let shown: HTMLImageElement[] | undefined;
  return {
    canvas,
    draw(pictures: HTMLImageElement[], width: number, height: number, far: number, yaw: number, pitch: number) {
      const dense = Math.min(devicePixelRatio, 2);
      if (canvas.width !== Math.round(width * dense) || canvas.height !== Math.round(height * dense)) {
        canvas.width = Math.round(width * dense);
        canvas.height = Math.round(height * dense);
      }
      if (shown !== pictures) {
        shown = pictures;
        pictures.forEach((picture, i) => gl.texImage2D(gl[`TEXTURE_CUBE_MAP_${SIDES[i]}`], 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture));
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(reach, width / 2 / far, height / 2 / far);
      gl.uniform2f(angle, (yaw * Math.PI) / 180, (pitch * Math.PI) / 180);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

function bind(root: HTMLElement) {
  const $ = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const stage = $<HTMLElement>('[data-stage]');
  const hint = $<HTMLElement>('[data-hint]');
  const picks = [...root.querySelectorAll<HTMLButtonElement>('[data-pick]')];
  const figures = [...root.querySelectorAll<HTMLElement>('[data-place]')];
  const loaded = new Map<string, HTMLImageElement[] | 'loading'>();
  let view: ReturnType<typeof viewer>;
  let place = figures[0].dataset.place!;
  let yaw = 0, pitch = 0, far = REACH;
  let held: { x: number; y: number } | undefined;

  // Matches the still, which covers the stage whatever its shape. Without all six sides the still is left showing.
  function draw() {
    far = REACH * Math.max(stage.clientWidth / 1280, stage.clientHeight / 720);
    const pictures = loaded.get(place);
    if (typeof pictures !== 'object') return view?.canvas.remove();
    view ??= viewer();
    if (!view) {
      hint.textContent = 'This browser can only show the still picture';
      hint.hidden = false;
      stage.style.cursor = 'default';
      return;
    }
    if (!view.canvas.isConnected) stage.append(view.canvas);
    view.draw(pictures, stage.clientWidth, stage.clientHeight, far, yaw, pitch);
  }

  async function sides() {
    const wanted = place;
    if (loaded.has(wanted)) return;
    loaded.set(wanted, 'loading');
    const pictures = SIDES.map((_, i) => {
      const picture = new Image();
      picture.src = `/media/places/${wanted}-${i}.webp`;
      return picture;
    });
    try {
      await Promise.all(pictures.map((p) => p.decode()));
    } catch {
      loaded.delete(wanted);
      return;
    }
    loaded.set(wanted, pictures);
    draw();
  }

  function turn(across: number, down: number) {
    yaw = (yaw + across) % 360;
    pitch = Math.max(-35, Math.min(35, pitch + down));
    hint.hidden = true;
    sides();
    draw();
  }

  function pick(id: string) {
    place = id;
    yaw = pitch = 0;
    for (const button of picks) button.setAttribute('aria-pressed', String(button.dataset.pick === id));
    for (const figure of figures) {
      const on = figure.dataset.place === id;
      figure.toggleAttribute('data-on', on);
      if (!on) continue;
      $('[data-name].truncate').textContent = figure.dataset.name!;
      $('p[data-line]').textContent = figure.dataset.line!;
    }
    draw();
    sides();
  }

  for (const button of picks) button.addEventListener('click', () => pick(button.dataset.pick!));
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    held = { x: e.clientX, y: e.clientY };
    stage.setPointerCapture(e.pointerId);
    sides();
  });
  stage.addEventListener('pointermove', (e) => {
    if (!held) return;
    const each = 180 / Math.PI / far;
    // The picture follows the finger.
    turn((held.x - e.clientX) * each, (e.clientY - held.y) * each);
    held = { x: e.clientX, y: e.clientY };
  });
  for (const end of ['pointerup', 'pointercancel']) stage.addEventListener(end, () => (held = undefined));
  const keys: Record<string, [number, number]> = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] };
  stage.addEventListener('keydown', (e) => {
    const by = keys[e.key];
    if (!by) return;
    e.preventDefault();
    turn(...by);
  });
  fullScreen($<HTMLElement>('[data-box]'), root.querySelectorAll<HTMLButtonElement>('[data-full]'));
  const resized = new ResizeObserver(draw);
  resized.observe(stage);
  document.addEventListener('astro:before-swap', () => resized.disconnect(), { once: true });
}

document.addEventListener('astro:page-load', () => {
  const root = document.querySelector<HTMLElement>('[data-places]');
  if (!root || root.dataset.bound) return;
  root.dataset.bound = '1';
  bind(root);
});
