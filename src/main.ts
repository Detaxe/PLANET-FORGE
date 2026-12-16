import '@fontsource/schibsted-grotesk/400.css'
import '@fontsource/schibsted-grotesk/500.css'
import '@fontsource/schibsted-grotesk/600.css'
import '@fontsource/schibsted-grotesk/700.css'
import { Forge } from './render/forge'
import { createPlanet } from './planet'
import { randomSeed } from './rng'
import { timeLabel } from './sun'
import { worldSummary } from './names'
import {
  ARCHETYPE_LABEL,
  ARCHETYPES,
  DEFAULT_GRADE,
  DEFAULT_REBUILD,
  SHOTS,
  type ArchetypeId,
  type Grade,
  type PlanetParams,
  type RebuildOverrides,
  type SavedWorld,
  type ShotId,
} from './types'

const UNUSUAL: ArchetypeId[] = ['twilight', 'toxic', 'volcanic', 'archipelago', 'cratered', 'ice']
const STORE = 'planet-engine.keeps'

const viewport = document.querySelector<HTMLElement>('#viewport')!
const fail = document.querySelector<HTMLElement>('#fail')!
const nameEl = document.querySelector<HTMLElement>('#name')!
const summaryEl = document.querySelector<HTMLElement>('#summary')!
const statusEl = document.querySelector<HTMLElement>('#status')!
const seedInput = document.querySelector<HTMLInputElement>('#seed')!
const shotsNav = document.querySelector<HTMLElement>('#shots')!
const typesEl = document.querySelector<HTMLElement>('#types')!
const keptEl = document.querySelector<HTMLElement>('#kept')!
const refinePanel = document.querySelector<HTMLElement>('#refine-panel')!
const sideScrim = document.querySelector<HTMLElement>('#side-scrim')!
const compare = document.querySelector<HTMLElement>('#compare')!
const compareImage = document.querySelector<HTMLImageElement>('#compare-image')!
const wipe = document.querySelector<HTMLInputElement>('#wipe')!
const note = document.querySelector<HTMLElement>('#renderer-note')!

const generateBtn = document.querySelector<HTMLButtonElement>('#generate')!
const varyBtn = document.querySelector<HTMLButtonElement>('#vary')!
const unusualBtn = document.querySelector<HTMLButtonElement>('#unusual')!
const keepBtn = document.querySelector<HTMLButtonElement>('#keep')!
const holdBtn = document.querySelector<HTMLButtonElement>('#hold')!
const exportBtn = document.querySelector<HTMLButtonElement>('#export')!
const refineBtn = document.querySelector<HTMLButtonElement>('#refine')!
const flyBtn = document.querySelector<HTMLButtonElement>('#fly')!
const recallBtn = document.querySelector<HTMLButtonElement>('#recall')!
const releaseBtn = document.querySelector<HTMLButtonElement>('#release')!

let forge: Forge | undefined
try {
  forge = new Forge(viewport)
} catch {
  fail.hidden = false
}

if (forge) {
const engine = forge
if (engine.software) note.hidden = false

let seed = 'kestrel'
let archetype: ArchetypeId = 'garden'
let rebuild: RebuildOverrides = { ...DEFAULT_REBUILD }
let grade: Grade = { ...DEFAULT_GRADE }
let planet: PlanetParams | null = null
let activeShot: ShotId | null = 'wide'
let keeps: SavedWorld[] = loadKeeps()
let held: { seed: string; archetype: ArchetypeId; rebuild: RebuildOverrides; grade: Grade } | null = null
let rebuildTimer = 0

const shotButtons = new Map<ShotId, HTMLButtonElement>()
const typeButtons = new Map<ArchetypeId, HTMLButtonElement>()

for (const shot of SHOTS) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = shot.label
  button.addEventListener('click', () => applyShot(shot.id))
  shotsNav.appendChild(button)
  shotButtons.set(shot.id, button)
}

for (const id of ARCHETYPES) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = ARCHETYPE_LABEL[id]
  button.addEventListener('click', () => {
    archetype = id
    commit(null)
  })
  typesEl.appendChild(button)
  typeButtons.set(id, button)
}

seedInput.value = seed
wireRefine()
renderKeeps()
commit('wide')

new ResizeObserver(() => {
  engine.resize(viewport.clientWidth, viewport.clientHeight)
}).observe(viewport)

generateBtn.addEventListener('click', () => {
  seed = randomSeed()
  archetype = ARCHETYPES[Math.floor(Math.random() * ARCHETYPES.length)]
  rebuild = { ...DEFAULT_REBUILD }
  grade = { ...DEFAULT_GRADE }
  commit('wide')
  engine.kickExposure()
})

varyBtn.addEventListener('click', () => {
  seed = randomSeed()
  commit('wide')
})

unusualBtn.addEventListener('click', () => {
  seed = randomSeed()
  archetype = UNUSUAL[Math.floor(Math.random() * UNUSUAL.length)]
  rebuild = { ...DEFAULT_REBUILD }
  grade = { ...DEFAULT_GRADE }
  commit('wide')
  engine.kickExposure()
})

keepBtn.addEventListener('click', () => {
  void keepWorld()
})

holdBtn.addEventListener('click', () => {
  void holdFrame()
})

exportBtn.addEventListener('click', () => engine.exportStill())

refineBtn.addEventListener('click', () => setRefine(!refinePanel.hidden))

flyBtn.addEventListener('click', () => {
  const next = !engine.rig.fly
  engine.rig.setFly(next)
  flyBtn.setAttribute('aria-pressed', String(next))
  if (next) clearShot()
})

recallBtn.addEventListener('click', () => {
  if (!held) return
  seed = held.seed
  archetype = held.archetype
  rebuild = { ...held.rebuild }
  grade = { ...held.grade }
  commit(null)
})

releaseBtn.addEventListener('click', () => releaseHold())

document.querySelector<HTMLFormElement>('#seed-form')!.addEventListener('submit', (event) => {
  event.preventDefault()
  const next = seedInput.value.trim().slice(0, 64)
  seed = next || randomSeed()
  seedInput.value = seed
  commit(null)
})

wipe.addEventListener('input', () => {
  compare.style.setProperty('--reveal', `${wipe.value}%`)
})

window.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) {
    if (event.key === 'Escape') (event.target as HTMLElement).blur()
    return
  }
  if (event.key === 'Escape' && !refinePanel.hidden) {
    setRefine(false)
    return
  }
  const key = event.key.toLowerCase()
  if (key === 'g') generateBtn.click()
  else if (key === 'v') varyBtn.click()
  else if (key === 'u') unusualBtn.click()
  else if (key === 'k') keepBtn.click()
  else if (key === 'f') flyBtn.click()
  else if (key === '[') nudgeTime(-0.02)
  else if (key === ']') nudgeTime(0.02)
  else if (key >= '1' && key <= '9') {
    const shot = SHOTS[Number(key) - 1]
    if (shot) applyShot(shot.id)
  } else return
  event.preventDefault()
})

function tick() {
  statusEl.textContent = engine.busy ? 'Forming the surface' : timeLabel(grade.time)
  if (flyBtn.getAttribute('aria-pressed') === 'true' && !engine.rig.fly) {
    flyBtn.setAttribute('aria-pressed', 'false')
  }
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)

function commit(shot: ShotId | null) {
  planet = createPlanet(seed, archetype, rebuild)
  engine.setPlanet(planet)
  if (shot) {
    const frame = engine.frameShot(shot)
    grade.time = frame.time
    grade.azimuth = frame.azimuth
    grade.eclipse = frame.eclipse
    engine.rig.setFly(false)
    engine.rig.go(frame.pos, frame.target)
    flyBtn.setAttribute('aria-pressed', 'false')
    activeShot = shot
  }
  engine.setGrade(grade)
  paint(planet)
  syncControls()
}

function applyShot(id: ShotId) {
  const frame = engine.frameShot(id)
  grade.time = frame.time
  grade.azimuth = frame.azimuth
  grade.eclipse = frame.eclipse
  engine.setGrade(grade)
  engine.rig.setFly(false)
  engine.rig.go(frame.pos, frame.target)
  flyBtn.setAttribute('aria-pressed', 'false')
  activeShot = id
  for (const [shot, button] of shotButtons) button.setAttribute('aria-pressed', String(shot === id))
  syncControls()
}

function clearShot() {
  activeShot = null
  for (const button of shotButtons.values()) button.setAttribute('aria-pressed', 'false')
}

function paint(next: PlanetParams) {
  nameEl.textContent = next.name
  const air = next.atmo.strength < 0.45 ? 'trace air' : next.atmo.thickness > 8 ? 'thick air' : ''
  const moons = next.moons.length === 0 ? '' : next.moons.length === 1 ? 'one moon' : `${next.moons.length} moons`
  summaryEl.textContent = worldSummary([
    next.designation,
    ARCHETYPE_LABEL[next.archetype],
    next.rings ? 'ringed' : '',
    moons,
    air,
    next.asteroids > 0 ? 'asteroids' : '',
  ])
  seedInput.value = seed
  for (const [id, button] of typeButtons) button.setAttribute('aria-pressed', String(id === archetype))
  for (const [id, button] of shotButtons) button.setAttribute('aria-pressed', String(id === activeShot))
}

function syncControls() {
  setNum('relief', rebuild.relief)
  setNum('oceans', rebuild.oceans)
  setNum('heat', grade.heat)
  setNum('moisture', grade.moisture)
  setNum('air', grade.air)
  setNum('clouds', grade.clouds)
  setNum('exposure', grade.exposure)
  setNum('nebula', grade.nebula)
  setNum('stars', grade.stars)
  setNum('time', grade.time, timeLabel(grade.time))
  setNum('azimuth', grade.azimuth)
  setNum('eclipse', grade.eclipse)
  document.querySelector<HTMLSelectElement>('#rings')!.value = rebuild.rings
  document.querySelector<HTMLSelectElement>('#moons')!.value = String(rebuild.moons)
  document.querySelector<HTMLInputElement>('#spin')!.checked = grade.spin
}

function setNum(id: string, value: number, label?: string) {
  const input = document.querySelector<HTMLInputElement>(`#${id}`)
  const out = document.querySelector<HTMLElement>(`#${id}-out`)
  if (input && document.activeElement !== input) input.value = String(value)
  if (out) out.textContent = label ?? value.toFixed(2)
}

function wireRefine() {
  bindRange('relief', (value) => {
    rebuild.relief = value
    queueRebuild()
  })
  bindRange('oceans', (value) => {
    rebuild.oceans = value
    queueRebuild()
  })
  bindRange('heat', (value) => {
    grade.heat = value
    engine.setGrade(grade)
  })
  bindRange('moisture', (value) => {
    grade.moisture = value
    engine.setGrade(grade)
  })
  bindRange('air', (value) => {
    grade.air = value
    engine.setGrade(grade)
  })
  bindRange('clouds', (value) => {
    grade.clouds = value
    engine.setGrade(grade)
  })
  bindRange('exposure', (value) => {
    grade.exposure = value
    engine.setGrade(grade)
  })
  bindRange('nebula', (value) => {
    grade.nebula = value
    engine.setGrade(grade)
  })
  bindRange('stars', (value) => {
    grade.stars = value
    engine.setGrade(grade)
  })
  bindRange('time', (value) => {
    grade.time = value
    engine.setGrade(grade)
    clearShot()
  }, timeLabel)
  bindRange('azimuth', (value) => {
    grade.azimuth = value
    engine.setGrade(grade)
    clearShot()
  })
  bindRange('eclipse', (value) => {
    grade.eclipse = value
    engine.setGrade(grade)
    clearShot()
  })
  document.querySelector<HTMLSelectElement>('#rings')!.addEventListener('change', (event) => {
    rebuild.rings = (event.target as HTMLSelectElement).value as RebuildOverrides['rings']
    commit(activeShot)
  })
  document.querySelector<HTMLSelectElement>('#moons')!.addEventListener('change', (event) => {
    const value = (event.target as HTMLSelectElement).value
    rebuild.moons = value === 'auto' ? 'auto' : (Number(value) as 0 | 1 | 2)
    commit(activeShot)
  })
  document.querySelector<HTMLInputElement>('#spin')!.addEventListener('change', (event) => {
    grade.spin = (event.target as HTMLInputElement).checked
    engine.setGrade(grade)
  })
}

function bindRange(id: string, apply: (value: number) => void, format?: (value: number) => string) {
  const input = document.querySelector<HTMLInputElement>(`#${id}`)!
  const out = document.querySelector<HTMLElement>(`#${id}-out`)!
  input.addEventListener('input', () => {
    const value = Number(input.value)
    out.textContent = format ? format(value) : value.toFixed(2)
    apply(value)
  })
}

function queueRebuild() {
  window.clearTimeout(rebuildTimer)
  rebuildTimer = window.setTimeout(() => commit(activeShot), 200)
}

function nudgeTime(delta: number) {
  grade.time = Math.min(1, Math.max(0, grade.time + delta))
  engine.setGrade(grade)
  clearShot()
  syncControls()
}

function setRefine(open: boolean) {
  refinePanel.hidden = !open
  sideScrim.hidden = !open
  document.body.classList.toggle('refining', open)
  refineBtn.setAttribute('aria-expanded', String(open))
  refineBtn.setAttribute('aria-pressed', String(open))
  if (open) document.querySelector<HTMLInputElement>('#relief')!.focus()
  else refineBtn.focus()
}

async function holdFrame() {
  const canvas = engine.renderer.domElement
  const url = await engine.capture(Math.max(2, canvas.clientWidth), Math.max(2, canvas.clientHeight), 0.84)
  held = { seed, archetype, rebuild: { ...rebuild }, grade: { ...grade } }
  compareImage.src = url
  wipe.value = '50'
  compare.style.setProperty('--reveal', '50%')
  compare.hidden = false
  holdBtn.setAttribute('aria-pressed', 'true')
}

function releaseHold() {
  compare.hidden = true
  compareImage.removeAttribute('src')
  held = null
  holdBtn.setAttribute('aria-pressed', 'false')
}

async function keepWorld() {
  if (!planet) return
  const url = await engine.capture(480, 270, 0.72)
  const item: SavedWorld = {
    id: String(Date.now()),
    name: planet.name,
    seed,
    archetype,
    rebuild: { ...rebuild },
    grade: { ...grade },
    thumb: url,
  }
  keeps = [item, ...keeps].slice(0, 12)
  saveKeeps()
  renderKeeps()
}

function renderKeeps() {
  keptEl.replaceChildren()
  if (keeps.length === 0) {
    const empty = document.createElement('p')
    empty.className = 'kept-empty'
    empty.textContent = 'Nothing kept yet.'
    keptEl.appendChild(empty)
    return
  }
  for (const item of keeps) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'thumb'
    button.setAttribute('aria-label', item.name)
    const img = document.createElement('img')
    img.src = item.thumb
    img.alt = ''
    const caption = document.createElement('span')
    caption.textContent = item.name
    button.append(img, caption)
    button.addEventListener('click', () => {
      seed = item.seed
      archetype = item.archetype
      rebuild = { ...item.rebuild }
      grade = { ...item.grade }
      commit('wide')
    })
    keptEl.appendChild(button)
  }
}

function loadKeeps(): SavedWorld[] {
  try {
    const raw = localStorage.getItem(STORE)
    if (!raw) return []
    const parsed = JSON.parse(raw) as SavedWorld[]
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item) => item && typeof item.seed === 'string' && typeof item.thumb === 'string').slice(0, 12)
  } catch {
    return []
  }
}

function saveKeeps() {
  try {
    localStorage.setItem(STORE, JSON.stringify(keeps))
  } catch {
    keeps = keeps.slice(0, 6)
    try {
      localStorage.setItem(STORE, JSON.stringify(keeps))
    } catch {
      /* the tray still holds this session */
    }
  }
}
}
