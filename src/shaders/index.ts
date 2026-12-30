import noise from './noise.glsl?raw'
import scatter from './scatter.glsl?raw'
import cover from './cover.glsl?raw'
import terrainVert from './terrain.vert.glsl?raw'
import terrainFrag from './terrain.frag.glsl?raw'
import oceanVert from './ocean.vert.glsl?raw'
import oceanFrag from './ocean.frag.glsl?raw'
import cloudVert from './cloud.vert.glsl?raw'
import cloudFrag from './cloud.frag.glsl?raw'
import skyVert from './sky.vert.glsl?raw'
import skyFrag from './sky.frag.glsl?raw'
import ringVert from './ring.vert.glsl?raw'
import ringFrag from './ring.frag.glsl?raw'
import moonVert from './moon.vert.glsl?raw'
import moonFrag from './moon.frag.glsl?raw'
import bodyVert from './body.vert.glsl?raw'
import bodyFrag from './body.frag.glsl?raw'
import screenVert from './screen.vert.glsl?raw'
import brightFrag from './bright.frag.glsl?raw'
import blurFrag from './blur.frag.glsl?raw'
import gradeFrag from './grade.frag.glsl?raw'
import shellVert from './shell.vert.glsl?raw'
import shellFrag from './shell.frag.glsl?raw'

const join = (...parts: string[]) => parts.join('\n')

export const SHADERS = {
  terrainVert,
  terrainFrag: join(noise, scatter, cover, terrainFrag),
  oceanVert: join(noise, oceanVert),
  oceanFrag: join(noise, scatter, oceanFrag),
  cloudVert,
  cloudFrag: join(noise, scatter, cover, cloudFrag),
  skyVert,
  skyFrag: join(noise, skyFrag),
  ringVert,
  ringFrag: join(noise, scatter, ringFrag),
  moonVert: join(noise, moonVert),
  moonFrag: join(noise, scatter, moonFrag),
  bodyVert,
  bodyFrag,
  screenVert,
  brightFrag,
  blurFrag,
  gradeFrag: join(scatter, gradeFrag),
  shellVert,
  shellFrag,
}
