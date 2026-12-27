// Fragmentos GLSL compartidos.
export const PROJECTION = /* glsl */ `
uniform mat3 uView;
uniform float uScale, uAspect, uMirror;
const float PI = 3.14159265359;
// Proyección estereográfica: conserva formas y permite ver más de 180 grados.
vec4 project(vec3 w) {
  w.y *= uMirror;
  vec3 v = uView * w;
  float d = 1.0 - v.z;
  if (d < 0.14) return vec4(9.0, 9.0, 9.0, 1.0);
  vec2 p = v.xy * (2.0 / d) * uScale;
  return vec4(p.x / uAspect, p.y, 0.0, 1.0);
}
vec3 unproject(vec2 ndc) {
  vec2 q = vec2(ndc.x * uAspect, ndc.y) / (2.0 * uScale);
  float r2 = dot(q, q);
  vec3 v = vec3(2.0 * q, r2 - 1.0) / (1.0 + r2);
  vec3 w = v * uView;
  w.y *= uMirror;
  return w;
}
vec3 refractAir(vec3 d) {
  float alt = degrees(asin(clamp(d.y, -1.0, 1.0)));
  float h = max(alt, -1.0);
  float r = 1.02 / tan(radians(h + 10.3 / (h + 5.11))) / 60.0;
  if (alt < -1.0) r *= (alt + 90.0) / 89.0;
  float a = radians(min(alt + r, 90.0));
  float c = length(d.xz);
  return c < 1e-5 ? d : vec3(d.x / c * cos(a), sin(a), d.z / c * cos(a));
}
`;

export const NOISE = /* glsl */ `
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p, int oct) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < oct; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
`;

// Lectura de la tabla de atmósfera (azimut, altura con más resolución en el horizonte).
export const SKY_LUT = /* glsl */ `
uniform sampler2D uSky;
vec3 skyAt(vec3 d) {
  float el = asin(clamp(d.y, -1.0, 1.0)) / 1.57079632679;
  float v = 0.5 + 0.5 * sign(el) * sqrt(abs(el));
  return textureLod(uSky, vec2(atan(d.x, -d.z) / 6.28318530718 + 0.5, v), 0.0).rgb;
}
`;

// Dispersión de Rayleigh y Mie más absorción de ozono, integradas por marcha de rayos.
export const ATMOSPHERE_FRAG = /* glsl */ `
#ifdef LITE
#define STEPS 32
#define LIGHT 8
#else
#define STEPS 72
#define LIGHT 16
#endif
varying vec2 vUv;
uniform vec3 uSun, uMoon;
uniform float uSunPower, uMoonPower, uHaze; uniform vec3 uGrade;
const float R0 = 6360e3, R1 = 6460e3;
const vec3 BR = vec3(5.802e-6, 13.558e-6, 33.1e-6);
const vec3 BO = vec3(0.65e-6, 1.881e-6, 0.085e-6);
vec2 sphere(vec3 o, vec3 d, float r) {
  float b = dot(o, d), c = dot(o, o) - r * r, h = b * b - c;
  return h < 0.0 ? vec2(-1.0, -1.0) : vec2(-b - sqrt(h), -b + sqrt(h));
}
vec3 density(float h) { return vec3(exp(-h / 8000.0), exp(-h / 1200.0) * uHaze, max(0.0, 1.0 - abs(h - 25000.0) / 15000.0)); }
vec3 extinction(vec3 od) { return exp(-(BR * od.x + 4.44e-6 * od.y + BO * od.z)); }
vec3 lightDepth(vec3 p, vec3 l) {
  float t = sphere(p, l, R1).y, dt = t / float(LIGHT); vec3 od = vec3(0.0);
  for (int i = 0; i < LIGHT; i++) od += density(max(0.0, length(p + l * (float(i) + 0.5) * dt) - R0)) * dt;
  return od;
}
void main() {
  float az = (vUv.x - 0.5) * 6.28318530718, s = vUv.y * 2.0 - 1.0, el = sign(s) * s * s * 1.57079632679;
  vec3 d = vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el));
  vec3 o = vec3(0.0, R0 + 500.0, 0.0);
  float t = sphere(o, d, R1).y; vec2 g = sphere(o, d, R0);
  if (g.x > 0.0) t = min(t, g.x);
  vec3 sum[2]; sum[0] = vec3(0.0); sum[1] = vec3(0.0);
  vec3 od = vec3(0.0); float prev = 0.0;
  for (int i = 0; i < STEPS; i++) {
    float f = (float(i) + 1.0) / float(STEPS), tn = t * f * f, dt = tn - prev; vec3 p = o + d * (prev + dt * 0.5); prev = tn;
    vec3 dn = density(max(0.0, length(p) - R0)) * dt; od += dn;
    for (int k = 0; k < 2; k++) {
      vec3 l = k == 0 ? uSun : uMoon;
      float mu = dot(d, l), pr = 0.0596831 * (1.0 + mu * mu);
      const float G = 0.8;
      float pm = 0.1193662 * ((1.0 - G * G) * (1.0 + mu * mu)) / ((2.0 + G * G) * pow(1.0 + G * G - 2.0 * G * mu, 1.5));
      vec2 sh = sphere(p, l, R0);
      float lit = sh.x > 0.0 ? 0.0 : 1.0;
      vec3 tr = extinction(od + lightDepth(p, l)) * lit;
      // Término isótropo que aproxima la dispersión múltiple.
      vec3 multi = extinction(od) * smoothstep(-0.09, 0.30, l.y) * mix(vec3(0.75, 0.9, 1.1), exp(-vec3(0.028, 0.062, 0.135) / (max(l.y, 0.0) + 0.07)), 0.55) * 0.012;
      sum[k] += (BR * dn.x * (tr * pr + multi) + 3.996e-6 * dn.y * (tr * pm + multi));
    }
  }
  gl_FragColor = vec4(sum[0] * uSunPower * uGrade + sum[1] * uMoonPower, 1.0);
}
`;

export const RIDGES = /* glsl */ `
// Altura (en radianes) del perfil de montaña para un azimut; layer 0 es la más lejana.
float ridge(vec2 c, int layer) {
  float k = float(layer);
  vec3 p = vec3(c * (1.7 + k * 1.1) + k * 7.3, k * 3.7);
  float big = vnoise(p), m = 0.0, a = 0.5; vec3 q = p * 2.6;
  for (int i = 0; i < 6; i++) { m += a * (1.0 - abs(2.0 * vnoise(q) - 1.0)); q = q * 2.1 + 5.3; a *= 0.48; }
  return max(0.0, radians(mix(7.2, 1.5, k * 0.5)) * (0.25 + big) * m - radians(0.25 + k * 0.35));
}
`;
