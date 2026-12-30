import { NOISE, PROJECTION, RIDGES, SKY_LUT } from './glsl.ts';

export const QUAD_VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const MILKY = /* glsl */ `
#ifdef LITE
uniform sampler2D uBaked;
vec3 milky(vec3 e) { return textureLod(uBaked, vec2(atan(e.y, e.x) / 6.28318530718 + 0.5, asin(clamp(e.z, -1.0, 1.0)) / PI + 0.5), 0.0).rgb; }
#else
const vec3 GC = vec3(-0.0548755, -0.8734371, -0.4838350);
const vec3 GP = vec3(-0.8676661, -0.1980764, 0.4559838);
vec3 milky(vec3 e) {
  float b = asin(clamp(dot(e, GP), -1.0, 1.0));
  vec3 gx = GC, gy = cross(GP, GC);
  float l = atan(dot(e, gy), dot(e, gx));
  vec2 uv = vec2(fract(atan(e.y, e.x) / 6.28318530718 + 0.5), asin(clamp(e.z, -1.0, 1.0)) / PI + 0.5);
  float map = textureLod(uMilky, uv, 0.0).r;
  float core = exp(-pow(l / 0.62, 2.0) - pow(b / 0.21, 2.0));
  float band = exp(-abs(b) / 0.11) * (0.35 + 0.65 * exp(-abs(l) / 1.3));
  vec3 q = e * 7.0;
  float warp = fbm(q * 0.8, 4);
  float cloud = fbm(q * 2.2 + warp * 2.0, 6);
  float fine = fbm(q * 9.0 + cloud * 2.0, 4);
  float lane = fbm(vec3(l * 5.0, b * 17.0, 2.0) + warp * 1.7, 6);
  float dust = smoothstep(0.42, 0.66, lane) * exp(-pow((b - 0.015) / 0.095, 2.0)) * smoothstep(2.4, 0.5, abs(l));
  float glow = map * (0.35 + 1.25 * cloud) * (0.7 + 0.6 * fine) + band * 0.10 + core * 0.42 * (0.55 + 0.8 * cloud);
  glow *= 1.0 - 0.86 * dust;
  vec3 tint = mix(vec3(0.62, 0.70, 1.0), vec3(1.0, 0.80, 0.58), clamp(core * 1.3 + 0.35 * exp(-abs(l)), 0.0, 1.0));
  tint = mix(tint, vec3(0.95, 0.45, 0.40), 0.35 * dust);
  float h2 = smoothstep(0.62, 0.80, fbm(e * 21.0 + 4.0, 4)) * map;
  return tint * glow * glow * 1.7 + vec3(1.0, 0.22, 0.42) * h2 * 0.5;
}
#endif
`;
// Guarda la Vía Láctea procedural en una textura para no recalcular el ruido en cada cuadro.
export const BAKE_FRAG = /* glsl */ `
varying vec2 vUv; const float PI = 3.14159265359;
uniform sampler2D uMilky;
${NOISE}${MILKY}
void main() { float ra = (vUv.x - 0.5) * 2.0 * PI, dec = (vUv.y - 0.5) * PI; gl_FragColor = vec4(milky(vec3(cos(dec) * cos(ra), cos(dec) * sin(ra), sin(dec))), 1.0); }
`;

// Fondo: atmósfera, Vía Láctea y resplandor urbano.
export const BACKDROP_FRAG = /* glsl */ `
varying vec2 vUv;
${PROJECTION}${NOISE}${SKY_LUT}
uniform mat3 uEqj;            // J2000 a mundo
uniform sampler2D uMilky;
uniform float uMilkyPower, uExposure, uAir, uCity, uBelow;
${MILKY}void main() {
  vec3 w = unproject(vUv * 2.0 - 1.0);
  bool under = w.y < 0.0 && uBelow > 0.5;
  vec3 col = skyAt(vec3(w.x, max(abs(w.y), uBelow > 0.5 ? 0.06 : 0.012), w.z)) * uExposure * uAir * (under ? mix(1.0, 0.30, smoothstep(0.0, 0.55, -w.y)) : 1.0);
  float up = uBelow > 0.5 ? abs(w.y) + 0.12 : max(w.y, 0.0);
  if (uMilkyPower > 0.001) {
    float ext = mix(1.0, exp(-0.16 / (up + 0.045)), uAir);
    col += milky(normalize(w * uEqj)) * uMilkyPower * ext;
  }
  // Brillo natural del aire y domo de luz de la ciudad.
  col += uAir * (vec3(0.0042, 0.0046, 0.0118) + vec3(0.0042, 0.0050, 0.0100) * exp(-up * 5.0)) * min(1.0, uMilkyPower + 0.25);
  col += uAir * uCity * vec3(0.19, 0.115, 0.075) * (0.10 + exp(-up * 3.6)) * min(1.0, uMilkyPower + uCity * 0.6);
  gl_FragColor = vec4(col, 1.0);
}
`;

export const STAR_VERT = /* glsl */ `
${PROJECTION}
attribute vec3 data;          // magnitud, índice de color, id
uniform mat3 uEqj;
uniform float uLimit, uTime, uAir, uDpr, uTwinkle, uGain, uTrail, uBelow;
varying vec3 vColor; varying float vPower, vSize;
vec3 starColor(float bv) {
  bv = clamp(bv, -0.35, 2.0);
  vec3 c = bv < 0.0 ? mix(vec3(0.72, 0.83, 1.0), vec3(0.50, 0.66, 1.0), -bv / 0.35)
    : bv < 0.45 ? mix(vec3(0.72, 0.83, 1.0), vec3(1.0, 0.98, 0.96), bv / 0.45)
    : bv < 0.9 ? mix(vec3(1.0, 0.98, 0.96), vec3(1.0, 0.86, 0.62), (bv - 0.45) / 0.45)
    : mix(vec3(1.0, 0.86, 0.62), vec3(1.0, 0.50, 0.26), min(1.0, (bv - 0.9) / 0.9));
  return c;
}
void main() {
  vec3 w = uEqj * position;
  if (uAir > 0.5) w = refractAir(w);
  float mass = 1.0 / ((uBelow > 0.5 ? abs(w.y) + 0.12 : max(w.y, 0.0)) + 0.05);
  float vis = uLimit - (data.x + uAir * 0.14 * (mass - 1.0));
  vColor = starColor(data.y);
  if (vis <= 0.0) { gl_Position = vec4(9.0, 9.0, 9.0, 1.0); gl_PointSize = 0.0; return; }
  float seed = fract(data.z * 0.61803) * 6.283;
  float tw = sin(uTime * 7.3 + seed) * sin(uTime * 11.9 + seed * 3.1) + 0.5 * sin(uTime * 19.0 + seed * 7.0);
  float amp = uTwinkle * uAir * clamp(mass * 0.05, 0.04, 0.5);
  vPower = clamp(vis * 0.42, 0.0, 1.0) * (0.45 + 0.26 * vis) * max(0.15, 1.0 + amp * tw) * uGain;
  vColor = mix(vColor, vColor * (1.0 + 0.8 * amp * vec3(sin(uTime * 9.0 + seed), sin(uTime * 9.0 + seed + 2.1), sin(uTime * 9.0 + seed + 4.2))), step(4.0, vis));
  vColor *= mix(vec3(1.0), exp(-vec3(0.01, 0.03, 0.07) * (mass - 1.0)), uAir);
  vSize = uTrail > 0.5 ? (1.8 + 0.22 * vis) * uDpr : (3.4 + 0.95 * vis + 0.27 * vis * vis) * uDpr;
  gl_PointSize = vSize;
  gl_Position = project(w);
}
`;
export const STAR_FRAG = /* glsl */ `
varying vec3 vColor; varying float vPower, vSize;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p);
  if (r > 1.0) discard;
  float px = r * vSize * 0.5, edge = 1.0 - smoothstep(0.55, 1.0, r);
  float core = exp(-px * px / (0.85 + vSize * vSize * 0.0042));
  float halo = 0.10 * exp(-px / (vSize * 0.11)) * smoothstep(6.0, 16.0, vSize);
  // Destello de cuatro puntas, como los del pelaje de Noctellia, solo en las más brillantes.
  float spike = smoothstep(16.0, 34.0, vSize) * 0.22 * (exp(-abs(p.x) * vSize * 0.9) * exp(-abs(p.y) * 5.0) + exp(-abs(p.y) * vSize * 0.9) * exp(-abs(p.x) * 5.0));
  vec3 c = mix(vColor, vec3(1.0), core * 0.45);
  gl_FragColor = vec4((c * core * 1.5 + vColor * (halo + spike) * edge) * vPower, 1.0);
}
`;

export const LINE_VERT = /* glsl */ `
${PROJECTION}
attribute vec3 a, b; attribute vec4 tint; attribute float key;
uniform mat3 uFrame; uniform vec2 uPx; uniform float uWidth, uAir, uFocus, uFade, uThin;
varying vec4 vTint; varying float vSide;
void main() {
  vec3 wa = uFrame * a, wb = uFrame * b;
  if (uAir > 0.5) { wa = refractAir(wa); wb = refractAir(wb); }
  vec4 pa = project(wa), pb = project(wb);
  vTint = tint; vTint.a *= uFade * uThin;
  float focused = step(0.5, uFocus) * step(abs(key - uFocus), 0.5);
  if (uFocus > 0.5) vTint.a *= mix(0.45, 2.4, focused);
  if (pa.x > 8.0 || pb.x > 8.0) { gl_Position = vec4(9.0, 9.0, 9.0, 1.0); return; }
  vec2 dir = (pb.xy - pa.xy) * uPx; float len = length(dir); dir = len > 1e-4 ? dir / len : vec2(1.0, 0.0);
  vec2 n = vec2(-dir.y, dir.x); vSide = position.y;
  float wide = (uWidth * (1.0 + focused) + 1.5) * uThin;
  gl_Position = vec4(mix(pa.xy, pb.xy, position.x) + n * position.y * wide / uPx, 0.0, 1.0);
}
`;
export const LINE_FRAG = `varying vec4 vTint; varying float vSide; void main() { float e = 1.0 - smoothstep(0.35, 1.0, abs(vSide)); gl_FragColor = vec4(vTint.rgb * vTint.a * e, 1.0); }`;

// Objetos difusos: dibujados por tipo con ruido, a su tamaño real.
export const DEEP_VERT = /* glsl */ `
${PROJECTION}
attribute vec3 center, right; attribute vec4 info; // radio, proporción, tipo, magnitud
uniform mat3 uEqj; uniform float uAir, uMinRadius, uLimit;
varying vec2 vP; varying vec4 vInfo; varying float vVis;
void main() {
  vec3 up = cross(center, right);
  float r = max(info.x, uMinRadius);
  vec3 w = normalize(center + (right * position.x + up * position.y) * tan(r));
  w = uEqj * w; if (uAir > 0.5) w = refractAir(w);
  vP = position.xy; vInfo = info;
  vVis = clamp((uLimit - info.w + 1.5) * 0.3, 0.0, 1.0) * clamp(0.3 + info.x / uMinRadius, 0.3, 1.0) * mix(1.0, exp(-0.14 / (max(w.y, 0.0) + 0.05)), uAir);
  gl_Position = project(w);
}
`;
export const DEEP_FRAG = /* glsl */ `
varying vec2 vP; varying vec4 vInfo; varying float vVis;
${NOISE}
void main() {
  vec2 p = vP; float r = length(p); if (r > 1.0) discard;
  float seed = vInfo.w * 13.7 + vInfo.x * 900.0, edge = smoothstep(1.0, 0.55, r); vec3 c = vec3(0.0);
  int kind = int(vInfo.z + 0.5);
  if (kind == 0) { // cúmulo abierto
    c = vec3(0.45, 0.58, 1.0) * 0.05 * exp(-r * 3.0);
  } else if (kind == 1) { // cúmulo globular
    float g = step(0.80, hash3(vec3(floor(p * 34.0), seed))) * exp(-r * 3.2);
    c = vec3(1.0, 0.88, 0.68) * (0.55 * exp(-r * 6.0) + 0.55 * g);
  } else if (kind == 2) { // nebulosa de emisión
    float n = fbm(vec3(p * 2.6, seed), 6), f = fbm(vec3(p * 7.0 + n * 3.0, seed + 3.0), 5);
    float m = exp(-r * r * 3.0) * smoothstep(0.28, 0.75, n + 0.25 * (1.0 - r));
    c = mix(vec3(1.0, 0.24, 0.42), vec3(0.45, 0.68, 1.0), smoothstep(0.4, 0.7, f)) * m * (0.35 + 1.1 * f) + vec3(0.9, 0.95, 1.0) * 0.5 * exp(-r * 13.0);
  } else if (kind == 3) { // nebulosa planetaria
    float n = fbm(vec3(p * 5.0, seed), 4);
    c = mix(vec3(0.25, 0.9, 0.85), vec3(1.0, 0.35, 0.3), smoothstep(0.35, 0.65, r)) * (0.8 * exp(-pow((r - 0.42) * 7.0, 2.0)) + 0.2 * exp(-r * 4.0)) * (0.6 + n);
  } else if (kind == 4) { // galaxia
    vec2 q = vec2(p.x, p.y / max(vInfo.y, 0.18)); float rr = length(q), an = atan(q.y, q.x);
    float arms = 0.55 + 0.45 * sin(2.0 * an - 9.0 * sqrt(rr) + seed), n = fbm(vec3(q * 6.0, seed), 5);
    c = vec3(1.0, 0.84, 0.62) * 0.8 * exp(-rr * 9.0) + vec3(0.55, 0.68, 1.0) * 0.34 * exp(-rr * 3.0) * mix(1.0, arms * (0.5 + n), smoothstep(0.08, 0.3, rr));
  } else { // Nubes de Magallanes
    float n = fbm(vec3(p * 3.0, seed), 6), b = exp(-pow(length(vec2(p.x, p.y * 2.6)) * 2.4, 2.0));
    c = vec3(0.72, 0.78, 1.0) * (0.055 * exp(-r * r * 4.5) * smoothstep(0.25, 0.75, n) * 1.6 + 0.085 * b * (0.3 + n)) + vec3(1.0, 0.3, 0.45) * 0.06 * smoothstep(0.62, 0.8, fbm(vec3(p * 8.0, 4.0), 4)) * exp(-r * r * 5.0);
  }
  gl_FragColor = vec4(c * edge * vVis, 1.0);
}
`;

// Sol, Luna y planetas como esferas reales vistas desde lejos.
export const BODY_VERT = /* glsl */ `
${PROJECTION}
uniform mat3 uEqj; uniform vec3 uDir, uRight, uUp; uniform float uRadius, uExtent, uAir;
varying vec2 vP; varying float vAlt;
void main() {
  vP = position.xy * uExtent;
  vec3 w = uEqj * normalize(uDir + (uRight * vP.x + uUp * vP.y) * tan(uRadius));
  if (uAir > 0.5) w = refractAir(w);
  vAlt = w.y;
  gl_Position = project(w);
}
`;
export const BODY_FRAG = /* glsl */ `
varying vec2 vP; varying float vAlt;
${NOISE}
uniform vec3 uDir, uRight, uUp, uToSun; uniform mat3 uAxes; uniform int uKind;
uniform float uPixel, uPower, uAir, uTime; uniform sampler2D uMoonMap;
uniform vec3 uTransmit; uniform float uCover; uniform vec4 uBlock; uniform float uRadius;
vec3 surface(vec3 n, out float rough) {
  vec3 b = n * uAxes; float lat = asin(clamp(b.z, -1.0, 1.0)), lon = atan(b.y, b.x); rough = 0.0;
  if (uKind == 1) {
    vec2 uv = vec2(lon / 6.28318530718 + 0.5, lat / 3.14159265 + 0.5);
    vec3 c = textureGrad(uMoonMap, uv, vec2(uPixel * 0.12, 0.0), vec2(0.0, uPixel * 0.2)).rgb; rough = 1.0;
    return pow(c, vec3(2.5)) * 1.9;
  }
  if (uKind == 2) return vec3(0.52, 0.47, 0.43) * (0.5 + fbm(b * 9.0, 6));
  if (uKind == 3) return mix(vec3(1.0, 0.93, 0.75), vec3(0.93, 0.80, 0.56), fbm(vec3(lon, lat * 5.0, 1.0) + fbm(b * 2.0, 3), 4));
  if (uKind == 4) {
    vec3 c = mix(vec3(0.86, 0.42, 0.20), vec3(0.36, 0.17, 0.11), smoothstep(0.42, 0.66, fbm(b * 2.6 + 3.0, 6)));
    return mix(c, vec3(0.96), smoothstep(1.24, 1.32, abs(lat) + 0.10 * vnoise(b * 9.0)));
  }
  if (uKind == 5) {
    float w = fbm(vec3(b.xy * 5.0, b.z * 18.0), 5) - 0.5, y = lat + w * 0.045;
    float bands = 0.5 + 0.5 * sin(y * 24.0 + 1.6 * sin(y * 7.0));
    vec3 c = mix(vec3(0.95, 0.87, 0.74), vec3(0.66, 0.41, 0.26), smoothstep(0.45, 0.9, bands) * exp(-pow(abs(lat) - 0.22, 2.0) * 9.0));
    c = mix(c, vec3(0.60, 0.55, 0.52), smoothstep(0.7, 1.3, abs(lat)));
    vec2 s = vec2(lon - 1.0, (lat + 0.38) * 1.9); return mix(c, vec3(0.80, 0.30, 0.17), smoothstep(0.24, 0.12, length(s)));
  }
  if (uKind == 6) return mix(vec3(0.97, 0.87, 0.64), vec3(0.80, 0.66, 0.44), 0.5 + 0.5 * sin(lat * 26.0 + 0.5 * vnoise(b * 4.0)));
  if (uKind == 7) return vec3(0.62, 0.88, 0.92);
  return vec3(0.30, 0.46, 0.95) * (0.8 + 0.5 * fbm(vec3(lon, lat * 6.0, 2.0), 4));
}
void main() {
  float r = length(vP), aa = max(uPixel, 0.0005), disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r), alpha = disc; vec3 col = vec3(0.0);
  float z = sqrt(max(0.0, 1.0 - r * r)); vec3 n = normalize(uRight * vP.x + uUp * vP.y - uDir * z);
  if (uKind == 0) {
    float g = 0.9 + 0.2 * fbm(vec3(vP * 26.0, uTime * 0.05), 4);
    col = vec3(1.0, 0.86, 0.62) * (0.35 + 0.65 * pow(z, 0.55)) * g;
    // Eclipse solar: de día los astros solo suman luz, así que el Sol se recorta donde lo tapa la Luna.
    float gap = length(normalize(uDir + (uRight * vP.x + uUp * vP.y) * tan(uRadius)) - uBlock.xyz), soft = aa * uRadius; alpha *= smoothstep(uBlock.w - soft, uBlock.w + soft, gap);
  } else {
    float rough, nl; vec3 alb = surface(n, rough); nl = dot(n, uToSun);
    // La Luna casi no se oscurece hacia el borde; los planetas con atmósfera sí.
    float lit = mix(smoothstep(-0.02, 0.05, nl) * max(nl, 0.0), smoothstep(-0.01, 0.10, nl) * pow(max(nl, 0.0), 0.45), rough);
    col = alb * (lit + (uKind == 1 ? vec3(0.0045, 0.006, 0.0085) : vec3(0.0)));
  }
  if (uKind == 6) { // anillos de Saturno
    vec3 pole = uAxes[2]; float dn = dot(uDir, pole);
    float t = (vP.x * dot(uRight, pole) + vP.y * dot(uUp, pole)) / (abs(dn) < 0.004 ? 0.004 : dn);
    vec3 q = uRight * vP.x + uUp * vP.y - uDir * t; float rr = length(q);
    float ring = smoothstep(1.235, 1.26, rr) * smoothstep(2.27, 2.25, rr);
    float tone = 0.45 + 0.5 * vnoise(vec3(rr * 26.0, 0.0, 0.0)) + 0.1 * vnoise(vec3(rr * 90.0, 3.0, 0.0));
    float dens = ring * (rr < 1.52 ? 0.30 : 0.92) * (1.0 - 0.92 * smoothstep(1.94, 1.96, rr) * smoothstep(2.04, 2.02, rr));
    float shade = dot(q, uToSun) < 0.0 && length(q - uToSun * dot(q, uToSun)) < 1.0 ? 0.08 : 1.0;
    float front = (r < 1.0 && t < z) ? 0.0 : 1.0; dens *= front;
    col = mix(col * alpha, vec3(0.93, 0.82, 0.62) * tone * shade, dens); alpha = max(alpha, dens);
  } else col *= alpha;
  if (alpha < 0.002) discard;
  gl_FragColor = vec4(col * uPower * uTransmit, alpha * uCover);
}
`;

// Montañas y lago. En la pasada reflejada solo dibuja montañas.
export const GROUND_FRAG = /* glsl */ `
#ifdef LITE
#define DETAIL 3
#define TAPS 2
#else
#define DETAIL 5
#define TAPS 5
#endif
varying vec2 vUv;
${PROJECTION}${NOISE}${SKY_LUT}${RIDGES}
uniform sampler2D uReflection; uniform vec3 uSun, uMoonDir; uniform vec2 uRes;
uniform float uExposure, uSunLight, uMoonLight, uTime, uCity, uNight, uOpacity;
uniform vec3 uSunTint; uniform float uChart;
void main() {
  vec3 w = unproject(vUv * 2.0 - 1.0);
  float el = asin(clamp(w.y, -1.0, 1.0)); vec2 c = normalize(w.xz + 1e-6);
  float px = fwidth(el);
  if (el > 0.19) discard;
  vec3 horizon = skyAt(normalize(vec3(w.x, 0.035, w.z))) * uExposure;
  vec3 amb = skyAt(vec3(0.0, 1.0, 0.0)) * uExposure;
  vec3 col = vec3(0.0); float alpha = 0.0;
  if (el > -0.001 || uMirror < 0.0) {
    for (int i = 0; i < 3; i++) {
      float h = ridge(c, i), cover = smoothstep(h + px, h - px, el);
      if (cover < 0.001) continue;
      vec3 q = vec3(c * 34.0, el * 62.0 + float(i) * 9.0);
      float tex = fbm(q, DETAIL), dh = (tex - fbm(q + vec3(-c.y, 0.0, c.x).xzy * 0.35 + vec3(0.0, 0.0, 0.3), DETAIL)) * 2.6;
      vec3 n = normalize(vec3(-c.x, 0.7, -c.y) + vec3(c.y, 0.0, -c.x) * (dh * 1.6 + (tex - 0.5) * 2.2));
      float snow = i < 2 ? smoothstep(0.045, 0.075, el + (tex - 0.5) * 0.05) : 0.0;
      vec3 alb = mix(mix(vec3(0.17, 0.15, 0.17), vec3(0.09, 0.11, 0.08), float(i) * 0.5), vec3(0.72, 0.75, 0.82), snow * 0.85);
      vec3 lit = alb * (uSunTint * uSunLight * max(dot(n, uSun), 0.0) + amb * 0.9 + horizon * 0.10
        + vec3(0.6, 0.7, 1.0) * uMoonLight * max(dot(n, uMoonDir), 0.0) + vec3(0.0028, 0.0028, 0.0060) * uNight);
      float haze = mix(0.50, 0.08, float(i) * 0.5) * exp(-max(el, 0.0) * 9.0);
      vec3 air = horizon + vec3(0.19, 0.115, 0.075) * uCity * uNight * 0.5;
      col = mix(col, mix(lit, air, haze), cover); alpha = max(alpha, cover);
    }
  }
  if (el <= 0.0 && uMirror > 0.0) {
    float dist = 1.0 / max(-w.y, 0.002); vec2 q = w.xz * dist * 2.4;
    float calm = 1.0 / (1.0 + dist * 0.05);
    float n1 = vnoise(vec3(q * 1.3, uTime * 0.35)) + 0.5 * vnoise(vec3(q * 3.7 + 9.0, uTime * 0.6)), n2 = vnoise(vec3(q * 1.1 + 40.0, uTime * 0.3)) + 0.5 * vnoise(vec3(q * 3.1, uTime * 0.55));
    vec2 rip = (vec2(n1, n2) - 0.75) * calm * uScale * vec2(0.012, 0.045);
    vec3 refl = vec3(0.0);
    for (int i = 0; i < TAPS; i++) { vec2 o = rip * (0.5 + float(i) * 1.4 / float(TAPS - 1)); refl += texture2D(uReflection, clamp(vUv + vec2(o.x / uAspect, o.y), 0.001, 0.999)).rgb; }
    refl /= float(TAPS);
    float fres = 0.30 + 0.62 * pow(1.0 - clamp(-w.y, 0.0, 1.0), 4.0);
    vec3 water = refl * fres * vec3(0.86, 0.93, 1.0) + amb * vec3(0.018, 0.035, 0.05) + vec3(0.0006, 0.0008, 0.0018) * uNight;
    float a = smoothstep(px, -px, el); col = mix(col, water, a); alpha = max(alpha, a);
    col = mix(col, vec3(0.0044, 0.0033, 0.024) + amb * 0.10, uChart * a);
    // Franja de bruma en la orilla opuesta.
    col += horizon * 0.10 * exp(-abs(el) * 90.0);
  }
  // En el mapa, el horizonte es un círculo nítido.
  float rim = uChart * smoothstep(px * 2.6, px * 0.8, abs(el)); col = mix(col, vec3(0.42, 0.30, 0.78), rim); alpha = max(alpha, rim);
  gl_FragColor = vec4(col * alpha * uOpacity, alpha * uOpacity);
}
`;

export const TRAIL_FRAG = `varying vec2 vUv; uniform sampler2D uTrailMap; void main() { gl_FragColor = vec4(texture2D(uTrailMap, vUv).rgb, 1.0); }`;

// Mezcla final: curva fílmica, binoculares, modo de luz roja y tramado contra el bandeado.
export const FINAL_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uScene; uniform vec2 uRes; uniform float uBino, uRed, uTime, uFlash;
vec3 film(vec3 x) { x *= 0.9; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * vec2(uRes.x / uRes.y, 1.0);
  float d = min(length(p - vec2(0.30, 0.0)), length(p + vec2(0.30, 0.0)));
  vec3 c = texture2D(uScene, vUv).rgb;
  if (uBino > 0.001) {
    float rim = smoothstep(0.84, 0.90, d);
    c *= mix(1.0, 1.0 - rim, uBino);
    c += uBino * vec3(0.30, 0.16, 0.62) * 0.10 * exp(-pow((d - 0.875) * 34.0, 2.0));
  }
  c *= 1.0 - 0.16 * pow(length(vUv - 0.5) * 1.25, 3.0);
  c = srgb(film(c)) + uFlash;
  if (uRed > 0.5) c = vec3(dot(c, vec3(0.35, 0.45, 0.35)), 0.0, 0.0);
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy + mod(uTime * 60.0, 64.0) * 5.588, vec2(0.06711056, 0.00583715))));
  gl_FragColor = vec4(c + (n - 0.5) / 255.0, 1.0);
}
`;
