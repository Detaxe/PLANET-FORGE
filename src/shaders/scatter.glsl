uniform float uRp;
uniform float uRa;
uniform float uHr;
uniform float uHm;
uniform vec3 uBetaR;
uniform vec3 uBetaM;
uniform float uMieG;
uniform vec3 uSunDir;
uniform float uAtmoStrength;

vec2 raySphere(vec3 ro, vec3 rd, float rad) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - rad * rad;
  float h = b * b - c;
  if (h < 0.0) return vec2(1e8, -1e8);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}

vec2 opticalDepth(vec3 ro, vec3 rd, float tMax) {
  float stepLen = tMax / 4.0;
  float odR = 0.0;
  float odM = 0.0;
  for (int i = 0; i < 4; i++) {
    vec3 p = ro + rd * (stepLen * (float(i) + 0.5));
    float hgt = length(p) - uRp;
    odR += exp(-max(hgt, 0.0) / uHr);
    odM += exp(-max(hgt, 0.0) / uHm);
  }
  return vec2(odR, odM) * stepLen;
}

vec3 transmittance(vec3 ro, vec3 rd, float dist) {
  vec2 hitA = raySphere(ro, rd, uRa);
  if (hitA.y < 0.0) return vec3(1.0);
  float t0 = max(hitA.x, 0.0);
  float t1 = min(dist, hitA.y);
  if (t1 <= t0 + 0.001) return vec3(1.0);
  vec2 od = opticalDepth(ro + rd * t0, rd, t1 - t0);
  return exp(-(uBetaR * od.x + uBetaM * od.y));
}

float phaseRayleigh(float mu) {
  return 0.0596831 * (1.0 + mu * mu);
}

float phaseMie(float mu, float g) {
  float g2 = g * g;
  float num = (1.0 - g2) * (1.0 + mu * mu);
  float den = (2.0 + g2) * pow(max(1.0 + g2 - 2.0 * g * mu, 0.0001), 1.5);
  return 0.119366 * num / den;
}

vec3 inscatter(vec3 ro, vec3 rd) {
  vec2 hitA = raySphere(ro, rd, uRa);
  if (hitA.y < 0.0) return vec3(0.0);
  float t0 = max(hitA.x, 0.0);
  float t1 = hitA.y;
  vec2 hitP = raySphere(ro, rd, uRp);
  float hitsPlanet = hitP.x > 0.0 && hitP.x < hitA.y ? 1.0 : 0.0;
  if (hitP.x > 0.0) t1 = min(t1, hitP.x);
  if (t1 <= t0) return vec3(0.0);

  float stepLen = (t1 - t0) / 7.0;
  vec3 total = vec3(0.0);
  float odR = 0.0;
  float odM = 0.0;
  float mu = dot(rd, uSunDir);
  float pR = phaseRayleigh(mu);
  float pM = phaseMie(mu, uMieG);

  for (int i = 0; i < 7; i++) {
    vec3 p = ro + rd * (t0 + stepLen * (float(i) + 0.5));
    float hgt = length(p) - uRp;
    if (hgt < 0.0) break;
    float dR = exp(-hgt / uHr);
    float dM = exp(-hgt / uHm);
    odR += dR * stepLen;
    odM += dM * stepLen;

    vec2 sunSphere = raySphere(p, uSunDir, uRa);
    vec2 sunPlanet = raySphere(p, uSunDir, uRp);
    vec2 sod = vec2(48.0, 48.0);
    bool blocked = sunPlanet.x > 0.02 && sunPlanet.x < sunPlanet.y;
    if (!blocked && sunSphere.y > 0.0) {
      sod = opticalDepth(p, uSunDir, sunSphere.y);
    }
    vec3 tau = exp(-(uBetaR * (odR + sod.x) + uBetaM * (odM + sod.y)));
    total += (uBetaR * dR * pR + uBetaM * dM * pM) * tau * stepLen;
  }
  return total * uAtmoStrength * mix(14.0, 2.2, hitsPlanet);
}
