import fs from 'node:fs/promises'
import path from 'node:path'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

const source = process.argv[2] || 'candidate-source'
const dataDir = path.join(source, 'public/data')
const meta = JSON.parse(await fs.readFile(path.join(dataDir, 'meta.json'), 'utf8'))
const modelDir = path.join(dataDir, 'models/f')
const outDir = path.resolve('public/models')

// The source GLBs store coordinates in centimetres; Body Atlas uses metres.
// Convert every transformed vertex and its derived bounds to the male atlas unit scale.
const UNIT_SCALE = 0.01
await fs.mkdir(outDir, { recursive: true })

const SYSTEM = {
  skeleton: 'skeletal', muscles: 'muscular', fasciae: 'connective',
  ligaments: 'connective', heart: 'cardiac', arteries: 'arterial',
  veins: 'venous', cns: 'nervous', nerves: 'peripheral_nerves',
  senses: 'sensory', respiratory: 'respiratory', digestive: 'digestive',
  urinary: 'urinary', reproductive: 'reproductive', endocrine: 'endocrine',
  lymphatic: 'lymphatic',
}
const loader = new GLTFLoader()
loader.setMeshoptDecoder(MeshoptDecoder)
const parts = []
const chunks = []
const concepts = new Map()
let triangles = 0
let serial = 0

function displayName(entry) {
  const name = String(entry.n || 'Unnamed structure').trim()
  const side = entry.s === 'l' ? 'left' : entry.s === 'r' ? 'right' : ''
  return side && !new RegExp('\\b' + side + '\\b', 'i').test(name) ? name + ' (' + side + ')' : name
}
function addConcept(name, id) {
  const key = String(name || '').trim().toLowerCase()
  if (!key) return
  if (!concepts.has(key)) concepts.set(key, new Set())
  concepts.get(key).add(id)
}
function addNames(entry, id) {
  const full = String(entry.n || '').trim()
  const side = entry.s === 'l' ? 'left' : entry.s === 'r' ? 'right' : ''
  addConcept(displayName(entry), id)
  const base = full.replace(/\s*\((left|right|bilateral)\)$/i, '').replace(/^(left|right|bilateral)\s+/i, '')
  addConcept(base, id)
  for (const name of (meta.paths[entry.p] || [])) addConcept(name, id)
  if (/vertebra|sacrum|coccyx/i.test(full)) {
    addConcept('spine', id)
    addConcept('vertebral column', id)
  }
  if (side) addConcept(side + ' ' + base, id)
}

for (const layer of Object.keys(SYSTEM)) {
  const file = path.join(modelDir, layer + '.glb')
  const bytes = await fs.readFile(file)
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  const gltf = await loader.parseAsync(arrayBuffer, '')
  gltf.scene.updateMatrixWorld(true)
  const meshes = []
  gltf.scene.traverse((node) => { if (node.isMesh) meshes.push(node) })
  const sourceMesh = meshes.find((m) => m.geometry && Array.isArray(m.geometry.userData.parts))
  if (!sourceMesh) throw new Error('Female ' + layer + '.glb has no per-structure part table.')
  const geo = sourceMesh.geometry
  const table = geo.userData.parts
  const pos = geo.getAttribute('position')
  const idx = geo.index
  if (!pos || !idx) throw new Error('Female ' + layer + '.glb is missing indexed geometry.')
  if (!geo.getAttribute('normal')) geo.computeVertexNormals()
  const normalAttr = geo.getAttribute('normal')
  const matrix = sourceMesh.matrixWorld
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix)
  const entryForPart = new Map()
  for (const entry of meta.entries) {
    if (entry.l !== layer) continue
    for (let k = 0; k < (entry.t || []).length; k++) entryForPart.set(entry.q + k, entry)
  }

  const records = []
  for (const row of table) {
    const [sourcePartId, vStart, vCount, iStart, iCount] = row
    const entry = entryForPart.get(sourcePartId)
    if (!entry || !vCount || iCount < 3) continue
    const positions = new Float32Array(vCount * 3)
    const normals = new Int16Array(vCount * 3)
    const vertex = new THREE.Vector3()
    const normal = new THREE.Vector3()
    const box = new THREE.Box3()
    for (let v = 0; v < vCount; v++) {
      vertex.set(pos.getX(vStart + v), pos.getY(vStart + v), pos.getZ(vStart + v)).applyMatrix4(matrix).multiplyScalar(UNIT_SCALE)
      positions[v * 3] = vertex.x
      positions[v * 3 + 1] = vertex.y
      positions[v * 3 + 2] = vertex.z
      box.expandByPoint(vertex)
      normal.set(normalAttr.getX(vStart + v), normalAttr.getY(vStart + v), normalAttr.getZ(vStart + v)).applyMatrix3(normalMatrix).normalize()
      normals[v * 3] = Math.round(THREE.MathUtils.clamp(normal.x, -1, 1) * 32767)
      normals[v * 3 + 1] = Math.round(THREE.MathUtils.clamp(normal.y, -1, 1) * 32767)
      normals[v * 3 + 2] = Math.round(THREE.MathUtils.clamp(normal.z, -1, 1) * 32767)
    }
    const indices = new Uint32Array(iCount)
    for (let i = 0; i < iCount; i++) {
      const value = idx.getX(iStart + i) - vStart
      if (value < 0 || value >= vCount) throw new Error('Invalid index range in ' + layer + '.glb for ' + entry.n)
      indices[i] = value
    }
    const po = 0
    const no = vCount * 3 * 4
    const io = Math.ceil((no + vCount * 3 * 2) / 4) * 4
    const buffer = new ArrayBuffer(io + iCount * 4)
    new Float32Array(buffer, po, positions.length).set(positions)
    new Int16Array(buffer, no, normals.length).set(normals)
    new Uint32Array(buffer, io, indices.length).set(indices)
    records.push({
      id: 'human-f-' + serial++,
      name: displayName(entry),
      system: SYSTEM[layer],
      positions: po,
      normals: no,
      indices: io,
      vertexCount: vCount,
      indexCount: iCount,
      bounds: [box.min.toArray(), box.max.toArray()],
      buffer: new Uint8Array(buffer),
      entry,
    })
  }
  if (!records.length) throw new Error('No named structures found in female ' + layer + '.glb.')
  let total = 0
  for (const record of records) total = Math.ceil(total / 4) * 4 + record.buffer.byteLength
  const merged = new Uint8Array(total)
  let cursor = 0
  const chunkIndex = chunks.length
  for (const record of records) {
    cursor = Math.ceil(cursor / 4) * 4
    merged.set(record.buffer, cursor)
    parts.push({
      id: record.id,
      name: record.name,
      system: record.system,
      chunk: chunkIndex,
      positions: record.positions + cursor,
      normals: record.normals + cursor,
      indices: record.indices + cursor,
      vertexCount: record.vertexCount,
      indexCount: record.indexCount,
      bounds: record.bounds,
    })
    triangles += record.indexCount / 3
    addNames(record.entry, record.id)
    cursor += record.buffer.byteLength
  }
  const chunkName = 'female-human-' + layer + '.bin'
  await fs.writeFile(path.join(outDir, chunkName), merged)
  chunks.push({ url: '/models/' + chunkName, bytes: merged.byteLength })
  console.log('Converted ' + layer + ': ' + records.length + ' selectable structures')
}
if (!parts.length) throw new Error('No female structures were converted from the candidate GLBs.')
const atlas = {
  version: 'Human Body female native atlas 1',
  sex: 'female',
  source: 'boukestam/human-body · pinned revision f4666278134f278c612db5867de45face1048761 · GLB geometry converted to Body Atlas packed format',
  scope: 'Female anatomical reference model; native Body Atlas renderer',
  parts,
  chunks,
  concepts: [...concepts].map(([name, elements]) => ({ name, elements: [...elements] })),
  triangles,
  stats: { parts: parts.length, chunks: chunks.length, concepts: concepts.size, triangles },
}
await fs.writeFile(path.join(outDir, 'atlas-female-native.json'), JSON.stringify(atlas))
console.log('Native female atlas ready: ' + parts.length + ' parts, ' + chunks.length + ' chunks, ' + Math.round(triangles).toLocaleString() + ' triangles')
