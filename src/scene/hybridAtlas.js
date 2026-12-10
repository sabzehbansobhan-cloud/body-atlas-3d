import { BODIES } from '../bodies.js'
import { buildZAnatomyAtlas } from './zAnatomy.js'

// Hybrid source policy:
// - Anatria's curated Z-Anatomy-derived meshes supply bones, separately selectable
//   superficial/deep skeletal muscles, selected tendons, ligaments and cartilage.
// - BodyParts3D connective meshes are removed to prevent overlapping duplicate layers.
// - BodyParts3D 4.0 supplies the remaining male anatomy, including organs,
//   vessels, nerves and other systems.
// Both datasets use the same BodyParts3D-derived male reference coordinate frame.
const ANATRIA_SYSTEMS = new Set(['skeletal', 'muscular', 'muscular_superficial', 'muscular_deep', 'connective'])

// Original BodyParts3D 4.0 whole-body skin surface (FJ2810 / FMA7163).
// Its coordinates match the male BodyParts3D reference frame.
const SKIN_ASSET = 'https://raw.githubusercontent.com/mhgd3250905/3D-Body/c2b162684ff1392b0492563f0e1fff5ed8814ea0/public/anatomy/'
const SKIN_PART = {
  id: 'FJ2810', name: 'Skin', system: 'skin', chunk: 0,
  positions: 0, normals: 274824, indices: 412236,
  vertexCount: 22902, indexCount: 134232,
  bounds: [[-0.334119, 0, -0.1452476], [0.332825, 1.7194712, 0.146783]],
}
const SKIN_CHUNK = {
  url: `${SKIN_ASSET}skin.bin`, bytes: 949164,
  gzip: `${SKIN_ASSET}skin.bin.gz`, gzipBytes: 587571,
}
// Keep the skull and upper-cervical bones from BodyParts3D, matching the
// production reference model and keeping them registered to cranial contents.
// Anatria / Z-Anatomy supplies the remaining selected skeletal structures.
const HEAD_SKELETAL = /bone|tooth|gingiva|atlas|axis|vertebra|intervertebral disc/i
// The BodyParts3D head muscles share the exact cranial reference geometry
// with the retained BodyParts3D skull. Use them for deep head structures;
// keep Anatria's superficial facial-expression muscles as the outer layer.
function isBodyPartsHeadMuscle(part) {
  return part.system === 'muscular' && part.bounds?.[0]?.[1] > 1.48
}
function isAnatriaDeepHeadMuscle(part) {
  return part.system === 'muscular_deep' && part.bounds?.[0]?.[1] > 1.48
}
// Normalize muscle names across the two atlases (for example,
// “Left rectus capitis posterior major” and
// “Rectus posterior major capitis muscle (left)”).
function muscleKey(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\b(left|right|bilateral|muscle)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(' ')
}
function isBodyPartsHeadSkeleton(part) {
  return part.system === 'skeletal' && part.bounds?.[0]?.[1] > 1.48 && HEAD_SKELETAL.test(part.name || '')
}

export async function buildHybridAtlas({ signal, onProgress = () => {} }) {
  const response = await fetch(BODIES.male.atlas, { signal })
  if (!response.ok) throw new Error('The BodyParts3D reference atlas could not be downloaded.')
  const base = await response.json()
  if (!Array.isArray(base.parts) || !Array.isArray(base.chunks) || !Array.isArray(base.concepts)) {
    throw new Error('The BodyParts3D atlas has an unsupported format.')
  }

  onProgress(0.08)
  // Retain BodyParts3D head and upper-cervical bones exactly as in production.
  const bodyParts = base.parts.filter((part) =>
    !ANATRIA_SYSTEMS.has(part.system) || isBodyPartsHeadSkeleton(part) || isBodyPartsHeadMuscle(part)
  )
  // BodyParts3D supplies the skull-registered eye and upper-neck muscles;
  // expose these in the deep-muscle control instead of leaving them in the
  // legacy generic “muscular” system.
  const bodyHeadMuscles = bodyParts.filter(isBodyPartsHeadMuscle)
  for (const part of bodyHeadMuscles) part.system = 'muscular_deep'
  const bodyHeadMuscleKeys = new Set(bodyHeadMuscles.map((part) => muscleKey(part.name)))
  const bodyPartIds = new Set(bodyParts.map((part) => part.id))
  const bodyConcepts = base.concepts
    .map((concept) => ({ ...concept, elements: concept.elements.filter((id) => bodyPartIds.has(id)) }))
    .filter((concept) => concept.elements.length)

  onProgress(0.16)
  const anatria = await buildZAnatomyAtlas({
    signal,
    onProgress: (fraction) => onProgress(0.16 + fraction * 0.84),
  })

  const selected = anatria.parts.filter((part) =>
    ANATRIA_SYSTEMS.has(part.system) &&
    // Avoid duplicate skull and upper-cervical bones from Z-Anatomy.
    !(part.system === 'skeletal' && part.bounds?.[0]?.[1] > 1.48 && HEAD_SKELETAL.test(part.name || '')) &&
    !(isAnatriaDeepHeadMuscle(part) && bodyHeadMuscleKeys.has(muscleKey(part.name)))
  )
  const usedOldChunks = [...new Set(selected.map((part) => part.chunk))].sort((a, b) => a - b)
  const chunkMap = new Map(usedOldChunks.map((oldIndex, newIndex) => [oldIndex, newIndex]))
  const anatriaChunks = usedOldChunks.map((oldIndex) => anatria.chunks[oldIndex])
  const offset = base.chunks.length

  for (const part of selected) part.chunk = offset + chunkMap.get(part.chunk)

  // Merge concept membership without duplicating a concept when both sources
  // use the same English anatomical name.
  const conceptMap = new Map()
  for (const concept of [...bodyConcepts, ...anatria.concepts]) {
    const key = String(concept.name).trim().toLowerCase()
    if (!key) continue
    if (!conceptMap.has(key)) conceptMap.set(key, { ...concept, elements: new Set() })
    const target = conceptMap.get(key)
    for (const id of concept.elements) target.elements.add(id)
  }
  const concepts = [...conceptMap.values()].map((concept) => ({
    ...concept,
    elements: [...concept.elements],
  }))

  const skinPart = { ...SKIN_PART, chunk: base.chunks.length + anatriaChunks.length }
  conceptMap.set('skin', { name: 'skin', elements: new Set([skinPart.id]) })
  const parts = [...bodyParts, ...selected, skinPart]
  const chunks = [...base.chunks, ...anatriaChunks, SKIN_CHUNK]
  return {
    version: 'Hybrid anatomy atlas 1',
    source: 'BodyParts3D 4.0 for skull, skin and remaining anatomy; Anatria / Z-Anatomy for selected muscles, skeletal structures and connective tissue',
    sex: 'male',
    scope: 'Hybrid adult male reference anatomy',
    parts,
    chunks,
    concepts,
    triangles: parts.reduce((sum, part) => sum + part.indexCount / 3, 0),
    stats: {
      bodyParts3DParts: bodyParts.length,
      skinParts: 1,
      anatriaParts: selected.length,
      anatriaManifestParts: anatria.stats.manifestOrgans,
      anatriaFiles: anatria.stats.files,
      totalParts: parts.length,
    },
  }
}
