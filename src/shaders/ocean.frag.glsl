varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormalW;

uniform sampler2D uBathy;
uniform float uHasBathy;
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform vec3 uSand;
uniform float uTime;
uniform vec3 uSunColor;
uniform float uSunStrength;

vec2 geoUv(vec3 n) {
  float lon = atan(n.z, n.x);
  float lat = asin(clamp(n.y, -1.0, 1.0));
  return vec2(lon / 6.2831853 + 0.5, 0.5 - lat / 3.14159265);
}

void main() {
  vec3 dir = normalize(vLocal);
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 up = abs(dir.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 t = normalize(cross(up, dir));
  vec3 b = cross(dir, t);
  float e = 0.01;
  float h0 = fbm(dir * 16.0 + vec3(uTime * 0.05, 0.0, 0.0));
  float hx = fbm(normalize(dir + t * e) * 16.0 + vec3(uTime * 0.05, 0.0, 0.0));
  float hy = fbm(normalize(dir + b * e) * 16.0 + vec3(uTime * 0.05, 0.0, 0.0));
  N = normalize(N - t * ((hx - h0) / e) * 0.35 - b * ((hy - h0) / e) * 0.35);

  if (uHasBathy < 0.5) {
    gl_FragColor = vec4(0.0);
    return;
  }
  float bed = texture2D(uBathy, geoUv(dir)).r * 22.0 - 8.0;
  float depth = clamp(-bed, 0.0, 12.0);
  vec3 water = mix(uShallow, uDeep, smoothstep(0.2, 3.2, depth));
  water = mix(water, uDeep * 0.45, smoothstep(3.0, 8.0, depth));

  float ndl = dot(N, uSunDir);
  float diff = smoothstep(-0.05, 0.35, ndl);
  vec3 sunT = transmittance(vWorld, uSunDir, uRa * 3.0);
  vec3 rd = normalize(vWorld - cameraPosition);
  vec3 viewT = transmittance(cameraPosition, rd, length(vWorld - cameraPosition));

  vec3 H = normalize(uSunDir + V);
  float spec = pow(max(dot(N, H), 0.0), 180.0) * diff;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  vec3 reflectCol = mix(vec3(0.05, 0.08, 0.14), uSunColor, fres);
  float foam = smoothstep(0.55, 0.0, depth) * smoothstep(0.45, 0.8, fbm(dir * 28.0 + uTime * 0.02));
  vec3 col = water * (0.08 + diff * 0.85) * uSunColor * uSunStrength * sunT;
  col += uSunColor * spec * 1.6 * sunT;
  col = mix(col, reflectCol, fres * 0.55);
  col = mix(col, vec3(0.82, 0.86, 0.88), foam * 0.65);
  col *= viewT;
  float alpha = mix(0.42, 0.9, smoothstep(0.05, 2.4, depth));
  alpha = mix(alpha, 0.97, fres * 0.35);
  if (bed > 0.05) alpha *= smoothstep(0.35, -0.05, bed);
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
