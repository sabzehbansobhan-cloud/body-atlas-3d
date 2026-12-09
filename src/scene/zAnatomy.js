import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { asset } from '../bodies.js'
import { FEATURED, QUIZ } from '../data.js'
import { ORGANS } from '../organs.js'

const loader = new FBXLoader()
const FILES = [
  { key: 'skeletal', file: 'SkeletalSystem100.fbx', system: 'skeletal' },
  { key: 'muscular', file: 'MuscularSystem100.fbx', system: 'muscular' },
  { key: 'joints', file: 'Joints100.fbx', system: 'connective' },
  { key: 'cardiovascular', file: 'CardioVascular41.fbx', system: 'cardiac' },
  { key: 'lymphoid', file: 'LymphoidOrgans100.fbx', system: 'lymphatic' },
  { key: 'nervous', file: 'NervousSystem100.fbx', system: 'nervous' },
  { key: 'visceral', file: 'VisceralSystem100.fbx', system: 'digestive' },
]
const EXCLUDED = /\b(penis|penile|testis|testicular|testicle|scrotum|glans|external genital)\b/i
const RESPIRATORY = /lung|trachea|bronch|airway|laryn|pharyn|nasal|respirat|pleur/i
const URINARY = /kidney|renal|ureter|urinary|urinary bladder|urinary tract|nephro/i
const ENDOCRINE = /thyroid|parathyroid|adrenal|suprarenal|pituitary|hypophysis|pineal|endocrine|hypothalam/i
const REPRODUCTIVE = /ovary|ovarian|uterus|uterine|vagina|vaginal|uterine tube|fallopian|prostate|seminal vesicle|reproductive/i
const CARDIAC = /\bheart\b|myocard|cardiac|pericard/i
const MUSCLE = /muscle|musculus|muscular/i
const CONNECTIVE = /ligament|tendon|fascia|bursa|cartilage|meniscus|articular disc|joint capsule/i
const VENOUS = /vein|venous|vena\b|venae|venule/i
const ARTERIAL = /artery|arterial|arteria|aorta|arteriole/i

function cleanName(raw) {
  let name = String(raw || 'Unnamed structure').replace(/\.(?:001|002|003|004|005)$/i, '').trim()
  const side = name.match(/\.(l|r)$/i)?.[1]?.toLowerCase()
  name = name.replace(/\.(?:l|r|m|g|t|j|i)$/i, '')
    .replace(/\s+/g, ' ')
    .replace(/^\(|\)$/g, '')
    .trim() || 'Unnamed structure'
  if (side === 'l' && !/^(left|right)\b/i.test(name)) name = `Left ${name}`
  if (side === 'r' && !/^(left|right)\b/i.test(name)) name = `Right ${name}`
  return name
}

function conceptName(name) {
  return name.toLowerCase()
    .replace(/^(left|right|bilateral)\s+/i, '')
    .replace(/\s+(left|right)$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function classify(fileKey, name) {
  const n = name.toLowerCase()
  if (EXCLUDED.test(n)) return null
  if (fileKey === 'skeletal' || fileKey === 'muscular') {
    if (CONNECTIVE.test(n)) return 'connective'
    if (MUSCLE.test(n)) return 'muscular'
  }
  if (fileKey === 'cardiovascular') {
    if (VENOUS.test(n)) return 'venous'
    if (ARTERIAL.test(n)) return 'arterial'
    if (CARDIAC.test(n)) return 'cardiac'
    return 'arterial'
  }
  if (fileKey === 'visceral') {
    if (RESPIRATORY.test(n)) return 'respiratory'
    if (URINARY.test(n)) return 'urinary'
    if (ENDOCRINE.test(n)) return 'endocrine'
    if (REPRODUCTIVE.test(n)) return 'reproductive'
    return 'digestive'
  }
  return FILES.find((f) => f.key === fileKey)?.system ?? null
}

function getMeshes(group) {
  const found = []
  group.updateMatrixWorld(true)
  group.traverse((object) => {
    if (!object.isMesh || !object.geometry?.attributes?.position) return
    const name = cleanName(object.name || object.geometry.name)
    const system = classify(group.userData.systemKey, name)
    if (!system) return
    const geometry = object.geometry.clone()
    geometry.applyMatrix4(object.matrixWorld)
    if (!geometry.index) {
      const count = geometry.attributes.position.count
      const ids = new Uint32Array(count)
      for (let i = 0; i < count; i++) ids[i] = i
      geometry.setIndex(new THREE.BufferAttribute(ids, 1))
    }
    if (!geometry.attributes.normal) geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    if (!geometry.boundingBox || geometry.attributes.position.count < 3) {
      geometry.dispose()
      return
    }
    found.push({ name, system, geometry })
  })
  return found
}

function packChunk(entries, scale, offset, prefix) {
  const prepared = []
  let bytes = 0
  for (const entry of entries) {
    const g = entry.geometry
    g.scale(scale, scale, scale)
    g.translate(offset.x, offset.y, offset.z)
    g.computeBoundingBox()
    const positionAttribute = g.attributes.position
    const normalAttribute = g.attributes.normal
    const vertexCount = positionAttribute.count
    const indexCount = g.index.count
    const pos = new Float32Array(vertexCount * 3)
    const normal = new Float32Array(vertexCount * 3)
    for (let v = 0; v < vertexCount; v++) {
      pos[v * 3] = positionAttribute.getX(v)
      pos[v * 3 + 1] = positionAttribute.getY(v)
      pos[v * 3 + 2] = positionAttribute.getZ(v)
      normal[v * 3] = normalAttribute.getX(v)
      normal[v * 3 + 1] = normalAttribute.getY(v)
      normal[v * 3 + 2] = normalAttribute.getZ(v)
    }
    const idx = g.index.array
    bytes = Math.ceil(bytes / 4) * 4
    const positions = bytes; bytes += vertexCount * 3 * 4
    bytes = Math.ceil(bytes / 2) * 2
    const normals = bytes; bytes += vertexCount * 3 * 2
    bytes = Math.ceil(bytes / 4) * 4
    const indices = bytes; bytes += indexCount * 4
    const box = g.boundingBox
    prepared.push({
      entry, positions, normals, indices, vertexCount, indexCount,
      bounds: [box.min.toArray(), box.max.toArray()],
      sourcePositions: pos, sourceNormals: normal, sourceIndices: idx,
    })
  }
  const buffer = new ArrayBuffer(bytes)
  for (const p of prepared) {
    new Float32Array(buffer, p.positions, p.vertexCount * 3).set(p.sourcePositions)
    const n = new Int16Array(buffer, p.normals, p.vertexCount * 3)
    for (let i = 0; i < p.sourceNormals.length; i++) n[i] = Math.max(-32767, Math.min(32767, Math.round(p.sourceNormals[i] * 32767)))
    new Uint32Array(buffer, p.indices, p.indexCount).set(p.sourceIndices)
  }
  for (const entry of entries) entry.geometry.dispose()
  return { buffer, parts: prepared.map((p, i) => ({
    id: `za-${prefix}-${i}`, 
    name: p.entry.name,
    system: p.entry.system,
    positions: p.positions,
    normals: p.normals,
    indices: p.indices,
    vertexCount: p.vertexCount,
    indexCount: p.indexCount,
    bounds: p.bounds,
  })) }
}

/** Parse the supplied FBX set into the packed geometry format used by the existing atlas renderer. */
export async function buildZAnatomyAtlas({ signal, onProgress = () => {} }) {
  const chunks = []
  const parts = []
  const conceptMap = new Map()
  const conceptTerms = new Set([
    ...FEATURED.flatMap((item) => item.concepts),
    ...QUIZ.flatMap((item) => item.concepts),
    ...Object.values(ORGANS).flatMap((item) => item.concepts),
    'skull', 'cranium', 'vertebral column', 'spine', 'lung', 'kidney', 'heart', 'liver', 'stomach', 'brain',
  ].map((name) => name.toLowerCase()))
  let canonicalBounds = null
  let scale = 1
  let offset = new THREE.Vector3()
  let triangles = 0

  for (let i = 0; i < FILES.length; i++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const spec = FILES[i]
    const group = await loader.loadAsync(asset(`models/z-anatomy/${spec.file}`), (event) => {
      if (event.total) onProgress((i + event.loaded / event.total) / FILES.length)
    })
    group.userData.systemKey = spec.key
    const entries = getMeshes(group)
    group.clear()
    if (signal?.aborted) {
      entries.forEach((entry) => entry.geometry.dispose())
      throw new DOMException('Aborted', 'AbortError')
    }
    if (!entries.length) throw new Error(`No usable anatomical meshes found in ${spec.file}.`)

    // The complete skeletal reference defines the shared body scale and origin.
    if (i === 0) {
      canonicalBounds = new THREE.Box3()
      for (const entry of entries) canonicalBounds.union(entry.geometry.boundingBox)
      const height = canonicalBounds.max.y - canonicalBounds.min.y
      if (canonicalBounds.isEmpty() || !Number.isFinite(height) || height <= 0) {
        entries.forEach((entry) => entry.geometry.dispose())
        throw new Error('The Z-Anatomy reference body has invalid dimensions.')
      }
      scale = 1.73 / height
      const centreX = (canonicalBounds.min.x + canonicalBounds.max.x) / 2
      const centreZ = (canonicalBounds.min.z + canonicalBounds.max.z) / 2
      offset = new THREE.Vector3(-centreX * scale, -canonicalBounds.min.y * scale, -centreZ * scale)
    }

    // Pack and release one FBX at a time to keep peak memory use manageable.
    const packed = packChunk(entries, scale, offset, spec.key)
    const chunkIndex = chunks.length
    chunks.push({ buffer: packed.buffer, bytes: packed.buffer.byteLength, url: spec.file })
    for (const part of packed.parts) {
      part.chunk = chunkIndex
      parts.push(part)
      triangles += part.indexCount / 3
      const full = part.name.toLowerCase()
      const base = conceptName(part.name)
      const names = new Set([full, base])
      for (const term of conceptTerms) {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        if (new RegExp(`(?:^|\\b)${escaped}(?:$|\\b)`, 'i').test(full)) names.add(term)
      }
      for (const name of names) {
        if (!name) continue
        if (!conceptMap.has(name)) conceptMap.set(name, new Set())
        conceptMap.get(name).add(part.id)
      }
    }
    onProgress((i + 1) / FILES.length)
  }

  const concepts = [...conceptMap].map(([name, elements]) => ({ name, elements: [...elements] }))
  if (!parts.length) throw new Error('No anatomical structures were found in the Z-Anatomy FBX files.')
  return { source: 'Z-Anatomy PC-Version FBX set', parts, concepts, chunks, triangles }
}
