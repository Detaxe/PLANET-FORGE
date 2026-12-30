varying vec3 vWorld;
uniform vec3 uRim;

void main() {
  vec3 N = normalize(vWorld);
  vec3 V = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - abs(dot(N, V)), 2.4);
  gl_FragColor = vec4(uRim, fres * 0.45);
}
