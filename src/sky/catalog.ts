import { normalize, radec, type Vec3 } from '../astro.ts';

export interface Constellation { id: string; name: string; latin: string; rank: number; center: [number, number]; lines: [number, number][][]; dir: Vec3 }
export interface Deep { id: string; name: string; type: 'open' | 'globular' | 'nebula' | 'planetary' | 'galaxy' | 'cloud'; mag: number; size: number; ratio: number; ra: number; dec: number; dir: Vec3 }
export type City = [name: string, admin: string, country: string, lat: number, lon: number, tz: string];
export interface Catalog {
  stars: Float32Array; count: number; names: Record<string, [string, string, string]>;
  constellations: Constellation[]; deep: Deep[]; cities: City[];
}
export const STRIDE = 6;

export async function loadCatalog(): Promise<Catalog> {
  const json = (n: string) => fetch(`./data/${n}.json`).then((r) => r.json());
  const [bin, names, constellations, deep, cities] = await Promise.all([
    fetch('./data/stars.bin').then((r) => r.arrayBuffer()), json('starnames'), json('constellations'), json('dso'), json('cities'),
  ]);
  const stars = new Float32Array(bin);
  for (const c of constellations) c.dir = radec(...(c.center as [number, number]));
  for (const d of deep) d.dir = radec(d.ra, d.dec);
  return { stars, count: stars.length / STRIDE, names, constellations, deep, cities };
}
export const starDir = (c: Catalog, i: number): Vec3 => normalize([c.stars[i * STRIDE], c.stars[i * STRIDE + 1], c.stars[i * STRIDE + 2]]);
export const starMag = (c: Catalog, i: number) => c.stars[i * STRIDE + 3];
export const starBv = (c: Catalog, i: number) => c.stars[i * STRIDE + 4];
export const starHip = (c: Catalog, i: number) => c.stars[i * STRIDE + 5];
