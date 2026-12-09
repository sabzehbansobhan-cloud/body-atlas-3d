const BASE = 'https://raw.githubusercontent.com/Nurkan1/Anatria-3D/7830e3eb02851a94fb310ed523e3966cb2aab833/public/anatomy/'
const fail = (message) => { throw new Error(message) }

const response = await fetch(BASE + 'manifest.json')
if (!response.ok) fail('Anatria manifest request failed: ' + response.status)
const manifest = await response.json()
if (!Array.isArray(manifest.organs) || !Array.isArray(manifest.systems)) fail('invalid Anatria manifest')
if (manifest.organs.length !== 3478) fail('expected 3,478 manifest organs; got ' + manifest.organs.length)

const ids = new Set()
for (const organ of manifest.organs) {
  if (!organ.organ_id || !organ.name_en || !organ.node || !organ.mesh_file || !organ.system) {
    fail('manifest organ is missing a required field: ' + JSON.stringify(organ))
  }
  if (ids.has(organ.organ_id)) fail('duplicate organ_id: ' + organ.organ_id)
  ids.add(organ.organ_id)
}

const files = [...new Set(manifest.organs.map((organ) => organ.mesh_file))].sort()
let totalMeshes = 0
for (const file of files) {
  const fileResponse = await fetch(BASE + file)
  if (!fileResponse.ok) fail(file + ': download failed (' + fileResponse.status + ')')
  const bytes = await fileResponse.arrayBuffer()
  const view = new DataView(bytes)
  if (bytes.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) fail(file + ': invalid GLB magic')
  if (view.getUint32(4, true) !== 2) fail(file + ': expected glTF 2.0')
  if (view.getUint32(8, true) !== bytes.byteLength) fail(file + ': GLB header length mismatch')
  if (view.getUint32(16, true) !== 0x4e4f534a) fail(file + ': first GLB chunk is not JSON')

  const jsonLength = view.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, jsonLength)))
  const nodes = new Set((json.nodes ?? []).filter((node) => node.mesh !== undefined).map((node) => node.name))
  const expected = manifest.organs.filter((organ) => organ.mesh_file === file)
  for (const organ of expected) {
    if (!nodes.has(organ.node)) fail(file + ': manifest node missing from GLB: ' + organ.node)
  }
  if (nodes.size < expected.length) fail(file + ': fewer mesh nodes than manifest organs')
  totalMeshes += nodes.size
  console.log('✓ ' + file + ': ' + expected.length + ' manifest structures mapped to named GLB mesh nodes')
}
if (totalMeshes < manifest.organs.length) fail('total GLB mesh node count is lower than the manifest structure count')

const systems = new Set(manifest.organs.map((organ) => organ.system))
for (const system of ['skeletal', 'muscular', 'cardiovascular', 'nervous', 'articular', 'regional', 'renal', 'reproductive']) {
  if (!systems.has(system)) fail('expected Anatria system is missing: ' + system)
}
console.log('Anatria asset check OK: ' + manifest.organs.length + ' named structures across ' + files.length + ' GLB files and ' + systems.size + ' source systems.')
