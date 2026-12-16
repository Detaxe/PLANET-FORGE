import * as THREE from 'three'

export class Rig {
  readonly camera: THREE.PerspectiveCamera
  readonly pos = new THREE.Vector3(64, 118, 268)
  readonly target = new THREE.Vector3(0, 6, 0)
  fly = false
  minDist = 12
  private goal: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null
  private drag = false
  private lastX = 0
  private lastY = 0
  private yaw = 0.3
  private pitch = -0.28
  private keys = new Set<string>()
  private reduced: boolean

  constructor(
    private canvas: HTMLElement,
    reduced: boolean,
  ) {
    this.reduced = reduced
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.08, 9000)
    this.camera.position.copy(this.pos)
    this.camera.lookAt(this.target)
    this.bind()
  }

  go(pos: THREE.Vector3, target: THREE.Vector3) {
    this.fly = false
    if (this.reduced) {
      this.pos.copy(pos)
      this.target.copy(target)
      this.goal = null
      this.captureAngles()
      return
    }
    this.goal = { pos: pos.clone(), target: target.clone() }
  }

  setFly(on: boolean) {
    this.fly = on
    this.goal = null
    if (on) this.captureAngles()
  }

  update(dt: number) {
    if (this.goal && !this.fly) {
      const k = 1 - Math.exp(-dt * 3.2)
      this.pos.lerp(this.goal.pos, k)
      this.target.lerp(this.goal.target, k)
      if (this.pos.distanceTo(this.goal.pos) < 0.2 && this.target.distanceTo(this.goal.target) < 0.2) {
        this.pos.copy(this.goal.pos)
        this.target.copy(this.goal.target)
        this.goal = null
      }
    }
    if (this.fly) {
      const look = this.direction()
      const right = new THREE.Vector3().crossVectors(look, new THREE.Vector3(0, 1, 0)).normalize()
      const move = new THREE.Vector3()
      const speed = (this.keys.has('shift') ? 150 : 42) * dt
      if (this.keys.has('w') || this.keys.has('arrowup')) move.add(look)
      if (this.keys.has('s') || this.keys.has('arrowdown')) move.sub(look)
      if (this.keys.has('d') || this.keys.has('arrowright')) move.add(right)
      if (this.keys.has('a') || this.keys.has('arrowleft')) move.sub(right)
      if (this.keys.has('e')) move.y += 1
      if (this.keys.has('q')) move.y -= 1
      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(speed)
        this.pos.add(move)
      }
      this.target.copy(this.pos).add(look)
    }
    this.camera.position.copy(this.pos)
    this.camera.lookAt(this.target)
    this.camera.up.set(0, 1, 0)
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / Math.max(1, h)
    this.camera.updateProjectionMatrix()
  }

  private direction(): THREE.Vector3 {
    const cp = Math.cos(this.pitch)
    return new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp).normalize()
  }

  private captureAngles() {
    const dir = this.target.clone().sub(this.pos).normalize()
    this.pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1))
    this.yaw = Math.atan2(dir.x, dir.z)
  }

  private bind() {
    this.canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 && event.button !== 2) return
      this.drag = true
      this.lastX = event.clientX
      this.lastY = event.clientY
      this.canvas.setPointerCapture(event.pointerId)
    })
    this.canvas.addEventListener('pointerup', () => {
      this.drag = false
    })
    this.canvas.addEventListener('pointermove', (event) => {
      if (!this.drag) return
      const dx = event.clientX - this.lastX
      const dy = event.clientY - this.lastY
      this.lastX = event.clientX
      this.lastY = event.clientY
      if (this.fly) {
        this.yaw -= dx * 0.0045
        this.pitch -= dy * 0.0035
        this.pitch = THREE.MathUtils.clamp(this.pitch, -1.25, 1.25)
        return
      }
      this.goal = null
      const offset = this.pos.clone().sub(this.target)
      const sph = new THREE.Spherical().setFromVector3(offset)
      sph.theta -= dx * 0.005
      sph.phi -= dy * 0.0035
      sph.phi = THREE.MathUtils.clamp(sph.phi, 0.04, Math.PI - 0.04)
      offset.setFromSpherical(sph)
      this.pos.copy(this.target).add(offset)
    })
    this.canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault()
        this.goal = null
        const offset = this.pos.clone().sub(this.target)
        const next = THREE.MathUtils.clamp(offset.length() * Math.exp(event.deltaY * 0.00105), this.minDist, 1600)
        offset.setLength(next)
        this.pos.copy(this.target).add(offset)
      },
      { passive: false },
    )
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault())
    window.addEventListener('keydown', (event) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      this.keys.add(event.key.toLowerCase())
    })
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase())
    })
    window.addEventListener('blur', () => this.keys.clear())
  }
}
