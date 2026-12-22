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
await fs.mkdir(outDir, { recursive: true })

const SYSTEM = {
  skeleton: 'skeletal', muscles: 'muscular_deep', fasciae: 'connective',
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
let partSerial = 0

function displayName(entry) {\n  const name = String(entry.n || 'Unnamed structure').trim()\n  const side = entry.s === 'l' ? 'left' : entry.s === 'r' ? 'right' : ''\n  return side && !new RegExp('\\\\b' + side + '\\\\b', 'i').test(name) ? `${name} (${side})` : name\n}\n\nfunction addConcept(name, id) {
  const key = String(name || '').trim().toLowerCase()
  if (!key) return
  if (!concepts.has(key)) concepts.set(key, new Set())
  concepts.get(key).add(id)
}
function addNames(entry, id) {
  const full = String(entry.n || '').trim()
  const side = entry.s === 'l' ? 'left' : entry.s === 'r' ? 'right' : ''
  const display = side && !new RegExp('\\b' + side + '\\b', 'i').test(full) ? `${full} (${side})` : full
  addConcept(display, id)
  addConcept(full.replace(/\\s*\\((left|right|bilateral)\\)$/i, '').replace(/^(left|right|bilateral)\\s+/i, ''), id)
  for (const p of (meta.paths[entry.p] || [])) addConcept(p, id)
  const joined = (meta.paths[entry.p] || []).join(' ')
  if (/vertebral column/i.test(joined) || /vertebra|sacrum|coccyx/i.test(full)) {
    addConcept('spine', id); addConcept('vertebral column', id)
  }
}

for (const layer of Object.keys(SYSTEM)) {
  const file = path.join(modelDir, layer + '.glb')
  let gltf
  try {
    const bytes = await fs.readFile(file)
    const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    gltf = await loader.parseAsync(arrayBuffer, '')
  } catch (error) {
    throw new Error(`Could not parse female ${layer}.glb: ${error.message}`)
  }
  gltf.scene.updateMatrixWorld(true)
  const meshes = []
  gltf.scene.traverse((node) => { if (node.isMesh) meshes.push(node) })
  if (!meshes.length) continue
  const sourceMesh = meshes.find((m) => m.geometry?.userData?.parts?.length) || meshes[0]
  const geo = sourceMesh.geometry
  const table = geo.userData.parts
  if (!Array.isArray(table)) throw new Error(`Female ${layer}.glb has no per-structure part table.`)
  const pos = geo.getAttribute('position')
  const idx = geo.index
  if (!pos || !idx) throw new Error(`Female ${layer}.glb is missing indexed geometry.`)
  const matrix = sourceMesh.matrixWorld
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix)
  const entries = meta.entries
  const entryForPart = new Map()
  for (const entry of entries) {
    if (entry.l !== layer) continue
    for (let k = 0; k < (entry.t || []).length; k++) entryForPart.set(entry.q + k, entry)
  }
  const buffers = []
  let totalBytes = 0
  for (const row of table) {
    const [sourcePartId, vStart, vCount, iStart, iCount] = row
    const entry = entryForPart.get(sourcePartId)
    if (!entry || !vCount || iCount < 3) continue
    const positions = new Float32Array(vCount * 3)
    const normals = new Int16Array(vCount * 3)
    const vertex = new THREE.Vector3()
    const normal = new THREE.Vector3()
    const normalAttr = geo.getAttribute('normal')
    for (let v = 0; v < vCount; v++) {
      vertex.set(pos.getX(vStart + v), pos.getY(vStart + v), pos.getZ(vStart + v)).applyMatrix4(matrix)
      positions[v * 3] = vertex.x; positions[v * 3 + 1] = vertex.y; positions[v * 3 + 2] = vertex.z
      if (normalAttr) {
        normal.set(normalAttr.getX(vStart + v), normalAttr.getY(vStart + v), normalAttr.getZ(vStart + v)).applyMatrix3(normalMatrix).normalize()
        normals[v * 3] = Math.round(THREE.MathUtils.clamp(normal.x, -1, 1) * 32767)
        normals[v * 3 + 1] = Math.round(THREE.MathUtils.clamp(normal.y, -1, 1) * 32767)
        normals[v * 3 + 2] = Math.round(THREE.MathUtils.clamp(normal.z, -1, 1) * 32767)
      }
    }
    const indices = new Uint32Array(iCount)
    for (let i = 0; i < iCount; i++) {
      const value = idx.getX(iStart + i) - vStart
      if (value < 0 || value >= vCount) throw new Error(`Invalid index range in ${layer}.glb for ${entry.n}`)
      indices[i] = value
    }
    const box = new THREE.Box3()
    for (let v = 0; v < vCount; v++) box.expandByPoint(new THREE.Vector3(positions[v*3], positions[v*3+1], positions[v*3+2]))
    const bounds = [box.min.toArray(), box.max.toArray()]
    const id = `human-f-${partSerial++}`
    const system = SYSTEM[layer]
    const normalsOffset = vCount * 3 * 4\n    const indicesOffset = Math.ceil((normalsOffset + vCount * 3 * 2) / 4) * 4\n    const bufferSize = indicesOffset + iCount * 4
    const buffer = new ArrayBuffer(bufferSize)
    let offset = 0
    offset = Math.ceil(offset / 4) * 4
    const po = offset; new Float32Array(buffer, po, positions.length).set(positions); offset += positions.byteLength
    offset = Math.ceil(offset / 2) * 2
    const no = offset; new Int16Array(buffer, no, normals.length).set(normals); offset += normals.byteLength
    offset = Math.ceil(offset / 4) * 4
    const io = offset; new Uint32Array(buffer, io, indices.length).set(indices); offset += indices.byteLength
    const part = { id, name: displayName(entry), system, chunk: chunks.length, positions: po, normals: no, indices: io, vertexCount: vCount, indexCount: iCount, bounds }
    parts.push(part); buffers.push(new Uint8Array(buffer)); totalBytes += buffer.byteLength
    triangles += iCount / 3
    addNames(entry, id)
  }
  if (!buffers.length) continue
  const merged = new Uint8Array(totalBytes)
  let cursor = 0
  for (const b of buffers) { merged.set(b, cursor); cursor += b.byteLength }
  const chunkName = `female-human-${layer}.bin`
  await fs.writeFile(path.join(outDir, chunkName), merged)
  chunks.push({ url: `/models/${chunkName}`, bytes: merged.byteLength })
  for (const p of parts) if (p.chunk === chunks.length - 1) p.chunk = chunks.length - 1
  console.log(`Converted ${layer}: ${buffers.length} selectable meshes`)
}
if (!parts.length) throw new Error('No female structures were converted from the candidate GLBs.')
const atlas = {
  version: 'Human Body female native atlas 1',
  sex: 'female',
  source: 'boukestam/human-body · pinned revision f4666278134f278c612db5867de45face1048761 · GLB geometry converted to Body Atlas packed format',
  scope: 'Female anatomical reference model; native Body Atlas renderer',
  parts, chunks,
  concepts: [...concepts].map(([name, elements]) => ({ name, elements: [...elements] })),
  triangles,
  stats: { parts: parts.length, chunks: chunks.length, concepts: concepts.size, triangles },
}
await fs.writeFile(path.join(outDir, 'atlas-female-native.json'), JSON.stringify(atlas))
console.log(`Native female atlas ready: ${parts.length} parts, ${chunks.length} chunks, ${Math.round(triangles).toLocaleString()} triangles`)
