// Gegner: drei Verhaltensweisen (Verfolger, Schütze, Stürmer), je Welt anders eingefärbt.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ENEMY, ZONE, LAYOUT, hpScale, dmgScale, valueScale, T } from '../config.js';
import { paint, place, clamp, angleDiff } from '../util.js';

const MAX = 22;

function buildGeo(type, skin) {
  const parts = [];
  const c = skin.color, eye = skin.eye, dark = new THREE.Color(c).multiplyScalar(0.45).getHex();
  if (type === 'chaser') {
    parts.push(paint(place(new THREE.SphereGeometry(0.5, 12, 9), 0, 0.42, 0, 0, 0, 0, 1, 0.72, 1.15), c));
    for (const s of [-1, 1]) {
      parts.push(paint(place(new THREE.SphereGeometry(0.13, 8, 6), s * 0.2, 0.6, 0.42), eye, 1));
      parts.push(paint(place(new THREE.SphereGeometry(0.06, 6, 5), s * 0.2, 0.61, 0.53), 0x111111));
      parts.push(paint(place(new THREE.ConeGeometry(0.1, 0.42, 6), s * 0.3, 0.3, 0.62, Math.PI / 2, 0, s * -0.5), dark));
      for (const k of [-0.25, 0.15]) parts.push(paint(place(new THREE.ConeGeometry(0.08, 0.4, 5), s * 0.52, 0.16, k, 0, 0, s * -2.3), dark));
    }
  } else if (type === 'shooter') {
    parts.push(paint(place(new THREE.CylinderGeometry(0.3, 0.46, 0.9, 10), 0, 0.55, 0), c));
    parts.push(paint(place(new THREE.SphereGeometry(0.34, 12, 9), 0, 1.05, 0), c));
    parts.push(paint(place(new THREE.SphereGeometry(0.19, 10, 8), 0, 1.08, 0.24), eye, 1));
    parts.push(paint(place(new THREE.SphereGeometry(0.09, 6, 5), 0, 1.08, 0.4), 0x111111));
    parts.push(paint(place(new THREE.CylinderGeometry(0.1, 0.14, 0.4, 8), 0, 0.72, 0.42, Math.PI / 2, 0, 0), dark));
    for (let a = 0; a < 5; a++) parts.push(paint(place(new THREE.ConeGeometry(0.09, 0.34, 5), Math.cos(a * 1.257) * 0.42, 0.16, Math.sin(a * 1.257) * 0.42, 0, 0, 0), dark));
  } else {
    parts.push(paint(place(new THREE.BoxGeometry(1, 0.8, 1.3), 0, 0.55, 0), c));
    parts.push(paint(place(new THREE.BoxGeometry(0.8, 0.55, 0.5), 0, 0.6, 0.78), dark));
    for (const s of [-1, 1]) {
      parts.push(paint(place(new THREE.ConeGeometry(0.14, 0.7, 7), s * 0.36, 0.86, 1.0, 1.15, 0, s * -0.25), 0xf4ecd8));
      parts.push(paint(place(new THREE.SphereGeometry(0.1, 8, 6), s * 0.24, 0.72, 1.04), eye, 1));
      for (const k of [-0.42, 0.42]) parts.push(paint(place(new THREE.CylinderGeometry(0.14, 0.14, 0.32, 7), s * 0.4, 0.14, k), dark));
    }
  }
  const g = mergeGeometries(parts);
  g.deleteAttribute('aEm');
  return g;
}

export class Enemies {
  constructor(game) {
    this.game = game;
    this.list = [];
    for (let i = 0; i < MAX; i++) {
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1, emissive: 0xffffff, emissiveIntensity: 0 });
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
      mesh.visible = false; mesh.castShadow = true;
      game.gfx.scene.add(mesh);
      this.list.push({ on: false, mesh, mat, x: 0, y: 0, z: 0, hit: null });
    }
    for (const e of this.list) e.hit = (d) => this._damage(e, d, e.x, e.z - 1);
    this.geos = {};
    this.spawnT = 3;
    this.kills = 0;
    this._hitSound = 0;
  }

  setWorld(cfg, index) {
    this.clear();
    for (const k in this.geos) this.geos[k].dispose();
    this.geos = {};
    this.cfg = cfg; this.windex = index;
    for (const s of cfg.enemies) this.geos[s.type] = buildGeo(s.type, s);
    this.skins = {};
    for (const s of cfg.enemies) this.skins[s.type] = s;
    this.guardsDone = new Set();
  }

  get alive() { let n = 0; for (const e of this.list) if (e.on) n++; return n; }
  get wild() { let n = 0; for (const e of this.list) if (e.on && !e.tag) n++; return n; }
  countTag(tag) { let n = 0; for (const e of this.list) if (e.on && e.tag === tag) n++; return n; }

  spawn(type, x, z, tag = null) {
    if (!this.geos[type]) type = this.cfg.enemies[0].type;
    const e = this.list.find((q) => !q.on);
    if (!e) return null;
    const B = ENEMY[type], diff = this.game.diff, w = this.windex;
    const ng = 1 + this.game.profile.ngPlus * 0.8;
    Object.assign(e, {
      on: true, type, tag, x, z, y: 0, vx: 0, vz: 0, heading: Math.random() * 6.28,
      hp: B.hp * hpScale(w) * diff.hp * ng, maxHp: B.hp * hpScale(w) * diff.hp * ng,
      dmg: B.dmg * dmgScale(w) * diff.dmg * ng, r: B.r, speed: B.speed * (0.9 + Math.random() * 0.2),
      state: 'idle', st: 0, cd: 0.5 + Math.random(), flash: 0, alerted: false, age: 0, dashX: 0, dashZ: 0, wander: Math.random() * 6.28,
    });
    e.mesh.geometry = this.geos[type];
    e.mesh.visible = true; e.mesh.scale.setScalar(0.01);
    e.mat.emissiveIntensity = 0;
    this.game.fx.dustBurst(x, 0.3, z, this.game.dustColor, 5, 1.2);
    return e;
  }

  // Bohrer trifft: Schaden an allen Gegnern im Kreis
  drillHit(x, z, r, dmg) {
    let any = false;
    for (const e of this.list) {
      if (!e.on) continue;
      const dx = e.x - x, dz = e.z - z;
      if (dx * dx + dz * dz > (r + e.r) * (r + e.r)) continue;
      any = true;
      this._damage(e, dmg, x, z, true);
    }
    return any;
  }

  areaHit(x, z, r, dmg) {
    for (const e of this.list) {
      if (!e.on) continue;
      const dx = e.x - x, dz = e.z - z;
      if (dx * dx + dz * dz < (r + e.r) * (r + e.r)) this._damage(e, dmg, x, z);
    }
  }

  _damage(e, dmg, fromX, fromZ, grind = false) {
    if (!e.on) return;
    const g = this.game;
    e.hp -= dmg; e.flash = 0.6;
    const dx = e.x - fromX, dz = e.z - fromZ, d = Math.hypot(dx, dz) || 1;
    const push = grind ? 0.09 : 3;
    e.vx += (dx / d) * push * (grind ? 60 * 0.016 : 1); e.vz += (dz / d) * push * (grind ? 60 * 0.016 : 1);
    if (e.state === 'windup') { e.state = 'stun'; e.st = 0.5; }
    this._hitSound -= 1;
    if (this._hitSound <= 0) { this._hitSound = grind ? 7 : 1; g.audio.play('enemyHit', { vol: 0.7 }); g.fx.sparks(e.x, e.y + 0.5, e.z, this.skins[e.type]?.color ?? 0xffffff, 3, 0.9); }
    if (e.hp <= 0) this._kill(e);
  }

  _kill(e) {
    const g = this.game, skin = this.skins[e.type] || { color: 0xffffff };
    e.on = false; e.mesh.visible = false;
    g.fx.chunks(e.x, e.y + 0.4, e.z, skin.color, 5, 1.1);
    g.fx.sparks(e.x, e.y + 0.5, e.z, skin.eye ?? 0xffffff, 10, 1.2);
    g.fx.ring(e.x, e.z, skin.color, 0.3, 2, 0.3);
    g.audio.play('enemyDie');
    const coins = ENEMY[e.type].coins * valueScale(this.windex);
    g.pickups.spawnCoins(e.x, 0.6, e.z, g.coinValue(coins), 3, 1);
    g.rig.addTurbo(6);
    this.kills++;
    g.onEnemyKilled(e);
  }

  nearest(x, z, maxD) {
    let best = null, bd = maxD * maxD;
    for (const e of this.list) {
      if (!e.on) continue;
      const d = (e.x - x) * (e.x - x) + (e.z - z) * (e.z - z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  update(dt, rig) {
    const g = this.game, world = g.world, hz = g.hazards;
    const rx = rig.pos.x, rz = rig.pos.z;
    const rigZone = world.zoneAt(rx, rz);
    const safe = rigZone === ZONE.BASE || rig.dead;

    // Nachschub in der Wildnis
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = 2.2 + Math.random() * 2.6;
      const budget = Math.round((rigZone === ZONE.A ? this.cfg.budget.a : rigZone === ZONE.B ? this.cfg.budget.b : 0) * g.diff.count);
      if (this.wild < budget && !g.calm) {
        for (let tries = 0; tries < 8; tries++) {
          const a = Math.random() * 6.283, d = 14 + Math.random() * 5;
          const x = rx + Math.cos(a) * d, z = rz + Math.sin(a) * d, zn = world.zoneAt(x, z);
          if (zn !== ZONE.A && zn !== ZONE.B) continue;
          if (world.floorAt(x, z) === 1) continue;
          const list = this.cfg.enemies;
          const pick = zn === ZONE.A && Math.random() < 0.7 ? list[0] : list[(Math.random() * list.length) | 0];
          this.spawn(pick.type, x, z);
          break;
        }
      }
    }
    // Wächter an den Schlüsselsteinen
    for (const k of world.keyCells) {
      if (this.guardsDone.has(k.n) || world.type[k.idx] !== T.KEY) continue;
      if ((k.x - rx) * (k.x - rx) + (k.z - rz) * (k.z - rz) < 90) {
        this.guardsDone.add(k.n);
        const n = Math.max(1, Math.round(2.4 * g.diff.count));
        for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; const s = this.cfg.enemies[i % this.cfg.enemies.length]; this.spawn(s.type, k.x + Math.cos(a) * 2.6, k.z + Math.sin(a) * 2.6, 'guard'); }
        g.audio.play('enemyAlert');
      }
    }

    for (const e of this.list) {
      if (!e.on) continue;
      e.age += dt; e.cd -= dt; e.st -= dt;
      const B = ENEMY[e.type];
      const dx = rx - e.x, dz = rz - e.z, d = Math.hypot(dx, dz) || 0.001;
      if (d > 46 && !e.tag) { e.on = false; e.mesh.visible = false; continue; }
      let mvx = 0, mvz = 0, face = e.heading;
      const aggro = !safe && (d < B.aggro || e.tag === 'wave' || e.tag === 'boss');
      if (aggro && !e.alerted) { e.alerted = true; if (Math.random() < 0.6) g.audio.play('enemyAlert', { vol: 0.6 }); }

      if (e.state === 'stun') { if (e.st <= 0) e.state = 'idle'; }
      else if (e.state === 'windup') {
        face = Math.atan2(e.dashX, e.dashZ);
        if (e.st <= 0) { e.state = 'dash'; e.st = B.dashLen / B.dash; g.audio.play('chargerDash'); }
      } else if (e.state === 'dash') {
        mvx = e.dashX * B.dash; mvz = e.dashZ * B.dash; face = Math.atan2(e.dashX, e.dashZ);
        // Stürmer brechen durch Blöcke
        world.damage(e.x + e.dashX * 0.6, e.z + e.dashZ * 0.6, 0.75, 1e12, 999, this._out || (this._out = {}));
        if (world.zoneAt(e.x + e.dashX, e.z + e.dashZ) === ZONE.OUT || world.zoneAt(e.x + e.dashX, e.z + e.dashZ) === ZONE.BASE) e.st = 0;
        if (Math.random() < dt * 30) g.fx.dustBurst(e.x, 0.2, e.z, g.dustColor, 1, 1);
        if (e.st <= 0) { e.state = 'stun'; e.st = 1.4; }
      } else if (aggro) {
        face = Math.atan2(dx, dz);
        if (e.type === 'chaser') {
          const weave = Math.sin(e.age * 3 + e.wander) * 0.5;
          mvx = (dx / d + (-dz / d) * weave) * e.speed; mvz = (dz / d + (dx / d) * weave) * e.speed;
        } else if (e.type === 'shooter') {
          const want = B.range * 0.8;
          const k = d > want + 1.5 ? 1 : d < want - 1.5 ? -1 : 0;
          const strafe = Math.sin(e.age * 0.9 + e.wander) > 0 ? 1 : -1;
          mvx = (dx / d * k + (-dz / d) * strafe * 0.6) * e.speed; mvz = (dz / d * k + (dx / d) * strafe * 0.6) * e.speed;
          if (e.cd <= 0 && d < B.range + 2) {
            e.cd = B.cooldown * (0.85 + Math.random() * 0.4);
            const sp = B.shotSpeed, lead = d / sp * 0.45;
            const tx = rx + rig.vel.x * lead - e.x, tz = rz + rig.vel.z * lead - e.z, td = Math.hypot(tx, tz) || 1;
            hz.shot(e.x + (tx / td) * 0.5, e.z + (tz / td) * 0.5, (tx / td) * sp, (tz / td) * sp, e.dmg, { color: this.skins.shooter?.color ?? 0xff5a3a, y: e.y + 0.75 });
            g.audio.play('enemyShoot', { vol: 0.7 });
            e.flash = 0.5;
          }
        } else {
          mvx = (dx / d) * e.speed; mvz = (dz / d) * e.speed;
          if (e.cd <= 0 && d < 9.5 && d > 2) {
            e.cd = 3.6 + Math.random();
            e.state = 'windup'; e.st = B.windup; e.dashX = dx / d; e.dashZ = dz / d;
            hz.line(e.x, e.z, Math.atan2(dx, dz), B.dashLen, 1.5, B.windup, 0, { quiet: true });
            g.audio.play('chargerWindup', { vol: 0.8 });
          }
        }
      } else {
        // Umherstreifen; Basis meiden
        e.wander += (Math.random() - 0.5) * dt * 2;
        mvx = Math.cos(e.wander) * e.speed * 0.3; mvz = Math.sin(e.wander) * e.speed * 0.3;
        face = Math.atan2(mvx, mvz);
        if (safe && d < 13) { mvx = -(dx / d) * e.speed; mvz = -(dz / d) * e.speed; }
      }
      // Basis ist Schutzzone
      const bd = Math.hypot(e.x, e.z);
      if (bd < LAYOUT.baseR + 1.5 && e.state !== 'dash') { mvx += (e.x / bd) * 4; mvz += (e.z / bd) * 4; }

      e.vx += (mvx - e.vx) * Math.min(1, dt * 7); e.vz += (mvz - e.vz) * Math.min(1, dt * 7);
      e.x += e.vx * dt; e.z += e.vz * dt;
      const zn = world.zoneAt(e.x, e.z);
      if (zn === ZONE.OUT || (zn === ZONE.WALL && world.solidAt(e.x, e.z))) { e.x -= e.vx * dt * 1.5; e.z -= e.vz * dt * 1.5; e.wander += Math.PI * 0.5; }

      // Berührung mit dem Rover
      if (!safe && d < e.r + 0.85) {
        const dashHit = e.state === 'dash';
        if (!(e.contact > 0)) {
          // Vorn sitzt der Bohrer: Treffer nur an Seite und Heck oder im Sturm
          const rel = Math.abs(angleDiff(rig.heading, Math.atan2(-dx, -dz)));
          if (dashHit || rel > 0.75) { if (rig.hurt(e.dmg, e.x, e.z)) e.contact = 0.9; }
        }
        // auseinanderschieben
        e.x -= (dx / d) * (e.r + 0.85 - d) * 0.6; e.z -= (dz / d) * (e.r + 0.85 - d) * 0.6;
        if (dashHit) { e.state = 'stun'; e.st = 1.2; }
      }
      if (e.contact > 0) e.contact -= dt;

      // Darstellung
      const ty = (e.type === 'shooter' ? 0.15 + Math.sin(e.age * 3) * 0.08 : 0) + world.heightAt(e.x, e.z) * 0.85;
      e.y += (ty - e.y) * Math.min(1, dt * 9);
      e.heading += angleDiff(e.heading, face) * Math.min(1, dt * 9);
      const grow = Math.min(1, e.age * 4);
      const hop = e.type === 'chaser' ? Math.abs(Math.sin(e.age * 9)) * 0.14 * (aggro ? 1 : 0.4) : 0;
      const sq = e.state === 'windup' ? 0.8 + Math.sin(e.age * 40) * 0.05 : e.state === 'stun' ? 0.85 : 1 + Math.sin(e.age * 7) * 0.04;
      e.mesh.position.set(e.x, e.y + hop, e.z);
      e.mesh.rotation.set(e.state === 'stun' ? 0.25 : 0, e.heading, e.state === 'stun' ? Math.sin(e.age * 12) * 0.15 : 0);
      e.mesh.scale.set(grow * (2 - sq) * 1.05, grow * sq * 1.05, grow * (2 - sq) * 1.05);
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt * 4);
      e.mat.emissiveIntensity = e.flash * 1.2 + (e.state === 'windup' ? 0.4 : 0);
    }
  }

  clear() {
    for (const e of this.list) { e.on = false; e.mesh.visible = false; }
    if (this.guardsDone) this.guardsDone.clear();
  }
}
