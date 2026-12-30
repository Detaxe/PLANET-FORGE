import type { V3 } from './math'
import { fibonacci, cross, norm, add, scale } from './math'
import type { HeightFn } from './height'

export type Features = { coast: V3; peak: V3; range: V3 }

export function findFeatures(height: HeightFn, rng: () => number): Features {
  let peakH = -1e9
  let peak: V3 = [0, 1, 0]
  let coastScore = -1e9
  let coast: V3 = [1, 0, 0]
  let rangeScore = -1e9
  let range: V3 = [0, 0.4, 0.9]
  const n = 480
  for (let i = 0; i < n; i++) {
    const p = i < 360 ? fibonacci(i, 360) : ((): V3 => {
      const z = rng() * 2 - 1
      const t = rng() * Math.PI * 2
      const r = Math.sqrt(Math.max(0, 1 - z * z))
      return [r * Math.cos(t), z, r * Math.sin(t)]
    })()
    const h = height(p[0], p[1], p[2])
    if (h > peakH) {
      peakH = h
      peak = p
    }
    const tangent = norm(cross(p, Math.abs(p[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
    const neighbor = norm(add(p, scale(tangent, 0.08)))
    const hn = height(neighbor[0], neighbor[1], neighbor[2])
    if (h > 0.05 && h < 1.4 && hn < -0.05) {
      const score = 1.4 - Math.abs(h - 0.45) + Math.min(1, -hn)
      if (score > coastScore) {
        coastScore = score
        coast = p
      }
    }
    if (h > 2.2 && Math.abs(p[1]) < 0.75) {
      const score = h - Math.abs(p[1])
      if (score > rangeScore) {
        rangeScore = score
        range = p
      }
    }
  }
  if (coastScore < 0) coast = peak
  if (rangeScore < 0) range = peak
  return { coast, peak, range }
}
