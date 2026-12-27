// Navegación de la cúpula: arrastre con inercia, zoom hacia el cursor, vuelos y seguimiento.
import { DEG, clamp, normalize, toAltAz, type Vec3 } from './astro.ts';
import type { Sky } from './sky/sky.ts';
import { state } from './state.ts';

const wrap = (d: number) => ((d + 540) % 360) - 180;
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const MIN_FOV = 0.01, MAX_FOV = 225;

export class Navigator {
  goal = state.view.fov; follow: (() => Vec3) | null = null;
  private anchor: { x: number; y: number } | null = null; private spin = { az: 0, alt: 0 };
  private flight: { t: number; from: typeof state.view; to: () => Vec3; fov: number; keep: boolean; ms: number } | null = null;
  private moved = 0; private held = false; private sky: Sky; size = { w: 1, h: 1 };
  constructor(sky: Sky) { this.sky = sky; }

  unproject(x: number, y: number): Vec3 {
    const { w, h } = this.size, s = 2 * this.sky.scale, q = [((x / w) * 2 - 1) * (w / h) / s, (1 - (y / h) * 2) / s], r2 = q[0] ** 2 + q[1] ** 2;
    const v = [(2 * q[0]) / (1 + r2), (2 * q[1]) / (1 + r2), (r2 - 1) / (1 + r2)], m = this.sky.view;
    return normalize([0, 1, 2].map((i) => v[0] * m[0][i] + v[1] * m[1][i] + v[2] * m[2][i]) as Vec3);
  }
  private get degPerPx() { return 1 / ((this.size.h / 2) * this.sky.scale * DEG); }
  drag(dx: number, dy: number) {
    this.follow = null; this.flight = null;
    const k = this.degPerPx, az = (-dx * k) / Math.max(Math.cos(state.view.alt * DEG), 0.3), alt = dy * k;
    this.turn(az, alt);
    // Velocidad en grados por segundo, para que la inercia no dependa de los cuadros por segundo.
    const now = performance.now(), dt = Math.max(0.004, (now - this.moved) / 1000), top = state.view.fov * 2.5, mix = 1 - Math.exp(-dt * 40); this.moved = now;
    const blend = (a: number, b: number) => clamp(a + (b / dt - a) * mix, -top, top); this.spin = { az: blend(this.spin.az, az), alt: blend(this.spin.alt, alt) };
  }
  /** Al soltar: si el puntero ya estaba quieto, no hay impulso. */
  release() { this.held = false; if (performance.now() - this.moved > 70) this.spin = { az: 0, alt: 0 }; }
  get busy() { return this.held || !!this.flight || Math.abs(this.goal / state.view.fov - 1) > 1e-3 || Math.abs(this.spin.az) + Math.abs(this.spin.alt) > state.view.fov * 1e-3; }
  hold() { this.held = true; this.moved = performance.now(); this.spin = { az: 0, alt: 0 }; this.flight = null; }
  turn(az: number, alt: number) { state.view.az = (state.view.az + az + 360) % 360; state.view.alt = clamp(state.view.alt + alt, -90, 90); }
  zoom(factor: number, at?: { x: number; y: number }) { if (at) this.flight = null; this.goal = clamp(this.goal * factor, MIN_FOV, MAX_FOV); this.anchor = this.follow ? null : at ?? null; if (this.flight) this.flight.fov = this.goal; }
  fly(to: () => Vec3, fov: number, keep = true) {
    this.spin = { az: 0, alt: 0 }; this.follow = null; this.anchor = null; this.goal = clamp(fov, MIN_FOV, MAX_FOV);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.flight = { t: 0, from: { ...state.view }, to, fov: this.goal, keep, ms: calm ? 1 : 1500 };
  }
  update(dt: number) {
    const v = state.view;
    if (this.flight) {
      const f = this.flight; f.t = Math.min(1, f.t + (dt * 1000) / f.ms);
      const k = ease(f.t), p = toAltAz(f.to()), az = p.alt > 89.5 ? 180 : p.az;
      v.az = (f.from.az + wrap(az - f.from.az) * k + 360) % 360; v.alt = f.from.alt + (p.alt - f.from.alt) * k;
      v.fov = Math.exp(Math.log(f.from.fov) + (Math.log(f.fov) - Math.log(f.from.fov)) * k);
      if (f.t >= 1) { this.follow = f.keep ? f.to : null; this.flight = null; }
      return;
    }
    if (Math.abs(this.goal / v.fov - 1) > 1e-4) {
      const a = this.anchor, before = a && this.unproject(a.x, a.y);
      v.fov *= Math.pow(this.goal / v.fov, 1 - Math.exp(-dt * 13));
      // Mantiene bajo el cursor el mismo punto del cielo mientras cambia el zoom.
      if (a && before && v.fov < 120 && Math.abs(v.alt) < 80) {
        this.sky.scale = 1 / (2 * Math.tan((v.fov * DEG) / 4));
        const p = toAltAz(before), q = toAltAz(this.unproject(a.x, a.y)); if (Math.abs(p.alt) < 80) this.turn(clamp(wrap(p.az - q.az), -20, 20), p.alt - q.alt);
      }
    }
    if (this.follow) { const p = toAltAz(this.follow()); v.az = p.az; v.alt = p.alt; }
    else if (!this.held && Math.abs(this.spin.az) + Math.abs(this.spin.alt) > v.fov * 1e-3) { this.turn(this.spin.az * dt, this.spin.alt * dt); const d = Math.exp(-dt * 5); this.spin.az *= d; this.spin.alt *= d; }
  }
}
