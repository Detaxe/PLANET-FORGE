varying vec3 vDir;
uniform vec3 uSunDir;
uniform vec3 uNebulaA;
uniform vec3 uNebulaB;
uniform vec3 uGalactic;
uniform float uNebula;
uniform float uStars;
uniform vec3 uMoonPos;
uniform float uMoonRadius;
uniform float uHasMoon;
uniform float uStarDetail;

float starLayer(vec3 rd, float scale, float thresh, float size) {
  vec3 p = rd * scale;
  vec3 id = floor(p);
  float acc = 0.0;
  for (int z = -1; z <= 1; z++) {
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec3 cell = id + vec3(float(x), float(y), float(z));
        float h = hash13(cell);
        if (h < thresh) continue;
        vec3 rnd = vec3(hash13(cell + 1.7), hash13(cell + 8.2), hash13(cell + 3.4));
        float d = length(p - (cell + rnd));
        float bright = pow(h, 14.0);
        acc += smoothstep(size, 0.0, d) * bright * 6.0;
      }
    }
  }
  return acc;
}

void main() {
  vec3 rd = normalize(vDir);
  vec3 col = vec3(0.012, 0.014, 0.022);

  float dustCell = hash13(floor(rd * 210.0));
  vec3 gf = fract(rd * 210.0) - 0.5;
  float dust = smoothstep(0.04, 0.0, length(gf)) * step(0.994, dustCell);
  col += vec3(0.55, 0.62, 0.8) * dust * 0.45 * uStars;

  float stars = 0.0;
  if (uStarDetail > 0.5) {
    stars = starLayer(rd, 42.0, 0.9, 0.045) + starLayer(rd, 88.0, 0.94, 0.03);
  } else {
    vec3 id = floor(rd * 70.0);
    float h = hash13(id);
    vec3 gf2 = fract(rd * 70.0) - 0.5;
    stars = smoothstep(0.18, 0.0, length(gf2)) * step(0.955, h) * 2.4;
  }
  vec3 starTint = mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.86, 0.7), hash13(floor(rd * 40.0)));
  col += starTint * stars * uStars;

  float n = fbm(rd * 1.35 + uNebulaA);
  float n2 = fbm(rd * 2.4 + 3.0);
  float mask = smoothstep(0.48, 0.78, n);
  vec3 neb = mix(uNebulaA, uNebulaB, n2);
  float band = exp(-pow(abs(dot(rd, normalize(uGalactic))), 2.0) / 0.018);
  col += neb * 0.07 * uNebula;
  col += neb * mask * 0.42 * uNebula;
  col += vec3(0.45, 0.5, 0.62) * band * 0.35 * uNebula;

  float sunDot = dot(rd, uSunDir);
  float disc = smoothstep(0.99955, 0.99986, sunDot);
  float glow = pow(max(sunDot, 0.0), 1400.0);
  float low = clamp((0.42 - uSunDir.y) / 0.55, 0.0, 1.0);
  vec3 sunTint = mix(vec3(1.0, 0.975, 0.92), vec3(1.0, 0.62, 0.32), low);
  vec3 sunCol = sunTint * (disc * 9.0 + glow * 1.4);
  if (uHasMoon > 0.5) {
    vec3 toMoon = uMoonPos - cameraPosition;
    float md = length(toMoon);
    float ang = acos(clamp(dot(normalize(toMoon), rd), -1.0, 1.0));
    float moonAng = asin(clamp(uMoonRadius / md, 0.0, 1.0));
    if (ang < moonAng) sunCol = vec3(0.0);
  }
  col += sunCol;
  gl_FragColor = vec4(col, 1.0);
}
