import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { FEATURED, QUIZ } from '../data.js'
import { ORGANS } from '../organs.js'

// Published, Meshopt-compressed Z-Anatomy GLB set. The upstream manifest and
// nine small system files are version-pinned so the model cannot silently drift.
const BASE = 'https://raw.githubusercontent.com/lucaspalharesbarbosa/astronaut-health-intelligence-platform/53b679287cc618724a175063cb7e8ed0c9587f4d/frontend/web/public/anatomy/'
const loader = new GLTFLoader()
loader.setMeshoptDecoder(MeshoptDecoder)

const SYSTEM_FILES = [
  'integumentary', 'skeletal', 'muscular', 'cardiovascular',
  'respiratory', 'nervous', 'digestive', 'urinary', 'other',
]

const EXCLUDED = /\b(penis|penile|testis|testicular|testicle|scrotum|glans|external genital|urethra|prostate|seminal gland|vas deferens)\b/i
const RESPIRATORY = /lung|trachea|bronch|airway|laryn|pharyn|nasal|respirat|pleur/i
const URINARY = /kidney|renal|ureter|urinary|nephro/i
const ENDOCRINE = /thyroid|parathyroid|adrenal|suprarenal|pituitary|hypophysis|pineal|endocrine|hypothalam/i
const LYMPHATIC = /lymph|thymus|spleen|tonsil/i
const SENSORY = /eye|eyeball|retina|optic|olfactory|nose|ear|cochlea|vestibul/i
const CARDIAC = /\bheart\b|myocard|cardiac|pericard/i
const VENOUS = /vein|venous|vena\b|venae|venule/i
const ARTERIAL = /artery|arterial|arteria|aorta|arteriole/i
const CONNECTIVE = /ligament|tendon|fascia|bursa|cartilage|meniscus|articular disc|joint capsule/i

function systemOf(structure) {
  const name = String(structure.name || '').toLowerCase()
  const source = structure.system
  if (EXCLUDED.test(name)) return null
  if (source === 'cardiovascular') {
    if (VENOUS.test(name)) return 'venous'
    if (CARDIAC.test(name)) return 'cardiac'
    return 'arterial'
  }
  if (source === 'digestive') return RESPIRATORY.test(name) ? 'respiratory' : URINARY.test(name) ? 'urinary' : 'digestive'
  if (source === 'respiratory') return 'respiratory'
  if (source === 'urinary') return 'urinary'
  if (source === 'other') {
    if (LYMPHATIC.test(name)) return 'lymphatic'
    if (SENSORY.test(name)) return 'sensory'
    return 'endocrine'
  }
  if (source === 'skeletal' && CONNECTIVE.test(name)) return 'connective'
  return SYSTEM_FILES.includes(source) ? source : null
}

function partName(structure) {
  return String(structure.name || 'Unnamed structure')
    .replace(/\s+/g, ' ')
    .trim()
}

function findStructureId(object, known) {
  for (let node = object; node; node = node.parent) {
    const original = node.userData?.name
    if (original && known.has(original)) return original
    if (known.has(node.name)) return node.name
  }
  return null
}

function packGeometry(geometry, id, name, system, chunkIndex, serial) {
  const g = geometry
  const position = g.attributes.position
  const normal = g.attributes.normal
  const index = g.index
  if (!position || position.count < 3 || (index && index.count < 3)) {
    g.dispose()
    return null
  }
  const vertexCount = position.count
  const indexCount = index ? index.count : position.count
  const bytes = vertexCount * 3 * 4 + vertexCount * 3 * 2 + indexCount * 4 + 16
  const buffer = new ArrayBuffer(bytes)
  let offset = 0
  offset = Math.ceil(offset / 4) * 4
  const positions = offset
  const p = new Float32Array(buffer, positions, vertexCount * 3)
  for (let i = 0; i < vertexCount; i++) {
    p[i * 3] = position.getX(i)
    p[i * 3 + 1] = position.getY(i)
    p[i * 3 + 2] = position.getZ(i)
  }
  offset = positions + vertexCount * 3 * 4
  offset = Math.ceil(offset / 2) * 2
  const normals = offset
  const n = new Int16Array(buffer, normals, vertexCount * 3)
  for (let i = 0; i < vertexCount; i++) {
    n[i * 3] = Math.round(THREE.MathUtils.clamp(normal.getX(i), -1, 1) * 32767)
    n[i * 3 + 1] = Math.round(THREE.MathUtils.clamp(normal.getY(i), -1, 1) * 32767)
    n[i * 3 + 2] = Math.round(THREE.MathUtils.clamp(normal.getZ(i), -1, 1) * 32767)
  }
  offset = normals + vertexCount * 3 * 2
  offset = Math.ceil(offset / 4) * 4
  const indices = offset
  const ix = new Uint32Array(buffer, indices, indexCount)
  for (let i = 0; i < indexCount; i++) ix[i] = index ? index.getX(i) : i
  g.computeBoundingBox()
  const bounds = [g.boundingBox.min.toArray(), g.boundingBox.max.toArray()]
  g.dispose()
  return {
    buffer,
    part: {
      id: `za-${id}-${serial}`, name, system, chunk: chunkIndex,
      positions, normals, indices, vertexCount, indexCount, bounds,
    },
  }
}

/** Convert the GLB system meshes into the existing atlas renderer's packed format. */
export async function buildZAnatomyAtlas({ signal, onProgress = () => {} }) {
  const manifestResponse = await fetch(BASE + 'manifest.json', { signal })
  if (!manifestResponse.ok) throw new Error('The Z-Anatomy GLB manifest could not be downloaded.')
  const manifest = await manifestResponse.json()
  if (!Array.isArray(manifest.structures) || !Array.isArray(manifest.systems)) {
    throw new Error('The Z-Anatomy GLB manifest has an unsupported format.')
  }

  const structureById = new Map(manifest.structures.map((s) => [s.id, s]))
  const parts = []
  const chunks = []
  const conceptMap = new Map()
  const conceptTerms = new Set([
    ...FEATURED.flatMap((item) => item.concepts),
    ...QUIZ.flatMap((item) => item.concepts),
    ...Object.values(ORGANS).flatMap((item) => item.concepts),
    'skull', 'cranium', 'vertebral column', 'spine', 'lung', 'kidney', 'heart', 'liver', 'stomach', 'brain',
  ].map((name) => name.toLowerCase()))
  let serial = 0
  let triangles = 0

  for (let fileIndex = 0; fileIndex < manifest.systems.length; fileIndex++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const file = manifest.systems[fileIndex]
    if (!SYSTEM_FILES.includes(file.id)) continue
    const response = await fetch(BASE + file.file, { signal })
    if (!response.ok) throw new Error(`Could not download Z-Anatomy ${file.file} (${response.status}).`)
    const bytes = await response.arrayBuffer()
    if (bytes.byteLength < 12 || new DataView(bytes).getUint32(0, true) !== 0x46546c67) {
      throw new Error(`The downloaded ${file.file} is not a valid GLB file.`)
    }
    const gltf = await loader.parseAsync(bytes, BASE)
    gltf.scene.updateMatrixWorld(true)
    const ids = new Set(manifest.structures.filter((s) => s.system === file.id).map((s) => s.id))
    const chunkIndex = chunks.length
    const chunkParts = []
    gltf.scene.traverse((object) => {
      if (!object.isMesh) return
      const structureId = findStructureId(object, ids)
      const structure = structureById.get(structureId)
      if (!structure) return
      const system = systemOf(structure)
      if (!system) return
      const geometry = object.geometry.clone()
      geometry.applyMatrix4(object.matrixWorld)
      if (!geometry.attributes.normal) geometry.computeVertexNormals()
      const packed = packGeometry(geometry, structure.id, partName(structure), system, chunkIndex, serial++)
      if (!packed) return
      packed.part._buffer = packed.buffer
      chunkParts.push(packed.part)
      parts.push(packed.part)
      triangles += packed.part.indexCount / 3

      const full = partName(structure).toLowerCase()
      const base = full.replace(/^(left|right|bilateral)\s+/i, '').replace(/\s+(left|right)$/i, '')
      const names = new Set([full, base])
      // The source splits the vertebral column into cervical, thoracic and lumbar groups;
      // expose them together under the existing spine / vertebral-column concepts too.
      if (/vertebra|sacrum|coccyx/i.test(full)) {
        names.add('spine')
        names.add('vertebral column')
      }
      for (const term of conceptTerms) {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        if (new RegExp(`(?:^|\\b)${escaped}(?:$|\\b)`, 'i').test(full)) names.add(term)
      }
      for (const name of names) {
        if (!name) continue
        if (!conceptMap.has(name)) conceptMap.set(name, new Set())
        conceptMap.get(name).add(packed.part.id)
      }
    })
    gltf.scene.clear()
    if (!chunkParts.length) throw new Error(`No recognized anatomical structures were found in ${file.file}.`)
    // Rebuild the per-mesh buffers into one contiguous chunk; offsets remain explicit in parts.
    let size = 0
    const prepared = chunkParts.map((p) => {
      size = Math.ceil(size / 4) * 4
      const positions = size; size += p.vertexCount * 3 * 4
      size = Math.ceil(size / 2) * 2
      const normals = size; size += p.vertexCount * 3 * 2
      size = Math.ceil(size / 4) * 4
      const indices = size; size += p.indexCount * 4
      return { p, positions, normals, indices }
    })
    const packedBuffer = new ArrayBuffer(size)
    for (const item of prepared) {
      const { p } = item
      new Float32Array(packedBuffer, item.positions, p.vertexCount * 3).set(new Float32Array(p._buffer, p.positions, p.vertexCount * 3))
      new Int16Array(packedBuffer, item.normals, p.vertexCount * 3).set(new Int16Array(p._buffer, p.normals, p.vertexCount * 3))
      new Uint32Array(packedBuffer, item.indices, p.indexCount).set(new Uint32Array(p._buffer, p.indices, p.indexCount))
      p.positions = item.positions
      p.normals = item.normals
      p.indices = item.indices
      delete p._buffer
    }
    chunks.push({ buffer: packedBuffer, bytes: packedBuffer.byteLength, url: file.file })
    onProgress((fileIndex + 1) / manifest.systems.length)
  }

  const concepts = [...conceptMap].map(([name, elements]) => ({ name, elements: [...elements] }))
  if (!parts.length) throw new Error('No anatomical structures were found in the Z-Anatomy GLB files.')
  return { source: 'Z-Anatomy GLB atlas · CC BY-SA 4.0', parts, concepts, chunks, triangles }
}
