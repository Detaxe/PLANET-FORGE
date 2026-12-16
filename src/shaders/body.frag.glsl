varying vec3 vWorld;
varying vec3 vNormalW;
uniform vec3 uSunDir;
uniform vec3 uColor;
uniform vec3 uRim;
uniform float uRimPower;
uniform vec3 uSunColor;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorld);
  float ndl = max(dot(N, uSunDir), 0.0);
  float rim = pow(1.0 - max(dot(N, V), 0.0), uRimPower);
  vec3 col = uColor * (0.03 + ndl * 0.95) * uSunColor + uRim * rim;
  gl_FragColor = vec4(col, 1.0);
}
