// Schematic female body derived from the male reference atlas: smooth
// proportional changes, male genital structures removed, HuBMAP female
// reproductive organs and breasts added.
import { asset } from '../bodies.js'
import { buildHybridAtlas } from './hybridAtlas.js'

const MALE_ONLY = /penis|testis|testicular|prostat|seminal|deferent|epididym|scrot|spermatic|cremaster|glans|corpus (cavernosum|spongiosum)|bulbospongiosus|ischiocavernosus|urethra/i
// Moves the female organs into the male atlas frame (metres).
const FEMALE_SHIFT = [0, -0.001, 0.052]
// The pelvic organs sit slightly higher than the breasts' shift would put them.
const PELVIC_SHIFT = [0, 0.011, 0.052]
const HEIGHT = 0.962
// [height in the male body, width factor]
const WIDTH = [[0, 0.93], [0.45, 0.95], [0.8, 1.02], [0.95, 1.06], [1.12, 0.89], [1.28, 0.9], [1.42, 0.84], [1.52, 0.9], [1.75, 0.95]]

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
function widthAt(y) {
  for (let i = 1; i < WIDTH.length; i++) {
    const [y1, w1] = WIDTH[i]
    if (y <= y1) { const [y0, w0] = WIDTH[i - 1]; return w0 + (w1 - w0) * smooth(y0, y1, y) }
  }
  return WIDTH[WIDTH.length - 1][1]
}

export function warpPoint(x, y, z, isSkin) {
  const ax = Math.abs(x)
  // Arms move in with the shoulders but keep their shape.
  const arm = smooth(0.15, 0.21, ax) * smooth(0.62, 0.75, y)
  const nx = ax * widthAt(y) * (1 - arm) + (ax - 0.026) * arm
  // Flatten the male external genital outline of the skin.
  if (isSkin && z > 0.062) {
    const k = (1 - smooth(0.03, 0.065, ax)) * smooth(0.68, 0.74, y) * (1 - smooth(0.86, 0.91, y))
    z += (0.062 - z) * k
  }
  return [Math.sign(x) * nx, y * HEIGHT, z * HEIGHT]
}

export async function buildFemaleFromMale({ signal, onProgress }) {
  const male = await buildHybridAtlas({ signal, onProgress })
  const res = await fetch(asset('models/atlas-female.json'), { signal })
  if (!res.ok) throw new Error('The female organ atlas could not be downloaded.')
  const female = await res.json()

  const kept = male.parts.filter((p) => !MALE_ONLY.test(p.name || ''))
  for (const p of kept) {
    p.warp = /skin/i.test(p.name || '') || p.system === 'integumentary' ? 'skin' : 'body'
    // Warped bounds, including any offset the part already had.
    const t = p.translation || [0, 0, 0]
    const [lo, hi] = p.bounds.map((c) => warpPoint(c[0] + (t[0] || 0), c[1] + (t[1] || 0), c[2] + (t[2] || 0)))
    p.bounds = [lo.map((v, i) => Math.min(v, hi[i])), lo.map((v, i) => Math.max(v, hi[i]))]
  }

  const organs = female.parts.filter((p) => p.system === 'reproductive' || p.system === 'integumentary')
  const used = [...new Set(organs.map((p) => p.chunk))]
  const offset = male.chunks.length
  const shiftOf = (p) => (p.system === 'reproductive' ? PELVIC_SHIFT : FEMALE_SHIFT)
  const added = organs.map((p) => ({
    ...p,
    chunk: offset + used.indexOf(p.chunk),
    translation: shiftOf(p),
    bounds: p.bounds.map((c) => c.map((v, i) => v + shiftOf(p)[i])),
  }))

  const parts = [...kept, ...added]
  const ids = new Set(parts.map((p) => p.id))
  const concepts = [...male.concepts, ...female.concepts]
    .map((c) => ({ ...c, elements: c.elements.filter((id) => ids.has(id)) }))
    .filter((c) => c.elements.length)
  return {
    ...male,
    sex: 'female',
    scope: 'Schematic female anatomy derived from the male reference',
    parts,
    concepts,
    chunks: [...male.chunks, ...used.map((i) => female.chunks[i])],
    triangles: parts.reduce((s, p) => s + p.indexCount / 3, 0),
  }
}
