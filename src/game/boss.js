// Bosse: ein gemeinsames Gerüst, fünf Erscheinungen, Angriffsmuster aus der Konfiguration.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAYOUT, ZONE, hpScale, valueScale, T } from '../config.js';
import { chamferBox, paint, place, modelMaterial, clamp } from '../util.js';
import { t, L } from '../i18n.js';

function buildBossGeo(b) {
  const p = [], c = b.color, gl = b.glow, dark = new THREE.Color(c).multiplyScalar(0.55).getHex();
  if (b.id === 'warden') {
    p.push(paint(place(chamferBox(1, 0.1), 0, 1.1, 0, 0, 0.2, 0, 3.6, 2.2, 3.4), c));
    p.push(paint(place(chamferBox(1, 0.1), 0, 2.9, 0, 0, -0.15, 0, 2.7, 1.6, 2.6), dark));
    p.push(paint(place(chamferBox(1, 0.12), 0, 4.2, 0, 0, 0.3, 0, 1.7, 1.2, 1.7), c));
    for (const s of [-1, 1]) {
      p.push(paint(place(new THREE.BoxGeometry(0.5, 0.26, 0.2), s * 0.6, 3.1, 1.32), gl, 1));
      p.push(paint(place(chamferBox(1, 0.1), s * 2.3, 1.6, 0, 0, 0, s * 0.2, 1.1, 2.4, 1.3), dark));
    }
    p.push(paint(place(new THREE.BoxGeometry(1.4, 0.2, 0.2), 0, 2.45, 1.32), gl, 1));
  } else if (b.id === 'queen') {
    p.push(paint(place(new THREE.OctahedronGeometry(1.9, 0), 0, 2.6, 0, 0, 0.4, 0, 1, 1.6, 1), c, 0.25));
    p.push(paint(place(new THREE.OctahedronGeometry(1.0, 0), 0, 2.7, 0, 0, 0.9, 0, 1, 1.5, 1), gl, 1));
    for (let a = 0; a < 6; a++) {
      const ang = a * 1.047, r = 2.1;
      p.push(paint(place(new THREE.OctahedronGeometry(0.75, 0), Math.cos(ang) * r, 0.9, Math.sin(ang) * r, Math.sin(ang) * 0.5, a, -Math.cos(ang) * 0.5, 1, 2.1, 1), a % 2 ? c : dark, a % 2 ? 0.4 : 0.1));
    }
    p.push(paint(place(new THREE.CylinderGeometry(2.3, 2.8, 0.7, 9), 0, 0.35, 0), dark));
  } else if (b.id === 'wyrm') {
    p.push(paint(place(new THREE.SphereGeometry(1.5, 14, 10), 0, 3.3, 0.5, 0, 0, 0, 1, 0.95, 1.2), c));
    p.push(paint(place(new THREE.CylinderGeometry(1.25, 1.6, 2.6, 12), 0, 1.4, 0), c));
    for (let k = 0; k < 4; k++) p.push(paint(place(new THREE.TorusGeometry(1.45 - k * 0.04, 0.16, 6, 14), 0, 0.5 + k * 0.62, 0, Math.PI / 2, 0, 0), gl, 1));
    for (const s of [-1, 1]) {
      p.push(paint(place(new THREE.SphereGeometry(0.26, 8, 6), s * 0.6, 3.75, 1.75), 0xfff3a0, 1));
      p.push(paint(place(new THREE.ConeGeometry(0.22, 0.9, 6), s * 0.55, 2.85, 2.0, 2.2, 0, 0), 0xfff1d6));
      p.push(paint(place(new THREE.ConeGeometry(0.3, 1.2, 6), s * 0.9, 4.5, 0.1, -0.5, 0, s * -0.4), dark));
    }
  } else if (b.id === 'titan') {
    p.push(paint(place(chamferBox(1, 0.12), 0, 1.9, 0, 0, 0, 0, 3.3, 2.7, 2.5), c));
    p.push(paint(place(chamferBox(1, 0.12), 0, 3.9, 0.15, 0, 0, 0, 1.6, 1.3, 1.5), 0xeaf8ff));
    p.push(paint(place(new THREE.OctahedronGeometry(0.75, 0), 0, 2.1, 1.25), gl, 1));
    for (const s of [-1, 1]) {
      p.push(paint(place(chamferBox(1, 0.12), s * 2.3, 2.2, 0, 0, 0, s * 0.25, 1.2, 2.6, 1.4), dark));
      p.push(paint(place(new THREE.ConeGeometry(0.4, 1.5, 6), s * 1.5, 3.9, 0, 0, 0, s * -0.5), 0xeaf8ff));
      p.push(paint(place(new THREE.BoxGeometry(0.36, 0.2, 0.2), s * 0.38, 4.0, 0.92), gl, 1));
      p.push(paint(place(chamferBox(1, 0.1), s * 0.9, 0.4, 0, 0, 0, 0, 1.2, 0.9, 1.6), dark));
    }
  } else {
    p.push(paint(place(new THREE.IcosahedronGeometry(1.9, 1), 0, 2.8, 0), c));
    p.push(paint(place(new THREE.IcosahedronGeometry(1.15, 1), 0, 2.8, 0, 0, 0, 0, 1.7, 0.5, 1.7), gl, 1));
    p.push(paint(place(new THREE.TorusGeometry(2.7, 0.22, 8, 28), 0, 2.8, 0, Math.PI / 2, 0, 0), dark));
    p.push(paint(place(new THREE.TorusGeometry(2.7, 0.1, 6, 28), 0, 2.8, 0, Math.PI / 2, 0, 0, 1.06), gl, 1));
    p.push(paint(place(new THREE.CylinderGeometry(1.2, 2.2, 1.0, 10), 0, 0.5, 0), dark));
    for (let a = 0; a < 4; a++) p.push(paint(place(chamferBox(1, 0.1), Math.cos(a * 1.571 + 0.78) * 2.2, 1.5, Math.sin(a * 1.571 + 0.78) * 2.2, 0, -a * 1.571, 0, 0.7, 2.2, 0.7), c));
  }
  return mergeGeometries(p);
}

export class Boss {
  constructor(game) {
    this.game = game;
    this.state = 'none';
    this.mat = modelMaterial({ roughness: 0.5, metalness: 0.2, glow: 1.8 });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
    this.mesh.castShadow = true; this.mesh.visible = false;
    game.gfx.scene.add(this.mesh);
    this.pylons = [];
    const pg = mergeGeometries([paint(place(new THREE.CylinderGeometry(0.5, 0.75, 2.2, 8), 0, 1.1, 0), 0x3a4466), paint(place(new THREE.OctahedronGeometry(0.55, 0), 0, 2.8, 0), 0x7dff3a, 1)]);
    for (let i = 0; i < 3; i++) {
      const mat = modelMaterial({ glow: 2 });
      const m = new THREE.Mesh(pg, mat);
      m.visible = false; m.castShadow = true;
      game.gfx.scene.add(m);
      this.pylons.push({ m, mat, on: false, hp: 0, x: 0, z: 0 });
    }
    this.x = 0; this.z = 0; this.y = 0; this.hp = 0; this.maxHp = 1; this.r = 2.5;
    this.running = [];
    this._hitSound = 0;
    this.target = { x: 0, y: 2, z: 0, hit: (d) => this._damage(d) };
  }

  setWorld(cfg, index, defeated) {
    this.cfg = cfg.boss; this.windex = index;
    if (this.mesh.geometry) this.mesh.geometry.dispose();
    this.mesh.geometry = buildBossGeo(this.cfg);
    const A = LAYOUT.arena;
    this.x = A.x; this.z = A.z; this.y = 0; this.r = this.cfg.r;
    this.home = { x: A.x, z: A.z };
    const ng = 1 + this.game.profile.ngPlus * 0.8;
    this.maxHp = this.cfg.hp * hpScale(index) * this.game.diff.hp * ng;
    this.hp = this.maxHp;
    this.state = defeated ? 'dead' : 'sleep';
    this.mesh.visible = !defeated;
    this.mesh.position.set(this.x, 0, this.z); this.mesh.rotation.set(0, 0, 0); this.mesh.scale.setScalar(1);
    this.phase = 0; this.pi = 0; this.timer = 2; this.running.length = 0; this.hidden = false; this.sink = 0;
    for (const p of this.pylons) { p.on = false; p.m.visible = false; }
  }

  get active() { return this.state === 'fight'; }
  get solid() { return (this.state === 'fight' || this.state === 'sleep') && !this.hidden; }

  start() {
    if (this.state !== 'sleep') return;
    const g = this.game;
    this.state = 'fight'; this.timer = 2.2; this.pi = 0;
    g.audio.play('bossRoar');
    g.audio.setIntensity(2);
    g.gfx.addShake(0.8);
    g.hud.banner(t('bossAppears', L(this.cfg.name)), 'boss');
    g.hud.bossBar(true, L(this.cfg.name), 1);
    g.fx.ring(this.x, this.z, this.cfg.glow, 1, 10, 0.8);
    if (this.cfg.pylons) this._raisePylons();
    g.emit('bossStart');
  }

  // Nach einer Zerstörung des Rovers: Boss schläft wieder und heilt je nach Schwierigkeit
  retreat(heal) {
    if (this.state !== 'fight') return;
    this.state = 'sleep';
    this.hp = Math.min(this.maxHp, this.hp + this.maxHp * heal);
    this.running.length = 0; this.hidden = false; this.sink = 0;
    this.x = this.home.x; this.z = this.home.z;
    this.game.hud.bossBar(false);
    this.game.audio.setIntensity(0);
  }

  _raisePylons() {
    const A = LAYOUT.arena, g = this.game;
    this.pylons.forEach((p, i) => {
      const a = i * 2.094 + this.phase * 0.7 + 0.5;
      p.x = A.x + Math.cos(a) * 7.2; p.z = A.z + Math.sin(a) * 7.2;
      p.hp = this.maxHp * 0.06; p.on = true; p.m.visible = true; p.m.position.set(p.x, 0, p.z);
      g.fx.ring(p.x, p.z, this.cfg.glow, 0.3, 2.4, 0.4);
    });
  }

  get shielded() { return this.pylons.some((p) => p.on); }

  drillHit(x, z, r, dmg) {
    let any = false;
    const g = this.game;
    for (const p of this.pylons) {
      if (!p.on) continue;
      const dx = p.x - x, dz = p.z - z;
      if (dx * dx + dz * dz > (r + 0.8) * (r + 0.8)) continue;
      any = true;
      p.hp -= dmg; p.mat.userData.flash.value = 0.5;
      if (Math.random() < 0.3) g.fx.sparks(p.x, 1.5, p.z, this.cfg.glow, 3, 1);
      if (p.hp <= 0) {
        p.on = false; p.m.visible = false;
        g.fx.explosion(p.x, p.z, 2.5, this.cfg.glow); g.audio.play('explosion', { vol: 0.7, pitch: 1.3 });
        if (!this.shielded) { g.audio.play('shieldBlock'); g.hud.toast(t('shieldDown'), 'good'); }
      }
    }
    if (!this.solid || this.state === 'dead') return any;
    const dx = this.x - x, dz = this.z - z;
    if (dx * dx + dz * dz > (r + this.r) * (r + this.r)) return any;
    if (this.state === 'sleep') { this.start(); return true; }
    this._damage(dmg, x, z);
    return true;
  }

  laserTarget(x, z, maxD) {
    if (this.state !== 'fight' || this.hidden) return null;
    const d = Math.hypot(this.x - x, this.z - z);
    if (d > maxD + this.r) return null;
    this.target.x = this.x; this.target.z = this.z;
    return this.target;
  }

  _damage(dmg, x, z) {
    const g = this.game;
    if (this.state !== 'fight' || this.hidden) return;
    if (this.shielded) {
      this._hitSound -= 1;
      if (this._hitSound <= 0) { this._hitSound = 14; g.audio.play('tooHard', { vol: 0.6 }); g.fx.text(this.x, 5, this.z, t('shielded'), 'warn'); }
      return;
    }
    this.hp -= dmg;
    this.mat.userData.flash.value = 0.35;
    this._hitSound -= 1;
    if (this._hitSound <= 0) {
      this._hitSound = 6;
      g.audio.play('bossHit', { vol: 0.8 });
      if (x !== undefined) { g.fx.sparks((x + this.x) / 2, 1, (z + this.z) / 2, this.cfg.glow, 5, 1.4); g.fx.chunks((x + this.x) / 2, 1, (z + this.z) / 2, this.cfg.color, 1, 1); }
    }
    g.rig.addTurbo(dmg / this.maxHp * 160);
    g.hud.bossBar(true, null, clamp(this.hp / this.maxHp, 0, 1));
    const ph = this.hp < this.maxHp * 0.25 && this.cfg.pylons ? 2 : this.hp < this.maxHp * 0.5 ? 1 : 0;
    if (ph > this.phase) {
      this.phase = ph;
      g.audio.play('bossPhase'); g.gfx.addShake(0.7);
      g.fx.ring(this.x, this.z, this.cfg.glow, 1, 12, 0.7);
      this.timer = 1.4;
      if (this.cfg.pylons) this._raisePylons();
    }
    if (this.hp <= 0) this._die();
  }

  _die() {
    const g = this.game;
    this.state = 'dead'; this.running.length = 0;
    g.hazards.clear();
    for (const e of g.enemies.list) if (e.on && e.tag === 'boss') g.enemies._kill(e);
    for (const p of this.pylons) { p.on = false; p.m.visible = false; }
    g.audio.play('bossDie');
    g.audio.setIntensity(0);
    g.hud.bossBar(false);
    g.hud.banner(t('bossDown', L(this.cfg.name)), 'good');
    this.dying = 1.6;
    const total = g.coinValue(260 * valueScale(this.windex));
    g.pickups.spawnCoins(this.x, 2, this.z, total, 22, 2.4);
    g.emit('bossDead');
  }

  update(dt, rig) {
    const g = this.game, A = LAYOUT.arena;
    if (this.state === 'none') return;
    if (this.mat.userData.flash.value > 0) this.mat.userData.flash.value = Math.max(0, this.mat.userData.flash.value - dt * 3);
    for (const p of this.pylons) { if (p.on) { p.m.rotation.y += dt * 1.5; if (p.mat.userData.flash.value > 0) p.mat.userData.flash.value = Math.max(0, p.mat.userData.flash.value - dt * 3); if (Math.random() < dt * 5) g.fx.beam(p.x, 2.8, p.z, this.x, 3, this.z, this.cfg.glow, 0.06); } }

    if (this.state === 'dead') {
      if (this.dying > 0) {
        this.dying -= dt;
        if (Math.random() < dt * 9) { const a = Math.random() * 6.28; g.fx.explosion(this.x + Math.cos(a) * 2, this.z + Math.sin(a) * 2, 2.2, this.cfg.glow); }
        this.mesh.scale.setScalar(Math.max(0.01, this.dying / 1.6));
        this.mesh.rotation.y += dt * 8;
        if (this.dying <= 0) { this.mesh.visible = false; g.fx.explosion(this.x, this.z, 6, this.cfg.glow); g.audio.play('explosion'); }
      }
      return;
    }

    // Darstellung
    const tme = g.time;
    const targetSink = this.hidden ? 1 : 0;
    this.sink += (targetSink - this.sink) * Math.min(1, dt * 6);
    this.mesh.position.set(this.x, -this.sink * 6 + (this.cfg.id === 'core' || this.cfg.id === 'queen' ? Math.sin(tme * 1.6) * 0.15 : 0), this.z);
    if (this.cfg.id === 'core' || this.cfg.id === 'queen') this.mesh.rotation.y += dt * (0.4 + this.phase * 0.3);
    else if (this.state === 'fight') { const want = Math.atan2(rig.pos.x - this.x, rig.pos.z - this.z); let d = want - this.mesh.rotation.y; while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283; this.mesh.rotation.y += d * Math.min(1, dt * 2.5); }
    const breathe = 1 + Math.sin(tme * 2.2) * 0.02 + (this.cast > 0 ? Math.sin(this.cast * 12) * 0.05 : 0);
    this.mesh.scale.set(breathe, 2 - breathe, breathe);
    if (this.cast > 0) this.cast -= dt;

    if (this.state === 'sleep') {
      // Erwacht, sobald der Rover die Arena betritt
      if (!rig.dead && g.world.zoneAt(rig.pos.x, rig.pos.z) === ZONE.ARENA && Math.hypot(rig.pos.x - A.x, rig.pos.z - A.z) < A.r - 1.5) this.start();
      return;
    }
    if (rig.dead) return;

    // Laufende Muster (Spiralen, Regen)
    for (let i = this.running.length - 1; i >= 0; i--) { if (this.running[i](dt)) this.running.splice(i, 1); }

    // Wanderer nähert sich langsam
    if (this.cfg.move === 'walker' && !this.charging) {
      const dx = rig.pos.x - this.x, dz = rig.pos.z - this.z, d = Math.hypot(dx, dz);
      if (d > this.r + 3) { this.x += (dx / d) * 1.1 * dt; this.z += (dz / d) * 1.1 * dt; }
    }
    if (this.charging) {
      const c = this.charging; c.t += dt;
      const k = clamp((c.t - c.delay) / 0.45, 0, 1);
      if (k > 0) { this.x = c.x0 + (c.x1 - c.x0) * k; this.z = c.z0 + (c.z1 - c.z0) * k; if (Math.random() < dt * 40) g.fx.dustBurst(this.x, 0.3, this.z, g.dustColor, 2, 1.5); }
      if (k >= 1) this.charging = null;
    }
    const dh = Math.hypot(this.x - A.x, this.z - A.z);
    if (dh > A.r - this.r - 0.5) { const k = (A.r - this.r - 0.5) / dh; this.x = A.x + (this.x - A.x) * k; this.z = A.z + (this.z - A.z) * k; }

    // Wer die Arena verlässt, gibt dem Boss Zeit, sich zu erholen
    const away = Math.hypot(rig.pos.x - A.x, rig.pos.z - A.z) > A.r + 4;
    this.awayT = away ? (this.awayT || 0) + dt : 0;
    if (this.awayT > 5 && g.diff.bossRegen > 0 && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * g.diff.bossRegen * dt);
      g.hud.bossBar(true, null, clamp(this.hp / this.maxHp, 0, 1));
    }

    this.timer -= dt;
    if (this.timer <= 0 && !this.charging) {
      const P = this.cfg.patterns;
      const p = P[this.pi % P.length]; this.pi++;
      this.timer = (p.t === 'summon' ? 2.0 : 3.0) * (this.phase === 2 ? 0.62 : this.phase === 1 ? 0.78 : 1) / Math.sqrt(g.diff.count);
      this.cast = 0.5;
      this._run(p, rig);
    }
  }

  _run(p, rig) {
    const g = this.game, hz = g.hazards, A = LAYOUT.arena;
    const dmg = g.scaledDamage(20), shotDmg = g.scaledDamage(11);
    const more = 1 + this.phase * 0.35;
    const rx = rig.pos.x, rz = rig.pos.z;
    const inArena = (x, z) => { const d = Math.hypot(x - A.x, z - A.z); if (d > A.r - 1) { const k = (A.r - 1) / d; return [A.x + (x - A.x) * k, A.z + (z - A.z) * k]; } return [x, z]; };
    const col = this.cfg.glow;
    switch (p.t) {
      case 'slam': {
        const n = Math.round(p.n * more);
        for (let i = 0; i < n; i++) {
          const a = Math.random() * 6.28, d = i === 0 ? 0 : 1.5 + Math.random() * p.spread;
          const [x, z] = inArena(rx + rig.vel.x * 0.4 + Math.cos(a) * d, rz + rig.vel.z * 0.4 + Math.sin(a) * d);
          hz.zone(x, z, p.r, p.delay + i * 0.14, dmg, { quiet: i > 0 });
        }
        break;
      }
      case 'ring': {
        for (let w = 0; w < p.waves + this.phase; w++) {
          const d = p.d + w * 2.8, n = p.n + w * 3, off = w * 0.4 + Math.random();
          for (let i = 0; i < n; i++) { const a = off + (i / n) * 6.283; hz.zone(this.x + Math.cos(a) * d, this.z + Math.sin(a) * d, p.r, p.delay + w * 0.55, dmg, { quiet: i > 0 }); }
        }
        break;
      }
      case 'spiral': {
        let left = Math.round(p.shots * more), tt = 0, ang = Math.atan2(rx - this.x, rz - this.z);
        this.running.push((dt) => {
          tt -= dt;
          if (tt <= 0) {
            tt = p.gap; left--;
            for (let a = 0; a < p.arms; a++) { const an = ang + (a / p.arms) * 6.283; hz.shot(this.x + Math.sin(an) * this.r, this.z + Math.cos(an) * this.r, Math.sin(an) * 5.2, Math.cos(an) * 5.2, shotDmg, { color: col, y: 1.0, r: 0.34 }); }
            ang += 0.3;
            g.audio.play('enemyShoot', { vol: 0.5, pitch: 0.8 });
          }
          return left <= 0;
        });
        break;
      }
      case 'burst': {
        const n = Math.round(p.n * more), off = Math.random() * 6.28;
        for (let i = 0; i < n; i++) { const an = off + (i / n) * 6.283; hz.shot(this.x + Math.sin(an) * this.r, this.z + Math.cos(an) * this.r, Math.sin(an) * 6, Math.cos(an) * 6, shotDmg, { color: col, y: 1.0, r: 0.36 }); }
        g.audio.play('enemyShoot', { vol: 0.9, pitch: 0.6 });
        g.fx.ring(this.x, this.z, col, this.r, this.r + 3, 0.3);
        break;
      }
      case 'lines': {
        const n = Math.round(p.n + this.phase), base = Math.atan2(rx - this.x, rz - this.z);
        for (let i = 0; i < n; i++) hz.line(this.x, this.z, base + (i / n) * 6.283, p.len, p.w, p.delay + (i % 2) * 0.25, dmg, { quiet: i > 0 });
        break;
      }
      case 'summon': {
        const have = g.enemies.countTag('boss');
        const n = Math.max(0, Math.min(Math.round(p.n * g.diff.count + this.phase), 6 - have));
        for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; const [x, z] = inArena(this.x + Math.cos(a) * (this.r + 2), this.z + Math.sin(a) * (this.r + 2)); g.enemies.spawn(p.kind, x, z, 'boss'); }
        if (n) g.audio.play('enemyAlert');
        break;
      }
      case 'rain': {
        let left = Math.round(p.n * more), tt = 0; const gap = p.dur / left;
        this.running.push((dt) => {
          tt -= dt;
          if (tt <= 0) {
            tt = gap; left--;
            const aim = left % 3 === 0, a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * (A.r - 1.5);
            const [x, z] = aim ? inArena(g.rig.pos.x + g.rig.vel.x * 0.5, g.rig.pos.z + g.rig.vel.z * 0.5) : [A.x + Math.cos(a) * d, A.z + Math.sin(a) * d];
            hz.zone(x, z, p.r, p.delay, dmg, { quiet: left % 2 === 0, color: col });
          }
          return left <= 0;
        });
        break;
      }
      case 'pools': {
        const n = Math.round(p.n * more);
        for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, d = i === 0 ? 0 : 1 + Math.random() * p.spread; const [x, z] = inArena(rx + Math.cos(a) * d, rz + Math.sin(a) * d); hz.zone(x, z, p.r, p.delay + i * 0.12, dmg * 0.7, { linger: p.linger, color: 0xff7a1a, quiet: i > 0 }); }
        break;
      }
      case 'charge': {
        const dx = rx - this.x, dz = rz - this.z, d = Math.hypot(dx, dz) || 1;
        const len = Math.min(p.len, d + 4);
        hz.line(this.x, this.z, Math.atan2(dx, dz), len, p.w, p.delay, dmg * 1.2);
        g.audio.play('chargerWindup', { pitch: 0.7 });
        const [x1, z1] = inArena(this.x + (dx / d) * (len - this.r), this.z + (dz / d) * (len - this.r));
        this.charging = { t: 0, delay: p.delay, x0: this.x, z0: this.z, x1, z1 };
        break;
      }
      case 'burrow': {
        this.hidden = true;
        g.audio.play('impact', { pitch: 0.6 });
        g.fx.dustBurst(this.x, 0.5, this.z, g.dustColor, 14, 2);
        let tt = 0, placed = false, tx = 0, tz = 0;
        this.running.push((dt) => {
          tt += dt;
          if (!placed && tt > 0.7) {
            placed = true;
            [tx, tz] = inArena(g.rig.pos.x, g.rig.pos.z);
            hz.zone(tx, tz, p.r, p.delay, dmg * 1.2, { color: 0xff7a1a });
          }
          if (placed && tt > 0.7 + p.delay) {
            this.x = tx; this.z = tz; this.hidden = false; this.sink = 0.6;
            g.audio.play('geyser'); g.gfx.addShake(0.5);
            return true;
          }
          return false;
        });
        this.timer += 0.9;
        break;
      }
      default: break;
    }
  }
}
