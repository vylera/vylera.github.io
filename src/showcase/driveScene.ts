// The drive swap: the app's own server on a bench, a dead drive and a spare. Loaded only when a visitor asks for it.
import * as THREE from 'three'
import { face, largeServer, m, words, type DriveState } from './app/cases/dataprops'
import { releaseRoom } from './app/places/release'

export type Bay = DriveState | 'out'
export interface State {
  bays: Bay[]
  spare: boolean
  /** How far the spare has been filled in, 0 to 100, while it rebuilds. */
  rebuilt: number
  message: string
  health: 'healthy' | 'degraded' | 'rebuilding' | 'offline'
}

const BAYS = 8
const FAILED = 3

export function driveScene(canvas: HTMLCanvasElement, still: boolean, changed: (s: State) => void) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  // Shadows are drawn again only when something has moved, not for a blinking lamp.
  renderer.shadowMap.autoUpdate = false

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x121411)
  scene.add(new THREE.HemisphereLight(0xa9bccb, 0x1d1a16, 1.5))
  const key = new THREE.DirectionalLight(0xffe2bd, 2.4)
  key.position.set(-0.7, 1.4, 1.1)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -0.7, right: 0.7, top: 0.7, bottom: -0.7, near: 0.2, far: 4 })
  key.shadow.bias = -0.0005
  const rim = new THREE.DirectionalLight(0x6fa8c8, 1.1)
  rim.position.set(1.2, 0.5, -0.8)
  scene.add(key, rim)

  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 1.1), new THREE.MeshStandardMaterial({ color: 0x4a3d31, roughness: 0.75 }))
  bench.position.set(0, -0.026, 0.1)
  bench.receiveShadow = true
  scene.add(bench)

  const states: DriveState[] = Array.from({ length: BAYS }, (_, i) => (i === FAILED ? 'failed' : 'ok'))
  const server = largeServer('FILES', states)
  scene.add(server.group)

  // The spare is one of the server's own drives, copied before anything moves. Its lamp is dark on the bench.
  const sled = (i: number) => server.movers[`sled${i + 1}`].object
  const loose = (from: number) => {
    // A moving part points back at itself from userData, which cannot be copied, so it is set aside meanwhile.
    const kept: [THREE.Object3D, THREE.Object3D['userData']][] = []
    sled(from).traverse((o) => {
      kept.push([o, o.userData])
      o.userData = {}
    })
    const copy = sled(from).clone()
    for (const [o, data] of kept) o.userData = data
    copy.traverse((o) => {
      if (o.name.startsWith('light-')) (o as THREE.Mesh).material = m.lampOff
    })
    return copy
  }
  const spare = loose(0)
  const SPARE = new THREE.Vector3(0.17, 0.038, 0.55)
  const REMOVED = new THREE.Vector3(-0.17, 0.038, 0.55)
  spare.position.copy(SPARE)
  scene.add(spare)
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh && o !== bench) o.castShadow = o.receiveShadow = true
  })
  const tag = (text: string, x: number) => {
    const label = face(scene, 0.13, 0.03, words(256, 60, [text], '#e8e4da', '#22262b'), x, 0.001, 0.63)
    label.position.z = 0.615
    label.rotation.x = -Math.PI / 2
  }
  tag('SPARE', SPARE.x)
  tag('REMOVED', REMOVED.x)

  // The server's own screen says what state the array is in.
  const panel = document.createElement('canvas')
  panel.width = 512
  panel.height = 128
  const picture = new THREE.CanvasTexture(panel)
  picture.colorSpace = THREE.SRGBColorSpace
  const screen = face(scene, 0.42, 0.105, picture, 0, 0.27, 0.05)
  screen.material.toneMapped = false
  for (const x of [-0.17, 0.17]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.05, 0.012), m.shade)
    post.position.set(x, 0.198, 0.045)
    scene.add(post)
  }

  const bays: Bay[] = [...states]
  let hasSpare = true
  let rebuilt = 0
  let message = 'Bay 4 shows a red light. Take that drive out, then fit the spare.'
  let carried: THREE.Object3D | undefined
  let removed = false

  const health = (): State['health'] => {
    const missing = bays.filter((b) => b !== 'ok').length
    if (missing === 0) return 'healthy'
    if (missing > 1) return 'offline'
    return bays.includes('busy') ? 'rebuilding' : 'degraded'
  }
  const state = (): State => ({ bays: [...bays], spare: hasSpare, rebuilt, message, health: health() })

  function draw() {
    const now = health()
    const [title, detail, colour] = {
      healthy: ['HEALTHY', 'All 8 drives working', '#4ee08a'],
      degraded: ['DEGRADED', '1 drive missing or failed', '#efa53a'],
      rebuilding: [`REBUILDING ${rebuilt}%`, 'Keep every other drive in', '#efa53a'],
      offline: ['OFFLINE', 'The files cannot be read', '#ff5a48'],
    }[now]
    const g = panel.getContext('2d')!
    g.fillStyle = '#0d1114'
    g.fillRect(0, 0, 512, 128)
    g.fillStyle = colour
    g.fillRect(0, 0, 12, 128)
    g.font = '700 52px "Source Sans 3 Variable", sans-serif'
    g.fillText(title, 34, 62)
    g.fillStyle = '#c2ccd6'
    g.font = '400 30px "Source Sans 3 Variable", sans-serif'
    g.fillText(detail, 34, 104)
    picture.needsUpdate = true
  }

  // Lamps show the array, not only the drive: with two gone, the others have nothing to serve.
  function light() {
    const down = health() === 'offline'
    bays.forEach((b, i) => {
      if (b === 'empty') server.setDrive(i, 'empty')
      else if (b !== 'out') server.setDrive(i, down && b === 'ok' ? 'failed' : b)
    })
  }

  let dirty = true
  const tell = () => {
    light()
    draw()
    dirty = true
    changed(state())
  }

  // One movement at a time, so a second tap cannot leave a drive half way.
  let moving = false
  const tweens: ((dt: number) => boolean)[] = []
  const wait = (seconds: number) =>
    new Promise<void>((done) => {
      let left = still ? 0 : seconds
      tweens.push((dt) => (left -= dt) <= 0 && (done(), true))
    })
  const carry = (object: THREE.Object3D, to: THREE.Vector3, seconds = 0.6) =>
    new Promise<void>((done) => {
      const from = object.position.clone()
      let t = 0
      tweens.push((dt) => {
        t = still ? 1 : Math.min(1, t + dt / seconds)
        const e = t * t * (3 - 2 * t)
        object.position.lerpVectors(from, to, e)
        object.position.y += Math.sin(Math.PI * e) * 0.09
        dirty = true
        return t === 1 && (done(), true)
      })
    })

  const front = (i: number) => sled(i).position.clone().setZ(0.29 + 0.15)

  async function pull(i: number) {
    const was = bays[i]
    server.movers[`latch${i + 1}`].set(1)
    await wait(0.2)
    server.pullDrive(i)
    await wait(0.35)
    if (was === 'failed' && !removed) {
      // The dead drive goes to the bench, which leaves its bay free.
      carried = loose(i)
      carried.position.copy(front(i))
      scene.add(carried)
      bays[i] = 'empty'
      tell()
      await carry(carried, REMOVED)
      removed = true
      message = 'The bay is empty. Fit the spare.'
    } else {
      bays[i] = 'out'
      message = health() === 'offline'
        ? `That drive in bay ${i + 1} was working. Two are now missing and the files are offline. Put it back.`
        : `Bay ${i + 1} was working. The array is running without it. Put it back.`
    }
    tell()
  }

  async function push(i: number) {
    server.insertDrive(i)
    await wait(0.35)
    server.movers[`latch${i + 1}`].set(0)
    bays[i] = i === FAILED && !hasSpare ? (rebuilt === 100 ? 'ok' : 'busy') : 'ok'
    message = health() === 'healthy' ? 'All eight drives are working again.'
      : bays.includes('busy') ? 'Back in. The rebuild carries on.'
      : 'Back in. Bay 4 still needs a good drive.'
    tell()
  }

  async function fit() {
    if (!hasSpare) return
    if (bays[FAILED] !== 'empty') {
      message = 'There is no empty bay yet. Take out the drive with the red light.'
      return tell()
    }
    hasSpare = false
    await carry(spare, front(FAILED))
    scene.remove(spare)
    bays[FAILED] = 'busy'
    server.setDrive(FAILED, 'busy')
    server.insertDrive(FAILED)
    await wait(0.35)
    server.movers[`latch${FAILED + 1}`].set(0)
    message = 'The spare is in. Its amber light blinks while the data is rebuilt onto it.'
    tell()
  }

  async function act(what: number | 'spare') {
    if (moving) return
    moving = true
    if (what === 'spare') await fit()
    else if (bays[what] === 'out') await push(what)
    else if (bays[what] === 'empty') await fit()
    else await pull(what)
    moving = false
  }

  // Looking: a drag turns the bench a little; a tap works whatever is under it.
  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 10)
  const look = new THREE.Vector3(0, 0.1, 0.25)
  let turn = 0.2
  function aim() {
    const distance = Math.max(1.22, 1.42 / camera.aspect)
    camera.position.set(Math.sin(turn) * distance, look.y + distance * 0.42, look.z + Math.cos(turn) * distance)
    camera.lookAt(look)
    dirty = true
  }
  function size() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    aim()
  }

  const ray = new THREE.Raycaster()
  function under(e: PointerEvent): number | 'spare' | undefined {
    const box = canvas.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1), camera)
    const targets = [...bays.map((_, i) => sled(i)), ...(hasSpare ? [spare] : [])]
    let hit: THREE.Object3D | null = ray.intersectObjects(scene.children, true).find((h) => h.object.visible)?.object ?? null
    for (; hit; hit = hit.parent) {
      if (hit === spare && hasSpare) return 'spare'
      const i = targets.indexOf(hit)
      if (i >= 0 && i < BAYS) return bays[i] === 'empty' ? undefined : i
    }
    // An empty bay has nothing to hit but the hole itself.
    const empty = bays.indexOf('empty')
    if (empty >= 0) {
      const at = sled(empty).position.clone().setZ(0.29)
      if (ray.ray.distanceToPoint(at) < 0.04) return empty
    }
  }

  let down: { x: number; y: number; turn: number; dragged: boolean } | undefined
  canvas.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, turn, dragged: false }
  })
  canvas.addEventListener('pointermove', (e) => {
    if (down) {
      const dx = e.clientX - down.x
      if (Math.abs(dx) > 6) down.dragged = true
      if (down.dragged) {
        turn = THREE.MathUtils.clamp(down.turn - dx / 300, -0.7, 0.7)
        aim()
      }
    } else canvas.style.cursor = under(e) === undefined ? 'grab' : 'pointer'
  })
  canvas.addEventListener('pointerup', (e) => {
    const tap = down && !down.dragged && Math.abs(e.clientY - down.y) < 8
    down = undefined
    const what = tap ? under(e) : undefined
    if (what !== undefined) act(what)
  })
  canvas.addEventListener('pointercancel', () => (down = undefined))

  // Nothing is drawn unless something changed, and nothing runs while the bench is off screen.
  let frame = 0
  let last = 0
  let blink = 0
  let rebuildFor = 0
  function step(time: number) {
    frame = requestAnimationFrame(step)
    const dt = Math.min(0.1, (time - last) / 1000 || 0)
    last = time
    for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i](dt)) tweens.splice(i, 1)
    if (bays[FAILED] === 'busy' && health() === 'rebuilding') {
      rebuildFor += dt
      const percent = Math.min(100, Math.floor((rebuildFor / (still ? 2 : 9)) * 100))
      if (percent !== rebuilt) {
        rebuilt = percent
        if (rebuilt === 100) {
          bays[FAILED] = 'ok'
          message = 'Rebuilt. The array is healthy again.'
        }
        tell()
      }
    }
    // With reduced motion, lamps are stepped whole seconds, which leaves every one lit and steady.
    server.tick(still ? 1 : dt)
    blink += dt
    const blinking = !still && bays.some((b) => b === 'busy' || b === 'failed' || b === 'out')
    const sliding = tweens.length > 0
    if (dirty || sliding || (blinking && blink > 0.12)) {
      renderer.shadowMap.needsUpdate = dirty || sliding
      renderer.render(scene, camera)
      dirty = false
      blink = 0
    }
  }

  const resized = new ResizeObserver(size)
  resized.observe(canvas)
  const seen = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame)
    last = 0
    dirty = true
    if (entry.isIntersecting) frame = requestAnimationFrame(step)
  })
  size()
  seen.observe(canvas)
  tell()

  return {
    act,
    dispose() {
      cancelAnimationFrame(frame)
      resized.disconnect()
      seen.disconnect()
      releaseRoom(scene)
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
