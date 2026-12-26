// Moves the female breast structures forward so they rest on top of the chest
// muscles instead of letting the muscles poke through them.
const CELL = 0.008 // metres
const GAP = 0.003 // clearance above the muscle
const MAX = 0.045

const key = (i, j) => `${i},${j}`
const cell = (v) => Math.round(v / CELL)

/** Returns the breast meshes it changed. */
export function seatBreasts(atlas, meshes) {
  if (atlas.sex !== 'female') return []
  const pick = (test) => atlas.parts.filter(test).map((p) => meshes.get(p.id)).filter(Boolean)
  const breasts = pick((p) => p.system === 'integumentary' && /mamm|breast|nipple|areol|lactifer/i.test(p.name || ''))
  const under = pick((p) => /^(musc|connective)/.test(p.system))
  if (!breasts.length || !under.length) return []

  // Rearmost breast surface in each (x, y) cell.
  const back = new Map()
  for (const { geometry } of breasts) {
    const p = geometry.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const k = key(cell(p.getX(i)), cell(p.getY(i)))
      back.set(k, Math.min(back.get(k) ?? Infinity, p.getZ(i)))
    }
  }
  // Frontmost muscle surface in the same cells.
  const front = new Map()
  for (const { geometry } of under) {
    const p = geometry.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      if (p.getZ(i) < 0) continue
      const k = key(cell(p.getX(i)), cell(p.getY(i)))
      if (back.has(k)) front.set(k, Math.max(front.get(k) ?? -Infinity, p.getZ(i)))
    }
  }
  const need = new Map()
  for (const [k, z] of back) {
    need.set(k, front.has(k) ? Math.min(MAX, Math.max(0, front.get(k) - z + GAP)) : 0)
  }
  // Spread each value to its neighbours, then soften it, so the shape stays smooth.
  const filter = (src, pickValue) => {
    const out = new Map()
    for (const k of src.keys()) {
      const [i, j] = k.split(',').map(Number)
      const near = []
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
        const v = src.get(key(i + a, j + b))
        if (v !== undefined) near.push(v)
      }
      out.set(k, pickValue(near))
    }
    return out
  }
  const mean = (l) => l.reduce((s, v) => s + v, 0) / l.length
  const shift = filter(filter(need, (l) => Math.max(...l)), mean)

  for (const { geometry } of breasts) {
    const p = geometry.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      // Blend between the four surrounding cells.
      const x = p.getX(i) / CELL, y = p.getY(i) / CELL
      const x0 = Math.floor(x), y0 = Math.floor(y)
      let sum = 0, weight = 0
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
        const v = shift.get(key(x0 + a, y0 + b))
        const w = (1 - Math.abs(x - x0 - a)) * (1 - Math.abs(y - y0 - b))
        if (v !== undefined) { sum += v * w; weight += w }
      }
      if (weight > 0) p.setZ(i, p.getZ(i) + sum / weight)
    }
    p.needsUpdate = true
    geometry.computeBoundingSphere()
    geometry.boundingBox = null
  }
  return breasts
}
