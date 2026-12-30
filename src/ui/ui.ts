import { altAz, apply, bodyState, clamp, compass, dayBounds, localDate, localToUtc, moonAge, moonPhaseName, riseSet, sameClock, shiftDays, skyMatrix, sunAltAz, sunDay, toAltAz, type Phase, type Place, type SunDay } from '../astro.ts';
import { BODY_TEXT, lessons, type Lesson, type Scene } from '../content.ts';
import type { Objects, Thing } from '../objects.ts';
import { plain } from '../objects.ts';
import type { City } from '../sky/catalog.ts';
import { save, state, type Layers } from '../state.ts';
import { PHASE_COLOR, PHASE_NAME, skyCss, skyRgb } from '../sun/palette.ts';
import { goldenStatus, hourMinute, span } from '../sun/next.ts';
import { bestNights, nextNights, type Night } from '../moon/nights.ts';
import { MoonPanel } from '../moon/moonpanel.ts';
import { icons } from './icons.ts';

export interface Actions {
  goTo(id: string, fov?: number): void; look(alt: number, az: number, fov: number): void; zoom(f: number): void; setTime(ms: number): void; now(): void;
  setPlace(p: Place): void; setMode(m: 'sky' | 'sun' | 'moon'): void; map(): void; binoculars(on?: boolean): void; trails(on?: boolean): void; stars(on?: boolean): void; select(id: string | null): void; quality(q: 'auto' | 'high' | 'lite'): void;
}
const $ = <T extends HTMLElement = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s)!;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const num = (n: number, d = 0) => (Math.abs(n) < 0.5 * 10 ** -d ? 0 : n).toLocaleString('es-CL', { maximumFractionDigits: d, minimumFractionDigits: d });
const LAYERS: [keyof Layers, string][] = [['figures', 'Constelaciones'], ['names', 'Nombres'], ['deep', 'Nebulosas y galaxias'], ['ground', 'Montañas y lago'], ['atmosphere', 'Atmósfera'], ['ecliptic', 'Camino del Sol (eclíptica)'], ['equator', 'Cuadrícula celeste'], ['grid', 'Altura y dirección']];
const BORTLE = ['', 'Sin luz artificial', 'Muy oscuro', 'Campo', 'Campo cercano', 'Pueblo', 'Afueras', 'Barrio', 'Ciudad', 'Centro de ciudad'];

export class UI {
  private moon!: MoonPanel; day!: SunDay; private things: Objects; private act: Actions; private cities: City[];
  private lesson: { l: Lesson; i: number; layers: Layers; bortle: number } | null = null; private nights: { key: string; list: Night[] } | null = null; private tab: 'tonight' | 'learn' | 'plan' = 'tonight'; private open = true;
  private ribbonKey = ''; private ribbonBase = document.createElement('canvas'); private yearKey = ''; private tick = 0; private cardKey = ''; private guideAt = 0; private moved = localStorage.getItem('noctellia-moved') === '1';

  constructor(things: Objects, cities: City[], act: Actions) {
    this.things = things; this.act = act; this.cities = cities;
    $('#ui').innerHTML = `
      <header id="top"><h1 class="word" aria-label="Noctellia"><img src="./img/logo.webp" alt="" draggable="false"><span>Noctellia</span></h1><button id="place" class="btn">${icons.pin}<span></span></button><button id="mini" class="btn" title="Dejar un widget flotante en el escritorio (W)">${icons.widget}<span>Widget</span></button>
        <div class="switch panel" role="group" aria-label="Modo"><button data-mode="sky">Cielo</button><button data-mode="sun">Sol</button><button data-mode="moon" title="Fases, calendario y predicciones (L)">Luna</button></div>
        <div id="search" role="search"><label class="panel">${icons.search}<input type="text" placeholder="Buscar en el cielo" aria-label="Buscar estrellas, planetas y constelaciones" role="combobox" aria-expanded="false" aria-controls="found" autocomplete="off" spellcheck="false"></label><ul id="found" class="options panel" role="listbox" hidden></ul></div></header>
      <aside id="sun" class="panel" aria-label="El Sol hoy" hidden></aside>
      <aside id="moon" class="panel" aria-label="La Luna en la fecha elegida" hidden></aside><aside id="moonnext" class="panel" aria-label="Predictor de Luna" hidden></aside>
      <aside id="card" class="panel" aria-live="polite" hidden></aside>
      <div id="guide"><button id="guideBtn" title="Guía" aria-label="Abrir o cerrar la guía de Noctellia"><img src="./img/logo.webp" alt="" draggable="false"></button><section id="bubble" class="panel" aria-label="Guía"></section></div>
      <div id="tools" class="panel" role="toolbar" aria-label="Herramientas">
        <button class="btn" id="stars" aria-pressed="false" title="Ver las estrellas aunque sea de día (E)">${icons.stars}<span>Estrellas</span></button>
        <button class="btn" id="bino" aria-pressed="false" title="Binoculares (B)">${icons.binoculars}<span>Binoculares</span></button>
        <button class="btn" id="trails" aria-pressed="false" title="Rastro de estrellas (R)">${icons.trails}<span>Rastros</span></button>
        <button class="btn" id="map" title="Todo el cielo de una vez (M)">${icons.map}<span>Mapa</span></button>
        <button class="btn" id="layersBtn" aria-expanded="false" title="Capas">${icons.layers}<span>Capas</span></button>
        <button class="btn icon" id="out" aria-label="Alejar" title="Alejar (−)">${icons.minus}</button><span class="fov" title="Ancho de lo que ves"></span><button class="btn icon" id="in" aria-label="Acercar" title="Acercar (+)">${icons.plus}</button></div>
      <div id="layers" class="panel" hidden>${LAYERS.map(([k, t]) => `<label class="toggle">${t}<input type="checkbox" data-layer="${k}"></label>`).join('')}
        <label class="toggle">Luz roja para salir a observar<input type="checkbox" id="red"></label>
        <label class="toggle">Avisar antes de la hora dorada<input type="checkbox" data-alert="golden"></label><label class="toggle">Avisar de eclipses y superlunas<input type="checkbox" data-alert="moon"></label><p class="note">Los avisos llegan con Noctellia o su widget abiertos.</p>
        <label class="slide">Luz de ciudad <output></output><input type="range" id="bortle" min="1" max="9" step="1"></label>
        <label class="toggle pick">Calidad gráfica<select id="quality" class="btn"><option value="auto"></option><option value="high">Alta</option><option value="lite">Ligera</option></select></label></div>
      <div id="sunview" class="switch panel" role="group" aria-label="Vista del Sol" hidden><button data-view="dome">Tu horizonte</button><button data-view="earth">La Tierra</button></div>
      <section id="time" class="panel" aria-label="Fecha y hora"><div class="clock"><div class="now"></div><div class="ctl">
          <button class="btn icon" id="prev" aria-label="Día anterior">${icons.prev}</button><button class="btn date" id="date"><span></span><input type="date" tabindex="-1" aria-hidden="true"></button><button class="btn icon" id="next" aria-label="Día siguiente">${icons.next}</button>
          <button class="btn icon" id="play"></button><select id="rate" class="btn" aria-label="Velocidad del tiempo"><option value="1">Tiempo real</option><option value="60">1 min/s</option><option value="600">10 min/s</option><option value="3600">1 h/s</option><option value="86164">1 noche/s</option></select><button class="btn main" id="nowBtn">Ahora</button></div></div>
        <div class="rib"><canvas id="ribbon" tabindex="0" role="slider" aria-label="Hora del día" aria-valuemin="0" aria-valuemax="1440"></canvas></div></section>
      <dialog id="placebox" class="panel"></dialog>`;
    this.moon = new MoonPanel({ setTime: (ms) => act.setTime(ms), solar: (ms) => { act.setTime(ms); act.setMode('sky'); act.goTo('body:Sun', 1.6); } });
    this.wire(); this.syncToggles(); this.renderGuide();
  }

  // ---------- Formato ----------
  hm(ms: number | null) { return hourMinute(ms, state.place.tz); }

  // ---------- Eventos ----------
  private wire() {
    const on = (s: string, f: (e: MouseEvent) => void) => $(s).addEventListener('click', f as EventListener), a = this.act;
    document.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => (b.onclick = () => a.setMode(b.dataset.mode as 'sky')));
    document.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => (b.onclick = () => { state.sunView = b.dataset.view as 'dome'; this.syncToggles(); }));
    on('#stars', () => a.stars()); on('#bino', () => a.binoculars()); on('#trails', () => a.trails()); on('#map', () => a.map()); on('#in', () => a.zoom(0.6)); on('#out', () => a.zoom(1 / 0.6));
    on('#layersBtn', () => { $('#layers').hidden = !$('#layers').hidden; this.syncToggles(); }); on('#nowBtn', () => a.now());
    on('#guideBtn', () => { this.open = !this.open; this.renderGuide(); });
    on('#play', () => this.togglePlay());
    $<HTMLSelectElement>('#rate').onchange = (e) => { state.rate = +(e.target as HTMLSelectElement).value; state.playing = true; if (state.rate !== 1) state.live = false; this.syncToggles(); };
    const step = (d: number) => a.setTime(shiftDays(state.time, d, state.place.tz));
    on('#prev', () => step(-1)); on('#next', () => step(1));
    const di = $<HTMLInputElement>('#date input'); on('#date', () => { const { y, m, d } = localDate(state.time, state.place.tz); di.value = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; di.showPicker(); });
    di.onclick = (e) => e.stopPropagation();
    di.onchange = () => { const [y, m, d] = di.value.split('-').map(Number); if (y > 1600 && y < 2400) a.setTime(sameClock(state.time, y, m, d, state.place.tz)); };
    document.querySelectorAll<HTMLInputElement>('[data-layer]').forEach((i) => (i.onchange = () => { state.layers[i.dataset.layer as keyof Layers] = i.checked; if (!this.lesson) save(); }));
    document.querySelectorAll<HTMLInputElement>('[data-alert]').forEach((i) => (i.onchange = () => { state.alerts[i.dataset.alert as 'moon'] = i.checked; if (!this.lesson) save(); }));
    $<HTMLInputElement>('#red').onchange = (e) => { state.red = (e.target as HTMLInputElement).checked; document.documentElement.classList.toggle('red', state.red); };
    $<HTMLInputElement>('#bortle').oninput = (e) => { state.bortle = +(e.target as HTMLInputElement).value; if (!this.lesson) save(); this.syncToggles(); };
    $<HTMLSelectElement>('#quality').onchange = (e) => a.quality((e.target as HTMLSelectElement).value as 'auto');
    addEventListener('pointerdown', (e) => { const t = e.target as Element; if (!t.closest('#layers, #layersBtn') && !$('#layers').hidden) { $('#layers').hidden = true; this.syncToggles(); } if (!t.closest('#search')) this.closeSearch(); });

    const rib = $<HTMLCanvasElement>('#ribbon'), scrub = (x: number) => { const b = rib.getBoundingClientRect(); a.setTime(this.day.start + clamp((x - b.left) / b.width, 0, 0.99999) * (this.day.end - this.day.start)); };
    rib.onpointerdown = (e) => { rib.setPointerCapture(e.pointerId); scrub(e.clientX); }; rib.onpointermove = (e) => { if (rib.hasPointerCapture(e.pointerId)) scrub(e.clientX); };
    rib.onkeydown = (e) => { const d = { ArrowLeft: -5, ArrowRight: 5, PageDown: -60, PageUp: 60 }[e.key]; if (d) { a.setTime(state.time + d * 60000); e.preventDefault(); e.stopPropagation(); } };

    // Búsqueda
    const input = $<HTMLInputElement>('#search input'), list = $('#found'); let sel = 0;
    const choose = (id?: string) => { if (!id) return; input.value = ''; this.closeSearch(); input.blur(); if (state.mode !== 'sky') a.setMode('sky'); a.goTo(id); };
    const paint = () => { const r = this.things.search(input.value); list.hidden = !input.value.trim(); input.setAttribute('aria-expanded', String(!list.hidden)); sel = clamp(sel, 0, Math.max(0, r.length - 1)); list.innerHTML = r.map((x, i) => `<li role="option" id="opt${i}" data-id="${x.id}" aria-selected="${i === sel}">${esc(x.name)}<span>${esc(x.hint)}</span></li>`).join('') || '<li class="none">No encontré nada con ese nombre. Prueba con «Orión», «Júpiter» o «M42».</li>'; input.setAttribute('aria-activedescendant', r.length ? `opt${sel}` : ''); };
    input.oninput = () => { sel = 0; paint(); }; input.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { sel += e.key === 'ArrowDown' ? 1 : -1; paint(); e.preventDefault(); } if (e.key === 'Enter') choose($('[aria-selected=true]', list)?.dataset.id); if (e.key === 'Escape') { input.value = ''; this.closeSearch(); input.blur(); } };
    list.onclick = (e) => choose((e.target as Element).closest<HTMLElement>('[data-id]')?.dataset.id);
    on('#place', () => this.openPlace()); on('#mini', () => window.noctellia?.openWidget()); $('#mini').hidden = !window.noctellia;
  }
  private closeSearch() { $('#found').hidden = true; $('#search input').setAttribute('aria-expanded', 'false'); }
  collapse() { if (!this.lesson && this.open) { this.open = false; this.renderGuide(); } }
  learnedToMove() { if (this.moved) return; this.moved = true; localStorage.setItem('noctellia-moved', '1'); this.renderGuide(); }
  focusSearch() { $<HTMLInputElement>('#search input').focus(); }
  togglePlay() { state.playing = !state.playing; if (!state.playing) state.live = false; this.syncToggles(); }

  syncToggles() {
    const press = (s: string, v: boolean) => $(s).setAttribute('aria-pressed', String(v)), sky = state.mode === 'sky';
    document.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)));
    document.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === state.sunView)));
    press('#stars', state.stars); press('#bino', state.binoculars); press('#trails', state.trails); $('#layersBtn').setAttribute('aria-expanded', String(!$('#layers').hidden));
    document.querySelectorAll<HTMLInputElement>('[data-layer]').forEach((i) => (i.checked = state.layers[i.dataset.layer as keyof Layers]));
    document.querySelectorAll<HTMLInputElement>('[data-alert]').forEach((i) => (i.checked = state.alerts[i.dataset.alert as 'moon']));
    $<HTMLInputElement>('#bortle').value = String(state.bortle); $('#layers output').textContent = BORTLE[state.bortle];
    $('#play').innerHTML = state.playing ? icons.pause : icons.play; $('#play').setAttribute('aria-label', state.playing ? 'Pausar el tiempo' : 'Avanzar el tiempo');
    $<HTMLSelectElement>('#rate').value = String([1, 60, 600, 3600, 86164].includes(state.rate) ? state.rate : 600);
    $('#nowBtn').hidden = state.live; $<HTMLSelectElement>('#quality').value = state.quality; $('#quality option').textContent = state.quality === 'auto' ? `Automática (${state.lite ? 'ligera' : 'alta'})` : 'Automática';
    $('#tools').hidden = !sky; $('#sun').hidden = $('#sunview').hidden = state.mode !== 'sun'; $('#moon').hidden = $('#moonnext').hidden = state.mode !== 'moon'; if (!sky) $('#layers').hidden = true;
    $('#guide').hidden = state.mode === 'moon' || (!sky && !this.lesson); $('#guide').style.left = sky ? '' : '370px'; $('#card').hidden = !sky || !state.selected;
    $('#place span').textContent = state.place.name;
  }

  // ---------- Ciclo ----------
  refreshDay() {
    const [start] = dayBounds(state.time, state.place.tz);
    if (!this.day || this.day.start !== start || this.ribbonKey.split('|')[0] !== `${state.place.lat},${state.place.lon}`) { this.day = sunDay(state.time, state.place); return true; }
    return false;
  }
  update(now: number) {
    this.refreshDay(); this.drawRibbon();
    if (now - this.tick < 120) return; this.tick = now;
    if (Math.abs(state.time - this.guideAt) > 1500000 && state.rate < 600 && !this.lesson && !document.activeElement?.closest('#bubble')) this.renderGuide();
    $('.clock .now').textContent = this.hm(state.time);
    $('#date span').textContent = new Intl.DateTimeFormat('es-CL', { timeZone: state.place.tz, day: 'numeric', month: 'short', year: 'numeric' }).format(state.time);
    const f = state.view.fov; $('#tools .fov').textContent = f >= 10 ? `${Math.round(f)}°` : f >= 1 ? `${num(f, 1)}°` : f * 60 >= 1 ? `${num(f * 60, 0)}′` : `${num(f * 3600, 0)}″`;
    if (state.mode === 'sun') this.renderSun(); else if (state.mode === 'moon') this.moon.update(this.day); else if (state.selected) this.renderCard(this.things.get(state.selected));
  }

  // ---------- Cinta de tiempo: un día entero pintado con el color real de cada hora ----------
  private drawRibbon() {
    const c = $<HTMLCanvasElement>('#ribbon'), dpr = Math.min(devicePixelRatio, 2), w = c.clientWidth, h = c.clientHeight, { start, end } = this.day, { lat, lon, tz } = state.place;
    if (!w) return;
    const key = `${lat},${lon}|${start}|${w}x${h}x${dpr}|${document.fonts.status}`, X = (ms: number) => ((ms - start) / (end - start)) * w, mid = h * 0.60, Y = (alt: number) => mid - (alt / 90) * (alt > 0 ? mid - 8 : (h - mid) * 0.9);
    if (key !== this.ribbonKey) {
      this.ribbonKey = key; const b = this.ribbonBase; b.width = w * dpr; b.height = h * dpr; const g = b.getContext('2d')!; g.scale(dpr, dpr);
      const alts = Array.from({ length: w + 1 }, (_, x) => sunAltAz(start + (x / w) * (end - start), lat, lon).alt);
      for (let x = 0; x < w; x++) { g.fillStyle = skyCss(alts[x]); g.fillRect(x, 0, 1.5, h); }
      const land = g.createLinearGradient(0, mid, 0, h); land.addColorStop(0, 'rgb(10 1 48 / 55%)'); land.addColorStop(1, 'rgb(10 1 48 / 88%)'); g.fillStyle = land; g.fillRect(0, mid, w, h - mid);
      const curve = (get: (i: number) => number, color: string, width: number, dash: number[] = []) => { g.beginPath(); for (let i = 0; i <= 96; i++) { const x = (i / 96) * w; i ? g.lineTo(x, Y(get(i))) : g.moveTo(x, Y(get(i))); } g.setLineDash(dash); g.strokeStyle = 'rgb(10 1 48 / 45%)'; g.lineWidth = width + 2.5; g.stroke(); g.strokeStyle = color; g.lineWidth = width; g.stroke(); g.setLineDash([]); };
      curve((i) => altAz('Moon', start + (i / 96) * (end - start), state.place).alt, '#e6dcff', 1.5, [2, 4]);
      curve((i) => alts[Math.round((i / 96) * w)], '#ffe9a8', 2.5);
      g.font = `600 12.5px 'Atkinson Hyperlegible Next Variable'`; g.textAlign = 'center'; g.fillStyle = '#d9d2f7';
      const { y, m, d } = localDate(start, tz), stepH = w > 760 ? 2 : 3; for (let t = stepH; t < 24; t += stepH) { const x = X(localToUtc(y, m, d, t, tz)); g.fillRect(x - 0.5, h - 21, 1, 4); g.fillText(String(t), x, h - 6); }
      const mark = (ms: number | null, text: string) => { if (ms === null) return; const x = X(ms); g.font = `650 13px 'Atkinson Hyperlegible Next Variable'`; const t = `${text} ${this.hm(ms)}`, tw = g.measureText(t).width / 2 + 7, cx = clamp(x, tw + 3, w - tw - 3); g.fillStyle = '#0a0130'; g.beginPath(); g.roundRect(cx - tw, 5, tw * 2, 20, 7); g.fill(); g.fillStyle = '#fdd782'; g.fillText(t, cx, 19.5); g.fillRect(x - 0.75, 25, 1.5, mid - 25); };
      mark(this.day.rise, 'Sale'); mark(this.day.set, 'Se pone');
    }
    if (c.width !== this.ribbonBase.width || c.height !== this.ribbonBase.height) { c.width = this.ribbonBase.width; c.height = this.ribbonBase.height; }
    const g = c.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.ribbonBase, 0, 0); g.scale(dpr, dpr);
    const x = X(state.time), y = Y(sunAltAz(state.time, lat, lon).alt), min = Math.round((state.time - start) / 60000);
    g.fillStyle = '#0a0130'; g.fillRect(x - 2.5, 27, 5, h); g.fillStyle = '#ffffff'; g.fillRect(x - 1, 27, 2, h);
    g.beginPath(); g.arc(x, y, 8, 0, 7); g.fillStyle = '#fdd782'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#0a0130'; g.stroke();
    if (c.getAttribute('aria-valuenow') !== String(min)) { c.setAttribute('aria-valuenow', String(min)); c.setAttribute('aria-valuetext', this.hm(state.time)); }
  }

  // ---------- Ficha ----------
  renderCard(t: Thing | null) {
    const el = $('#card'); el.hidden = !t || state.mode !== 'sky'; if (!t) return;
    const p = toAltAz(this.things.world(t)), facts: [string, string][] = [];
    facts.push(['Altura', p.alt >= 0 ? `${Math.round(p.alt)}°, hacia el ${compass(p.az)}` : 'Bajo el horizonte']);
    if (t.mag !== undefined) facts.push(['Brillo', `Magnitud ${num(t.mag, 1)}`]);
    if (t.ly) facts.push(['Distancia', t.ly >= 1e6 ? `${num(t.ly / 1e6, 1)} millones de años luz` : `${num(t.ly, t.ly < 15 ? 1 : 0)} años luz`]);
    if (t.km) facts.push(['Distancia', t.km > 2e6 ? `${num(t.km / 1e6)} millones de km` : `${num(Math.round(t.km / 100) * 100)} km`]);
    const body = t.id.startsWith('body:') ? t.id.slice(5) : '';
    if (body === 'Moon') facts.push(['Fase', `${moonPhaseName(moonAge(state.time))}, ${Math.round(t.lit! * 100)} %`]);
    const drowned = this.things.drowned(t), key = [t.id, drowned, this.day.start, state.place.lat, state.place.lon].join();
    if (key === this.cardKey) { const dd = el.querySelectorAll('dd'); facts.forEach(([, v], i) => { if (dd[i].textContent !== v) dd[i].textContent = v; }); return; }
    this.cardKey = key;
    if (body) { const r = riseSet(body as 'Moon', this.day.start, state.place); facts.push(['Sale', this.hm(r.rise)], ['Se pone', this.hm(r.set)]); }
    const close = t.id.startsWith('con:') ? 'Ver completa' : 'Acercar';
    el.innerHTML = `<button class="btn icon x" aria-label="Cerrar ficha">${icons.close}</button><h2>${esc(t.name)}</h2><p class="kind">${esc(t.kind)}</p><p class="about">${esc(t.text)}</p><dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${drowned ? '<p class="drowned">A esta hora hay demasiada luz del Sol para ver esto.</p><div class="row"><button class="btn main" id="light">Mostrar las estrellas</button></div>' : ''}<div class="row"><button class="btn${drowned ? '' : ' main'}" id="near">${close}</button><button class="btn" id="wide">Ver alrededor</button></div>${body === 'Moon' ? '<div class="row"><button class="btn" id="phases">Fases y predicciones</button></div>' : ''}`;
    el.scrollTop = 0; if (body === 'Moon') $('#phases').onclick = () => this.act.setMode('moon');
    if (drowned) $('#light').onclick = () => this.act.stars(true);
    $('.x', el).onclick = () => this.act.select(null); $('#near').onclick = () => this.act.goTo(t.id, t.zoom); $('#wide').onclick = () => this.act.goTo(t.id, 60);
  }

  // ---------- Guía ----------
  /** Momento de observación: ahora si ya está oscuro, o el inicio de la próxima noche. */
  private darkTime() {
    const dark = (ms: number) => sunAltAz(ms, state.place.lat, state.place.lon).alt < -11;
    if (dark(state.time)) return state.time;
    for (let t = state.time; t < state.time + 86400000; t += 600000) if (dark(t)) return t + 1800000;
    return state.time;
  }
  private tonight() {
    const t = this.darkTime(), p = state.place, m = skyMatrix(t, p), out: { id: string; name: string; note: string }[] = [], where = (a: { alt: number; az: number }) => a.alt > 65 ? 'Casi sobre tu cabeza' : `${a.alt > 35 ? 'Alto' : 'Bajo'}, al ${compass(a.az)}`;
    const moon = bodyState('Moon', t, p), ma = toAltAz(apply(m, moon.dir)); if (ma.alt > 3) out.push({ id: 'body:Moon', name: 'Luna', note: `${moonPhaseName(moonAge(t)).replace(/^Luna (.)/, (_, c: string) => c.toUpperCase())}, ${where(ma).toLowerCase()}` });
    for (const id of ['Venus', 'Jupiter', 'Saturn', 'Mars'] as const) { const b = bodyState(id, t, p), a = toAltAz(apply(m, b.dir)); if (a.alt > 6) out.push({ id: `body:${id}`, name: BODY_TEXT[id].name, note: where(a) }); }
    const best = (ids: string[], n: number) => ids.map((id) => ({ th: this.things.get(id)!, a: toAltAz(apply(m, this.things.get(id)!.dir())) })).filter((x) => x.a.alt > 25).slice(0, n).forEach(({ th, a }) => out.push({ id: th.id, name: th.name, note: where(a) }));
    best(['Ori', 'Sco', 'Cru', 'Cyg', 'Sgr', 'Leo', 'UMa', 'Cas', 'Peg', 'Cen', 'Tau', 'Car'].map((x) => `con:${x}`), 2);
    best(['PGC 17223', 'NGC 3372', 'M42', 'NGC 5139', 'M31', 'M45', 'M8', 'NGC 104', 'M13'].map((x) => `dso:${x}`), 2);
    return { t, items: out.slice(0, 6) };
  }
  renderGuide() {
    this.guideAt = state.time; const el = $('#bubble'); el.hidden = !this.open && !this.lesson; if (el.hidden) return;
    const x = `<button class="btn icon x" aria-label="${this.lesson ? 'Salir de la lección' : 'Cerrar guía'}">${icons.close}</button>`;
    if (this.lesson) {
      const { l, i } = this.lesson, last = i === l.steps.length - 1;
      el.innerHTML = `${x}<h3 style="padding-right:40px">${esc(l.title)}</h3><p class="say" aria-live="polite">${esc(l.steps[i].text)}</p><div class="row" style="align-items:center"><span class="step" style="flex:1">Paso ${i + 1} de ${l.steps.length}</span>${i ? '<button class="btn" id="back" style="flex:none">Atrás</button>' : ''}<button class="btn main" id="fwd" style="flex:none">${last ? 'Terminar' : 'Siguiente'}</button></div>`;
      $('.x', el).onclick = () => this.endLesson(); $('#fwd').onclick = () => (last ? this.endLesson() : this.stepLesson(1)); if (i) $('#back').onclick = () => this.stepLesson(-1); return;
    }
    const tabs = `${x}<div class="tabs"><button data-tab="tonight" aria-pressed="${this.tab === 'tonight'}">Esta noche</button><button data-tab="plan" aria-pressed="${this.tab === 'plan'}">Planificar</button><button data-tab="learn" aria-pressed="${this.tab === 'learn'}">Aprender</button></div>`;
    if (this.tab === 'tonight') {
      const { t, items } = this.tonight(), later = t - state.time > 60000;
      el.innerHTML = `${tabs}<h3>${later ? `Desde las ${this.hm(t)} busca esto` : 'Esto se ve ahora mismo'}</h3>${this.moved ? '' : '<p class="tip">Arrastra para mirar alrededor. Gira la rueda para acercarte: aparecen más estrellas.</p>'}<ul>${items.map((i) => `<li><button data-go="${i.id}"><b>${esc(i.name)}</b><span>${i.note}</span></button></li>`).join('')}</ul>${later ? '<button class="btn main dusk">Ver el cielo de esta noche</button>' : ''}`;
      if (later) $('.dusk', el).onclick = () => { this.act.setTime(t); this.act.look(28, state.place.lat < 0 ? 180 : 0, 90); this.renderGuide(); };
      el.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => (b.onclick = () => { if (later) this.act.setTime(t); this.act.goTo(b.dataset.go!); if (later) this.renderGuide(); }));
    } else if (this.tab === 'plan') this.renderPlan(el, tabs);
    else {
      const ls = lessons(state.place.lat); el.innerHTML = `${tabs}<h3>Lecciones cortas en el cielo</h3><ul>${ls.map((l, i) => `<li><button data-l="${i}"><b>${esc(l.title)}</b><span>${l.steps.length} pasos, ${l.minutes} min</span></button></li>`).join('')}</ul>`;
      el.querySelectorAll<HTMLElement>('[data-l]').forEach((b) => (b.onclick = () => this.startLesson(ls[+b.dataset.l!])));
    }
    $('.x', el).onclick = () => { this.open = false; this.renderGuide(); }; el.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => (b.onclick = () => { this.tab = b.dataset.tab as 'learn'; this.renderGuide(); }));
  }
  /** Las próximas 30 noches según sus horas oscuras y sin Luna. */
  private renderPlan(el: HTMLElement, tabs: string) {
    const p = state.place, tz = p.tz, key = [this.day.start, state.time - this.day.start < 43200000, p.lat, p.lon, tz].join(); if (this.nights?.key !== key) this.nights = { key, list: nextNights(state.time, p) };
    const { list } = this.nights, best = bestNights(list), top = Math.max(3600000, ...list.map((n) => n.dark)), date = (ms: number) => new Intl.DateTimeFormat('es-CL', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short' }).format(ms);
    const say = (n: Night) => n.dark ? `${span(n.dark)} sin Luna, desde las ${this.hm(n.from)}` : 'Sin horas oscuras';
    el.innerHTML = `${tabs}<h3>Mejores noches para ver estrellas</h3><p class="tip">Horas de cielo oscuro y sin Luna en las próximas 30 noches.</p>
      <div class="bars">${list.map((n, i) => `<button data-n="${i}"${best.includes(n) ? ' class="best"' : ''} title="${date(n.noon)}: ${say(n)}" aria-label="${date(n.noon)}: ${say(n)}"><i style="height:${Math.round((n.dark / top) * 100)}%"></i></button>`).join('')}</div><div class="ends"><span>${date(list[0].noon)}</span><span>${date(list[list.length - 1].noon)}</span></div>
      ${best.length ? `<ul>${best.map((n) => `<li><button data-n="${list.indexOf(n)}"><b>${date(n.noon)}</b><span>${say(n)}</span></button></li>`).join('')}</ul>` : '<p>En estas fechas no hay noches con una hora completa de oscuridad en este lugar.</p>'}`;
    el.querySelectorAll<HTMLElement>('[data-n]').forEach((b) => (b.onclick = () => { const n = list[+b.dataset.n!]; this.act.setTime(n.from ?? n.noon + 43200000); this.act.look(28, p.lat < 0 ? 180 : 0, 90); }));
  }
  private startLesson(l: Lesson) { this.act.select(null); this.lesson = { l, i: 0, layers: { ...state.layers }, bortle: state.bortle }; this.stepLesson(0); }
  private stepLesson(d: number) { this.lesson!.i += d; this.stage(this.lesson!.l.steps[this.lesson!.i].scene); this.renderGuide(); }
  private endLesson() {
    Object.assign(state.layers, this.lesson!.layers); state.bortle = this.lesson!.bortle; state.highlight = null; this.lesson = null; this.act.trails(false); state.rate = 1; this.act.setMode('sky'); this.open = true; this.syncToggles(); this.renderGuide();
  }
  private stage(s: Scene) {
    const a = this.act; Object.assign(state.layers, this.lesson!.layers, s.layers); state.bortle = s.bortle ?? this.lesson!.bortle; state.highlight = s.highlight ?? null;
    if (s.mode && s.mode !== state.mode) a.setMode(s.mode); if (s.sunView) state.sunView = s.sunView;
    if (s.hour !== undefined) { const { y, m, d } = localDate(state.time, state.place.tz); a.setTime(s.hour < 0 ? (this.day.set ?? state.time) - 900000 : localToUtc(y, m, d, s.hour, state.place.tz)); }
    a.trails(!!s.trails); state.rate = s.rate ?? 1; state.playing = true; if (state.rate !== 1) state.live = false;
    if (s.target) { const show = state.selected; a.goTo(s.target, s.fov); state.selected = show; } if (s.altAz) a.look(s.altAz[0], s.altAz[1], s.fov ?? 80);
    this.syncToggles();
  }

  // ---------- Panel del Sol ----------
  private renderSun() {
    const d = this.day, el = $('#sun'), t = state.time, { morning: am, evening: pm } = d;
    const ev: [string, Phase, number | null][] = [['Hora azul', 'blue', am.blue], ['Hora dorada', 'golden', am.golden], ['Sale el Sol', 'golden', d.rise], ['Pleno día', 'day', am.end], ['Mediodía solar', 'day', d.noon], ['Hora dorada', 'golden', pm.golden], ['Se pone el Sol', 'golden', d.set], ['Hora azul', 'blue', pm.blue], ['Crepúsculo', 'twilight', pm.end], ['Noche cerrada', 'night', pm.night]];
    const list = ev.filter((e): e is [string, Phase, number] => e[2] !== null).sort((a, b) => a[2] - b[2]); let cur = -1; list.forEach((e, i) => { if (e[2] <= t) cur = i; });
    const { title: next, sub } = goldenStatus(t, state.place, d);
    const y = sunDay(d.start - 3600000 * 12, state.place).daylight, diff = Math.round((d.daylight - y) / 1000), change = Math.abs(diff) < 5 ? 'igual que ayer' : `${Math.abs(diff) >= 60 ? `${Math.floor(Math.abs(diff) / 60)} min ` : ''}${Math.abs(diff) % 60} s ${diff > 0 ? 'más' : 'menos'} que ayer`;
    if (!el.firstChild) { el.innerHTML = `<h2 class="next"></h2><p class="sub"></p><ul class="phases"></ul><p class="cap light"></p><p class="chg"></p><p class="cap">Todo el año</p><canvas id="year" aria-label="Mapa de luz del año. Haz clic para ir a ese día y hora."></canvas><div class="months">${'EFMAMJJASOND'.split('').map((x) => `<span>${x}</span>`).join('')}</div>`; $('#year').onclick = (e) => { const b = $('#year').getBoundingClientRect(), yy = localDate(state.time, state.place.tz).y, day = Math.floor(((e.clientX - b.left) / b.width) * 365.2), h = ((e.clientY - b.top) / b.height) * 24; this.act.setTime(localToUtc(yy, 1, 1 + day, 0, state.place.tz) + h * 3600000); }; $('.phases', el).onclick = (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-t]'); if (b) this.act.setTime(+b.dataset.t!); }; }
    const set = (s: string, v: string) => { const n = $(s, el); if (n.textContent !== v) n.textContent = v; };
    set('.next', next); set('.sub', sub); set('.light', `${span(d.daylight)} de luz`); set('.chg', `${change[0].toUpperCase()}${change.slice(1)}. Al mediodía el Sol llega a ${Math.round(d.noonAlt)}°.`);
    const ul = $('.phases', el), k = [d.start, state.place.lat, state.place.lon, cur].join(); if (ul.dataset.k !== k) { ul.dataset.k = k; ul.innerHTML = list.map(([n, c, ms], i) => `<li><button data-t="${ms}" class="${i === cur ? 'on' : i < cur ? 'past' : ''}" title="${PHASE_NAME[c]}"><i style="background:${PHASE_COLOR[c]}"></i>${n}<b>${this.hm(ms)}</b></button></li>`).join(''); }
    this.drawYear();
  }
  private yearImage = document.createElement('canvas');
  private drawYear() {
    const c = $<HTMLCanvasElement>('#year'), { lat, lon, tz } = state.place, { y } = localDate(state.time, tz), key = `${lat},${lon},${y}`, W = 365, H = 144;
    if (key !== this.yearKey) {
      this.yearKey = key; const im = this.yearImage; im.width = W; im.height = H; const g = im.getContext('2d')!, data = g.createImageData(W, H);
      for (let d = 0; d < W; d++) { const t0 = localToUtc(y, 1, 1 + d, 0, tz); for (let h = 0; h < H; h++) { const [r, gr, b] = skyRgb(sunAltAz(t0 + h * 600000, lat, lon).alt), o = (h * W + d) * 4; data.data.set([r, gr, b, 255], o); } } g.putImageData(data, 0, 0);
    }
    const dpr = devicePixelRatio, w = c.clientWidth, h = c.clientHeight; c.width = w * dpr; c.height = h * dpr; const g = c.getContext('2d')!; g.scale(dpr, dpr); g.imageSmoothingQuality = 'high'; g.drawImage(this.yearImage, 0, 0, w, h);
    const day = (this.day.start - localToUtc(y, 1, 1, 0, tz)) / 86400000, x = ((day + 0.5) / 365) * w, yy = ((state.time - this.day.start) / 86400000) * h; g.fillStyle = 'rgb(255 255 255 / 75%)'; g.fillRect(x - 0.75, 0, 1.5, h); g.beginPath(); g.arc(x, yy, 5, 0, 7); g.fillStyle = '#fdd782'; g.fill(); g.strokeStyle = '#0a0130'; g.lineWidth = 2; g.stroke();
  }

  // ---------- Lugar ----------
  nearest(lat: number, lon: number) { let best = this.cities[0], bd = Infinity; const k = Math.cos((lat * Math.PI) / 180); for (const c of this.cities) { const dl = Math.abs(c[4] - lon), d = (c[3] - lat) ** 2 + (Math.min(dl, 360 - dl) * k) ** 2; if (d < bd) { bd = d; best = c; } } return { city: best, far: Math.sqrt(bd) > 0.7 }; }
  placeAt(lat: number, lon: number, gps = false): Place { const { city, far } = this.nearest(lat, lon); return { name: far ? `${num(Math.abs(lat), 2)}° ${lat < 0 ? 'S' : 'N'}, ${num(Math.abs(lon), 2)}° ${lon < 0 ? 'O' : 'E'}` : city[0], detail: city[2], lat, lon, tz: city[5], gps }; }
  static fromCity = (c: City): Place => ({ name: c[0], detail: [c[1], c[2]].filter(Boolean).join(', '), lat: c[3], lon: c[4], tz: c[5] });
  /** Por ahora la lectura automática existe solo en Windows. */
  private canLocate = window.noctellia?.platform === 'win32';
  openPlace() {
    const d = $<HTMLDialogElement>('#placebox');
    d.innerHTML = `<button class="btn icon" style="position:absolute;right:16px;top:16px" aria-label="Cerrar" id="pclose">${icons.close}</button><h2>¿Desde dónde miras?</h2><div class="gps"${this.canLocate ? '' : ' hidden'}><button class="btn main" id="gps">${icons.pin}Usar mi ubicación</button><p class="status" role="status" hidden></p></div><input type="text" id="city" placeholder="${this.canLocate ? 'O escribe' : 'Escribe'} una ciudad" aria-label="Ciudad" autocomplete="off" spellcheck="false"><ul class="options" id="cities"></ul><form class="coords"><label>Latitud<input type="number" id="lat" min="-90" max="90" step="any" value="${state.place.lat.toFixed(3)}" required></label><label>Longitud<input type="number" id="lon" min="-180" max="180" step="any" value="${state.place.lon.toFixed(3)}" required></label><button class="btn">Ir</button></form>`;
    const go = (p: Place) => { this.act.setPlace(p); d.close(); }, city = $<HTMLInputElement>('#city'), ul = $('#cities');
    const paint = () => { const k = plain(city.value.trim()), r = (k ? this.cities.filter((c) => plain(c[0]).startsWith(k)) : this.cities.filter((c) => c[5] === state.place.tz)).slice(0, 30); ul.innerHTML = r.map((c) => `<li tabindex="0" data-i="${this.cities.indexOf(c)}">${esc(c[0])}<span>${esc([c[1], c[2]].filter(Boolean).join(', '))}</span></li>`).join('') || '<li class="none">No está en la lista. Escribe sus coordenadas abajo.</li>'; };
    city.oninput = paint; city.onkeydown = (e) => { if (e.key === 'Enter') $<HTMLElement>('li[data-i]', ul)?.click(); }; paint();
    ul.onclick = (e) => { const li = (e.target as Element).closest<HTMLElement>('[data-i]'); if (li) go(UI.fromCity(this.cities[+li.dataset.i!])); }; ul.onkeydown = (e) => { if (e.key === 'Enter') (e.target as HTMLElement).click(); };
    $<HTMLFormElement>('.coords', d).onsubmit = (e) => { e.preventDefault(); go(this.placeAt(+$<HTMLInputElement>('#lat').value, +$<HTMLInputElement>('#lon').value)); };
    $('#pclose').onclick = () => d.close(); d.onclick = (e) => { if (e.target === d) d.close(); };
    $('#gps').onclick = async () => {
      const s = $('.status', d), b = $<HTMLButtonElement>('#gps'); s.hidden = false; s.textContent = 'Preguntando a Windows dónde estás…'; b.disabled = true;
      const r = await (window.noctellia?.readLocation() ?? Promise.resolve({ error: 'unavailable' } as { lat?: number; lon?: number; error?: string })); b.disabled = false; if (!d.open) return;
      if (r.lat !== undefined && r.lon !== undefined) return go(this.placeAt(r.lat, r.lon, true));
      if (r.error === 'denied') { s.innerHTML = 'Windows tiene la ubicación desactivada. Actívala en <button id="cfg">Configuración</button> y vuelve a intentarlo, o elige una ciudad.'; $('#cfg').onclick = () => window.noctellia?.openLocationSettings(); }
      else s.textContent = 'Windows no pudo determinar tu ubicación. Elige una ciudad o escribe tus coordenadas.';
    };
    d.showModal(); city.focus();
  }
}
