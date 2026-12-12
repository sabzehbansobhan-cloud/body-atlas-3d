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

// Keep the skull and upper-cervical bones from BodyParts3D, matching the
// production reference model and keeping them registered to cranial contents.
// Anatria / Z-Anatomy supplies the remaining selected skeletal structures.
const HEAD_SKELETAL = /bone|tooth|gingiva|mandible|atlas|axis|vertebra|intervertebral disc/i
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
function isBodyPartsHeadSkeleton(part, skullBoneIds) {
  return part.system === 'skeletal' && (
    skullBoneIds.has(part.id) ||
    (part.bounds?.[0]?.[1] > 1.48 && HEAD_SKELETAL.test(part.name || ''))
  )
}

export async function buildHybridAtlas({ signal, onProgress = () => {} }) {
  const response = await fetch(BODIES.male.atlas, { signal })
  if (!response.ok) throw new Error('The BodyParts3D reference atlas could not be downloaded.')
  const base = await response.json()
  if (!Array.isArray(base.parts) || !Array.isArray(base.chunks) || !Array.isArray(base.concepts)) {
    throw new Error('The BodyParts3D atlas has an unsupported format.')
  }

  onProgress(0.08)
  // Use the atlas' own Skull concept as the authoritative list of cranial bones.
  // This includes facial bones such as both maxillae, which name-based filtering missed.
  const partById = new Map(base.parts.map((part) => [part.id, part]))
  const skullConcept = base.concepts.find((concept) => concept.id === 'FMA46565')
  const skullBoneIds = new Set((skullConcept?.elements || []).filter((id) => partById.get(id)?.system === 'skeletal'))
  // Keep the skull/upper neck and the pelvic ring from the same BodyParts3D
  // reference as the digestive organs. This is a controlled compatibility test:
  // Anatria's hip bones and sacrum were visually misregistered against the
  // BodyParts3D bowel in the combined scene. The rest of the selected Anatria
  // skeleton remains unchanged. The old single-piece BodyParts3D skin stays out.
  const BODY_PARTS_PELVIS = new Set(['FJ3152', 'FJ3288', 'FJ3393'])
  const bodyParts = base.parts
    .filter((part) => part.id !== 'FJ2814' && part.id !== 'FJ2810')
    .filter((part) => !ANATRIA_SYSTEMS.has(part.system) || isBodyPartsHeadSkeleton(part, skullBoneIds) || isBodyPartsHeadMuscle(part) || BODY_PARTS_PELVIS.has(part.id))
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
    // Use the BodyParts3D pelvic ring for alignment with BodyParts3D digestive organs.
    !(part.system === 'skeletal' && /^(hip bone \((left|right)\)|sacrum|coccyx)$/i.test(part.name || '')) &&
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

  const parts = [...bodyParts, ...selected]
  const chunks = [...base.chunks, ...anatriaChunks]
  return {
    version: 'Hybrid anatomy atlas 1',
    source: 'BodyParts3D 4.0 for skull and remaining anatomy; Anatria / Z-Anatomy for selectable regional surface patches, muscles, skeletal structures and connective tissue',
    sex: 'male',
    scope: 'Hybrid adult male reference anatomy',
    parts,
    chunks,
    concepts,
    triangles: parts.reduce((sum, part) => sum + part.indexCount / 3, 0),
    stats: {
      bodyParts3DParts: bodyParts.length,
      anatriaParts: selected.length,
      anatriaManifestParts: anatria.stats.manifestOrgans,
      anatriaFiles: anatria.stats.files,
      totalParts: parts.length,
    },
  }
}
