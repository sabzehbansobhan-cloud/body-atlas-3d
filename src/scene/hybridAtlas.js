import { BODIES } from '../bodies.js'
import { buildZAnatomyAtlas } from './zAnatomy.js'

// Hybrid source policy:
// - Anatria's curated Z-Anatomy-derived meshes supply bones, separately selectable
//   superficial/deep skeletal muscles, selected tendons, ligaments and cartilage.
// - BodyParts3D connective meshes are removed to prevent overlapping duplicate layers.
// - BodyParts3D 4.0 supplies the brain, skull and remaining male anatomy.
// - Anatria supplies selected muscles, bones, connective tissue, dura relabelled
//   as spinal cord, and peripheral nerves.
// Both datasets use the same BodyParts3D-derived male reference coordinate frame.
const ANATRIA_SYSTEMS = new Set(['skeletal', 'muscular', 'muscular_superficial', 'muscular_deep', 'connective', 'nervous', 'spinal_cord', 'peripheral_nerves', 'sensory'])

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

// Apply the cranial registration shift to every mesh whose anatomical bounds
// are predominantly inside the head, regardless of its selectable system.
// This includes ocular contents/ligaments and cranial vessels, not only bones
// and muscles. The center threshold avoids translating neck structures that
// merely reach the base of the skull.
function isHeadRegionPart(part) {
  const bounds = part.bounds
  if (!bounds?.[0] || !bounds?.[1]) return false
  const centerY = (bounds[0][1] + bounds[1][1]) / 2
  return centerY > 1.48
}
function isAnatriaDeepHeadMuscle(part) {
  return part.system === 'muscular_deep' && part.bounds?.[0]?.[1] > 1.48
}
function isAnatriaNasalCartilage(part) {
  // systemOf() classifies cartilage as connective before checking the source system,
  // so detect nasal cartilage by its anatomical name, independent of the UI layer.
  return /(?:nasal.*cartilage|cartilage.*nasal|alar cartilage)/i.test(part.name || '')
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
function isBodyPartsHeadSkeleton(part, skullElements) {
  // Preserve every element explicitly assigned to the source atlas's skull
  // concept, including facial bones whose names do not contain the word "bone".
  return part.system === 'skeletal' && (
    skullElements.has(part.id) ||
    (part.bounds?.[0]?.[1] > 1.48 && HEAD_SKELETAL.test(part.name || ''))
  )
}
function isBodyPartsBrain(part, brainElements) {
  return brainElements.has(part.id)
}
// Preserve the BodyParts3D eyeball components. They are classified as
// `sensory`, a system otherwise replaced by Anatria in the hybrid build.
function isBodyPartsEyePart(part) {
  return /\b(?:eyeball|cornea|iris|retina|sclera|lens)\b/i.test(part.name || '')
}

// Translate the cranial assembly as one rigid group; cervical vertebrae and
// spinal dura remain fixed. Positive Z is anterior in this atlas.
const HEAD_FORWARD_SHIFT = 0.02
function moveHeadPartForward(part) {
  const dz = HEAD_FORWARD_SHIFT
  part.translation = [0, 0, dz]
  part.bounds = [
    [part.bounds[0][0], part.bounds[0][1], part.bounds[0][2] + dz],
    [part.bounds[1][0], part.bounds[1][1], part.bounds[1][2] + dz],
  ]
  return part
}

export async function buildHybridAtlas({ signal, onProgress = () => {} }) {
  const response = await fetch(BODIES.male.atlas, { signal })
  if (!response.ok) throw new Error('The BodyParts3D reference atlas could not be downloaded.')
  const base = await response.json()
  if (!Array.isArray(base.parts) || !Array.isArray(base.chunks) || !Array.isArray(base.concepts)) {
    throw new Error('The BodyParts3D atlas has an unsupported format.')
  }

  onProgress(0.08)
  // Keep the complete source skull group from BodyParts3D, including facial
  // bones such as both maxillae and the mandible. The pelvic ring (hip bones,
  // sacrum and coccyx) is supplied by Anatria so it stays in the same source
  // geometry frame as the surrounding Anatria muscle meshes.
  const skullConcept = base.concepts.find((concept) => String(concept.name).toLowerCase() === 'skull')
  const skullElements = new Set(skullConcept?.elements || [])
  const brainConcept = base.concepts.find((concept) => String(concept.name).toLowerCase() === 'brain')
  const brainElements = new Set(brainConcept?.elements || [])
  const bodyParts = base.parts
    .filter((part) => part.id !== 'FJ2814' && part.id !== 'FJ2810')
    .filter((part) => !ANATRIA_SYSTEMS.has(part.system) || isBodyPartsHeadSkeleton(part, skullElements) || isBodyPartsHeadMuscle(part) || isBodyPartsBrain(part, brainElements) || isBodyPartsEyePart(part))
    .filter((part) => !(/^(hip bone \((left|right)\)|sacrum|coccyx)$/i.test(part.name || '')))
  for (const part of bodyParts) {
    if (isHeadRegionPart(part)) moveHeadPartForward(part)
  }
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

  // The brain stays in the BodyParts3D reference coordinates so it remains
  // registered inside the retained BodyParts3D skull. Anatria contributes
  // peripheral nerves and the spinal dura displayed under the name "Spinal cord".
  if (anatria.stats.peripheralNerveMeshesPacked < 200) {
    throw new Error('The Anatria peripheral nerve meshes did not load completely.')
  }

  const selected = anatria.parts.filter((part) =>
    ANATRIA_SYSTEMS.has(part.system) &&
    // Avoid duplicate skull and upper-cervical bones from Z-Anatomy.
    !(part.system === 'skeletal' && part.bounds?.[0]?.[1] > 1.48 && HEAD_SKELETAL.test(part.name || '')) &&
    // These two posterior femoral cutaneous nerve meshes are visibly displaced
    // outside the gluteal region in the source model; omit only these branches.
    !(['nervous', 'peripheral_nerves', 'sensory'].includes(part.system) && /posterior femoral cutaneous nerve/i.test(part.name || '')) &&
    !(isAnatriaDeepHeadMuscle(part) && bodyHeadMuscleKeys.has(muscleKey(part.name)))
  )
  for (const part of selected) {
    if (isHeadRegionPart(part)) moveHeadPartForward(part)
  }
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
    source: 'BodyParts3D 4.0 for brain, skull and remaining anatomy; Anatria / Z-Anatomy for regional surface patches, muscles, bones, connective tissue, spinal dura and peripheral nerves',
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
      nervousParts: selected.filter((part) => part.system === 'nervous').length,
      spinalCordParts: selected.filter((part) => part.system === 'spinal_cord').length,
      peripheralNerveParts: selected.filter((part) => part.system === 'peripheral_nerves').length,
      sensoryParts: selected.filter((part) => part.system === 'sensory').length,
      totalParts: parts.length,
    },
  }
}
