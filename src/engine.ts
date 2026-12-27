import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FINAL_FRAG, QUAD_VERT } from './sky/shaders.ts';
import { state } from './state.ts';

export const flatCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quadGeometry = new THREE.PlaneGeometry(2, 2);
export type Uniforms = Record<string, THREE.IUniform>;

export function quad(fragmentShader: string, uniforms: Uniforms, extra: THREE.ShaderMaterialParameters = {}) {
  const m = new THREE.Mesh(quadGeometry, new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra }));
  m.frustumCulled = false;
  return m;
}
export const premultiplied: THREE.ShaderMaterialParameters = {
  transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
};
export const additive: THREE.ShaderMaterialParameters = {
  transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
};

/** Cadena HDR: escena, resplandor y curva fílmica. */
export class Engine {
  renderer: THREE.WebGLRenderer;
  scene: THREE.WebGLRenderTarget;
  width = 1; height = 1;
  /** Píxeles de render por píxel CSS; el texto usa siempre la densidad real de la pantalla. */ dpr = 1;
  bloom: UnrealBloomPass;
  private uniforms: Uniforms = { uScene: { value: null }, uRes: { value: new THREE.Vector2() }, uBino: { value: 0 }, uRed: { value: 0 }, uTime: { value: 0 }, uFlash: { value: 0 } };
  private final = new THREE.Scene();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
    this.renderer.autoClear = false;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.75, 1);
    this.uniforms.uScene.value = this.scene.texture;
    this.final.add(quad(FINAL_FRAG, this.uniforms));
  }
  resize(w: number, h: number) {
    this.dpr = Math.min(devicePixelRatio, state.lite ? 1 : 2);
    this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(w, h, false);
    this.width = Math.round(w * this.dpr); this.height = Math.round(h * this.dpr);
    this.scene.setSize(this.width, this.height); const b = state.lite ? 2 : 1; this.bloom.setSize(this.width / b, this.height / b);
    this.uniforms.uRes.value.set(this.width, this.height);
  }
  /** Equipos con tarjeta dedicada potente o chips Apple Pro/Max/Ultra van en alta; el resto, en ligera. */
  get powerful() {
    const gl = this.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    return /RTX|GTX 1[06]\d\d|Radeon RX|Radeon Pro|Arc\(?.*A[57]\d\d|Apple M\d+ (Pro|Max|Ultra)/i.test(name);
  }
  applyQuality() {
    const samples = state.lite ? 2 : 4; if (this.scene.samples !== samples) { this.scene.samples = samples; this.scene.dispose(); }
    this.renderer.shadowMap.needsUpdate = true;
  }
  present(now: number) {
    const u = this.uniforms, goal = state.binoculars && state.mode === 'sky' ? 1 : 0;
    u.uBino.value += (goal - u.uBino.value) * 0.14;
    u.uRed.value = state.red ? 1 : 0; u.uTime.value = now / 1000;
    this.bloom.render(this.renderer, this.scene, this.scene, 0, false);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.final, flatCamera);
  }
}
