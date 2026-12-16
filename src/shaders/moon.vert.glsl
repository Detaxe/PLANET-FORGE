varying vec3 vWorld;
varying vec3 vNormalW;
varying float vHeight;
uniform float uRadius;
uniform float uAmp;
uniform float uSeed;

float moonH(vec3 dir) {
  float base = fbm(dir * 3.2 + uSeed);
  float ridge = ridged(dir * 5.5 + uSeed);
  float crater = pow(1.0 - abs(fbm(dir * 9.0 + uSeed * 0.2) * 2.0 - 1.0), 6.0);
  return (base - 0.5) * uAmp + ridge * uAmp * 0.85 - crater * uAmp * 0.55;
}

void main() {
  vec3 dir = normalize(position);
  float h = moonH(dir);
  vec3 pos = dir * (uRadius + h);
  vec3 up = abs(dir.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 t = normalize(cross(up, dir));
  vec3 b = cross(dir, t);
  float e = 0.02;
  vec3 p1 = normalize(dir + t * e);
  vec3 p2 = normalize(dir + b * e);
  p1 *= uRadius + moonH(p1);
  p2 *= uRadius + moonH(p2);
  vec3 n = normalize(cross(p1 - pos, p2 - pos));
  vec4 world = modelMatrix * vec4(pos, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * n);
  vHeight = h;
  gl_Position = projectionMatrix * viewMatrix * world;
}
