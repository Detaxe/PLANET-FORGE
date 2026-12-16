import { RECIPES } from './recipes'
import { hashString, mulberry32 } from './rng'
import { randomUnit, rodrigues, norm, type V3 } from './math'
import { worldName } from './names'
import { makeHeight, type HeightFn } from './height'
import { findFeatures } from './features'
import type { ArchetypeId, PlanetParams, RebuildOverrides, RingDef } from './types'
import { DEFAULT_REBUILD } from './types'

function hsl(h: number, s: number, l: number): V3 {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + h * 12) % 12
    return l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)))
  }
  return [f(0), f(8), f(4)]
}

function placeRing(rng: () => number, chanceForced: boolean, chance: number): RingDef | null {
  if (!chanceForced && rng() > chance) return null
  const tilt = 0.08 + rng() * 0.45
  const spin = rng() * Math.PI * 2
  const axis = norm([Math.sin(tilt) * Math.cos(spin), Math.cos(tilt), Math.sin(tilt) * Math.sin(spin)])
  const inner = 128 + rng() * 18
  const outer = inner + 46 + rng() * 70
  const warm = rng()
  return {
    inner,
    outer,
    normal: axis,
    tint: [0.75 + warm * 0.2, 0.68 + rng() * 0.15, 0.55 + rng() * 0.2],
    opacity: 0.75 + rng() * 0.2,
  }
}

export function createPlanet(
  seed: string,
  archetype: ArchetypeId,
  overrides: RebuildOverrides = DEFAULT_REBUILD,
): PlanetParams {
  const seedHash = hashString(seed + '|' + archetype)
  const rng = mulberry32(seedHash)
  const recipe = RECIPES[archetype]
  const relief = overrides.relief
  const seaThreshold = recipe.seaThreshold + overrides.oceans

  const belts = []
  for (let i = 0; i < recipe.beltCount; i++) {
    belts.push({
      axis: randomUnit(rng),
      width: recipe.beltWidth * (0.75 + rng() * 0.6),
    })
  }

  const volcanoes = []
  if (recipe.volcanoCount > 0) {
    const arc = recipe.volcanoCount >= 6
    const origin = randomUnit(rng)
    const axis = randomUnit(rng)
    for (let i = 0; i < recipe.volcanoCount; i++) {
      const at = arc ? rodrigues(origin, axis, (i - recipe.volcanoCount / 2) * 0.18) : randomUnit(rng)
      const size = 0.65 + rng() * 0.7
      volcanoes.push({
        at: norm(at),
        sigma: recipe.volcanoSigma * (0.75 + rng() * 0.5),
        height: recipe.volcanoHeight * size * relief,
      })
    }
  }

  const basins = []
  for (let i = 0; i < recipe.basinCount; i++) {
    basins.push({
      at: randomUnit(rng),
      radius: recipe.basinRadius * (0.7 + rng() * 0.6),
      depth: recipe.basinDepth * (0.75 + rng() * 0.45) * relief,
    })
  }

  const geology = {
    seaThreshold,
    continentFreq: recipe.continentFreq,
    warp: recipe.warp,
    landPower: recipe.landPower,
    landAmp: recipe.landAmp * relief,
    shelfWidth: recipe.shelfWidth,
    shelfDepth: recipe.shelfDepth,
    oceanAmp: recipe.oceanAmp,
    mtnFreq: recipe.mtnFreq,
    mtnAmp: recipe.mtnAmp * relief,
    coastal: recipe.coastal,
    belts,
    volcanoes,
    basins,
    craterFreq: recipe.craterFreq,
    craterFreq2: recipe.craterFreq2,
    craterProb: recipe.craterProb,
    craterScale: recipe.craterScale * relief,
    canyonAmp: recipe.canyonAmp * relief,
    canyonFreq: recipe.canyonFreq,
    iceLat: recipe.iceLat,
    iceRaise: recipe.iceRaise * relief,
    terrace: recipe.terrace,
    micro: recipe.micro * relief,
    lift: recipe.lift,
  }

  const height = makeHeight(seedHash, geology)
  const features = findFeatures(height, mulberry32(seedHash ^ 0x51ed))

  let moonsN = recipe.moons
  if (overrides.moons !== 'auto') moonsN = overrides.moons
  const moons = []
  for (let i = 0; i < moonsN; i++) {
    moons.push({
      radius: 7 + rng() * 12,
      distance: 175 + rng() * 150 + i * 48,
      phase: rng() * Math.PI * 2,
      speed: 0.015 + rng() * 0.04,
      seed: rng() * 1000,
      ice: archetype === 'ice' ? 1 : rng() > 0.62 ? 1 : 0,
      tilt: (rng() - 0.5) * 0.8,
    })
  }

  const rings = placeRing(rng, overrides.rings === 'on', overrides.rings === 'off' ? -1 : recipe.ringChance)

  const bodies = []
  const hue = rng()
  for (let i = 0; i < 3; i++) {
    const at = randomUnit(rng)
    const lifted: V3 = norm([at[0] * 0.45, 0.55 + rng() * 0.4, at[2] * 0.45])
    const color = hsl((hue + i * 0.17) % 1, 0.22 + rng() * 0.2, 0.28 + rng() * 0.12)
    bodies.push({
      at: lifted,
      distance: 1900 + rng() * 1600,
      radius: 28 + rng() * 70,
      color,
      rim: hsl((hue + 0.08 + i * 0.1) % 1, 0.35, 0.55),
    })
  }

  const named = worldName(seed)
  const nebulaA = hsl(rng(), 0.28 + rng() * 0.2, 0.16 + rng() * 0.06)
  const nebulaB = hsl(rng(), 0.22 + rng() * 0.18, 0.12 + rng() * 0.05)

  return {
    seed,
    seedHash,
    archetype,
    name: named.name,
    designation: named.designation,
    obliquity: recipe.obliquity,
    geology,
    atmo: recipe.atmo,
    clouds: recipe.clouds,
    tints: recipe.tints,
    tempBias: recipe.tempBias,
    humidBias: recipe.humidBias,
    lapse: recipe.lapse,
    volcanism: recipe.volcanism,
    toxic: recipe.toxic,
    twilight: recipe.twilight,
    iceLat: recipe.iceLat,
    rings,
    moons,
    asteroids: recipe.asteroids,
    bodies,
    nebulaA,
    nebulaB,
    galactic: randomUnit(rng),
    features,
  }
}

export function heightFor(planet: PlanetParams): HeightFn {
  return makeHeight(planet.seedHash, planet.geology)
}
