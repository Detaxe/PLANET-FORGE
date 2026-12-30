import * as THREE from 'three'
import { RGBADepthPacking } from 'three'
import { PLANET_RADIUS } from '../types'
import type { Grade, MoonDef, PlanetParams, ShotId } from '../types'
import { SHADERS } from '../shaders'
import { TerrainLod } from './lod'
import { Rig } from './rig'
import { heightFor } from '../planet'
import type { HeightFn } from '../height'
import { sunDirection } from '../sun'
import { Simplex } from '../noise'

export type ShotFrame = {
  pos: THREE.Vector3
  target: THREE.Vector3
  time: number
  azimuth: number
  eclipse: number
}

type Quality = {
  seg: number
  maxDepth: number
  split: number
  budget: number
  shadow: number
  bloom: boolean
  samples: number
  pixelRatio: number
  moonDetail: number
  starDetail: number
  exportSize: [number, number]
}

const BATH_W = 192
const BATH_H = 96

function uniform<T>(value: T): THREE.IUniform<T> {
  return { value }
}

function detectQuality(gl: WebGLRenderingContext): Quality {
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''
  const software = /swiftshader|llvmpipe|softpipe|lavapipe/i.test(name)
  if (software) {
    return {
      seg: 28,
      maxDepth: 3,
      split: 3.3,
      budget: 2,
      shadow: 0,
      bloom: false,
      samples: 0,
      pixelRatio: 1,
      moonDetail: 3,
      starDetail: 0,
      exportSize: [1600, 900],
    }
  }
  return {
    seg: 32,
    maxDepth: 5,
    split: 4.4,
    budget: 2,
    shadow: 2048,
    bloom: true,
    samples: 4,
    pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
    moonDetail: 5,
    starDetail: 1,
    exportSize: [2560, 1440],
  }
}

export class Forge {
  readonly renderer: THREE.WebGLRenderer
  readonly quality: Quality
  readonly software: boolean
  readonly rig: Rig
  private scene = new THREE.Scene()
  private planetGroup = new THREE.Group()
  private moonGroup = new THREE.Group()
  private bodyGroup = new THREE.Group()
  private lod: TerrainLod | null = null
  private height: HeightFn = () => 0
  private planet: PlanetParams | null = null
  private grade: Grade | null = null
  private ocean: THREE.Mesh | null = null
  private clouds: THREE.Mesh | null = null
  private rings: THREE.Mesh | null = null
  private asteroids: THREE.InstancedMesh | null = null
  private eclipseProxy: THREE.Mesh
  private sky: THREE.Mesh
  private terrainMat: THREE.ShaderMaterial
  private oceanMat: THREE.ShaderMaterial
  private cloudMat: THREE.ShaderMaterial
  private skyMat: THREE.ShaderMaterial
  private ringMat: THREE.ShaderMaterial
  private gradeMat: THREE.ShaderMaterial
  private brightMat: THREE.ShaderMaterial
  private blurMat: THREE.ShaderMaterial
  private moonRecords: { mesh: THREE.Mesh; shell: THREE.Mesh; def: MoonDef }[] = []
  private clock = new THREE.Clock()
  private spin = 0
  private kick = 0
  private reduced: boolean
  private sceneRT: THREE.WebGLRenderTarget
  private bloomA: THREE.WebGLRenderTarget
  private bloomB: THREE.WebGLRenderTarget
  private shadowRT: THREE.WebGLRenderTarget | null = null
  private shadowCam: THREE.OrthographicCamera | null = null
  private shadowMatrix = new THREE.Matrix4()
  private depthMat: THREE.MeshDepthMaterial
  private passScene = new THREE.Scene()
  private passMesh: THREE.Mesh
  private passCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private sun = new THREE.Vector3(1, 0.4, 0.2).normalize()
  private sunLocal = new THREE.Vector3()
  private ringLocal = new THREE.Vector3(0, 1, 0)
  private ringWorld = new THREE.Vector3(0, 1, 0)
  private bathData = new Uint8Array(BATH_W * BATH_H * 4)
  private bathTex: THREE.DataTexture
  private bathY = 0
  private exportQueued = false
  private captureJob: { w: number; h: number; q: number; resolve: (url: string) => void } | null = null
  private viewW = 1
  private viewH = 1
  private u = {
    rp: uniform(PLANET_RADIUS),
    ra: uniform(PLANET_RADIUS + 3.6),
    hr: uniform(1.2),
    hm: uniform(0.45),
    betaR: uniform(new THREE.Vector3(0.09, 0.24, 0.55)),
    betaM: uniform(new THREE.Vector3(0.06, 0.07, 0.08)),
    mieG: uniform(0.74),
    sunDir: uniform(new THREE.Vector3(1, 0.4, 0.2)),
    atmo: uniform(1),
    sunLocal: uniform(new THREE.Vector3()),
    sunColor: uniform(new THREE.Vector3(1, 0.97, 0.92)),
    sunStrength: uniform(3.4),
    time: uniform(0),
    cloudR: uniform(PLANET_RADIUS + 2.6),
    cloudScale: uniform(3),
    cloudCoverage: uniform(0.5),
    hasRings: uniform(0),
    ringNormal: uniform(new THREE.Vector3(0, 1, 0)),
    ringInner: uniform(140),
    ringOuter: uniform(210),
    ringOpacity: uniform(0.8),
    moonPos: uniform(new THREE.Vector3()),
    moonRadius: uniform(10),
    hasMoon: uniform(0),
  }

  constructor(host: HTMLElement) {
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    })
    const gl = this.renderer.getContext()
    if (!gl) throw new Error('WebGL is unavailable in this browser.')
    this.quality = detectQuality(gl)
    this.software = this.quality.shadow === 0
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.setClearColor(0x000000, 1)
    this.renderer.setPixelRatio(this.quality.pixelRatio)
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    host.appendChild(this.renderer.domElement)
    this.rig = new Rig(this.renderer.domElement, this.reduced)

    this.bathTex = new THREE.DataTexture(this.bathData, BATH_W, BATH_H, THREE.RGBAFormat, THREE.UnsignedByteType)
    this.bathTex.colorSpace = THREE.NoColorSpace
    this.bathTex.wrapS = THREE.RepeatWrapping
    this.bathTex.wrapT = THREE.ClampToEdgeWrapping
    this.bathTex.magFilter = THREE.LinearFilter
    this.bathTex.minFilter = THREE.LinearFilter
    this.bathTex.needsUpdate = true

    const scatter = {
      uRp: this.u.rp,
      uRa: this.u.ra,
      uHr: this.u.hr,
      uHm: this.u.hm,
      uBetaR: this.u.betaR,
      uBetaM: this.u.betaM,
      uMieG: this.u.mieG,
      uSunDir: this.u.sunDir,
      uAtmoStrength: this.u.atmo,
    }
    const cover = {
      uCloudR: this.u.cloudR,
      uCloudScale: this.u.cloudScale,
      uCloudCoverage: this.u.cloudCoverage,
      uTime: this.u.time,
      uSunLocal: this.u.sunLocal,
      uHasRings: this.u.hasRings,
      uRingNormal: this.u.ringNormal,
      uRingInner: this.u.ringInner,
      uRingOuter: this.u.ringOuter,
      uRingOpacity: this.u.ringOpacity,
    }

    this.terrainMat = new THREE.ShaderMaterial({
      uniforms: {
        ...scatter,
        ...cover,
        uSunColor: this.u.sunColor,
        uSunStrength: this.u.sunStrength,
        uVeg: uniform(new THREE.Vector3(0.2, 0.3, 0.15)),
        uGrass: uniform(new THREE.Vector3(0.3, 0.35, 0.16)),
        uRock: uniform(new THREE.Vector3(0.4, 0.36, 0.3)),
        uSand: uniform(new THREE.Vector3(0.7, 0.6, 0.4)),
        uSnow: uniform(new THREE.Vector3(0.9, 0.92, 0.94)),
        uSoil: uniform(new THREE.Vector3(0.32, 0.24, 0.16)),
        uFloor: uniform(new THREE.Vector3(0.05, 0.08, 0.1)),
        uTempBias: uniform(0),
        uHumidBias: uniform(0),
        uLapse: uniform(0.16),
        uIceLat: uniform(0.8),
        uVolcanism: uniform(0),
        uToxic: uniform(0),
        uTwilight: uniform(0),
        uShadowMap: uniform(null),
        uShadowMatrix: uniform(new THREE.Matrix4()),
        uHasShadow: uniform(0),
        uShadowTexel: uniform(1 / 2048),
        uMoonPos: this.u.moonPos,
        uMoonRadius: this.u.moonRadius,
        uHasMoon: this.u.hasMoon,
      },
      vertexShader: SHADERS.terrainVert,
      fragmentShader: SHADERS.terrainFrag,
    })

    this.oceanMat = new THREE.ShaderMaterial({
      uniforms: {
        ...scatter,
        uTime: this.u.time,
        uRadius: uniform(PLANET_RADIUS),
        uBathy: uniform(this.bathTex),
        uHasBathy: uniform(0),
        uShallow: uniform(new THREE.Vector3(0.1, 0.45, 0.42)),
        uDeep: uniform(new THREE.Vector3(0.02, 0.08, 0.16)),
        uSand: uniform(new THREE.Vector3(0.7, 0.62, 0.45)),
        uSunColor: this.u.sunColor,
        uSunStrength: this.u.sunStrength,
      },
      vertexShader: SHADERS.oceanVert,
      fragmentShader: SHADERS.oceanFrag,
      transparent: true,
      depthWrite: false,
    })
    this.oceanMat.polygonOffset = true
    this.oceanMat.polygonOffsetFactor = 1
    this.oceanMat.polygonOffsetUnits = 1

    this.cloudMat = new THREE.ShaderMaterial({
      uniforms: {
        ...scatter,
        ...cover,
        uHorizon: uniform(new THREE.Vector3(0.55, 0.62, 0.72)),
      },
      vertexShader: SHADERS.cloudVert,
      fragmentShader: SHADERS.cloudFrag,
      transparent: true,
      depthWrite: false,
    })

    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: this.u.sunDir,
        uNebulaA: uniform(new THREE.Vector3(0.12, 0.08, 0.16)),
        uNebulaB: uniform(new THREE.Vector3(0.05, 0.08, 0.14)),
        uGalactic: uniform(new THREE.Vector3(0.2, 0.8, 0.1)),
        uNebula: uniform(1),
        uStars: uniform(1),
        uMoonPos: this.u.moonPos,
        uMoonRadius: this.u.moonRadius,
        uHasMoon: this.u.hasMoon,
        uStarDetail: uniform(this.quality.starDetail),
      },
      vertexShader: SHADERS.skyVert,
      fragmentShader: SHADERS.skyFrag,
      side: THREE.BackSide,
      depthWrite: false,
    })

    this.ringMat = new THREE.ShaderMaterial({
      uniforms: {
        ...scatter,
        uRingNormal: uniform(new THREE.Vector3(0, 1, 0)),
        uInner: uniform(140),
        uOuter: uniform(210),
        uTint: uniform(new THREE.Vector3(0.8, 0.72, 0.6)),
        uOpacity: uniform(0.8),
      },
      vertexShader: SHADERS.ringVert,
      fragmentShader: SHADERS.ringFrag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })

    this.gradeMat = new THREE.ShaderMaterial({
      uniforms: {
        ...scatter,
        tScene: uniform(null),
        tBloom: uniform(null),
        uInvProj: uniform(new THREE.Matrix4()),
        uCamWorld: uniform(new THREE.Matrix4()),
        uCamPos: uniform(new THREE.Vector3()),
        uExposure: uniform(1),
        uBloomStrength: uniform(this.quality.bloom ? 0.18 : 0),
      },
      vertexShader: SHADERS.screenVert,
      fragmentShader: SHADERS.gradeFrag,
      depthTest: false,
      depthWrite: false,
    })
    this.brightMat = new THREE.ShaderMaterial({
      uniforms: { tScene: uniform(null) },
      vertexShader: SHADERS.screenVert,
      fragmentShader: SHADERS.brightFrag,
      depthTest: false,
      depthWrite: false,
    })
    this.blurMat = new THREE.ShaderMaterial({
      uniforms: { tScene: uniform(null), uDir: uniform(new THREE.Vector2()) },
      vertexShader: SHADERS.screenVert,
      fragmentShader: SHADERS.blurFrag,
      depthTest: false,
      depthWrite: false,
    })

    const screenGeo = new THREE.BufferGeometry()
    screenGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    screenGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))
    this.passMesh = new THREE.Mesh(screenGeo, this.gradeMat)
    this.passMesh.frustumCulled = false
    this.passScene.add(this.passMesh)

    this.depthMat = new THREE.MeshDepthMaterial({ depthPacking: RGBADepthPacking })
    this.depthMat.polygonOffset = true
    this.depthMat.polygonOffsetFactor = 2
    this.depthMat.polygonOffsetUnits = 2

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(6400, 32, 24), this.skyMat)
    this.sky.frustumCulled = false
    this.sky.renderOrder = -10
    this.scene.add(this.sky)

    this.eclipseProxy = new THREE.Mesh(
      new THREE.SphereGeometry(12, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0x0c0c10 }),
    )
    this.eclipseProxy.visible = false
    this.scene.add(this.eclipseProxy)

    this.planetGroup.rotation.order = 'YXZ'
    this.scene.add(this.planetGroup)
    this.scene.add(this.moonGroup)
    this.scene.add(this.bodyGroup)

    this.ocean = new THREE.Mesh(new THREE.SphereGeometry(PLANET_RADIUS, 96, 64), this.oceanMat)
    this.ocean.renderOrder = 2
    this.planetGroup.add(this.ocean)
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(PLANET_RADIUS + 2.6, 64, 48), this.cloudMat)
    this.clouds.renderOrder = 4
    this.planetGroup.add(this.clouds)

    this.sceneRT = this.makeColorTarget(2, 2, this.quality.samples)
    this.bloomA = this.makeColorTarget(2, 2, 0)
    this.bloomB = this.makeColorTarget(2, 2, 0)
    if (this.quality.shadow > 0) {
      const size = this.quality.shadow
      this.shadowRT = new THREE.WebGLRenderTarget(size, size, {
        type: THREE.UnsignedByteType,
        format: THREE.RGBAFormat,
        depthBuffer: true,
      })
      this.shadowRT.texture.colorSpace = THREE.NoColorSpace
      this.shadowRT.texture.minFilter = THREE.NearestFilter
      this.shadowRT.texture.magFilter = THREE.NearestFilter
      this.shadowRT.texture.generateMipmaps = false
      const r = PLANET_RADIUS + 16
      this.shadowCam = new THREE.OrthographicCamera(-r, r, r, -r, 1, 280)
      this.terrainMat.uniforms.uShadowMap.value = this.shadowRT.texture
      this.terrainMat.uniforms.uHasShadow.value = 1
      this.terrainMat.uniforms.uShadowTexel.value = 1 / size
    } else {
      const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
      blank.needsUpdate = true
      this.terrainMat.uniforms.uShadowMap.value = blank
    }

    this.resize(host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight)
    this.renderer.setAnimationLoop(() => this.frame())
  }

  get busy(): boolean {
    return this.lod?.busy ?? false
  }

  get currentName(): string {
    return this.planet?.name ?? 'world'
  }

  resize(width: number, height: number) {
    const w = Math.max(1, Math.floor(width))
    const h = Math.max(1, Math.floor(height))
    this.viewW = w
    this.viewH = h
    this.renderer.setSize(w, h, false)
    this.rig.resize(w, h)
    const pr = this.renderer.getPixelRatio()
    this.resizeTargets(Math.floor(w * pr), Math.floor(h * pr))
  }

  setGrade(grade: Grade) {
    this.grade = grade
  }

  kickExposure() {
    if (!this.reduced) this.kick = 0.001
  }

  setPlanet(planet: PlanetParams) {
    this.planet = planet
    this.height = heightFor(planet)
    this.spin = 0
    if (this.lod) {
      this.lod.dispose()
      this.lod.group.removeFromParent()
    }
    this.lod = new TerrainLod(this.height, this.terrainMat, {
      radius: PLANET_RADIUS,
      seg: this.quality.seg,
      maxDepth: this.quality.maxDepth,
      split: this.quality.split,
      skirt: 6.5,
      budget: this.quality.budget,
    })
    this.planetGroup.add(this.lod.group)
    this.syncSurface(planet)
    this.syncMoons(planet)
    this.syncBodies(planet)
    this.syncAsteroids(planet)
    this.syncRings(planet)
    this.fillBathymetry()
    this.planetGroup.rotation.y = 0
    this.planetGroup.rotation.z = planet.obliquity
    this.planetGroup.updateMatrixWorld()
  }

  frameShot(id: ShotId): ShotFrame {
    const time =
      id === 'sunrise' ? 0.27 : id === 'sunset' ? 0.73 : id === 'wide' || id === 'eclipse' || id === 'polar' ? 0.46 : 0.36
    let azimuth = id === 'close' ? 0.95 : id === 'coast' ? 1.15 : id === 'range' ? 0.75 : 0.55
    const eclipse = id === 'eclipse' ? 1 : 0
    const q = this.planetGroup.quaternion
    let pos = new THREE.Vector3(72, 124, 274)
    let target = new THREE.Vector3(0, 4, 0)
    if (!this.planet) return { pos, target, time, azimuth, eclipse }

    if (id === 'wide' || id === 'eclipse') {
      const sun = new THREE.Vector3(...sunDirection(time, azimuth))
      const side = new THREE.Vector3().crossVectors(sun, new THREE.Vector3(0, 1, 0))
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0)
      side.normalize()
      const dist = id === 'eclipse' ? 500 : 560
      pos = sun.multiplyScalar(dist).addScaledVector(side, id === 'eclipse' ? 40 : 110)
      pos.y += 36
      target.set(0, 0, 0)
    } else if (id === 'polar') {
      const pole = new THREE.Vector3(0, 1, 0).applyQuaternion(q).normalize()
      const sun = new THREE.Vector3(...sunDirection(time, azimuth))
      pos = pole.multiplyScalar(500).addScaledVector(sun, 70)
      target.set(0, 0, 0)
    } else if (id === 'sunrise' || id === 'sunset') {
      const sun = new THREE.Vector3(...sunDirection(time, azimuth)).normalize()
      const stand = this.terminatorLand(sun, q)
      const surface = stand.dir.clone().multiplyScalar(PLANET_RADIUS + stand.ground)
      const toSun = sun.clone().addScaledVector(stand.dir, -sun.dot(stand.dir)).normalize()
      pos = surface.clone().addScaledVector(stand.dir, 42).addScaledVector(toSun, -36)
      target = surface.clone().addScaledVector(toSun, 64).addScaledVector(stand.dir, 6)
    } else {
      const feature = id === 'coast' || id === 'horizon' ? this.planet.features.coast : this.planet.features.range
      const world = this.worldDir(feature)
      azimuth = Math.atan2(world.x, world.z)
      const altitude = id === 'horizon' ? 28 : id === 'close' ? 34 : id === 'coast' ? 32 : 40
      const ahead = id === 'horizon' ? 64 : id === 'close' ? 46 : 42
      const placed = this.place(world, altitude, ahead, id === 'horizon' ? 8 : 4)
      pos = placed.pos
      target = placed.target
    }
    return { pos, target, time, azimuth, eclipse }
  }

  capture(w = 960, h = 540, q = 0.82): Promise<string> {
    return new Promise((resolve) => {
      this.captureJob = { w, h, q, resolve }
    })
  }

  exportStill() {
    this.exportQueued = true
  }

  private terminatorLand(sun: THREE.Vector3, q: THREE.Quaternion) {
    const side = new THREE.Vector3().crossVectors(sun, new THREE.Vector3(0, 1, 0))
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0)
    side.normalize()
    let best = side.clone()
    let bestGround = -1e9
    for (const sign of [-1, 1]) {
      const dir = side.clone().multiplyScalar(sign * 0.78).addScaledVector(sun, 0.46).normalize()
      const local = dir.clone().applyQuaternion(q.clone().invert())
      const ground = this.height(local.x, local.y, local.z)
      if (ground > bestGround) {
        bestGround = ground
        best = dir
      }
    }
    return { dir: best, ground: Math.max(0, bestGround) }
  }

  private place(worldRadial: THREE.Vector3, altitude: number, lookAhead: number, drop: number) {
    const radial = worldRadial.clone().normalize()
    const local = radial.clone().applyQuaternion(this.planetGroup.quaternion.clone().invert())
    const h = this.height(local.x, local.y, local.z)
    const up = Math.abs(radial.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
    const tangent = new THREE.Vector3().crossVectors(radial, up).normalize()
    const surface = radial.clone().multiplyScalar(PLANET_RADIUS + Math.max(h, 0))
    const pos = surface.clone().addScaledVector(radial, altitude).addScaledVector(tangent, 1.5)
    const target = surface.clone().addScaledVector(tangent, lookAhead).addScaledVector(radial, -drop)
    return { pos, target }
  }

  private worldDir(local: [number, number, number]) {
    return new THREE.Vector3(local[0], local[1], local[2]).applyQuaternion(this.planetGroup.quaternion).normalize()
  }

  private syncSurface(planet: PlanetParams) {
    const t = planet.tints
    const set = (name: string, rgb: [number, number, number]) => {
      ;(this.terrainMat.uniforms[name].value as THREE.Vector3).set(rgb[0], rgb[1], rgb[2])
    }
    set('uVeg', t.veg)
    set('uGrass', t.grass)
    set('uRock', t.rock)
    set('uSand', t.sand)
    set('uSnow', t.snow)
    set('uSoil', t.soil)
    set('uFloor', t.floor)
    ;(this.oceanMat.uniforms.uShallow.value as THREE.Vector3).set(t.shallow[0], t.shallow[1], t.shallow[2])
    ;(this.oceanMat.uniforms.uDeep.value as THREE.Vector3).set(t.deep[0], t.deep[1], t.deep[2])
    ;(this.oceanMat.uniforms.uSand.value as THREE.Vector3).set(t.sand[0], t.sand[1], t.sand[2])
    this.terrainMat.uniforms.uLapse.value = planet.lapse
    this.terrainMat.uniforms.uIceLat.value = planet.iceLat
    this.terrainMat.uniforms.uVolcanism.value = planet.volcanism
    this.terrainMat.uniforms.uToxic.value = planet.toxic
    this.terrainMat.uniforms.uTwilight.value = planet.twilight
    ;(this.skyMat.uniforms.uNebulaA.value as THREE.Vector3).set(planet.nebulaA[0], planet.nebulaA[1], planet.nebulaA[2])
    ;(this.skyMat.uniforms.uNebulaB.value as THREE.Vector3).set(planet.nebulaB[0], planet.nebulaB[1], planet.nebulaB[2])
    ;(this.skyMat.uniforms.uGalactic.value as THREE.Vector3).set(planet.galactic[0], planet.galactic[1], planet.galactic[2])
    const cloudR = PLANET_RADIUS + planet.clouds.altitude
    this.clouds?.geometry.dispose()
    this.clouds?.removeFromParent()
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(cloudR, 64, 48), this.cloudMat)
    this.clouds.renderOrder = 4
    this.planetGroup.add(this.clouds)
  }

  private syncMoons(planet: PlanetParams) {
    for (const record of this.moonRecords) {
      record.mesh.geometry.dispose()
      ;(record.mesh.material as THREE.Material).dispose()
      record.shell.geometry.dispose()
      ;(record.shell.material as THREE.Material).dispose()
    }
    this.moonGroup.clear()
    this.moonRecords = []
    const scatter = {
      uRp: this.u.rp,
      uRa: this.u.ra,
      uHr: this.u.hr,
      uHm: this.u.hm,
      uBetaR: this.u.betaR,
      uBetaM: this.u.betaM,
      uMieG: this.u.mieG,
      uSunDir: this.u.sunDir,
      uAtmoStrength: this.u.atmo,
    }
    for (const def of planet.moons) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          ...scatter,
          uRadius: uniform(def.radius),
          uAmp: uniform(Math.max(0.45, def.radius * 0.075)),
          uSeed: uniform(def.seed),
          uIce: uniform(def.ice),
          uSunColor: this.u.sunColor,
          uSunStrength: this.u.sunStrength,
        },
        vertexShader: SHADERS.moonVert,
        fragmentShader: SHADERS.moonFrag,
      })
      const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(def.radius, this.quality.moonDetail), mat)
      const shellMat = new THREE.ShaderMaterial({
        uniforms: { uRim: uniform(new THREE.Vector3(0.45, 0.58, 0.75)) },
        vertexShader: SHADERS.shellVert,
        fragmentShader: SHADERS.shellFrag,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
      })
      const shell = new THREE.Mesh(new THREE.SphereGeometry(def.radius * 1.06, 28, 20), shellMat)
      shell.renderOrder = 6
      mesh.add(shell)
      this.moonGroup.add(mesh)
      this.moonRecords.push({ mesh, shell, def })
    }
  }

  private syncBodies(planet: PlanetParams) {
    for (const child of this.bodyGroup.children) {
      const mesh = child as THREE.Mesh
      mesh.geometry.dispose()
      const material = mesh.material
      if (!Array.isArray(material)) material.dispose()
    }
    this.bodyGroup.clear()
    for (const body of planet.bodies) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uSunDir: this.u.sunDir,
          uColor: uniform(new THREE.Vector3(body.color[0], body.color[1], body.color[2])),
          uRim: uniform(new THREE.Vector3(body.rim[0], body.rim[1], body.rim[2])),
          uRimPower: uniform(2.4),
          uSunColor: this.u.sunColor,
        },
        vertexShader: SHADERS.bodyVert,
        fragmentShader: SHADERS.bodyFrag,
      })
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(body.radius, 32, 24), mat)
      const dir = new THREE.Vector3(body.at[0], body.at[1], body.at[2]).normalize()
      mesh.position.copy(dir.multiplyScalar(body.distance))
      this.bodyGroup.add(mesh)
    }
  }

  private syncAsteroids(planet: PlanetParams) {
    if (this.asteroids) {
      this.asteroids.geometry.dispose()
      ;(this.asteroids.material as THREE.Material).dispose()
      this.asteroids.removeFromParent()
      this.asteroids = null
    }
    if (planet.asteroids <= 0) return
    const geo = new THREE.IcosahedronGeometry(1, 1)
    const noise = new Simplex(planet.seedHash ^ 0x51)
    const attr = geo.attributes.position
    for (let i = 0; i < attr.count; i++) {
      const dir = new THREE.Vector3(attr.getX(i), attr.getY(i), attr.getZ(i)).normalize()
      const h = 0.72 + noise.noise(dir.x * 2.2, dir.y * 2.2, dir.z * 2.2) * 0.28
      attr.setXYZ(i, dir.x * h, dir.y * h, dir.z * h)
    }
    geo.computeVertexNormals()
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: this.u.sunDir,
        uColor: uniform(new THREE.Vector3(0.34, 0.3, 0.26)),
        uRim: uniform(new THREE.Vector3(0, 0, 0)),
        uRimPower: uniform(3),
        uSunColor: this.u.sunColor,
      },
      vertexShader: SHADERS.bodyVert,
      fragmentShader: SHADERS.bodyFrag,
    })
    const mesh = new THREE.InstancedMesh(geo, mat, planet.asteroids)
    const dummy = new THREE.Object3D()
    const rng = mulberry(planet.seedHash ^ 0xabc)
    for (let i = 0; i < planet.asteroids; i++) {
      const a = rng() * Math.PI * 2
      const r = 390 + rng() * 90
      dummy.position.set(Math.cos(a) * r, (rng() - 0.5) * 22, Math.sin(a) * r)
      dummy.rotation.set(rng() * 6, rng() * 6, rng() * 6)
      const s = 0.35 + rng() * 1.5
      dummy.scale.set(s, s * (0.55 + rng() * 0.7), s)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    this.asteroids = mesh
    this.scene.add(mesh)
  }

  private syncRings(planet: PlanetParams) {
    if (this.rings) {
      this.rings.geometry.dispose()
      this.rings.removeFromParent()
      this.rings = null
    }
    const ring = planet.rings
    this.u.hasRings.value = ring ? 1 : 0
    if (!ring) return
    this.ringLocal.set(ring.normal[0], ring.normal[1], ring.normal[2]).normalize()
    this.u.ringInner.value = ring.inner
    this.u.ringOuter.value = ring.outer
    this.u.ringOpacity.value = ring.opacity
    this.ringMat.uniforms.uInner.value = ring.inner
    this.ringMat.uniforms.uOuter.value = ring.outer
    this.ringMat.uniforms.uOpacity.value = ring.opacity
    ;(this.ringMat.uniforms.uTint.value as THREE.Vector3).set(ring.tint[0], ring.tint[1], ring.tint[2])
    const mesh = new THREE.Mesh(new THREE.RingGeometry(ring.inner, ring.outer, 160, 8), this.ringMat)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.ringLocal)
    mesh.renderOrder = 3
    this.rings = mesh
    this.planetGroup.add(mesh)
  }

  private frame() {
    const dt = Math.min(0.25, this.clock.getDelta())
    if (this.exportQueued && this.planet) {
      this.exportQueued = false
      const [ew, eh] = this.quality.exportSize
      const prevW = this.viewW
      const prevH = this.viewH
      this.renderer.setPixelRatio(1)
      this.resize(ew, eh)
      this.draw(dt, false)
      const url = this.renderer.domElement.toDataURL('image/png')
      this.renderer.setPixelRatio(this.quality.pixelRatio)
      this.resize(prevW, prevH)
      this.download(url)
    }
    this.draw(dt, true)
    if (this.captureJob) {
      const job = this.captureJob
      this.captureJob = null
      const canvas = document.createElement('canvas')
      canvas.width = job.w
      canvas.height = job.h
      const ctx = canvas.getContext('2d')
      if (ctx) ctx.drawImage(this.renderer.domElement, 0, 0, job.w, job.h)
      job.resolve(canvas.toDataURL('image/jpeg', job.q))
    }
  }

  private draw(dt: number, advance: boolean) {
    const grade = this.grade
    const planet = this.planet
    if (advance) this.u.time.value += dt
    if (this.kick > 0) {
      this.kick += dt
      if (this.kick > 0.85) this.kick = 0
    }
    if (planet && grade) {
      if (grade.spin && advance) this.spin += dt * 0.045
      this.planetGroup.rotation.y = this.spin
      this.planetGroup.rotation.z = planet.obliquity
      this.planetGroup.updateMatrixWorld()
      const sun = sunDirection(grade.time, grade.azimuth)
      this.sun.set(sun[0], sun[1], sun[2]).normalize()
      this.u.sunDir.value.copy(this.sun)
      this.sunLocal.copy(this.sun).applyQuaternion(this.planetGroup.quaternion.clone().invert())
      this.u.sunLocal.value.copy(this.sunLocal)
      const low = THREE.MathUtils.clamp((0.42 - this.sun.y) / 0.55, 0, 1)
      ;(this.u.sunColor.value as THREE.Vector3).set(
        1,
        THREE.MathUtils.lerp(0.97, 0.62, low),
        THREE.MathUtils.lerp(0.92, 0.34, low),
      )
      const air = grade.air
      this.u.betaR.value.set(planet.atmo.betaR[0] * air, planet.atmo.betaR[1] * air, planet.atmo.betaR[2] * air)
      this.u.betaM.value.set(planet.atmo.betaM[0] * air, planet.atmo.betaM[1] * air, planet.atmo.betaM[2] * air)
      this.u.hr.value = planet.atmo.hr
      this.u.hm.value = planet.atmo.hm
      const shell = Math.max(planet.atmo.thickness, 7.2) * (0.82 + 0.18 * air)
      this.u.ra.value = PLANET_RADIUS + shell
      this.u.atmo.value = planet.atmo.strength
      this.u.cloudCoverage.value = THREE.MathUtils.clamp(planet.clouds.coverage * grade.clouds, 0.02, 0.94)
      this.u.cloudScale.value = planet.clouds.scale
      this.u.cloudR.value = PLANET_RADIUS + planet.clouds.altitude
      this.terrainMat.uniforms.uTempBias.value = planet.tempBias + grade.heat
      this.terrainMat.uniforms.uHumidBias.value = planet.humidBias + grade.moisture
      this.skyMat.uniforms.uNebula.value = grade.nebula
      this.skyMat.uniforms.uStars.value = grade.stars
      const kickMul = this.kick > 0 ? 0.76 + 0.24 * (this.kick / 0.85) : 1
      this.gradeMat.uniforms.uExposure.value = grade.exposure * kickMul
      this.updateMoons(grade.eclipse, advance ? dt : 0)
      if (this.rings) {
        this.ringWorld.copy(this.ringLocal).applyQuaternion(this.planetGroup.quaternion)
        this.u.ringNormal.value.copy(this.ringLocal)
        ;(this.ringMat.uniforms.uRingNormal.value as THREE.Vector3).copy(this.ringWorld)
      }
      const horizon = this.sun.y
      const warm = THREE.MathUtils.clamp((0.25 - horizon) / 0.45, 0, 1)
      ;(this.cloudMat.uniforms.uHorizon.value as THREE.Vector3).set(
        THREE.MathUtils.lerp(0.62, 0.95, warm),
        THREE.MathUtils.lerp(0.7, 0.48, warm),
        THREE.MathUtils.lerp(0.82, 0.28, warm),
      )
      if (this.clouds) {
        const inside = this.rig.camera.position.length() < this.u.cloudR.value + 0.5
        this.cloudMat.side = inside ? THREE.BackSide : THREE.FrontSide
      }
    }

    this.rig.minDist = 2.4
    this.rig.update(advance ? dt : 0)
    this.rig.camera.position.copy(this.rig.pos)
    const localCam = this.rig.camera.position.clone()
    this.planetGroup.worldToLocal(localCam)
    const ground = this.nearbyHeight(localCam)
    this.keepOutside(ground)
    this.rig.camera.position.copy(this.rig.pos)
    this.rig.camera.lookAt(this.rig.target)
    localCam.copy(this.rig.camera.position)
    this.planetGroup.worldToLocal(localCam)
    this.lod?.update(localCam)
    const dist = this.rig.camera.position.length()
    const clearance = dist - PLANET_RADIUS
    this.rig.camera.near = clearance > 50 ? Math.min(42, clearance * 0.2) : 0.08
    this.rig.camera.updateProjectionMatrix()

    if (this.shadowRT && this.shadowCam) this.renderShadow()

    this.renderer.setRenderTarget(this.sceneRT)
    this.renderer.clear()
    this.renderer.render(this.scene, this.rig.camera)

    let bloomTex: THREE.Texture = this.sceneRT.texture
    if (this.quality.bloom) {
      this.passMesh.material = this.brightMat
      this.brightMat.uniforms.tScene.value = this.sceneRT.texture
      this.renderer.setRenderTarget(this.bloomA)
      this.renderer.clear()
      this.renderer.render(this.passScene, this.passCam)
      const bw = this.bloomA.width
      const bh = this.bloomA.height
      this.blurMat.uniforms.uDir.value.set(1.6 / bw, 0)
      this.blurMat.uniforms.tScene.value = this.bloomA.texture
      this.passMesh.material = this.blurMat
      this.renderer.setRenderTarget(this.bloomB)
      this.renderer.render(this.passScene, this.passCam)
      this.blurMat.uniforms.uDir.value.set(0, 1.6 / bh)
      this.blurMat.uniforms.tScene.value = this.bloomB.texture
      this.renderer.setRenderTarget(this.bloomA)
      this.renderer.render(this.passScene, this.passCam)
      bloomTex = this.bloomA.texture
    }

    this.gradeMat.uniforms.tScene.value = this.sceneRT.texture
    this.gradeMat.uniforms.tBloom.value = bloomTex
    this.gradeMat.uniforms.uInvProj.value.copy(this.rig.camera.projectionMatrixInverse)
    this.gradeMat.uniforms.uCamWorld.value.copy(this.rig.camera.matrixWorld)
    ;(this.gradeMat.uniforms.uCamPos.value as THREE.Vector3).copy(this.rig.camera.position)
    this.passMesh.material = this.gradeMat
    this.renderer.setRenderTarget(null)
    this.renderer.render(this.passScene, this.passCam)
  }

  private nearbyHeight(localCam: THREE.Vector3) {
    const len = localCam.length() || 1
    const dir = localCam.clone().multiplyScalar(1 / len)
    let h = this.height(dir.x, dir.y, dir.z)
    const up = Math.abs(dir.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
    const t = new THREE.Vector3().crossVectors(dir, up).normalize()
    const b = new THREE.Vector3().crossVectors(dir, t)
    for (const axis of [t, b]) {
      for (const sign of [-1, 1]) {
        const p = dir.clone().addScaledVector(axis, 0.05 * sign).normalize()
        h = Math.max(h, this.height(p.x, p.y, p.z))
      }
    }
    return h
  }

  private keepOutside(ground: number) {
    const cam = this.rig.pos
    if (cam.lengthSq() < 1) cam.set(0, PLANET_RADIUS + 40, 0)
    const radial = cam.clone().normalize()
    const limit = Math.max(PLANET_RADIUS + 1.4, PLANET_RADIUS + ground + 3.2)
    if (cam.length() < limit) cam.copy(radial.multiplyScalar(limit))
  }

  private updateMoons(eclipse: number, _dt: number) {
    const t = this.u.time.value
    let eclipseMesh: THREE.Object3D | null = null
    for (const record of this.moonRecords) {
      const def = record.def
      const angle = def.phase + t * def.speed
      record.mesh.position.set(Math.cos(angle) * def.distance, Math.sin(def.tilt) * 12, Math.sin(angle) * def.distance)
      eclipseMesh = record.mesh
    }
    this.eclipseProxy.visible = false
    if (eclipse > 0) {
      const carrier = eclipseMesh ?? this.eclipseProxy
      const distance = eclipseMesh ? this.moonRecords[0].def.distance : 190
      const radius = eclipseMesh ? this.moonRecords[0].def.radius : 12
      const aligned = this.sun.clone().multiplyScalar(distance)
      carrier.position.lerp(aligned, eclipse)
      carrier.visible = true
      this.u.moonPos.value.copy(carrier.position)
      this.u.moonRadius.value = radius
      this.u.hasMoon.value = 1
      return
    }
    if (this.moonRecords[0]) {
      this.u.moonPos.value.copy(this.moonRecords[0].mesh.position)
      this.u.moonRadius.value = this.moonRecords[0].def.radius
      this.u.hasMoon.value = 1
    } else {
      this.u.hasMoon.value = 0
    }
  }

  private renderShadow() {
    if (!this.shadowRT || !this.shadowCam) return
    const dist = PLANET_RADIUS + 36
    this.shadowCam.position.copy(this.sun).multiplyScalar(dist)
    this.shadowCam.lookAt(0, 0, 0)
    this.shadowCam.updateMatrixWorld()
    const hidden = [this.sky, this.ocean, this.clouds, this.rings, this.asteroids, this.moonGroup, this.bodyGroup, this.eclipseProxy]
    const was = hidden.map((obj) => obj?.visible ?? false)
    for (const obj of hidden) if (obj) obj.visible = false
    const previous = this.scene.overrideMaterial
    this.scene.overrideMaterial = this.depthMat
    this.renderer.setRenderTarget(this.shadowRT)
    this.renderer.clear()
    this.renderer.render(this.scene, this.shadowCam)
    this.scene.overrideMaterial = previous
    hidden.forEach((obj, i) => {
      if (obj) obj.visible = was[i]
    })
    const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
    this.shadowMatrix.copy(bias).multiply(this.shadowCam.projectionMatrix).multiply(this.shadowCam.matrixWorldInverse)
    ;(this.terrainMat.uniforms.uShadowMatrix.value as THREE.Matrix4).copy(this.shadowMatrix)
  }

  private fillBathymetry() {
    if (!this.planet) return
    this.bathY = 0
    const end = BATH_H
    for (let y = 0; y < end; y++) {
      const lat = (0.5 - (y + 0.5) / BATH_H) * Math.PI
      const cl = Math.cos(lat)
      const sl = Math.sin(lat)
      for (let x = 0; x < BATH_W; x++) {
        const lon = ((x + 0.5) / BATH_W) * Math.PI * 2 - Math.PI
        const h = this.height(cl * Math.cos(lon), sl, cl * Math.sin(lon))
        const enc = Math.round(THREE.MathUtils.clamp((h + 8) / 22, 0, 1) * 255)
        const i = (y * BATH_W + x) * 4
        this.bathData[i] = enc
        this.bathData[i + 1] = enc
        this.bathData[i + 2] = enc
        this.bathData[i + 3] = 255
      }
    }
    this.bathY = end
    this.bathTex.needsUpdate = true
    if (this.bathY >= BATH_H) this.oceanMat.uniforms.uHasBathy.value = 1
  }

  private makeColorTarget(w: number, h: number, samples: number) {
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      samples,
      depthBuffer: true,
    })
    rt.texture.colorSpace = THREE.LinearSRGBColorSpace
    return rt
  }

  private resizeTargets(w: number, h: number) {
    this.sceneRT.setSize(w, h)
    const bw = Math.max(2, Math.floor(w / 4))
    const bh = Math.max(2, Math.floor(h / 4))
    this.bloomA.setSize(bw, bh)
    this.bloomB.setSize(bh > 0 ? bw : 2, bh)
  }

  private download(url: string) {
    const a = document.createElement('a')
    a.href = url
    a.download = `planet-forge-${this.currentName.toLowerCase()}.png`
    a.click()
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
