import * as THREE from 'three';
import { additive, flatCamera, premultiplied, quad, type Engine, type Uniforms } from '../engine.ts';
import { BODIES, DEG, apply, bodyState, clamp, cross, dot, fromAltAz, galileanMoons, normalize, radec, refract, skyMatrix, table, toAltAz, type BodyState, type Vec3 } from '../astro.ts';
import { state } from '../state.ts';
import { STRIDE, type Catalog } from './catalog.ts';
import { ATMOSPHERE_FRAG } from './glsl.ts';
import { BACKDROP_FRAG, BAKE_FRAG, BODY_FRAG, BODY_VERT, DEEP_FRAG, DEEP_VERT, GROUND_FRAG, LINE_FRAG, LINE_VERT, STAR_FRAG, STAR_VERT, TRAIL_FRAG } from './shaders.ts';

export const EXPOSURE = [[-18, 650], [-12, 480], [-9, 260], [-7, 120], [-5, 42], [-3, 13], [-1, 4.6], [1, 1.7], [6, 1.1], [20, 1.0], [60, 0.9]];
const DARKNESS = [[-18, 0], [-14, -0.5], [-10, -2], [-7, -4], [-4, -6], [0, -8.5], [6, -11]];
const BV: Record<string, number> = { Mercury: 0.7, Venus: 0.55, Mars: 1.45, Jupiter: 0.75, Saturn: 0.92, Uranus: 0.1, Neptune: -0.1 };
const LILAC = [0.50, 0.38, 0.86], GOLD = [1.0, 0.72, 0.30];

type Segment = { a: Vec3; b: Vec3; tint: number[]; key: number };
function ribbon(segments: Segment[], uniforms: Uniforms) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(segments.flatMap((s) => s.a)), 3));
  g.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(segments.flatMap((s) => s.b)), 3));
  g.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(segments.flatMap((s) => s.tint)), 4));
  g.setAttribute('key', new THREE.InstancedBufferAttribute(new Float32Array(segments.map((s) => s.key)), 1));
  g.instanceCount = segments.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, uniforms, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...additive }));
  m.frustumCulled = false;
  return m;
}
/** Parte un arco de círculo máximo en tramos cortos, porque la proyección los curva. */
function arc(a: Vec3, b: Vec3, tint: number[], key: number, trim = 0): Segment[] {
  const angle = Math.acos(clamp(dot(a, b), -1, 1)), n = Math.max(1, Math.ceil(angle / (3 * DEG)));
  const cut = Math.min(trim, angle * 0.3) / angle;
  const at = (t: number) => { const k = cut + t * (1 - 2 * cut); return normalize([0, 1, 2].map((i) => (a[i] * Math.sin((1 - k) * angle) + b[i] * Math.sin(k * angle)) / Math.sin(angle)) as Vec3); };
  return Array.from({ length: n }, (_, i) => ({ a: at(i / n), b: at((i + 1) / n), tint, key }));
}
const ring = (f: (deg: number) => Vec3, tint: number[], from = 0, to = 360, step = 3) => {
  const out: Segment[] = [];
  for (let d = from; d < to; d += step) out.push({ a: f(d), b: f(Math.min(to, d + step)), tint, key: 0 });
  return out;
};
export const eclipticDir = (lon: number): Vec3 => {
  const e = 23.4393 * DEG, l = lon * DEG;
  return [Math.cos(l), Math.sin(l) * Math.cos(e), Math.sin(l) * Math.sin(e)];
};

export interface Lens { view: Vec3[]; fov: number }

export class Sky {
  matrix: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  bodies = new Map<string, BodyState>();
  moons: { name: string; dir: Vec3; mag: number }[] = [];
  /** Altura del Sol que ilumina la escena; con las estrellas forzadas baja aunque el Sol siga arriba. */ sunAlt = 0; private hush = 0; private hushAt = 0;
  limit = 6; exposure = 1;
  view: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  scale = 1; aspect = 1;

  private engine: Engine; private catalog: Catalog;
  private lut = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, depthBuffer: false });
  private mirror = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private trail = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private baked: THREE.WebGLRenderTarget | null = null;
  private blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  private scene = new THREE.Scene(); private lutScene = new THREE.Scene(); private trailScene = new THREE.Scene();
  private u: Uniforms; private parts!: Record<string, THREE.Object3D>;
  private bodyMeshes = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>();
  private wander!: THREE.BufferGeometry; private bodiesAt = 0; private placeKey = ''; private lutKey = ''; private trailKey = '';
  private figureFade = 1;

  constructor(engine: Engine, catalog: Catalog, tex: { milky: THREE.Texture; moon: THREE.Texture }) {
    this.engine = engine; this.catalog = catalog;
    const v = (value: unknown) => ({ value });
    this.lut.texture.wrapS = THREE.RepeatWrapping;
    this.blank.needsUpdate = true;
    this.u = {
      uView: v(new THREE.Matrix3()), uScale: v(1), uAspect: v(1), uMirror: v(1), uEqj: v(new THREE.Matrix3()), uSky: v(this.lut.texture), uMilky: v(tex.milky), uBaked: v(null), uThin: v(1),
      uMilkyPower: v(1), uExposure: v(1), uAir: v(1), uCity: v(0), uBelow: v(0), uLimit: v(6), uTime: v(0), uDpr: v(1), uTwinkle: v(1), uGain: v(1), uTrail: v(0),
      uSun: v(new THREE.Vector3()), uMoon: v(new THREE.Vector3()), uMoonDir: v(new THREE.Vector3()), uSunPower: v(20), uMoonPower: v(0), uHaze: v(1), uRes: v(new THREE.Vector2()),
      uPx: v(new THREE.Vector2()), uReflection: v(this.blank), uSunLight: v(1), uMoonLight: v(0), uNight: v(1), uOpacity: v(1), uSunTint: v(new THREE.Vector3(1, 1, 1)),
      uMinRadius: v(0.01), uChart: v(0), uGrade: v(new THREE.Vector3(1, 1, 1)), uMoonMap: v(tex.moon),
    };
    this.lutScene.add(quad(ATMOSPHERE_FRAG, this.u));
    this.build();
  }

  applyQuality() {
    const { lite } = state, r = this.engine.renderer;
    // Con menos píxeles un mismo trazo se ve más grueso: se afina para igualar ambas calidades.
    this.u.uThin.value = lite ? 0.75 : 1;
    if (lite && !this.baked) {
      this.baked = new THREE.WebGLRenderTarget(3072, 1536, { type: THREE.HalfFloatType, depthBuffer: false }); this.baked.texture.wrapS = THREE.RepeatWrapping;
      const s = new THREE.Scene(); s.add(quad(BAKE_FRAG, this.u)); r.setRenderTarget(this.baked); r.render(s, flatCamera); this.u.uBaked.value = this.baked.texture;
    }
    this.lut.setSize(lite ? 256 : 512, lite ? 128 : 256); this.lutKey = '';
    for (const o of [this.parts.backdrop, this.parts.ground, this.lutScene.children[0]] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[]) { o.material.defines = lite ? { LITE: 1 } : {}; o.material.needsUpdate = true; }
  }
  private build() {
    const { u, scene, catalog } = this;
    const p: Record<string, THREE.Object3D> = this.parts = {};
    let order = 0;
    const add = (name: string, o: THREE.Object3D) => { o.renderOrder = order++; o.frustumCulled = false; p[name] = o; scene.add(o); };
    add('backdrop', quad(BACKDROP_FRAG, u));
    p.backdrop.renderOrder = -1;

    // Cielo profundo
    const TYPE = { open: 0, globular: 1, nebula: 2, planetary: 3, galaxy: 4, cloud: 5 };
    const dg = new THREE.InstancedBufferGeometry();
    dg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); dg.setIndex([0, 1, 2, 0, 2, 3]);
    dg.setAttribute('center', new THREE.InstancedBufferAttribute(new Float32Array(catalog.deep.flatMap((d) => d.dir)), 3));
    dg.setAttribute('right', new THREE.InstancedBufferAttribute(new Float32Array(catalog.deep.flatMap((d) => {
      const east = normalize(cross([0, 0, 1], d.dir)), north = cross(d.dir, east), a = (d.ra * 7 + d.dec) * DEG;
      return east.map((x, i) => x * Math.cos(a) + north[i] * Math.sin(a));
    })), 3));
    dg.setAttribute('info', new THREE.InstancedBufferAttribute(new Float32Array(catalog.deep.flatMap((d) => [(d.size / 120) * DEG * (d.type === 'cloud' ? 1.5 : 1.35), d.ratio, TYPE[d.type], d.mag])), 4));
    dg.instanceCount = catalog.deep.length;
    add('deep', new THREE.Mesh(dg, new THREE.ShaderMaterial({ vertexShader: DEEP_VERT, fragmentShader: DEEP_FRAG, uniforms: u, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...additive })));

    // Líneas
    const lineU = (frame: 'sky' | 'world', width: number) => ({ ...u, uFrame: frame === 'sky' ? u.uEqj : { value: new THREE.Matrix3() }, uAir: frame === 'sky' ? u.uAir : { value: 0 }, uWidth: { value: width }, uFocus: { value: 0 }, uFade: { value: 1 } });
    const figures = catalog.constellations.flatMap((c, k) => c.lines.flatMap((l) => l.slice(1).flatMap((pt, i) => arc(radec(...l[i]), radec(...pt), [...LILAC, 0.17], k + 1, 0.55 * DEG))));
    add('figures', ribbon(figures, lineU('sky', 0.75)));
    const faint = [0.42, 0.44, 0.78, 0.07];
    const grid: Segment[] = [];
    for (let alt = -60; alt <= 75; alt += 15) grid.push(...ring((d) => fromAltAz(alt, d), alt === 0 ? [...LILAC, 0.4] : faint));
    for (let az = 0; az < 360; az += 15) grid.push(...ring((d) => fromAltAz(d, az), faint, -75, 75));
    add('grid', ribbon(grid, lineU('world', 0.8)));
    const eq: Segment[] = [];
    for (let dec = -75; dec <= 75; dec += 15) eq.push(...ring((d) => radec(d, dec), dec === 0 ? [0.35, 0.75, 1.0, 0.26] : [0.25, 0.55, 0.85, 0.05]));
    for (let ra = 0; ra < 360; ra += 15) eq.push(...ring((d) => radec(ra, d), [0.25, 0.55, 0.85, 0.05], -90, 90));
    add('equator', ribbon(eq, lineU('sky', 0.8)));
    add('ecliptic', ribbon(ring(eclipticDir, [...GOLD, 0.55], 0, 360, 2), lineU('sky', 1.4)));

    // Estrellas y planetas como puntos
    const stars = new THREE.BufferGeometry(), inter = new THREE.InterleavedBuffer(catalog.stars, STRIDE);
    stars.setAttribute('position', new THREE.InterleavedBufferAttribute(inter, 3, 0)); stars.setAttribute('data', new THREE.InterleavedBufferAttribute(inter, 3, 3));
    const starMat = new THREE.ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms: u, depthTest: false, depthWrite: false, ...additive });
    add('stars', new THREE.Points(stars, starMat));
    this.wander = new THREE.BufferGeometry();
    this.wander.setAttribute('position', new THREE.BufferAttribute(new Float32Array(33), 3)); this.wander.setAttribute('data', new THREE.BufferAttribute(new Float32Array(33), 3));
    add('wander', new THREE.Points(this.wander, starMat));
    const trailMat = new THREE.ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms: { ...u, uTrail: { value: 1 }, uTwinkle: { value: 0 }, uGain: { value: 0.5 } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    for (const g of [stars, this.wander]) { const pts = new THREE.Points(g, trailMat); pts.frustumCulled = false; this.trailScene.add(pts); }
    add('trail', quad(TRAIL_FRAG, { uTrailMap: { value: this.trail.texture } }, additive));

    // Esferas: primero las lejanas
    const bg = new THREE.PlaneGeometry(2, 2);
    for (const [i, id] of (['Neptune', 'Uranus', 'Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon'] as const).entries()) {
      const kind = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'].indexOf(id);
      const mesh = new THREE.Mesh(bg, new THREE.ShaderMaterial({
        vertexShader: BODY_VERT, fragmentShader: BODY_FRAG, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...premultiplied,
        uniforms: { ...u, uDir: { value: new THREE.Vector3() }, uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uToSun: { value: new THREE.Vector3() }, uAxes: { value: new THREE.Matrix3() }, uKind: { value: kind }, uRadius: { value: 0.01 }, uExtent: { value: id === 'Saturn' ? 2.4 : 1.06 }, uPixel: { value: 0.01 }, uPower: { value: 1 }, uTransmit: { value: new THREE.Vector3(1, 1, 1) }, uCover: { value: 1 }, uBlock: { value: new THREE.Vector4() } },
      }));
      this.bodyMeshes.set(id, mesh); add(`body${i}`, mesh);
    }
    add('ground', quad(GROUND_FRAG, u, premultiplied));
  }

  /** Actualiza posiciones y luz para el instante actual. Se llama en ambos modos. */
  updateTime(now: number) {
    const { time, place } = state, u = this.u;
    this.matrix = skyMatrix(time, place);
    const key = `${place.lat},${place.lon}`;
    if (Math.abs(time - this.bodiesAt) > 900 || key !== this.placeKey) {
      this.bodiesAt = time; this.placeKey = key;
      for (const id of BODIES) this.bodies.set(id, bodyState(id, time, place));
      this.moons = galileanMoons(time, this.bodies.get('Jupiter')!);
    }
    const sun = refract(this.worldOf('Sun')), moon = refract(this.worldOf('Moon')), moonState = this.bodies.get('Moon')!;
    const real = toAltAz(sun), step = clamp((now - this.hushAt) / 900, 0, 0.1), goal = state.stars ? 1 : 0; this.hushAt = now;
    this.hush += clamp(goal - this.hush, -step, step);
    const ease = state.mode === 'sky' ? this.hush * this.hush * (3 - 2 * this.hush) : 0;
    this.sunAlt = real.alt + (Math.min(-18, real.alt) - real.alt) * ease;
    const lamp = ease > 0 ? fromAltAz(this.sunAlt, real.az) : sun;
    const night = clamp((-this.sunAlt - 5) / 11, 0, 1), city = Math.pow((state.bortle - 1) / 8, 1.6);
    const moonUp = clamp((moon[1] + 0.02) * 4, 0, 1) * Math.pow(moonState.lit, 2.2);
    this.exposure = table(EXPOSURE, this.sunAlt);
    u.uSun.value.set(...lamp); u.uMoon.value.set(...moon); u.uMoonDir.value.set(...moon);
    u.uMoonPower.value = 0.0028 * Math.pow(moonState.lit, 2.2); u.uHaze.value = 0.8 + city * 1.6;
    u.uExposure.value = this.exposure; u.uCity.value = city; u.uNight.value = night;
    // Con el Sol bajo se carga la imagen hacia el rosa y el ámbar, como la percibe el ojo.
    const warm = table([[-7, 0], [-2, 0.55], [3, 1], [9, 0.55], [18, 0]], this.sunAlt); u.uGrade.value.set(1 + 0.16 * warm, 1 - 0.20 * warm, 1 - 0.10 * warm);
    u.uSunTint.value.set(...this.transmit(lamp[1])); u.uSunLight.value = 2.2 * clamp((this.sunAlt + 0.6) / 4, 0, 1); u.uMoonLight.value = 0.045 * moonUp;
    u.uTime.value = (now / 1000) % 3600; u.uDpr.value = this.starScale;
    const lutKey = [lamp, moon].flat().map((x) => x.toFixed(4)).join() + u.uHaze.value.toFixed(2) + moonState.lit.toFixed(2);
    if (lutKey !== this.lutKey) {
      this.lutKey = lutKey;
      this.engine.renderer.setRenderTarget(this.lut); this.engine.renderer.render(this.lutScene, flatCamera);
    }
  }
  private transmit(y: number): Vec3 {
    const mass = 1 / (Math.max(y, 0) + 0.035);
    return [Math.exp(-0.028 * mass), Math.exp(-0.062 * mass), Math.exp(-0.135 * mass)];
  }
  worldOf(id: string): Vec3 { return apply(this.matrix, this.bodies.get(id)!.dir); }
  /** Dirección aparente en el mundo de un vector J2000. */
  toWorld(d: Vec3): Vec3 { const w = apply(this.matrix, d); return state.layers.atmosphere ? refract(w) : w; }

  static lookAt(alt: number, az: number): Vec3[] {
    const f = fromAltAz(alt, az), r: Vec3 = [Math.cos(az * DEG), 0, Math.sin(az * DEG)], up = cross(r, f);
    return [r, up, [-f[0], -f[1], -f[2]]];
  }
  private setLens(l: Lens) {
    const u = this.u, e = this.engine;
    this.view = l.view; this.scale = 1 / (2 * Math.tan((l.fov * DEG) / 4)); this.aspect = e.width / e.height;
    u.uView.value.set(...l.view.flat()); u.uScale.value = this.scale; u.uAspect.value = this.aspect;
    u.uRes.value.set(e.width, e.height); u.uPx.value.set(e.width / 2, e.height / 2);
  }
  /** Mundo a píxeles CSS; null si queda detrás. */
  project(d: Vec3, w: number, h: number): [number, number] | null {
    const v = apply(this.view, d), k = 1 - v[2];
    if (k < 0.14) return null;
    const x = ((v[0] * 2) / k) * this.scale / this.aspect, y = ((v[1] * 2) / k) * this.scale;
    return Math.abs(x) > 1.15 || Math.abs(y) > 1.15 ? null : [(x * 0.5 + 0.5) * w, (0.5 - y * 0.5) * h];
  }
  /** Las estrellas crecen un poco en pantallas altas para conservar su presencia. */
  private get starScale() { return this.engine.dpr * clamp(this.engine.height / this.engine.dpr / 900, 1, 1.7); }
  /** Píxeles de pantalla por radián en el centro. */
  get pixelsPerRadian() { return (this.engine.height / 2) * this.scale; }

  private setLimit(fov: number) {
    const moon = this.worldOf('Moon'), lit = this.bodies.get('Moon')!.lit;
    const moonWash = 1.3 * Math.pow(lit, 2) * clamp(moon[1] * 3 + 0.1, 0, 1);
    const zoom = clamp(Math.log2(70 / fov) * 1.15, -0.5, 6);
    const air = state.layers.atmosphere && state.mode === 'sky';
    const base = 7.3 - (state.bortle - 1) * 0.5;
    this.limit = Math.min(12.5, (air ? base - moonWash + table(DARKNESS, this.sunAlt) : 7.4) + zoom);
    const u = this.u; u.uLimit.value = this.limit;
    const dark = air ? clamp((-this.sunAlt - 8) / 8, 0, 1) : 1;
    u.uMilkyPower.value = dark * (air ? Math.pow(clamp(1 - (state.bortle - 1) / 6, 0, 1), 1.3) * (1 - 0.6 * lit * lit * clamp(moon[1] * 3, 0, 1)) : 1) * 0.62;
    (this.parts.stars as THREE.Points).geometry.setDrawRange(0, this.countBelow(this.limit));
  }
  private countBelow(mag: number) {
    const s = this.catalog.stars; let lo = 0, hi = this.catalog.count;
    while (lo < hi) { const m = (lo + hi) >> 1; if (s[m * STRIDE + 3] < mag) lo = m + 1; else hi = m; }
    return lo;
  }
  private updateBodies() {
    const ppr = this.pixelsPerRadian, pos = this.wander.attributes.position as THREE.BufferAttribute, data = this.wander.attributes.data as THREE.BufferAttribute;
    let k = 0; const night = clamp((-this.sunAlt + 2) / 8, 0, 1), air = state.layers.atmosphere;
    for (const [id, b] of this.bodies) {
      const m = this.bodyMeshes.get(id)!, u = m.material.uniforms, px = b.radius * ppr;
      const right = normalize(cross(b.dir, [0, 0, 1])), up = cross(right, b.dir);
      u.uDir.value.set(...b.dir); u.uRight.value.set(...right); u.uUp.value.set(...up); u.uToSun.value.set(...b.toSun);
      const [x, y, z] = b.axes; u.uAxes.value.set(x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]);
      u.uRadius.value = b.radius; u.uPixel.value = 1 / Math.max(px, 0.5);
      const w = this.worldOf(id);
      u.uTransmit.value.set(...(air ? this.transmit(state.layers.ground ? w[1] : Math.abs(w[1]) + 0.1) : [1, 1, 1]));
      u.uCover.value = air ? night : 1; if (id === 'Sun') { const l = this.bodies.get('Moon')!; u.uBlock.value.set(...l.dir, l.radius); }
      const narrow = clamp((25 - state.view.fov) / 22, 0, 1);
      u.uPower.value = id === 'Sun' ? (state.view.fov < 6 ? 2.2 + state.view.fov * 6 : 38) : id === 'Moon' ? (3.4 - 2.2 * narrow) * (0.35 + 0.65 * night) : 1.15;
      m.visible = id === 'Sun' || id === 'Moon' || px > 0.8;
      if (id === 'Sun' || id === 'Moon') continue;
      // El punto brillante cede el lugar al disco cuando el zoom lo resuelve.
      const fade = clamp((px - 1.5) / 5, 0, 1);
      pos.setXYZ(k, ...b.dir); data.setXYZ(k, b.mag + fade * 30, BV[id], 1000 + k); k++;
    }
    const near = clamp((3 - state.view.fov) / 2, 0, 1);
    for (const m of this.moons) { pos.setXYZ(k, ...m.dir); data.setXYZ(k, near > 0 ? m.mag + (1 - near) * 6 + 3 : 40, 0.7, 2000 + k); k++; }
    pos.needsUpdate = data.needsUpdate = true;
    this.wander.setDrawRange(0, k);
  }

  render(target: THREE.WebGLRenderTarget) {
    const { view, layers } = state, { u, parts } = this, r = this.engine.renderer;
    this.syncMatrix();
    this.setLens({ view: Sky.lookAt(view.alt, view.az), fov: view.fov });
    this.setLimit(view.fov); this.updateBodies();
    u.uAir.value = layers.atmosphere ? 1 : 0; u.uBelow.value = layers.ground ? 0 : 1; u.uOpacity.value = 1; u.uChart.value = clamp((view.fov - 125) / 50, 0, 1);
    u.uMinRadius.value = 5 / this.pixelsPerRadian * this.engine.dpr; u.uTwinkle.value = 1; u.uGain.value = 1;
    for (const o of Object.values(parts)) if (!o.name) o.visible = o instanceof THREE.Mesh && this.isBody(o) ? o.visible : true;
    parts.deep.visible = layers.deep; parts.grid.visible = layers.grid; parts.equator.visible = layers.equator; parts.ecliptic.visible = layers.ecliptic;
    parts.ground.visible = layers.ground; parts.stars.visible = parts.wander.visible = !state.trails; parts.trail.visible = state.trails;
    // Las figuras se desvanecen al acercarse, para dejar ver el campo de estrellas.
    this.figureFade += ((layers.figures && !state.trails ? clamp((view.fov - 4) / 14, 0, 1) : 0) - this.figureFade) * 0.12;
    const fu = (parts.figures as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.uniforms;
    fu.uFade.value = this.figureFade * clamp((this.limit - 0.5) / 4, 0, 1); parts.figures.visible = this.figureFade > 0.01;
    fu.uFocus.value = this.catalog.constellations.findIndex((c) => `con:${c.id}` === (state.highlight ?? state.selected)) + 1;

    const w = this.engine.width, h = this.engine.height;
    if (state.trails) {
      const key = [view.az, view.alt, view.fov, w, h, this.placeKey, layers.ground].join();
      if (this.trail.width !== w || this.trail.height !== h) this.trail.setSize(w, h);
      r.setRenderTarget(this.trail);
      if (key !== this.trailKey) { this.trailKey = key; r.setClearColor(0, 1); r.clear(); }
      r.render(this.trailScene, flatCamera);
    } else this.trailKey = '';

    if (layers.ground && view.alt - view.fov * 0.9 < 4) {
      const k = state.lite ? 0.4 : 0.5, mw = Math.round(w * k), mh = Math.round(h * k);
      if (this.mirror.width !== mw || this.mirror.height !== mh) this.mirror.setSize(mw, mh);
      const trail = parts.trail.visible; parts.trail.visible = false; parts.stars.visible = parts.wander.visible = true;
      u.uMirror.value = -1; u.uReflection.value = this.blank; u.uDpr.value = this.starScale * 0.62;
      parts.figures.visible = false; parts.grid.visible = false;
      r.setRenderTarget(this.mirror); r.setClearColor(0, 1); r.clear(); r.render(this.scene, flatCamera);
      u.uMirror.value = 1; u.uReflection.value = this.mirror.texture; u.uDpr.value = this.starScale;
      parts.trail.visible = trail; parts.stars.visible = parts.wander.visible = !trail;
      parts.figures.visible = this.figureFade > 0.01; parts.grid.visible = layers.grid;
    }
    r.setRenderTarget(target); r.setClearColor(0, 1); r.clear(); r.render(this.scene, flatCamera);
  }
  private isBody(o: THREE.Object3D) { for (const m of this.bodyMeshes.values()) if (m === o) return true; return false; }

  /** Dibuja solo el cielo como fondo de otra escena en perspectiva. */
  renderBehind(target: THREE.WebGLRenderTarget, camera: THREE.PerspectiveCamera, frame: Vec3[] | null) {
    const { u, parts } = this, r = this.engine.renderer, e = camera.matrixWorld.elements;
    this.setLens({ view: [[e[0], e[1], e[2]], [e[4], e[5], e[6]], [e[8], e[9], e[10]]], fov: camera.fov * 1.25 });
    const space = !!frame, m = frame ?? this.matrix;
    this.setLimit(70);
    u.uEqj.value.set(...m.flat()); u.uAir.value = space ? 0 : 1; u.uBelow.value = 1;
    const night = clamp((-this.sunAlt - 6) / 8, 0, 1);
    u.uLimit.value = space ? 6.2 : 6.2 * night; u.uMilkyPower.value = space ? 0.22 : 0.3 * night; u.uGain.value = 0.7; u.uTwinkle.value = space ? 0 : 0.6;
    for (const o of Object.values(parts)) o.visible = o === parts.backdrop || o === parts.stars;
    r.setRenderTarget(target); r.setClearColor(0, 1); r.clear(); r.render(this.scene, flatCamera);
  }
  private syncMatrix() { this.u.uEqj.value.set(...this.matrix.flat()); }
}
