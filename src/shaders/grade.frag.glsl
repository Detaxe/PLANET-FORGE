varying vec2 vUv;
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
uniform vec3 uCamPos;
uniform float uExposure;
uniform float uBloomStrength;

vec3 aces(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 col = texture2D(tScene, vUv).rgb;
  vec3 bloom = texture2D(tBloom, vUv).rgb;
  vec2 ndc = vUv * 2.0 - 1.0;
  vec4 viewPos = uInvProj * vec4(ndc, 1.0, 1.0);
  viewPos.xyz /= max(viewPos.w, 0.0001);
  vec3 rd = normalize((uCamWorld * vec4(viewPos.xyz, 0.0)).xyz);
  col += inscatter(uCamPos, rd);
  col += bloom * uBloomStrength;
  col *= uExposure;
  gl_FragColor = vec4(aces(max(col, vec3(0.0))), 1.0);
}
