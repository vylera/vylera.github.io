/**
 * Data center and physical security props, seen up close or worked: doors that open, drives that pull out, lamps that
 * show a state. Each is a group standing on its own origin (the middle of its foot, or of its back for a thing that
 * hangs on a wall), facing +z. `tick(dt)` moves whatever moves. Parts that never move are joined per material, so a
 * prop costs a handful of draws. The shapes were sketched with Gemini and rebuilt here.
 */
import * as THREE from 'three'
import { shared } from '../places/release'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const solid = (color: number, roughness = 0.6, metalness = 0.2) => new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true })
const glassy = (color: number, opacity: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.12, metalness: 0.1, transparent: true, opacity, depthWrite: false })
const lit = (color: number) => new THREE.MeshBasicMaterial({ color })

export const m = shared({
  dark: solid(0x2a3038), slate: solid(0x3f4a57), steel: solid(0x8b99a8, 0.4, 0.6), bright: solid(0xc2ccd6, 0.3, 0.7),
  white: solid(0xd0d7df), brown: solid(0x5c5349), tan: solid(0x9b8d7a), wood: solid(0x7a624a), glass: glassy(0x98b6cc, 0.28),
  warmGlass: glassy(0xaca496, 0.22), blue: solid(0x3c6f9c), amber: solid(0xc48a3a), green: solid(0x3f8f66), brass: solid(0xb89650, 0.4, 0.7),
  lampOk: lit(0x4ee08a), lampWarn: lit(0xefa53a), lampFail: lit(0xff5a48), lampOff: lit(0x3a4148),
  // Mid tones for equipment seen close: modern gear is graphite and silver, old gear brown, tan and cream.
  graphite: solid(0x596673, 0.5, 0.35), frame: solid(0x6b7784, 0.45, 0.45), shade: solid(0x39424c, 0.75, 0.15),
  rubber: solid(0x454d57, 0.85, 0.05), cream: solid(0xd8d0bd), gold: solid(0xd2ae5a, 0.35, 0.75),
  tinted: glassy(0x5f95c2, 0.42), red: solid(0xb4463e), orange: solid(0xcc7038), yellow: solid(0xd4a93f), pcb: solid(0x2f7a58, 0.65, 0.1),
})

type V = [number, number, number]
const unit = new THREE.BoxGeometry(1, 1, 1)

/** A box of the given size with its middle at the given place. */
export function box(into: THREE.Object3D, [w, h, d]: V, material: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(unit, material)
  mesh.scale.set(w, h, d)
  mesh.position.set(x, y, z)
  into.add(mesh)
  return mesh
}
export function cyl(into: THREE.Object3D, r: number, h: number, material: THREE.Material, x = 0, y = 0, z = 0, rx = 0, rz = 0, sides = 8) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, sides), material)
  mesh.position.set(x, y, z)
  mesh.rotation.set(rx, 0, rz)
  into.add(mesh)
  return mesh
}

// Every plain opaque colour is baked into the corners of its pieces, so a group costs one draw for its painted parts
// and one for its metal, however many colours it has.
const painted = (roughness: number, metalness: number) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness, flatShading: true })
const matte = painted(0.6, 0.18), shiny = painted(0.42, 0.55)
const bakes = (m_: THREE.Material): m_ is THREE.MeshStandardMaterial => m_ instanceof THREE.MeshStandardMaterial && !m_.transparent && !m_.map

/** Join a group's own plain meshes. Groups inside it (the parts that move) are left alone. */
export function fuse<T extends THREE.Object3D>(group: T): T {
  const by = new Map<THREE.Material, THREE.Mesh[]>()
  for (const child of group.children) {
    if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh || child.userData.keep) continue
    const own = child.material as THREE.Material
    const into = own === matte || own === shiny || !bakes(own) ? own : own.metalness > 0.3 ? shiny : matte
    by.set(into, [...(by.get(into) ?? []), child])
  }
  for (const [material, meshes] of by) {
    // A piece on its own keeps its own material.
    if (meshes.length < 2) continue
    const parts = meshes.map((mesh) => {
      mesh.updateMatrix()
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
      const own = mesh.material as THREE.MeshStandardMaterial
      if ((material === matte || material === shiny) && own !== material) {
        const colors = new Float32Array(g.attributes.position.count * 3)
        for (let i = 0; i < colors.length; i += 3) own.color.toArray(colors, i)
        g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      }
      return g.applyMatrix4(mesh.matrix)
    })
    group.add(new THREE.Mesh(mergeGeometries(parts), material))
    for (const mesh of meshes) group.remove(mesh)
    for (const part of parts) part.dispose()
  }
  return group
}
const sub = (into: THREE.Object3D, x = 0, y = 0, z = 0) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  into.add(g)
  return g
}

/** A flat face with something drawn on it, lit by itself. */
export function face(into: THREE.Object3D, w: number, h: number, map: THREE.Texture, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map }))
  mesh.position.set(x, y, z)
  into.add(mesh)
  return mesh
}
export function words(w: number, h: number, lines: string[], back: string, ink: string) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  g.fillStyle = back
  g.fillRect(0, 0, w, h)
  g.fillStyle = ink
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const size = Math.floor(h / (lines.length + 1.2))
  g.font = `700 ${size}px "Source Sans 3 Variable", sans-serif`
  lines.forEach((t, i) => g.fillText(t, w / 2, (h * (i + 1)) / (lines.length + 1), w - 12))
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

const shapes = new Map<string, THREE.BufferGeometry>()
/** A box with its edges taken off, for the parts whose outline is seen close. */
export function bev(into: THREE.Object3D, [w, h, d]: V, material: THREE.Material, x = 0, y = 0, z = 0, r = 0.006) {
  r = Math.min(r, Math.min(w, h, d) * 0.3)
  const key = [w, h, d, r].join()
  let shape = shapes.get(key)
  if (!shape) shapes.set(key, (shape = new RoundedBoxGeometry(w, h, d, 1, r)))
  const mesh = new THREE.Mesh(shape, material)
  mesh.position.set(x, y, z)
  into.add(mesh)
  return mesh
}

/** A slotted screw head lying on a face that looks along +z, +x or +y. */
export function screw(into: THREE.Object3D, x: number, y: number, z: number, axis: 'x' | 'y' | 'z' = 'z', r = 0.005, head: THREE.Material = m.bright) {
  cyl(into, r, 0.003, head, x, y, z, axis === 'z' ? Math.PI / 2 : 0, axis === 'x' ? Math.PI / 2 : 0, 6)
  const slot: V = axis === 'z' ? [r * 1.3, r * 0.3, 0.001] : axis === 'x' ? [0.001, r * 0.3, r * 1.3] : [r * 1.3, 0.001, r * 0.3]
  box(into, slot, m.shade, x + (axis === 'x' ? Math.sign(x || 1) * 0.0018 : 0), y + (axis === 'y' ? 0.0018 : 0), z + (axis === 'z' ? 0.0018 : 0))
}

/** A grid of vent slots, `cols` by `rows`, centred on a face that looks along the named axis. */
export function slots(into: THREE.Object3D, x: number, y: number, z: number, cols: number, rows: number, dx: number, dy: number, w: number, h: number, axis: 'x' | 'y' | 'z' = 'z', material: THREE.Material = m.shade) {
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const a = (c - (cols - 1) / 2) * dx, b = (r - (rows - 1) / 2) * dy
    if (axis === 'z') box(into, [w, h, 0.0016], material, x + a, y + b, z)
    else if (axis === 'x') box(into, [0.0016, h, w], material, x, y + b, z + a)
    else box(into, [w, 0.0016, h], material, x + a, y, z + b)
  }
}

/** A network port facing +z: a metal lip round a hole, the latch notch below and the gold contacts above. */
export function port(into: THREE.Object3D, x: number, y: number, z: number, s = 1) {
  const w = 0.016 * s, h = 0.013 * s, t = 0.0022 * s
  box(into, [w, h, 0.002], m.shade, x, y, z + 0.001)
  for (const k of [-1, 1]) {
    box(into, [t, h + t * 2, 0.005], m.bright, x + k * (w + t) / 2, y, z + 0.0025)
    box(into, [w, t, 0.005], m.bright, x, y + k * (h + t) / 2, z + 0.0025)
  }
  box(into, [w * 0.45, h * 0.24, 0.001], m.rubber, x, y - h * 0.34, z + 0.0026)
  box(into, [w * 0.7, h * 0.16, 0.001], m.gold, x, y + h * 0.3, z + 0.0026)
}

/** A plug pushed into a port at the same place. Returns where its cable starts. */
export function plug(into: THREE.Object3D, x: number, y: number, z: number, boot: THREE.Material, s = 1): V {
  box(into, [0.014 * s, 0.011 * s, 0.012 * s], m.white, x, y, z + 0.008 * s)
  bev(into, [0.015 * s, 0.013 * s, 0.018 * s], boot, x, y, z + 0.022 * s, 0.003)
  box(into, [0.006 * s, 0.002 * s, 0.018 * s], boot, x, y + 0.008 * s, z + 0.014 * s).rotation.x = -0.18
  return [x, y, z + 0.03 * s]
}

/** A cable through the given points, bending smoothly. */
export function cable(into: THREE.Object3D, points: V[], material: THREE.Material, r = 0.004) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal')
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, points.length * 7, r, 6), material)
  mesh.userData.cable = true
  into.add(mesh)
  return mesh
}

/** A three-pin power inlet facing +z. */
export function socket(into: THREE.Object3D, x: number, y: number, z: number, s = 1) {
  bev(into, [0.038 * s, 0.03 * s, 0.006], m.graphite, x, y, z + 0.003, 0.002)
  box(into, [0.028 * s, 0.02 * s, 0.001], m.shade, x, y, z + 0.0062)
  for (const [a, b] of [[-0.007, -0.003], [0.007, -0.003], [0, 0.004]]) box(into, [0.003 * s, 0.007 * s, 0.002], m.gold, x + a * s, y + b * s, z + 0.007)
}

const SHEET = 1024
const labels = new Map<string, THREE.PlaneGeometry>()
let sheet: { g: CanvasRenderingContext2D; material: THREE.MeshBasicMaterial; x: number; y: number; row: number } | undefined
/** A place for a picture of this size on the shared sheet, as texture coordinates of a plane. */
function onSheet(w: number, h: number, picture: CanvasImageSource) {
  if (!sheet) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SHEET
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    sheet = { g: canvas.getContext('2d')!, material: new THREE.MeshBasicMaterial({ map }), x: 0, y: 0, row: 0 }
  }
  if (sheet.x + w > SHEET) { sheet.x = 0; sheet.y += sheet.row; sheet.row = 0 }
  if (sheet.y + h > SHEET) return
  const { x, y } = sheet
  sheet.g.drawImage(picture, x, y, w, h)
  sheet.material.map!.needsUpdate = true
  sheet.x += w + 2
  sheet.row = Math.max(sheet.row, h + 2)
  const plane = new THREE.PlaneGeometry(1, 1), uv = plane.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / SHEET, 1 - (y + (1 - uv.getY(i)) * h) / SHEET)
  return plane
}
/** A printed label. The same words at the same shape share one place on the sheet. */
export function label(into: THREE.Object3D, w: number, h: number, lines: string[], x: number, y: number, z: number, back = '#e8ecf0', ink = '#2a3038') {
  const tall = Math.max(24, Math.round((256 * h) / w)), key = [tall, back, ink, ...lines].join('|')
  let plane = labels.get(key)
  if (!plane) {
    const picture = words(256, tall, lines, back, ink)
    plane = onSheet(256, tall, picture.image as HTMLCanvasElement)
    // The sheet is full: this one has a picture to itself.
    if (!plane) return face(into, w, h, picture, x, y, z)
    labels.set(key, plane)
    picture.dispose()
  }
  const mesh = new THREE.Mesh(plane, sheet!.material)
  mesh.scale.set(w, h, 1)
  mesh.position.set(x, y, z)
  into.add(mesh)
  return mesh
}

/** A picture drawn by hand onto a face. */
export function drawn(into: THREE.Object3D, w: number, h: number, pixels: number, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void, x: number, y: number, z: number, clear = false) {
  const canvas = document.createElement('canvas')
  canvas.width = pixels
  canvas.height = Math.round((pixels * h) / w)
  draw(canvas.getContext('2d')!, canvas.width, canvas.height)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const mesh = face(into, w, h, map, x, y, z)
  if (clear) { (mesh.material as THREE.MeshBasicMaterial).transparent = true; (mesh.material as THREE.MeshBasicMaterial).depthWrite = false }
  return mesh
}

/** Something that goes from 0 to 1 and back over a short time: a door, a drive, a tile. */
function slide(apply: (v: number) => void, seconds = 0.4) {
  let now = 0, want = 0
  apply(0)
  return {
    set: (v: number) => { want = THREE.MathUtils.clamp(v, 0, 1) },
    get: () => want,
    tick(dt: number) {
      if (now === want) return
      now += Math.sign(want - now) * Math.min(Math.abs(want - now), dt / seconds)
      apply(now * now * (3 - 2 * now))
    },
  }
}

export type MoveKind = 'hinge' | 'slide' | 'turn' | 'press' | 'spin'
/**
 * A part that moves. `object` has its origin on the hinge (or where the part rests) and carries this as
 * `userData.mover`. `from` and `to` are radians or metres from rest along `axis`; for a spin, `to` is radians a second
 * at full speed. `set` takes 0 to 1 from outside, and the owning prop's `tick` moves it there.
 */
export type Mover = {
  name: string; object: THREE.Object3D; kind: MoveKind; axis: 'x' | 'y' | 'z'; from: number; to: number
  set: (v: number) => void; value: () => number; tick: (dt: number) => void
}
export type Movers = Record<string, Mover>
export function mover(movers: Movers, name: string, object: THREE.Object3D, kind: MoveKind, axis: 'x' | 'y' | 'z', from: number, to: number, seconds = 0.25, apply?: (v: number) => void): Mover {
  const home = kind === 'slide' || kind === 'press' ? object.position[axis] : object.rotation[axis]
  let speed = 1
  const move = apply ?? ((v: number) => {
    const at = home + from + (to - from) * v
    if (kind === 'slide' || kind === 'press') object.position[axis] = at
    else object.rotation[axis] = at
  })
  const s = kind === 'spin'
    ? { set: (v: number) => { speed = v }, get: () => speed, tick: (dt: number) => { object.rotation[axis] += dt * to * speed } }
    : slide(move, seconds)
  const made: Mover = { name, object, kind, axis, from, to, set: s.set, value: s.get, tick: s.tick }
  object.name = name
  object.userData.mover = made
  return (movers[name] = made)
}
const run = (movers: Movers, dt: number) => { for (const k in movers) movers[k].tick(dt) }

export type Openable = { group: THREE.Group; movers?: Movers; setOpen: (v: number) => void; tick: (dt: number) => void }
/** A prop whose `setOpen` works the named movers together. */
const openable = (group: THREE.Group, movers: Movers, ...opens: string[]): Openable =>
  ({ group, movers, setOpen: (v) => opens.forEach((n) => movers[n].set(v)), tick: (dt) => run(movers, dt) })
/** A door on a left-hand hinge at x = `left`, swinging towards +z. */
export function hinged(group: THREE.Group, left: number, z: number, angle: number, make: (leaf: THREE.Group, movers: Movers) => void, name = 'door') {
  const leaf = sub(group, left, 0, z), movers: Movers = {}
  make(leaf, movers)
  fuse(leaf)
  fuse(group)
  mover(movers, name, leaf, 'hinge', 'y', 0, -angle, 0.4)
  return openable(group, movers, name)
}

/** Unit numbers, one above another, at the pitch `serverStack` fills a rack with. */
function unitNumbers(into: THREE.Object3D, x: number, z: number) {
  drawn(into, 0.017, 40 * 0.047, 32, (g, W, H) => {
    g.fillStyle = '#2f3740'
    g.fillRect(0, 0, W, H)
    g.fillStyle = '#e3e8ee'
    g.font = '700 17px sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (let u = 0; u < 40; u++) {
      const y = H - ((u + 0.5) * H) / 40
      g.fillText(String(u + 1), W / 2, y)
      g.fillRect(0, y + H / 80, W, 1)
    }
  }, x, 0.0585 + 20 * 0.047, z)
}

/** 1. A rack with a glass door, numbered rails and vented sides. */
export function glassRack(): Openable {
  const g = new THREE.Group(), w = 0.62, h = 2.02, d = 0.88, t = 0.032
  for (const y of [t / 2, h - t / 2]) bev(g, [w, t, d], m.graphite, 0, y, 0, 0.008)
  for (const s of [-1, 1]) {
    box(g, [t, h - t * 2, d], m.graphite, (s * (w - t)) / 2, h / 2)
    // A lift-off side panel with its vents, latch and screws.
    bev(g, [0.006, h - 0.14, d - 0.1], m.frame, s * (w / 2 + 0.001), h / 2)
    for (const y of [0.42, 1.6]) slots(g, s * (w / 2 + 0.0045), y, 0, 9, 12, 0.062, 0.026, 0.042, 0.009, 'x')
    bev(g, [0.008, 0.05, 0.028], m.shade, s * (w / 2 + 0.005), h / 2)
    for (const y of [0.1, h - 0.1]) for (const z of [-0.36, 0.36]) screw(g, s * (w / 2 + 0.005), y, z, 'x', 0.007)
  }
  box(g, [w - t * 2, h - t * 2, t], m.shade, 0, h / 2, -d / 2 + t / 2)
  // Cable entry with a brush in the roof.
  box(g, [0.3, 0.003, 0.08], m.shade, 0, h + 0.001, -0.3)
  slots(g, 0, h + 0.003, -0.3, 24, 1, 0.012, 0, 0.004, 0.07, 'y', m.rubber)
  // Four rails with three square holes to a unit; the front pair carry the unit numbers.
  for (const x of [-0.24, 0.24]) for (const z of [0.272, -d / 2 + 0.1]) {
    box(g, [0.025, h - t * 2, 0.018], m.bright, x, h / 2, z)
    for (let u = 0; u < 40; u++) for (const dy of [-0.0145, 0, 0.0145]) box(g, [0.007, 0.007, 0.001], m.shade, x + Math.sign(x) * 0.006, 0.082 + u * 0.047 + dy, z + 0.0095)
  }
  for (const x of [-0.2435, 0.2435]) unitNumbers(g, x - Math.sign(x) * 0.0005, 0.2825)
  const dw = w - t * 2, dh = h - t * 2
  return hinged(g, -w / 2 + t, d / 2 + 0.006, 1.65, (leaf, movers) => {
    for (const x of [0.019, dw - 0.019]) bev(leaf, [0.038, dh, 0.022], m.graphite, x, h / 2, 0.011)
    for (const y of [h / 2 + dh / 2 - 0.019, h / 2 - dh / 2 + 0.019]) bev(leaf, [dw - 0.076, 0.038, 0.022], m.graphite, dw / 2, y, 0.011)
    box(leaf, [dw - 0.084, dh - 0.084, 0.008], m.tinted, dw / 2, h / 2, 0.011)
    // A pale band, so a shut door does not read as an open one.
    box(leaf, [dw - 0.084, 0.028, 0.01], m.white, dw / 2, 1.76, 0.011)
    for (const y of [0.22, h / 2, h - 0.22]) cyl(leaf, 0.01, 0.09, m.bright, 0.004, y, 0.022)
    // A swing handle on its plate, with the key above it.
    bev(leaf, [0.032, 0.2, 0.008], m.frame, dw - 0.019, h / 2, 0.026)
    const latch = sub(leaf, dw - 0.019, h / 2 + 0.05, 0.038)
    bev(latch, [0.022, 0.15, 0.018], m.bright, 0, -0.07, 0)
    fuse(latch)
    mover(movers, 'latch', latch, 'turn', 'z', 0, -1.4)
    cyl(leaf, 0.008, 0.008, m.gold, dw - 0.019, h / 2 + 0.078, 0.032, Math.PI / 2)
    label(leaf, 0.11, 0.03, ['RACK A3'], dw / 2, h - 0.055, 0.0225)
  })
}

export type DriveState = 'ok' | 'busy' | 'failed' | 'empty'
export type Server = {
  group: THREE.Group
  movers: Movers
  pullDrive: (i: number) => void
  insertDrive: (i: number) => void
  setDrive: (i: number, state: DriveState) => void
  setPower: (on: boolean) => void
  tick: (dt: number) => void
}

/** A server chassis open at the front, one bay and one sled with depth for each drive. `old` gear is chunkier. */
function server(width: number, height: number, depth: number, body: THREE.Material, columns: number, states: DriveState[], old: boolean, extra?: (g: THREE.Group) => void): Server {
  const g = new THREE.Group(), rows = Math.ceil(states.length / columns)
  const bayW = (width - 0.08) / columns, bayH = (height - 0.008) / rows, bayD = 0.16, front = depth / 2
  const rear = -depth / 2, strip = width / 2 - 0.038
  // The shell round the bays, then the solid rear half.
  box(g, [width, height, depth - bayD], body, 0, height / 2, -bayD / 2)
  for (const y of [0.002, height - 0.002]) box(g, [width, 0.004, bayD], body, 0, y, front - bayD / 2)
  for (const s of [-1, 1]) box(g, [0.004, height, bayD], body, s * (width / 2 - 0.002), height / 2, front - bayD / 2)
  // The solid strip to the right carries the power button and lamps.
  bev(g, [0.072, height - 0.008, bayD], body, strip, height / 2, front - bayD / 2, 0.003)
  for (let c = 1; c < columns; c++) box(g, [0.004, height - 0.008, bayD], body, -width / 2 + 0.004 + c * bayW, height / 2, front - bayD / 2)
  for (let r = 1; r < rows; r++) box(g, [width - 0.08, 0.004, bayD], body, -0.036, 0.004 + r * bayH, front - bayD / 2)
  // The backplane connector each drive mates with, seen when a bay is empty.
  states.forEach((_, i) => {
    const x = -width / 2 + 0.004 + ((i % columns) + 0.5) * bayW, y = 0.004 + (rows - 1 - Math.floor(i / columns) + 0.5) * bayH
    box(g, [bayW - 0.012, bayH - 0.012, 0.003], m.shade, x, y, front - bayD + 0.0015)
    box(g, [bayW * 0.3, 0.008, 0.012], m.gold, x, y, front - bayD + 0.008)
  })
  // Slide rails, and a rack ear with its screws at each side.
  for (const s of [-1, 1]) {
    box(g, [0.012, 0.012, depth - 0.04], m.bright, s * (width / 2 + 0.006), height / 2)
    bev(g, [0.028, height, 0.005], old ? body : m.frame, s * (width / 2 + 0.014), height / 2, front - 0.004, 0.0015)
    for (const y of height > 0.1 ? [0.02, height - 0.02] : [height / 2]) screw(g, s * (width / 2 + 0.018), y, front - 0.0005, 'z', 0.0055, old ? m.brass : m.bright)
  }
  // Lid: a seam, vents towards the front and two captive screws.
  box(g, [width - 0.02, 0.0012, 0.003], m.shade, 0, height + 0.0006, front - bayD - 0.02)
  slots(g, 0, height + 0.0006, front - bayD - 0.07, 16, 4, (width - 0.08) / 16, 0.016, 0.012, 0.007, 'y')
  for (const x of [-width / 2 + 0.03, width / 2 - 0.03]) screw(g, x, height + 0.001, front - bayD - 0.02, 'y', 0.006)
  // Power button and lamps on the strip, a pull-out tag with the asset number on top.
  const movers: Movers = {}
  const press = sub(g, strip - 0.008, height / 2 - (rows > 1 ? 0.03 : 0), front + 0.002)
  cyl(press, 0.0095, 0.005, m.shade, 0, 0, 0, Math.PI / 2, 0, 10)
  mover(movers, 'powerButton', press, 'press', 'z', 0, -0.002, 0.08)
  if (rows > 1) {
    slots(g, strip, 0.028, front + 0.0006, 7, 2, 0.008, 0.008, 0.004, 0.004)
    for (const x of [-0.018, 0, 0.018]) box(g, [0.01, 0.004, 0.002], m.shade, strip + x, 0.085, front + 0.001)
  }
  // The back: two supplies with their fans, inlets and pull handles, and the network ports.
  const back = sub(g, 0, 0, rear)
  back.rotation.y = Math.PI
  const psu = Math.min(0.11, width * 0.22)
  for (const k of [0, 1]) {
    const x = -width / 2 + 0.012 + psu / 2 + k * (psu + 0.008), y = height / 2
    bev(back, [psu, height - 0.012, 0.008], m.frame, x, y, 0.002, 0.002)
    socket(back, x + psu * 0.22, y, 0.005, Math.min(1, height / 0.05))
    slots(back, x - psu * 0.24, y, 0.0068, 4, 3, 0.01, (height - 0.02) / 3, 0.006, (height - 0.03) / 3)
    box(back, [psu * 0.3, 0.004, 0.01], m.orange, x - psu * 0.2, height - 0.006, 0.008)
  }
  for (let i = 0; i < 4; i++) port(back, width / 2 - 0.03 - i * 0.026, height / 2, 0, 0.9)
  fuse(back)
  extra?.(g)
  const power = box(g, [0.01, 0.01, 0.004], m.lampOk, strip + 0.014, height / 2 - (rows > 1 ? 0.03 : 0), front + 0.002)
  power.userData.keep = true
  fuse(g)

  const sleds = states.map((_, i) => {
    const column = i % columns, row = rows - 1 - Math.floor(i / columns)
    const sled = sub(g, -width / 2 + 0.004 + (column + 0.5) * bayW, 0.004 + (row + 0.5) * bayH, front)
    const tall = bayH - 0.01, wide = bayW - 0.01
    bev(sled, [wide, tall, 0.012], old ? m.cream : m.bright, 0, 0, 0.006, 0.002)
    // The tray's two sides and the drive sitting in it, with its label and edge connector.
    for (const s of [-1, 1]) box(sled, [0.003, tall - 0.008, 0.14], m.graphite, s * (wide / 2 - 0.0045), 0, -0.07)
    bev(sled, [wide - 0.014, tall - 0.01, 0.128], m.graphite, 0, 0, -0.072, 0.003)
    box(sled, [wide * 0.6, 0.001, 0.07], m.white, 0, (tall - 0.01) / 2 + 0.0005, -0.06)
    box(sled, [wide * 0.45, 0.001, 0.008], m.shade, -wide * 0.05, (tall - 0.01) / 2 + 0.0012, -0.04)
    box(sled, [wide * 0.3, 0.006, 0.008], m.white, 0, 0, -0.14)
    for (const z of [-0.035, -0.11]) for (const s of [-1, 1]) screw(sled, s * (wide / 2 - 0.0025), 0, z, 'x', 0.003, m.white)
    if (old) {
      // A wire loop to pull by, and vents above it.
      const loop = sub(sled, 0, -tall * 0.18, 0.012)
      for (const s of [-1, 1]) box(loop, [0.006, 0.006, 0.02], m.shade, s * wide * 0.22, 0, 0.008)
      cyl(loop, 0.004, wide * 0.44 + 0.006, m.shade, 0, 0, 0.018, 0, Math.PI / 2)
      fuse(loop)
      mover(movers, `latch${i + 1}`, loop, 'hinge', 'x', 0, 0.9, 0.15)
      slots(sled, -wide * 0.08, tall * 0.2, 0.0125, 6, 2, wide * 0.1, 0.008, wide * 0.06, 0.004)
    } else {
      slots(sled, -wide * 0.06, tall * 0.14, 0.0125, 7, 2, wide * 0.095, tall * 0.24, wide * 0.055, tall * 0.13)
      // The latch lever, a little proud and tilted, with its release button.
      // Its hinge is at the left end, so the lever swings out towards the hand.
      const lever = sub(sled, -wide * 0.41, -tall * 0.28, 0.013)
      bev(lever, [wide * 0.62, tall * 0.26, 0.006], m.graphite, wide * 0.31, 0, 0.002, 0.002)
      mover(movers, `latch${i + 1}`, lever, 'hinge', 'y', 0, -0.9, 0.15)
      bev(sled, [wide * 0.14, tall * 0.3, 0.007], m.blue, wide * 0.3, -tall * 0.27, 0.015, 0.002)
    }
    fuse(sled)
    const lamp = box(sled, [0.007, 0.007, 0.004], m.lampOk, wide / 2 - 0.009, tall / 2 - 0.007, 0.0135)
    lamp.name = `light-drive${i + 1}`
    mover(movers, `sled${i + 1}`, sled, 'slide', 'z', 0, 0.15, 0.3)
    return { sled, lamp }
  })
  let on = true, clock = 0
  const light = () => {
    power.material = on ? m.lampOk : m.lampOff
    sleds.forEach(({ sled, lamp }, i) => {
      const state = states[i]
      sled.visible = state !== 'empty'
      lamp.material = !on ? m.lampOff : state === 'ok' ? m.lampOk : state === 'busy' ? (Math.floor(clock * 8) % 2 ? m.lampOff : m.lampWarn) : Math.floor(clock * 4) % 2 ? m.lampOff : m.lampFail
    })
  }
  light()
  power.name = 'light-power'
  return {
    group: g,
    movers,
    pullDrive: (i) => movers[`sled${i + 1}`]?.set(1),
    insertDrive: (i) => movers[`sled${i + 1}`]?.set(0),
    setDrive: (i, state) => { if (sleds[i]) { states[i] = state; light() } },
    setPower: (yes) => { on = yes; light() },
    tick(dt) {
      clock += dt
      run(movers, dt)
      light()
    },
  }
}

/** 2. A thin server with four drives. */
export const thinServer = (states: DriveState[] = ['ok', 'ok', 'busy', 'ok']) => server(0.44, 0.044, 0.54, m.graphite, 4, [...states], false)

/** 7. A large old server with eight drives, a handle each side and a name on a small display. */
export const largeServer = (name = 'NODE-OLD04', states: DriveState[] = ['ok', 'busy', 'ok', 'failed', 'ok', 'ok', 'empty', 'ok']) =>
  server(0.48, 0.176, 0.58, m.brown, 4, [...states], true, (g) => {
    for (const s of [-1, 1]) {
      for (const y of [0.044, 0.132]) box(g, [0.012, 0.012, 0.034], m.brass, s * 0.258, y, 0.303)
      cyl(g, 0.008, 0.11, m.brass, s * 0.258, 0.088, 0.32)
    }
    bev(g, [0.066, 0.036, 0.004], m.shade, 0.204, 0.13, 0.292, 0.001)
    face(g, 0.058, 0.028, words(192, 96, [name], '#20262d', '#f0c06d'), 0.204, 0.13, 0.2945)
    label(g, 0.052, 0.018, ['EST. 2009'], 0.204, 0.157, 0.2945, '#d8d0bd')
  })

/** 3. A glass wall section with a pair of doors that slide apart, across x. */
export function aisleDoor(width = 1.6, height = 2.05): Openable {
  const g = new THREE.Group(), side = width * 0.22, leaf = width / 2 - side
  // The track box over the doors, with its sensor.
  bev(g, [width, 0.08, 0.09], m.white, 0, height - 0.04, 0, 0.012)
  box(g, [width - 0.06, 0.008, 0.02], m.shade, 0, height - 0.082, 0.03)
  bev(g, [0.14, 0.04, 0.03], m.graphite, 0, height - 0.04, 0.056)
  for (const s of [-1, 1]) {
    bev(g, [0.06, height - 0.08, 0.08], m.white, s * (width / 2 - 0.03), (height - 0.08) / 2)
    const x = s * (width / 2 - 0.06 - (side - 0.06) / 2)
    box(g, [side - 0.06, height - 0.12, 0.012], m.tinted, x, (height - 0.08) / 2)
    box(g, [side - 0.06, 0.07, 0.02], m.bright, x, 0.035)
    for (const y of [0.3, 1.1, 1.8]) screw(g, s * (width / 2 - 0.03), y, 0.041)
    box(g, [side - 0.06, 0.07, 0.016], m.white, x, 1.35, 0)
  }
  const leaves = [-1, 1].map((s) => {
    const l = sub(g, (s * leaf) / 2, 0, 0.03), tall = height - 0.14
    box(l, [leaf - 0.03, tall - 0.08, 0.012], m.tinted, 0, (height - 0.1) / 2)
    for (const k of [-1, 1]) bev(l, [0.022, tall, 0.022], m.bright, k * (leaf / 2 - 0.016), (height - 0.1) / 2, 0, 0.003)
    bev(l, [leaf - 0.01, 0.08, 0.022], m.bright, 0, 0.07)
    bev(l, [leaf - 0.01, 0.03, 0.022], m.bright, 0, height - 0.09)
    for (const y of [0.92, 1.18]) box(l, [0.016, 0.016, 0.03], m.bright, -s * (leaf / 2 - 0.055), y, 0.02)
    cyl(l, 0.012, 0.34, m.graphite, -s * (leaf / 2 - 0.055), 1.05, 0.036)
    box(l, [leaf - 0.05, 0.07, 0.016], m.white, 0, 1.35, 0)
    return fuse(l)
  })
  fuse(g)
  const movers: Movers = {}
  leaves.forEach((l, i) => mover(movers, i ? 'leafRight' : 'leafLeft', l, 'slide', 'x', 0, (i ? 1 : -1) * leaf * 0.92, 0.4))
  return openable(g, movers, 'leafLeft', 'leafRight')
}

/** 4. A cable ladder hung at `y`, with its cables lying in runs along x and tied down. */
export function trayRun(length: number, y: number) {
  const g = new THREE.Group()
  for (const z of [-0.125, 0.125]) {
    box(g, [length, 0.05, 0.008], m.bright, 0, y + 0.02, z)
    box(g, [length, 0.006, 0.022], m.bright, 0, y + 0.046, z - Math.sign(z) * 0.007)
  }
  const rungs = Math.max(2, Math.round(length / 0.2))
  for (let i = 0; i < rungs; i++) {
    const x = -length / 2 + ((i + 0.5) * length) / rungs
    bev(g, [0.028, 0.012, 0.25], m.frame, x, y, 0, 0.003)
    for (const z of [-0.13, 0.13]) screw(g, x, y + 0.012, z, 'z', 0.005)
    if (i % 2 === 0) box(g, [0.01, 0.036, 0.19], m.shade, x + 0.02, y + 0.022, 0)
  }
  const steps = Math.max(3, Math.round(length / 0.35))
  ;[m.blue, m.blue, m.amber, m.amber, m.green, m.rubber].forEach((c, k) => {
    const z = (k - 2.5) * 0.03
    cable(g, Array.from({ length: steps + 1 }, (_, i): V => [-length / 2 + 0.01 + (i * (length - 0.02)) / steps, y + 0.017 + ((i + k) % 3) * 0.003, z + Math.sin(i * 1.7 + k) * 0.006]), c, 0.011)
  })
  return { group: fuse(g) }
}

/** 5. A control desk with a curved row of three screens. */
export function controlDesk(screens: THREE.Texture[]) {
  const g = new THREE.Group()
  bev(g, [1.65, 0.04, 0.72], m.white, 0, 0.74, 0, 0.012)
  bev(g, [1.6, 0.012, 0.03], m.rubber, 0, 0.752, 0.352, 0.004)
  for (const x of [-0.7, 0.7]) {
    bev(g, [0.07, 0.7, 0.56], m.graphite, x, 0.37)
    bev(g, [0.1, 0.03, 0.66], m.frame, x, 0.015)
  }
  box(g, [1.34, 0.3, 0.018], m.frame, 0, 0.56, -0.24)
  box(g, [1.3, 0.03, 0.09], m.shade, 0, 0.68, -0.29)
  for (const x of [-0.5, 0, 0.5]) cyl(g, 0.028, 0.004, m.shade, x, 0.761, -0.3, 0, 0, 10)
  screens.slice(0, 3).forEach((map, i) => {
    const s = sub(g, (i - 1) * 0.5, 0.766, i === 1 ? -0.18 : -0.1)
    s.rotation.y = (1 - i) * 0.35
    bev(s, [0.18, 0.014, 0.13], m.graphite, 0, 0.001, 0, 0.005)
    bev(s, [0.045, 0.22, 0.02], m.frame, 0, 0.11, -0.035).rotation.x = -0.08
    bev(s, [0.46, 0.27, 0.022], m.graphite, 0, 0.28, 0, 0.006)
    bev(s, [0.24, 0.14, 0.02], m.frame, 0, 0.27, -0.018)
    slots(s, 0, 0.31, -0.029, 10, 2, 0.018, 0.014, 0.012, 0.005)
    cable(s, [[0.02, 0.22, -0.035], [0.035, 0.1, -0.075], [0, 0.012, -0.11]], m.rubber, 0.005)
    fuse(s)
    face(s, 0.43, 0.238, map, 0, 0.283, 0.012)
    box(s, [0.006, 0.004, 0.002], m.lampOk, 0.19, 0.153, 0.012)
  })
  return { group: fuse(g) }
}

/** 6. A tall old cabinet, hollow, with old machines on its shelves behind a vented door and a handwritten label. */
export function oldCabinet(label_ = 'Old DB - do not unplug'): Openable {
  const g = new THREE.Group(), w = 0.66, h = 1.98, d = 0.78
  for (const s of [-1, 1]) {
    bev(g, [0.025, h - 0.02, d - 0.03], m.brown, s * (w / 2 - 0.0125), h / 2 + 0.01, -0.015, 0.008)
    slots(g, s * (w / 2 + 0.001), 1.66, -0.02, 10, 6, 0.05, 0.03, 0.03, 0.01, 'x')
    for (const y of [0.1, 1.0, h - 0.08]) for (const z of [-0.34, 0.31]) screw(g, s * (w / 2 + 0.001), y, z, 'x', 0.008, m.brass)
    for (const z of [-0.33, 0.3]) cyl(g, 0.028, 0.02, m.rubber, s * 0.27, 0.01, z)
  }
  for (const y of [0.04, h - 0.02]) bev(g, [w, 0.04, d - 0.03], m.brown, 0, y, -0.015, 0.008)
  box(g, [w - 0.05, h - 0.08, 0.02], m.shade, 0, h / 2, -d / 2 + 0.01)
  const shelves = [0.4, 0.85, 1.3, 1.65]
  for (const y of shelves) {
    box(g, [w - 0.05, 0.012, d - 0.08], m.steel, 0, y - 0.003, -0.02)
    box(g, [w - 0.05, 0.022, 0.012], m.steel, 0, y - 0.008, d / 2 - 0.065)
  }
  // Old machines: each a beige or slate case with drive slots, a button and vents, facing the door.
  shelves.forEach((y, i) => {
    const bw = 0.42 - i * 0.03, bh = 0.09 + (i % 2) * 0.08, x = i % 2 ? 0.05 : -0.04, at = y + bh / 2 + 0.008, front = 0.23
    bev(g, [bw, bh, 0.5], i % 2 ? m.tan : m.frame, x, at, -0.02, 0.01)
    bev(g, [bw - 0.012, bh - 0.012, 0.01], i % 2 ? m.cream : m.graphite, x, at, front, 0.003)
    box(g, [bw * 0.32, 0.007, 0.002], m.shade, x + bw * 0.22, at + bh * 0.18, front + 0.006)
    box(g, [bw * 0.32, 0.018, 0.003], m.shade, x + bw * 0.22, at - bh * 0.08, front + 0.0055)
    cyl(g, 0.009, 0.006, m.rubber, x + bw * 0.4, at - bh * 0.28, front + 0.007, Math.PI / 2, 0, 10)
    slots(g, x - bw * 0.18, at - bh * 0.12, front + 0.0055, 8, 3, bw * 0.035, 0.012, bw * 0.02, 0.008)
    box(g, [0.012, 0.012, 0.006], i === 2 ? m.lampWarn : m.lampOk, -0.12, y + 0.05, 0.238)
    for (const s of [-1, 1]) cyl(g, 0.012, 0.008, m.rubber, x + s * (bw / 2 - 0.04), y + 0.004, 0.18)
  })
  // Grey and blue leads looping down the right side to a power strip on the floor of the cabinet.
  bev(g, [0.34, 0.05, 0.07], m.cream, 0.02, 0.085, 0.12, 0.012)
  for (let i = 0; i < 4; i++) {
    const x = -0.09 + i * 0.075, y = shelves[i] + 0.05
    box(g, [0.034, 0.002, 0.034], m.shade, x, 0.111, 0.12)
    bev(g, [0.028, 0.028, 0.03], m.rubber, x, 0.126, 0.12, 0.006)
    cable(g, [[x, 0.14, 0.12], [0.2 + i * 0.018, 0.22 + i * 0.05, 0.22 - i * 0.02], [0.275 - i * 0.012, y - 0.14, 0.27], [0.16, y - 0.012, 0.28], [0.1 - i * 0.03, y, 0.24]], i % 2 ? m.blue : m.rubber, 0.007)
    plug(g, 0.1 - i * 0.03, y, 0.232, i % 2 ? m.blue : m.rubber, 1.4)
  }
  return hinged(g, -w / 2, d / 2 - 0.009, 1.5, (leaf, movers) => {
    bev(leaf, [w, h, 0.028], m.tan, w / 2, h / 2, 0.014, 0.008)
    bev(leaf, [w - 0.09, h - 0.12, 0.006], m.tan, w / 2, h / 2, 0.029)
    slots(leaf, w / 2, 0.55, 0.033, 2, 9, 0.21, 0.038, 0.18, 0.016)
    slots(leaf, w / 2, 1.86, 0.033, 2, 2, 0.21, 0.034, 0.18, 0.014)
    for (const y of [0.18, h / 2, h - 0.18]) { cyl(leaf, 0.012, 0.11, m.brass, 0.008, y, 0.034); box(leaf, [0.03, 0.09, 0.004], m.brass, 0.03, y, 0.033) }
    bev(leaf, [0.045, 0.16, 0.012], m.brass, w - 0.055, 1.02, 0.036)
    cyl(leaf, 0.014, 0.05, m.brass, w - 0.055, 1.03, 0.058, Math.PI / 2)
    const knob = sub(leaf, w - 0.055, 1.03, 0.078)
    bev(knob, [0.022, 0.095, 0.02], m.brass, 0, -0.035, 0)
    mover(movers, 'latch', knob, 'turn', 'z', 0, -1.5)
    cyl(leaf, 0.008, 0.008, m.shade, w - 0.055, 1.075, 0.044, Math.PI / 2)
    face(leaf, 0.3, 0.11, words(384, 140, [label_], '#e5dcc5', '#2a3038'), w / 2, 1.55, 0.0335)
    for (const s of [-1, 1]) box(leaf, [0.055, 0.022, 0.001], m.cream, w / 2 + s * 0.135, 1.6, 0.0345).rotation.z = -s * 0.7
    for (const x of [0.04, w - 0.04]) for (const y of [0.05, h - 0.05]) screw(leaf, x, y, 0.03, 'z', 0.008, m.brass)
  })
}

/** 8. A tape library, hollow behind its window, with cartridges on shelves and an arm that fetches them. */
export function tapeLibrary(width = 0.78) {
  const g = new THREE.Group(), h = 1.68, d = 0.62, low = 0.36, high = 1.48
  bev(g, [width, low, d], m.brown, 0, low / 2, 0, 0.012)
  bev(g, [width, h - high, d], m.brown, 0, (h + high) / 2, 0, 0.012)
  for (const s of [-1, 1]) box(g, [0.08, high - low, d - 0.004], m.brown, s * (width / 2 - 0.04), (low + high) / 2)
  box(g, [width - 0.16, high - low, 0.03], m.shade, 0, (low + high) / 2, -d / 2 + 0.015)
  const inner = width - 0.2
  for (let row = 0; row < 6; row++) {
    const y = low + 0.03 + row * 0.18
    box(g, [width - 0.16, 0.012, 0.22], m.steel, 0, y, -d / 2 + 0.14)
    for (let i = 0, x = -inner / 2; x <= inner / 2; i++, x += 0.085) {
      box(g, [0.004, 0.09, 0.2], m.frame, x + 0.0425, y + 0.05, -d / 2 + 0.13)
      if ((i * 7 + row * 3) % 6 === 0) continue
      bev(g, [0.07, 0.11, 0.16], [m.blue, m.blue, m.amber, m.green][(i + row) % 4], x, y + 0.062, -d / 2 + 0.13, 0.008)
      // A barcode label and the grip ridge under it.
      box(g, [0.05, 0.034, 0.002], m.white, x, y + 0.082, -d / 2 + 0.211)
      for (let b = 0; b < 6; b++) box(g, [b % 3 ? 0.002 : 0.004, 0.016, 0.001], m.shade, x - 0.017 + b * 0.007, y + 0.086, -d / 2 + 0.2125)
      box(g, [0.04, 0.012, 0.008], m.shade, x, y + 0.03, -d / 2 + 0.212)
    }
  }
  // The window's frame, and below it the front panel: display, keys, the slot tapes are posted through and vents.
  const front = d / 2
  for (const y of [low + 0.012, high - 0.012]) bev(g, [width - 0.14, 0.024, 0.014], m.graphite, 0, y, front - 0.004)
  for (const s of [-1, 1]) bev(g, [0.024, high - low, 0.014], m.graphite, s * (width / 2 - 0.08), (low + high) / 2, front - 0.004)
  bev(g, [0.21, 0.12, 0.012], m.graphite, -width * 0.24, 0.23, front + 0.004)
  face(g, 0.17, 0.055, words(256, 84, ['SLOTS 61/72'], '#20262d', '#f0c06d'), -width * 0.24, 0.256, front + 0.0108)
  for (let i = 0; i < 4; i++) bev(g, [0.028, 0.018, 0.008], m.cream, -width * 0.24 - 0.054 + i * 0.036, 0.195, front + 0.011, 0.002)
  bev(g, [0.2, 0.09, 0.008], m.frame, width * 0.2, 0.23, front + 0.003)
  box(g, [0.13, 0.016, 0.004], m.shade, width * 0.2, 0.232, front + 0.008)
  label(g, 0.1, 0.022, ['MAIL SLOT'], width * 0.2, 0.2, front + 0.0075)
  slots(g, 0, 0.09, front + 0.001, Math.round(width * 16), 4, 0.052, 0.022, 0.036, 0.009)
  for (const x of [-width / 2 + 0.03, width / 2 - 0.03]) for (const y of [0.05, 0.32, high + 0.04, h - 0.04]) screw(g, x, y, front + 0.001, 'z', 0.008, m.brass)
  label(g, 0.24, 0.05, ['TL-2 ARCHIVE'], 0, high + 0.1, front + 0.001, '#e5dcc5')
  box(g, [width - 0.16, high - low, 0.008], m.warmGlass, 0, (low + high) / 2, d / 2 - 0.02).userData.keep = true
  for (const y of [low + 0.03, high - 0.03]) box(g, [width - 0.18, 0.022, 0.022], m.bright, 0, y, 0.01)
  fuse(g)
  const rail = sub(g, 0, 0, 0.04)
  cyl(rail, 0.012, high - low, m.bright, 0, (low + high) / 2)
  for (const y of [low + 0.04, high - 0.04]) bev(rail, [0.06, 0.035, 0.045], m.graphite, 0, y)
  fuse(rail)
  rail.userData.travels = true
  const hand = sub(rail, 0, 0.6, 0)
  bev(hand, [0.1, 0.08, 0.07], m.brass, 0, 0, 0, 0.014)
  for (const x of [-0.04, 0.04]) {
    bev(hand, [0.012, 0.028, 0.12], m.bright, x, 0, -0.09, 0.003)
    box(hand, [0.016, 0.028, 0.012], m.rubber, x * 0.85, 0, -0.147)
  }
  box(hand, [0.012, 0.012, 0.004], m.lampOk, 0, 0.018, 0.037).userData.keep = true
  fuse(hand)
  let slot = 0, clock = 0
  const from = new THREE.Vector2(0, 0.6), to = new THREE.Vector2(0, 0.6)
  const moveToSlot = (i: number) => {
    slot = i
    from.set(rail.position.x, hand.position.y)
    to.set((((i * 0.618) % 1) - 0.5) * (inner - 0.1), low + 0.09 + (i % 6) * 0.18)
    clock = 0
  }
  return {
    group: g, moveToSlot,
    /** Left alone, the arm goes on to another slot every couple of seconds. */
    tick(dt: number) {
      clock += dt
      if (clock > 2.4) moveToSlot(slot + 1)
      const p = Math.min(1, clock * 1.8), e = p * p * (3 - 2 * p)
      rail.position.x = THREE.MathUtils.lerp(from.x, to.x, e)
      hand.position.y = THREE.MathUtils.lerp(from.y, to.y, e)
    },
  }
}

/** 9. A raised floor tile that lifts off its pedestals and shows the cables. */
export function floorTile(): Openable {
  const g = new THREE.Group()
  box(g, [0.6, 0.004, 0.6], m.shade, 0, 0.002)
  ;[m.blue, m.blue, m.amber, m.green, m.rubber].forEach((c, i) => {
    const z = (i - 2) * 0.085
    cable(g, [[-0.29, 0.018, z], [-0.15, 0.018, z + Math.sin(i * 2) * 0.03], [0.02, 0.024, z - Math.cos(i) * 0.035], [0.17, 0.018, z + 0.012], [0.29, 0.018, z]], c, i === 4 ? 0.017 : 0.012)
  })
  for (const x of [-0.27, 0.27]) for (const z of [-0.27, 0.27]) {
    bev(g, [0.07, 0.006, 0.07], m.steel, x, 0.007, z, 0.002)
    cyl(g, 0.014, 0.04, m.steel, x, 0.03, z)
    cyl(g, 0.024, 0.01, m.brass, x, 0.022, z, 0, 0, 6)
    bev(g, [0.06, 0.006, 0.06], m.bright, x, 0.047, z, 0.002)
  }
  fuse(g)
  const tile = sub(g)
  bev(tile, [0.585, 0.03, 0.585], m.tan, 0, 0.065, 0, 0.007)
  box(tile, [0.592, 0.008, 0.592], m.rubber, 0, 0.066)
  slots(tile, 0, 0.0808, 0, 9, 7, 0.046, 0.055, 0.028, 0.016, 'y')
  for (const x of [-0.25, 0.25]) for (const z of [-0.25, 0.25]) screw(tile, x, 0.081, z, 'y', 0.012)
  fuse(tile)
  const movers: Movers = {}
  mover(movers, 'tile', tile, 'slide', 'x', 0, 0.5, 0.4, (v) => { tile.position.set(v * 0.5, v * 0.05, 0); tile.rotation.z = -v * 0.12 })
  return openable(g, movers, 'tile')
}

/** 10. A wire gate in a frame, padlocked. Its hinge is on the left. */
export function cageGate(width = 1.4, height = 1.9): Openable {
  const g = new THREE.Group()
  for (const s of [-1, 1]) {
    bev(g, [0.05, height, 0.05], m.graphite, (s * width) / 2, height / 2)
    bev(g, [0.11, 0.012, 0.11], m.frame, (s * width) / 2, 0.006)
    for (const x of [-0.035, 0.035]) screw(g, (s * width) / 2 + x, 0.014, 0.035, 'y', 0.008)
  }
  bev(g, [width, 0.05, 0.05], m.graphite, 0, height)
  const inner = width - 0.08
  return hinged(g, -width / 2 + 0.03, 0, 1.45, (leaf, movers) => {
    for (const y of [0.08, height / 2, height - 0.1]) bev(leaf, [inner, 0.04, 0.035], m.graphite, inner / 2, y)
    for (const x of [0.012, inner - 0.012]) bev(leaf, [0.024, height - 0.14, 0.03], m.graphite, x, height / 2 - 0.01)
    for (let x = 0.02; x <= inner; x += (inner - 0.04) / 16) cyl(leaf, 0.004, height - 0.18, m.steel, x, height / 2 - 0.01, 0, 0, 0, 5)
    for (let y = 0.2; y < height - 0.14; y += 0.11) cyl(leaf, 0.004, inner - 0.03, m.steel, inner / 2, y, 0.007, 0, Math.PI / 2, 5)
    for (const y of [0.3, height - 0.35]) { cyl(leaf, 0.018, 0.1, m.frame, -0.012, y, 0); box(leaf, [0.06, 0.05, 0.008], m.frame, 0.03, y, 0.022) }
    // Hasp and padlock.
    bev(leaf, [0.1, 0.05, 0.012], m.frame, inner - 0.05, 1.0, 0.024)
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 8, Math.PI), m.bright)
    shackle.position.set(inner - 0.04, 0.985, 0.042)
    leaf.add(shackle)
    for (const x of [-0.022, 0.022]) cyl(leaf, 0.006, 0.02, m.bright, inner - 0.04 + x, 0.976, 0.042)
    const lock = sub(leaf, inner - 0.04, 0.94, 0.042)
    bev(lock, [0.07, 0.06, 0.03], m.brass, 0, 0, 0, 0.008)
    cyl(lock, 0.007, 0.004, m.shade, 0, -0.005, 0.017, Math.PI / 2)
    fuse(lock)
    mover(movers, 'padlock', lock, 'slide', 'y', 0, -0.014, 0.15)
    label(leaf, 0.24, 0.08, ['AUTHORISED', 'STAFF ONLY'], inner / 2, height / 2 + 0.16, 0.02, '#d4a93f', '#2a2416')
  })
}

/** 11. A workbench with spare drives, screwdrivers and a server with its lid off. */
export function workbench() {
  const g = new THREE.Group()
  bev(g, [1.5, 0.05, 0.72], m.wood, 0, 0.78, 0, 0.01)
  for (const x of [-0.66, 0.66]) {
    for (const z of [-0.28, 0.28]) { bev(g, [0.055, 0.74, 0.055], m.graphite, x, 0.385, z); cyl(g, 0.028, 0.016, m.rubber, x, 0.008, z) }
    box(g, [0.035, 0.035, 0.52], m.graphite, x, 0.2, 0)
  }
  box(g, [1.29, 0.03, 0.4], m.frame, 0, 0.22, -0.05)
  // Anti-static mat with its earth lead.
  bev(g, [0.72, 0.006, 0.56], m.blue, 0.3, 0.808, 0.01, 0.002)
  cable(g, [[0.64, 0.812, -0.24], [0.71, 0.815, -0.33], [0.72, 0.7, -0.37], [0.69, 0.45, -0.32]], m.yellow, 0.004)
  // Two spare drives, label up, connector towards the back.
  for (const x of [-0.54, -0.36]) {
    bev(g, [0.11, 0.028, 0.15], m.steel, x, 0.819, 0.12, 0.006)
    box(g, [0.075, 0.001, 0.09], m.white, x, 0.8335, 0.13)
    box(g, [0.055, 0.001, 0.012], m.blue, x - 0.006, 0.8343, 0.1)
    box(g, [0.05, 0.01, 0.008], m.gold, x, 0.819, 0.042)
    for (const a of [-0.045, 0.045]) screw(g, x + a, 0.834, 0.06, 'y', 0.004)
  }
  // Three screwdrivers with faceted handles, not quite straight.
  for (const [i, handle] of [m.amber, m.red, m.blue].entries()) {
    const s = sub(g, -0.5 + i * 0.05, 0.818, -0.13)
    s.rotation.y = (i - 1) * 0.16
    cyl(s, 0.013, 0.07, handle, 0, 0, 0.035, Math.PI / 2, 0, 6)
    cyl(s, 0.009, 0.012, m.rubber, 0, 0, -0.005, Math.PI / 2, 0, 6)
    cyl(s, 0.004, 0.1, m.bright, 0, 0, -0.06, Math.PI / 2, 0, 6)
  }
  // The open server: tray, board, processor under its heatsink, memory, fans and a supply.
  const tray = sub(g, 0.34, 0.811, 0)
  box(tray, [0.46, 0.008, 0.44], m.frame)
  for (const s of [-1, 1]) {
    box(tray, [0.008, 0.075, 0.44], m.frame, s * 0.226, 0.037)
    box(tray, [0.46, 0.075, 0.008], m.frame, 0, 0.037, s * 0.216)
    box(tray, [0.012, 0.012, 0.4], m.bright, s * 0.236, 0.04)
  }
  box(tray, [0.3, 0.004, 0.3], m.pcb, -0.06, 0.008, -0.04)
  box(tray, [0.08, 0.008, 0.08], m.bright, -0.09, 0.014, -0.05)
  for (let i = 0; i < 9; i++) box(tray, [0.072, 0.03, 0.003], m.steel, -0.09, 0.033, -0.082 + i * 0.008)
  for (let i = 0; i < 4; i++) {
    box(tray, [0.009, 0.006, 0.14], m.rubber, -0.015 + i * 0.022, 0.013, -0.05)
    if (i !== 2) { box(tray, [0.004, 0.028, 0.13], m.pcb, -0.015 + i * 0.022, 0.028, -0.05); box(tray, [0.005, 0.014, 0.1], m.shade, -0.015 + i * 0.022, 0.03, -0.05) }
  }
  for (let i = 0; i < 4; i++) {
    const x = -0.165 + i * 0.11
    bev(tray, [0.1, 0.066, 0.03], m.graphite, x, 0.038, 0.15, 0.004)
    cyl(tray, 0.028, 0.004, m.shade, x, 0.038, 0.167, Math.PI / 2, 0, 10)
    for (const a of [0, 1, 2]) box(tray, [0.05, 0.007, 0.002], m.steel, x, 0.038, 0.169).rotation.z = (a * Math.PI) / 3
    cyl(tray, 0.008, 0.005, m.bright, x, 0.038, 0.171, Math.PI / 2)
  }
  bev(tray, [0.1, 0.05, 0.17], m.steel, 0.16, 0.031, -0.12, 0.004)
  label(tray, 0.07, 0.03, ['800 W'], 0.16, 0.057, -0.12).rotation.x = -Math.PI / 2
  cable(tray, [[0.13, 0.045, -0.04], [0.11, 0.075, 0.01], [0.09, 0.02, 0.05]], m.yellow, 0.007)
  cable(tray, [[0.1, 0.012, -0.02], [0.08, 0.05, 0.08], [0.02, 0.014, 0.11]], m.red, 0.004)
  // The lid, leaning on the bench leg.
  const lid = sub(g, 0.735, 0.227, 0.05)
  lid.rotation.z = 0.2
  bev(lid, [0.012, 0.46, 0.44], m.frame, 0, 0, 0, 0.003)
  slots(lid, 0.0065, 0.08, 0, 8, 5, 0.035, 0.03, 0.022, 0.01, 'x')
  fuse(lid)
  fuse(tray)
  return { group: fuse(g) }
}

/** 12. A floor-standing cooling unit: a fan turning behind a ring guard, its controls and temperature. */
export function coolingUnit(body: THREE.Material = m.tan, temperature = '19.5°C') {
  const g = new THREE.Group(), movers: Movers = {}
  bev(g, [0.84, 1.8, 0.56], body, 0, 0.98, 0, 0.016)
  bev(g, [0.82, 0.08, 0.54], m.graphite, 0, 0.04)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.032, 6, 24), m.frame)
  ring.position.set(0, 1.3, 0.29)
  g.add(ring)
  cyl(g, 0.29, 0.012, m.shade, 0, 1.3, 0.276, Math.PI / 2, 0, 24)
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2
    screw(g, Math.cos(a) * 0.3, 1.3 + Math.sin(a) * 0.3, 0.323, 'z', 0.009)
  }
  // Intake louvres in their frame, each blade tipped.
  bev(g, [0.72, 0.46, 0.012], m.frame, 0, 0.36, 0.281)
  box(g, [0.67, 0.42, 0.004], m.shade, 0, 0.36, 0.287)
  for (let i = 0; i < 10; i++) box(g, [0.66, 0.026, 0.006], m.steel, 0, 0.17 + i * 0.042, 0.296).rotation.x = -0.6
  // Control panel.
  bev(g, [0.46, 0.2, 0.014], m.graphite, 0, 0.75, 0.283)
  face(g, 0.22, 0.11, words(256, 128, [temperature], '#20262d', '#9ad1ad'), -0.08, 0.76, 0.2905)
  for (let i = 0; i < 3; i++) {
    const key = sub(g, 0.09 + (i % 2) * 0.06, 0.785 - Math.floor(i / 2) * 0.052, 0.294)
    bev(key, [0.04, 0.032, 0.012], i === 0 ? m.cream : m.frame, 0, 0, 0, 0.006)
    mover(movers, `key${i + 1}`, key, 'press', 'z', 0, -0.005, 0.08)
  }
  box(g, [0.014, 0.014, 0.004], m.lampOk, 0.15, 0.733, 0.291)
  label(g, 0.2, 0.034, ['ROOM UNIT'], 0, 1.74, 0.2815)
  // Service door edge with its two quarter-turn latches, and screws at the corners.
  box(g, [0.76, 0.004, 0.002], m.shade, 0, 0.895, 0.281)
  for (const x of [-0.36, 0.36]) {
    const turn = sub(g, x, 0.75, 0.283)
    cyl(turn, 0.018, 0.008, m.bright, 0, 0, 0, Math.PI / 2, 0, 10)
    box(turn, [0.022, 0.005, 0.003], m.shade, 0, 0, 0.005)
    mover(movers, x < 0 ? 'latch1' : 'latch2', turn, 'turn', 'z', 0, Math.PI / 2, 0.2)
    for (const y of [0.11, 1.84]) screw(g, x * 1.08, y, 0.281, 'z', 0.008)
  }
  slots(g, 0.421, 1.4, 0, 8, 10, 0.05, 0.045, 0.032, 0.014, 'x')
  slots(g, -0.421, 1.4, 0, 8, 10, 0.05, 0.045, 0.032, 0.014, 'x')
  fuse(g)
  const fan = sub(g, 0, 1.3, 0.3)
  cyl(fan, 0.055, 0.03, m.frame, 0, 0, 0, Math.PI / 2, 0, 10)
  cyl(fan, 0.025, 0.012, m.bright, 0, 0, 0.02, Math.PI / 2, 0, 10)
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2
    const blade = sub(fan)
    blade.rotation.z = a
    box(blade, [0.085, 0.2, 0.006], m.steel, 0.012, 0.15).rotation.set(0, 0.45, -0.18)
    blade.updateMatrix()
    for (const part of [...blade.children]) { part.updateMatrix(); part.applyMatrix4(blade.matrix); fan.add(part) }
    fan.remove(blade)
  }
  fuse(fan)
  // The wire guard in front of the blades: rings and four crossed bars.
  for (const r of [0.09, 0.16, 0.23]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r, 0.004, 4, 24), m.graphite)
    hoop.position.set(0, 1.3, 0.335)
    g.add(hoop)
  }
  for (let i = 0; i < 4; i++) box(g, [0.58, 0.008, 0.008], m.graphite, 0, 1.3, 0.337).rotation.z = (i * Math.PI) / 4
  cyl(g, 0.04, 0.01, m.bright, 0, 1.3, 0.341, Math.PI / 2, 0, 10)
  mover(movers, 'fan', fan, 'spin', 'z', 0, -4.5)
  return { group: fuse(g), movers, tick: (dt: number) => run(movers, dt) }
}

export type ReaderState = 'idle' | 'granted' | 'denied' | 'offline'
/** 13. A card reader for a wall. Its origin is the middle of its back. */
export function cardReader() {
  const g = new THREE.Group()
  bev(g, [0.096, 0.158, 0.012], m.steel, 0, 0, 0.006, 0.004)
  bev(g, [0.084, 0.146, 0.026], m.graphite, 0, 0, 0.022, 0.01)
  // The tap area: a card and the waves coming off it.
  for (const [r, arc] of [[0.012, 1.7], [0.021, 1.7], [0.03, 1.7]]) {
    const wave = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0022, 4, 8, arc), m.white)
    wave.position.set(-0.012, -0.022, 0.0355)
    wave.rotation.z = -arc / 2
    g.add(wave)
  }
  box(g, [0.014, 0.022, 0.002], m.white, -0.022, -0.022, 0.0355)
  bev(g, [0.07, 0.02, 0.004], m.shade, 0, 0.05, 0.0345, 0.001)
  for (const y of [-0.064, 0.068]) screw(g, 0, y, 0.0355, 'z', 0.004)
  const lamp = box(g, [0.06, 0.01, 0.006], m.lampWarn, 0, 0.05, 0.0362)
  lamp.userData.keep = true
  fuse(g)
  let state: ReaderState = 'idle', clock = 0
  const show = () => (lamp.material = state === 'idle' ? m.lampWarn : state === 'granted' ? m.lampOk : state === 'denied' && Math.floor(clock * 10) % 2 === 0 ? m.lampFail : m.lampOff)
  return { group: g, setState: (s: ReaderState) => { state = s; show() }, tick: (dt: number) => { clock += dt; show() } }
}

/** 14. An employee's badge on its lanyard, hanging from its origin. */
export function badge(name: string, role: string) {
  const g = new THREE.Group()
  for (const s of [-1, 1]) box(g, [0.012, 0.125, 0.002], m.blue, s * 0.021, -0.05).rotation.z = s * 0.34
  bev(g, [0.022, 0.018, 0.008], m.bright, 0, -0.106, 0, 0.002)
  box(g, [0.01, 0.022, 0.003], m.steel, 0, -0.118, 0.003)
  bev(g, [0.096, 0.142, 0.005], m.white, 0, -0.194, 0, 0.002)
  box(g, [0.03, 0.006, 0.006], m.shade, 0, -0.132)
  drawn(g, 0.088, 0.122, 256, (c, W, H) => {
    c.fillStyle = '#eef1f5'
    c.fillRect(0, 0, W, H)
    c.fillStyle = '#3c6f9c'
    c.fillRect(0, 0, W, 56)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#ffffff'
    c.font = '700 32px sans-serif'
    c.fillText('ACCESS ID', W / 2, 30)
    c.fillStyle = '#c3ccd6'
    c.fillRect(W / 2 - 50, 70, 100, 118)
    c.fillStyle = '#6b7784'
    c.beginPath()
    c.arc(W / 2, 112, 26, 0, 7)
    c.ellipse(W / 2, 188, 42, 40, 0, Math.PI, 0)
    c.fill()
    c.fillStyle = '#2a3038'
    c.font = '700 30px sans-serif'
    c.fillText(name, W / 2, 222, W - 16)
    c.font = '600 24px sans-serif'
    c.fillText(role, W / 2, 256, W - 16)
    for (let x = 40, i = 0; x < W - 40; x += 7, i++) c.fillRect(x, H - 62, i % 3 ? 2 : 5, 40)
  }, 0, -0.2, 0.0029)
  return { group: fuse(g) }
}

/** 15. A door in its frame with a closer and a lever handle, glass or solid, hinged on the left. */
export function securityDoor(glass = true): Openable {
  const g = new THREE.Group(), w = 0.94, h = 2.02
  for (const s of [-1, 1]) {
    bev(g, [0.06, h, 0.12], m.graphite, (s * w) / 2, h / 2)
    box(g, [0.012, h - 0.06, 0.02], m.rubber, s * (w / 2 - 0.032), h / 2 - 0.03, -0.035)
  }
  bev(g, [w + 0.06, 0.06, 0.12], m.graphite, 0, h)
  // Closer on the head, and the strike plate the latch meets.
  bev(g, [0.24, 0.06, 0.06], m.steel, -0.22, h - 0.08, 0.062, 0.01)
  for (const x of [-0.31, -0.13]) screw(g, x, h - 0.08, 0.093)
  box(g, [0.3, 0.012, 0.014], m.bright, -0.02, h - 0.042, 0.075)
  box(g, [0.004, 0.11, 0.03], m.bright, w / 2 - 0.032, 1.02, 0)
  const dw = w - 0.06
  return hinged(g, -w / 2 + 0.03, 0, 1.55, (leaf, movers) => {
    const slab = glass ? m.glass : m.brown
    if (glass) {
      box(leaf, [dw - 0.14, h - 0.22, 0.012], slab, dw / 2, h / 2)
      for (const x of [0.04, dw - 0.04]) bev(leaf, [0.08, h - 0.04, 0.042], m.frame, x, h / 2)
      for (const y of [0.11, h - 0.11]) bev(leaf, [dw - 0.16, 0.18, 0.042], m.frame, dw / 2, y)
    } else {
      bev(leaf, [dw, h - 0.04, 0.042], slab, dw / 2, h / 2)
      // A narrow vision panel.
      bev(leaf, [0.14, 0.46, 0.05], m.graphite, dw - 0.24, 1.46)
      box(leaf, [0.11, 0.43, 0.053], m.glass, dw - 0.24, 1.46)
    }
    box(leaf, [dw - 0.04, 0.16, 0.046], m.bright, dw / 2, 0.11)
    for (const x of [0.06, dw - 0.06]) for (const y of [0.06, 0.16]) screw(leaf, x, y, 0.025)
    for (const y of [0.24, h / 2, h - 0.24]) cyl(leaf, 0.013, 0.11, m.bright, 0.002, y, 0.028)
    bev(leaf, [0.045, 0.17, 0.008], m.bright, dw - 0.07, 1.02, 0.025)
    cyl(leaf, 0.026, 0.008, m.steel, dw - 0.07, 1.05, 0.033, Math.PI / 2, 0, 10)
    const lever = sub(leaf, dw - 0.07, 1.05, 0.052)
    cyl(lever, 0.011, 0.045, m.bright, 0, 0, 0, Math.PI / 2)
    cyl(lever, 0.012, 0.13, m.bright, -0.055, 0, 0.02, 0, Math.PI / 2)
    fuse(lever)
    mover(movers, 'latch', lever, 'turn', 'z', 0, 0.7, 0.15)
    cyl(leaf, 0.012, 0.008, m.shade, dw - 0.07, 0.975, 0.031, Math.PI / 2)
    box(leaf, [0.16, 0.014, 0.012], m.bright, 0.24, h - 0.075, 0.04).rotation.z = -0.18
  })
}

/** 16. A bullet or dome camera. Its origin is where it is fixed to the ceiling or an arm; it hangs from there. */
export function cctv(kind: 'bullet' | 'dome') {
  const g = new THREE.Group()
  cyl(g, 0.055, 0.016, m.white, 0, -0.008, 0, 0, 0, 12)
  for (const x of [-0.04, 0.04]) cyl(g, 0.006, 0.004, m.shade, x, -0.017, 0, 0, 0, 6)
  const head = sub(g, 0, kind === 'dome' ? -0.04 : -0.11)
  let lamp: THREE.Mesh
  if (kind === 'bullet') {
    cyl(g, 0.012, 0.06, m.steel, 0, -0.045)
    cyl(g, 0.02, 0.034, m.frame, 0, -0.07, 0, 0, Math.PI / 2, 8)
    cyl(head, 0.042, 0.17, m.white, 0, 0, 0.03, Math.PI / 2, 0, 12)
    cyl(head, 0.046, 0.02, m.graphite, 0, 0, -0.055, Math.PI / 2, 0, 12)
    // Sun hood, lens ring, glass and the ring of night emitters.
    bev(head, [0.07, 0.008, 0.2], m.white, 0, 0.046, 0.055, 0.003)
    for (const x of [-0.036, 0.036]) box(head, [0.006, 0.024, 0.19], m.white, x, 0.032, 0.055).rotation.z = x > 0 ? 0.6 : -0.6
    cyl(head, 0.038, 0.012, m.graphite, 0, 0, 0.12, Math.PI / 2, 0, 12)
    cyl(head, 0.018, 0.008, m.shade, 0, 0, 0.128, Math.PI / 2, 0, 10)
    cyl(head, 0.007, 0.004, m.blue, 0, 0, 0.133, Math.PI / 2, 0, 8)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      cyl(head, 0.004, 0.003, m.bright, Math.cos(a) * 0.028, Math.sin(a) * 0.028, 0.127, Math.PI / 2, 0, 6)
    }
    cable(head, [[0, -0.01, -0.06], [0, 0.012, -0.095], [0, 0.07, -0.07], [0, 0.1, -0.035]], m.rubber, 0.006)
    lamp = box(head, [0.01, 0.01, 0.006], m.lampOk, 0.028, -0.026, 0.118)
  } else {
    cyl(g, 0.078, 0.03, m.white, 0, -0.03, 0, 0, 0, 16)
    cyl(g, 0.066, 0.008, m.graphite, 0, -0.049, 0, 0, 0, 16)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.6
      cyl(g, 0.005, 0.004, m.shade, Math.sin(a) * 0.07, -0.046, Math.cos(a) * 0.07, 0, 0, 6)
    }
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), m.graphite))
    head.position.y = -0.052
    cyl(head, 0.022, 0.014, m.shade, 0, -0.026, 0.045, Math.PI / 2 - 0.4, 0, 10)
    cyl(head, 0.012, 0.008, m.blue, 0, -0.03, 0.053, Math.PI / 2 - 0.4, 0, 8)
    lamp = box(g, [0.012, 0.01, 0.008], m.lampOk, 0, -0.03, 0.078)
  }
  lamp.userData.keep = true
  fuse(head)
  fuse(g)
  return {
    group: g,
    setOnline: (on: boolean) => { lamp.material = on ? m.lampOk : m.lampFail },
    /** Turn to a point in the scene. */
    lookAt: (x: number, y: number, z: number) => { head.lookAt(x, y, z) },
  }
}

/** 17. A door controller on a wall, its board and labelled terminals behind a hinged lid. */
export function doorController(): Openable {
  const g = new THREE.Group()
  box(g, [0.36, 0.44, 0.02], m.frame, 0, 0, 0.01)
  for (const s of [-1, 1]) {
    box(g, [0.012, 0.44, 0.08], m.frame, s * 0.174, 0, 0.06)
    box(g, [0.36, 0.012, 0.08], m.frame, 0, s * 0.214, 0.06)
  }
  // Board on standoffs: chips, relay, and a screw terminal beside each printed name.
  box(g, [0.29, 0.3, 0.004], m.pcb, 0, 0.035, 0.024)
  for (const x of [-0.13, 0.13]) for (const y of [-0.1, 0.17]) screw(g, x, y, 0.028, 'z', 0.007)
  const names = ['12V +', 'GND', 'LOCK', 'REX', 'DOOR SENSE']
  drawn(g, 0.13, 0.25, 256, (c, W, H) => {
    c.fillStyle = '#eef3ee'
    c.font = '700 40px sans-serif'
    c.textAlign = 'right'
    c.textBaseline = 'middle'
    names.forEach((t, i) => c.fillText(t, W - 6, (H * (i + 0.5)) / 5, W - 10))
  }, -0.005, 0.035, 0.0265, true)
  const colors = [m.red, m.rubber, m.yellow, m.blue, m.green]
  for (let i = 0; i < 5; i++) {
    const y = 0.135 - i * 0.05
    bev(g, [0.04, 0.032, 0.022], m.green, 0.095, y, 0.037, 0.003)
    screw(g, 0.095, y, 0.049, 'z', 0.008, m.brass)
    cable(g, [[0.114, y, 0.038], [0.14, y - 0.012, 0.045], [0.135 - i * 0.005, -0.13, 0.042], [0.05 - i * 0.012, -0.19, 0.05], [0.05 - i * 0.012, -0.214, 0.05]], colors[i], 0.0035)
  }
  bev(g, [0.055, 0.045, 0.028], m.blue, -0.09, -0.07, 0.04, 0.004)
  box(g, [0.045, 0.045, 0.008], m.shade, -0.085, 0.13, 0.03)
  for (let i = 0; i < 4; i++) cyl(g, 0.008, 0.02, m.graphite, -0.105 + i * 0.022, 0.07, 0.036, Math.PI / 2)
  box(g, [0.01, 0.01, 0.004], m.lampOk, -0.085, -0.025, 0.028)
  bev(g, [0.11, 0.02, 0.04], m.graphite, 0.026, -0.21, 0.05)
  cable(g, [[0.026, -0.21, 0.05], [0.026, -0.26, 0.045], [0.03, -0.31, 0.012]], m.rubber, 0.012)
  return hinged(g, -0.18, 0.102, 1.7, (leaf) => {
    bev(leaf, [0.36, 0.44, 0.016], m.steel, 0.18, 0, 0.008, 0.005)
    bev(leaf, [0.3, 0.38, 0.004], m.steel, 0.18, 0, 0.017, 0.002)
    for (const y of [-0.15, 0.15]) cyl(leaf, 0.008, 0.07, m.frame, 0.002, y, 0.016)
    cyl(leaf, 0.014, 0.012, m.bright, 0.315, 0, 0.022, Math.PI / 2, 0, 10)
    box(leaf, [0.003, 0.014, 0.002], m.shade, 0.315, 0, 0.029)
    label(leaf, 0.2, 0.06, ['DOOR 1', 'CONTROLLER'], 0.17, 0.13, 0.0195)
    for (const x of [0.04, 0.32]) for (const y of [-0.18, 0.18]) screw(leaf, x, y, 0.02, 'z', 0.006)
  }, 'lid')
}

/** 18. Six screens on a floor stand, each showing its own texture. */
export function monitorWall(screens: THREE.Texture[]) {
  const g = new THREE.Group()
  // Two mounting bars, a bezel with a back housing for each screen, and the stand.
  for (const y of [0.86, 1.24]) box(g, [1.6, 0.05, 0.03], m.frame, 0, y, -0.035)
  for (const x of [-0.55, 0.55]) {
    bev(g, [0.08, 1.2, 0.06], m.graphite, x, 0.63, -0.07)
    bev(g, [0.12, 0.035, 0.46], m.frame, x, 0.018, -0.04, 0.008)
    for (const z of [-0.24, 0.16]) cyl(g, 0.03, 0.012, m.rubber, x, 0.006, z)
    cable(g, [[x * 0.6, 0.72, -0.06], [x * 0.9, 0.5, -0.11], [x * 0.6, 0.04, -0.12]], m.rubber, 0.012)
  }
  // The two small players the screens run from, where the stand's leads end.
  for (const x of [-0.33, 0.33]) {
    bev(g, [0.14, 0.045, 0.1], m.graphite, x, 0.023, -0.12, 0.006)
    box(g, [0.008, 0.005, 0.002], m.lampOk, x + 0.05, 0.028, -0.171)
  }
  for (let i = 0; i < 6; i++) {
    const x = -0.54 + (i % 3) * 0.54, y = i < 3 ? 1.24 : 0.86
    bev(g, [0.53, 0.37, 0.028], m.graphite, x, y, 0, 0.006)
    bev(g, [0.3, 0.22, 0.02], m.shade, x, y, -0.02)
    box(g, [0.008, 0.005, 0.002], m.lampOk, x + 0.235, y - 0.178, 0.0145)
  }
  fuse(g)
  for (let i = 0; i < 6; i++) {
    const map = screens[i] ?? words(256, 160, [`CAM ${i + 1}`], '#2a3340', '#9ad1ad')
    face(g, 0.5, 0.34, map, -0.54 + (i % 3) * 0.54, i < 3 ? 1.243 : 0.863, 0.0145)
  }
  return { group: g }
}

/** A rack's worth of thin servers as four instanced meshes, however many there are. */
export function serverStack(count = 40) {
  const g = new THREE.Group()
  const bodies = new THREE.InstancedMesh(unit, m.graphite, count), sleds = new THREE.InstancedMesh(unit, m.bright, count * 4)
  // Ears, vents, latch levers and release tabs: one mesh, coloured piece by piece.
  const bits: [number, number, number, number, number, number, number][] = []
  const lamps = new THREE.InstancedMesh(unit, lit(0xffffff), count * 4)
  const at = new THREE.Matrix4(), tint = new THREE.Color()
  for (let u = 0; u < count; u++) {
    const y = u * 0.047 + 0.022
    bodies.setMatrixAt(u, at.makeScale(0.44, 0.042, 0.54).setPosition(0, y, 0))
    for (let i = 0; i < 4; i++) {
      const n = u * 4 + i, x = -0.162 + i * 0.087
      sleds.setMatrixAt(n, at.makeScale(0.08, 0.032, 0.012).setPosition(x, y, 0.276))
      bits.push([0.05, 0.007, 0.004, x - 0.008, y - 0.008, 0.2835, 0x39424c], [0.011, 0.009, 0.005, x + 0.028, y - 0.008, 0.284, 0x4b86bd], [0.05, 0.005, 0.001, x - 0.008, y + 0.006, 0.2825, 0x59636e])
      lamps.setMatrixAt(n, at.makeScale(0.007, 0.007, 0.004).setPosition(x + 0.028, y + 0.007, 0.283))
      lamps.setColorAt(n, tint.set(u % 5 === 0 && i === 1 ? 0xefa53a : 0x4ee08a))
    }
    for (const s of [-1, 1]) bits.push([0.034, 0.042, 0.004, s * 0.237, y, 0.285, 0x8e9aa6], [0.008, 0.008, 0.002, s * 0.243, y, 0.288, 0x39424c])
    for (let k = 0; k < 4; k++) bits.push([0.004, 0.028, 0.002, 0.18 + k * 0.009, y, 0.2705, 0x2f3740])
  }
  const detail = new THREE.InstancedMesh(unit, solid(0xffffff, 0.5, 0.35), bits.length)
  bits.forEach(([w, h, d, x, y, z, color], i) => {
    detail.setMatrixAt(i, at.makeScale(w, h, d).setPosition(x, y, z))
    detail.setColorAt(i, tint.set(color))
  })
  for (const mesh of [bodies, sleds, detail, lamps]) {
    mesh.userData.seeThrough = true
    mesh.computeBoundingSphere()
    g.add(mesh)
  }
  return { group: g }
}

/** Stand a prop in a scene. */
export function put<T extends { group: THREE.Group }>(scene: THREE.Scene, prop: T, x: number, y: number, z: number, turn = 0): T {
  prop.group.userData.object ??= `prop at ${x} ${z}`
  prop.group.position.set(x, y, z)
  prop.group.rotation.y = turn
  scene.add(prop.group)
  return prop
}
