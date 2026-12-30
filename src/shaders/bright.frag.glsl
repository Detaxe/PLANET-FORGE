varying vec2 vUv;
uniform sampler2D tScene;

void main() {
  vec3 c = texture2D(tScene, vUv).rgb;
  float l = max(c.r, max(c.g, c.b));
  vec3 e = c * smoothstep(1.25, 2.4, l);
  gl_FragColor = vec4(e, 1.0);
}
