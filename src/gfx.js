// Renderer, Kamera, Licht und Qualitätsstufen.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// Begrenzt sehr helle Flächen vor dem Leuchteffekt, damit vom Scheinwerfer angestrahlte Blöcke nicht alles überstrahlen.
const ClampShader = {
  uniforms: { tDiffuse: { value: null }, uMax: { value: 1.7 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; uniform float uMax; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(m > uMax ? c.rgb * (uMax / m) : c.rgb, c.a); }',
};
import { clamp, lerp } from './util.js';

const QUALITY = {
  low: { dpr: 1, shadow: 0, bloom: false, particles: 0.5 },
  med: { dpr: 1.5, shadow: 1024, bloom: false, particles: 0.8 },
  high: { dpr: 2, shadow: 2048, bloom: true, particles: 1 },
};
const ORDER = ['low', 'med', 'high'];

export class Gfx {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;   // wir zählen je Bild, auch über mehrere Durchgänge
    this.stats = { calls: 0, triangles: 0 };

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.5, 220);
    this.camPos = new THREE.Vector3(0, 13, 12);
    this.camTarget = new THREE.Vector3();
    this.zoom = 1;          // vom Format abhängig
    this.userZoom = 1;      // Mausrad
    this.dynZoom = 1;       // Turbo, Boss
    this.shake = 0;

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = -20; sc.right = 20; sc.top = 20; sc.bottom = -20; sc.near = 1; sc.far = 60;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target);

    // Scheinwerfer für dunkle Welten und ein Akzentlicht am Rover
    this.spot = new THREE.SpotLight(0xfff2d0, 0, 26, 0.62, 0.55, 1.1);
    this.spot.castShadow = false;
    this.scene.add(this.spot, this.spot.target);
    this.glow = new THREE.PointLight(0xffb060, 0, 14, 1.6);
    this.scene.add(this.glow);

    this.fog = new THREE.Fog(0x000000, 30, 70);
    this.scene.fog = this.fog;

    this.quality = 'high';
    this.autoQuality = true;
    this.onAutoLower = null;
    this._fps = 60;
    this._lowT = 0;
    this._warm = 0;
    this._composer = null;
    this._v = new THREE.Vector3();
    this.particleScale = 1;
    this.resize();
  }

  static defaultQuality() {
    const coarse = matchMedia('(pointer: coarse)').matches;
    const small = Math.min(screen.width, screen.height) < 820;
    return coarse || small ? 'med' : 'high';
  }

  setQuality(q, auto = false) {
    if (q === 'auto') { this.autoQuality = true; q = Gfx.defaultQuality(); } else if (!auto) this.autoQuality = false;
    this.quality = q;
    const Q = QUALITY[q];
    this.particleScale = Q.particles;
    this.renderer.shadowMap.enabled = Q.shadow > 0;
    this.sun.castShadow = Q.shadow > 0;
    if (Q.shadow > 0 && this.sun.shadow.mapSize.x !== Q.shadow) {
      this.sun.shadow.mapSize.set(Q.shadow, Q.shadow);
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    }
    this.scene.traverse((o) => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) m.needsUpdate = true; } });
    this._lowT = 0; this._warm = 0;
    this.resize();
  }

  _ensureComposer(w, h, dpr) {
    if (!QUALITY[this.quality].bloom) { if (this._composer) { this._composer.dispose(); this._composer = null; } return; }
    if (!this._composer) {
      const rt = new THREE.WebGLRenderTarget(w * dpr, h * dpr, { type: THREE.HalfFloatType, samples: 4 });
      const c = new EffectComposer(this.renderer, rt);
      c.addPass(new RenderPass(this.scene, this.camera));
      c.addPass(new ShaderPass(ClampShader));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.16, 0.5, 1.15);
      c.addPass(this.bloom);
      c.addPass(new OutputPass());
      this._composer = c;
    }
    this._composer.setPixelRatio(dpr);
    this._composer.setSize(w, h);
  }

  resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, QUALITY[this.quality].dpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Hochformat: Kamera weiter weg, damit links und rechts genug Welt zu sehen ist.
    this.zoom = clamp(Math.pow(1.25 / this.camera.aspect, 0.75), 1, 2.0);
    this.camera.updateProjectionMatrix();
    this._ensureComposer(w, h, dpr);
    this.w = w; this.h = h;
  }

  applyWorld(W) {
    const p = W.pal;
    this.scene.background = new THREE.Color(p.bg);
    this.fog.color.set(p.fog);
    this.hemi.color.set(p.hemiSky); this.hemi.groundColor.set(p.hemiGround); this.hemi.intensity = p.hemi;
    this.sun.color.set(p.sun); this.sun.intensity = p.sunI;
    this.spot.intensity = W.dark > 0 ? 170 * W.dark : 0;
    this.glow.color.set(p.accent);
    this.baseGlow = W.dark > 0 ? 6 * W.dark : 0;
    this.glow.intensity = this.baseGlow;
    if (this.bloom) this.bloom.strength = W.dark > 0 ? 0.2 : 0.14;
    this.worldDark = W.dark;
  }

  // target: Vector3 des Rovers, heading: Fahrtrichtung, vel: Geschwindigkeit
  updateCamera(target, heading, vel, dt, snap = false) {
    const z = this.zoom * this.userZoom * this.dynZoom;
    const k = snap ? 1 : 1 - Math.exp(-dt * 5.5);
    const tx = target.x + vel.x * 0.22, tz = target.z + vel.z * 0.22 - 1.4 * z;
    this.camTarget.x = lerp(this.camTarget.x, tx, k);
    this.camTarget.z = lerp(this.camTarget.z, tz, k);
    this.camTarget.y = 0.4;
    let sx = 0, sy = 0;
    if (this.shake > 0.001) {
      sx = (Math.random() - 0.5) * this.shake; sy = (Math.random() - 0.5) * this.shake;
      this.shake *= Math.exp(-dt * 9);
    } else this.shake = 0;
    this.camPos.set(this.camTarget.x + sx, 16 * z, this.camTarget.z + 11.4 * z + sy);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget.x + sx, 0.4, this.camTarget.z + sy);

    this.fog.near = 24 * z + 8; this.fog.far = 48 * z + 28;

    // Schattenlicht wandert mit
    this.sun.position.set(target.x - 9, 22, target.z + 7);
    this.sun.target.position.set(target.x, 0, target.z);
    const r = 14 * z + 2, c = this.sun.shadow.camera;
    if (c.right !== r) { c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.updateProjectionMatrix(); }

    if (this.spot.intensity > 0) {
      const fx = Math.sin(heading), fz = Math.cos(heading);
      this.spot.position.set(target.x - fx * 0.5, 4.6, target.z - fz * 0.5);
      this.spot.target.position.set(target.x + fx * 8, 0, target.z + fz * 8);
    }
    this.glow.position.set(target.x, 2.2, target.z);
  }

  addShake(a) { this.shake = Math.min(1.1, this.shake + a); }

  toScreen(x, y, z) {
    const v = this._v.set(x, y, z).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, behind: v.z > 1 };
  }

  render(dt, playing) {
    const info = this.renderer.info;
    info.reset();
    if (this._composer) this._composer.render(dt); else this.renderer.render(this.scene, this.camera);
    this.stats.calls = info.render.calls; this.stats.triangles = info.render.triangles;
    // Automatik: Bildrate beobachten und bei Bedarf eine Stufe senken
    if (playing && dt > 0) {
      this._fps = lerp(this._fps, 1 / dt, 0.05);
      this._warm += dt;
      if (this.autoQuality && this._warm > 4) {
        if (this._fps < 40) this._lowT += dt; else this._lowT = Math.max(0, this._lowT - dt * 2);
        if (this._lowT > 3) {
          const i = ORDER.indexOf(this.quality);
          if (i > 0) { this.setQuality(ORDER[i - 1], true); if (this.onAutoLower) this.onAutoLower(this.quality); }
          this._lowT = 0;
        }
      }
    }
  }

  get fps() { return this._fps; }
  get info() { return this.stats; }
}
