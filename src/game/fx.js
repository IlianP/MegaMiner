// Effekte: Partikel, Trümmerwürfel, Ringe, Strahlen, schwebende Zahlen. Alles aus festen Vorräten.
import * as THREE from 'three';
import { chamferBox } from '../util.js';

const VS = `
attribute vec4 aColor;
attribute float aSize;
varying vec4 vColor;
uniform float uScale;
void main() {
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uScale / max(0.1, -mv.z);
}`;
const FS = `
varying vec4 vColor;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = dot(d, d) * 4.0;
  float a = smoothstep(1.0, 0.35, r) * vColor.a;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor.rgb, a);
}`;

class Points {
  constructor(scene, n, additive) {
    this.n = n; this.i = 0;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 4);
    this.size = new Float32Array(n);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.s0 = new Float32Array(n);
    this.grow = new Float32Array(n);
    this.a0 = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 600 } },
    });
    this.mesh = new THREE.Points(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 6 : 5;
    scene.add(this.mesh);
    this.geo = g;
  }

  emit(x, y, z, vx, vy, vz, life, size, r, g, b, a, grav, grow) {
    const i = this.i; this.i = (i + 1) % this.n;
    const p = i * 3, c = i * 4;
    this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z;
    this.vel[p] = vx; this.vel[p + 1] = vy; this.vel[p + 2] = vz;
    this.col[c] = r; this.col[c + 1] = g; this.col[c + 2] = b; this.col[c + 3] = a;
    this.life[i] = life; this.max[i] = life; this.grav[i] = grav; this.s0[i] = size; this.grow[i] = grow; this.a0[i] = a;
    this.size[i] = size;
  }

  update(dt) {
    const { n, pos, vel, life, max, col, size, grav, s0, grow, a0 } = this;
    for (let i = 0; i < n; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      const p = i * 3;
      if (life[i] <= 0) { col[i * 4 + 3] = 0; size[i] = 0; continue; }
      vel[p + 1] -= grav[i] * dt;
      pos[p] += vel[p] * dt; pos[p + 1] += vel[p + 1] * dt; pos[p + 2] += vel[p + 2] * dt;
      if (pos[p + 1] < 0.05 && grav[i] > 0) { pos[p + 1] = 0.05; vel[p + 1] *= -0.35; vel[p] *= 0.6; vel[p + 2] *= 0.6; }
      const t = life[i] / max[i];
      col[i * 4 + 3] = a0[i] * Math.min(1, t * 2.2);
      size[i] = s0[i] * (1 + grow[i] * (1 - t));
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
  }
}

export class Fx {
  constructor(game) {
    this.game = game;
    const scene = game.gfx.scene;
    this.dust = new Points(scene, 700, false);
    this.glow = new Points(scene, 900, true);
    this._c = new THREE.Color();
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._s = new THREE.Vector3();
    this._p = new THREE.Vector3();

    // Trümmerwürfel
    const N = 260;
    this.dn = N; this.di = 0;
    this.dpos = new Float32Array(N * 3); this.dvel = new Float32Array(N * 3);
    this.drot = new Float32Array(N * 3); this.dspin = new Float32Array(N * 3);
    this.dlife = new Float32Array(N); this.dsize = new Float32Array(N);
    this.debris = new THREE.InstancedMesh(chamferBox(1, 0.12), new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.1 }), N);
    this.debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.debris.frustumCulled = false;
    this.debris.castShadow = true;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) { this.debris.setMatrixAt(i, zero); this.debris.setColorAt(i, this._c.set(0xffffff)); }
    scene.add(this.debris);

    // Ringe (Druckwellen)
    this.rings = [];
    const rg = new THREE.RingGeometry(0.82, 1, 40);
    rg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.visible = false; m.renderOrder = 4;
      scene.add(m);
      this.rings.push({ m, t: 0, dur: 1, r0: 0, r1: 1 });
    }

    // Strahlen (Laser)
    this.beams = [];
    const bg = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.visible = false;
      scene.add(m);
      this.beams.push({ m, t: 0 });
    }

    // Schwebende Texte (DOM)
    this.layer = document.getElementById('fx-layer');
    this.texts = [];
    for (let i = 0; i < 26; i++) {
      const el = document.createElement('div');
      el.className = 'ftext';
      this.layer.appendChild(el);
      this.texts.push({ el, t: 0, dur: 1, x: 0, y: 0, z: 0, on: false });
    }
    this.ti = 0;
  }

  get k() { return this.game.gfx.particleScale; }

  // Staubwolke in Blockfarbe
  dustBurst(x, y, z, color, n = 6, power = 1) {
    const c = this._c.set(color);
    n = Math.max(1, Math.round(n * this.k));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = (0.6 + Math.random() * 1.6) * power;
      this.dust.emit(x + (Math.random() - 0.5) * 0.6, y + Math.random() * 0.5, z + (Math.random() - 0.5) * 0.6,
        Math.cos(a) * s, 0.6 + Math.random() * 1.4, Math.sin(a) * s,
        0.45 + Math.random() * 0.4, 70 + Math.random() * 80, c.r * 0.9 + 0.1, c.g * 0.9 + 0.1, c.b * 0.9 + 0.1, 0.5, 0.8, 1.6);
    }
  }

  sparks(x, y, z, color, n = 5, power = 1, dirx = 0, dirz = 0) {
    const c = this._c.set(color);
    n = Math.max(1, Math.round(n * this.k));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = (1.5 + Math.random() * 4) * power;
      this.glow.emit(x, y, z, Math.cos(a) * s + dirx * 3, 1.5 + Math.random() * 4 * power, Math.sin(a) * s + dirz * 3,
        0.25 + Math.random() * 0.35, 22 + Math.random() * 26, c.r, c.g, c.b, 1, 12, -0.5);
    }
  }

  // weiches Leuchten (Kauf, Schlüssel, Treffer)
  flare(x, y, z, color, size = 400, life = 0.35) {
    const c = this._c.set(color);
    this.glow.emit(x, y, z, 0, 0, 0, life, size, c.r, c.g, c.b, 0.8, 0, 0.8);
  }

  smoke(x, y, z, color = 0x888888, size = 120, up = 1.4) {
    const c = this._c.set(color);
    this.dust.emit(x + (Math.random() - 0.5) * 0.2, y, z + (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.4, up, (Math.random() - 0.5) * 0.4,
      0.9 + Math.random() * 0.6, size, c.r, c.g, c.b, 0.35, -0.2, 1.8);
  }

  ember(x, y, z, color, up = 2) {
    const c = this._c.set(color);
    this.glow.emit(x, y, z, (Math.random() - 0.5) * 0.8, up * (0.5 + Math.random()), (Math.random() - 0.5) * 0.8,
      0.6 + Math.random() * 0.8, 16 + Math.random() * 22, c.r, c.g, c.b, 0.9, -0.6, -0.6);
  }

  chunks(x, y, z, color, n = 3, power = 1, grav = 1) {
    n = Math.max(1, Math.round(n * (0.5 + 0.5 * this.k)));
    for (let k = 0; k < n; k++) {
      const i = this.di; this.di = (i + 1) % this.dn;
      const p = i * 3, a = Math.random() * Math.PI * 2, s = (1 + Math.random() * 3.5) * power;
      this.dpos[p] = x + (Math.random() - 0.5) * 0.5; this.dpos[p + 1] = y + Math.random() * 0.6; this.dpos[p + 2] = z + (Math.random() - 0.5) * 0.5;
      this.dvel[p] = Math.cos(a) * s; this.dvel[p + 1] = (3 + Math.random() * 4) * power; this.dvel[p + 2] = Math.sin(a) * s;
      this.dspin[p] = (Math.random() - 0.5) * 12; this.dspin[p + 1] = (Math.random() - 0.5) * 12; this.dspin[p + 2] = (Math.random() - 0.5) * 12;
      this.dlife[i] = 0.7 + Math.random() * 0.5;
      this.dsize[i] = (0.14 + Math.random() * 0.2) * (grav < 1 ? 1.1 : 1);
      this.debris.setColorAt(i, this._c.set(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.12));
    }
    this.debris.instanceColor.needsUpdate = true;
    this._grav = grav;
  }

  ring(x, z, color, r0, r1, dur = 0.45, y = 0.12) {
    let best = this.rings[0];
    for (const r of this.rings) { if (!r.m.visible) { best = r; break; } if (r.t > best.t) best = r; }
    best.t = 0; best.dur = dur; best.r0 = r0; best.r1 = r1;
    best.m.material.color.set(color);
    best.m.position.set(x, y, z);
    best.m.visible = true;
  }

  beam(x0, y0, z0, x1, y1, z1, color, w = 0.12) {
    let b = this.beams[0];
    for (const c of this.beams) if (!c.m.visible) { b = c; break; }
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, len = Math.hypot(dx, dy, dz);
    b.m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    b.m.scale.set(w, w, len);
    b.m.lookAt(x1, y1, z1);
    b.m.material.color.set(color); b.m.material.opacity = 1;
    b.m.visible = true; b.t = 0.14;
  }

  explosion(x, z, r, color = 0xffa030) {
    this.ring(x, z, color, 0.4, r * 1.25, 0.4);
    this.ring(x, z, 0xffffff, 0.2, r * 0.8, 0.25);
    this.flare(x, 1, z, color, 1400, 0.3);
    this.sparks(x, 0.8, z, color, 26, 2);
    for (let i = 0; i < 8 * this.k; i++) this.smoke(x + (Math.random() - 0.5) * r, 0.5, z + (Math.random() - 0.5) * r, 0x554433, 220, 2.2);
    this.game.gfx.addShake(0.55);
  }

  text(x, y, z, str, cls = '', dur = 0.9) {
    const o = this.texts[this.ti]; this.ti = (this.ti + 1) % this.texts.length;
    o.x = x; o.y = y; o.z = z; o.t = 0; o.dur = dur; o.on = true;
    o.el.textContent = str;
    o.el.className = 'ftext on ' + cls;
  }

  update(dt) {
    this.dust.update(dt);
    this.glow.update(dt);
    const sc = this.game.gfx.h * 0.9;
    this.dust.mat.uniforms.uScale.value = sc / 600 * 8;
    this.glow.mat.uniforms.uScale.value = sc / 600 * 8;

    // Trümmer
    const g = 22 * (this._grav ?? 1);
    let any = false;
    for (let i = 0; i < this.dn; i++) {
      if (this.dlife[i] <= 0) continue;
      any = true;
      this.dlife[i] -= dt;
      const p = i * 3;
      if (this.dlife[i] <= 0) { this._m.makeScale(0, 0, 0); this.debris.setMatrixAt(i, this._m); continue; }
      this.dvel[p + 1] -= g * dt;
      this.dpos[p] += this.dvel[p] * dt; this.dpos[p + 1] += this.dvel[p + 1] * dt; this.dpos[p + 2] += this.dvel[p + 2] * dt;
      const s = this.dsize[i] * Math.min(1, this.dlife[i] * 3);
      if (this.dpos[p + 1] < s * 0.5) { this.dpos[p + 1] = s * 0.5; this.dvel[p + 1] *= -0.4; this.dvel[p] *= 0.7; this.dvel[p + 2] *= 0.7; }
      this.drot[p] += this.dspin[p] * dt; this.drot[p + 1] += this.dspin[p + 1] * dt; this.drot[p + 2] += this.dspin[p + 2] * dt;
      this._q.setFromEuler(this._e.set(this.drot[p], this.drot[p + 1], this.drot[p + 2]));
      this._m.compose(this._p.set(this.dpos[p], this.dpos[p + 1], this.dpos[p + 2]), this._q, this._s.set(s, s, s));
      this.debris.setMatrixAt(i, this._m);
    }
    if (any || this._dirty) { this.debris.instanceMatrix.needsUpdate = true; this._dirty = any; }

    for (const r of this.rings) {
      if (!r.m.visible) continue;
      r.t += dt;
      const k = r.t / r.dur;
      if (k >= 1) { r.m.visible = false; continue; }
      const e = 1 - (1 - k) * (1 - k);
      const s = r.r0 + (r.r1 - r.r0) * e;
      r.m.scale.set(s, 1, s);
      r.m.material.opacity = (1 - k) * 0.9;
    }
    for (const b of this.beams) {
      if (!b.m.visible) continue;
      b.t -= dt;
      if (b.t <= 0) { b.m.visible = false; continue; }
      b.m.material.opacity = b.t / 0.14;
    }

    // Texte an die Bildschirmposition heften
    const gfx = this.game.gfx;
    for (const o of this.texts) {
      if (!o.on) continue;
      o.t += dt;
      if (o.t >= o.dur) { o.on = false; o.el.className = 'ftext'; continue; }
      const k = o.t / o.dur;
      const s = gfx.toScreen(o.x, o.y + k * 1.6, o.z);
      o.el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%) scale(${(1 + Math.sin(Math.min(1, k * 4) * Math.PI) * 0.35).toFixed(2)})`;
      o.el.style.opacity = k > 0.7 ? ((1 - k) / 0.3).toFixed(2) : '1';
    }
  }

  clear() {
    this.dust.life.fill(0); this.glow.life.fill(0);
    this.dust.col.fill(0); this.glow.col.fill(0);
    this.dlife.fill(0);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.dn; i++) this.debris.setMatrixAt(i, zero);
    this.debris.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) r.m.visible = false;
    for (const b of this.beams) b.m.visible = false;
    for (const o of this.texts) { o.on = false; o.el.className = 'ftext'; }
  }
}
