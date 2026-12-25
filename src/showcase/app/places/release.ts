/**
 * Lets go of everything a room gave its renderer. Some materials and pictures are made once and used by every room.
 * A renderer listens on each one it has drawn, and through that listener the shared material held on to the renderer,
 * and the renderer to its whole room: every visit to a place stayed in memory. Disposing is what takes the listener
 * off. A shared one is simply built again by the next room that draws it.
 */
import * as THREE from 'three'
import { UniformsLib } from 'three'

const kits: object[] = []

/** For materials a room swaps between as it goes: whichever is not on anything when the room is left is let go too. */
export function shared<T extends object>(kit: T) {
  kits.push(kit)
  return kit
}

export function releaseRoom(scene: THREE.Scene) {
  const textures = new Set<THREE.Texture>(), materials = new Set<THREE.Material>()
  const seen = (value: unknown) => { if (value instanceof THREE.Texture) textures.add(value) }
  seen(scene.environment)
  seen(scene.background)
  scene.traverse((o) => {
    const { geometry, material } = o as Partial<THREE.Mesh>
    geometry?.dispose()
    for (const m of [material].flat()) if (m) materials.add(m)
    if (o instanceof THREE.InstancedMesh || o instanceof THREE.BatchedMesh) o.dispose()
    if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose()
    if (o instanceof THREE.Light) o.dispose()
  })
  for (const kit of kits) for (const m of Object.values(kit)) if (m instanceof THREE.Material) materials.add(m)
  for (const m of materials) {
    Object.values(m).forEach(seen)
    if (m instanceof THREE.ShaderMaterial) Object.values(m.uniforms).forEach((u) => seen(u.value))
    m.dispose()
  }
  // The tables that light from a window is worked out with.
  const lib = UniformsLib as unknown as Record<string, unknown>
  for (const name of ['LTC_FLOAT_1', 'LTC_FLOAT_2', 'LTC_HALF_1', 'LTC_HALF_2']) seen(lib[name])
  textures.forEach((t) => t.dispose())
  // Whatever might still hold on to the renderer then holds no room with it.
  scene.clear()
}
