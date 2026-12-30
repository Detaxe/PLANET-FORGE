import type { Geology } from './types'
import { Simplex } from './noise'
import { hash3 } from './rng'
import { clamp, smoothstep } from './math'

export type HeightFn = (x: number, y: number, z: number) => number

function craterLayer(
  x: number,
  y: number,
  z: number,
  freq: number,
  prob: number,
  scale: number,
  seed: number,
  minR: number,
  maxR: number,
): number {
  const ix = Math.floor(x * freq)
  const iy = Math.floor(y * freq)
  const iz = Math.floor(z * freq)
  let h = 0
  for (let dz = -1; dz <= 1; dz++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = ix + dx
        const cy = iy + dy
        const cz = iz + dz
        const chance = hash3(cx, cy, cz, seed)
        if (chance > prob) continue
        const jx = hash3(cx, cy, cz, seed + 11)
        const jy = hash3(cx, cy, cz, seed + 29)
        const jz = hash3(cx, cy, cz, seed + 47)
        let px = (cx + jx) / freq
        let py = (cy + jy) / freq
        let pz = (cz + jz) / freq
        const pl = Math.hypot(px, py, pz) || 1
        px /= pl
        py /= pl
        pz /= pl
        const d = x * px + y * py + z * pz
        if (d < 0.55) continue
        const ang = Math.acos(clamp(d, -1, 1))
        const radius = minR + (maxR - minR) * hash3(cx, cy, cz, seed + 3)
        const depth = (0.4 + 0.6 * hash3(cx, cy, cz, seed + 5)) * scale * (0.65 + 0.35 * (radius / maxR))
        const u = ang / radius
        if (u > 1.35) continue
        const bowl = u < 1 ? 1 - u * u : 0
        const rim = Math.exp(-((u - 1) * (u - 1)) / 0.018)
        h += (-bowl + rim * 0.45) * depth
      }
    }
  }
  return h
}

export function makeHeight(seedHash: number, g: Geology): HeightFn {
  const noise = new Simplex(seedHash)
  const warpN = new Simplex(seedHash ^ 0x9e3779b9)
  return (x: number, y: number, z: number) => {
    const L = Math.hypot(x, y, z) || 1
    x /= L
    y /= L
    z /= L

    const wf = 1.7
    const wx = warpN.noise(x * wf, y * wf, z * wf)
    const wy = warpN.noise(x * wf + 4.2, y * wf, z * wf + 1.3)
    const wz = warpN.noise(x * wf, y * wf + 3.1, z * wf + 2.4)
    const cx = x + wx * g.warp
    const cy = y + wy * g.warp
    const cz = z + wz * g.warp
    const cont = noise.fbm(cx * g.continentFreq, cy * g.continentFreq, cz * g.continentFreq, 5)
    const e = cont - g.seaThreshold

    let h: number
    if (e >= 0) {
      const land = Math.pow(e, g.landPower)
      h = land * g.landAmp
      let belts = 0
      for (let i = 0; i < g.belts.length; i++) {
        const b = g.belts[i]
        const d = Math.abs(x * b.axis[0] + y * b.axis[1] + z * b.axis[2])
        belts += Math.exp(-(d * d) / b.width)
      }
      const ridge = noise.ridged(x * g.mtnFreq, y * g.mtnFreq, z * g.mtnFreq, 5)
      const sharp = ridge * ridge
      const inland = smoothstep(0.09 * (1 - g.coastal), 0.16 - 0.1 * g.coastal, e)
      h += belts * (ridge * 0.75 + sharp * 0.55) * g.mtnAmp * inland
    } else {
      const t = clamp(-e / g.shelfWidth, 0, 1)
      const shallow = t * g.shelfDepth
      const deep = -e * g.oceanAmp
      const drop = smoothstep(0.22, 1, t)
      h = -(shallow * (1 - drop) + deep * drop)
    }

    for (let i = 0; i < g.basins.length; i++) {
      const c = g.basins[i]
      const d = x * c.at[0] + y * c.at[1] + z * c.at[2]
      if (d < 0.4) continue
      const ang = Math.acos(clamp(d, -1, 1))
      const u = ang / c.radius
      if (u < 1.2) {
        const bowl = Math.max(0, 1 - u * u)
        const rim = Math.exp(-((u - 1) * (u - 1)) / 0.012)
        h += -bowl * c.depth + rim * c.depth * 0.32
      }
    }

    if (g.craterProb > 0 && g.craterScale > 0) {
      h += craterLayer(x, y, z, g.craterFreq, g.craterProb, g.craterScale, seedHash + 101, 0.035, 0.11)
      h += craterLayer(x, y, z, g.craterFreq2, g.craterProb * 0.85, g.craterScale * 0.38, seedHash + 307, 0.012, 0.04)
    }

    for (let i = 0; i < g.volcanoes.length; i++) {
      const v = g.volcanoes[i]
      const d = x * v.at[0] + y * v.at[1] + z * v.at[2]
      if (d < 0.7) continue
      const ang = Math.acos(clamp(d, -1, 1))
      const s = v.sigma
      const cone = Math.exp(-(ang * ang) / (s * s))
      const cal = Math.exp(-(ang * ang) / ((s * 0.36) * (s * 0.36)))
      h += (cone - cal * 0.58) * v.height
    }

    if (g.canyonAmp > 0) {
      const r = noise.ridged(x * g.canyonFreq, y * g.canyonFreq, z * g.canyonFreq, 4)
      const cut = smoothstep(0.78, 0.98, r)
      const mask = noise.noise(x * 0.65 + 2.2, y * 0.65, z * 0.65) * 0.5 + 0.5
      const landish = h > -0.35 ? 1 : 0.15
      h -= cut * g.canyonAmp * mask * landish
    }

    if (g.terrace > 0 && h > 0.25) {
      const q = Math.round(h * g.terrace) / g.terrace
      h = h * 0.32 + q * 0.68
    }

    const lat = Math.abs(y)
    if (g.iceRaise > 0 && lat > g.iceLat && h > -0.5) {
      const ice = smoothstep(g.iceLat, Math.min(0.99, g.iceLat + 0.14), lat)
      h = h * (1 - ice * 0.35) + Math.max(h, g.iceRaise) * ice
    }

    h += g.lift
    h += noise.noise(x * 14, y * 14, z * 14) * g.micro
    if (h > 0) h = 8 * Math.tanh(h / 8)
    return h
  }
}
