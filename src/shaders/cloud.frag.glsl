varying vec3 vWorld;
varying vec3 vLocal;
uniform vec3 uHorizon;

void main() {
  float d = cloudMask(vLocal);
  if (d < 0.03) discard;
  vec3 N = normalize(vLocal);
  float ndl = dot(N, uSunLocal);
  float light = smoothstep(-0.2, 0.55, ndl);
  float mu = dot(normalize(cameraPosition - vWorld), uSunDir);
  float silver = pow(max(mu, 0.0), 5.0) * d;
  vec3 col = vec3(0.78, 0.80, 0.84) * (0.18 + light);
  col += vec3(1.0, 0.93, 0.84) * silver * 0.9;
  col *= mix(uHorizon, vec3(1.0), clamp(light, 0.0, 1.0));
  vec3 rd = normalize(vWorld - cameraPosition);
  col *= transmittance(cameraPosition, rd, length(vWorld - cameraPosition));
  gl_FragColor = vec4(col, clamp(d * 0.92, 0.0, 0.95));
}
