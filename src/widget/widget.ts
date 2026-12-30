// Widget: panorama del cielo en 2D. Se redibuja una vez por segundo y no usa la tarjeta de video.
import '@fontsource/caprasimo/400.css';
import '@fontsource-variable/atkinson-hyperlegible-next';
import './widget.css';
import { apply, bodyState, clamp, dayBounds, moonAge, moonPhaseName, skyMatrix, sunAltAz, sunDay, table, toAltAz, type SunDay, type Vec3 } from '../astro.ts';
import { startAlerts } from '../alerts.ts';
import { litPath, nextMoonEvent, whenText } from '../moon/forecast.ts';
import { BODY_TEXT } from '../content.ts';
import { restore, state } from '../state.ts';
import { skyCss } from '../sun/palette.ts';
import { goldenStatus, hourMinute } from '../sun/next.ts';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!, canvas = $<HTMLCanvasElement>('canvas'), g = canvas.getContext('2d')!, STRIDE = 6;
const api = window.noctellia;
$('#pin').innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4h6l-1 6 4 4H6l4-4-1-6ZM12 14v6"/></svg>'; $('#quit').innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3v8M6.5 6.8a8 8 0 1 0 11 0"/></svg>'; $('#quit').setAttribute('aria-label', 'Salir de Noctellia'); $('#quit').title = 'Salir de Noctellia';
const showPin = (on: boolean) => { const b = $('#pin'); b.setAttribute('aria-pressed', String(on)); b.title = on ? 'Siempre visible' : 'Puede quedar detrás de otras ventanas'; b.setAttribute('aria-label', 'Mantener siempre visible'); };
$('#open').onclick = () => api?.closeWidget(); $('#quit').onclick = () => api?.quit(); $('#pin').onclick = async () => showPin(!!(await api?.pinWidget($('#pin').getAttribute('aria-pressed') !== 'true')));
api?.widgetPinned().then(showPin);
// La zona arrastrable no entrega eventos de ratón a la página; el proceso principal avisa si el cursor está encima.
api?.onWidgetHover((on) => document.body.classList.toggle('hover', on));

restore(); addEventListener('storage', () => { restore(); day = null; event = null; draw(); });
const raw: ArrayBuffer = await (await fetch('./data/stars.bin')).arrayBuffer(), stars = new Float32Array(raw, 0, 700 * STRIDE);
await Promise.all([document.fonts.load('16px Caprasimo'), document.fonts.ready]);
let day: SunDay | null = null, event: ReturnType<typeof nextMoonEvent> | null = null;

function draw() {
  const now = Date.now(), p = state.place, w = canvas.clientWidth, h = canvas.clientHeight, dpr = devicePixelRatio;
  if (!day || now < day.start || now >= day.end || dayBounds(now, p.tz)[0] !== day.start) { day = sunDay(now, p); event = null; }
  if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); } g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sun = sunAltAz(now, p.lat, p.lon), m = skyMatrix(now, p), south = p.lat < 0, ground = h - 56;
  // Vuelta completa al horizonte. El centro va corrido a la derecha para que el zorrito no tape el Sol al salir o ponerse.
  const X = (az: number) => { const d = ((az - (south ? 0 : 180) + 540) % 360) - 180; const x = w / 2 + 52 + (d / 360) * w; return x > w ? x - w : x; }, Y = (alt: number) => ground - (alt / 92) * (ground - 8);
  const sky = g.createLinearGradient(0, 0, 0, ground); sky.addColorStop(0, skyCss(sun.alt - (sun.alt < 10 ? 5 : 0))); sky.addColorStop(1, skyCss(sun.alt)); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  if (sun.alt > 4) { const deep = g.createLinearGradient(0, 0, 0, ground); deep.addColorStop(0, `rgb(38 74 178 / ${clamp((sun.alt - 4) / 14, 0, 1) * 45}%)`); deep.addColorStop(1, 'rgb(38 74 178 / 0%)'); g.fillStyle = deep; g.fillRect(0, 0, w, h); }
  const night = clamp((-sun.alt - 5) / 8, 0, 1), at = (d: Vec3) => toAltAz(apply(m, d));
  if (night > 0) for (let i = 0; i < stars.length; i += STRIDE) {
    const a = at([stars[i], stars[i + 1], stars[i + 2]]); if (a.alt < 1) continue; const mag = stars[i + 3], r = clamp(1.65 - mag * 0.27, 0.35, 2.1);
    g.globalAlpha = night * clamp(1.05 - mag * 0.15, 0.25, 1); g.fillStyle = stars[i + 4] > 1.1 ? '#ffd2a0' : stars[i + 4] < 0.1 ? '#d6e2ff' : '#ffffff'; g.beginPath(); g.arc(X(a.az), Y(a.alt), r, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
  // Recorrido del Sol de hoy
  g.setLineDash([2, 5]); g.lineCap = 'round'; g.lineWidth = 2; g.strokeStyle = night > 0.5 ? 'rgb(255 217 122 / 40%)' : 'rgb(255 241 201 / 85%)'; g.beginPath(); let pen = false, px = 0;
  for (let i = 0; i <= 144; i++) { const a = sunAltAz(day.start + (i / 144) * (day.end - day.start), p.lat, p.lon), x = X(a.az); if (a.alt < 0) { pen = false; continue; } pen && Math.abs(x - px) < w * 0.5 ? g.lineTo(x, Y(a.alt)) : g.moveTo(x, Y(a.alt)); pen = true; px = x; } g.stroke(); g.setLineDash([]);

  const seen: string[] = [];
  for (const id of ['Venus', 'Jupiter', 'Saturn', 'Mars'] as const) { const b = bodyState(id, now, p), a = at(b.dir); if (a.alt < 5 || sun.alt > -6) continue; seen.push(BODY_TEXT[id].name); g.fillStyle = id === 'Mars' ? '#ff9d6b' : '#ffe9a8'; g.beginPath(); g.arc(X(a.az), Y(a.alt), 2.8, 0, 7); g.fill(); }
  const moon = bodyState('Moon', now, p), ma = at(moon.dir), age = moonAge(now);
  if (ma.alt > 0) {
    // Fase dibujada con dos medios arcos; en el sur la luz creciente queda a la izquierda.
    const x = X(ma.az), y = Y(ma.alt), r = 8.5, wax = age < 180, side = wax !== south ? 1 : -1, k = Math.cos((age * Math.PI) / 180);
    g.save(); g.translate(x, y); g.scale(side, 1); g.globalAlpha = night > 0 ? 1 : 0.8; if (night > 0) { g.fillStyle = '#2a2461'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }
    g.fillStyle = '#fff6df'; g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); g.ellipse(0, 0, Math.abs(k * r), r, 0, Math.PI / 2, -Math.PI / 2, k > 0); g.fill(); g.restore(); g.globalAlpha = 1;
  }
  if (sun.alt > -1) { const x = X(sun.az), y = Y(sun.alt), glow = g.createRadialGradient(x, y, 4, x, y, 46); glow.addColorStop(0, 'rgb(255 236 170 / 85%)'); glow.addColorStop(1, 'rgb(255 200 90 / 0%)'); g.fillStyle = glow; g.fillRect(x - 46, y - 46, 92, 92); g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(x, y, 9.5, 0, 7); g.fill(); }
  // Cerros
  for (const [k, c] of [[0, table([[-10, 0], [8, 1]], sun.alt) > 0.5 ? '#5d5a9a' : '#2a2461'], [1, '#17143c']] as const) { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w + 4; x += 4) g.lineTo(x, ground - 2 + k * 14 - Math.abs(Math.sin(x * 0.021 + k * 2) * 11 + Math.sin(x * 0.053 + k) * 5) * (1 - k * 0.5)); g.lineTo(w + 4, h); g.fill(); }

  const s = goldenStatus(now, p, day), set = (q: string, v: string) => { const e = $(q); if (e.textContent !== v) e.textContent = v; };
  set('time', hourMinute(now, p.tz)); set('.place', p.name); set('.next', s.golden ? s.title.replace(/.*Quedan (.*)/, 'Hora dorada, $1 más') : s.title); $('.next').classList.toggle('golden', s.golden);
  if (!event || now > event.ms) event = nextMoonEvent(now, p);
  set('.moon span', `${event.name} ${whenText(now, event.ms, p.tz).toLowerCase()}`); $('.moon path').setAttribute('d', litPath(age, 9, south));
  const list = seen.length > 1 ? `${seen.slice(0, -1).join(', ')} y ${seen.at(-1)}` : seen[0], moonText = `${moonPhaseName(age)}, ${Math.round(moon.lit * 100)} %`;
  set('.see', sun.alt > -6 ? (day.set && now < day.set ? `El Sol se pone a las ${hourMinute(day.set, p.tz)}` : moonText) : list ? `${seen.length > 1 ? 'Se ven' : 'Se ve'} ${list}` : moonText);
}
startAlerts(); draw(); setInterval(() => { if (!document.hidden) draw(); }, 1000);
if (import.meta.env.DEV) Object.assign(window, { draw });
