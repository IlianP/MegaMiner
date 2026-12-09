// Der Bohr-Rover: Modell aus Grundkörpern, Fahren, Bohren, Fracht, Leben, Turbo und Module.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STATS, TUNING, DRILL_TIERS, drillTier, LAYOUT, ZONE } from '../config.js';
import { chamferBox, paint, place, modelMaterial, canvasTexture, angleDiff, clamp, lerp } from '../util.js';
import { t } from '../i18n.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const STACK = { nx: 4, nz: 3, size: 0.33, layers: 10 };
const STACK_MAX = STACK.nx * STACK.nz * STACK.layers;

export class Rig {
  constructor(game) {
    this.game = game;
    this.pos = new THREE.Vector3(LAYOUT.spawn.x, 0, LAYOUT.spawn.z);
    this.vel = { x: 0, z: 0 };
    this.heading = Math.PI;         // 0 = +z; Start mit Blick nach Norden (-z)
    this.speedNow = 0;
    this.hp = 100; this.maxHp = 100;
    this.cargoCount = 0; this.cargoValue = 0; this.cargoColors = []; this.reserved = 0; this.vals = []; this._min = -1;
    this.turbo = 0; this.turboT = 0;
    this.invuln = 0; this.sinceHurt = 99; this.dead = false;
    this.shieldT = 0; this.shieldUp = false; this.laserT = 0;
    this.drilling = false; this.out = {};
    this.tooHardT = 0; this.lavaT = 0; this.trackOff = 0; this.spin = 0; this.kick = 0; this.wob = 0;
    this.lowHpT = 0; this.fullT = 0;
    this._buildModel();
    this.recalc();
    this.hp = this.maxHp;
  }

  // ---------- Modell ----------
  _buildModel() {
    const g = new THREE.Group();
    this.group = g;
    const body = [];
    const yellow = 0xffb21a, dark = 0x2a2f3b, white = 0xf3efe6, grey = 0x8792a3;
    body.push(paint(place(chamferBox(1, 0.12), 0, 0.62, 0, 0, 0, 0, 1.5, 0.5, 2.15), yellow));
    body.push(paint(place(chamferBox(1, 0.1), 0, 0.33, 0, 0, 0, 0, 1.25, 0.26, 2.0), dark));
    body.push(paint(place(chamferBox(1, 0.14), 0, 1.02, -0.3, 0, 0, 0, 1.02, 0.42, 0.86), white));
    body.push(paint(place(new THREE.BoxGeometry(0.88, 0.34, 0.06), 0, 1.26, 0.13, -0.35, 0, 0), 0x66e6ff, 0.55));
    body.push(paint(place(chamferBox(1, 0.12), 0, 0.78, 0.92, 0, 0, 0, 1.12, 0.46, 0.52), grey));
    body.push(paint(place(new THREE.CylinderGeometry(0.44, 0.5, 0.42, 14), 0, 0.78, 1.32, Math.PI / 2, 0, 0), dark));
    for (const sx of [-1, 1]) {
      body.push(paint(place(new THREE.SphereGeometry(0.11, 10, 8), sx * 0.5, 0.86, 1.2), 0xfff6cf, 1));
      body.push(paint(place(new THREE.CylinderGeometry(0.09, 0.11, 0.5, 8), sx * 0.52, 1.08, -0.92, 0.25, 0, 0), dark));
      body.push(paint(place(new THREE.BoxGeometry(0.08, 0.28, 1.25), sx * 0.74, 0.92, -1.62), 0xd18c0a));
    }
    // Ladefläche
    body.push(paint(place(chamferBox(1, 0.1), 0, 0.7, -1.62, 0, 0, 0, 1.56, 0.16, 1.3), 0xe09a10));
    body.push(paint(place(new THREE.BoxGeometry(1.56, 0.28, 0.08), 0, 0.92, -2.24), 0xd18c0a));
    // Fahrer mit Helm
    body.push(paint(place(new THREE.SphereGeometry(0.2, 12, 10), 0, 1.42, -0.32), 0xf3c9a0));
    body.push(paint(place(new THREE.SphereGeometry(0.235, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, 1.45, -0.32), 0xff5533));
    body.push(paint(place(new THREE.SphereGeometry(0.06, 8, 6), 0, 1.56, -0.12), 0xfff6cf, 1));
    body.push(paint(place(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 8), 0.36, 1.3, -0.62), 0xff8a00, 1));
    this.bodyMat = modelMaterial({ roughness: 0.42, metalness: 0.2 });
    this.body = new THREE.Mesh(mergeGeometries(body), this.bodyMat);
    this.body.castShadow = true;
    this.upper = new THREE.Group();
    this.upper.add(this.body);
    g.add(this.upper);

    // Ketten mit laufendem Profil
    this.trackTex = canvasTexture(32, 64, (c, w, h) => {
      c.fillStyle = '#1b1e26'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#3c4352';
      for (let y = 0; y < h; y += 8) c.fillRect(0, y, w, 4);
    }, { repeat: 1 });
    this.trackTex.repeat.set(1, 5);
    const trackMat = new THREE.MeshStandardMaterial({ map: this.trackTex, roughness: 0.85, metalness: 0.1 });
    const tg = new THREE.BoxGeometry(0.44, 0.5, 2.4);
    for (const sx of [-1, 1]) {
      const tr = new THREE.Mesh(tg, trackMat);
      tr.position.set(sx * 0.88, 0.27, 0); tr.castShadow = true;
      g.add(tr);
    }

    // Bohrer
    this.drillGroup = new THREE.Group();
    this.drillGroup.position.set(0, 0.78, 1.5);
    this.upper.add(this.drillGroup);
    const cone = new THREE.ConeGeometry(0.72, 1.55, 22, 1, false);
    cone.rotateX(Math.PI / 2); cone.translate(0, 0, 0.72);
    this.drillMat = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.75, emissive: 0xffffff, emissiveIntensity: 0 });
    this.drill = new THREE.Mesh(cone, this.drillMat);
    this.drill.castShadow = true;
    this.drillGroup.add(this.drill);
    this.tier = -1;

    // Module (anfangs unsichtbar)
    const sawGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.07, 12);
    sawGeo.rotateZ(Math.PI / 2);
    const sawMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.25, metalness: 0.9, flatShading: true, emissive: 0xff7a1a, emissiveIntensity: 0.25 });
    this.saws = [];
    for (const sx of [-1, 1]) {
      const s = new THREE.Mesh(sawGeo, sawMat);
      s.position.set(sx * 1.12, 0.52, 1.25); s.castShadow = true; s.visible = false;
      this.upper.add(s); this.saws.push(s);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.12), new THREE.MeshStandardMaterial({ color: dark, roughness: 0.6 }));
      arm.position.set(sx * 0.88, 0.6, 1.15); arm.visible = false;
      this.upper.add(arm); this.saws.push(arm);
    }
    this.laserMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.17), new THREE.MeshStandardMaterial({ color: 0xff7bf2, emissive: 0xff45ee, emissiveIntensity: 2.2, roughness: 0.2 }));
    this.laserMesh.position.set(-0.36, 1.42, -0.62); this.laserMesh.visible = false;
    this.upper.add(this.laserMesh);
    this.flames = [];
    const fg = new THREE.ConeGeometry(0.13, 0.7, 8); fg.rotateX(-Math.PI / 2); fg.translate(0, 0, -0.35);
    const fm = new THREE.MeshBasicMaterial({ color: 0xffa23a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    for (const sx of [-1, 1]) {
      const f = new THREE.Mesh(fg, fm);
      f.position.set(sx * 0.52, 1.2, -1.1); f.visible = false;
      this.upper.add(f); this.flames.push(f);
    }
    this.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(2.05, 20, 14), new THREE.MeshBasicMaterial({ color: 0x7ff0ff, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.shieldMesh.position.y = 0.9; this.shieldMesh.visible = false;
    g.add(this.shieldMesh);
    // Sternenkern: leuchtender Kristall neben dem Laser
    this.coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), new THREE.MeshStandardMaterial({ color: 0xfff3a0, emissive: 0xffc93a, emissiveIntensity: 2.4, roughness: 0.25 }));
    this.coreMesh.position.set(0.36, 1.46, -0.62); this.coreMesh.visible = false;
    this.upper.add(this.coreMesh);

    // Sichtbare Fracht
    const sm = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.15 });
    sm.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.22;');
    };
    this.stack = new THREE.InstancedMesh(chamferBox(1, 0.12), sm, STACK_MAX);
    this.stack.castShadow = true; this.stack.frustumCulled = false;
    this.stack.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < STACK_MAX; i++) { this.stack.setMatrixAt(i, ZERO); this.stack.setColorAt(i, _c.set(0xffffff)); }
    this.upper.add(this.stack);
    this.stackShown = 0;

    this.game.gfx.scene.add(g);
  }

  _applyTier(tier) {
    if (tier === this.tier) return;
    this.tier = tier;
    const T = DRILL_TIERS[tier];
    const a = '#' + new THREE.Color(T.color).getHexString(), b = '#' + new THREE.Color(T.stripe).getHexString();
    if (this.drillMat.map) this.drillMat.map.dispose();
    this.drillMat.map = canvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = a; c.fillRect(0, 0, w, h);
      c.strokeStyle = b; c.lineWidth = 15;
      for (let k = -4; k < 8; k++) { c.beginPath(); c.moveTo(k * 32, 0); c.lineTo(k * 32 + 110, h); c.stroke(); }
    });
    this.drillMat.map.wrapS = THREE.RepeatWrapping;
    this.drillMat.emissiveMap = this.drillMat.map;
    this.drillMat.emissiveIntensity = T.glow * 1.3;
    this.drillMat.needsUpdate = true;
    this.drillGroup.scale.setScalar(T.scale);
    this.baseGlow = T.glow * 1.3;
  }

  // Werte aus den Stufen neu berechnen
  recalc() {
    const L = this.game.profile.levels, mods = this.game.profile.modules;
    this.dps = STATS.dps(L.drill) * (this.game.profile.ngPlus > 0 && mods.includes('core') ? 2 : 1);
    this.maxSpeed = STATS.speed(L.speed) * (mods.includes('afterburner') ? 1.15 : 1);
    this.capacity = STATS.cargo(L.cargo);
    this.magnetR = STATS.magnet(L.magnet);
    const ratio = this.maxHp > 0 ? this.hp / this.maxHp : 1;
    this.maxHp = STATS.hp(L.armor);
    this.hp = this.maxHp * ratio;
    this.drillR = 1.05 * (mods.includes('saws') ? 1.42 : 1) * (0.92 + 0.08 * DRILL_TIERS[drillTier(L.drill)].scale);
    this._applyTier(drillTier(L.drill));
    const has = (m) => mods.includes(m);
    for (const s of this.saws) s.visible = has('saws');
    this.laserMesh.visible = has('laser');
    this.coreMesh.visible = has('core');
    for (const f of this.flames) f.visible = has('afterburner');
    this.hasShield = has('shield');
    this.hasLaser = has('laser');
    this.turboRate = has('afterburner') ? 1.5 : 1;
  }

  // Wert des billigsten geladenen Stücks (bei vollem Laderaum wird es gegen Wertvolleres getauscht)
  get minValue() {
    if (this._min < 0) { let m = Infinity; for (const v of this.vals) if (v < m) m = v; this._min = this.vals.length ? m : 0; }
    return this._min;
  }

  setCargo(count, value, colors) {
    this.cargoCount = count; this.cargoValue = value; this.cargoColors = colors.slice(0, STACK_MAX);
    this.vals = Array(count).fill(count ? value / count : 0); this._min = -1;
    this.reserved = 0;
    this._refreshStack(true);
  }

  addCargo(value, color) {
    if (this.cargoCount >= this.capacity) {
      // voll: das billigste Stück fliegt raus, wenn das neue mehr wert ist
      const m = this.minValue;
      if (!(value > m)) return false;
      this.vals[this.vals.indexOf(m)] = value; this._min = -1;
      this.cargoValue += value - m;
      if (this.cargoColors.length) this.cargoColors[(Math.random() * this.cargoColors.length) | 0] = color;
      this._refreshStack(true);
      this.kick = Math.min(1, this.kick + 0.12);
      return true;
    }
    this.vals.push(value); this._min = -1;
    this.cargoCount++; this.cargoValue += value;
    if (this.cargoColors.length < STACK_MAX) this.cargoColors.push(color);
    else this.cargoColors[(Math.random() * STACK_MAX) | 0] = color;
    this._refreshStack();
    this.kick = Math.min(1, this.kick + 0.12);
  }

  // n Stück abgeben; liefert den Wert
  takeCargo(n) {
    n = Math.min(n, this.cargoCount);
    if (n <= 0) return { n: 0, value: 0, color: 0xffffff };
    let v = 0; for (let k = 0; k < n; k++) v += this.vals.pop() ?? 0;
    this._min = -1;
    this.cargoCount -= n; this.cargoValue -= v;
    if (this.cargoCount <= 0) { this.cargoCount = 0; this.cargoValue = 0; }
    const color = this.cargoColors.length ? this.cargoColors[this.cargoColors.length - 1] : 0xffffff;
    this._refreshStack();
    return { n, value: v, color };
  }

  _refreshStack(force) {
    // Bei großem Laderaum steht jeder sichtbare Würfel für mehrere Stück.
    const want = this.capacity <= STACK_MAX ? this.cargoCount : Math.ceil((this.cargoCount / this.capacity) * STACK_MAX);
    const shown = Math.min(STACK_MAX, want);
    if (shown === this.stackShown && !force) return;
    const { nx, nz, size } = STACK;
    const from = force ? 0 : Math.min(shown, this.stackShown), to = Math.max(shown, this.stackShown);
    while (this.cargoColors.length > Math.max(shown, 1) && this.cargoColors.length > STACK_MAX) this.cargoColors.pop();
    for (let i = from; i < (force ? STACK_MAX : to); i++) {
      if (i < shown) {
        const layer = Math.floor(i / (nx * nz)), r = i % (nx * nz), ix = r % nx, iz = Math.floor(r / nx);
        const jx = ((i * 37) % 11) / 11 - 0.5, jz = ((i * 53) % 13) / 13 - 0.5;
        _m.compose(_p.set((ix - (nx - 1) / 2) * (size + 0.03) + jx * 0.03, 0.8 + size / 2 + layer * (size + 0.01), -1.25 - iz * (size + 0.03) + jz * 0.03),
          _q.set(0, Math.sin(jx * 0.3), 0, Math.cos(jx * 0.3)), _s.set(size, size, size));
        this.stack.setMatrixAt(i, _m);
        this.stack.setColorAt(i, _c.set(this.cargoColors[i] ?? this.cargoColors[this.cargoColors.length - 1] ?? 0xffffff));
      } else this.stack.setMatrixAt(i, ZERO);
    }
    this.stackShown = shown;
    this.stack.instanceMatrix.needsUpdate = true;
    if (this.stack.instanceColor) this.stack.instanceColor.needsUpdate = true;
  }

  get full() { return this.cargoCount >= this.capacity; }
  get fx() { return Math.sin(this.heading); }
  get fz() { return Math.cos(this.heading); }
  get turboOn() { return this.turboT > 0; }

  placeAt(x, z, heading) {
    this.pos.set(x, 0, z); this.vel.x = this.vel.z = 0; this.speedNow = 0;
    if (heading !== undefined) this.heading = heading;
    this.group.position.copy(this.pos); this.group.rotation.y = this.heading;
  }

  startTurbo() {
    if (this.dead || this.turboT > 0 || this.turbo < TUNING.turboNeed) return false;
    this.turbo = 0; this.turboT = TUNING.turboTime;
    const g = this.game;
    g.audio.play('turboStart');
    g.fx.ring(this.pos.x, this.pos.z, 0xffd060, 0.5, 6, 0.5);
    g.fx.flare(this.pos.x, 1, this.pos.z, 0xffc040, 1800, 0.4);
    g.gfx.addShake(0.4);
    g.emit('turbo');
    return true;
  }

  addTurbo(a) {
    if (this.turboT > 0) return;
    const before = this.turbo;
    this.turbo = Math.min(TUNING.turboNeed, this.turbo + a * this.turboRate);
    if (before < TUNING.turboNeed && this.turbo >= TUNING.turboNeed) { this.game.audio.play('turboReady'); this.game.hud.toast(t('turboReady'), 'good'); }
  }

  // Schaden nehmen. Gibt true zurück, wenn er gewirkt hat.
  hurt(dmg, fromX, fromZ) {
    const g = this.game;
    if (this.dead || this.invuln > 0 || this.turboT > 0 || g.godMode) return false;
    if (this.hasShield && this.shieldUp) {
      this.shieldUp = false; this.shieldT = 9; this.invuln = 0.6;
      g.audio.play('shieldBlock');
      g.fx.ring(this.pos.x, this.pos.z, 0x7ff0ff, 1, 4, 0.4);
      g.fx.sparks(this.pos.x, 1, this.pos.z, 0x9ff6ff, 14, 1.4);
      return false;
    }
    this.hp -= dmg; this.invuln = TUNING.iframes; this.sinceHurt = 0;
    this.bodyMat.userData.flash.value = 0.9;
    g.audio.play('hurt');
    g.gfx.addShake(0.5);
    g.fx.sparks(this.pos.x, 1, this.pos.z, 0xff5040, 12, 1.3);
    g.fx.text(this.pos.x, 2, this.pos.z, '-' + Math.ceil(dmg), 'bad');
    g.hud.hurtFlash();
    if (fromX !== undefined) {
      const dx = this.pos.x - fromX, dz = this.pos.z - fromZ, d = Math.hypot(dx, dz) || 1;
      this.vel.x += (dx / d) * 7; this.vel.z += (dz / d) * 7;
    }
    if (this.hp <= 0) { this.hp = 0; this.dead = true; g.onRigDestroyed(); }
    return true;
  }

  heal(a) { this.hp = Math.min(this.maxHp, this.hp + a); }

  // ---------- Ablauf ----------
  update(dt, mx, mz) {
    const g = this.game, world = g.world;
    this.sinceHurt += dt;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.bodyMat.userData.flash.value > 0) this.bodyMat.userData.flash.value = Math.max(0, this.bodyMat.userData.flash.value - dt * 3.5);
    if (this.dead) { this.speedNow = 0; this._visuals(dt, false, 0); return; }

    const turbo = this.turboT > 0;
    if (turbo) {
      this.turboT -= dt;
      if (this.turboT <= 0) { this.turboT = 0; g.audio.play('turboEnd'); }
    }
    if (g.buffs.turbo > 0 && !turbo && this.turbo < TUNING.turboNeed) this.turbo = Math.min(TUNING.turboNeed, this.turbo + dt * 60);

    // Lenken und Tempo
    const mag = Math.min(1, Math.hypot(mx, mz));
    const ice = world.floorAt(this.pos.x, this.pos.z) === 2 && !turbo;
    let f = 0;
    if (mag > 0.05) {
      const want = Math.atan2(mx, mz);
      const d = angleDiff(this.heading, want);
      this.heading += d * Math.min(1, dt * (ice ? 5 : 11));
      f = Math.max(0, Math.cos(d));
    }
    const top = this.maxSpeed * (turbo ? TUNING.turboSpeed : 1) * (this.cargoCount >= this.capacity ? 0.94 : 1);
    const target = top * mag * (0.3 + 0.7 * f);
    const tvx = Math.sin(this.heading) * target, tvz = Math.cos(this.heading) * target;
    const acc = ice ? 1.5 : 10;
    const k = Math.min(1, dt * acc);
    this.vel.x += (tvx - this.vel.x) * k; this.vel.z += (tvz - this.vel.z) * k;

    const px = this.pos.x, pz = this.pos.z;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;

    // Kollision: Rumpf und Bohrnase gegen Blöcke und Bauten
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    world.collide(this.pos, 0.82);
    _p.set(this.pos.x + fx * 1.2, 0, this.pos.z + fz * 1.2);
    const nx0 = _p.x, nz0 = _p.z;
    if (world.collide(_p, 0.5)) { this.pos.x += _p.x - nx0; this.pos.z += _p.z - nz0; }
    g.collideSolids(this.pos, 0.9);
    const moved = Math.hypot(this.pos.x - px, this.pos.z - pz);
    this.speedNow = dt > 0 ? moved / dt : 0;
    // was die Kollision geschluckt hat, auch aus der Geschwindigkeit nehmen
    if (dt > 0) { this.vel.x = lerp(this.vel.x, (this.pos.x - px) / dt, 0.5); this.vel.z = lerp(this.vel.z, (this.pos.z - pz) / dt, 0.5); }
    // Sicherung: Tempo deckeln und den Rover nie in einem Block oder außerhalb der Karte lassen
    const vmax = top * 1.25 + 9, vnow = Math.hypot(this.vel.x, this.vel.z);
    if (vnow > vmax) { this.vel.x *= vmax / vnow; this.vel.z *= vmax / vnow; }
    if (world.solidAt(this.pos.x, this.pos.z)) { const f = world.freeSpot(this.pos.x, this.pos.z); this.pos.x = f.x; this.pos.z = f.z; this.vel.x = this.vel.z = 0; }

    // Bohren
    const dr = this.drillR * (turbo ? TUNING.turboRadius : 1);
    const dcx = this.pos.x + fx * 1.5, dcz = this.pos.z + fz * 1.5;
    const power = this.dps * (turbo ? TUNING.turboDps : 1);
    const out = world.damage(dcx, dcz, dr, power * dt, turbo ? 999 : g.profile.levels.drill, this.out);
    const hitE = g.enemies.drillHit(dcx, dcz, dr + 0.2, power * dt);
    const hitB = g.boss.drillHit(dcx, dcz, dr + 0.3, power * dt);
    const hitC = g.events.drillHit(dcx, dcz, dr + 0.2, power * dt);
    this.drilling = out.touch > 0 || hitE || hitB || hitC;
    this.drillLoad = out.touch > 0 ? out.load : hitB ? 1 : hitE || hitC ? 0.5 : 0;
    this.drillMat_ = out.mat || 'rock';

    if (out.touch > 0) {
      this.wob = Math.min(1, this.wob + dt * 8);
      if (Math.random() < dt * 28) g.fx.sparks(dcx + (Math.random() - 0.5) * dr, 0.6, dcz + (Math.random() - 0.5) * dr, out.tooHard ? 0xffe9a0 : out.color, out.tooHard ? 4 : 2, 0.8, -fx, -fz);
      if (Math.random() < dt * 14) g.audio.play('hit', { mat: out.mat, vol: 0.55 });
    } else this.wob = Math.max(0, this.wob - dt * 5);
    if (out.tooHard && !turbo) {
      this.tooHardT -= dt;
      if (this.tooHardT <= 0) {
        this.tooHardT = 1.1;
        g.audio.play('tooHard');
        g.fx.text(dcx, 2.2, dcz, t('tooHard', out.tooHard), 'warn', 1.3);
        g.emit('tooHard', out.tooHard);
      }
    } else this.tooHardT = Math.max(0, this.tooHardT - dt);
    if (out.gate && !g.profile.gate[g.worldIndex]) g.onGateTouched();

    // Gelände: Lava verletzt
    if (world.floorAt(this.pos.x, this.pos.z) === 1 && !turbo) {
      this.lavaT -= dt;
      if (this.lavaT <= 0) { this.lavaT = 0.5; if (this.hurt(g.scaledDamage(8))) g.audio.play('geyser', { vol: 0.5, pitch: 1.4 }); }
      if (Math.random() < dt * 20) g.fx.ember(this.pos.x + (Math.random() - 0.5), 0.2, this.pos.z + (Math.random() - 0.5), 0xff8a2a, 3);
    } else this.lavaT = Math.min(this.lavaT, 0.15);

    // Reparatur
    const atBase = world.zoneAt(this.pos.x, this.pos.z) === ZONE.BASE;
    if (this.hp < this.maxHp) {
      if (atBase) { this.heal(this.maxHp * TUNING.regenBase * dt); if (Math.random() < dt * 6) { g.audio.play('repair', { step: Math.floor((this.hp / this.maxHp) * 10), vol: 0.5 }); g.fx.sparks(this.pos.x, 1.4, this.pos.z, 0x7dff9a, 2, 0.5); } }
      else if (this.sinceHurt > TUNING.regenDelay) this.heal(this.maxHp * TUNING.regenField * dt);
    }
    if (this.hp < this.maxHp * 0.3) {
      this.lowHpT -= dt;
      if (this.lowHpT <= 0) { this.lowHpT = 1.1; g.audio.play('lowHp'); }
    }

    // Module
    if (this.hasShield && !this.shieldUp) {
      this.shieldT -= dt;
      if (this.shieldT <= 0) { this.shieldUp = true; g.audio.play('shieldReady'); }
    }
    if (this.hasLaser) {
      this.laserT -= dt;
      if (this.laserT <= 0) {
        const e = g.enemies.nearest(this.pos.x, this.pos.z, 9.5) || g.boss.laserTarget(this.pos.x, this.pos.z, 10);
        if (e) {
          this.laserT = 1.1;
          const lx = this.pos.x + this.laserMesh.position.x * fz, lz = this.pos.z - this.laserMesh.position.x * fx;
          g.fx.beam(lx, 1.5, lz, e.x, e.y ?? 0.7, e.z, 0xff6bf2, 0.14);
          g.fx.sparks(e.x, 0.8, e.z, 0xff6bf2, 6, 1);
          g.audio.play('laser');
          e.hit(this.dps * 1.6);
        } else this.laserT = 0.25;
      }
    }

    if (this.cargoCount >= this.capacity) {
      this.fullT -= dt;
      if (this.fullT <= 0) { this.fullT = 6; g.audio.play('cargoFull'); g.hud.toast(t('cargoFull'), 'warn'); }
    } else this.fullT = 0;

    this._visuals(dt, turbo, mag);
  }

  _visuals(dt, turbo, mag) {
    const g = this.game;
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;
    this.trackOff -= this.speedNow * dt * 0.42;
    this.trackTex.offset.y = this.trackOff;
    const spinRate = this.dead ? 0 : 6 + (this.drilling ? 22 : 8 * mag) + (turbo ? 20 : 0);
    this.spin += spinRate * dt;
    this.drill.rotation.z = this.spin;
    this.kick = Math.max(0, this.kick - dt * 5);
    const wob = this.wob * 0.035;
    this.upper.position.set((Math.random() - 0.5) * wob, Math.sin(g.time * 22) * 0.012 * (0.4 + mag) + this.kick * 0.05 + (Math.random() - 0.5) * wob, 0);
    this.upper.rotation.x = -this.wob * 0.03 + Math.sin(g.time * 3) * 0.008;
    for (let i = 0; i < this.saws.length; i += 2) this.saws[i].rotation.x = this.spin * 1.3;
    this.drillMat.emissiveIntensity = (this.baseGlow || 0) + (turbo ? 2.2 + Math.sin(g.time * 30) * 0.5 : this.drilling ? 0.25 : 0);
    if (this.laserMesh.visible) this.laserMesh.rotation.y = g.time * 3;
    for (const f of this.flames) { if (f.visible) f.scale.set(1, 1, 0.3 + (this.speedNow / this.maxSpeed) * 1.1 + Math.random() * 0.25 + (turbo ? 0.8 : 0)); }
    this.shieldMesh.visible = this.hasShield && this.shieldUp && !this.dead;
    if (this.coreMesh.visible) { this.coreMesh.rotation.y += dt * 2.5; this.coreMesh.rotation.x += dt * 1.3; }
    if (this.shieldMesh.visible) this.shieldMesh.material.opacity = 0.1 + Math.sin(g.time * 4) * 0.035;
    this.group.visible = !(this.invuln > 0 && !turbo && Math.floor(g.time * 18) % 2 === 0) || this.dead;

    // Staub hinter den Ketten, Feuer im Turbo
    if (this.speedNow > 1.5 && Math.random() < dt * 14) {
      const fx = this.fx, fz = this.fz;
      g.fx.smoke(this.pos.x - fx * 1.1 + (Math.random() - 0.5) * 1.2, 0.15, this.pos.z - fz * 1.1 + (Math.random() - 0.5) * 1.2, g.dustColor, 90, 0.5);
    }
    if (turbo) {
      const fx = this.fx, fz = this.fz;
      for (let i = 0; i < 2; i++) g.fx.ember(this.pos.x + fx * (1.6 + Math.random()) + (Math.random() - 0.5), 0.5 + Math.random(), this.pos.z + fz * (1.6 + Math.random()) + (Math.random() - 0.5), Math.random() < 0.5 ? 0xffd060 : 0xff7a20, 2.5);
    }
    g.gfx.glow.intensity = (g.gfx.baseGlow || 0) + (turbo ? 30 : 0);

    g.audio.setLoop('engine', { on: !this.dead, speed: clamp(this.speedNow / (this.maxSpeed * 1.2), 0, 1) });
    g.audio.setLoop('drill', { on: this.drilling && !this.dead, load: this.drillLoad || 0, tier: this.tier, mat: this.drillMat_ || 'rock' });
    g.audio.setLoop('turbo', { on: turbo });
  }
}
