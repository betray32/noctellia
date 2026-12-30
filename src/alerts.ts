// Avisos de escritorio. Funcionan mientras la app o el widget estén abiertos; no se envía nada a internet.
import { dayBounds, localDate, localToUtc, sunDay, type Place } from './astro.ts';
import { nextLunarEclipse, nextSolarEclipse, nextSupermoon } from './moon/forecast.ts';
import { state } from './state.ts';
import { hourMinute } from './sun/next.ts';

const MIN = 60000, HOUR = 60 * MIN, KIND = { total: 'total', partial: 'parcial', annular: 'anular' };
export interface Alert { id: string; kind: 'golden' | 'moon'; /** Se muestra entre `from` y `until`. */ from: number; until: number; title: string; body: string }
export function goldenAlert(ms: number, p: Place): Alert | null {
  const g = sunDay(ms, p).evening.golden; if (g === null) return null;
  return { id: `golden:${dayBounds(ms, p.tz)[0]}`, kind: 'golden', from: g - 15 * MIN, until: g, title: 'Se acerca la hora dorada', body: `Empieza a las ${hourMinute(g, p.tz)} en ${p.name}.` };
}
export function moonAlerts(ms: number, p: Place): Alert[] {
  const out: Alert[] = [], at = (t: number) => hourMinute(t, p.tz);
  for (const [name, e] of [['Luna', nextLunarEclipse(ms, p)], ['Sol', nextSolarEclipse(ms, p)]] as const) {
    if (!e) continue; const title = `Eclipse ${KIND[e.kind]} de ${name}`, care = name === 'Sol' ? ' No lo mires sin filtro solar.' : '', id = `${name}:${localDate(e.ms, p.tz).y}-${localDate(e.ms, p.tz).m}-${localDate(e.ms, p.tz).d}`;
    const day = new Intl.DateTimeFormat('es-CL', { timeZone: p.tz, weekday: 'long' }).format(e.ms);
    out.push({ id: `${id}:dia`, kind: 'moon', from: e.ms - 24 * HOUR, until: e.ms - 2 * HOUR, title, body: `Se verá mejor el ${day} a las ${at(e.ms)} desde ${p.name}.${care}` });
    out.push({ id: `${id}:hora`, kind: 'moon', from: e.ms - HOUR, until: e.ms, title: `${title} en menos de una hora`, body: `Se verá mejor a las ${at(e.ms)}.${care}` });
  }
  // Una superluna de hoy pudo ser llena esta mañana: se busca desde el inicio del día.
  const s = nextSupermoon(dayBounds(ms, p.tz)[0]); if (s) { const { y, m, d } = localDate(s.ms, p.tz), evening = localToUtc(y, m, d, 18, p.tz); out.push({ id: `super:${y}-${m}-${d}`, kind: 'moon', from: evening, until: evening + 5 * HOUR, title: 'Esta noche hay superluna', body: `La luna llena está a ${(Math.round(s.km / 100) * 100).toLocaleString('es-CL')} km, más cerca de lo normal.` }); }
  return out;
}

const KEY = 'noctellia-avisos';
let cache: { key: string; list: Alert[] } | null = null;
function check() {
  const now = Date.now(), { place: p, alerts } = state; if (!alerts.golden && !alerts.moon) return;
  const key = [Math.floor(now / HOUR), p.lat, p.lon, p.tz].join();
  if (cache?.key !== key) { const g = goldenAlert(now, p); cache = { key, list: [...(g ? [g] : []), ...moonAlerts(now, p)] }; }
  for (const a of cache.list) if (alerts[a.kind] && now >= a.from && now < a.until) void show(a);
}
/** La app y el widget comparten el registro; el candado evita avisar dos veces. */
const show = (a: Alert) => navigator.locks.request(KEY, () => {
  let seen: string[] = []; try { seen = JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { /* registro dañado: se empieza de nuevo */ }
  if (seen.includes(a.id)) return;
  localStorage.setItem(KEY, JSON.stringify([...seen, a.id].slice(-60)));
  const n = new Notification(a.title, { body: a.body, tag: a.id }); n.onclick = () => { void window.noctellia?.closeWidget(); };
});
export function startAlerts() { setInterval(check, 30000); setTimeout(check, 4000); }
