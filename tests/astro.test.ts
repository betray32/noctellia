import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from 'astronomy-engine';
import { skyMatrix, apply, radec, toAltAz, altAz, sunAltAz, sunDay, bodyState, localToUtc, dayBounds, phaseOf, moonPhaseName, earthFrame, seasons, galileanMoons, dot, type Place } from '../src/astro.ts';

const SCL: Place = { name: 'Santiago', detail: '', lat: -33.45, lon: -70.667, tz: 'America/Santiago' };
const TROMSO: Place = { name: 'Tromsø', detail: '', lat: 69.65, lon: 18.96, tz: 'Europe/Oslo' };
const near = (a: number, b: number, tol: number, m = '') => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} vs ${b}`);

test('la matriz del cielo coincide con Horizon()', () => {
  const ms = Date.UTC(2026, 5, 10, 3), o = new A.Observer(SCL.lat, SCL.lon, 0);
  for (const id of ['Moon', 'Jupiter', 'Saturn', 'Venus'] as const) {
    const mine = toAltAz(apply(skyMatrix(ms, SCL), bodyState(id, ms, SCL).dir)), lib = altAz(id, ms, SCL);
    near(mine.alt, lib.alt, 0.01, id); near(mine.az, lib.az, 0.02, id);
  }
  assert.ok(o);
});
test('el polo sur celeste está a la altura de la latitud, hacia el sur', () => {
  const p = toAltAz(apply(skyMatrix(Date.UTC(2026, 0, 1), SCL), radec(0, -90)));
  near(p.alt, 33.45, 0.3); near(p.az, 180, 0.3);
});
test('salida y puesta de Santiago en el solsticio de junio (07:46 y 17:42)', () => {
  const d = sunDay(localToUtc(2026, 6, 21, 12, SCL.tz), SCL);
  near(d.rise!, Date.UTC(2026, 5, 21, 11, 46), 3 * 60000); near(d.set!, Date.UTC(2026, 5, 21, 21, 42), 3 * 60000);
});
test('las fases del día van en orden', () => {
  const d = sunDay(localToUtc(2026, 12, 27, 12, SCL.tz), SCL);
  const seq = [d.morning.blue, d.morning.golden, d.rise, d.morning.end, d.noon, d.evening.golden, d.set, d.evening.blue, d.evening.end, d.evening.night] as number[];
  for (let i = 1; i < seq.length; i++) assert.ok(seq[i] > seq[i - 1], `paso ${i}`);
});
test('sol de medianoche y noche polar no rompen el cálculo', () => {
  const jun = sunDay(localToUtc(2026, 6, 21, 12, TROMSO.tz), TROMSO), dec = sunDay(localToUtc(2026, 12, 21, 12, TROMSO.tz), TROMSO);
  assert.equal(jun.rise, null); near(jun.daylight, 86400000, 60000); assert.equal(dec.rise, null); assert.equal(dec.daylight, 0);
});
test('la posición rápida del Sol es fiel a la precisa', () => {
  for (let i = 0; i < 40; i++) {
    const ms = Date.UTC(2026, 0, 1) + i * 9.3 * 86400000, q = sunAltAz(ms, SCL.lat, SCL.lon), h = altAz('Sun', ms, SCL);
    near(q.alt, h.alt, 0.03);
  }
});
test('días con cambio de hora', () => {
  const [a, b] = dayBounds(localToUtc(2026, 9, 6, 12, SCL.tz), SCL.tz);
  near(b - a, 23 * 3600000, 3600000);
  const [c, d] = dayBounds(localToUtc(2026, 6, 6, 12, SCL.tz), SCL.tz);
  assert.equal(d - c, 86400000);
});
test('en el marco terrestre el Sol cae donde debe', () => {
  const ms = seasons(2026).dec, [x, y, n] = earthFrame(ms), la = SCL.lat * Math.PI / 180, lo = SCL.lon * Math.PI / 180;
  near(n[0], -Math.sin(23.436 * Math.PI / 180), 0.001);
  const up = x.map((_, i) => Math.cos(la) * (Math.cos(lo) * x[i] + Math.sin(lo) * y[i]) + Math.sin(la) * n[i]);
  near(Math.asin(up[0]) * 180 / Math.PI, altAz('Sun', ms, SCL).alt, 0.05);
});
test('la cara visible de la Luna mira a la Tierra', () => {
  const m = bodyState('Moon', Date.UTC(2026, 3, 1), SCL);
  assert.ok(-dot(m.axes[0], m.dir) > 0.97);
});
test('fases y lunas', () => {
  assert.equal(phaseOf(3), 'golden'); assert.equal(phaseOf(-5), 'blue');
  assert.equal(moonPhaseName(359), 'Luna nueva'); assert.equal(moonPhaseName(45), 'Luna creciente'); assert.equal(moonPhaseName(181), 'Luna llena');
  const j = bodyState('Jupiter', Date.UTC(2026, 0, 10), SCL);
  for (const g of galileanMoons(Date.UTC(2026, 0, 10), j)) assert.ok(Math.acos(dot(g.dir, j.dir)) < 0.2 * Math.PI / 180);
});

test('la cuenta de la hora dorada distingue antes, durante y después', async () => {
  const { goldenStatus } = await import('../src/sun/next.ts');
  const place = { name: 'Santiago', lat: -33.45, lon: -70.67, tz: 'America/Santiago' } as Parameters<typeof goldenStatus>[1];
  const day = sunDay(Date.UTC(2026, 11, 27, 18), place), start = day.evening.golden!;
  assert.match(goldenStatus(start - 3600000, place, day).title, /^Hora dorada en 1 h 0 min$/);
  assert.equal(goldenStatus(start + 60000, place, day).golden, true);
  assert.match(goldenStatus(day.set! + 2 * 3600000, place, day).title, /^Hora dorada en \d+ h/);
});
