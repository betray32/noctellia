// Qué noches conviene salir a observar: horas con el cielo cerrado y sin Luna.
import { altAz, dayBounds, shiftDays, sunAltAz, type Place } from '../astro.ts';

const STEP = 600000;
export interface Night { /** Mediodía local en que empieza la noche. */ noon: number; /** Tramo oscuro más largo, o null si no hay. */ from: number | null; to: number | null; dark: number }
/** El tramo más largo con el Sol bajo -18° y la Luna bajo el horizonte, entre un mediodía y el siguiente. */
export function nightOf(noon: number, p: Place): Night {
  const end = shiftDays(noon, 1, p.tz); let from: number | null = null, to: number | null = null, open: number | null = null;
  const close = (t: number) => { if (open !== null && t - open > (to ?? 0) - (from ?? 0)) { from = open; to = t; } open = null; };
  for (let t = noon; t < end; t += STEP) {
    if (sunAltAz(t, p.lat, p.lon).alt < -18 && altAz('Moon', t, p).alt < 0) open ??= t; else close(t);
  }
  close(end);
  return { noon, from, to, dark: from === null || to === null ? 0 : to - from };
}
/** Las próximas noches. De madrugada, la primera es la que está en curso. */
export function nextNights(ms: number, p: Place, count = 30): Night[] {
  const [start] = dayBounds(ms, p.tz), noon = start + 12 * 3600000, first = ms < noon ? shiftDays(noon, -1, p.tz) : noon;
  return Array.from({ length: count }, (_, i) => nightOf(shiftDays(first, i, p.tz), p));
}
/** Las mejores, en orden de fecha. */
export const bestNights = (nights: Night[], n = 3) => nights.filter((x) => x.dark >= 3600000).sort((a, b) => b.dark - a.dark || a.noon - b.noon).slice(0, n).sort((a, b) => a.noon - b.noon);
