import { useEffect, useMemo, useState } from 'react'
import { useAtlas } from '../store.js'
import { loadOrgan } from './organLoader.js'
import * as THREE from 'three'

const BLACK = new THREE.Color('#000000')

export default function StandaloneOrgan() {
  const key = useAtlas((s) => s.galleryOrgan)
  const selected = useAtlas((s) => s.galleryStructure)
  const hiddenOrganStructures = useAtlas((s) => s.hiddenOrganStructures)
  const [entry, setEntry] = useState(null)

  useEffect(() => {
    let alive = true
    setEntry(null)
    useAtlas.getState().setGalleryReady(false)
    if (!key) return () => { alive = false }
    loadOrgan(key).then((value) => {
      if (!alive) return
      for (const list of value.meshes.values()) for (const mesh of list) {
        const mat = mesh.material
        mat.opacity = 1
        mat.transparent = false
        mat.depthWrite = true
        mat.needsUpdate = true
      }
      setEntry(value)
      useAtlas.getState().setGalleryReady(true)
    }).catch((error) => {
      if (alive) useAtlas.getState().setGalleryError(error?.message || 'بارگذاری مدل ناموفق بود.')
    })
    return () => { alive = false }
  }, [key])

  const placement = useMemo(() => {
    if (!entry) return null
    const box = new THREE.Box3().setFromObject(entry.scene)
    const center = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    const scale = 1.35 / Math.max(size.x, size.y, size.z, 0.001)
    const half = size.multiplyScalar(scale * 0.5)
    return {
      position: [-center.x * scale, -center.y * scale, -center.z * scale],
      scale,
      bounds: [[-half.x, -half.y, -half.z], [half.x, half.y, half.z]],
    }
  }, [entry])

  useEffect(() => {
    if (!entry) return
    for (const [id, list] of entry.meshes) for (const mesh of list) {
      const active = id === selected
      mesh.visible = !hiddenOrganStructures.has(key + ':' + id)
      mesh.material.emissive.copy(active ? mesh.material.color : BLACK)
      mesh.material.emissiveIntensity = active ? 0.32 : 0
      mesh.material.opacity = !selected || active ? 1 : 0.24
      mesh.material.transparent = !!selected
      mesh.material.depthWrite = !selected
      mesh.material.needsUpdate = true
    }
  }, [entry, selected, hiddenOrganStructures, key])

  useEffect(() => {
    if (placement) useAtlas.getState().cameraCommand('box', placement.bounds)
  }, [placement, key])

  if (!entry || !placement) return null
  const onClick = (event) => {
    if (event.delta > 5) return
    const hit = event.intersections.find((item) => item.object.userData.structureId)
    if (!hit) return
    event.stopPropagation()
    useAtlas.getState().setGalleryStructure(hit.object.userData.structureId)
  }

  return (
    <group position={placement.position} scale={placement.scale}>
      <primitive object={entry.scene} onClick={onClick}
        onPointerOver={(event) => { event.stopPropagation(); document.body.style.cursor = 'pointer' }}
        onPointerOut={() => { document.body.style.cursor = '' }} />
    </group>
  )
}
