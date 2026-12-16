uniform float uCloudR;
uniform float uCloudScale;
uniform float uCloudCoverage;
uniform float uTime;
uniform vec3 uSunLocal;
uniform float uHasRings;
uniform vec3 uRingNormal;
uniform float uRingInner;
uniform float uRingOuter;
uniform float uRingOpacity;

float cloudMask(vec3 localPoint) {
  vec3 n = normalize(localPoint);
  float f = fbm(n * uCloudScale + vec3(uTime * 0.012, uTime * 0.004, 0.2));
  float belts = 0.5 + 0.5 * sin(n.y * 9.0 + fbm(n * 2.0) * 2.0);
  f = mix(f, f * 0.65 + belts * 0.35, 0.25);
  float edge = clamp(1.0 - uCloudCoverage, 0.02, 0.94);
  return smoothstep(edge, edge + 0.16, f);
}

float cloudShadow(vec3 localPos) {
  float b = dot(localPos, uSunLocal);
  float c = dot(localPos, localPos) - uCloudR * uCloudR;
  float h = b * b - c;
  if (h < 0.0) return 1.0;
  float t = -b + sqrt(h);
  if (t < 0.0) return 1.0;
  float d = cloudMask(localPos + uSunLocal * t);
  return mix(1.0, 0.38, d);
}

float ringShadow(vec3 localPos) {
  if (uHasRings < 0.5) return 1.0;
  float denom = dot(uSunLocal, uRingNormal);
  if (abs(denom) < 0.0002) return 1.0;
  float t = -dot(localPos, uRingNormal) / denom;
  if (t < 0.0) return 1.0;
  vec3 q = localPos + uSunLocal * t;
  float radial = length(q - uRingNormal * dot(q, uRingNormal));
  if (radial < uRingInner || radial > uRingOuter) return 1.0;
  float u = (radial - uRingInner) / max(uRingOuter - uRingInner, 0.001);
  float bands = 0.5 + 0.5 * sin(u * 96.0 + fbm(vec3(u * 7.0, 1.4, 0.2)) * 5.0);
  float gap = smoothstep(0.18, 0.72, bands);
  return mix(1.0, 0.34, gap * uRingOpacity);
}
