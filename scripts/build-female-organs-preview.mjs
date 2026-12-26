// Build an isolated female-organ preview. The production female manifest is never modified.
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
import { MODELS, loadAtlas, geometry } from './atlas-io.mjs'

const M = loadAtlas('atlas.json')
const F = loadAtlas('atlas-female.json')
const systems = new Set(['digestive', 'urinary', 'respiratory', 'cardiac', 'lymphatic'])
const norm = (s) => s.trim().toLowerCase().replace(/\\s+/g, ' ')
const bounds = (parts) => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (const p of parts) for (let k = 0; k < 3; k++) {
    lo[k] = Math.min(lo[k], p.bounds[0][k]); hi[k] = Math.max(hi[k], p.bounds[1][k])
  }
  return [lo, hi]
}
const centre = (b) => b[0].map((v, i) => (v + b[1][i]) / 2)
const extent = (b) => b[0].map((v, i) => b[1][i] - v)
const fGroups = new Map(), mGroups = new Map()
for (const p of F.atlas.parts) {
  if (!systems.has(p.system)) continue
  const k = norm(p.name)
  if (!fGroups.has(k)) fGroups.set(k, [])
  fGroups.get(k).push(p)
}
for (const p of M.atlas.parts) {
  if (!systems.has(p.system)) continue
  const k = norm(p.name)
  if (!fGroups.has(k)) continue
  if (!mGroups.has(k)) mGroups.set(k, [])
  mGroups.get(k).push(p)
}
const replacements = [...mGroups].filter(([k, ps]) => fGroups.has(k) && ps.length)
const replacedIds = new Set(replacements.flatMap(([k]) => fGroups.get(k).map(p => p.id)))
if (replacedIds.size < 20) throw new Error('Too few matching female organ structures; refusing to publish an incomplete preview.')

const preview = structuredClone(F.atlas)
preview.parts = preview.parts.filter(p => !replacedIds.has(p.id))
preview.concepts = preview.concepts.map(c => ({ ...c, elements: c.elements.filter(id => !replacedIds.has(id)) })).filter(c => c.elements.length)
const newParts = []
let blobs = [], offset = 0
const chunkIndex = preview.chunks.length
const pad4 = () => { const r = offset % 4; if (r) { blobs.push(Buffer.alloc(4-r)); offset += 4-r } }
const flush = () => {
  if (!offset) return
  const bin = Buffer.concat(blobs), gz = gzipSync(bin, { level: 9 })
  const name = `female-organs-preview-${preview.chunks.length - chunkIndex}.bin`
  writeFileSync(join(MODELS, name + '.gz'), gz)
  preview.chunks.push({ url: `/models/${name}`, bytes: bin.byteLength, gzip: `/models/${name}.gz`, gzipBytes: gz.byteLength })
  blobs = []; offset = 0
}
for (const [key, sources] of replacements) {
  const target = fGroups.get(key)
  const sb = bounds(sources), tb = bounds(target), sc = centre(sb), tc = centre(tb)
  const ss = extent(sb), ts = extent(tb)
  const scale = ss.map((v, i) => v > 1e-7 ? ts[i] / v : 1)
  for (const p of sources) {
    const g = geometry(M, p)
    const pos = new Float32Array(g.positions.length), nor = new Int16Array(g.normals.length)
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < pos.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const q = tc[j] + (g.positions[i+j] - sc[j]) * scale[j]
        pos[i+j] = q; lo[j] = Math.min(lo[j], q); hi[j] = Math.max(hi[j], q)
      }
      const n = [g.normals[i]/32767/scale[0], g.normals[i+1]/32767/scale[1], g.normals[i+2]/32767/scale[2]]
      const l = Math.hypot(...n) || 1
      for (let j = 0; j < 3; j++) nor[i+j] = Math.round(n[j]/l*32767)
    }
    const id = `FO_PREVIEW_${p.id}`
    const part = { ...p, id, graft: 'female-organs-bp3d-preview', chunk: preview.chunks.length, bounds: [lo, hi] }
    part.positions = offset; blobs.push(Buffer.from(pos.buffer)); offset += pos.byteLength; pad4()
    part.normals = offset; blobs.push(Buffer.from(nor.buffer)); offset += nor.byteLength; pad4()
    part.indices = offset; blobs.push(Buffer.from(new Uint32Array(g.indices).buffer)); offset += g.indices.byteLength; pad4()
    newParts.push(part)
    if (offset > 7.5e6) flush()
  }
}
flush()
const mapped = new Map(newParts.map(p => [p.id.slice('FO_PREVIEW_'.length), p.id]))
const concepts = new Map(preview.concepts.map(c => [norm(c.name), c]))
for (const c of M.atlas.concepts) {
  const elements = c.elements.filter(id => mapped.has(id)).map(id => mapped.get(id))
  if (!elements.length) continue
  const old = concepts.get(norm(c.name))
  if (old) old.elements.push(...elements)
  else { const next = { id: c.id, name: c.name, elements }; preview.concepts.push(next); concepts.set(norm(c.name), next) }
}
preview.parts.push(...newParts)
preview.triangles = preview.parts.reduce((n, p) => n + p.indexCount / 3, 0)
preview.scope = 'Isolated female-organ alignment preview: matching shared internal structures use BodyParts3D 4.0 geometry fitted to the corresponding female reference structure bounds; female reproductive anatomy, skeleton and muscles retained.'
writeFileSync(join(MODELS, 'atlas-female-organs-preview.json'), JSON.stringify(preview))
console.log(`Female organ preview: replaced ${replacedIds.size} female structures with ${newParts.length} BodyParts3D meshes across ${replacements.length} matched names. Original atlas-female.json unchanged.`)
