// Aufsammelbares: Erzwürfel und Münzen. Feste Vorräte, einfache Wurfphysik, Magnet zum Rover.
import * as THREE from 'three';
import { chamferBox } from '../util.js';

const FREE = 0, FLY = 1, REST = 2, PULL = 3;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

class Pool {
  constructor(scene, n, geo, mat, size) {
    this.n = n; this.size = size; this.next = 0; this.live = 0;
    this.x = new Float32Array(n); this.y = new Float32Array(n); this.z = new Float32Array(n);
    this.vx = new Float32Array(n); this.vy = new Float32Array(n); this.vz = new Float32Array(n);
    this.state = new Uint8Array(n); this.age = new Float32Array(n); this.pull = new Float32Array(n);
    this.value = new Float64Array(n); this.rot = new Float32Array(n); this.col = new Uint32Array(n);
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    for (let i = 0; i < n; i++) { this.mesh.setMatrixAt(i, ZERO); this.mesh.setColorAt(i, _c.set(0xffffff)); }
    scene.add(this.mesh);
  }

  alloc() {
    for (let k = 0; k < this.n; k++) {
      const i = (this.next + k) % this.n;
      if (this.state[i] === FREE) { this.next = (i + 1) % this.n; this.live++; return i; }
    }
    return -1;
  }

  free(i) { if (this.state[i] !== FREE) { this.state[i] = FREE; this.live--; this.mesh.setMatrixAt(i, ZERO); } }

  clear() {
    for (let i = 0; i < this.n; i++) { this.state[i] = FREE; this.mesh.setMatrixAt(i, ZERO); }
    this.live = 0; this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class Pickups {
  constructor(game) {
    this.game = game;
    const scene = game.gfx.scene;
    const oreMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.2, emissive: 0xffffff, emissiveIntensity: 0.0 });
    oreMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.35;');
    };
    this.ore = new Pool(scene, 520, chamferBox(1, 0.12), oreMat, 0.36);
    const cg = new THREE.CylinderGeometry(0.27, 0.27, 0.08, 14);
    const coinMat = new THREE.MeshStandardMaterial({ color: 0xffc928, roughness: 0.25, metalness: 0.9, emissive: 0xffa200, emissiveIntensity: 0.45 });
    this.coin = new Pool(scene, 320, cg, coinMat, 1);
    this.gravity = 22;
  }

  setGravity(low) { this.gravity = low ? 9 : 22; }

  spawnOre(x, y, z, color, value, power = 1) {
    const P = this.ore;
    let i = P.alloc();
    if (i < 0) {
      // Vorrat voll: den ältesten liegenden Würfel ersetzen
      let old = -1, oa = -1;
      for (let k = 0; k < P.n; k++) if (P.state[k] === REST && P.age[k] > oa) { oa = P.age[k]; old = k; }
      if (old < 0) return;
      P.free(old); i = P.alloc();
      if (i < 0) return;
    }
    const a = Math.random() * Math.PI * 2, s = (1.2 + Math.random() * 2.6) * power;
    P.x[i] = x + (Math.random() - 0.5) * 0.4; P.y[i] = y; P.z[i] = z + (Math.random() - 0.5) * 0.4;
    P.vx[i] = Math.cos(a) * s; P.vy[i] = 4.5 + Math.random() * 3.5; P.vz[i] = Math.sin(a) * s;
    P.state[i] = FLY; P.age[i] = 0; P.pull[i] = 0; P.value[i] = value; P.rot[i] = Math.random() * 6; P.col[i] = color;
    P.mesh.setColorAt(i, _c.set(color));
    P.mesh.instanceColor.needsUpdate = true;
  }

  // Gesamtwert auf n Münzen verteilen
  spawnCoins(x, y, z, total, n = 1, power = 1) {
    if (total <= 0) return;
    const P = this.coin;
    n = Math.max(1, Math.min(n, 24));
    const each = total / n;
    for (let k = 0; k < n; k++) {
      let i = P.alloc();
      if (i < 0) {
        // Vorrat voll: Wert auf eine liegende Münze aufschlagen
        for (let q = 0; q < P.n; q++) if (P.state[q] === REST) { P.value[q] += each; i = -2; break; }
        if (i === -1) this.game.addCoins(each, x, z, true);
        continue;
      }
      const a = Math.random() * Math.PI * 2, s = (0.8 + Math.random() * 2.4) * power;
      P.x[i] = x; P.y[i] = y; P.z[i] = z;
      P.vx[i] = Math.cos(a) * s; P.vy[i] = 5 + Math.random() * 3; P.vz[i] = Math.sin(a) * s;
      P.state[i] = FLY; P.age[i] = 0; P.pull[i] = 0; P.value[i] = each; P.rot[i] = Math.random() * 6;
    }
  }

  _step(P, dt, rig, radius, canTake, isCoin) {
    if (!P.live) { if (P.dirty) { P.mesh.instanceMatrix.needsUpdate = true; P.dirty = false; } return; }
    const world = this.game.world, g = this.gravity;
    const rx = rig.pos.x, rz = rig.pos.z, r2 = radius * radius;
    for (let i = 0; i < P.n; i++) {
      const st = P.state[i];
      if (st === FREE) continue;
      P.age[i] += dt;
      if (st === FLY) {
        P.vy[i] -= g * dt;
        P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt; P.z[i] += P.vz[i] * dt;
        const fl = P.size * 0.5 * (isCoin ? 0.3 : 1);
        if (P.y[i] <= fl) {
          P.y[i] = fl;
          if (Math.abs(P.vy[i]) < 2.2) { P.state[i] = REST; P.vx[i] = P.vz[i] = 0; }
          else { P.vy[i] *= -0.38; P.vx[i] *= 0.55; P.vz[i] *= 0.55; }
        }
        // nicht in Blöcke hinein liegen bleiben
        if (world && world.solidAt(P.x[i], P.z[i]) && P.y[i] < 1) { P.vx[i] *= -0.5; P.vz[i] *= -0.5; P.x[i] += P.vx[i] * dt * 2; P.z[i] += P.vz[i] * dt * 2; P.vy[i] = Math.max(P.vy[i], 3); }
      }
      const dx = rx - P.x[i], dz = rz - P.z[i], d2 = dx * dx + dz * dz;
      if (st !== PULL && P.age[i] > 0.28 && d2 < r2 && canTake(P.value[i])) {
        P.state[i] = PULL; P.pull[i] = 0;
        if (!isCoin) rig.reserved++;
      }
      if (P.state[i] === PULL) {
        P.pull[i] += dt;
        const d = Math.sqrt(d2) + 1e-4;
        const sp = 7 + P.pull[i] * 34;
        const stepLen = Math.min(d, sp * dt);
        P.x[i] += (dx / d) * stepLen; P.z[i] += (dz / d) * stepLen;
        P.y[i] += (1.0 - P.y[i]) * Math.min(1, dt * 8);
        if (d < 0.55 || P.pull[i] > 1.5) {
          if (isCoin) this.game.addCoins(P.value[i], P.x[i], P.z[i]);
          else { rig.reserved--; this.game.collectOre(P.value[i], P.col[i]); }
          P.free(i);
          continue;
        }
      } else if (st === REST && !isCoin && P.age[i] > 45) { P.free(i); continue; }
      P.rot[i] += dt * (P.state[i] === REST ? 1.2 : 9);
      const bob = P.state[i] === REST ? Math.sin(P.age[i] * 3 + i) * 0.05 + 0.06 : 0;
      const sc = P.size * (P.state[i] === PULL ? Math.max(0.45, 1 - P.pull[i] * 1.2) : Math.min(1, P.age[i] * 6 + 0.3));
      if (isCoin) _e.set(Math.PI / 2 + (P.state[i] === REST ? -1.1 : 0), P.rot[i], 0, 'YXZ'); else _e.set(P.rot[i] * 0.7, P.rot[i], 0);
      _m.compose(_p.set(P.x[i], P.y[i] + bob + (isCoin && P.state[i] === REST ? 0.22 : 0), P.z[i]), _q.setFromEuler(_e), _s.set(sc, sc, sc));
      P.mesh.setMatrixAt(i, _m);
    }
    P.mesh.instanceMatrix.needsUpdate = true; P.dirty = true;
  }

  update(dt, rig) {
    const mag = rig.magnetR * (this.game.buffs.magnet > 0 ? 2.2 : 1);
    this._step(this.ore, dt, rig, mag, (v) => !rig.dead && (rig.cargoCount + rig.reserved < rig.capacity || v > rig.minValue * 1.001), false);
    this._step(this.coin, dt, rig, mag + 1.2, () => !rig.dead, true);
  }

  // Liegt in der Nähe etwas Aufsammelbares? (für den Autopiloten)
  nearestCoin(x, z, maxD = 40) {
    const P = this.coin; let best = null, bd = maxD * maxD;
    for (let i = 0; i < P.n; i++) {
      if (P.state[i] !== REST) continue;
      const d = (P.x[i] - x) * (P.x[i] - x) + (P.z[i] - z) * (P.z[i] - z);
      if (d < bd) { bd = d; best = { x: P.x[i], z: P.z[i] }; }
    }
    return best;
  }

  coinValueOnGround() { const P = this.coin; let v = 0; for (let i = 0; i < P.n; i++) if (P.state[i] !== FREE) v += P.value[i]; return v; }

  clear() { this.ore.clear(); this.coin.clear(); if (this.game.rig) this.game.rig.reserved = 0; }
}
