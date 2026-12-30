import * as THREE from 'three';
import { apply, clamp, cross, normalize, type Vec3 } from '../astro.ts';
import { flatCamera, premultiplied, quad, type Engine, type Uniforms } from '../engine.ts';
import type { Sky } from '../sky/sky.ts';
import { state } from '../state.ts';
import { earthShadow } from './forecast.ts';

const FRAG = /* glsl */ `
uniform vec2 uCenter; uniform float uRadius, uPower, uShine, uUmbra, uPenumbra;
uniform vec3 uDir, uRight, uUp, uToSun, uOffset, uAxis; uniform mat3 uAxes; uniform sampler2D uMap;
void main() {
  vec2 p = (gl_FragCoord.xy - uCenter) / uRadius; float r = length(p), aa = 1.2 / uRadius;
  float z = sqrt(max(0.0, 1.0 - r * r)); vec3 n = normalize(uRight * p.x + uUp * p.y - uDir * z), b = n * uAxes;
  vec2 uv = vec2(atan(b.y, b.x) / 6.28318530718 + 0.5, asin(clamp(b.z, -1.0, 1.0)) / 3.14159265 + 0.5);
  vec2 dx = dFdx(uv), dy = dFdy(uv); dx.x -= round(dx.x); dy.x -= round(dy.x);
  float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r); if (disc < 0.002) discard;
  vec3 alb = pow(textureGrad(uMap, uv, dx, dy).rgb, vec3(2.5)) * 1.9; float nl = dot(n, uToSun);
  vec3 light = vec3(smoothstep(-0.01, 0.10, nl) * pow(max(nl, 0.0), 0.45));
  if (uUmbra > 0.0) { // sombra de la Tierra: la penumbra apaga y la umbra tiñe de cobre
    vec3 q = uOffset + n; float d = length(q - uAxis * dot(q, uAxis));
    light *= mix(vec3(1.0), mix(vec3(0.16, 0.040, 0.014), vec3(0.030, 0.008, 0.006), smoothstep(uUmbra, 0.0, d)), smoothstep(uUmbra + 0.10, uUmbra - 0.10, d))
      * (1.0 - 0.85 * smoothstep(uPenumbra, uUmbra, d) * step(uUmbra - 0.10, d) * smoothstep(uUmbra - 0.10, uUmbra + 0.10, d));
  }
  gl_FragColor = vec4(alb * (light + vec3(0.55, 0.75, 1.0) * uShine) * uPower * disc, disc);
}`;

/** La Luna de cerca, con la inclinación, la cara y la sombra reales del lugar y la hora. */
export class MoonView {
  private engine: Engine; private sky: Sky; private scene = new THREE.Scene(); private u: Uniforms;
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 10);

  constructor(engine: Engine, sky: Sky, map: THREE.Texture) {
    this.engine = engine; this.sky = sky;
    const v = (x = 0) => ({ value: x }), v3 = () => ({ value: new THREE.Vector3() }), v2 = () => ({ value: new THREE.Vector2() });
    this.u = { uCenter: v2(), uRadius: v(1), uPower: v(1), uShine: v(), uUmbra: v(), uPenumbra: v(), uDir: v3(), uRight: v3(), uUp: v3(), uToSun: v3(), uOffset: v3(), uAxis: v3(), uAxes: { value: new THREE.Matrix3() }, uMap: { value: map } };
    this.scene.add(quad(FRAG, this.u, premultiplied));
  }
  render(target: THREE.WebGLRenderTarget) {
    const { engine: { renderer: r, width: w, height: h, dpr }, sky, u, camera: cam } = this, moon = sky.bodies.get('Moon')!, m = sky.matrix;
    const dir = sky.worldOf('Moon'), right = normalize(cross(dir, [0, 1, 0])), up = cross(right, dir);
    cam.aspect = w / h; cam.updateProjectionMatrix(); cam.up.set(...up); cam.lookAt(...dir); cam.updateMatrixWorld();
    sky.renderBehind(target, cam, m);

    // El disco cabe entre los dos paneles y sobre la cinta de tiempo.
    const css = w / dpr, high = h / dpr, side = css > 1240 ? 354 : 294, room = Math.max(120, css - side * 2 - 48), tall = high - 88 - 158;
    u.uRadius.value = Math.max(70, Math.min(room, tall * 0.94) / 2) * dpr; u.uCenter.value.set(w / 2, (158 + tall / 2) * dpr);
    const put = (k: string, d: Vec3) => (u[k].value as THREE.Vector3).set(...d);
    put('uDir', dir); put('uRight', right); put('uUp', up); put('uToSun', apply(m, moon.toSun));
    const [x, y, n] = moon.axes.map((a) => apply(m, a)); (u.uAxes.value as THREE.Matrix3).set(x[0], y[0], n[0], x[1], y[1], n[1], x[2], y[2], n[2]);
    const s = earthShadow(state.time), near = s && Math.hypot(...s.offset) < s.penumbra + 1; let cover = 0;
    u.uUmbra.value = near ? s.umbra : 0;
    if (near) { put('uOffset', apply(m, s.offset)); put('uAxis', apply(m, s.axis)); u.uPenumbra.value = s.penumbra; cover = clamp((s.umbra + 1 - Math.hypot(...s.offset)) / 2, 0, 1); }
    // En la totalidad el ojo se acostumbra a la oscuridad, y con poca Luna se nota la luz que refleja la Tierra.
    u.uPower.value = 1.5 * (1 + 6 * cover ** 6); u.uShine.value = 0.004 + 0.016 * (1 - moon.lit) ** 2;
    r.setRenderTarget(target); r.clearDepth(); r.render(this.scene, flatCamera);
  }
}
