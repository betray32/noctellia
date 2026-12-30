import test from 'node:test';
import assert from 'node:assert/strict';
import { altAz, localToUtc, sunAltAz, type Place } from '../src/astro.ts';
import { bestNights, nextNights } from '../src/moon/nights.ts';
import { goldenAlert, moonAlerts } from '../src/alerts.ts';
import { nextMoonEvent, nextPhases } from '../src/moon/forecast.ts';

const SCL: Place = { name: 'Santiago', detail: '', lat: -33.45, lon: -70.667, tz: 'America/Santiago' };
const TROMSO: Place = { name: 'Tromsø', detail: '', lat: 69.65, lon: 18.96, tz: 'Europe/Oslo' };
const at = (y: number, m: number, d: number, h: number) => localToUtc(y, m, d, h, SCL.tz), DAY = 86400000;

test('las mejores noches caen cerca de la luna nueva y son oscuras de verdad', () => {
  const now = at(2026, 12, 30, 16), list = nextNights(now, SCL), best = bestNights(list), dark = nextPhases(now).find((p) => p.quarter === 0)!.ms;
  assert.equal(list.length, 30); assert.equal(best.length, 3);
  for (const n of best) { assert.ok(Math.abs(n.from! - dark) < 6 * DAY); const mid = (n.from! + n.to!) / 2; assert.ok(sunAltAz(mid, SCL.lat, SCL.lon).alt < -18 && altAz('Moon', mid, SCL).alt < 0); }
});
test('de madrugada, la primera noche es la que está en curso', () => {
  assert.equal(nextNights(at(2027, 1, 8, 2), SCL, 1)[0].noon, at(2027, 1, 7, 12)); assert.equal(nextNights(at(2027, 1, 8, 14), SCL, 1)[0].noon, at(2027, 1, 8, 12));
});
test('con sol de medianoche no se recomienda ninguna noche', () => assert.deepEqual(bestNights(nextNights(Date.UTC(2026, 5, 10), TROMSO)), []));
test('avisos: hora dorada, eclipse y superluna salen en su momento', () => {
  const g = goldenAlert(at(2026, 12, 30, 16), SCL)!; assert.equal(g.until - g.from, 15 * 60000);
  const sun = moonAlerts(at(2027, 2, 5, 13), SCL).filter((a) => a.id.startsWith('Sol:2027-2-6')); assert.equal(sun.length, 2);
  assert.ok(at(2027, 2, 5, 13) >= sun[0].from && at(2027, 2, 5, 13) < sun[0].until); assert.match(sun[0].body, /filtro solar/);
  // Llena a las 09:17: el aviso de la tarde sigue en pie después de esa hora.
  const s = moonAlerts(at(2027, 1, 22, 19), SCL).find((a) => a.id === 'super:2027-1-22')!; assert.ok(at(2027, 1, 22, 19) >= s.from && at(2027, 1, 22, 19) < s.until);
  assert.equal(goldenAlert(Date.UTC(2026, 11, 21, 12), TROMSO)?.kind ?? null, null);
});
test('la línea del widget prefiere un eclipse cercano', () => {
  assert.equal(nextMoonEvent(at(2025, 3, 10, 12), SCL).name, 'Eclipse de Luna'); assert.equal(nextMoonEvent(at(2026, 12, 30, 16), SCL).name, 'Luna nueva');
});
