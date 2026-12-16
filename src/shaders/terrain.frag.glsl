varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vLocal;
varying float vHeight;
varying float vAo;

uniform vec3 uSunColor;
uniform float uSunStrength;
uniform vec3 uVeg;
uniform vec3 uGrass;
uniform vec3 uRock;
uniform vec3 uSand;
uniform vec3 uSnow;
uniform vec3 uSoil;
uniform vec3 uFloor;
uniform float uTempBias;
uniform float uHumidBias;
uniform float uLapse;
uniform float uIceLat;
uniform float uVolcanism;
uniform float uToxic;
uniform float uTwilight;
uniform sampler2D uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uHasShadow;
uniform float uShadowTexel;
uniform vec3 uMoonPos;
uniform float uMoonRadius;
uniform float uHasMoon;

float unpackDepth(vec4 v) {
  const float down = 255.0 / 256.0;
  vec4 unpackFactors = vec4(down, down / 256.0, down / 65536.0, 1.0 / 16777216.0);
  return dot(v, unpackFactors);
}

float shadeShadow(vec3 worldPos, vec3 N) {
  if (uHasShadow < 0.5) return 1.0;
  vec4 sc = uShadowMatrix * vec4(worldPos, 1.0);
  vec3 proj = sc.xyz / sc.w;
  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0) return 1.0;
  float bias = max(0.0022 * (1.0 - clamp(dot(N, uSunDir), 0.0, 1.0)), 0.0008);
  float current = proj.z - bias;
  float sh = 0.0;
  vec2 texel = vec2(uShadowTexel);
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      float closest = unpackDepth(texture2D(uShadowMap, proj.xy + vec2(float(x), float(y)) * texel));
      sh += current > closest ? 0.38 : 1.0;
    }
  }
  return sh / 9.0;
}

float eclipseAmount(vec3 worldPos) {
  if (uHasMoon < 0.5) return 1.0;
  vec3 toMoon = uMoonPos - worldPos;
  float md = length(toMoon);
  float ang = acos(clamp(dot(toMoon / md, uSunDir), -1.0, 1.0));
  float moonAng = asin(clamp(uMoonRadius / md, 0.0, 1.0));
  float cover = smoothstep(moonAng + 0.02, moonAng - 0.004, ang);
  float inFront = step(0.15, dot(normalize(uMoonPos), uSunDir));
  return 1.0 - cover * inFront * 0.9;
}

vec3 detailNormal(vec3 N, vec3 dir, float freq, float strength) {
  vec3 up = abs(dir.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 t = normalize(cross(up, dir));
  vec3 b = cross(dir, t);
  float e = 0.006;
  float h0 = fbm(dir * freq);
  float hx = fbm(normalize(dir + t * e) * freq);
  float hy = fbm(normalize(dir + b * e) * freq);
  return normalize(N - t * ((hx - h0) / e) * strength - b * ((hy - h0) / e) * strength);
}

void main() {
  vec3 dir = normalize(vLocal);
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorld);
  float slope = 1.0 - clamp(dot(normalize(vNormalW), normalize(vWorld)), 0.0, 1.0);
  float lat = abs(dir.y);
  float height = vHeight;

  float temp = uTempBias + (1.0 - lat) * 0.82 - max(height, 0.0) * uLapse;
  if (uTwilight > 0.5) {
    float day = dot(dir, uSunLocal);
    temp = uTempBias + day * 0.72 - max(height, 0.0) * uLapse;
  }
  float moisture = fbm(dir * 2.3 + 4.0);
  float hadley = cos(lat * 3.14159 * 3.0);
  float humid = clamp(uHumidBias + hadley * 0.28 + (moisture - 0.5) * 0.55 - slope * 0.22, 0.0, 1.0);
  humid += (1.0 - smoothstep(0.0, 1.6, abs(height))) * 0.12;
  temp = clamp(temp, 0.0, 1.0);

  float wBeach = smoothstep(0.0, 0.08, height) * (1.0 - smoothstep(0.18, 0.7, height)) * (1.0 - smoothstep(0.18, 0.5, slope));
  float wSnow = clamp(smoothstep(0.72, 0.92, 1.0 - temp) + smoothstep(uIceLat, min(uIceLat + 0.12, 0.99), lat), 0.0, 1.0);
  float wRock = smoothstep(0.22, 0.58, slope) * (1.0 - wSnow * 0.85);
  float wDesert = smoothstep(0.48, 0.75, temp) * (1.0 - humid) * (1.0 - wRock) * (1.0 - wSnow);
  float wForest = smoothstep(0.32, 0.58, temp) * smoothstep(0.42, 0.72, humid) * (1.0 - wRock) * (1.0 - wSnow) * (1.0 - wDesert);
  float wGrass = smoothstep(0.22, 0.48, temp) * smoothstep(0.22, 0.55, humid) * (1.0 - wForest) * (1.0 - wRock) * (1.0 - wSnow) * (1.0 - wDesert);

  vec3 albedo = uSoil;
  float rough = 0.86;
  albedo = mix(albedo, uSand, clamp(wBeach, 0.0, 1.0));
  rough = mix(rough, 0.72, clamp(wBeach, 0.0, 1.0));
  albedo = mix(albedo, uGrass, clamp(wGrass, 0.0, 1.0));
  albedo = mix(albedo, uVeg, clamp(wForest, 0.0, 1.0));
  rough = mix(rough, 0.78, clamp(wForest, 0.0, 1.0));
  albedo = mix(albedo, uSand, clamp(wDesert, 0.0, 1.0));
  rough = mix(rough, 0.9, clamp(wDesert, 0.0, 1.0));
  albedo = mix(albedo, uRock, clamp(wRock, 0.0, 1.0));
  rough = mix(rough, 0.74, clamp(wRock, 0.0, 1.0));
  albedo = mix(albedo, uSnow, clamp(wSnow, 0.0, 1.0));
  rough = mix(rough, 0.48, clamp(wSnow, 0.0, 1.0));

  float mottling = 0.82 + 0.28 * fbm(dir * 6.5);
  albedo *= mottling;

  if (wDesert > 0.45) {
    N = detailNormal(N, dir, 46.0, 0.55);
  } else if (wRock > 0.4) {
    N = detailNormal(N, dir, 34.0, 0.7);
  } else {
    N = detailNormal(N, dir, 22.0, 0.28);
  }

  if (height < 0.0) {
    float depth = -height;
    albedo = mix(uSand * 0.72, uFloor, smoothstep(0.15, 2.4, depth));
    albedo = mix(albedo, uFloor * 0.35, smoothstep(2.2, 6.0, depth));
    rough = 0.96;
    N = normalize(mix(N, normalize(vWorld), 0.45));
  }

  if (uToxic > 0.5) {
    albedo = mix(albedo, vec3(0.34, 0.38, 0.12), 0.45);
  }

  float crack = pow(1.0 - abs(fbm(dir * 8.0) * 2.0 - 1.0), 7.0);
  float lava = smoothstep(0.25, 0.7, uVolcanism) * crack * smoothstep(0.08, 0.55, slope + uVolcanism * 0.2) * (1.0 - wSnow);
  if (uTwilight > 0.5) {
    lava *= smoothstep(0.15, 0.7, dot(dir, uSunLocal));
  }
  vec3 emissive = vec3(1.15, 0.28, 0.03) * lava * 2.4;

  float ndl = dot(N, uSunDir);
  float diff = smoothstep(-0.08, 0.22, ndl);
  float waterDim = height < 0.0 ? exp(height * 0.45) : 1.0;
  float cover = cloudShadow(vLocal) * ringShadow(vLocal);
  float shade = shadeShadow(vWorld, N);
  float eclipse = eclipseAmount(vWorld);
  diff *= cover * shade * eclipse * waterDim * mix(0.62, 1.0, vAo);

  vec3 sunT = transmittance(vWorld, uSunDir, uRa * 3.0);
  vec3 rd = normalize(vWorld - cameraPosition);
  float dist = length(vWorld - cameraPosition);
  vec3 viewT = transmittance(cameraPosition, rd, dist);

  vec3 H = normalize(uSunDir + V);
  float NoH = max(dot(N, H), 0.0);
  float NoV = max(dot(N, V), 0.0);
  float NoL = max(ndl, 0.0);
  float a = rough * rough;
  float a2 = a * a;
  float dnh = NoH * NoH * (a2 - 1.0) + 1.0;
  float D = a2 / max(3.14159 * dnh * dnh, 1e-4);
  float k = (rough + 1.0) * (rough + 1.0) / 8.0;
  float G = (NoV / max(NoV * (1.0 - k) + k, 1e-4)) * (NoL / max(NoL * (1.0 - k) + k, 1e-4));
  vec3 F0 = mix(vec3(0.04), albedo, step(0.62, wSnow) * 0.15);
  float VoH = max(dot(V, H), 0.0);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - VoH, 5.0);
  vec3 spec = D * G * F / max(4.0 * NoV * NoL, 1e-3);

  vec3 direct = (albedo / 3.14159 + spec) * uSunColor * uSunStrength * diff * sunT;
  float hemi = dot(N, normalize(vWorld)) * 0.5 + 0.5;
  vec3 ambient = albedo * vec3(0.10, 0.13, 0.18) * hemi * 0.55;
  ambient += albedo * vec3(0.05, 0.04, 0.03) * (1.0 - hemi) * 0.28;
  vec3 color = direct + ambient + emissive;
  color *= viewT;
  gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
}
