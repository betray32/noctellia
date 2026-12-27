import { phaseOf, table, type Phase } from '../astro.ts';
/** Colores del día por fase; los usan el arco 3D, la cinta de tiempo y el mapa del año. */
export const PHASE_COLOR: Record<Phase, string> = { night: '#17143c', twilight: '#3a2f80', blue: '#4d78ff', golden: '#ffb02e', day: '#8fd0ff' };
export const PHASE_NAME: Record<Phase, string> = { night: 'Noche', twilight: 'Crepúsculo', blue: 'Hora azul', golden: 'Hora dorada', day: 'Día' };
const STOPS: [number, number, number, number][] = [
  [-18, 20, 17, 52], [-12, 38, 31, 96], [-7, 66, 58, 158], [-5, 82, 104, 226], [-3.6, 214, 122, 150], [-0.5, 255, 143, 72], [3, 255, 184, 74], [7, 246, 214, 150], [13, 150, 208, 246], [40, 96, 180, 244],
];
const channel = [1, 2, 3].map((i) => STOPS.map((s) => [s[0], s[i]]));
export const skyRgb = (alt: number) => channel.map((c) => Math.round(table(c, alt)));
export const skyCss = (alt: number) => `rgb(${skyRgb(alt).join(' ')})`;
export { phaseOf };
