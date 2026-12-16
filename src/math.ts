export type V3 = [number, number, number]

export function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v))
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

export function dot(a: V3, b: V3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

export function len(a: V3): number {
  return Math.hypot(a[0], a[1], a[2])
}

export function norm(a: V3): V3 {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

export function cross(a: V3, b: V3): V3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ]
}

export function add(a: V3, b: V3): V3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

export function scale(a: V3, s: number): V3 {
  return [a[0] * s, a[1] * s, a[2] * s]
}

export function randomUnit(rng: () => number): V3 {
  const z = rng() * 2 - 1
  const t = rng() * Math.PI * 2
  const r = Math.sqrt(Math.max(0, 1 - z * z))
  return [r * Math.cos(t), z, r * Math.sin(t)]
}

export function rodrigues(v: V3, axis: V3, ang: number): V3 {
  const c = Math.cos(ang)
  const s = Math.sin(ang)
  const k = cross(axis, v)
  const d = dot(axis, v)
  const oc = 1 - c
  return [
    v[0] * c + k[0] * s + axis[0] * d * oc,
    v[1] * c + k[1] * s + axis[1] * d * oc,
    v[2] * c + k[2] * s + axis[2] * d * oc,
  ]
}

export function fibonacci(i: number, n: number): V3 {
  const y = 1 - (i / Math.max(1, n - 1)) * 2
  const r = Math.sqrt(Math.max(0, 1 - y * y))
  const t = i * Math.PI * (3 - Math.sqrt(5))
  return [Math.cos(t) * r, y, Math.sin(t) * r]
}
