import { describe, expect, it } from 'vitest'
import { createPlanet, heightFor } from './planet'
import { fibonacci } from './math'
import { ARCHETYPES, DEFAULT_REBUILD } from './types'
import type { HeightFn } from './height'

function sample(h: HeightFn) {
  let sea = 0
  let min = 1e9
  let max = -1e9
  const n = 700
  for (let i = 0; i < n; i++) {
    const p = fibonacci(i, n)
    const v = h(p[0], p[1], p[2])
    if (v < 0) sea++
    if (v < min) min = v
    if (v > max) max = v
  }
  return { sea: sea / n, min, max, relief: max - min }
}

describe('planet identity', () => {
  it('reproduces geography from the same seed and archetype', () => {
    const a = createPlanet('kestrel', 'alpine', DEFAULT_REBUILD)
    const b = createPlanet('kestrel', 'alpine', DEFAULT_REBUILD)
    const ha = heightFor(a)
    const hb = heightFor(b)
    for (let i = 0; i < 40; i++) {
      const p = fibonacci(i * 17, 700)
      expect(ha(p[0], p[1], p[2])).toBe(hb(p[0], p[1], p[2]))
    }
    expect(a.name).toBe(b.name)
    expect(a.moons.length).toBe(b.moons.length)
    expect(a.features.peak).toEqual(b.features.peak)
  })

  it('changes geography when the seed changes', () => {
    const a = heightFor(createPlanet('kestrel', 'garden', DEFAULT_REBUILD))
    const b = heightFor(createPlanet('vesper', 'garden', DEFAULT_REBUILD))
    let diff = 0
    for (let i = 0; i < 80; i++) {
      const p = fibonacci(i * 8, 640)
      diff += Math.abs(a(p[0], p[1], p[2]) - b(p[0], p[1], p[2]))
    }
    expect(diff).toBeGreaterThan(20)
  })

  it('gives every archetype geometric relief and a distinct shoreline', () => {
    const stats = Object.fromEntries(
      ARCHETYPES.map((id) => [id, sample(heightFor(createPlanet('meridian', id, DEFAULT_REBUILD)))]),
    )
    for (const id of ARCHETYPES) {
      expect(stats[id].relief, id).toBeGreaterThan(2)
      expect(stats[id].max, id).toBeGreaterThan(1.2)
    }
    expect(stats.ocean.sea).toBeGreaterThan(stats.arid.sea + 0.25)
    expect(stats.archipelago.sea).toBeGreaterThan(0.55)
    expect(stats.arid.sea).toBeLessThan(0.4)
    expect(stats.barren.sea).toBeLessThan(0.25)
    expect(stats.volcanic.max).toBeGreaterThan(4)
    expect(stats.alpine.max).toBeGreaterThan(4)
    expect(stats.cratered.min).toBeLessThan(-0.4)
  })
})
