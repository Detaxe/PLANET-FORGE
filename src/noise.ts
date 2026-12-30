const G3 = new Float32Array([
  1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0,
  1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1,
  0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1,
])

const F3 = 1 / 3
const G3S = 1 / 6

function dotg(gi: number, x: number, y: number, z: number): number {
  const o = gi * 3
  return G3[o] * x + G3[o + 1] * y + G3[o + 2] * z
}

/** Seeded 3D simplex in approximately [-1, 1]. */
export class Simplex {
  private perm = new Uint8Array(512)

  constructor(seed: number) {
    const rng = mulberry(seed)
    const p = new Uint8Array(256)
    for (let i = 0; i < 256; i++) p[i] = i
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      const t = p[i]
      p[i] = p[j]
      p[j] = t
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255]
  }

  noise(xin: number, yin: number, zin: number): number {
    const perm = this.perm
    const s = (xin + yin + zin) * F3
    const i = Math.floor(xin + s)
    const j = Math.floor(yin + s)
    const k = Math.floor(zin + s)
    const t = (i + j + k) * G3S
    const x0 = xin - (i - t)
    const y0 = yin - (j - t)
    const z0 = zin - (k - t)

    let i1 = 0
    let j1 = 0
    let k1 = 0
    let i2 = 0
    let j2 = 0
    let k2 = 0
    if (x0 >= y0) {
      if (y0 >= z0) {
        i1 = 1
        j1 = 0
        k1 = 0
        i2 = 1
        j2 = 1
        k2 = 0
      } else if (x0 >= z0) {
        i1 = 1
        j1 = 0
        k1 = 0
        i2 = 1
        j2 = 0
        k2 = 1
      } else {
        i1 = 0
        j1 = 0
        k1 = 1
        i2 = 1
        j2 = 0
        k2 = 1
      }
    } else if (y0 < z0) {
      i1 = 0
      j1 = 0
      k1 = 1
      i2 = 0
      j2 = 1
      k2 = 1
    } else if (x0 < z0) {
      i1 = 0
      j1 = 1
      k1 = 0
      i2 = 0
      j2 = 1
      k2 = 1
    } else {
      i1 = 0
      j1 = 1
      k1 = 0
      i2 = 1
      j2 = 1
      k2 = 0
    }

    const x1 = x0 - i1 + G3S
    const y1 = y0 - j1 + G3S
    const z1 = z0 - k1 + G3S
    const x2 = x0 - i2 + 2 * G3S
    const y2 = y0 - j2 + 2 * G3S
    const z2 = z0 - k2 + 2 * G3S
    const x3 = x0 - 1 + 3 * G3S
    const y3 = y0 - 1 + 3 * G3S
    const z3 = z0 - 1 + 3 * G3S

    const ii = i & 255
    const jj = j & 255
    const kk = k & 255
    const gi0 = perm[ii + perm[jj + perm[kk]]] % 12
    const gi1 = perm[ii + i1 + perm[jj + j1 + perm[kk + k1]]] % 12
    const gi2 = perm[ii + i2 + perm[jj + j2 + perm[kk + k2]]] % 12
    const gi3 = perm[ii + 1 + perm[jj + 1 + perm[kk + 1]]] % 12

    let n0 = 0
    let n1 = 0
    let n2 = 0
    let n3 = 0
    let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0
    if (t0 > 0) {
      t0 *= t0
      n0 = t0 * t0 * dotg(gi0, x0, y0, z0)
    }
    let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1
    if (t1 > 0) {
      t1 *= t1
      n1 = t1 * t1 * dotg(gi1, x1, y1, z1)
    }
    let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2
    if (t2 > 0) {
      t2 *= t2
      n2 = t2 * t2 * dotg(gi2, x2, y2, z2)
    }
    let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3
    if (t3 > 0) {
      t3 *= t3
      n3 = t3 * t3 * dotg(gi3, x3, y3, z3)
    }
    return 32 * (n0 + n1 + n2 + n3)
  }

  fbm(x: number, y: number, z: number, octaves: number): number {
    let a = 0.5
    let f = 1
    let s = 0
    for (let i = 0; i < octaves; i++) {
      s += a * this.noise(x * f, y * f, z * f)
      a *= 0.5
      f *= 2.03
    }
    return s
  }

  /** 0..1 ridged turbulence. */
  ridged(x: number, y: number, z: number, octaves: number): number {
    let a = 0.55
    let f = 1
    let s = 0
    let w = 0
    for (let i = 0; i < octaves; i++) {
      const n = 1 - Math.abs(this.noise(x * f, y * f, z * f))
      const r = n * n
      s += r * a
      w += a
      a *= 0.5
      f *= 2.07
    }
    return s / w
  }
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
