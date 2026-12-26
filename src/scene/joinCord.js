// Bends the top of the spinal cord so that it meets the medulla oblongata.
const OVERLAP = 0.006 // metres the cord reaches up into the medulla
const FALLOFF = 0.12 // length of cord below the top that follows the move

function endCentre(list, top) {
  let edge = top ? -Infinity : Infinity
  for (const g of list) {
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) edge = top ? Math.max(edge, p.getY(i)) : Math.min(edge, p.getY(i))
  }
  const c = [0, 0, 0]
  let n = 0
  for (const g of list) {
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getY(i) - edge) > 0.005) continue
      c[0] += p.getX(i); c[1] += p.getY(i); c[2] += p.getZ(i); n++
    }
  }
  return c.map((v) => v / n)
}

/** Returns the cord meshes it changed. */
export function joinSpinalCord(atlas, meshes) {
  const pick = (test) => atlas.parts.filter(test).map((p) => meshes.get(p.id)).filter(Boolean)
  const medulla = pick((p) => /^medulla oblongata$/i.test(p.name || ''))
  const cord = pick((p) => p.system === 'spinal_cord' || /^spinal cord$/i.test(p.name || ''))
  if (!medulla.length || !cord.length) return []
  const from = endCentre(cord.map((m) => m.geometry), true)
  const to = endCentre(medulla.map((m) => m.geometry), false)
  to[1] += OVERLAP
  const d = to.map((v, i) => v - from[i])
  // A very large gap means the parts are not the ones expected: leave them alone.
  if (Math.hypot(...d) > 0.08) return []
  for (const { geometry } of cord) {
    const p = geometry.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const t = Math.min(1, Math.max(0, (p.getY(i) - (from[1] - FALLOFF)) / FALLOFF))
      const w = t * t * (3 - 2 * t)
      p.setXYZ(i, p.getX(i) + d[0] * w, p.getY(i) + d[1] * w, p.getZ(i) + d[2] * w)
    }
    p.needsUpdate = true
    geometry.computeBoundingSphere()
    geometry.boundingBox = null
  }
  return cord
}
