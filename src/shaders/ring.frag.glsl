varying vec3 vWorld;
varying float vRadius;
uniform vec3 uRingNormal;
uniform float uInner;
uniform float uOuter;
uniform vec3 uTint;
uniform float uOpacity;

void main() {
  float u = (vRadius - uInner) / max(uOuter - uInner, 0.001);
  if (u < 0.0 || u > 1.0) discard;
  float bands = 0.5 + 0.5 * sin(u * 110.0 + fbm(vec3(u * 9.0, 0.4, 2.0)) * 6.0);
  float gap = smoothstep(0.12, 0.62, bands);
  float edge = smoothstep(0.0, 0.04, u) * smoothstep(1.0, 0.9, u);
  vec3 rd = uSunDir;
  vec2 hit = raySphere(vWorld, rd, uRp);
  float shadow = (hit.x > 0.0) ? 0.08 : 1.0;
  float ndl = 0.35 + 0.65 * max(dot(normalize(uRingNormal), uSunDir), 0.0);
  vec3 col = uTint * (0.25 + 0.85 * fbm(vec3(u * 14.0, 1.0, 0.0))) * ndl * shadow;
  float alpha = gap * edge * uOpacity;
  vec3 view = normalize(vWorld - cameraPosition);
  col *= transmittance(cameraPosition, view, length(vWorld - cameraPosition));
  gl_FragColor = vec4(col, alpha);
}
