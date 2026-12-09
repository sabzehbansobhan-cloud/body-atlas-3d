import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { createServer } from 'vite'

const BASE = 'https://raw.githubusercontent.com/lucaspalharesbarbosa/astronaut-health-intelligence-platform/53b679287cc618724a175063cb7e8ed0c9587f4d/frontend/web/public/anatomy/'
const fail = (message) => { throw new Error(message) }

const manifestResponse = await fetch(BASE + 'manifest.json')
if (!manifestResponse.ok) fail(`manifest request failed: ${manifestResponse.status}`)
const manifest = await manifestResponse.json()
if (!Array.isArray(manifest.systems) || !Array.isArray(manifest.structures)) fail('invalid Z-Anatomy manifest')

const loader = new GLTFLoader()
loader.setMeshoptDecoder(MeshoptDecoder)
await MeshoptDecoder.ready

let totalStructures = 0
let totalTriangles = 0
for (const file of manifest.systems) {
  const response = await fetch(BASE + file.file)
  if (!response.ok) fail(`${file.file}: download failed (${response.status})`)
  const bytes = await response.arrayBuffer()
  if (bytes.byteLength !== file.bytes) fail(`${file.file}: byte size differs from manifest`)

  const view = new DataView(bytes)
  if (bytes.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) fail(`${file.file}: invalid GLB magic`)
  if (view.getUint32(4, true) !== 2) fail(`${file.file}: expected glTF 2.0`)
  if (view.getUint32(8, true) !== bytes.byteLength) fail(`${file.file}: GLB header length mismatch`)
  if (view.getUint32(16, true) !== 0x4e4f534a) fail(`${file.file}: first GLB chunk is not JSON`)

  const jsonLength = view.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, jsonLength)))
  if (!json.extensionsRequired?.includes('EXT_meshopt_compression')) fail(`${file.file}: Meshopt compression is not required`)

  const expected = manifest.structures.filter((structure) => structure.system === file.id)
  const meshNodes = (json.nodes ?? []).filter((node) => node.mesh !== undefined)
  if (meshNodes.length !== file.structureCount || expected.length !== file.structureCount) {
    fail(`${file.file}: structure count does not match the manifest`)
  }
  const names = new Set(meshNodes.map((node) => node.name))
  for (const structure of expected) {
    if (!names.has(structure.id)) fail(`${file.file}: missing mesh node for ${structure.id}`)
  }
  for (const node of meshNodes) {
    if (!expected.some((structure) => structure.id === node.name)) fail(`${file.file}: unexpected mesh node ${node.name}`)
  }

  // Parse with the same Three.js loader and Meshopt decoder used by the app.
  const gltf = await loader.parseAsync(bytes, BASE)
  let parsedMeshes = 0
  gltf.scene.traverse((object) => {
    if (!object.isMesh) return
    parsedMeshes++
    if (!object.geometry.attributes.position) fail(`${file.file}: ${object.name} has no positions`)
    if (!object.geometry.attributes.normal) fail(`${file.file}: ${object.name} has no normals`)
    const indices = object.geometry.index?.count ?? object.geometry.attributes.position.count
    if (indices < 3 || indices % 3 !== 0) fail(`${file.file}: ${object.name} has invalid triangle geometry`)
  })
  if (parsedMeshes !== file.structureCount) fail(`${file.file}: Three.js parsed ${parsedMeshes} meshes, expected ${file.structureCount}`)

  totalStructures += parsedMeshes
  totalTriangles += file.triangles
  console.log(`✓ ${file.file}: ${parsedMeshes} structures, ${file.triangles.toLocaleString()} triangles, Meshopt decoded`)
}
if (totalStructures !== manifest.structures.length) fail('total parsed structure count differs from manifest')

// Exercise the exact adapter used by the application, not just the raw GLB decoder.
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})
let atlas
try {
  const adapter = await vite.ssrLoadModule('/src/scene/zAnatomy.js')
  atlas = await adapter.buildZAnatomyAtlas({})
} finally {
  await vite.close()
}
if (atlas.parts.length !== manifest.structures.length) {
  fail('application adapter produced ' + atlas.parts.length + ' parts; manifest has ' + manifest.structures.length)
}
if (atlas.chunks.length !== manifest.systems.length) {
  fail('application adapter produced ' + atlas.chunks.length + ' chunks; expected ' + manifest.systems.length)
}
if (atlas.triangles !== totalTriangles) {
  fail('application adapter triangle count ' + atlas.triangles + ' differs from manifest ' + totalTriangles)
}
const concepts = new Set(atlas.concepts.map((concept) => concept.name))
for (const name of ['skull', 'spine', 'vertebral column', 'femur', 'heart', 'lung', 'kidney', 'liver', 'stomach', 'brain']) {
  if (!concepts.has(name)) fail('application adapter did not expose the expected concept: ' + name)
}
console.log('Application adapter OK: ' + atlas.parts.length + ' parts, ' + atlas.triangles.toLocaleString() + ' triangles, ' + atlas.concepts.length + ' searchable concepts.')
console.log('Z-Anatomy OK: ' + totalStructures + ' structures, ' + totalTriangles.toLocaleString() + ' triangles across ' + manifest.systems.length + ' GLB files.')
