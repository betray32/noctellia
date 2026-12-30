// Cálculos astronómicos. Sin DOM ni WebGL, para poder probarlos con node --test.
// Marco "mundo": +X este, +Y cenit, -Z norte. Las direcciones son vectores unitarios.
import * as A from 'astronomy-engine';

export type Vec3 = [number, number, number];
export interface Place { name: string; detail: string; lat: number; lon: number; tz: string; gps?: boolean; /** Deducida de la zona horaria: se vuelve a calcular en cada inicio. */ guess?: boolean }

export const DEG = Math.PI / 180;
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const normalize = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Interpolación lineal en una tabla ordenada de pares [x, y]. */
export function table(points: number[][], x: number) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) if (x <= points[i][0]) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return points[points.length - 1][1];
}

export const radec = (raDeg: number, dec: number): Vec3 =>
  [Math.cos(dec * DEG) * Math.cos(raDeg * DEG), Math.cos(dec * DEG) * Math.sin(raDeg * DEG), Math.sin(dec * DEG)];
export const fromAltAz = (alt: number, az: number): Vec3 =>
  [Math.sin(az * DEG) * Math.cos(alt * DEG), Math.sin(alt * DEG), -Math.cos(az * DEG) * Math.cos(alt * DEG)];
export const toAltAz = (d: Vec3) => ({ alt: Math.asin(clamp(d[1], -1, 1)) / DEG, az: (Math.atan2(d[0], -d[2]) / DEG + 360) % 360 });

/** Refracción atmosférica en grados para una altura verdadera. Igual que en el shader. */
export function refraction(alt: number) {
  const h = Math.max(alt, -1);
  const r = 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * DEG) / 60;
  return alt < -1 ? (r * (alt + 90)) / 89 : r;
}
export function refract(d: Vec3): Vec3 {
  const { alt, az } = toAltAz(d);
  return fromAltAz(Math.min(90, alt + refraction(alt)), az);
}

const observer = (p: { lat: number; lon: number }) => new A.Observer(p.lat, p.lon, 0);

/** Matriz 3x3 por filas que lleva coordenadas J2000 al marco mundo. */
export function skyMatrix(ms: number, p: { lat: number; lon: number }): Vec3[] {
  const r = A.Rotation_EQJ_HOR(new Date(ms), observer(p)).rot;
  return [
    [-r[0][1], -r[1][1], -r[2][1]],
    [r[0][2], r[1][2], r[2][2]],
    [-r[0][0], -r[1][0], -r[2][0]],
  ];
}
export const apply = (m: Vec3[], v: Vec3): Vec3 => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];

export type BodyId = 'Sun' | 'Moon' | 'Mercury' | 'Venus' | 'Mars' | 'Jupiter' | 'Saturn' | 'Uranus' | 'Neptune';
export const BODIES: BodyId[] = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
const RADIUS_KM: Record<BodyId, number> = { Sun: 695700, Moon: 1737.4, Mercury: 2439.7, Venus: 6051.8, Mars: 3389.5, Jupiter: 69911, Saturn: 58232, Uranus: 25362, Neptune: 24622 };

export interface BodyState {
  id: BodyId;
  /** Dirección J2000 vista desde el lugar. */ dir: Vec3;
  /** Dirección J2000 desde el astro hacia el Sol. */ toSun: Vec3;
  /** Ejes del astro (meridiano cero, este, polo norte) en J2000. */ axes: Vec3[];
  distAU: number; radius: number; mag: number; lit: number;
}

function axesOf(id: BodyId, t: A.AstroTime): Vec3[] {
  const ax = A.RotationAxis(id as A.Body, t);
  const n: Vec3 = [ax.north.x, ax.north.y, ax.north.z];
  const ra = ax.ra * 15 * DEG, w = ax.spin * DEG;
  const q: Vec3 = [-Math.sin(ra), Math.cos(ra), 0], e = cross(n, q);
  const x = q.map((v, i) => v * Math.cos(w) + e[i] * Math.sin(w)) as Vec3;
  return [x, cross(n, x), n];
}

export function bodyState(id: BodyId, ms: number, p: { lat: number; lon: number }): BodyState {
  const t = A.MakeTime(new Date(ms));
  const v = A.Equator(id as A.Body, t, observer(p), false, true).vec;
  const s = A.GeoVector(A.Body.Sun, t, true);
  const ill = A.Illumination(id as A.Body, t);
  const dist = v.Length();
  return {
    id, dir: normalize([v.x, v.y, v.z]), toSun: id === 'Sun' ? [0, 0, 1] : normalize([s.x - v.x, s.y - v.y, s.z - v.z]),
    axes: axesOf(id, t), distAU: dist, radius: Math.asin(RADIUS_KM[id] / A.KM_PER_AU / dist), mag: ill.mag, lit: ill.phase_fraction,
  };
}

/** Las cuatro lunas galileanas como direcciones J2000. */
export function galileanMoons(ms: number, jupiter: BodyState) {
  const m = A.JupiterMoons(new Date(ms - jupiter.distAU * 499.005 * 1000));
  const c = jupiter.dir.map((x) => x * jupiter.distAU) as Vec3;
  return ([['Ío', m.io, 5.0], ['Europa', m.europa, 5.3], ['Ganímedes', m.ganymede, 4.6], ['Calisto', m.callisto, 5.7]] as const)
    .map(([name, s, mag]) => ({ name, mag, dir: normalize([c[0] + s.x, c[1] + s.y, c[2] + s.z]) }));
}

/** Posición rápida del Sol (error menor a 0,02°), para curvas y mapas con miles de puntos. */
export function sunAltAz(ms: number, lat: number, lon: number) {
  const n = ms / 86400000 + 2440587.5 - 2451545;
  const g = (357.528 + 0.9856003 * n) * DEG;
  const l = (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
  const e = (23.439 - 4e-7 * n) * DEG;
  const dec = Math.asin(Math.sin(e) * Math.sin(l));
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
  const h = (280.46062 + 360.98564737 * n + lon) * DEG - ra;
  const la = lat * DEG;
  const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(h));
  const az = Math.atan2(-Math.sin(h) * Math.cos(dec), Math.cos(la) * Math.sin(dec) - Math.sin(la) * Math.cos(dec) * Math.cos(h));
  return { alt: alt / DEG, az: (az / DEG + 360) % 360 };
}
export function altAz(id: BodyId, ms: number, p: { lat: number; lon: number }) {
  const t = new Date(ms), o = observer(p);
  const e = A.Equator(id as A.Body, t, o, true, true);
  const h = A.Horizon(t, o, e.ra, e.dec);
  return { alt: h.altitude, az: h.azimuth };
}

// ---------- Hora local ----------
const formats = new Map<string, Intl.DateTimeFormat>();
function parts(ms: number, tz: string) {
  let f = formats.get(tz);
  if (!f) formats.set(tz, f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
  const o: Record<string, number> = {};
  for (const p of f.formatToParts(ms)) if (p.type !== 'literal') o[p.type] = +p.value;
  return o;
}
export const tzOffset = (ms: number, tz: string) => {
  const p = parts(ms, tz);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
};
/** Instante UTC de una fecha y hora civil. Acepta días fuera de rango, como Date.UTC. */
export function localToUtc(y: number, m: number, d: number, h: number, tz: string) {
  return wallToUtc(Date.UTC(y, m - 1, d, h), tz);
}
/** `wall` es la hora del reloj escrita como si fuera UTC. Si esa hora no existe por el cambio de hora, vale la primera que sigue. */
function wallToUtc(wall: number, tz: string) {
  const guess = wall - tzOffset(wall, tz), ms = wall - tzOffset(guess, tz);
  return ms + tzOffset(ms, tz) === wall ? ms : Math.max(ms, guess);
}
/** La misma hora del reloj en otra fecha. Sumar 24 h no sirve: hay días de 23 y de 25 horas. */
export function sameClock(ms: number, y: number, m: number, d: number, tz: string) {
  const p = parts(ms, tz);
  return wallToUtc(Date.UTC(y, m - 1, d, p.hour, p.minute, p.second), tz) + (((ms % 1000) + 1000) % 1000);
}
export function shiftDays(ms: number, n: number, tz: string) { const { y, m, d } = localDate(ms, tz); return sameClock(ms, y, m, d + n, tz); }
export function localDate(ms: number, tz: string) { const p = parts(ms, tz); return { y: p.year, m: p.month, d: p.day }; }
export function dayBounds(ms: number, tz: string): [number, number] {
  const { y, m, d } = localDate(ms, tz);
  return [localToUtc(y, m, d, 0, tz), localToUtc(y, m, d + 1, 0, tz)];
}

// ---------- El día del Sol ----------
export type Phase = 'night' | 'twilight' | 'blue' | 'golden' | 'day';
/** Hora azul: de -6° a -4°. Hora dorada: de -4° a 6°. */
export const phaseOf = (alt: number): Phase => (alt < -12 ? 'night' : alt < -6 ? 'twilight' : alt < -4 ? 'blue' : alt < 6 ? 'golden' : 'day');

export interface SunDay {
  start: number; end: number; rise: number | null; set: number | null; noon: number; noonAlt: number; daylight: number;
  morning: { blue: number | null; golden: number | null; end: number | null };
  evening: { golden: number | null; blue: number | null; end: number | null; night: number | null };
}
export function sunDay(ms: number, p: Place): SunDay {
  const [start, end] = dayBounds(ms, p.tz), o = observer(p);
  const alt = (dir: number, a: number) => {
    const t = A.SearchAltitude(A.Body.Sun, o, dir, new Date(start), 1.1, a)?.date.getTime() ?? null;
    return t !== null && t < end ? t : null;
  };
  const edge = (dir: number) => {
    const t = A.SearchRiseSet(A.Body.Sun, o, dir, new Date(start), 1.1)?.date.getTime() ?? null;
    return t !== null && t < end ? t : null;
  };
  const noonEv = A.SearchHourAngle(A.Body.Sun, o, 0, new Date(start), 1);
  const rise = edge(1), set = edge(-1), noon = noonEv.time.date.getTime(), noonAlt = noonEv.hor.altitude;
  // Cuando el Sol cruza la medianoche civil (latitudes altas) la resta simple no sirve: se mide por muestreo.
  let daylight = rise !== null && set !== null && set > rise ? set - rise : 0;
  if (!daylight) for (let t = start; t < end; t += 60000) if (sunAltAz(t, p.lat, p.lon).alt > -0.833) daylight += 60000;
  return {
    start, end, rise, set, noon, noonAlt, daylight,
    morning: { blue: alt(1, -6), golden: alt(1, -4), end: alt(1, 6) },
    evening: { golden: alt(-1, 6), blue: alt(-1, -4), end: alt(-1, -6), night: alt(-1, -18) },
  };
}

export function riseSet(id: BodyId, ms: number, p: Place) {
  const o = observer(p);
  const f = (dir: number) => A.SearchRiseSet(id as A.Body, o, dir, new Date(ms), 1.5)?.date.getTime() ?? null;
  return { rise: f(1), set: f(-1) };
}
export const moonAge = (ms: number) => A.MoonPhase(new Date(ms));
export function moonPhaseName(angle: number) {
  const names = ['Luna nueva', 'Luna creciente', 'Cuarto creciente', 'Gibosa creciente', 'Luna llena', 'Gibosa menguante', 'Cuarto menguante', 'Luna menguante'];
  const a = ((angle % 360) + 360) % 360;
  for (const [i, c] of [[0, 0], [2, 90], [4, 180], [6, 270], [0, 360]]) if (Math.abs(a - c) < 7) return names[i];
  return names[Math.floor(a / 90) * 2 + 1];
}
export function seasons(year: number) {
  const s = A.Seasons(year);
  return { mar: s.mar_equinox.date.getTime(), jun: s.jun_solstice.date.getTime(), sep: s.sep_equinox.date.getTime(), dec: s.dec_solstice.date.getTime() };
}

/** Ejes de la Tierra (lon 0, lon 90° E, polo norte) en un marco donde el Sol queda en +X y la eclíptica es el plano XZ. */
export function earthFrame(ms: number) {
  const t = A.MakeTime(new Date(ms));
  const lon = A.SunPosition(t).elon * DEG, eps = A.e_tilt(t).tobl * DEG, gst = A.SiderealTime(t) * 15 * DEG;
  const conv = (x: number, y: number, z: number): Vec3 => {
    const ey = y * Math.cos(eps) + z * Math.sin(eps), ez = -y * Math.sin(eps) + z * Math.cos(eps);
    return [x * Math.cos(lon) + ey * Math.sin(lon), ez, x * Math.sin(lon) - ey * Math.cos(lon)];
  };
  return [conv(Math.cos(gst), Math.sin(gst), 0), conv(-Math.sin(gst), Math.cos(gst), 0), conv(0, 0, 1)];
}

export const compass = (az: number) => ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'][Math.round(az / 45) % 8];
