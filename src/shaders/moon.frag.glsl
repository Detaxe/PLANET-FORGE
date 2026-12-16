varying vec3 vWorld;
varying vec3 vNormalW;
varying float vHeight;
uniform float uIce;
uniform vec3 uSunColor;
uniform float uSunStrength;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorld);
  float ndl = dot(N, uSunDir);
  float diff = smoothstep(-0.04, 0.2, ndl);
  vec3 rock = vec3(0.36, 0.33, 0.30);
  vec3 ice = vec3(0.78, 0.84, 0.88);
  vec3 albedo = mix(rock, ice, uIce);
  albedo *= 0.78 + 0.35 * fbm(normalize(vWorld) * 4.0);
  albedo = mix(albedo, albedo * 0.72, smoothstep(0.2, -0.4, vHeight));
  vec3 rd = normalize(vWorld - cameraPosition);
  vec3 viewT = transmittance(cameraPosition, rd, length(vWorld - cameraPosition));
  vec3 sunT = transmittance(vWorld, uSunDir, uRa * 3.0);
  vec3 H = normalize(uSunDir + V);
  float spec = pow(max(dot(N, H), 0.0), mix(40.0, 90.0, uIce)) * diff * mix(0.08, 0.28, uIce);
  vec3 col = albedo * (0.015 + diff) * uSunColor * uSunStrength * sunT + uSunColor * spec;
  col *= viewT;
  gl_FragColor = vec4(col, 1.0);
}
