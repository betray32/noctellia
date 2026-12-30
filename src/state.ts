import type { Place } from './astro.ts';

export interface Layers {
  figures: boolean; names: boolean; deep: boolean; grid: boolean; equator: boolean; ecliptic: boolean; ground: boolean; atmosphere: boolean;
}
export const state = {
  time: Date.now(),
  /** Segundos simulados por segundo real. */ rate: 1,
  playing: true,
  /** true mientras la app sigue la hora real. */ live: true,
  mode: 'sky' as 'sky' | 'sun' | 'moon',
  sunView: 'dome' as 'dome' | 'earth',
  place: { name: 'Greenwich', detail: 'Reino Unido', lat: 51.48, lon: 0, tz: 'Europe/London' } as Place,
  view: { az: 0, alt: 24, fov: 78 },
  layers: { figures: true, names: true, deep: true, grid: false, equator: false, ecliptic: false, ground: true, atmosphere: true } as Layers,
  /** Escala de Bortle: 1 cielo prístino, 9 centro de ciudad. */ bortle: 2,
  trails: false,
  /** Apaga la luz del Sol para ver las estrellas a cualquier hora. */ stars: false,
  /** Avisos de escritorio; apagados hasta que se pidan. */ alerts: { golden: false, moon: false },
  binoculars: false,
  red: false,
  /** auto elige según la tarjeta de video y baja sola si faltan cuadros. */ quality: 'auto' as 'auto' | 'high' | 'lite',
  /** Calidad en uso, ya resuelta. */ lite: false,
  selected: null as string | null,
  highlight: null as string | null,
};

const KEY = 'noctellia';
export function save() {
  const { place, layers, bortle, quality, alerts } = state;
  localStorage.setItem(KEY, JSON.stringify({ place, layers, bortle, quality, alerts }));
}
export function restore(): boolean {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!s?.place?.tz || !Number.isFinite(s.place.lat)) return false;
    state.place = s.place;
    Object.assign(state.layers, s.layers); Object.assign(state.alerts, s.alerts);
    state.bortle = s.bortle ?? 2; state.quality = s.quality ?? 'auto';
    return !s.place.guess;
  } catch { return false; }
}
