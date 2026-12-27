// Traduce un identificador ("body:Moon", "star:32349", "con:Ori", "dso:M42") a algo que se puede mostrar y seguir.
import { apply, bodyState, type BodyId, type Vec3 } from './astro.ts';
import { BODY_TEXT, CON_TEXT, DEEP_GENERIC, DEEP_KIND, DEEP_TEXT, STAR_TEXT, starNature } from './content.ts';
import { starBv, starDir, starHip, starMag, type Catalog } from './sky/catalog.ts';
import type { Sky } from './sky/sky.ts';
import { state } from './state.ts';

export interface Thing { id: string; name: string; kind: string; text: string; mag?: number; ly?: number; km?: number; lit?: number; zoom: number; dir: () => Vec3 }
export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export class Objects {
  /** Está sobre el horizonte, pero la luz del día no deja verlo. */
  drowned(t: Thing) { return !state.stars && state.layers.atmosphere && t.id !== 'body:Sun' && t.id !== 'body:Moon' && this.sky.sunAlt > -9 && this.world(t)[1] > 0 && this.sky.limit < (t.mag ?? 3); }
  index: { id: string; name: string; hint: string; key: string; rank: number }[] = [];
  private byHip = new Map<number, number>(); private catalog: Catalog; private sky: Sky; conName = new Map<string, string>();
  constructor(catalog: Catalog, sky: Sky) {
    this.catalog = catalog; this.sky = sky;
    for (const c of catalog.constellations) this.conName.set(c.id, c.name);
    for (let i = 0; i < catalog.count; i++) this.byHip.set(starHip(catalog, i), i);
    const add = (id: string, name: string, hint: string, rank: number, extra = '') => this.index.push({ id, name, hint, key: plain(`${name} ${extra}`), rank });
    for (const [id, b] of Object.entries(BODY_TEXT)) add(`body:${id}`, b.name, b.kind, 0);
    for (const c of catalog.constellations) add(`con:${c.id}`, c.name, 'Constelación', c.rank, c.latin);
    for (const [hip, [name, , con]] of Object.entries(catalog.names)) if (name) add(`star:${hip}`, name, `Estrella en ${this.conName.get(con) ?? con}`, 1 + (starMag(catalog, this.byHip.get(+hip)!) + 2) / 3);
    for (const d of catalog.deep) add(`dso:${d.id}`, d.name || d.id, DEEP_KIND[d.type], 2, d.id.replace(' ', ''));
  }
  search(q: string) {
    const k = plain(q.trim()); if (!k) return [];
    return this.index.filter((x) => x.key.includes(k)).sort((a, b) => (a.key.startsWith(k) ? 0 : 9) - (b.key.startsWith(k) ? 0 : 9) + a.rank - b.rank).slice(0, 8);
  }
  starLabel(hip: number): string {
    const n = this.catalog.names[hip]; if (!n) return '';
    return n[0] || (n[1] ? `${n[1]} ${n[2]}` : '');
  }
  get(id: string): Thing | null {
    const [type, key] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
    if (type === 'body') {
      const t = BODY_TEXT[key as BodyId], b = this.sky.bodies.get(key) ?? bodyState(key as BodyId, state.time, state.place);
      return { id, name: t.name, kind: t.kind, text: t.text, mag: b.mag, km: b.distAU * 149597870.7, lit: b.lit, zoom: t.zoom, dir: () => this.sky.bodies.get(key)!.dir };
    }
    if (type === 'star') {
      const i = this.byHip.get(+key); if (i === undefined) return null;
      const d = starDir(this.catalog, i), n = starNature(starBv(this.catalog, i)), info = STAR_TEXT[+key], con = this.catalog.names[key]?.[2];
      const nature = `Brilla en tono ${n.color}, señal de una superficie a unos ${n.kelvin.toLocaleString('es-CL')} grados. El Sol está a unos 5.800.`;
      return { id, name: this.starLabel(+key) || `HIP ${key}`, kind: `Estrella${con ? ` en ${this.conName.get(con)}` : ''}`, text: info ? `${info.text}` : nature, mag: starMag(this.catalog, i), ly: info?.ly, zoom: 5, dir: () => d };
    }
    if (type === 'con') {
      const c = this.catalog.constellations.find((x) => x.id === key); if (!c) return null;
      const span = Math.max(14, ...c.lines.flat().map(([a, d]) => { const r = Math.PI / 180, cd = Math.cos(d * r) * Math.cos(c.center[1] * r) * Math.cos((a - c.center[0]) * r) + Math.sin(d * r) * Math.sin(c.center[1] * r); return (Math.acos(Math.min(1, cd)) / r) * 2.7; }));
      return { id, name: c.name, kind: `Constelación, ${c.latin} en latín`, text: CON_TEXT[key] ?? 'Una de las 88 constelaciones oficiales que cubren todo el cielo, sin dejar huecos entre ellas.', zoom: Math.min(80, span), dir: () => c.dir };
    }
    const d = this.catalog.deep.find((x) => x.id === key); if (!d) return null;
    const info = DEEP_TEXT[key], code = /^(PGC|C) /.test(d.id) ? '' : `, ${d.id}`;
    return { id, name: d.name || d.id, kind: DEEP_KIND[d.type] + (d.name ? code : ''), text: info?.text ?? DEEP_GENERIC[d.type], mag: d.mag, ly: info?.ly, zoom: Math.max(0.6, (d.size / 60) * 2.6), dir: () => d.dir };
  }
  world(t: Thing): Vec3 { return this.sky.toWorld(t.dir()); }
  /** Dirección para un instante cualquiera, sin refracción. */
  static at(m: Vec3[], d: Vec3) { return apply(m, d); }
}
