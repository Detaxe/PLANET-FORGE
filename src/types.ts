export const PLANET_RADIUS = 100

export type ArchetypeId =
  | 'garden'
  | 'ocean'
  | 'arid'
  | 'ice'
  | 'volcanic'
  | 'toxic'
  | 'barren'
  | 'highlands'
  | 'archipelago'
  | 'cratered'
  | 'twilight'
  | 'alpine'

export const ARCHETYPES: ArchetypeId[] = [
  'garden',
  'ocean',
  'arid',
  'ice',
  'volcanic',
  'toxic',
  'barren',
  'highlands',
  'archipelago',
  'cratered',
  'twilight',
  'alpine',
]

export const ARCHETYPE_LABEL: Record<ArchetypeId, string> = {
  garden: 'Garden',
  ocean: 'Ocean',
  arid: 'Arid',
  ice: 'Ice',
  volcanic: 'Volcanic',
  toxic: 'Toxic',
  barren: 'Barren',
  highlands: 'Highlands',
  archipelago: 'Archipelago',
  cratered: 'Cratered',
  twilight: 'Twilight',
  alpine: 'Alpine',
}

export type V3 = [number, number, number]

export type Belt = { axis: V3; width: number }

export type Cone = { at: V3; sigma: number; height: number }

export type Basin = { at: V3; radius: number; depth: number }

export type Geology = {
  seaThreshold: number
  continentFreq: number
  warp: number
  landPower: number
  landAmp: number
  shelfWidth: number
  shelfDepth: number
  oceanAmp: number
  mtnFreq: number
  mtnAmp: number
  coastal: number
  belts: Belt[]
  volcanoes: Cone[]
  basins: Basin[]
  craterFreq: number
  craterFreq2: number
  craterProb: number
  craterScale: number
  canyonAmp: number
  canyonFreq: number
  iceLat: number
  iceRaise: number
  terrace: number
  micro: number
  lift: number
}

export type Atmosphere = {
  thickness: number
  hr: number
  hm: number
  betaR: V3
  betaM: V3
  mieG: number
  strength: number
}

export type MoonDef = {
  radius: number
  distance: number
  phase: number
  speed: number
  seed: number
  ice: number
  tilt: number
}

export type RingDef = {
  inner: number
  outer: number
  normal: V3
  tint: V3
  opacity: number
}

export type BodyDef = {
  at: V3
  distance: number
  radius: number
  color: V3
  rim: V3
}

export type Tints = {
  veg: V3
  grass: V3
  rock: V3
  sand: V3
  snow: V3
  soil: V3
  floor: V3
  shallow: V3
  deep: V3
}

export type PlanetParams = {
  seed: string
  seedHash: number
  archetype: ArchetypeId
  name: string
  designation: string
  obliquity: number
  geology: Geology
  atmo: Atmosphere
  clouds: { altitude: number; coverage: number; scale: number }
  tints: Tints
  tempBias: number
  humidBias: number
  lapse: number
  volcanism: number
  toxic: number
  twilight: number
  iceLat: number
  rings: RingDef | null
  moons: MoonDef[]
  asteroids: number
  bodies: BodyDef[]
  nebulaA: V3
  nebulaB: V3
  galactic: V3
  features: { coast: V3; peak: V3; range: V3 }
}

export type RebuildOverrides = {
  relief: number
  oceans: number
  rings: 'auto' | 'on' | 'off'
  moons: 'auto' | 0 | 1 | 2
}

export type Grade = {
  heat: number
  moisture: number
  air: number
  clouds: number
  exposure: number
  nebula: number
  stars: number
  eclipse: number
  spin: boolean
  time: number
  azimuth: number
}

export const DEFAULT_REBUILD: RebuildOverrides = {
  relief: 1,
  oceans: 0,
  rings: 'auto',
  moons: 'auto',
}

export const DEFAULT_GRADE: Grade = {
  heat: 0,
  moisture: 0,
  air: 1,
  clouds: 1,
  exposure: 1.05,
  nebula: 1,
  stars: 1,
  eclipse: 0,
  spin: false,
  time: 0.32,
  azimuth: 0.55,
}

export type ShotId =
  | 'wide'
  | 'horizon'
  | 'close'
  | 'sunrise'
  | 'sunset'
  | 'eclipse'
  | 'polar'
  | 'coast'
  | 'range'

export const SHOTS: { id: ShotId; label: string }[] = [
  { id: 'wide', label: 'Wide' },
  { id: 'horizon', label: 'Horizon' },
  { id: 'close', label: 'Close' },
  { id: 'sunrise', label: 'Sunrise' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'eclipse', label: 'Eclipse' },
  { id: 'polar', label: 'Polar' },
  { id: 'coast', label: 'Coast' },
  { id: 'range', label: 'Range' },
]

export type SavedWorld = {
  id: string
  name: string
  seed: string
  archetype: ArchetypeId
  rebuild: RebuildOverrides
  grade: Grade
  thumb: string
}
