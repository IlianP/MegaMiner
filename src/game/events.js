// Ereignisse halten das Spiel in Bewegung: Goldrausch, Truhe, Gegnerwelle, Einsturz, Glücksdrohne.
// Dazu kommt je Welt eine wiederkehrende Gefahr (Einsturz, Geysir, Eiszapfen, Meteoriten).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TUNING, T, ZONE } from '../config.js';
import { chamferBox, paint, place, modelMaterial } from '../util.js';
import { t } from '../i18n.js';

const rand = (a, b) => a + Math.random() * (b - a);

export class Events {
  constructor(game) {
    this.game = game;
    const scene = game.gfx.scene;
    // Truhe
    const cp = [];
    cp.push(paint(place(chamferBox(1, 0.1), 0, 0.5, 0, 0, 0, 0, 1.5, 0.9, 1.1), 0x8a4b22));
    cp.push(paint(place(new THREE.CylinderGeometry(0.56, 0.56, 1.5, 12, 1, false, 0, Math.PI), 0, 0.92, 0, 0, 0, Math.PI / 2), 0xa55a28));
    for (const x of [-0.5, 0, 0.5]) cp.push(paint(place(new THREE.BoxGeometry(0.14, 1.52, 1.16), x, 0.75, 0), 0xffc533, 0.5));
    cp.push(paint(place(new THREE.BoxGeometry(0.3, 0.34, 0.12), 0, 0.82, 0.58), 0xfff0a8, 1));
    this.chestMat = modelMaterial({ glow: 1.4 });
    this.chest = new THREE.Mesh(mergeGeometries(cp), this.chestMat);
    this.chest.castShadow = true; this.chest.visible = false;
    scene.add(this.chest);
    // Glücksdrohne
    const dp = [];
    dp.push(paint(place(new THREE.SphereGeometry(0.42, 14, 10), 0, 0, 0), 0xf3efe6));
    dp.push(paint(place(new THREE.SphereGeometry(0.18, 10, 8), 0, 0.02, 0.34), 0x5df2ff, 1));
    dp.push(paint(place(new THREE.TorusGeometry(0.62, 0.07, 6, 18), 0, 0.12, 0, Math.PI / 2, 0, 0), 0xffc533, 0.8));
    dp.push(paint(place(new THREE.ConeGeometry(0.2, 0.4, 8), 0, -0.5, 0, Math.PI, 0, 0), 0xffa23a, 1));
    this.droneMat = modelMaterial({ glow: 2 });
    this.drone = new THREE.Mesh(mergeGeometries(dp), this.droneMat);
    this.drone.visible = false;
    scene.add(this.drone);
    this.log = [];
    this.reset();
  }

  reset() {
    this.timer = rand(28, 40);
    this.active = null;
    this.last = '';
    this.hazT = rand(8, 12);
    this.chest.visible = false; this.drone.visible = false;
    this.beacon = null;
  }

  _announce(key, cls = 'event') {
    this.game.hud.banner(t(key), cls);
    this.game.audio.play('eventStart');
  }

  _end(quiet) {
    const g = this.game, a = this.active;
    if (!a) return;
    if (a.type === 'gold') { for (const [idx, prev] of a.cells) if (g.world.type[idx] === T.GOLD) g.world.convert(idx, prev); }
    if (a.type === 'wave') { for (const e of g.enemies.list) if (e.on && e.tag === 'wave') e.tag = null; }
    if (this.beacon) { g.world.removeBeacon(this.beacon); this.beacon = null; }
    this.chest.visible = false; this.drone.visible = false;
    this.active = null;
    g.hud.eventTimer(null);
    if (!quiet) g.audio.play('eventEnd', { vol: 0.6 });
  }

  // Punkt in der Nähe des Rovers in einer erlaubten Zone finden
  _spot(rig, dMin, dMax, pred) {
    const w = this.game.world;
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * 6.283, d = rand(dMin, dMax);
      const x = rig.pos.x + Math.cos(a) * d, z = rig.pos.z + Math.sin(a) * d;
      const zn = w.zoneAt(x, z);
      if (zn !== ZONE.A && zn !== ZONE.B) continue;
      if (w.floorAt(x, z) === 1) continue;
      if (pred && !pred(x, z)) continue;
      return { x, z };
    }
    return null;
  }

  start(type) {
    const g = this.game, rig = g.rig, w = g.world, ores = g.worldCfg.ores;
    if (this.active) this._end(true);
    let ok = false;
    if (type === 'gold') {
      const s = this._spot(rig, 8, 14);
      const c = s ? w.nearest(s.x, s.z, (ty) => ty === T.A || ty === T.B || ty === T.C, 7) : -1;
      if (c >= 0) {
        const p = w.cellPos(c), cells = [];
        for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
          if (dx * dx + dz * dz > 8.5) continue;
          const idx = w.idxAt(p.x + dx, p.z + dz);
          if (idx < 0) continue;
          const ty = w.type[idx];
          if (ty === T.A || ty === T.B || ty === T.C) { cells.push([idx, ty]); w.convert(idx, T.GOLD); }
        }
        this.active = { type, t: 30, dur: 30, cells, x: p.x, z: p.z };
        this.beacon = w.addBeacon(p.x, p.z, 0xffd23a);
        this._announce('evGold'); ok = true;
      }
    } else if (type === 'chest') {
      const s = this._spot(rig, 8, 13);
      const c = s ? w.nearest(s.x, s.z, (ty, idx) => ty === T.EMPTY && (w.zone[idx] === ZONE.A || w.zone[idx] === ZONE.B) && w.floor[idx] !== 1, 6) : -1;
      if (c >= 0) {
        const p = w.cellPos(c);
        this.active = { type, t: 45, dur: 45, x: p.x, z: p.z, hp: ores[T.B].hp * 7, max: ores[T.B].hp * 7 };
        this.chest.position.set(p.x, 0, p.z); this.chest.visible = true; this.chest.scale.setScalar(0.01);
        this.beacon = w.addBeacon(p.x, p.z, 0xffa23a);
        g.fx.ring(p.x, p.z, 0xffc533, 0.3, 3, 0.5);
        this._announce('evChest'); ok = true;
      }
    } else if (type === 'wave') {
      const n = Math.max(2, Math.round((4 + g.worldIndex) * g.diff.count));
      let made = 0;
      for (let i = 0; i < n; i++) {
        const s = this._spot(rig, 9, 13);
        if (!s) continue;
        const list = g.worldCfg.enemies;
        if (g.enemies.spawn(list[i % list.length].type, s.x, s.z, 'wave')) made++;
      }
      if (made) { this.active = { type, t: 45, dur: 45, n: made }; this._announce('evWave', 'danger'); g.audio.play('enemyAlert'); ok = true; }
    } else if (type === 'fall') {
      const hz = g.worldCfg.hazard;
      this.active = { type, t: 6, dur: 6, left: 12, gap: 0 };
      this._announce(hz.meteor ? 'evMeteor' : hz.icicle ? 'evIcicle' : 'evCavein', 'danger'); ok = true;
    } else if (type === 'drone') {
      const a = Math.random() * 6.283;
      this.active = { type, t: 26, dur: 26, x: rig.pos.x + Math.cos(a) * 10, z: rig.pos.z + Math.sin(a) * 10, dir: Math.random() * 6.283, blip: 0 };
      this.drone.visible = true;
      this._announce('evDrone'); ok = true;
    }
    if (ok) { this.last = type; this.log.push({ type, at: g.time }); g.emit('event', type); }
    return ok;
  }

  // Fallendes Gestein an der Stelle (x, z); hinterlässt Erz
  _fall(x, z, r, delay, color) {
    const g = this.game, w = g.world;
    const zn = w.zoneAt(x, z);
    if (zn !== ZONE.A && zn !== ZONE.B) return;
    g.audio.play('meteor', { vol: 0.5, pitch: 0.8 + Math.random() * 0.5 });
    g.hazards.zone(x, z, r, delay, g.scaledDamage(16), {
      color, quiet: true,
      onImpact: (ix, iz) => {
        const zz = w.zoneAt(ix, iz);
        if (zz !== ZONE.A && zz !== ZONE.B) return;
        const roll = Math.random();
        const ty = roll < 0.12 ? T.GOLD : zz === ZONE.A ? (roll < 0.6 ? T.A : T.B) : (roll < 0.6 ? T.B : T.C);
        for (let k = 0; k < 3; k++) w.spawnBlock(ix + (Math.random() - 0.5) * r * 1.4, iz + (Math.random() - 0.5) * r * 1.4, ty);
        g.fx.chunks(ix, 1, iz, g.worldCfg.ores[ty].color, 4, 1.4);
      },
    });
  }

  drillHit(x, z, r, dmg) {
    const a = this.active;
    if (!a || a.type !== 'chest') return false;
    const dx = a.x - x, dz = a.z - z;
    if (dx * dx + dz * dz > (r + 0.8) * (r + 0.8)) return false;
    const g = this.game;
    a.hp -= dmg;
    this.chestMat.userData.flash.value = 0.3;
    if (Math.random() < 0.25) g.fx.sparks(a.x, 0.8, a.z, 0xffd23a, 3, 1);
    if (a.hp <= 0) {
      g.audio.play('chest');
      g.fx.explosion(a.x, a.z, 2.5, 0xffd23a);
      g.pickups.spawnCoins(a.x, 1, a.z, g.coinValue(g.worldCfg.ores[T.B].value * 45), 18, 2);
      g.rig.addTurbo(25);
      g.emit('chest');
      this._end();
    }
    return true;
  }

  update(dt, rig) {
    const g = this.game, w = g.world, hz = g.worldCfg.hazard;
    const zone = w.zoneAt(rig.pos.x, rig.pos.z);
    const inFight = g.boss.active;

    // Wiederkehrende Gefahr der Welt
    if (!rig.dead && (zone === ZONE.A || zone === ZONE.B) && !g.calm) {
      this.hazT -= dt;
      if (this.hazT <= 0) {
        const k = 1 / Math.sqrt(g.diff.count);
        const ahead = (d, s) => ({ x: rig.pos.x + rig.fx * d + (Math.random() - 0.5) * s, z: rig.pos.z + rig.fz * d + (Math.random() - 0.5) * s });
        if (hz.cavein) { this.hazT = hz.cavein * k * rand(0.8, 1.2); for (let i = 0; i < 3; i++) { const p = ahead(rand(1, 5), 6); this._fall(p.x, p.z, 1.35, 1.2 + i * 0.2, 0xff5a4a); } }
        else if (hz.geyser) {
          this.hazT = hz.geyser * k * rand(0.8, 1.2);
          for (let i = 0; i < 2; i++) {
            const p = ahead(rand(2, 6), 5);
            g.hazards.zone(p.x, p.z, 1.7, 1.25 + i * 0.3, g.scaledDamage(17), { color: 0xff7a1a, linger: 1.4, quiet: i > 0, onImpact: (x, z) => { g.audio.play('geyser', { vol: 0.8 }); for (let q = 0; q < 14; q++) g.fx.ember(x + (Math.random() - 0.5), 0.3, z + (Math.random() - 0.5), 0xffa23a, 9); } });
          }
        } else if (hz.icicle) { this.hazT = hz.icicle * k * rand(0.8, 1.2); for (let i = 0; i < 4; i++) { const p = ahead(rand(0, 5), 7); this._fall(p.x, p.z, 1.1, 1.05 + i * 0.18, 0x49b6ff); } }
        else if (hz.meteor) { this.hazT = hz.meteor * k * rand(0.8, 1.2); for (let i = 0; i < 2; i++) { const p = ahead(rand(1, 6), 7); this._fall(p.x, p.z, 1.8, 1.4 + i * 0.35, 0xff45ee); } }
        else this.hazT = 20;
      }
    }

    // Laufendes Ereignis
    const a = this.active;
    if (a) {
      a.t -= dt;
      g.hud.eventTimer(a.type, Math.max(0, a.t / a.dur));
      if (a.type === 'chest') {
        this.chest.scale.setScalar(Math.min(1.25, this.chest.scale.x + dt * 5) * (1 + Math.sin(g.time * 6) * 0.03));
        this.chest.rotation.y = Math.sin(g.time * 1.5) * 0.15;
        if (this.chestMat.userData.flash.value > 0) this.chestMat.userData.flash.value = Math.max(0, this.chestMat.userData.flash.value - dt * 3);
        if (Math.random() < dt * 5) g.fx.ember(a.x + (Math.random() - 0.5), 0.8, a.z + (Math.random() - 0.5), 0xffd23a, 2);
      } else if (a.type === 'gold') {
        if (Math.random() < dt * 10) { const c = a.cells[(Math.random() * a.cells.length) | 0]; if (c && w.type[c[0]] === T.GOLD) { const p = w.cellPos(c[0]); g.fx.ember(p.x, 1.4, p.z, 0xffe27a, 2.5); } }
        if (!a.cells.some((c) => w.type[c[0]] === T.GOLD)) a.t = 0;
      } else if (a.type === 'wave') {
        if (g.enemies.countTag('wave') === 0 && a.t < a.dur - 1) {
          g.hud.banner(t('evWaveDone'), 'good'); g.audio.play('questStep');
          g.pickups.spawnCoins(rig.pos.x + rig.fx * 2.5, 1, rig.pos.z + rig.fz * 2.5, g.coinValue(g.worldCfg.ores[T.B].value * 30), 14, 1.6);
          this._end(true);
        }
      } else if (a.type === 'fall') {
        a.gap -= dt;
        if (a.gap <= 0 && a.left > 0) {
          a.gap = 0.36; a.left--;
          const ang = Math.random() * 6.283, d = Math.sqrt(Math.random()) * 7.5;
          const col = hz.meteor ? 0xff45ee : hz.icicle ? 0x49b6ff : 0xff5a4a;
          this._fall(rig.pos.x + rig.vel.x * 0.6 + Math.cos(ang) * d, rig.pos.z + rig.vel.z * 0.6 + Math.sin(ang) * d, hz.meteor ? 1.7 : 1.35, 1.15, col);
        }
      } else if (a.type === 'drone') {
        const dx = a.x - rig.pos.x, dz = a.z - rig.pos.z, d = Math.hypot(dx, dz) || 1;
        a.dir += (Math.random() - 0.5) * dt * 3;
        let vx = Math.cos(a.dir), vz = Math.sin(a.dir);
        if (d < 5) { vx += (dx / d) * 1.4; vz += (dz / d) * 1.4; }      // weicht aus, ist aber langsamer als der Rover
        if (d > 14) { vx -= (dx / d) * 2; vz -= (dz / d) * 2; }
        const ro = Math.hypot(a.x, a.z); if (ro > 37) { vx -= a.x / ro * 3; vz -= a.z / ro * 3; }
        const vm = Math.hypot(vx, vz) || 1, sp = rig.maxSpeed * 0.62;
        a.x += (vx / vm) * sp * dt; a.z += (vz / vm) * sp * dt;
        this.drone.position.set(a.x, 2.1 + Math.sin(g.time * 4) * 0.25, a.z);
        this.drone.rotation.y += dt * 4;
        if (Math.random() < dt * 14) g.fx.ember(a.x, 1.9, a.z, 0xffe27a, 0.5);
        a.blip -= dt; if (a.blip <= 0) { a.blip = 2.2; g.audio.play('drone', { vol: 0.5 }); }
        if (d < 1.7 && !rig.dead) {
          const kinds = ['coins', 'magnet', 'turbo'], k = kinds[(Math.random() * 3) | 0];
          g.buffs[k] = 20;
          g.audio.play('buff');
          g.hud.banner(t(k === 'coins' ? 'buffCoins' : k === 'magnet' ? 'buffMagnet' : 'buffTurbo'), 'good');
          g.fx.explosion(a.x, a.z, 2, 0xffe27a);
          g.emit('buff', k);
          this._end(true);
        }
      }
      if (this.active && a.t <= 0) this._end();
    }

    // Nächstes Ereignis
    if (!rig.dead && !g.calm) this.timer -= dt;
    if (this.timer <= 0) {
      if (inFight || this.active || zone === ZONE.ARENA) { this.timer = 4; return; }
      const pool = ['gold', 'chest', 'wave', 'fall', 'drone'].filter((x) => x !== this.last);
      if (zone === ZONE.BASE) { const i = pool.indexOf('fall'); if (i >= 0) pool.splice(i, 1); }
      let started = false;
      for (let i = 0; i < 4 && !started; i++) { const pick = pool.splice((Math.random() * pool.length) | 0, 1)[0]; if (pick) started = this.start(pick); }
      this.timer = started ? rand(TUNING.eventMin, TUNING.eventMax) : 6;
    }
  }
}
