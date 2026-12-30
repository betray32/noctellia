import test from 'node:test';
import assert from 'node:assert/strict';
import { daysBetween, earthShadow, eclipseNow, litPath, moonMonth, nextLunarEclipse, nextPhases, nextSolarEclipse, nextSupermoon, SUPERMOON_KM } from '../src/moon/forecast.ts';
import { dayBounds, localDate, localToUtc, shiftDays, type Place } from '../src/astro.ts';

const SCL: Place = { name: 'Santiago', detail: '', lat: -33.45, lon: -70.667, tz: 'America/Santiago' };
const MADRID: Place = { name: 'Madrid', detail: '', lat: 40.42, lon: -3.7, tz: 'Europe/Madrid' };
const near = (a: number, b: number, min: number) => assert.ok(Math.abs(a - b) <= min * 60000, `${new Date(a).toISOString()} vs ${new Date(b).toISOString()}`);

test('las fases de enero de 2025 coinciden con las publicadas', () => {
  const p = nextPhases(Date.UTC(2025, 0, 1));
  assert.deepEqual(p.map((x) => x.name), ['Cuarto creciente', 'Luna llena', 'Cuarto menguante', 'Luna nueva']);
  [[6, 23, 56], [13, 22, 27], [21, 20, 31], [29, 12, 36]].forEach(([d, h, m], i) => near(p[i].ms, Date.UTC(2025, 0, d, h, m), 2));
});
test('la sombra de la Tierra cubre la Luna en un eclipse total y no en una luna llena común', () => {
  const at = (...a: Parameters<typeof Date.UTC>) => eclipseNow(earthShadow(Date.UTC(...a)));
  assert.equal(at(2025, 2, 14, 6, 59), 'total');
  assert.equal(at(2025, 2, 14, 5, 40), 'partial'); // la totalidad empezó a las 06:26
  assert.equal(at(2025, 2, 14, 4, 50), null);      // la parcialidad empezó a las 05:09
  assert.equal(at(2025, 0, 13, 22, 27), null); assert.equal(at(2025, 0, 29, 12, 36), null);
});
test('eclipse lunar visible: Santiago ve el de marzo de 2025 y no el de septiembre', () => {
  const a = nextLunarEclipse(Date.UTC(2025, 0, 1), SCL)!; assert.equal(a.kind, 'total'); near(a.ms, Date.UTC(2025, 2, 14, 6, 59), 5);
  const b = nextLunarEclipse(Date.UTC(2025, 3, 1), SCL)!; assert.equal(new Date(b.ms).toISOString().slice(0, 7), '2026-03');
});
test('eclipse solar de agosto de 2026 desde Madrid', () => {
  const e = nextSolarEclipse(Date.UTC(2026, 0, 1), MADRID)!;
  assert.equal(new Date(e.ms).toISOString().slice(0, 10), '2026-08-12');
});
test('la próxima superluna es llena y cercana', () => {
  const s = nextSupermoon(Date.UTC(2025, 9, 20))!;
  assert.equal(new Date(s.ms).toISOString().slice(0, 10), '2025-11-05'); assert.ok(s.km < SUPERMOON_KM);
});
test('el calendario tiene todos los días y marca las fases en la fecha local', () => {
  const { lead, days } = moonMonth(2027, 2, SCL.tz);
  assert.equal(days.length, 28); assert.equal(lead, 0); // 1 de febrero de 2027 es lunes
  for (const d of days) assert.equal(localDate(d.ms, SCL.tz).d, d.day);
  const jan = moonMonth(2025, 1, SCL.tz).days; assert.equal(jan[12].quarter, 2); assert.equal(jan[28].quarter, 0);
});
test('los días se cuentan por fecha local, no por horas', () => {
  assert.equal(daysBetween(localToUtc(2026, 12, 30, 23, SCL.tz), localToUtc(2026, 12, 31, 1, SCL.tz), SCL.tz), 1);
});
test('el dibujo de la fase se invierte entre hemisferios', () => {
  assert.notEqual(litPath(45, 10, false), litPath(45, 10, true)); assert.equal(litPath(45, 10, true), litPath(315, 10, false));
});
test('cada día empieza y termina en su fecha, aunque la medianoche no exista', () => {
  for (const tz of ['America/Santiago', 'America/Havana', 'Africa/Cairo', 'Asia/Beirut']) for (let i = 1; i <= 365; i++) {
    const noon = localToUtc(2026, 1, i, 12, tz), [a, b] = dayBounds(noon, tz), d = localDate(noon, tz);
    assert.deepEqual(localDate(a, tz), d); assert.deepEqual(localDate(b - 1, tz), d);
  }
});
test('avanzar un día cambia la fecha en uno, también con cambio de hora', () => {
  for (const h of [0, 12, 23]) for (let i = 1; i <= 365; i++) { const t = localToUtc(2026, 1, i, h, SCL.tz) + 1800000; assert.equal(daysBetween(t, shiftDays(t, 1, SCL.tz), SCL.tz), 1); assert.equal(daysBetween(t, shiftDays(t, -1, SCL.tz), SCL.tz), -1); }
});
test('un eclipse se anuncia hasta que la Luna sale, aunque ya haya pasado el máximo', () => {
  for (let y = 2024; y < 2045; y++) for (const lon of [-120, -70, 0, 60, 120]) {
    const p = { ...SCL, lon }, e = nextLunarEclipse(Date.UTC(y, 0, 1), p)!; near(nextLunarEclipse(e.ms - 60000, p)!.ms, e.ms, 3);
  }
});
