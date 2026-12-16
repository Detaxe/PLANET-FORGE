attribute float aHeight;
attribute float aAo;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vLocal;
varying float vHeight;
varying float vAo;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vLocal = position;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vHeight = aHeight;
  vAo = aAo;
  gl_Position = projectionMatrix * viewMatrix * world;
}
