import { altAz, bodyState, compass, localDate, localToUtc, moonAge, moonPhaseName, riseSet, type SunDay } from '../astro.ts';
import { state } from '../state.ts';
import { hourMinute } from '../sun/next.ts';
import { icons } from '../ui/icons.ts';
import { daysBetween, earthShadow, eclipseNow, litPath, moonKm, moonMonth, NIGHT_HOUR, nextLunarEclipse, nextPhases, nextSolarEclipse, nextSupermoon, type EclipseKind, type PhaseEvent } from './forecast.ts';

export interface MoonActions { setTime(ms: number): void; /** Abre el cielo mirando al Sol, para un eclipse solar. */ solar(ms: number): void }
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const ECLIPSE: Record<EclipseKind, string> = { total: 'total', partial: 'parcial', annular: 'anular' };
const AGES = [0, 90, 180, 270];
const pad = (n: number) => String(n).padStart(2, '0');
const upper = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Una predicción guardada sirve mientras el reloj esté entre el instante en que se buscó y el evento. */
class Cached<T extends { ms: number }> {
  private from = 0; private place = ''; private value: T | null = null; private find: (ms: number) => T | null;
  constructor(find: (ms: number) => T | null) { this.find = find; }
  get(ms: number, place: string) {
    if (place !== this.place || ms < this.from || (this.value ? ms > this.value.ms : ms > this.from + 86400000 * 365)) { this.place = place; this.from = ms; this.value = this.find(ms); }
    return this.value;
  }
}

/** Los dos paneles del modo Luna: cómo se ve en la fecha elegida, y qué viene. */
export class MoonPanel {
  private monthKey = ''; private listKey = ''; private riseKey = ''; private rise: { rise: number | null; set: number | null } = { rise: null, set: null };
  private phases: PhaseEvent[] = []; private phaseFrom = 0;
  private superm = new Cached((ms) => nextSupermoon(ms)); private lunar = new Cached((ms) => nextLunarEclipse(ms, state.place)); private solar = new Cached((ms) => nextSolarEclipse(ms, state.place));

  constructor(act: MoonActions) {
    $('#moon').innerHTML = `<h2 class="next"></h2><p class="sub"></p><dl><dt>A esta hora</dt><dd data-f="alt"></dd><dt>Sale</dt><dd data-f="rise"></dd><dt>Se pone</dt><dd data-f="set"></dd><dt>Distancia</dt><dd data-f="km"></dd></dl>
      <div class="month"><button class="btn icon" data-m="-1" aria-label="Mes anterior">${icons.prev}</button><p class="cap"></p><button class="btn icon" data-m="1" aria-label="Mes siguiente">${icons.next}</button></div><div class="cal"></div><p class="hint">Arrastra la Luna para recorrer los días.</p>`;
    $('#moonnext').innerHTML = `<h2 class="next">Predictor de Luna</h2><label class="when">¿Cómo estará el día…?<input type="date" id="moondate" min="1700-01-01" max="2300-12-31"></label><p class="cap">Próximas fases</p><ul class="events" id="moonphases"></ul><p class="cap">Lo que viene</p><ul class="events" id="moonevents"></ul>`;
    $('#moon').onclick = (e) => {
      const b = (e.target as Element).closest<HTMLElement>('[data-t], [data-m]'); if (!b) return;
      if (b.dataset.t) return act.setTime(+b.dataset.t);
      const { y, m, d } = localDate(state.time, state.place.tz), to = m + +b.dataset.m!, last = new Date(Date.UTC(y, to, 0)).getUTCDate();
      act.setTime(localToUtc(y, to, Math.min(d, last), NIGHT_HOUR, state.place.tz));
    };
    $('#moonnext').onclick = (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-t]'); if (b) (b.dataset.solar ? act.solar : act.setTime)(+b.dataset.t!); };
    $<HTMLInputElement>('#moondate').onchange = (e) => { const [y, m, d] = (e.target as HTMLInputElement).value.split('-').map(Number); if (y >= 1700 && y <= 2300) act.setTime(localToUtc(y, m, d, NIGHT_HOUR, state.place.tz)); };
  }

  update(day: SunDay) {
    const { time: t, place: p } = state, where = `${p.lat},${p.lon},${p.tz}`, south = p.lat < 0, age = moonAge(t), b = bodyState('Moon', t, p), a = altAz('Moon', t, p);
    const text = (s: string, v: string) => { const n = $(s); if (n.textContent !== v) n.textContent = v; };
    if (!this.phases.length || t < this.phaseFrom || t > this.phases[0].ms) { this.phases = nextPhases(t); this.phaseFrom = t; }
    const soon = this.phases.find((q) => q.quarter % 2 === 0)!, eclipse = eclipseNow(earthShadow(t));
    text('#moon .next', eclipse ? `Eclipse ${ECLIPSE[eclipse]} de Luna` : moonPhaseName(age));
    text('#moon .sub', eclipse === 'total' ? 'La sombra de la Tierra la cubre por completo.' : eclipse ? 'La sombra de la Tierra cubre una parte.' : `${Math.round(b.lit * 100)} % iluminada. ${soon.name} ${this.when(t, soon.ms).toLowerCase()}.`);
    text('[data-f=alt]', a.alt > 0 ? `A ${Math.round(a.alt)}°, hacia el ${compass(a.az)}` : 'Bajo el horizonte');
    text('[data-f=km]', `${(Math.round(moonKm(t) / 100) * 100).toLocaleString('es-CL')} km`);
    const riseKey = `${where}|${day.start}`; if (riseKey !== this.riseKey) { this.riseKey = riseKey; this.rise = riseSet('Moon', day.start, p); }
    for (const k of ['rise', 'set'] as const) { const ms = this.rise[k]; text(`[data-f=${k}]`, hourMinute(ms, p.tz) + (ms !== null && ms >= day.end ? ' del día siguiente' : '')); }

    const { y, m, d } = localDate(t, p.tz), monthKey = `${where}|${y}-${m}`;
    if (monthKey !== this.monthKey) {
      this.monthKey = monthKey; const { lead, days } = moonMonth(y, m, p.tz);
      text('#moon .cap', upper(new Intl.DateTimeFormat('es-CL', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(Date.UTC(y, m - 1, 1))));
      $('#moon .cal').innerHTML = [...'LMMJVSD'].map((x) => `<span>${x}</span>`).join('') + days.map((x, i) => `<button data-t="${x.ms}" data-d="${x.day}"${i ? '' : ` style="grid-column:${lead + 1}"`}${x.quarter === null ? '' : ' class="key"'} aria-label="${x.day}, ${moonPhaseName(x.age)}" title="${moonPhaseName(x.quarter === null ? x.age : AGES[x.quarter])}">${disc(x.age, south)}<b>${x.day}</b></button>`).join('');
    }
    const cal = $('#moon .cal'); if (cal.querySelector<HTMLElement>('[aria-current]')?.dataset.d !== String(d)) { cal.querySelector('[aria-current]')?.removeAttribute('aria-current'); cal.querySelector(`[data-d="${d}"]`)?.setAttribute('aria-current', 'date'); }
    const di = $<HTMLInputElement>('#moondate'), iso = `${y}-${pad(m)}-${pad(d)}`; if (di.value !== iso && document.activeElement !== di) di.value = iso;

    const sm = this.superm.get(t, where), le = this.lunar.get(t, where), se = this.solar.get(t, where);
    const key = [where, day.start, this.phases[0].ms, sm?.ms, le?.ms, se?.ms].join(); if (key === this.listKey) return; this.listKey = key;
    const focus = [...document.querySelectorAll('#moonnext [data-t]')].indexOf(document.activeElement!);
    const row = (ms: number, name: string, icon: string, solar = false, note = '') => `<li><button data-t="${ms}"${solar ? ' data-solar="1"' : ''}>${icon}<b>${name}</b><em>${this.when(t, ms)}</em><span>${this.date(t, ms)}${note}</span></button></li>`;
    $('#moonphases').innerHTML = this.phases.map((q) => row(q.ms, q.name, disc(AGES[q.quarter], south))).join('');
    $('#moonevents').innerHTML = [
      sm && { ms: sm.ms, html: row(sm.ms, 'Superluna', disc(180, south), false, `, a ${(Math.round(sm.km / 100) * 100).toLocaleString('es-CL')} km`) },
      le && { ms: le.ms, html: row(le.ms, 'Eclipse de Luna', disc(180, south, '#d2684a'), false, `, ${ECLIPSE[le.kind]}`) },
      se && { ms: se.ms, html: row(se.ms, 'Eclipse de Sol', disc(0, south, '', '#ffb02e'), true, `, ${ECLIPSE[se.kind]}`) },
    ].filter((x) => !!x).sort((x, z) => x.ms - z.ms).map((x) => x.html).join('') + `<li class="note">Eclipses visibles desde ${p.name.replace(/[&<>"]/g, '')}.</li>`;
    if (focus >= 0) document.querySelectorAll<HTMLElement>('#moonnext [data-t]')[focus]?.focus({ preventScroll: true });
  }
  private when(t: number, ms: number) {
    const n = daysBetween(t, ms, state.place.tz);
    return n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : n < 60 ? `En ${n} días` : n < 700 ? `En ${Math.round(n / 30.44)} meses` : `En ${Math.round(n / 365.25)} años`;
  }
  private date(t: number, ms: number) {
    const tz = state.place.tz, year = localDate(t, tz).y !== localDate(ms, tz).y;
    return `${upper(new Intl.DateTimeFormat('es-CL', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', ...(year && { year: 'numeric' }) }).format(ms))}, ${hourMinute(ms, tz)}`;
  }
}
const disc = (age: number, south: boolean, lit = '', ring = '') => `<svg viewBox="-11 -11 22 22" aria-hidden="true"><circle r="10" class="dark"${ring ? ` style="stroke:${ring};stroke-width:2"` : ''}/><path d="${litPath(age, 9.4, south)}"${lit ? ` style="fill:${lit}"` : ''}/></svg>`;
