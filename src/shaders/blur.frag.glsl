varying vec2 vUv;
uniform sampler2D tScene;
uniform vec2 uDir;

void main() {
  vec3 s = texture2D(tScene, vUv).rgb * 0.4;
  s += texture2D(tScene, vUv + uDir * -1.0).rgb * 0.24;
  s += texture2D(tScene, vUv + uDir * 1.0).rgb * 0.24;
  s += texture2D(tScene, vUv + uDir * -2.0).rgb * 0.06;
  s += texture2D(tScene, vUv + uDir * 2.0).rgb * 0.06;
  gl_FragColor = vec4(s, 1.0);
}
