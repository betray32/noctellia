// Predicciones de la Luna. Sin DOM ni WebGL, para poder probarlas con node --test.
import * as A from 'astronomy-engine';
import { altAz, dot, localDate, localToUtc, moonAge, type Place, type Vec3 } from '../astro.ts';

const MOON_KM = 1737.4, EARTH_KM = 6378.137, SUN_KM = 695700;
/** Una luna llena cuenta como superluna si ocurre a menos de esta distancia del centro de la Tierra. */
export const SUPERMOON_KM = 360000;

/** Sombra de la Tierra a la distancia de la Luna. Todo en radios lunares y ejes J2000. */
export interface Shadow { /** Del eje de la sombra al centro de la Luna. */ offset: Vec3; axis: Vec3; umbra: number; penumbra: number }
export function earthShadow(ms: number): Shadow | null {
  const t = A.MakeTime(new Date(ms)), m = A.GeoMoon(t), s = A.GeoVector(A.Body.Sun, t, true), sl = s.Length();
  const axis: Vec3 = [-s.x / sl, -s.y / sl, -s.z / sl], moon: Vec3 = [m.x, m.y, m.z], along = dot(moon, axis);
  if (along <= 0) return null;
  const k = A.KM_PER_AU / MOON_KM, earth = EARTH_KM * 1.01; // la atmósfera agranda un poco la sombra
  const slope = (r: number) => (along / sl) * r;
  return {
    axis, offset: moon.map((v, i) => (v - axis[i] * along) * k) as Vec3,
    umbra: (earth - slope(SUN_KM - EARTH_KM)) / MOON_KM, penumbra: (earth + slope(SUN_KM + EARTH_KM)) / MOON_KM,
  };
}
export function eclipseNow(s: Shadow | null): 'total' | 'partial' | null {
  if (!s) return null;
  const d = Math.hypot(...s.offset);
  return d + 1 <= s.umbra ? 'total' : d - 1 < s.umbra ? 'partial' : null;
}

export const PHASES = ['Luna nueva', 'Cuarto creciente', 'Luna llena', 'Cuarto menguante'];
export interface PhaseEvent { quarter: number; name: string; ms: number }
export function nextPhases(ms: number, count = 4): PhaseEvent[] {
  let q = A.SearchMoonQuarter(new Date(ms));
  return Array.from({ length: count }, (_, i) => { if (i) q = A.NextMoonQuarter(q); return { quarter: q.quarter, name: PHASES[q.quarter], ms: q.time.date.getTime() }; });
}

export const moonKm = (ms: number) => A.GeoMoon(new Date(ms)).Length() * A.KM_PER_AU;
export function nextSupermoon(ms: number): { ms: number; km: number } | null {
  let from: Date = new Date(ms);
  for (let i = 0; i < 30; i++) {
    const t = A.SearchMoonPhase(180, from, 40); if (!t) return null;
    const at = t.date.getTime(), km = moonKm(at); if (km < SUPERMOON_KM) return { ms: at, km };
    from = new Date(at + 86400000);
  }
  return null;
}

export type EclipseKind = 'total' | 'partial' | 'annular';
export interface Eclipse { kind: EclipseKind; /** Momento en que mejor se ve desde el lugar. */ ms: number }
/** Próximo eclipse lunar total o parcial que se ve desde el lugar. Los penumbrales casi no se notan y se omiten. */
export function nextLunarEclipse(ms: number, p: Place): Eclipse | null {
  // Se busca desde antes: la Luna puede salir ya eclipsada, después del máximo.
  let e = A.SearchLunarEclipse(new Date(ms - 4 * 3600000));
  for (let i = 0; i < 40; i++, e = A.NextLunarEclipse(e.peak)) {
    if (e.kind === A.EclipseKind.Penumbral) continue;
    const peak = e.peak.date.getTime(); if (peak < ms && altAz('Moon', peak, p).alt > 0) continue;
    // Desde el máximo hacia afuera: el primer instante con la Luna sobre el horizonte.
    for (let d = 0; d < e.sd_partial; d += 2) for (const at of [peak - d * 60000, peak + d * 60000]) {
      if (at >= ms && altAz('Moon', at, p).alt > 0) return { kind: d < e.sd_total ? 'total' : 'partial', ms: at };
    }
  }
  return null;
}
export function nextSolarEclipse(ms: number, p: Place): Eclipse | null {
  const o = new A.Observer(p.lat, p.lon, 0);
  let e = A.SearchLocalSolarEclipse(new Date(ms), o);
  for (let i = 0; i < 20; i++, e = A.NextLocalSolarEclipse(e.peak.time, o)) {
    const best = [e.peak, e.partial_begin, e.partial_end].find((x) => x.altitude > 0 && x.time.date.getTime() >= ms);
    if (best) return { kind: best === e.peak ? (e.kind as EclipseKind) : 'partial', ms: best.time.date.getTime() };
  }
  return null;
}

/** Hora local en la que se dibuja cada noche del calendario. */
export const NIGHT_HOUR = 21;
export interface MoonDay { day: number; ms: number; age: number; /** Fase principal que ocurre ese día. */ quarter: number | null }
export function moonMonth(y: number, m: number, tz: string): { lead: number; days: MoonDay[] } {
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate(), start = localToUtc(y, m, 1, 0, tz), end = localToUtc(y, m, count + 1, 0, tz);
  const quarters = new Map(nextPhases(start, 6).filter((q) => q.ms < end).map((q) => [localDate(q.ms, tz).d, q.quarter]));
  return {
    lead: (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, // la semana empieza el lunes
    days: Array.from({ length: count }, (_, i) => { const ms = localToUtc(y, m, i + 1, NIGHT_HOUR, tz); return { day: i + 1, ms, age: moonAge(ms), quarter: quarters.get(i + 1) ?? null }; }),
  };
}
/** Días de calendario entre dos instantes, según la hora local. */
export function daysBetween(a: number, b: number, tz: string) {
  const n = (ms: number) => { const { y, m, d } = localDate(ms, tz); return Date.UTC(y, m - 1, d) / 86400000; };
  return n(b) - n(a);
}

export function whenText(t: number, ms: number, tz: string) {
  const n = daysBetween(t, ms, tz);
  return n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : n < 60 ? `En ${n} días` : n < 700 ? `En ${Math.round(n / 30.44)} meses` : `En ${Math.round(n / 365.25)} años`;
}
/** Lo próximo que vale la pena contar en una línea: un eclipse cercano, o la siguiente luna nueva o llena. */
export function nextMoonEvent(ms: number, p: Place): { name: string; ms: number } {
  const e = nextLunarEclipse(ms, p); if (e && daysBetween(ms, e.ms, p.tz) <= 30) return { name: 'Eclipse de Luna', ms: e.ms };
  return nextPhases(ms, 2).find((q) => q.quarter % 2 === 0)!;
}

/** Contorno SVG de la parte iluminada, centrado en 0,0. Desde el hemisferio sur se ve al revés. */
export function litPath(age: number, r: number, south: boolean) {
  const a = ((age % 360) + 360) % 360, right = (a < 180) !== south, c = Math.cos((a * Math.PI) / 180), out = right ? 1 : 0;
  // El terminador es media elipse: en creciente recorta la mitad iluminada y en gibosa la agranda.
  return `M0 ${-r}A${r} ${r} 0 0 ${out} 0 ${r}A${(Math.abs(c) * r).toFixed(2)} ${r} 0 0 ${c > 0 ? 1 - out : out} 0 ${-r}Z`;
}
