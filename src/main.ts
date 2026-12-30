import '@fontsource/caprasimo/400.css';
import '@fontsource-variable/atkinson-hyperlegible-next';
import './style.css';
if (window.noctellia?.platform === 'darwin') document.documentElement.classList.add('mac');
import * as THREE from 'three';
import { DEG, clamp, dot, fromAltAz, shiftDays, table, type Vec3 } from './astro.ts';
import { startAlerts } from './alerts.ts';
import { Engine } from './engine.ts';
import { Objects } from './objects.ts';
import { STRIDE, loadCatalog, starDir, starHip, starMag } from './sky/catalog.ts';
import { Sky } from './sky/sky.ts';
import { restore, save, state } from './state.ts';
import { MoonView } from './moon/moonview.ts';
import { SunView } from './sun/sunview.ts';
import { drawLabels, type Label } from './ui/labels.ts';
import { UI, type Actions } from './ui/ui.ts';
import { Navigator } from './view.ts';
import { BODY_TEXT } from './content.ts';

const stage = document.querySelector<HTMLElement>('#stage')!, canvas = document.querySelector<HTMLCanvasElement>('#view')!, overlay = document.querySelector<HTMLCanvasElement>('#labels')!, ctx = overlay.getContext('2d')!;
const engine = new Engine(canvas), loader = new THREE.TextureLoader();
const texture = async (name: string, set: Partial<THREE.Texture> = {}) => { const t = await loader.loadAsync(`./img/${name}`); t.anisotropy = 8; Object.assign(t, set); return t; };

const known = restore(); state.lite = state.quality === 'lite' || (state.quality === 'auto' && !engine.powerful);
const restoredLite = state.lite;
const [catalog, milky, moon, fox, day, night, water] = await Promise.all([
  loadCatalog(), texture('milkyway.png', { wrapS: THREE.RepeatWrapping, generateMipmaps: false, minFilter: THREE.LinearFilter }), texture(restoredLite ? 'moon-lite.jpg' : 'moon.jpg', { wrapS: THREE.RepeatWrapping }), texture('fox.webp', { colorSpace: THREE.SRGBColorSpace }),
  texture('earth-day.jpg', { wrapS: THREE.RepeatWrapping }), texture('earth-night.jpg', { wrapS: THREE.RepeatWrapping }), texture('earth-water.png', { wrapS: THREE.RepeatWrapping }), document.fonts.load('16px Caprasimo'), document.fonts.load("600 14px 'Atkinson Hyperlegible Next Variable'"),
]);
if (!known) {
  // Primer inicio: la ciudad más poblada de la zona horaria del equipo.
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, city = catalog.cities.find((c) => c[5] === tz); if (city) state.place = UI.fromCity(city);
  state.place = { ...state.place, guess: true }; save(); // el widget lee el mismo lugar
}
const sky = new Sky(engine, catalog, { milky, moon }), sun = new SunView(engine, sky, stage, { moon, fox, day, night, water }), lunar = new MoonView(engine, sky, moon), nav = new Navigator(sky), things = new Objects(catalog, sky);
let touched = 0, slow = 0, beforeBino = 78, hidGround = false;
const showGround = () => { if (hidGround) { hidGround = false; state.layers.ground = true; ui.syncToggles(); } };

/** Aplica la calidad elegida sin reiniciar. */
function applyQuality(lite = state.quality === 'lite' || (state.quality === 'auto' && !engine.powerful)) {
  state.lite = lite; engine.applyQuality(); sky.applyQuality(); sun.applyQuality(); resize();
}
const actions: Actions = {
  quality(q) { state.quality = q; slow = 0; applyQuality(); save(); ui.syncToggles(); },
  goTo(id, fov) {
    const t = things.get(id); if (!t) return;
    sky.updateTime(performance.now()); // la hora pudo cambiar en este mismo clic
    if (W < 1500) ui.collapse();
    if (state.binoculars) actions.binoculars(false);
    // Si el astro está bajo el horizonte, el suelo se aparta mientras dure la visita.
    if (things.world(t)[1] > 0) showGround(); else if (state.layers.ground && !state.highlight) { hidGround = true; state.layers.ground = false; ui.syncToggles(); }
    actions.select(id); nav.fly(() => things.world(t), fov ?? (id.startsWith('con:') ? t.zoom : id.startsWith('dso:') ? clamp(t.zoom * 2.5, 3, 30) : Math.min(state.view.fov, 45)));
  },
  look: (alt, az, fov) => { showGround(); nav.fly(() => fromAltAz(alt, az), fov, false); },
  zoom: (f) => nav.zoom(f),
  setTime(ms) { state.time = ms; state.live = false; if (state.rate === 1) state.playing = true; ui.refreshDay(); ui.syncToggles(); },
  now() { state.time = Date.now(); state.live = true; state.playing = true; state.rate = 1; ui.refreshDay(); ui.syncToggles(); ui.renderGuide(); },
  setPlace(p) { state.place = p; save(); ui.refreshDay(); ui.syncToggles(); ui.renderGuide(); },
  setMode(m) { state.mode = m; sun.controls.enabled = m === 'sun'; ui.syncToggles(); if (m === 'sun') (document.querySelector('#sun') as HTMLElement).hidden = false; },
  map() { showGround(); if (state.view.alt > 85 && state.view.fov > 150) return actions.look(24, state.place.lat < 0 ? 180 : 0, 78); if (state.binoculars) actions.binoculars(false); nav.fly(() => fromAltAz(90, 180), 216, false); },
  binoculars(on = !state.binoculars) { if (on === state.binoculars) return; state.binoculars = on; if (on) { beforeBino = state.view.fov; nav.zoom(9 / nav.goal); } else nav.zoom(beforeBino / nav.goal); ui.syncToggles(); },
  trails(on = !state.trails) { if (on === state.trails) return; state.trails = on; if (on && state.rate < 600) { state.rate = 600; state.playing = true; state.live = false; } else if (!on) state.rate = 1; ui.syncToggles(); },
  stars(on = !state.stars) { state.stars = on; touched = performance.now(); ui.syncToggles(); },
  select(id) { state.selected = id; if (!id) { nav.follow = null; showGround(); } ui.syncToggles(); ui.renderCard(id ? things.get(id) : null); },
};
sky.updateTime(0);
const ui = new UI(things, catalog.cities, actions);
ui.refreshDay();
state.view.az = state.place.lat < 0 ? 180 : 0;

// Si Windows permite la ubicación, se usa sin preguntar de nuevo; si no, queda la última o la de la zona horaria.
if (window.noctellia?.platform === 'win32' && (!known || state.place.gps)) window.noctellia?.readLocation().then((r) => { if (r.lat !== undefined && r.lon !== undefined) actions.setPlace(ui.placeAt(r.lat, r.lon, true)); });

// ---------- Puntero y teclado ----------
let W = 1, H = 1, explored = false, down: { x: number; y: number; moved: boolean } | null = null, hover = { x: -1, y: -1, dirty: false };
const pointers = new Map<number, { x: number; y: number }>(); let pinch = 0;
stage.addEventListener('pointerdown', (e) => { if (state.mode !== 'sky') return; stage.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); down = { x: e.clientX, y: e.clientY, moved: pointers.size > 1 }; pinch = 0; nav.hold(); });
stage.addEventListener('pointermove', (e) => {
  hover = { x: e.clientX, y: e.clientY, dirty: true }; const last = pointers.get(e.pointerId); if (!last || !down) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) { const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) nav.zoom(pinch / d, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); pinch = d; return; }
  if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) return; down.moved = true; stage.classList.add('dragging'); nav.drag(e.clientX - last.x, e.clientY - last.y);
});
const release = (e: PointerEvent) => { pointers.delete(e.pointerId); stage.classList.remove('dragging'); if (e.type === 'pointerup' && down && !down.moved) { const id = pick(e.clientX, e.clientY); if (id || !state.selected) actions.select(id); else actions.select(null); } if (!pointers.size) { down = null; nav.release(); } };
stage.addEventListener('pointerup', release); stage.addEventListener('pointercancel', release);
// En el modo Luna, arrastrar recorre los días: el ancho de media ventana equivale a una lunación.
const stepDay = (n: number) => actions.setTime(shiftDays(state.time, n, state.place.tz));
let turning: { x: number; time: number } | null = null;
stage.addEventListener('pointerdown', (e) => { if (state.mode !== 'moon') return; stage.setPointerCapture(e.pointerId); turning = { x: e.clientX, time: state.time }; stage.classList.add('dragging'); });
stage.addEventListener('pointermove', (e) => { if (turning && e.clientX !== turning.x) actions.setTime(shiftDays(turning.time, Math.round(((e.clientX - turning.x) / (W * 0.5)) * 29.53), state.place.tz)); });
for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, () => { turning = null; stage.classList.remove('dragging'); });
stage.addEventListener('pointerleave', () => { hover = { x: -1, y: -1, dirty: true }; });
stage.addEventListener('dblclick', (e) => { if (state.mode !== 'sky') return; const id = pick(e.clientX, e.clientY), t = id && things.get(id); if (t) actions.goTo(t.id, t.zoom); else nav.zoom(0.5, { x: e.clientX, y: e.clientY }); });
stage.addEventListener('wheel', (e) => { if (state.mode !== 'sky') return; e.preventDefault(); if (!explored) { explored = true; ui.learnedToMove(); } nav.zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0017), { x: e.clientX, y: e.clientY }); }, { passive: false });
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ui.focusSearch(); return; }
  if ((e.target as Element).closest('input, select, dialog') || e.ctrlKey || e.altKey || e.metaKey) return;
  const inButton = !!(e.target as Element).closest('button'), s = state.view.fov * 0.07;
  const keys: Record<string, () => void> = {
    '/': () => ui.focusSearch(), l: () => actions.setMode(state.mode === 'moon' ? 'sky' : 'moon'), w: () => void window.noctellia?.openWidget(), b: () => state.mode === 'sky' && actions.binoculars(), r: () => state.mode === 'sky' && actions.trails(), e: () => state.mode === 'sky' && actions.stars(), m: () => state.mode === 'sky' && actions.map(), '+': () => nav.zoom(0.75), '=': () => nav.zoom(0.75), '-': () => nav.zoom(1 / 0.75),
    arrowleft: () => { nav.follow = null; nav.turn(-s, 0); }, arrowright: () => { nav.follow = null; nav.turn(s, 0); }, arrowup: () => { nav.follow = null; nav.turn(0, s); }, arrowdown: () => { nav.follow = null; nav.turn(0, -s); }, escape: () => actions.select(null), c: () => { state.layers.figures = !state.layers.figures; ui.syncToggles(); save(); },
    ...(state.mode === 'moon' && { arrowleft: () => stepDay(-1), arrowright: () => stepDay(1) }),
  };
  if (e.key === ' ' && !inButton) { e.preventDefault(); ui.togglePlay(); return; }
  // Estas mueven o cambian el cielo: en los otros modos actuarían sobre algo que no se ve.
  const key = e.key.toLowerCase(), skyOnly = ['+', '=', '-', 'c', 'arrowup', 'arrowdown', ...(state.mode === 'moon' ? [] : ['arrowleft', 'arrowright'])];
  if (state.mode !== 'sky' && skyOnly.includes(key)) return;
  const f = keys[key]; if (f) { e.preventDefault(); f(); }
});

// ---------- Selección y etiquetas ----------
const visible = (w: Vec3) => !state.layers.ground || w[1] > 0;
function pick(x: number, y: number): string | null {
  let best: string | null = null, score = Infinity; const test = (id: string, d: Vec3, reach: number, bias: number) => { const w = sky.toWorld(d); if (!visible(w)) return; const p = sky.project(w, W, H); if (!p) return; const r = Math.hypot(p[0] - x, p[1] - y); if (r < reach && r + bias < score) { score = r + bias; best = id; } };
  const ppr = sky.pixelsPerRadian / engine.dpr;
  for (const [id, b] of sky.bodies) if (id === 'Sun' || id === 'Moon' || b.mag < sky.limit) test(`body:${id}`, b.dir, Math.max(20, b.radius * ppr), -14);
  if (state.layers.deep) for (const d of catalog.deep) if (d.mag < sky.limit + 1) test(`dso:${d.id}`, d.dir, clamp((d.size / 120) * DEG * ppr * 0.7, 14, 120), d.name ? 0 : 6);
  const look = nav.unproject(x, y), cos = Math.cos(Math.min(1.5, 24 / ppr)), m = sky.matrix, eq: Vec3 = [0, 1, 2].map((i) => m[0][i] * look[0] + m[1][i] * look[1] + m[2][i] * look[2]) as Vec3, s = catalog.stars;
  for (let i = 0; i < catalog.count && s[i * STRIDE + 3] < sky.limit; i++) { const o = i * STRIDE; if (s[o] * eq[0] + s[o + 1] * eq[1] + s[o + 2] * eq[2] > cos - 0.0002) test(`star:${s[o + 5]}`, starDir(catalog, i), 18, s[o + 3] * 1.6); }
  if (!best && state.layers.figures) for (const c of catalog.constellations) test(`con:${c.id}`, c.dir, 34, 0);
  return best;
}
const named: { hip: number; dir: Vec3; mag: number; name: string; proper: boolean }[] = [];
for (let i = 0; i < catalog.count; i++) { const hip = starHip(catalog, i), name = things.starLabel(hip); if (name) named.push({ hip, dir: starDir(catalog, i), mag: starMag(catalog, i), name, proper: !!catalog.names[hip][0] }); }

const inLens = ([x, y]: [number, number]) => !state.binoculars || Math.min(Math.hypot((x * 2 - W) / H - 0.3, (y * 2) / H - 1), Math.hypot((x * 2 - W) / H + 0.3, (y * 2) / H - 1)) < 0.8;
function skyLabels(): Label[] {
  const out: Label[] = [], put = (w: Vec3, text: string, kind: Label['kind'], o: Partial<Label> & { gap?: number } = {}) => { const p = sky.project(w, W, H); if (p && inLens(p)) out.push({ x: p[0] + (o.gap ?? 0), y: p[1], text, kind, ...o }); };
  const { fov } = state.view, sel = state.selected, ppr = sky.pixelsPerRadian / engine.dpr;
  const cardinal = ['Norte', 'Noreste', 'Este', 'Sureste', 'Sur', 'Suroeste', 'Oeste', 'Noroeste']; if (fov > 8) cardinal.forEach((t, i) => (fov < 130 || i % 2 === 0) && put(fromAltAz(fov > 130 ? -3 : -1.2 * Math.min(1, fov / 50), i * 45), t, 'cardinal', { align: 'center' }));
  if (!state.layers.names || state.trails) return out;
  for (const id of ['Sun', 'Moon', 'Venus', 'Jupiter', 'Mars', 'Saturn', 'Mercury', 'Uranus', 'Neptune'] as const) { const b = sky.bodies.get(id)!, w = sky.toWorld(b.dir); if (visible(w) && (id === 'Sun' || id === 'Moon' || b.mag < sky.limit - 0.3 || sel === `body:${id}`)) put(w, BODY_TEXT[id].name, id === 'Sun' ? 'sun' : 'body', { gap: b.radius * ppr * (id === 'Saturn' ? 2.3 : 1) }); }
  if (fov < 1.6) for (const m of sky.moons) { const w = sky.toWorld(m.dir); if (visible(w)) put(w, m.name, 'moonlet'); }
  const reach = Math.min(sky.limit - 1.2, table([[0.5, 9], [5, 7], [12, 5.6], [25, 4.2], [45, 2.7], [80, 1.75], [140, 1.3], [200, 0.9]], fov));
  if (state.layers.figures && fov > 9 && sky.limit > 2.5) for (const c of catalog.constellations) { const focus = state.highlight === `con:${c.id}` || sel === `con:${c.id}`; if (c.rank > (fov > 100 ? 1 : fov > 60 ? 2 : 3) && !focus) continue; const w = sky.toWorld(c.dir); if (visible(w)) put(w, c.name, 'constellation', { align: 'center', dim: focus ? 1 : 0.82 }); }
  for (const s of named) { if (s.mag > reach && sel !== `star:${s.hip}`) { if (s.mag > reach + 3) break; continue; } if (!s.proper && fov > 14) continue; const w = sky.toWorld(s.dir); if (visible(w)) put(w, s.name, 'star', { dim: clamp((sky.limit - s.mag) / 2, 0.35, 1) }); }
  if (state.layers.deep) for (const d of catalog.deep) { if (!d.name && fov > 18) continue; if (d.mag > sky.limit - (fov > 50 ? 2.2 : 0) || d.mag > (fov > 100 ? 2.5 : fov > 60 ? 4.2 : 12)) continue; const w = sky.toWorld(d.dir); if (visible(w)) put(w, d.name || d.id, 'deep', { gap: Math.min(60, (d.size / 120) * DEG * ppr * 0.6) }); }
  return out;
}

// ---------- Bucle ----------
let sharp = 1;
function resize() { W = innerWidth; H = innerHeight; engine.resize(W, H); sharp = Math.min(devicePixelRatio, 2); overlay.width = Math.round(W * sharp); overlay.height = Math.round(H * sharp); nav.size = { w: W, h: H }; }
addEventListener('resize', resize); applyQuality(); ui.syncToggles();
let last = performance.now();
for (const t of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'click']) addEventListener(t, () => { touched = performance.now(); }, { passive: true, capture: true });
function frame(now: number) {
  // En ligera se dibuja a 60 cuadros mientras algo se mueve y a 24 en reposo, para cuidar batería y temperatura.
  const active = nav.busy || (state.playing && state.rate > 1) || now - touched < 1200;
  if (state.lite && now - last < (active ? 1000 / 60 : 1000 / 24) - 3) return;
  const gap = now - last, dt = Math.min(0.1, gap / 1000); last = now;
  if (state.quality === 'auto' && !state.lite && document.hasFocus() && now > 6000 && gap < 400) { slow = Math.max(0, slow + (gap > 26 ? 1 : -1)); if (slow > 120) { applyQuality(true); ui.syncToggles(); } }
  if (state.live) state.time = Date.now(); else if (state.playing) state.time += dt * state.rate * 1000;
  sky.updateTime(now); nav.update(dt);
  const isSky = state.mode === 'sky', nightness = table([[-12, 1], [-2, 0.55], [8, 0.18]], sky.sunAlt);
  if (isSky) { sky.render(engine.scene); Object.assign(engine.bloom, { strength: 0.32 * nightness + 0.06, radius: 0.55, threshold: 1 }); }
  else if (state.mode === 'moon') { lunar.render(engine.scene); Object.assign(engine.bloom, { strength: 0.22, radius: 0.6, threshold: 1 }); }
  else { sun.render(engine.scene); Object.assign(engine.bloom, { strength: 0.42, radius: 0.6, threshold: 1.25 }); }
  engine.present(now);
  let cursor = null;
  if (isSky && state.selected && !state.selected.startsWith('con:')) { const t = things.get(state.selected), p = t && sky.project(things.world(t), W, H); if (p && t) { const b = sky.bodies.get(t.id.slice(5)), r = b ? b.radius * sky.pixelsPerRadian / engine.dpr : 0; if (r < H * 0.2) cursor = { x: p[0], y: p[1], r: Math.max(12, r * (t.id === 'body:Saturn' ? 2.4 : 1) + 8) }; } }
  drawLabels(ctx, isSky ? skyLabels() : state.mode === 'sun' ? sun.labels(W, H) : [], W, H, sharp, cursor, now, sky.sunAlt > -5 && !(state.mode === 'sun' && state.sunView === 'earth'));
  if (hover.dirty && !down) { hover.dirty = false; stage.classList.toggle('over', isSky && hover.x >= 0 && !!pick(hover.x, hover.y)); }
  ui.update(now);
}
engine.renderer.setAnimationLoop(frame); startAlerts();
requestAnimationFrame(() => setTimeout(() => document.querySelector('#splash')!.classList.add('done'), 350));
if (import.meta.env.DEV) Object.assign(window, { dev: { state, sky, sun, nav, actions, ui, engine, dot } });
