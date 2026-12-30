varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormalW;
uniform float uTime;
uniform float uRadius;

void main() {
  vec3 dir = normalize(position);
  float w = fbm(dir * 9.0 + vec3(uTime * 0.045, 0.0, uTime * 0.02));
  float w2 = fbm(dir * 18.0 - vec3(uTime * 0.03, uTime * 0.02, 0.0));
  vec3 pos = dir * (uRadius + (w - 0.5) * 0.18 + (w2 - 0.5) * 0.07);
  vec4 world = modelMatrix * vec4(pos, 1.0);
  vWorld = world.xyz;
  vLocal = pos;
  vNormalW = normalize(mat3(modelMatrix) * dir);
  gl_Position = projectionMatrix * viewMatrix * world;
}
