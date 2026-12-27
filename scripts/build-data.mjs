// Convierte los catálogos (d3-celestial, city-timezones) y texturas de NASA en
// archivos compactos dentro de public/. Solo hace falta ejecutarlo si cambian las fuentes.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';
import cityModule from 'city-timezones';

const SRC = 'node_modules/d3-celestial/data/';
const read = (n) => JSON.parse(readFileSync(`${SRC}${n}.json`, 'utf8'));
const save = (n, d) => writeFileSync(`public/data/${n}.json`, JSON.stringify(d));
mkdirSync('public/data', { recursive: true });
mkdirSync('public/img', { recursive: true });

const DEG = Math.PI / 180;
const norm = (ra) => ((ra % 360) + 360) % 360;
const round = (v, d = 4) => +v.toFixed(d);

// ---------- Estrellas ----------
const names = read('starnames');
const stars = read('stars.14').features
  .map((f) => ({
    hip: f.id,
    ra: norm(f.geometry.coordinates[0]),
    dec: f.geometry.coordinates[1],
    mag: +f.properties.mag,
    bv: Number.isFinite(parseFloat(f.properties.bv)) ? parseFloat(f.properties.bv) : 0.6,
  }))
  .filter((s) => Number.isFinite(s.mag))
  .sort((a, b) => a.mag - b.mag);
const F = 6;
const buf = new Float32Array(stars.length * F);
stars.forEach((s, i) => {
  const c = Math.cos(s.dec * DEG);
  buf.set([c * Math.cos(s.ra * DEG), c * Math.sin(s.ra * DEG), Math.sin(s.dec * DEG), s.mag, s.bv, s.hip], i * F);
});
writeFileSync('public/data/stars.bin', Buffer.from(buf.buffer));

const SPANISH = { 60718: 'Ácrux', 30438: 'Canopus', 71683: 'Alfa Centauri', 7588: 'Achernar', 25930: 'Mintaka', 68702: 'Hadar' };
const info = {};
for (const s of stars) {
  const n = names[s.hip];
  if (!n) continue;
  const name = SPANISH[s.hip] || n.es || n.name || '';
  if (!name && !(s.mag < 5.5 && (n.bayer || n.flam))) continue;
  info[s.hip] = [name, n.bayer || n.flam || '', n.c || ''];
}
save('starnames', info);

// ---------- Constelaciones ----------
const FIX = {
  Oct: 'Octante', Dor: 'Dorado', Lep: 'Liebre', CVn: 'Perros de Caza', Cnc: 'Cáncer', Psc: 'Piscis', Tau: 'Tauro',
  Gem: 'Géminis', Vir: 'Virgo', Lib: 'Libra', Car: 'Quilla', Ari: 'Aries', Com: 'Cabellera de Berenice', Hyi: 'Hidra Austral',
};
const lines = Object.create(null);
for (const f of read('constellations.lines').features) (lines[f.id] ??= []).push(...f.geometry.coordinates);
const seen = new Set();
save('constellations', read('constellations').features.filter((f) => !seen.has(f.id) && seen.add(f.id)).map((f) => ({
  id: f.id,
  name: FIX[f.id] || f.properties.es,
  latin: f.properties.name.replace(/ (Caput|Cauda)$/, ''),
  rank: +f.properties.rank,
  center: [round(norm(f.geometry.coordinates[0])), round(f.geometry.coordinates[1])],
  lines: (lines[f.id] || []).map((l) => l.map(([a, d]) => [round(norm(a)), round(d)])),
})));

// ---------- Cielo profundo ----------
const ES = {
  M1: 'Nebulosa del Cangrejo', M6: 'Cúmulo de la Mariposa', M7: 'Cúmulo de Ptolomeo', M8: 'Nebulosa de la Laguna', M11: 'Cúmulo del Pato Salvaje',
  M13: 'Gran Cúmulo de Hércules', M16: 'Nebulosa del Águila', M17: 'Nebulosa Omega', M20: 'Nebulosa Trífida', M27: 'Nebulosa Dumbbell',
  M31: 'Galaxia de Andrómeda', M33: 'Galaxia del Triángulo', M42: 'Nebulosa de Orión', M44: 'El Pesebre', M45: 'Las Pléyades', M51: 'Galaxia del Remolino',
  M57: 'Nebulosa del Anillo', M63: 'Galaxia del Girasol', M64: 'Galaxia del Ojo Negro', M76: 'Pequeña Dumbbell', M81: 'Galaxia de Bode', M82: 'Galaxia del Cigarro',
  M83: 'Molinete Austral', M97: 'Nebulosa del Búho', M101: 'Galaxia del Molinete', M104: 'Galaxia del Sombrero', M22: 'Gran Cúmulo de Sagitario',
  'NGC 3372': 'Nebulosa de Carina', 'NGC 5139': 'Omega Centauri', 'NGC 104': '47 Tucanae', 'IC 2602': 'Pléyades del Sur', 'NGC 292': 'Pequeña Nube de Magallanes',
  'PGC 17223': 'Gran Nube de Magallanes', 'C 41': 'Las Híades', 'NGC 869': 'Doble Cúmulo de Perseo', 'NGC 2244': 'Cúmulo de la Roseta', 'NGC 3532': 'Cúmulo del Pozo de los Deseos',
};
const KIND = { oc: 'open', gc: 'globular', sfr: 'nebula', en: 'nebula', rn: 'nebula', pn: 'planetary', snr: 'planetary', s: 'galaxy', e: 'galaxy', i: 'galaxy', sd: 'galaxy' };
const dso = [];
const add = (f, id) => {
  const type = id === 'NGC 292' || id === 'PGC 17223' ? 'cloud' : KIND[f.properties.type];
  if (!type) return;
  const [a, b] = String(f.properties.dim).split('x').map(Number);
  dso.push({ id, name: ES[id] || '', type, mag: +f.properties.mag, size: a || 5, ratio: round((b || a || 5) / (a || 5), 2), ra: round(norm(f.geometry.coordinates[0])), dec: round(f.geometry.coordinates[1]) });
};
read('messier').features.forEach((f) => add(f, f.id));
const south = ['PGC 17223', 'NGC 292', 'NGC 3372', 'NGC 5139', 'NGC 104', 'IC 2602', 'C 41', 'NGC 869', 'NGC 2244', 'NGC 3532', 'NGC 2516', 'IC 2391', 'NGC 6231', 'NGC 2451', 'Cr 399'];
read('dsos.bright').features.filter((f) => south.includes(f.id)).forEach((f) => add(f, f.id));
save('dso', dso);

// ---------- Ciudades ----------
const country = new Intl.DisplayNames(['es'], { type: 'region' });
const TILDES = Object.fromEntries(['CL:Concepción', 'CL:Viña del Mar', 'CL:Copiapó', 'CL:Curicó', 'CL:Chillán', 'CL:Los Ángeles', 'CL:Constitución', 'CO:Bogotá', 'CO:Medellín', 'CO:Cúcuta', 'CO:Ibagué', 'CO:Popayán', 'PE:Junín', 'MX:Mérida', 'MX:León', 'MX:Cancún', 'MX:Culiacán', 'MX:Torreón', 'AR:Tucumán', 'AR:Córdoba', 'AR:Neuquén', 'PY:Asunción', 'PA:Panamá', 'CR:San José', 'ES:Málaga', 'ES:Cádiz', 'ES:Córdoba', 'ES:León', 'ES:Logroño', 'BR:São Paulo', 'BR:Brasília'].map((x) => [x.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), x.slice(3)]));
const cities = (cityModule.default || cityModule).cityMapping
  .filter((c) => c.timezone && c.iso2)
  .sort((a, b) => b.pop - a.pop)
  .map((c) => {
    // La fuente viene sin tildes: se recuperan de la provincia homónima o de esta lista.
    const bare = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const city = TILDES[`${c.iso2}:${c.city}`] ?? (bare(c.province) === c.city ? c.province : c.city);
    let pais = c.country;
    try { pais = country.of(c.iso2) || pais; } catch { /* código no estándar */ }
    return [city, c.province || '', pais, round(c.lat, 3), round(c.lng, 3), c.timezone];
  });
save('cities', cities);

// ---------- Vía Láctea: isófotas reales a textura ecuatorial ----------
const W = 2048, H = 1024;
const layers = read('mw').features.map((f, level) => {
  let d = '';
  for (const poly of f.geometry.coordinates) for (const ring of poly) {
    let prev = ring[0][0], x = prev;
    const pts = ring.map(([ra, dec]) => {
      let step = ra - prev;
      if (step > 180) step -= 360; else if (step < -180) step += 360;
      prev = ra; x += step;
      return [x, dec];
    });
    // Un anillo que rodea todo el cielo se cierra pasando por el polo norte.
    if (Math.abs(pts.at(-1)[0] - pts[0][0]) > 180) pts.push([pts.at(-1)[0], 95], [pts[0][0], 95]);
    for (const off of [-720, -360, 0, 360, 720])
      d += 'M' + pts.map(([a, b]) => `${(((a + off + 180) / 360) * W).toFixed(1)} ${(((90 - b) / 180) * H).toFixed(1)}`).join('L') + 'Z';
  }
  return { d, blur: [16, 11, 8, 5, 4][level] };
});
let acc = new Float32Array(W * H);
await Promise.all(layers.map(async ({ d, blur }) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%"/><path fill="#fff" fill-rule="evenodd" d="${d}"/></svg>`;
  const raw = await sharp(Buffer.from(svg), { unlimited: true }).blur(blur).greyscale().raw().toBuffer();
  for (let i = 0; i < acc.length; i++) acc[i] += raw[i] / 5;
}));
await sharp(Buffer.from(Uint8Array.from(acc)), { raw: { width: W, height: H, channels: 1 } }).png().toFile('public/img/milkyway.png');

// ---------- Texturas y mascota ----------
const G = 'node_modules/three-globe/example/img/', M = 'node_modules/globe.gl/example/moon-landing-sites/';
const svgBg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect x="12" y="12" width="488" height="488" rx="116" fill="#4b3f94" stroke="#0e0b2b" stroke-width="16"/><circle cx="256" cy="270" r="186" fill="#ffd97a"/></svg>');
const head = await sharp('assets/noctellia.webp').extract({ left: 340, top: 40, width: 800, height: 740 }).resize(440).png().toBuffer();
await Promise.all([
  sharp(`${M}lunar_surface.jpg`, { limitInputPixels: false }).resize(8192, 4096).jpeg({ quality: 78 }).toFile('public/img/moon.jpg'),
  sharp(`${M}lunar_surface.jpg`, { limitInputPixels: false }).resize(4096, 2048).jpeg({ quality: 80 }).toFile('public/img/moon-lite.jpg'),
  sharp(`${G}earth-blue-marble.jpg`).jpeg({ quality: 88 }).toFile('public/img/earth-day.jpg'),
  sharp(`${G}earth-night.jpg`).jpeg({ quality: 85 }).toFile('public/img/earth-night.jpg'),
  sharp(`${G}earth-water.png`).greyscale().png().toFile('public/img/earth-water.png'),
  sharp('assets/noctellia.webp').trim().resize(900, 900, { fit: 'inside' }).webp({ quality: 90 }).toFile('public/img/fox.webp'),
  sharp('assets/noctellia.webp').trim().resize(280, 280, { fit: 'inside' }).webp({ quality: 90 }).toFile('public/img/fox-small.webp'),
  sharp(svgBg).composite([{ input: head, left: 40, top: 84 }, { input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect x="12" y="12" width="488" height="488" rx="116" fill="none" stroke="#0e0b2b" stroke-width="16"/></svg>') }]).png().toFile('build/icon.png'),
]);
await sharp('build/icon.png').resize(64).png().toFile('public/img/icon.png');
console.log({ stars: stars.length, named: Object.keys(info).length, constellations: seen.size, dso: dso.length, cities: cities.length });
