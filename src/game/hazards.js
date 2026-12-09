// Gefahren: angekündigte Einschlagzonen, Linien und Geschosse. Von Gegnern, Bossen und Ereignissen gemeinsam benutzt.
import * as THREE from 'three';
import { canvasTexture } from '../util.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
const _e = new THREE.Euler();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const NZ = 44, NL = 14, NS = 90;

export class Hazards {
  constructor(game) {
    this.game = game;
    const scene = game.gfx.scene;
    const ringTex = canvasTexture(128, 128, (c, w) => {
      c.clearRect(0, 0, w, w);
      c.fillStyle = 'rgba(255,255,255,0.28)'; c.beginPath(); c.arc(w / 2, w / 2, w / 2 - 2, 0, 7); c.fill();
      c.strokeStyle = 'rgba(255,255,255,1)'; c.lineWidth = 7; c.beginPath(); c.arc(w / 2, w / 2, w / 2 - 6, 0, 7); c.stroke();
    });
    const circ = new THREE.CircleGeometry(1, 36); circ.rotateX(-Math.PI / 2);
    const mk = (geo, mat, n, order) => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.frustumCulled = false; m.renderOrder = order;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < n; i++) { m.setMatrixAt(i, ZERO); m.setColorAt(i, _c.set(0xff3b30)); }
      scene.add(m);
      return m;
    };
    this.zOuter = mk(circ, new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, toneMapped: false }), NZ, 3);
    this.zInner = mk(circ, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }), NZ, 3);
    const quad = new THREE.PlaneGeometry(1, 1); quad.rotateX(-Math.PI / 2); quad.translate(0, 0, 0.5);
    const lineTex = canvasTexture(64, 64, (c, w) => {
      c.fillStyle = 'rgba(255,255,255,0.26)'; c.fillRect(0, 0, w, w);
      c.strokeStyle = 'rgba(255,255,255,1)'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, w - 6);
    });
    this.lOuter = mk(quad, new THREE.MeshBasicMaterial({ map: lineTex, transparent: true, depthWrite: false, toneMapped: false }), NL, 3);
    this.lInner = mk(quad, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }), NL, 3);
    this.sMesh = mk(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), NS, 0);
    this.zones = []; this.lines = []; this.shots = [];
    for (let i = 0; i < NZ; i++) this.zones.push({ on: false, i });
    for (let i = 0; i < NL; i++) this.lines.push({ on: false, i });
    for (let i = 0; i < NS; i++) this.shots.push({ on: false, i });
    this._tick = 0;
  }

  zone(x, z, r, delay, dmg, opts = {}) {
    const o = this.zones.find((q) => !q.on);
    if (!o) return null;
    Object.assign(o, { on: true, x, z, r, delay, t: 0, dmg, color: opts.color ?? 0xff3b30, linger: opts.linger ?? 0, lt: 0, onImpact: opts.onImpact, quiet: opts.quiet, hitEnemies: opts.hitEnemies, fx: opts.fx });
    this.zOuter.setColorAt(o.i, _c.set(o.color)); this.zInner.setColorAt(o.i, _c.set(o.color));
    this.zOuter.instanceColor.needsUpdate = true; this.zInner.instanceColor.needsUpdate = true;
    if (!opts.quiet) this.game.audio.play('telegraph', { vol: 0.6, pitch: 0.9 + Math.random() * 0.2 });
    return o;
  }

  line(x, z, angle, len, w, delay, dmg, opts = {}) {
    const o = this.lines.find((q) => !q.on);
    if (!o) return null;
    Object.assign(o, { on: true, x, z, angle, len, w, delay, t: 0, dmg, color: opts.color ?? 0xff3b30, onImpact: opts.onImpact });
    this.lOuter.setColorAt(o.i, _c.set(o.color)); this.lInner.setColorAt(o.i, _c.set(o.color));
    this.lOuter.instanceColor.needsUpdate = true; this.lInner.instanceColor.needsUpdate = true;
    if (!opts.quiet) this.game.audio.play('telegraph', { vol: 0.6, pitch: 0.75 });
    return o;
  }

  shot(x, z, vx, vz, dmg, opts = {}) {
    const o = this.shots.find((q) => !q.on);
    if (!o) return null;
    Object.assign(o, { on: true, x, z, y: opts.y ?? 0.9, vx, vz, dmg, r: opts.r ?? 0.3, life: opts.life ?? 4.5, color: opts.color ?? 0xff5a3a });
    this.sMesh.setColorAt(o.i, _c.set(o.color).multiplyScalar(1.6));
    this.sMesh.instanceColor.needsUpdate = true;
    return o;
  }

  update(dt, rig) {
    const g = this.game, fx = g.fx;
    for (const o of this.zones) {
      if (!o.on) continue;
      o.t += dt;
      const armed = o.t >= o.delay;
      if (!armed) {
        const k = o.t / o.delay;
        _m.compose(_p.set(o.x, 0.06, o.z), _q.identity(), _s.set(o.r, 1, o.r)); this.zOuter.setMatrixAt(o.i, _m);
        _m.compose(_p.set(o.x, 0.07, o.z), _q.identity(), _s.set(o.r * k, 1, o.r * k)); this.zInner.setMatrixAt(o.i, _m);
        continue;
      }
      if (o.lt === 0) {
        // Einschlag
        if (o.fx !== false) {
          fx.ring(o.x, o.z, o.color, o.r * 0.3, o.r * 1.15, 0.3);
          fx.dustBurst(o.x, 0.3, o.z, g.dustColor, 8, 1.6);
          fx.sparks(o.x, 0.5, o.z, o.color, 8, 1.2);
          g.gfx.addShake(Math.min(0.35, 0.08 * o.r));
          g.audio.play('impact', { vol: 0.8, pitch: 0.85 + Math.random() * 0.3 });
        }
        this._hitCircle(o, rig);
        if (o.onImpact) o.onImpact(o.x, o.z);
      }
      if (o.linger > 0) {
        o.lt += dt;
        const pulse = 1 + Math.sin(o.lt * 9) * 0.04;
        _m.compose(_p.set(o.x, 0.06, o.z), _q.identity(), _s.set(o.r, 1, o.r)); this.zOuter.setMatrixAt(o.i, _m);
        _m.compose(_p.set(o.x, 0.07, o.z), _q.identity(), _s.set(o.r * pulse, 1, o.r * pulse)); this.zInner.setMatrixAt(o.i, _m);
        if (Math.random() < dt * 12) fx.ember(o.x + (Math.random() - 0.5) * o.r * 1.4, 0.2, o.z + (Math.random() - 0.5) * o.r * 1.4, o.color, 2.5);
        o.tick = (o.tick || 0) - dt;
        if (o.tick <= 0) { o.tick = 0.45; this._hitCircle(o, rig); }
        if (o.lt >= o.linger) this._offZone(o);
      } else this._offZone(o);
    }
    for (const o of this.lines) {
      if (!o.on) continue;
      o.t += dt;
      const k = Math.min(1, o.t / o.delay);
      _q.setFromEuler(_e.set(0, o.angle, 0));
      _m.compose(_p.set(o.x, 0.06, o.z), _q, _s.set(o.w, 1, o.len)); this.lOuter.setMatrixAt(o.i, _m);
      _m.compose(_p.set(o.x, 0.07, o.z), _q, _s.set(o.w, 1, o.len * k)); this.lInner.setMatrixAt(o.i, _m);
      if (o.t >= o.delay) {
        // Abstand des Rovers zur Strecke
        const dx = Math.sin(o.angle), dz = Math.cos(o.angle);
        const px = rig.pos.x - o.x, pz = rig.pos.z - o.z;
        const along = px * dx + pz * dz, side = Math.abs(px * dz - pz * dx);
        if (along > -0.6 && along < o.len + 0.6 && side < o.w / 2 + 0.6) rig.hurt(o.dmg, rig.pos.x - dz * Math.sign(px * dz - pz * dx || 1), rig.pos.z + dx);
        for (let s = 0.5; s < o.len; s += 1.5) { fx.sparks(o.x + dx * s, 0.5, o.z + dz * s, o.color, 3, 1.2); if (s % 3 < 1.5) fx.dustBurst(o.x + dx * s, 0.3, o.z + dz * s, g.dustColor, 2, 1.3); }
        g.gfx.addShake(0.3);
        g.audio.play('impact', { vol: 0.9, pitch: 0.7 });
        if (o.onImpact) o.onImpact(o);
        o.on = false; this.lOuter.setMatrixAt(o.i, ZERO); this.lInner.setMatrixAt(o.i, ZERO);
      }
    }
    const drx = rig.pos.x + rig.fx * 1.5, drz = rig.pos.z + rig.fz * 1.5, dr = rig.drillR + 0.15;
    for (const o of this.shots) {
      if (!o.on) continue;
      o.life -= dt;
      o.x += o.vx * dt; o.z += o.vz * dt;
      let dead = o.life <= 0;
      if (!dead && !rig.dead) {
        const ddx = o.x - drx, ddz = o.z - drz;
        if (ddx * ddx + ddz * ddz < (dr + o.r) * (dr + o.r)) {
          // Der Bohrer zerschlägt Geschosse
          dead = true; fx.sparks(o.x, o.y, o.z, o.color, 6, 1); g.audio.play('shieldBlock', { vol: 0.35, pitch: 1.5 }); rig.addTurbo(2);
        } else {
          const bx = o.x - rig.pos.x, bz = o.z - rig.pos.z;
          if (bx * bx + bz * bz < (0.85 + o.r) * (0.85 + o.r)) { dead = true; rig.hurt(o.dmg, o.x - o.vx, o.z - o.vz); fx.sparks(o.x, o.y, o.z, o.color, 6, 1); }
        }
      }
      if (dead) { o.on = false; this.sMesh.setMatrixAt(o.i, ZERO); continue; }
      const s = o.r * (1 + Math.sin(o.life * 20) * 0.12);
      _m.compose(_p.set(o.x, o.y, o.z), _q.identity(), _s.set(s, s, s)); this.sMesh.setMatrixAt(o.i, _m);
      if (Math.random() < dt * 20) fx.ember(o.x, o.y, o.z, o.color, 0.4);
    }
    this.zOuter.instanceMatrix.needsUpdate = true; this.zInner.instanceMatrix.needsUpdate = true;
    this.lOuter.instanceMatrix.needsUpdate = true; this.lInner.instanceMatrix.needsUpdate = true;
    this.sMesh.instanceMatrix.needsUpdate = true;
  }

  _hitCircle(o, rig) {
    if (o.dmg > 0) {
      const dx = rig.pos.x - o.x, dz = rig.pos.z - o.z;
      if (dx * dx + dz * dz < (o.r + 0.55) * (o.r + 0.55)) rig.hurt(o.dmg, o.x, o.z);
    }
    if (o.hitEnemies) this.game.enemies.areaHit(o.x, o.z, o.r, o.hitEnemies);
  }

  _offZone(o) { o.on = false; o.lt = 0; this.zOuter.setMatrixAt(o.i, ZERO); this.zInner.setMatrixAt(o.i, ZERO); }

  // Fluchtrichtung, wenn der Punkt bald getroffen wird (für den Autopiloten). null = sicher
  threat(x, z) {
    let fx = 0, fz = 0, n = 0;
    for (const o of this.zones) {
      if (!o.on || o.dmg <= 0) continue;
      const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz);
      if (d < o.r + 1.6) { const k = (o.r + 1.6 - d) / (d + 0.01); fx += dx * k; fz += dz * k; n++; }
    }
    for (const o of this.lines) {
      if (!o.on) continue;
      const dx = Math.sin(o.angle), dz = Math.cos(o.angle);
      const px = x - o.x, pz = z - o.z, along = px * dx + pz * dz, side = px * dz - pz * dx;
      if (along > -1.5 && along < o.len + 1.5 && Math.abs(side) < o.w / 2 + 1.6) { const s = Math.sign(side) || 1; fx += dz * s * 2; fz += -dx * s * 2; n++; }
    }
    for (const o of this.shots) {
      if (!o.on) continue;
      const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz);
      if (d < 3.2) { const sp = Math.hypot(o.vx, o.vz) || 1; const side = Math.sign(dx * o.vz - dz * o.vx) || 1; fx += (o.vz / sp) * side; fz += (-o.vx / sp) * side; n++; }
    }
    return n ? { x: fx, z: fz } : null;
  }

  clear() {
    for (const o of this.zones) if (o.on) this._offZone(o);
    for (const o of this.lines) { o.on = false; this.lOuter.setMatrixAt(o.i, ZERO); this.lInner.setMatrixAt(o.i, ZERO); }
    for (const o of this.shots) { o.on = false; this.sMesh.setMatrixAt(o.i, ZERO); }
    this.zOuter.instanceMatrix.needsUpdate = true; this.zInner.instanceMatrix.needsUpdate = true;
    this.lOuter.instanceMatrix.needsUpdate = true; this.lInner.instanceMatrix.needsUpdate = true;
    this.sMesh.instanceMatrix.needsUpdate = true;
  }
}
