// Build a female preview with HuBMAP Female v1.10 as the primary atlas.
// HuBMAP anatomy remains primary. Its generic BodyParts3D placeholder bones are
// replaced by the project's female-registered BodyParts3D meshes; genuinely
// missing skeletal and muscular structures are then added as complements.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const MODELS = join(process.cwd(), 'public', 'models')
const HRA_COMMIT = '5bb5713aab18d7fe9380c3339eb09f173491ea06'
const HRA_BASE = `https://raw.githubusercontent.com/slorksmo/Human-Atlas/${HRA_COMMIT}/public/models/`
const hraResponse = await fetch(HRA_BASE + 'atlas-female.json')
if (!hraResponse.ok) throw new Error(`Could not download pinned HuBMAP v1.10 manifest: HTTP ${hraResponse.status}`)
const hra = await hraResponse.json()
const donor = JSON.parse(readFileSync(join(MODELS, 'atlas-female.json'), 'utf8'))

// Preserve laterality. The previous key collapsed LEFT and RIGHT into one
// token, causing valid contralateral parts to be treated as duplicates.
const key = (name) => String(name || '')
  .toLowerCase()
  .replace(/\b(left|right)\b/g, ' $1 ')
  .replace(/\b(muscle|bone|of|the)\b/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim()
  .replace(/\s+/g, ' ')

const donorParts = donor.parts.filter((p) =>
  p.id.startsWith('BP3D_') && ['skeletal', 'muscular'].includes(p.system)
)
const donorByKey = new Map()
for (const p of donorParts) {
  const k = key(p.name)
  if (!donorByKey.has(k)) donorByKey.set(k, p)
}

// HuBMAP borrowed parts are generic BodyParts3D placeholders, not native HRA
// geometry. Replace matching placeholders with female-registered BodyParts3D
// geometry from the donor atlas. Keep every native HRA structure and any
// placeholder for which no registered counterpart exists.
const replaceIds = new Set(hra.parts
  .filter((p) => p.system === 'borrowed' && donorByKey.has(key(p.name)))
  .map((p) => p.id))
const retainedParts = hra.parts.filter((p) => !replaceIds.has(p.id))
// Compare against every retained HRA system, not only the musculoskeletal
// systems: this prevents duplicate oral structures such as gingiva.
const retainedKeys = new Set(retainedParts.map((p) => key(p.name)))
const hraHasGroupedTeeth = retainedParts.some((p) => /^set of (upper|lower) jaw teeth$/i.test(p.name.trim()))

const candidates = donorParts.filter((p) =>
  !retainedKeys.has(key(p.name)) &&
  !(hraHasGroupedTeeth && /\\btooth\\b/i.test(p.name))
)
if (candidates.filter((p) => p.system === 'skeletal').length < 100 ||
    candidates.filter((p) => p.system === 'muscular').length < 350) {
  throw new Error('Unexpectedly few registered BodyParts3D complements found; refusing to publish.')
}

// Append only donor chunks actually used by selected structures.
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
    graft: 'bodyparts3d-female-registered',
  }
})

// Remove placeholder IDs from HRA concept membership, then merge memberships
// for the registered replacement/complement meshes.
hra.parts = retainedParts
hra.concepts = hra.concepts
  .map((concept) => ({ ...concept, elements: concept.elements.filter((id) => !replaceIds.has(id)) }))
  .filter((concept) => concept.elements.length)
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
hra.version = 'HuBMAP Female v1.10 + female-registered BodyParts3D skeletal/muscular integration'
hra.source = 'HuBMAP Human Reference Atlas Female v1.10 primary anatomy; generic borrowed skeletal placeholders replaced, and missing skeletal/muscular structures supplemented, with female-registered BodyParts3D geometry from the project donor atlas.'
hra.scope = 'Experimental integrated female preview. Native HuBMAP structures are retained; matching generic borrowed bone placeholders are replaced by registered female geometry; missing skeletal and muscular meshes are added without collapsing left/right identity.'
writeFileSync(join(MODELS, 'atlas-female-integrated-preview.json'), JSON.stringify(hra))

const counts = additions.reduce((out, p) => {
  out[p.system] = (out[p.system] || 0) + 1
  return out
}, {})
console.log(`HuBMAP v1.10 + female-registered BodyParts3D: replaced ${replaceIds.size} borrowed placeholders; added ${additions.length} meshes (${counts.skeletal || 0} skeletal, ${counts.muscular || 0} muscular) from ${used.length} donor chunks.`)
