// Build a female preview with HuBMAP Female v1.10 as the primary atlas.
// Only missing skeletal and muscular structures are supplemented from the project's
// already female-registered BodyParts3D geometry in Female Atlas v2.0.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const MODELS = join(process.cwd(), 'public', 'models')
const HRA_COMMIT = '5bb5713aab18d7fe9380c3339eb09f173491ea06'
const HRA_BASE = `https://raw.githubusercontent.com/slorksmo/Human-Atlas/${HRA_COMMIT}/public/models/`
const hraResponse = await fetch(HRA_BASE + 'atlas-female.json')
if (!hraResponse.ok) throw new Error(`Could not download pinned HuBMAP v1.10 manifest: HTTP ${hraResponse.status}`)
const hra = await hraResponse.json()
const donor = JSON.parse(readFileSync(join(MODELS, 'atlas-female.json'), 'utf8'))

// Keep side identity while normalizing punctuation and source-specific word order.
const key = (name) => String(name || '')
  .toLowerCase()
  .replace(/\\b(left|right)\\b/g, ' SIDE ')
  .replace(/\\b(muscle|bone|of|the)\\b/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim()
  .replace(/\\s+/g, ' ')

const hraKeys = new Set(hra.parts
  .filter((p) => ['skeletal', 'muscular', 'borrowed', 'donor-muscle'].includes(p.system))
  .map((p) => key(p.name)))

// The donor manifest contains HRA v1.5 organs plus 296 BodyParts3D bones and
// 402 BodyParts3D muscles. Only BP3D_* meshes are eligible as supplements;
// VH_F_* structures and all HRA organs are intentionally not imported.
const candidates = donor.parts.filter((p) =>
  p.id.startsWith('BP3D_') && ['skeletal', 'muscular'].includes(p.system) && !hraKeys.has(key(p.name))
)
if (candidates.filter((p) => p.system === 'skeletal').length < 20 ||
    candidates.filter((p) => p.system === 'muscular').length < 100) {
  throw new Error('Too few missing BodyParts3D skeletal/muscular structures found; refusing to publish.')
}

// Append only the donor chunks actually used by selected structures.
const used = [...new Set(candidates.map((p) => p.chunk))].sort((a, b) => a - b)
const chunkMap = new Map()
for (const oldIndex of used) {
  const chunk = donor.chunks[oldIndex]
  if (!chunk) throw new Error(`Missing donor chunk ${oldIndex}`)
  chunkMap.set(oldIndex, hra.chunks.length)
  hra.chunks.push({ ...chunk, source: 'bodyparts3d-local' })
}

const idMap = new Map()
const additions = candidates.map((p) => {
  const id = `BP3D_COMPLEMENT_${p.id}`
  idMap.set(p.id, id)
  return {
    ...p,
    id,
    sourcePartId: p.id,
    chunk: chunkMap.get(p.chunk),
    graft: 'bodyparts3d-female-complement',
  }
})

// Merge concept memberships by display name, retaining HuBMAP's own concepts.
const concepts = new Map(hra.concepts.map((c) => [String(c.name).trim().toLowerCase(), c]))
for (const concept of donor.concepts) {
  const elements = concept.elements.filter((id) => idMap.has(id)).map((id) => idMap.get(id))
  if (!elements.length) continue
  const k = String(concept.name).trim().toLowerCase()
  const existing = concepts.get(k)
  if (existing) existing.elements.push(...elements)
  else {
    const next = { id: `BP3D:${concept.id}`, name: concept.name, elements }
    hra.concepts.push(next)
    concepts.set(k, next)
  }
}

hra.parts.push(...additions)
hra.triangles = hra.parts.reduce((sum, p) => sum + p.indexCount / 3, 0)
hra.version = 'HuBMAP Female v1.10 + missing BodyParts3D skeletal/muscular complement'
hra.source = 'HuBMAP Human Reference Atlas Female v1.10 primary anatomy; missing skeletal and muscular structures supplemented from the project’s female-registered BodyParts3D geometry.'
hra.scope = 'Experimental integrated female preview. All HuBMAP v1.10 structures are retained; only non-duplicated BodyParts3D skeletal and muscular meshes are added.'
writeFileSync(join(MODELS, 'atlas-female-integrated-preview.json'), JSON.stringify(hra))

const counts = additions.reduce((out, p) => {
  out[p.system] = (out[p.system] || 0) + 1
  return out
}, {})
console.log(`HuBMAP v1.10 primary + BodyParts3D complement: added ${additions.length} meshes (${counts.skeletal || 0} skeletal, ${counts.muscular || 0} muscular) from ${used.length} donor chunks.`)
