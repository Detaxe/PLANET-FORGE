import * as THREE from 'three'
import type { HeightFn } from '../height'

const FACE: Array<(u: number, v: number) => [number, number, number]> = [
  (u, v) => [1, v, -u],
  (u, v) => [-1, v, u],
  (u, v) => [u, 1, -v],
  (u, v) => [u, -1, v],
  (u, v) => [u, v, 1],
  (u, v) => [-u, v, -1],
]

type Node = {
  face: number
  depth: number
  x: number
  y: number
  mesh: THREE.Mesh | null
  children: Node[] | null
}

export type LodOptions = {
  radius: number
  seg: number
  maxDepth: number
  split: number
  skirt: number
  budget: number
}

function dir(face: number, u: number, v: number, target: THREE.Vector3) {
  const p = FACE[face](u, v)
  target.set(p[0], p[1], p[2]).normalize()
}

export class TerrainLod {
  readonly group = new THREE.Group()
  private roots: Node[] = []
  private queue: Node[] = []
  private tmp = new THREE.Vector3()
  private tmp2 = new THREE.Vector3()

  constructor(
    private height: HeightFn,
    private material: THREE.Material,
    private opt: LodOptions,
  ) {
    for (let face = 0; face < 6; face++) {
      const node: Node = { face, depth: 0, x: 0, y: 0, mesh: null, children: null }
      node.mesh = this.build(node)
      this.group.add(node.mesh)
      this.roots.push(node)
    }
  }

  get busy(): boolean {
    return this.queue.length > 0
  }

  update(localCamera: THREE.Vector3) {
    let leaves = 0
    const cap = 180
    const visit = (node: Node) => {
      const split = this.shouldSplit(node, localCamera) && node.depth < this.opt.maxDepth && leaves < cap
      if (split) {
        this.ensureChildren(node)
        const ready = node.children!.every((child) => child.mesh)
        if (ready) {
          if (node.mesh) node.mesh.visible = false
          for (const child of node.children!) visit(child)
          return
        }
      } else if (node.children) {
        this.drop(node)
      }
      if (node.mesh) node.mesh.visible = true
      leaves++
    }
    for (const root of this.roots) visit(root)
    const budget = this.opt.budget
    for (let i = 0; i < budget && this.queue.length; i++) {
      const node = this.queue.shift()!
      if (node.mesh) continue
      node.mesh = this.build(node)
      this.group.add(node.mesh)
    }
  }

  dispose() {
    const stack = [...this.roots]
    while (stack.length) {
      const node = stack.pop()!
      if (node.mesh) {
        this.group.remove(node.mesh)
        node.mesh.geometry.dispose()
      }
      if (node.children) stack.push(...node.children)
    }
    this.queue = []
    this.roots = []
  }

  private shouldSplit(node: Node, cam: THREE.Vector3): boolean {
    const span = 2 / 2 ** node.depth
    const u = -1 + (node.x + 0.5) * span
    const v = -1 + (node.y + 0.5) * span
    dir(node.face, u, v, this.tmp)
    this.tmp.multiplyScalar(this.opt.radius)
    const dist = cam.distanceTo(this.tmp)
    const arc = (this.opt.radius * Math.PI) / 2 / 2 ** node.depth
    return dist < arc * this.opt.split
  }

  private ensureChildren(node: Node) {
    if (node.children) return
    const depth = node.depth + 1
    node.children = []
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        const child: Node = {
          face: node.face,
          depth,
          x: node.x * 2 + x,
          y: node.y * 2 + y,
          mesh: null,
          children: null,
        }
        node.children.push(child)
        this.queue.push(child)
      }
    }
  }

  private drop(node: Node) {
    if (!node.children) return
    const stack = [...node.children]
    node.children = null
    while (stack.length) {
      const child = stack.pop()!
      this.queue = this.queue.filter((item) => item !== child)
      if (child.mesh) {
        this.group.remove(child.mesh)
        child.mesh.geometry.dispose()
        child.mesh = null
      }
      if (child.children) stack.push(...child.children)
    }
  }

  private build(node: Node): THREE.Mesh {
    const { seg, radius, skirt } = this.opt
    const n = seg + 1
    const span = 2 / 2 ** node.depth
    const u0 = -1 + node.x * span
    const v0 = -1 + node.y * span
    const heights = new Float32Array(n * n)
    const positions = new Float32Array(n * n * 3)
    const dirs = new Float32Array(n * n * 3)

    const at = (i: number, j: number) => {
      const u = u0 + (i / seg) * span
      const v = v0 + (j / seg) * span
      dir(node.face, u, v, this.tmp)
      const h = this.height(this.tmp.x, this.tmp.y, this.tmp.z)
      return { h, x: this.tmp.x, y: this.tmp.y, z: this.tmp.z }
    }

    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const s = at(i, j)
        const k = j * n + i
        heights[k] = s.h
        dirs[k * 3] = s.x
        dirs[k * 3 + 1] = s.y
        dirs[k * 3 + 2] = s.z
        const r = radius + s.h
        positions[k * 3] = s.x * r
        positions[k * 3 + 1] = s.y * r
        positions[k * 3 + 2] = s.z * r
      }
    }

    const sample = (i: number, j: number) => {
      if (i >= 0 && j >= 0 && i < n && j < n) {
        const k = j * n + i
        this.tmp2.set(positions[k * 3], positions[k * 3 + 1], positions[k * 3 + 2])
        return this.tmp2
      }
      const s = at(i, j)
      const r = radius + s.h
      this.tmp2.set(s.x * r, s.y * r, s.z * r)
      return this.tmp2
    }

    const normals = new Float32Array(n * n * 3)
    const ao = new Float32Array(n * n)
    const edge = new THREE.Vector3()
    const up = new THREE.Vector3()
    const right = new THREE.Vector3()
    const down = new THREE.Vector3()
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        right.copy(sample(i + 1, j))
        edge.copy(sample(i - 1, j))
        up.copy(sample(i, j + 1))
        down.copy(sample(i, j - 1))
        right.sub(edge)
        up.sub(down)
        right.cross(up).normalize()
        const k = j * n + i
        const rx = dirs[k * 3]
        const ry = dirs[k * 3 + 1]
        const rz = dirs[k * 3 + 2]
        if (right.x * rx + right.y * ry + right.z * rz < 0) right.multiplyScalar(-1)
        normals[k * 3] = right.x
        normals[k * 3 + 1] = right.y
        normals[k * 3 + 2] = right.z
        let occ = 0
        const hc = heights[k]
        const neighbors = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]
        for (const [di, dj] of neighbors) {
          const ii = i + di
          const jj = j + dj
          if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue
          const dh = heights[jj * n + ii] - hc
          if (dh > 0) occ += dh
        }
        ao[k] = Math.max(0.42, Math.min(1, 1 - occ * 0.28))
      }
    }

    const skirtCount = n * 4
    const total = n * n + skirtCount
    const fullPos = new Float32Array(total * 3)
    const fullNor = new Float32Array(total * 3)
    const fullH = new Float32Array(total)
    const fullAo = new Float32Array(total)
    fullPos.set(positions)
    fullNor.set(normals)
    fullH.set(heights)
    fullAo.set(ao)

    const indices: number[] = []
    for (let j = 0; j < seg; j++) {
      for (let i = 0; i < seg; i++) {
        const i00 = j * n + i
        const i10 = i00 + 1
        const i01 = i00 + n
        const i11 = i01 + 1
        indices.push(i00, i10, i01, i10, i11, i01)
      }
    }

    const pushSkirt = (i: number, j: number, slot: number) => {
      const k = j * n + i
      const o = (n * n + slot) * 3
      const drop = skirt
      fullPos[o] = dirs[k * 3] * (radius + heights[k] - drop)
      fullPos[o + 1] = dirs[k * 3 + 1] * (radius + heights[k] - drop)
      fullPos[o + 2] = dirs[k * 3 + 2] * (radius + heights[k] - drop)
      fullNor[o] = normals[k * 3]
      fullNor[o + 1] = normals[k * 3 + 1]
      fullNor[o + 2] = normals[k * 3 + 2]
      fullH[n * n + slot] = heights[k]
      fullAo[n * n + slot] = ao[k]
      return n * n + slot
    }

    let slot = 0
    const skirtEdge = (fixed: 'i' | 'j', value: number) => {
      const ids: number[] = []
      for (let t = 0; t < n; t++) {
        const i = fixed === 'i' ? value : t
        const j = fixed === 'j' ? value : t
        ids.push(pushSkirt(i, j, slot++))
      }
      for (let t = 0; t < seg; t++) {
        const a = fixed === 'j' ? value * n + t : t * n + value
        const b = fixed === 'j' ? value * n + t + 1 : (t + 1) * n + value
        const c = ids[t]
        const d = ids[t + 1]
        indices.push(a, b, c, b, d, c)
      }
    }
    skirtEdge('j', 0)
    skirtEdge('j', seg)
    skirtEdge('i', 0)
    skirtEdge('i', seg)

    const a = indices[0]
    const b = indices[1]
    const c = indices[2]
    const abx = fullPos[b * 3] - fullPos[a * 3]
    const aby = fullPos[b * 3 + 1] - fullPos[a * 3 + 1]
    const abz = fullPos[b * 3 + 2] - fullPos[a * 3 + 2]
    const acx = fullPos[c * 3] - fullPos[a * 3]
    const acy = fullPos[c * 3 + 1] - fullPos[a * 3 + 1]
    const acz = fullPos[c * 3 + 2] - fullPos[a * 3 + 2]
    const nx = aby * acz - abz * acy
    const ny = abz * acx - abx * acz
    const nz = abx * acy - aby * acx
    const facing = nx * fullPos[a * 3] + ny * fullPos[a * 3 + 1] + nz * fullPos[a * 3 + 2]
    if (facing < 0) {
      for (let i = 0; i < indices.length; i += 3) {
        const s = indices[i]
        indices[i] = indices[i + 1]
        indices[i + 1] = s
      }
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(fullPos, 3))
    geo.setAttribute('normal', new THREE.BufferAttribute(fullNor, 3))
    geo.setAttribute('aHeight', new THREE.BufferAttribute(fullH, 1))
    geo.setAttribute('aAo', new THREE.BufferAttribute(fullAo, 1))
    geo.setIndex(indices)
    geo.computeBoundingSphere()
    const mesh = new THREE.Mesh(geo, this.material)
    mesh.frustumCulled = true
    mesh.userData.caster = true
    return mesh
  }
}
