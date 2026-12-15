import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { FEATURED, QUIZ } from '../data.js'
import { ORGANS } from '../organs.js'

// Anatria's male atlas is a curated, named GLB distribution derived from
// Z-Anatomy / BodyParts3D. Pin the source commit so assets cannot silently drift.
const BASE = 'https://raw.githubusercontent.com/Nurkan1/Anatria-3D/7830e3eb02851a94fb310ed523e3966cb2aab833/public/anatomy/'
const loader = new GLTFLoader()
loader.setMeshoptDecoder(MeshoptDecoder)
const draco = new DRACOLoader()
draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.186.1/examples/jsm/libs/draco/')
loader.setDRACOLoader(draco)

const CONNECTIVE = /ligament|tendon|tendinous|bursa|cartilage|meniscus|articular|joint capsule|intervertebral disc|labrum|retinaculum|aponeurosis|interosseous membrane/i
// Broad fascial sheets are not the same selectable layer as discrete tendons,
// ligaments and cartilage; including them creates a misleading body-wide veil.
// Exclude broad superficial fascia sheets that look like a body-wide shell,
// plus the epicranial aponeurosis until a scalp/skin surface is available.
// Do not match muscle names such as tensor fasciae latae.
const FASCIA = /^(?:dorsal fascia of hand|superficial layer of temporal fascia|deep fascia of .+|thoracolumbar fascia|fascia lata)(?: \((?:left|right)\))?$/i
const MISLEADING_SURFACE_SHEETS = /^epicranial aponeurosis(?: \((?:left|right)\))?$/i
const SENSORY = /eye|eyeball|retina|optic|cornea|sclera|iris|lens|pupil|olfactory|nose|\bear\b|cochlea|vestibul|lacrimal|auricle|concha|antihelix|antitragus|helix/i
const BRAIN = /brain|cerebr|encephal|midbrain|cerebell|pons|medulla oblongata|thalamus|hypothalamus|telencephalon|diencephalon/i
const VENOUS = /vein|venous|vena\b|venae|venule/i
const CARDIAC = /\bheart\b|myocard|cardiac|pericard/i

function muscleLayerOf(organ) {
  const name = String(organ.name_en || '').toLowerCase()
  const path = (organ.path || []).join(' > ').toLowerCase()

  // Attachment patches and fascial sheets are not muscle bellies. Keep them
  // out of the two muscle controls (connective structures are classified below).
  if (path.includes('muscular insertions') || path === 'fascia' || path === 'superficial muscles' ||
      /fascia|aponeurosis|tendon|tendinous arch|bursa|retinaculum/i.test(name)) return null

  // Prefer the source atlas hierarchy when it explicitly identifies depth.
  // The source's "superficial gluteal muscles" is a regional group, not a
  // true depth layer: gluteus medius/minimus belong in the deep layer.
  // Use that path only as a hint for gluteus maximus and tensor fasciae latae.
  const sourceSuperficial =
    path.includes('superficial muscles of head') ||
    (path.includes('superficial gluteal muscles') &&
      /\b(gluteus maximus|tensor fasciae latae)\b/.test(name))
  const sourceDeep =
    path.includes('deep gluteal muscles') ||
    path.includes('deep muscles') ||
    path.includes('deep layer')

  // Named superficial muscles whose source path is only a broad region or
  // compartment. Everything else defaults to deep so every muscle belly is
  // assigned exactly once, rather than left in a generic "muscular" system.
  const namedSuperficial =
    /\b(superficial part|superficial head)\b/.test(name) ||
    /\b(platysma|sternocleidomastoid|trapezius|latissimus dorsi|deltoid|pectoralis major|serratus anterior|external abdominal oblique|rectus abdominis|biceps brachii|triceps brachii|brachioradialis|sartorius|gracilis|rectus femoris|vastus lateralis|vastus medialis|gastrocnemius|tibialis anterior|fibularis longus|fibularis brevis|gluteus maximus|orbicularis oculi|orbicularis oris|zygomaticus|buccinator|risorius|mentalis|nasalis|procerus|frontalis|occipitalis|depressor anguli oris|depressor labii inferioris|levator anguli oris|levator labii superioris)\b/.test(name)

  if (sourceDeep) return 'muscular_deep'
  return sourceSuperficial || namedSuperficial ? 'muscular_superficial' : 'muscular_deep'
}

function systemOf(organ) {
  const name = String(organ.name_en || '').toLowerCase()
  // Connective structures are curated into their own selectable/color layer,
  // even when the source manifest stores them under muscular or skeletal.
  if (CONNECTIVE.test(name)) return 'connective'
  switch (organ.system) {
    case 'skeletal': return 'skeletal'
    case 'muscular': return muscleLayerOf(organ)
    case 'cardiovascular':
      if (VENOUS.test(name)) return 'venous'
      if (CARDIAC.test(name)) return 'cardiac'
      return 'arterial'
    case 'nervous':
      if ((organ.path || []).includes('Spinal cord')) return 'spinal_cord'
      if ((organ.path || []).includes('Peripheral nervous system')) return 'peripheral_nerves'
      return SENSORY.test(name) ? 'sensory' : 'nervous'
    case 'respiratory': return 'respiratory'
    case 'digestive': return 'digestive'
    case 'renal': return 'urinary'
    case 'endocrine': return 'endocrine'
    case 'lymphatic': return 'lymphatic'
    case 'reproductive': return 'reproductive'
    case 'regional': return 'skin'
    default: return null
  }
}

function partName(organ) {
  return String(organ.name_en || organ.organ_id || 'Unnamed structure').replace(/\s+/g, ' ').trim()
}

function nodeNameKeys(value) {
  const raw = String(value || '').trim()
  if (!raw) return []
  const variants = new Set([raw])
  // Anatria's manifest uses ".l"/".r" node suffixes, while some GLB
  // exporters preserve "(left)"/"(right)" in the actual node name.
  const side = raw.match(/(?:[._\s-](l|r)|\((left|right)\))$/i)
  if (side) {
    const word = side[1] ? (side[1].toLowerCase() === 'l' ? 'left' : 'right') : side[2].toLowerCase()
    variants.add(raw.replace(/(?:[._\s-](?:l|r)|\((?:left|right)\))$/i, '') + ' ' + word)
    variants.add(raw.replace(/(?:[._\\s-](?:l|r)|\\((?:left|right)\\))$/i, '') + ' (' + word + ')')
  }
  const keys = new Set()
  for (const variant of variants) {
    keys.add(variant)
    keys.add(THREE.PropertyBinding.sanitizeNodeName(variant))
    keys.add(variant.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''))
  }
  return [...keys].filter(Boolean)
}

function indexNodeName(nodes, name, object) {
  for (const key of nodeNameKeys(name)) {
    if (!nodes.has(key)) nodes.set(key, object)
    else if (nodes.get(key) !== object) nodes.set(key, null)
  }
}

function findOrganNode(nodes, organ) {
  for (const name of [organ.node, organ.name_en, organ.organ_id]) {
    for (const key of nodeNameKeys(name)) {
      const match = nodes.get(key)
      if (match) return match
    }
  }
  return null
}

function reverseTriangleWinding(geometry) {
  const index = geometry.index
  if (!index) return
  for (let i = 0; i + 2 < index.count; i += 3) {
    const b = index.getX(i + 1)
    index.setX(i + 1, index.getX(i + 2))
    index.setX(i + 2, b)
  }
  index.needsUpdate = true
}

function packGeometry(geometry, id, name, system, chunkIndex, serial) {
  const position = geometry.attributes.position
  const normal = geometry.attributes.normal
  const index = geometry.index
  if (!position || position.count < 3 || (index && index.count < 3)) {
    geometry.dispose()
    return null
  }
  const vertexCount = position.count
  const indexCount = index ? index.count : position.count
  const bytes = vertexCount * 3 * 4 + vertexCount * 3 * 2 + indexCount * 4 + 16
  const buffer = new ArrayBuffer(bytes)
  const positions = 0
  const p = new Float32Array(buffer, positions, vertexCount * 3)
  for (let i = 0; i < vertexCount; i++) {
    p[i * 3] = position.getX(i)
    p[i * 3 + 1] = position.getY(i)
    p[i * 3 + 2] = position.getZ(i)
  }
  const normals = Math.ceil((positions + vertexCount * 3 * 4) / 2) * 2
  const n = new Int16Array(buffer, normals, vertexCount * 3)
  if (normal) {
    for (let i = 0; i < vertexCount; i++) {
      n[i * 3] = Math.round(THREE.MathUtils.clamp(normal.getX(i), -1, 1) * 32767)
      n[i * 3 + 1] = Math.round(THREE.MathUtils.clamp(normal.getY(i), -1, 1) * 32767)
      n[i * 3 + 2] = Math.round(THREE.MathUtils.clamp(normal.getZ(i), -1, 1) * 32767)
    }
  } else {
    geometry.computeVertexNormals()
    for (let i = 0; i < vertexCount; i++) {
      n[i * 3] = Math.round(THREE.MathUtils.clamp(geometry.attributes.normal.getX(i), -1, 1) * 32767)
      n[i * 3 + 1] = Math.round(THREE.MathUtils.clamp(geometry.attributes.normal.getY(i), -1, 1) * 32767)
      n[i * 3 + 2] = Math.round(THREE.MathUtils.clamp(geometry.attributes.normal.getZ(i), -1, 1) * 32767)
    }
  }
  const indices = Math.ceil((normals + vertexCount * 3 * 2) / 4) * 4
  const ix = new Uint32Array(buffer, indices, indexCount)
  for (let i = 0; i < indexCount; i++) ix[i] = index ? index.getX(i) : i
  geometry.computeBoundingBox()
  const bounds = [geometry.boundingBox.min.toArray(), geometry.boundingBox.max.toArray()]
  geometry.dispose()
  return {
    buffer,
    part: {
      id: `anatria-${id}-${serial}`, name, system, chunk: chunkIndex,
      positions, normals, indices, vertexCount, indexCount, bounds,
    },
  }
}

function conceptNames(organ) {
  const full = partName(organ).toLowerCase()
  const base = full
    .replace(/\s*\((left|right|bilateral)\)$/i, '')
    .replace(/^(left|right|bilateral)\s+/i, '')
    .replace(/\s+(left|right)$/i, '')
    .trim()
  const concepts = new Set([full, base])
  // Preserve the source hierarchy as searchable group selections. In
  // particular, the spinal cord is represented by its named internal
  // structures and roots, while spinal/cranial nerve branches remain
  // independently selectable as well as selectable by their parent group.
  const path = new Set(organ.path || [])
  if (path.has('Spinal cord')) concepts.add('spinal cord')
  if (path.has('Spinal nerves')) concepts.add('spinal nerves')
  if (path.has('Cranial nerves')) concepts.add('cranial nerves')
  if (path.has('Peripheral nervous system')) concepts.add('peripheral nervous system')
  return concepts
}


function createSpinalCordGeometry() {
  // BodyParts3D / Anatria use metres, with the head at +Y and the back at -Z.
  // This centreline follows the existing vertebral canal from the cervicomedullary
  // junction to the L1/L2 conus; the source GLB has canal tracts and cauda equina,
  // but no continuous external spinal-cord surface.
  const points = [
    [0, 1.545, -0.047],
    [0, 1.515, -0.049],
    [0, 1.485, -0.052],
    [0, 1.455, -0.056],
    [0, 1.425, -0.061],
    [0, 1.390, -0.067],
    [0, 1.350, -0.071],
    [0, 1.310, -0.072],
    [0, 1.270, -0.069],
    [0, 1.230, -0.061],
    [0, 1.190, -0.052],
    [0, 1.150, -0.045],
    [0, 1.115, -0.041],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z))
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal')
  const longitudinal = 144
  const radial = 20
  const positions = []
  const indices = []

  for (let i = 0; i <= longitudinal; i++) {
    const t = i / longitudinal
    const centre = curve.getPointAt(t)
    const tangent = curve.getTangentAt(t).normalize()
    const reference = Math.abs(tangent.y) > 0.92
      ? new THREE.Vector3(1, 0, 0)
      : new THREE.Vector3(0, 1, 0)
    const normal = new THREE.Vector3().crossVectors(tangent, reference).normalize()
    const binormal = new THREE.Vector3().crossVectors(tangent, normal).normalize()

    const cervical = Math.exp(-Math.pow((t - 0.18) / 0.13, 2))
    const lumbar = Math.exp(-Math.pow((t - 0.73) / 0.16, 2))
    const startTaper = Math.min(1, 0.35 + t / 0.055)
    const endTaper = Math.min(1, 0.12 + (1 - t) / 0.11)
    const radius = (0.0045 + 0.0012 * cervical + 0.0008 * lumbar) *
      Math.min(startTaper, endTaper)

    for (let j = 0; j < radial; j++) {
      const angle = (j / radial) * Math.PI * 2
      const p = centre.clone()
        .addScaledVector(normal, Math.cos(angle) * radius)
        .addScaledVector(binormal, Math.sin(angle) * radius)
      positions.push(p.x, p.y, p.z)
    }
  }

  for (let i = 0; i < longitudinal; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j
      const b = i * radial + (j + 1) % radial
      const c = (i + 1) * radial + j
      const d = (i + 1) * radial + (j + 1) % radial
      indices.push(a, b, c, b, d, c)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return geometry
}

function thickenPeripheralNerve(geometry) {
  if (!geometry.attributes.normal) geometry.computeVertexNormals()
  const position = geometry.attributes.position
  const normal = geometry.attributes.normal
  // A small 0.45 mm outward offset improves full-body readability without
  // stretching the anatomical course or changing nerve attachment locations.
  const offset = 0.00045
  for (let i = 0; i < position.count; i++) {
    position.setXYZ(
      i,
      position.getX(i) + normal.getX(i) * offset,
      position.getY(i) + normal.getY(i) * offset,
      position.getZ(i) + normal.getZ(i) * offset
    )
  }
  position.needsUpdate = true
  geometry.computeVertexNormals()
}

/** Convert all Anatria male GLBs into the atlas renderer's existing packed format. */
export async function buildZAnatomyAtlas({ signal, onProgress = () => {} }) {
  const manifestResponse = await fetch(BASE + 'manifest.json', { signal })
  if (!manifestResponse.ok) throw new Error('The Anatria male atlas manifest could not be downloaded.')
  const manifest = await manifestResponse.json()
  if (!Array.isArray(manifest.organs) || !Array.isArray(manifest.systems)) {
    throw new Error('The Anatria manifest has an unsupported format.')
  }

  // The hybrid male atlas consumes Anatria skeletal, muscular, articular and
  // regional surface structures. The regional meshes are the selectable
  // surface patches (including left/right pectoral regions), not a single shell.
  // Restrict the manifest before building the file list so unrelated GLBs
  // are not downloaded.
  const sourceOrgans = manifest.organs.filter((organ) =>
    (organ.system === 'skeletal' || organ.system === 'muscular' || organ.system === 'articular' || organ.system === 'regional' || organ.system === 'nervous') &&
    !FASCIA.test(organ.name_en || '') && !MISLEADING_SURFACE_SHEETS.test(organ.name_en || '') &&
    !(organ.path || []).some((part) => part === 'Muscular insertions' || part === 'Fascia' || part === 'Superficial muscles')
  )
  const files = [...new Set(sourceOrgans.map((organ) => organ.mesh_file))].sort()
  const organsByFile = new Map()
  for (const organ of sourceOrgans) {
    if (!organsByFile.has(organ.mesh_file)) organsByFile.set(organ.mesh_file, [])
    organsByFile.get(organ.mesh_file).push(organ)
  }

  const conceptTerms = new Set([
    ...FEATURED.flatMap((item) => item.concepts),
    ...QUIZ.flatMap((item) => item.concepts),
    ...Object.values(ORGANS).flatMap((item) => item.concepts),
    'skull', 'cranium', 'vertebral column', 'spine', 'lung', 'kidney', 'heart', 'liver', 'stomach', 'brain',
  ].map((name) => name.toLowerCase()))

  const parts = []
  const chunks = []
  const conceptMap = new Map()
  let serial = 0
  let triangles = 0
  let mappedOrgans = 0
  let nervousNodesMatched = 0
  let nervousMeshesPacked = 0
  let peripheralNerveMeshesPacked = 0
  let spinalCordMeshesPacked = 0

  for (let fileIndex = 0; fileIndex < files.length; fileIndex++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const file = files[fileIndex]
    const response = await fetch(BASE + file, { signal })
    if (!response.ok) throw new Error(`Could not download Anatria ${file} (${response.status}).`)
    const bytes = await response.arrayBuffer()
    if (bytes.byteLength < 20 || new DataView(bytes).getUint32(0, true) !== 0x46546c67) {
      throw new Error(`The downloaded ${file} is not a valid GLB file.`)
    }

    const gltf = await loader.parseAsync(bytes, BASE)
    gltf.scene.updateMatrixWorld(true)
    const nodes = new Map()
    gltf.scene.traverse((object) => {
      if (object.name) indexNodeName(nodes, object.name, object)
      if (object.userData?.name) indexNodeName(nodes, object.userData.name, object)
    })

    const chunkIndex = chunks.length
    const chunkParts = []
    for (const organ of organsByFile.get(file) || []) {
      const node = findOrganNode(nodes, organ)
      if (!node) continue
      const system = systemOf(organ)
      if (['nervous', 'spinal_cord', 'peripheral_nerves', 'sensory'].includes(system)) nervousNodesMatched++
      if (!system) continue

      // Use the anatomically clean right-side source as the reference for
      // paired left-side geometry. This preserves the existing superficial
      // muscle correction and extends it to every paired skeletal structure.
      // Reflection across the sagittal plane rebuilds the left side (+X)
      // while retaining each left structure's own name and selectable ID.
      let geometryNode = node
      let mirroredFromRight = false
      const isPairedLeft = /\(left\)$/i.test(partName(organ))
      const mirrorSystem = system === 'muscular_superficial' || system === 'muscular_deep' || system === 'skeletal' || system === 'connective'
      if (mirrorSystem && isPairedLeft) {
        const rightName = partName(organ).replace(/\(left\)$/i, '(right)').toLowerCase()
        const rightOrgan = (organsByFile.get(file) || []).find((candidate) =>
          partName(candidate).toLowerCase() === rightName &&
          systemOf(candidate) === system
        )
        if (rightOrgan) {
          const rightNode = nodes.get(rightOrgan.node) ||
            nodes.get(THREE.PropertyBinding.sanitizeNodeName(rightOrgan.node))
          if (rightNode) {
            geometryNode = rightNode
            mirroredFromRight = true
          }
        }
      }

      const meshes = []
      if (geometryNode.isMesh) meshes.push(geometryNode)
      else geometryNode.traverse((child) => { if (child.isMesh) meshes.push(child) })
      if (!meshes.length) continue

      for (const mesh of meshes) {
        const geometry = mesh.geometry.clone()
        geometry.applyMatrix4(mesh.matrixWorld)
        // Baking a reflected GLTF node transform into vertices removes the
        // renderer's negative-determinant front-face correction. Restore the
        // triangle winding for nervous structures or their surfaces disappear.
        if (mesh.matrixWorld.determinant() < 0 &&
            ['nervous', 'spinal_cord', 'peripheral_nerves', 'sensory'].includes(system)) {
          reverseTriangleWinding(geometry)
          geometry.computeVertexNormals()
        }
        if (mirroredFromRight) {
          // Reflect the clean right-side reference into the anatomical left (+X).
          geometry.scale(-1, 1, 1)
          const index = geometry.index
          if (index) {
            for (let i = 0; i + 2 < index.count; i += 3) {
              const b = index.getX(i + 1)
              index.setX(i + 1, index.getX(i + 2))
              index.setX(i + 2, b)
            }
            index.needsUpdate = true
          }
          geometry.computeVertexNormals()
        } else if (!geometry.attributes.normal) geometry.computeVertexNormals()
        if (system === 'peripheral_nerves') thickenPeripheralNerve(geometry)
        const packed = packGeometry(geometry, organ.organ_id, partName(organ), system, chunkIndex, serial++)
        if (!packed) continue
        packed.part._buffer = packed.buffer
        chunkParts.push(packed.part)
        parts.push(packed.part)
        triangles += packed.part.indexCount / 3
        mappedOrgans++
        if (['nervous', 'spinal_cord', 'peripheral_nerves', 'sensory'].includes(system)) nervousMeshesPacked++
        if (system === 'peripheral_nerves') peripheralNerveMeshesPacked++
        if (system === 'spinal_cord') spinalCordMeshesPacked++

        const names = conceptNames(organ)
        const full = partName(organ).toLowerCase()
        if (BRAIN.test(full)) names.add('brain')
        if (/vertebra|atlas \(c1\)|axis \(c2\)|sacrum|coccyx|intervertebral disc/i.test(full)) {
          names.add('spine')
          names.add('vertebral column')
        }
        for (const term of conceptTerms) {
          const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          if (new RegExp(`(?:^|\b)${escaped}(?:$|\b)`, 'i').test(full)) names.add(term)
        }
        // Common left/right names should resolve to one concept, while the exact
        // side-specific name remains searchable as well.
        for (const name of names) {
          if (!name) continue
          if (!conceptMap.has(name)) conceptMap.set(name, new Set())
          conceptMap.get(name).add(packed.part.id)
        }
      }
    }

    if (!chunkParts.length) throw new Error(`No recognized anatomical structures were found in ${file}.`)
    let size = 0
    const prepared = chunkParts.map((part) => {
      size = Math.ceil(size / 4) * 4
      const positions = size; size += part.vertexCount * 3 * 4
      size = Math.ceil(size / 2) * 2
      const normals = size; size += part.vertexCount * 3 * 2
      size = Math.ceil(size / 4) * 4
      const indices = size; size += part.indexCount * 4
      return { part, positions, normals, indices }
    })
    const packedBuffer = new ArrayBuffer(size)
    for (const item of prepared) {
      const { part } = item
      new Float32Array(packedBuffer, item.positions, part.vertexCount * 3)
        .set(new Float32Array(part._buffer, part.positions, part.vertexCount * 3))
      new Int16Array(packedBuffer, item.normals, part.vertexCount * 3)
        .set(new Int16Array(part._buffer, part.normals, part.vertexCount * 3))
      new Uint32Array(packedBuffer, item.indices, part.indexCount)
        .set(new Uint32Array(part._buffer, part.indices, part.indexCount))
      part.positions = item.positions
      part.normals = item.normals
      part.indices = item.indices
      delete part._buffer
    }
    // This GLB is hosted by Anatria, not by this app's public/models folder.
    // Keep its absolute source URL so fetchChunk does not resolve it locally.
    chunks.push({ buffer: packedBuffer, bytes: packedBuffer.byteLength, url: BASE + file })
    onProgress((fileIndex + 1) / files.length)
  }

  // Add the external spinal-cord body: the source GLB provides the central canal,
  // spinal tracts, roots and cauda equina, but not a continuous cord surface.
  const cordChunkIndex = chunks.length
  const cord = packGeometry(
    createSpinalCordGeometry(),
    'spinal-cord-main',
    'Spinal cord',
    'spinal_cord',
    cordChunkIndex,
    serial++
  )
  if (!cord) throw new Error('The spinal cord surface could not be generated.')
  parts.push(cord.part)
  chunks.push({ buffer: cord.buffer, bytes: cord.buffer.byteLength })
  if (!conceptMap.has('spinal cord')) conceptMap.set('spinal cord', new Set())
  conceptMap.get('spinal cord').add(cord.part.id)

  const concepts = [...conceptMap].map(([name, elements]) => ({ name, elements: [...elements] }))
  if (!parts.length) throw new Error('No anatomical structures were found in the Anatria male GLB files.')
  if (mappedOrgans < manifest.organs.length) {
    console.warn(`Anatria: mapped ${mappedOrgans} of ${manifest.organs.length} manifest structures.`)
  }
  return {
    source: 'Anatria 3D · Z-Anatomy / BodyParts3D · CC BY-SA 4.0',
    parts, concepts, chunks, triangles,
    stats: {
      mappedOrgans, manifestOrgans: manifest.organs.length, files: files.length,
      nervousManifest: sourceOrgans.filter((organ) => organ.system === 'nervous').length,
      nervousNodesMatched, nervousMeshesPacked, peripheralNerveMeshesPacked, spinalCordMeshesPacked,
      peripheralNerveParts: parts.filter((part) => part.system === 'peripheral_nerves').length,
      spinalCordParts: parts.filter((part) => part.system === 'spinal_cord').length,
      syntheticSpinalCord: true,
    },
  }
}
