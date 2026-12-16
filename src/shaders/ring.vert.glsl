varying vec3 vWorld;
varying float vRadius;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vRadius = length(position.xy);
  gl_Position = projectionMatrix * viewMatrix * world;
}
