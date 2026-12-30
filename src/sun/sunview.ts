import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DEG, clamp, earthFrame, fromAltAz, localDate, localToUtc, phaseOf, sunAltAz, dayBounds, table, type Phase, type Vec3 } from '../astro.ts';
import { state } from '../state.ts';
import type { Engine } from '../engine.ts';
import type { Sky } from '../sky/sky.ts';
import type { Label } from '../ui/labels.ts';
import { NOISE } from '../sky/glsl.ts';

const R = 11.5;                       // radio del arco solar
const PATH: Record<Phase, [number, number, number]> = { night: [0.10, 0.08, 0.26], twilight: [0.22, 0.16, 0.60], blue: [0.22, 0.42, 2.4], golden: [3.2, 1.55, 0.28], day: [0.95, 0.90, 0.72] };
const v3 = (d: Vec3, r = 1) => new THREE.Vector3(d[0] * r, d[1] * r, d[2] * r);

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, w = y - j, a = u * u * (3 - 2 * u), b = w * w * (3 - 2 * w);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
const fbm = (x: number, y: number, n = 5) => { let s = 0, a = 0.5; for (let i = 0; i < n; i++) { s += a * noise(x, y); x = x * 2.03 + 7; y = y * 2.03 + 3; a *= 0.5; } return s; };
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const LAND = 9;
function height(x: number, z: number) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x);
  const hills = (fbm(x * 0.35 + 5, z * 0.35 + 9) - 0.45) * 1.1;
  const range = smooth(4.8, 7.4, r) * smooth(LAND, 8.1, r) * (0.25 + 0.75 * smooth(-0.35, 0.5, Math.sin(a * 1.0 + 2.2) + 0.5 * Math.sin(a * 3 + 1)));
  let peaks = 0, amp = 0.5, px = x * 0.55, pz = z * 0.55;
  for (let i = 0; i < 6; i++) { peaks += amp * (1 - Math.abs(2 * noise(px, pz) - 1)); px = px * 2.1 + 4; pz = pz * 2.1 + 8; amp *= 0.5; }
  const lake = Math.exp(-(((x - 2.6) / 2.1) ** 2) - (((z + 2.2) / 1.6) ** 2));
  const knoll = 0.45 * Math.exp(-(r * r) / 1.3);
  return 0.22 + hills * smooth(0.6, 2.4, r) * smooth(LAND, 7.6, r) + range * peaks * peaks * 3.6 - lake * 1.25 + knoll;
}

/** Un telescopio en el centro de la isla: da escala y su sombra muestra hacia dónde cae la luz. */
function telescope(): THREE.Group {
  const g = new THREE.Group(), up = new THREE.Vector3(0, 1, 0), paint = (color: string, metalness = 0.2) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness, emissive: color, emissiveIntensity: 0.1 });
  const gold = paint('#fdd782', 0.35), lilac = paint('#967fca'), pale = paint('#bba6e9');
  const rod = (a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rb, ra, a.distanceTo(b), 20), mat); m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize()); m.castShadow = true; g.add(m);
  };
  const head = new THREE.Vector3(0, 1.15, 0), aim = new THREE.Vector3(0.62, 0.72, 0.3).normalize(), along = (d: number) => head.clone().addScaledVector(aim, d);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.4; rod(new THREE.Vector3(Math.cos(a) * 0.55, -0.12, Math.sin(a) * 0.55), head, 0.035, 0.05, lilac); }
  rod(along(-0.62), along(0.75), 0.13, 0.17, gold); rod(along(0.72), along(0.95), 0.21, 0.21, pale); rod(along(-0.85), along(-0.6), 0.07, 0.07, lilac);
  return g;
}

function island(): THREE.Group {
  const g = new THREE.Group(), rings = 150, segs = 300, pos: number[] = [], col: number[] = [], idx: number[] = [];
  const grass = new THREE.Color('#55724d'), dry = new THREE.Color('#8c8450'), rock = new THREE.Color('#6d6277'), snow = new THREE.Color('#eceaf7'), sand = new THREE.Color('#a8946c'), c = new THREE.Color();
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= segs; j++) {
    const r = (i / rings) * LAND, a = (j / segs) * Math.PI * 2, x = r * Math.cos(a), z = r * Math.sin(a), y = height(x, z);
    const slope = Math.hypot(height(x + 0.06, z) - y, height(x, z + 0.06) - y) / 0.06;
    pos.push(x, y, z);
    c.copy(grass).lerp(dry, smooth(0.35, 0.65, fbm(x * 0.9, z * 0.9))).lerp(sand, smooth(0.12, -0.05, y)).lerp(rock, Math.max(smooth(0.55, 1.1, slope), smooth(0.9, 1.4, y))).lerp(snow, smooth(1.55, 1.9, y + (fbm(x * 3, z * 3) - 0.5) * 0.7) * smooth(1.9, 1.0, slope));
    col.push(c.r, c.g, c.b);
    if (i < rings && j < segs) { const k = i * (segs + 1) + j; idx.push(k, k + 1, k + segs + 1, k + 1, k + segs + 2, k + segs + 1); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  land.castShadow = land.receiveShadow = true; g.add(land);

  // Roca inferior: la isla flota en el cielo.
  const under: number[] = [], ui: number[] = [], levels = 26, us = 120;
  for (let i = 0; i <= levels; i++) for (let j = 0; j <= us; j++) {
    const t = i / levels, a = (j / us) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), n = fbm(ca * 3 + 9 + t * 4, sa * 3 + 4 - t * 3);
    const r = LAND * Math.pow(1 - t, 0.62) * (1 - t * 0.35 * n) * (i ? 0.985 - 0.10 * n * Math.min(1, t * 8) : 1);
    under.push(r * ca, i ? -t * 5.2 - 1.6 * n * t : height(LAND * ca, LAND * sa), r * sa);
    if (i < levels && j < us) { const k = i * (us + 1) + j; ui.push(k, k + 1, k + us + 1, k + 1, k + us + 2, k + us + 1); }
  }
  const ug = new THREE.BufferGeometry(); ug.setAttribute('position', new THREE.Float32BufferAttribute(under, 3)); ug.setIndex(ui); ug.computeVertexNormals();
  g.add(new THREE.Mesh(ug, new THREE.MeshStandardMaterial({ color: '#4a3f6b', roughness: 1, side: THREE.DoubleSide, flatShading: true })));

  const water = new THREE.Mesh(new THREE.CircleGeometry(3.6, 64), new THREE.MeshStandardMaterial({ color: '#25456f', roughness: 0.14, metalness: 0.35 }));
  water.rotation.x = -Math.PI / 2; water.position.set(2.6, -0.1, -2.2); water.receiveShadow = true; g.add(water);

  const spots: THREE.Matrix4[] = [], m = new THREE.Matrix4();
  for (let i = 0; i < 9000 && spots.length < 900; i++) {
    const a = hash(i, 1) * Math.PI * 2, r = Math.sqrt(hash(i, 2)) * 8, x = r * Math.cos(a), z = r * Math.sin(a), y = height(x, z);
    if (r < 1.5 || y < 0.1 || y > 1.05 || fbm(x * 0.7 + 30, z * 0.7) < 0.5) continue;
    const s = 0.55 + hash(i, 3) * 0.75; spots.push(m.clone().compose(new THREE.Vector3(x, y - 0.02, z), new THREE.Quaternion(), new THREE.Vector3(s, s * (0.9 + hash(i, 4) * 0.5), s)));
  }
  const cone = new THREE.ConeGeometry(0.1, 0.42, 7); cone.translate(0, 0.24, 0);
  const trees = new THREE.InstancedMesh(cone, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true }), spots.length);
  spots.forEach((s, i) => { trees.setMatrixAt(i, s); trees.setColorAt(i, c.set('#2f5146').lerp(new THREE.Color('#6b7f45'), hash(i, 9) * 0.7)); });
  trees.castShadow = trees.receiveShadow = true; g.add(trees);
  return g;
}

const EARTH_FRAG = /* glsl */ `
varying vec3 vN, vW; uniform mat3 uEarth; uniform sampler2D uDay, uNight, uWater; uniform float uBands;
void main() {
  vec3 n = normalize(vN), b = n * uEarth, view = normalize(cameraPosition - vW);
  float lat = asin(clamp(b.z, -1.0, 1.0)), lon = atan(b.y, b.x); vec2 uv = vec2(lon / 6.28318530718 + 0.5, lat / 3.14159265 + 0.5);
  vec2 dx = dFdx(uv), dy = dFdy(uv); dx.x -= round(dx.x); dy.x -= round(dy.x);
  vec3 day = pow(textureGrad(uDay, uv, dx, dy).rgb, vec3(2.2)), night = pow(textureGrad(uNight, uv, dx, dy).rgb, vec3(2.2)); float water = textureGrad(uWater, uv, dx, dy).r;
  float s = n.x, alt = degrees(asin(clamp(s, -1.0, 1.0))), lit = smoothstep(-0.10, 0.18, s);
  vec3 sun = mix(vec3(1.0, 0.45, 0.18), vec3(1.0, 0.97, 0.92), smoothstep(0.0, 0.30, s));
  vec3 c = (day * 1.35 + vec3(0.006, 0.014, 0.030)) * sun * lit * (0.42 + 0.58 * max(s, 0.0)) * 1.15;
  vec3 hv = normalize(view + vec3(1.0, 0.0, 0.0)); c += water * pow(max(dot(n, hv), 0.0), 140.0) * sun * lit * 0.05;
  c += night * smoothstep(0.05, -0.16, s) * vec3(2.6, 1.9, 1.1) + day * 0.012 * vec3(0.5, 0.6, 1.0);
  float fw = fwidth(alt);
  float gold = smoothstep(-4.0 - fw, -4.0 + fw, alt) * smoothstep(6.0 + fw, 6.0 - fw, alt), blue = smoothstep(-6.0 - fw, -6.0 + fw, alt) * smoothstep(-4.0 + fw, -4.0 - fw, alt);
  c = mix(c, c * 0.9 + vec3(1.25, 0.52, 0.06) * 0.42, gold * 0.5 * uBands); c = mix(c, c * 0.9 + vec3(0.10, 0.26, 1.5) * 0.5, blue * 0.75 * uBands);
  float deg = degrees(lat), f2 = fwidth(deg), line = 0.0;
  line += 0.55 * smoothstep(f2 * 1.3, 0.0, abs(deg)); line += 0.28 * smoothstep(f2 * 1.3, 0.0, abs(abs(deg) - 23.44)); line += 0.28 * smoothstep(f2 * 1.3, 0.0, abs(abs(deg) - 66.56));
  c += line * vec3(0.55, 0.42, 0.95) * 0.5;
  float rim = pow(1.0 - max(dot(n, view), 0.0), 3.0); c += rim * vec3(0.25, 0.5, 1.2) * smoothstep(-0.25, 0.4, s) * 0.8;
  gl_FragColor = vec4(c, 1.0);
}`;
const PLAIN_VERT = `varying vec3 vN, vW; void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

export class SunView {
  camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  controls: OrbitControls;
  private engine: Engine; private sky: Sky;
  private dome = new THREE.Scene(); private globe = new THREE.Scene();
  private path = new THREE.Group(); private pathKey = ''; private bandKey = '';
  private sunOrb: THREE.Mesh; private moonOrb: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>; private light = new THREE.DirectionalLight(0xffffff, 3); private hemi = new THREE.HemisphereLight(0xffffff, 0x2a2350, 1);
  private altArc: THREE.Line; private earthU: Record<string, THREE.IUniform>; private pin = new THREE.Group(); private axis = new THREE.Group();
  private hours: { ms: number; pos: Vec3; text: string }[] = []; private solstices: { pos: Vec3; text: string }[] = [];
  private poses = { dome: new THREE.Vector3(0, 0, 0), earth: new THREE.Vector3(0, 0, 0) }; private current = '' as string;

  constructor(engine: Engine, sky: Sky, canvas: HTMLElement, tex: Record<'moon' | 'day' | 'night' | 'water', THREE.Texture>) {
    this.engine = engine; this.sky = sky;
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.06, enablePan: false, enabled: false, rotateSpeed: 0.55 });
    const { dome, globe } = this;

    dome.add(island(), this.path, this.hemi, this.light, this.light.target);
    const s = this.light.shadow; s.mapSize.set(4096, 4096); s.bias = -0.0004; s.normalBias = 0.03; s.radius = 2.5;
    Object.assign(s.camera, { left: -10.5, right: 10.5, top: 10.5, bottom: -10.5, near: 1, far: 60 }); s.camera.updateProjectionMatrix(); this.light.castShadow = true;

    const scope = telescope(); scope.position.y = height(0, 0); dome.add(scope);

    // Cúpula: anillo del horizonte, círculos de altura y meridianos.
    const lines: number[] = [], seg = (a: Vec3, b: Vec3) => lines.push(...a.map((x) => x * R), ...b.map((x) => x * R));
    for (const alt of [30, 60]) for (let d = 0; d < 360; d += 3) seg(fromAltAz(alt, d), fromAltAz(alt, d + 3));
    for (const az of [0, 90, 180, 270]) for (let d = 0; d < 90; d += 3) seg(fromAltAz(d, az), fromAltAz(d + 3, az));
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    dome.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#a98ae0', transparent: true, opacity: 0.20, depthWrite: false })));
    const horizon = new THREE.Mesh(new THREE.RingGeometry(R - 0.06, R + 0.06, 200), new THREE.MeshBasicMaterial({ color: '#c9a8f2', side: THREE.DoubleSide, transparent: true, opacity: 0.75 })); horizon.rotation.x = Math.PI / 2; dome.add(horizon);
    const ticks: number[] = [];
    for (let a = 0; a < 360; a += 5) { const k = a % 45 === 0 ? 0.55 : a % 15 === 0 ? 0.32 : 0.16, d = fromAltAz(0, a); ticks.push(...d.map((x) => x * R), ...d.map((x) => x * (R + k))); }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(ticks, 3)); dome.add(new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: '#c9a8f2' })));

    this.sunOrb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 48, 24), new THREE.MeshBasicMaterial()); dome.add(this.sunOrb);
    this.moonOrb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 48, 24), new THREE.ShaderMaterial({
      vertexShader: PLAIN_VERT, uniforms: { uL: { value: new THREE.Vector3() }, uMap: { value: tex.moon }, uDim: { value: 1 } },
      fragmentShader: `varying vec3 vN, vW; uniform vec3 uL; uniform sampler2D uMap; uniform float uDim; void main() { vec3 n = normalize(vN); vec3 c = pow(textureLod(uMap, vec2(atan(n.x, n.z) / 6.2832 + 0.5, n.y * 0.5 + 0.5), 2.0).rgb, vec3(2.2)); gl_FragColor = vec4(c * (0.05 + 2.6 * smoothstep(-0.02, 0.2, dot(n, uL))) * uDim, 1.0); }`,
    })); dome.add(this.moonOrb);
    this.altArc = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: '#fdd782', dashSize: 0.16, gapSize: 0.12, transparent: true, opacity: 0.85 })); this.altArc.frustumCulled = false; dome.add(this.altArc);

    // Planeta
    this.earthU = { uEarth: { value: new THREE.Matrix3() }, uDay: { value: tex.day }, uNight: { value: tex.night }, uWater: { value: tex.water }, uBands: { value: 1 } };
    globe.add(new THREE.Mesh(new THREE.SphereGeometry(5, 192, 128), new THREE.ShaderMaterial({ vertexShader: PLAIN_VERT, fragmentShader: EARTH_FRAG, uniforms: this.earthU })));
    globe.add(new THREE.Mesh(new THREE.SphereGeometry(5.32, 128, 96), new THREE.ShaderMaterial({
      vertexShader: PLAIN_VERT, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      fragmentShader: `varying vec3 vN, vW; void main() { vec3 v = normalize(cameraPosition - vW), n = normalize(vN); float k = pow(clamp(-dot(n, v) * 2.55, 0.0, 1.0), 3.2); float s = smoothstep(-0.30, 0.35, n.x); vec3 c = mix(vec3(1.0, 0.42, 0.20), vec3(0.28, 0.55, 1.25), smoothstep(-0.05, 0.3, n.x)); gl_FragColor = vec4(c * k * s * 0.9, 1.0); }`,
    })));
    const star = new THREE.Mesh(new THREE.SphereGeometry(1.6, 48, 24), new THREE.ShaderMaterial({ vertexShader: PLAIN_VERT, fragmentShader: `varying vec3 vN, vW; ${NOISE} void main() { gl_FragColor = vec4(vec3(26.0, 17.0, 7.5) * (0.8 + 0.4 * fbm(vN * 7.0, 4)), 1.0); }` })); star.position.set(60, 0, 0); globe.add(star);
    const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.6, 0.5) });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8), gold); stem.position.y = 0.25; const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), gold); head.position.y = 0.58; head.scale.y = 1.5; this.pin.add(stem, head); globe.add(this.pin);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 13, 8), new THREE.MeshBasicMaterial({ color: '#a98ae0' })); this.axis.add(rod); globe.add(this.axis);
  }

  applyQuality() { const s = this.light.shadow, size = state.lite ? 1536 : 4096; if (s.mapSize.x !== size) { s.mapSize.set(size, size); s.map?.dispose(); s.map = null; } }
  private buildPath() {
    const { place, time } = state, { y } = localDate(time, place.tz), [start, end] = dayBounds(time, place.tz);
    const key = `${place.lat},${place.lon},${start}`;
    if (key === this.pathKey) return; this.pathKey = key;
    for (const c of [...this.path.children]) if (c.name !== 'band') { this.path.remove(c); (c as THREE.Mesh).geometry.dispose(); }
    const N = 720, at = (ms: number) => sunAltAz(ms, place.lat, place.lon), pts = Array.from({ length: N + 1 }, (_, i) => at(start + ((end - start) * i) / N));
    let from = 0;
    for (let i = 1; i <= N; i++) {
      if (i < N && phaseOf(pts[i].alt) === phaseOf(pts[from].alt)) continue;
      const ph = phaseOf(pts[from].alt), run = pts.slice(from, i + 1).map((p) => v3(fromAltAz(p.alt, p.az), R));
      if (run.length > 1) {
        const strong = ph === 'golden' || ph === 'blue';
        const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(run), Math.max(4, run.length), strong ? 0.085 : ph === 'day' ? 0.045 : 0.025, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(...PATH[ph]) }));
        this.path.add(t);
      }
      from = i;
    }
    this.hours = [];
    const { m, d } = localDate(start, place.tz), dots: number[] = [];
    for (let h = 0; h < 24; h++) {
      const ms = localToUtc(y, m, d, h, place.tz), p = at(ms), pos = fromAltAz(p.alt, p.az); dots.push(...pos.map((x) => x * R));
      if (p.alt > -9) this.hours.push({ ms, pos: pos.map((x) => x * (R + 0.75)) as Vec3, text: String(h) });
    }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dots, 3));
    this.path.add(new THREE.Points(dg, new THREE.PointsMaterial({ color: '#fff1c9', size: 0.17, sizeAttenuation: true })));

    const bandKey = `${place.lat},${place.lon},${y}`;
    if (bandKey === this.bandKey) return; this.bandKey = bandKey;
    for (const c of this.path.children.filter((c) => c.name === 'band')) { this.path.remove(c); (c as THREE.Mesh).geometry.dispose(); }
    // Franja por la que se mueve el Sol a lo largo del año, de solsticio a solsticio.
    const rows = 14, cols = 180, pos: number[] = [], idx: number[] = [];
    const day = (row: number) => Date.UTC(y, 5, 21) + Math.round((row / rows) * 183) * 86400000;
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
      const p = at(day(r) + (c / cols) * 86400000); pos.push(...fromAltAz(p.alt, p.az).map((x) => x * R * 0.998));
      if (r < rows && c < cols) { const k = r * (cols + 1) + c; idx.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1); }
    }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setIndex(idx);
    const clip = (color: string, opacity: number) => { const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }); mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vY; void main() { vY = position.y;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vY; void main() { if (vY < 0.0) discard;');
    }; return mat; };
    const band = new THREE.Mesh(bg, clip('#e8a860', 0.045)); band.name = 'band'; this.path.add(band);
    this.solstices = [];
    for (const [ms, text] of [[Date.UTC(y, 5, 21), 'Sol en junio'], [Date.UTC(y, 11, 21), 'Sol en diciembre']] as const) {
      const run = Array.from({ length: 241 }, (_, i) => { const p = at(ms + (i / 240) * 86400000); return v3(fromAltAz(p.alt, p.az), R); });
      const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(run), 240, 0.014, 6), clip('#fdd782', 0.55)); t.name = 'band'; this.path.add(t);
      const vis = run.filter((p) => p.y > 1); if (vis.length) { const p = vis[Math.floor(vis.length * 0.3)].clone().multiplyScalar(1.03); this.solstices.push({ pos: [p.x, p.y, p.z], text }); }
    }
  }

  private frameCamera(kind: 'dome' | 'earth') {
    if (this.current === kind) return;
    if (this.current) this.poses[this.current as 'dome'].copy(this.camera.position);
    this.current = kind;
    const c = this.controls, saved = this.poses[kind];
    c.target.set(0, kind === 'dome' ? 2.6 : 0, 0); c.minDistance = kind === 'dome' ? 9 : 7; c.maxDistance = kind === 'dome' ? 48 : 34; c.maxPolarAngle = kind === 'dome' ? Math.PI * 0.56 : Math.PI;
    if (saved.lengthSq()) this.camera.position.copy(saved);
    else if (kind === 'dome') { const s = state.place.lat < 0 ? 1 : -1; this.camera.position.set(10, 13, 34 * s); }   // el arco solar queda al fondo
    else { const up = this.surface(state.place.lat, state.place.lon); this.camera.position.set(up[0] * 9 + 2.5, up[1] * 9 + 1.5, up[2] * 9 + (up[2] < 0 ? -2 : 2)).setLength(19.5); }
    c.update();
  }
  private surface(lat: number, lon: number): Vec3 {
    const [x, y, n] = earthFrame(state.time), a = lat * DEG, o = lon * DEG;
    return [0, 1, 2].map((i) => Math.cos(a) * (Math.cos(o) * x[i] + Math.sin(o) * y[i]) + Math.sin(a) * n[i]) as Vec3;
  }

  render(target: THREE.WebGLRenderTarget) {
    const r = this.engine.renderer, cam = this.camera, kind = state.sunView;
    this.frameCamera(kind); this.controls.update();
    cam.aspect = this.engine.width / this.engine.height;
    // El panel ocupa la izquierda: se desplaza el centro óptico para que la escena respire.
    const css = this.engine.width / this.engine.dpr, shift = css > 1200 ? 0.09 : 0; cam.setViewOffset(this.engine.width, this.engine.height, -this.engine.width * shift, kind === 'dome' ? this.engine.height * 0.02 : this.engine.height * 0.04, this.engine.width, this.engine.height);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const alt = this.sky.sunAlt;
    if (kind === 'dome') {
      this.buildPath();
      this.sky.renderBehind(target, cam, null);
      const p = sunAltAz(state.time, state.place.lat, state.place.lon), dir = fromAltAz(p.alt, p.az), warm = table([[-6, 0], [-1, 0.1], [4, 0.45], [14, 0.85], [30, 1]], alt);
      this.sunOrb.position.copy(v3(dir, R)); const low = clamp((alt + 10) / 10, 0.10, 1); (this.sunOrb.material as THREE.MeshBasicMaterial).color.setRGB(9 * low, (3.4 + 4 * warm) * low, (0.9 + 4 * warm) * low);
      const moon = this.sky.worldOf('Moon'); this.moonOrb.position.copy(v3(moon, R)); const mu = this.moonOrb.material.uniforms, ms = this.sky.bodies.get('Moon')!; mu.uL.value.copy(v3(this.toWorld(ms.toSun))); mu.uDim.value = moon[1] > 0 ? 1 : 0.25;
      const sunI = 3.6 * clamp((alt + 0.8) / 3.5, 0, 1), moonI = 0.42 * ms.lit * clamp(moon[1] * 5, 0, 1) * clamp(-alt / 6, 0, 1), useSun = sunI >= moonI;
      this.light.position.copy(v3(useSun ? dir : moon, 26)); this.light.intensity = useSun ? sunI : moonI;
      this.light.color.setRGB(...(useSun ? [1, 0.42 + 0.53 * warm, 0.14 + 0.74 * warm] : [0.62, 0.72, 1]) as Vec3);
      this.hemi.intensity = table([[-18, 1.1], [-8, 1.2], [-3, 1.1], [4, 0.85], [20, 1.05]], alt);
      this.hemi.color.setRGB(...([[0, 0.45], [1, 0.45], [2, 1]].map(([i, night]) => table([[-10, night], [-4, [0.45, 0.5, 1.1][i]], [1, [1, 0.66, 0.62][i]], [12, [0.75, 0.88, 1.05][i]]], alt)) as Vec3));
      const steps = Array.from({ length: 40 }, (_, i) => v3(fromAltAz((Math.max(p.alt, 0) * i) / 39, p.az), R)); this.altArc.geometry.setFromPoints(steps); this.altArc.computeLineDistances(); this.altArc.visible = p.alt > 1;
      r.setRenderTarget(target); r.clearDepth(); r.render(this.dome, cam);
    } else {
      const [x, y, n] = earthFrame(state.time);
      this.earthU.uEarth.value.set(x[0], y[0], n[0], x[1], y[1], n[1], x[2], y[2], n[2]);
      const up = v3(this.surface(state.place.lat, state.place.lon)); this.pin.position.copy(up).multiplyScalar(5); this.pin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up); this.axis.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v3(n));
      this.sky.renderBehind(target, cam, this.spaceFrame());
      r.setRenderTarget(target); r.clearDepth(); r.render(this.globe, cam);
    }
  }
  private toWorld(d: Vec3): Vec3 { const m = this.sky.matrix; return [0, 1, 2].map((i) => m[i][0] * d[0] + m[i][1] * d[1] + m[i][2] * d[2]) as Vec3; }
  /** J2000 al marco del globo, para que las estrellas de fondo sean las reales. */
  private spaceFrame(): Vec3[] {
    const s = this.sky.bodies.get('Sun')!.dir, e = 23.4393 * DEG, z: Vec3 = [0, -Math.sin(e), Math.cos(e)];
    return [s, z, [s[1] * z[2] - s[2] * z[1], s[2] * z[0] - s[0] * z[2], s[0] * z[1] - s[1] * z[0]].map((k) => k) as Vec3];
  }

  labels(w: number, h: number): Label[] {
    const out: Label[] = [], v = new THREE.Vector3(), put = (pos: Vec3 | THREE.Vector3, text: string, kind: Label['kind'], hide = 0) => {
      if (Array.isArray(pos)) v.set(...pos); else v.copy(pos);
      if (hide) { const n = v.clone().normalize(), view = this.camera.position.clone().sub(v).normalize(); if (n.dot(view) < 0.05) return; }
      v.project(this.camera); if (v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05) out.push({ x: (v.x * 0.5 + 0.5) * w, y: (0.5 - v.y * 0.5) * h, text, kind, align: 'center' });
    };
    if (state.sunView === 'dome') {
      const p = sunAltAz(state.time, state.place.lat, state.place.lon);
      put(v3(fromAltAz(p.alt, p.az), R + 1.25), p.alt >= 0 ? `Sol a ${Math.round(p.alt)}°` : `Sol ${Math.abs(Math.round(p.alt))}° bajo el horizonte`, 'sun');
      const moon = this.sky.worldOf('Moon'); if (moon[1] > 0) put(v3(moon, R + 0.9), 'Luna', 'body');
      ['Norte', 'Este', 'Sur', 'Oeste'].forEach((t, i) => put(fromAltAz(0, i * 90).map((x) => x * (R + 1.3)) as Vec3, t, 'cardinal'));
      for (const x of this.hours) put(x.pos, x.text, 'hour'); for (const s of this.solstices) put(s.pos, s.text, 'solstice');
    } else {
      const up = v3(this.surface(state.place.lat, state.place.lon)); put(up.multiplyScalar(6.05), state.place.name, 'sun', 1); put([60, 2.6, 0], 'Sol', 'body');
      const n = v3(earthFrame(state.time)[2]); put(n.clone().multiplyScalar(6.9), 'Polo norte', 'solstice'); put(n.multiplyScalar(-6.9), 'Polo sur', 'solstice');
    }
    return out;
  }
}
