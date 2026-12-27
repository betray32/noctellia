import { phaseOf, sunAltAz, sunDay, type Place, type SunDay } from '../astro.ts';

export const hourMinute = (ms: number | null, tz: string) => ms === null ? 'No ocurre' : new Intl.DateTimeFormat('es-CL', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);
export const span = (ms: number) => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };

/** Qué pasa con la hora dorada: cuánto queda si está ocurriendo, o cuánto falta. */
export function goldenStatus(t: number, place: Place, d: SunDay): { title: string; sub: string; golden: boolean } {
  const alt = sunAltAz(t, place.lat, place.lon).alt, ph = phaseOf(alt), ahead = (x: number | null): x is number => x !== null && x > t;
  const end = [d.morning.end, d.evening.blue].filter(ahead).sort((a, b) => a - b)[0];
  if (ph === 'golden' && end) return { title: `Es la hora dorada. Quedan ${span(end - t)}`, sub: 'La luz es cálida y las sombras, largas.', golden: true };
  let g: number | null = [d.morning.golden, d.evening.golden].filter(ahead)[0] ?? null;
  if (!g) { const tm = sunDay(d.end + 3600000, place); g = tm.morning.golden ?? tm.evening.golden; }
  return {
    title: g ? `Hora dorada en ${span(g - t)}` : alt > 0 ? 'El Sol no se pone hoy' : 'El Sol no sale hoy',
    sub: ph === 'blue' ? 'Ahora es la hora azul.' : g ? `Empieza a las ${hourMinute(g, place.tz)}.` : `En ${place.name}, a esta altura del año.`, golden: false,
  };
}
