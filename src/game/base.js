// Die Basis: mobile Schmelze, Abladefeld, Münzablage, sechs Kauffelder und der Lift.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAYOUT, UPGRADES, STATS } from '../config.js';
import { chamferBox, paint, place, modelMaterial, canvasTexture, fmt } from '../util.js';
import { t, L } from '../i18n.js';
import { drawIcon, drawCoin } from '../icons.js';

const PAD_W = 2.5, PAD_H = 2.9;

function roundRect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

export class Base {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    game.gfx.scene.add(this.group);
    this.queue = 0; this.queueValue = 0; this.batch = 0; this.smeltAcc = 0; this.pending = 0; this.pendT = 0;
    this.unloadRate = 0; this.unloadAcc = 0; this.unloadStep = 0;
    this.payStep = 0; this.liftHold = 0; this.liftAsked = false; this.shopPad = null;
    this._buildSmelter();
    this._buildMarkers();
    this._buildPads();
    this._buildLift();
    this.solids = [{ x: LAYOUT.smelter.x, z: LAYOUT.smelter.z, r: 2.25 }];
  }

  _buildSmelter() {
    const S = LAYOUT.smelter, p = [];
    const blue = 0x2f8fe8, dark = 0x26303f, steel = 0x9aa7b8, warn = 0xffb21a;
    p.push(paint(place(chamferBox(1, 0.1), 0, 1.05, 0, 0, 0, 0, 3.4, 2.1, 2.6), blue));
    p.push(paint(place(chamferBox(1, 0.1), 0, 0.2, 0, 0, 0, 0, 3.9, 0.4, 3.1), dark));
    p.push(paint(place(new THREE.CylinderGeometry(1.25, 1.25, 2.7, 16, 1, false, 0, Math.PI), 0, 2.1, 0, 0, 0, Math.PI / 2), blue));
    // Trichter
    p.push(paint(place(new THREE.CylinderGeometry(1.25, 0.7, 0.9, 4, 1, true), 1.25, 2.55, 1.0, 0, Math.PI / 4, 0), steel));
    p.push(paint(place(new THREE.BoxGeometry(1.2, 0.1, 1.2), 1.25, 2.12, 1.0), 0xff8a2a, 1));
    // Schornstein
    p.push(paint(place(new THREE.CylinderGeometry(0.34, 0.42, 2.2, 10), -1.15, 3.2, -0.6), dark));
    p.push(paint(place(new THREE.CylinderGeometry(0.44, 0.44, 0.2, 10), -1.15, 4.3, -0.6), warn));
    // Glutfenster und Leuchten
    p.push(paint(place(new THREE.BoxGeometry(1.5, 0.6, 0.08), -0.2, 1.25, 1.32), 0xff7a1a, 1));
    p.push(paint(place(new THREE.SphereGeometry(0.13, 8, 6), 1.2, 1.5, 1.32), 0x5dff7a, 1));
    p.push(paint(place(new THREE.SphereGeometry(0.13, 8, 6), 0.85, 1.5, 1.32), 0xff4a3a, 1));
    // Auswurf zur Münzablage
    p.push(paint(place(new THREE.BoxGeometry(1.0, 0.16, 1.9), -0.4, 0.75, 2.2, 0.32, 0, 0), steel));
    for (const s of [-1, 1]) p.push(paint(place(new THREE.BoxGeometry(0.08, 0.3, 1.9), -0.4 + s * 0.5, 0.86, 2.2, 0.32, 0, 0), dark));
    // Fahrwerk: die Schmelze ist mobil
    for (const s of [-1, 1]) for (const k of [-1, 1]) p.push(paint(place(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), s * 2.0, 0.42, k * 1.0, 0, 0, Math.PI / 2), 0x14171d));
    this.smelterMat = modelMaterial({ roughness: 0.45, metalness: 0.25, glow: 1.5 });
    this.smelter = new THREE.Mesh(mergeGeometries(p), this.smelterMat);
    this.smelter.position.set(S.x, 0, S.z);
    this.smelter.castShadow = true; this.smelter.receiveShadow = true;
    this.group.add(this.smelter);
    this.hopper = { x: S.x + 1.25, y: 2.9, z: S.z + 1.0 };
    this.chimney = { x: S.x - 1.15, y: 4.5, z: S.z - 0.6 };
    this.furnaceLight = new THREE.PointLight(0xff8a3a, 0, 9, 1.8);
    this.furnaceLight.position.set(S.x - 0.2, 1.4, S.z + 2.2);
    this.group.add(this.furnaceLight);
  }

  _label(text, icon, color, w = 256, h = 256) {
    return canvasTexture(w, h, (c) => {
      c.clearRect(0, 0, w, h);
      c.strokeStyle = color; c.lineWidth = 10; c.setLineDash([26, 16]);
      c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 12, 0, 7); c.stroke(); c.setLineDash([]);
      c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 20, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      if (icon === 'coin') drawCoin(c, w / 2, h / 2 - 30, 36); else drawIcon(c, icon, w / 2, h / 2 - 30, 84, color);
      c.font = '800 34px system-ui, sans-serif'; c.fillText(text, w / 2, h / 2 + 46);
    });
  }

  _buildMarkers() {
    const D = LAYOUT.drop, T = LAYOUT.tray;
    const mk = (tex, x, z, r) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, 0.03, z); m.renderOrder = 2;
      this.group.add(m);
      return m;
    };
    this.dropMark = mk(this._label(t('unload'), 'down', '#5df2a0'), D.x, D.z, D.r);
    this.trayMark = mk(this._label(t('coinsTray'), 'coin', '#ffd23a'), T.x, T.z, 1.5);
  }

  // Beschriftungen nach einem Sprachwechsel neu malen
  relabel() {
    for (const [mark, text, icon, color] of [[this.dropMark, t('unload'), 'down', '#5df2a0'], [this.trayMark, t('coinsTray'), 'coin', '#ffd23a']]) {
      const old = mark.material.map;
      mark.material.map = this._label(text, icon, color);
      mark.material.needsUpdate = true;
      if (old) old.dispose();
    }
  }

  _buildPads() {
    this.pads = [];
    const geo = new THREE.PlaneGeometry(PAD_W, PAD_H); geo.rotateX(-Math.PI / 2);
    UPGRADES.forEach((u, i) => {
      const pos = LAYOUT.pads[i];
      const tex = canvasTexture(256, 296, () => {});
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      mesh.position.set(pos.x, 0.035, pos.z); mesh.renderOrder = 2;
      this.group.add(mesh);
      const pad = { u, x: pos.x, z: pos.z, tex, mesh, shown: '', rate: 0, pulse: 0, inside: false };
      this.pads.push(pad);
    });
    this.refreshPads(true);
  }

  padCost(pad) { return STATS.cost(pad.u, this.game.profile.levels[pad.u.id]); }

  _drawPad(pad) {
    const g = this.game, prof = g.profile;
    const lvl = prof.levels[pad.u.id], cost = this.padCost(pad), paid = prof.paid[pad.u.id] || 0;
    const left = Math.max(0, cost - paid), afford = prof.coins >= left;
    const key = `${lvl}|${fmt(left)}|${afford}|${Math.round((paid / cost) * 24)}|${pad.inside}`;
    if (key === pad.shown) return;
    pad.shown = key;
    const c = pad.tex.userData.ctx, w = 256, h = 296;
    c.clearRect(0, 0, w, h);
    const main = afford ? '#39d98a' : '#6b7a90';
    roundRect(c, 6, 6, w - 12, h - 12, 30);
    c.fillStyle = pad.inside ? 'rgba(20,28,40,0.78)' : 'rgba(20,28,40,0.58)'; c.fill();
    // Füllstand der Anzahlung
    c.save(); roundRect(c, 6, 6, w - 12, h - 12, 30); c.clip();
    c.fillStyle = afford ? 'rgba(57,217,138,0.45)' : 'rgba(255,210,58,0.35)';
    c.fillRect(0, h - (h * paid) / cost, w, (h * paid) / cost);
    c.restore();
    c.lineWidth = 9; c.strokeStyle = main; roundRect(c, 6, 6, w - 12, h - 12, 30); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
    drawIcon(c, pad.u.id, w / 2, 74, 88, afford ? '#eafff3' : '#c5d0de');
    c.font = '800 34px system-ui, sans-serif'; c.fillText(L(pad.u.name), w / 2, 150);
    c.font = '700 26px system-ui, sans-serif'; c.fillStyle = '#cfe0f5'; c.fillText(`${t('lv')} ${lvl}  >  ${lvl + 1}`, w / 2, 190);
    c.font = '900 40px system-ui, sans-serif'; c.fillStyle = afford ? '#ffe27a' : '#ff9a8a';
    const txt = fmt(left), tw = c.measureText(txt).width;
    drawCoin(c, w / 2 - tw / 2 - 16, 243, 17);
    c.fillText(txt, w / 2 + 18, 246);
    pad.tex.needsUpdate = true;
  }

  refreshPads(force) { for (const p of this.pads) { if (force) p.shown = ''; this._drawPad(p); } }

  _buildLift() {
    const Lf = LAYOUT.lift;
    const tex = canvasTexture(256, 256, () => {});
    this.liftTex = tex;
    const m = new THREE.Mesh(new THREE.CircleGeometry(Lf.r, 48), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(Lf.x, 0.04, Lf.z); m.renderOrder = 2;
    this.group.add(m);
    this.liftMesh = m;
    // Gerüst mit Signalleuchten
    const p = [];
    for (let a = 0; a < 4; a++) {
      const an = a * 1.571 + 0.785;
      p.push(paint(place(chamferBox(1, 0.1), Math.cos(an) * (Lf.r + 0.25), 1.3, Math.sin(an) * (Lf.r + 0.25), 0, -an, 0, 0.42, 2.6, 0.42), 0x3a4558));
      p.push(paint(place(new THREE.SphereGeometry(0.2, 8, 6), Math.cos(an) * (Lf.r + 0.25), 2.75, Math.sin(an) * (Lf.r + 0.25)), 0xffd23a, 1));
    }
    this.liftMat = modelMaterial({ glow: 0.4 });
    this.liftFrame = new THREE.Mesh(mergeGeometries(p), this.liftMat);
    this.liftFrame.position.set(Lf.x, 0, Lf.z); this.liftFrame.castShadow = true;
    this.group.add(this.liftFrame);
    this.liftState = '';
  }

  drawLift(open, rocket) {
    const key = `${open}|${rocket}`;
    if (key === this.liftState) return;
    this.liftState = key;
    const c = this.liftTex.userData.ctx, w = 256;
    c.clearRect(0, 0, w, w);
    c.save(); c.beginPath(); c.arc(w / 2, w / 2, w / 2 - 4, 0, 7); c.clip();
    c.fillStyle = open ? '#1d3a2c' : '#2a2f3b'; c.fillRect(0, 0, w, w);
    c.strokeStyle = open ? '#39d98a' : '#ffb21a'; c.lineWidth = 18;
    c.globalAlpha = 0.9;
    for (let k = -8; k < 16; k++) { if (k % 2) continue; c.beginPath(); c.moveTo(k * 32, 0); c.lineTo(k * 32 + 256, 256); c.stroke(); }
    c.globalAlpha = 1;
    c.fillStyle = open ? '#12261c' : '#1c2029'; c.beginPath(); c.arc(w / 2, w / 2, w / 2 - 30, 0, 7); c.fill();
    c.restore();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    drawIcon(c, open ? (rocket ? 'rocket' : 'lift') : 'lock', w / 2, w / 2 - 26, 92, open ? '#7dffb0' : '#ffd9a0');
    c.font = '800 34px system-ui, sans-serif'; c.fillText(rocket ? t('rocket') : t('lift'), w / 2, w / 2 + 50);
    this.liftTex.needsUpdate = true;
    this.liftMat.userData.glow.value = open ? 2.2 : 0.4;
  }

  // Münzen aus der Schmelze werfen
  _eject(value) {
    const T = LAYOUT.tray, g = this.game;
    const n = Math.min(5, Math.max(1, Math.round(Math.log10(value + 1) * 1.2)));
    g.pickups.spawnCoins(T.x + (Math.random() - 0.5) * 0.8, 1.1, T.z - 0.5, value, n, 0.7);
    g.audio.play('coinSpawn', { vol: 0.6 });
  }

  update(dt, rig) {
    const g = this.game, prof = g.profile, D = LAYOUT.drop, Lf = LAYOUT.lift;
    const rx = rig.pos.x, rz = rig.pos.z;

    // Abladen: Rate steigt, je länger man steht
    const inDrop = !rig.dead && (rx - D.x) * (rx - D.x) + (rz - D.z) * (rz - D.z) < D.r * D.r;
    if (inDrop && rig.cargoCount > 0) {
      this.unloadRate = Math.min(60 + rig.capacity * 0.6, this.unloadRate + dt * (40 + rig.capacity * 0.5));
      this.unloadAcc += Math.max(10, this.unloadRate) * dt;
      const n = Math.floor(this.unloadAcc);
      if (n > 0) {
        this.unloadAcc -= n;
        const got = rig.takeCargo(n);
        this.queue += got.n; this.queueValue += got.value; this.batch += got.n;
        g.emit('deliver', got.n);
        // Flugbogen zum Trichter (ein sichtbarer Würfel je Schub)
        const H = this.hopper;
        g.fx.chunks(rx - rig.fx * 1.5, 1.4, rz - rig.fz * 1.5, got.color, 1, 0.2);
        g.fx.sparks(H.x, H.y, H.z, got.color, 2, 0.6);
        this.unloadStep = (this.unloadStep + 1) % 14;
        g.audio.play('unload', { step: this.unloadStep, vol: 0.7 });
      }
    } else { this.unloadRate = 0; this.unloadAcc = 0; }
    this.dropMark.scale.setScalar(1 + (inDrop ? Math.sin(g.time * 14) * 0.03 : rig.cargoCount > 0 ? Math.sin(g.time * 4) * 0.05 : 0));

    // Schmelzen
    const working = this.queue > 0;
    if (!working) this.batch = 0; else if (this.batch < this.queue) this.batch = this.queue;
    if (working) {
      const rate = STATS.smeltRate(prof.levels.smelter) * (1 + this.queue / 400);
      this.smeltAcc += rate * dt;
      const n = Math.min(this.queue, Math.floor(this.smeltAcc));
      if (n > 0) {
        this.smeltAcc -= n;
        const v = (this.queueValue / this.queue) * n;
        this.queue -= n; this.queueValue -= v;
        this.pending += v * STATS.smeltBonus(prof.levels.smelter);
        if (Math.random() < 0.35) g.audio.play('smelt', { vol: 0.4 });
      }
      if (Math.random() < dt * 9) g.fx.smoke(this.chimney.x, this.chimney.y, this.chimney.z, 0x9aa0a8, 150, 2);
      if (Math.random() < dt * 14) g.fx.ember(this.hopper.x + (Math.random() - 0.5) * 0.6, this.hopper.y - 0.4, this.hopper.z + (Math.random() - 0.5) * 0.6, 0xffa23a, 2.5);
    }
    this.pendT -= dt;
    if (this.pending > 0 && this.pendT <= 0) {
      this.pendT = 0.09;
      const part = this.queue > 0 ? Math.max(1, this.pending * 0.5) : this.pending;
      this._eject(g.coinValue(part)); this.pending -= part;
      if (this.pending < 0.01) this.pending = 0;
    }
    g.audio.setLoop('smelter', { on: working });
    this.furnaceLight.intensity += ((working ? 26 + Math.sin(g.time * 18) * 6 : 5) - this.furnaceLight.intensity) * Math.min(1, dt * 5);
    this.smelterMat.userData.glow.value = working ? 2.4 + Math.sin(g.time * 16) * 0.5 : 1.0;
    this.smelter.scale.y = 1 + (working ? Math.sin(g.time * 26) * 0.012 : 0);

    // Kauffelder: kurz stehen bleiben öffnet das Kauf-Fenster; gekauft wird erst auf Knopfdruck
    let shop = null;
    for (const pad of this.pads) {
      const inside = !rig.dead && Math.abs(rx - pad.x) < PAD_W / 2 && Math.abs(rz - pad.z) < PAD_H / 2;
      if (inside !== pad.inside) { pad.inside = inside; pad.dwell = 0; }
      if (inside && rig.speedNow < 3.2) { pad.dwell = (pad.dwell || 0) + dt; if (pad.dwell > 0.2) shop = pad; }
      else if (!inside) pad.dwell = 0;
      if (pad.pulse > 0) pad.pulse = Math.max(0, pad.pulse - dt * 2);
      const s = 1 + pad.pulse * 0.25 + (inside ? 0.04 : 0);
      pad.mesh.scale.set(s, 1, s);
      this._drawPad(pad);
    }
    if (shop !== this.shopPad) { this.shopPad = shop; if (shop) g.audio.play('uiOpen', { vol: 0.5 }); }

    // Lift
    const open = g.liftOpen;
    this.drawLift(open, g.worldIndex >= 3);
    const inLift = !rig.dead && (rx - Lf.x) * (rx - Lf.x) + (rz - Lf.z) * (rz - Lf.z) < (Lf.r - 0.4) * (Lf.r - 0.4);
    if (inLift) {
      if (!open) { if (!this.liftAsked) { this.liftAsked = true; g.audio.play('denied'); g.hud.toast(t('liftLocked'), 'warn'); } }
      else if (rig.speedNow < 2.5) {
        this.liftHold += dt;
        if (this.liftHold > 0.7 && !this.liftAsked) { this.liftAsked = true; g.onLiftEntered(); }
      }
    } else { this.liftHold = 0; this.liftAsked = false; }
    this.liftMesh.scale.setScalar(1 + (open ? Math.sin(g.time * 4) * 0.03 : 0));
    if (open && Math.random() < dt * 6) g.fx.ember(Lf.x + (Math.random() - 0.5) * Lf.r * 1.6, 0.2, Lf.z + (Math.random() - 0.5) * Lf.r * 1.6, 0x5dff9a, 3);
  }

  padAt(x, z) { return this.pads.find((p) => Math.abs(x - p.x) < PAD_W / 2 && Math.abs(z - p.z) < PAD_H / 2) || null; }
  padLeft(pad) { return Math.max(0, this.padCost(pad) - (this.game.profile.paid[pad.u.id] || 0)); }

  // Kauf im offenen Kauf-Fenster (Knopf oder Aktionstaste)
  buy(pad = this.shopPad) {
    const g = this.game, prof = g.profile;
    if (!pad || g.state !== 'play') return false;
    const left = this.padLeft(pad);
    if (prof.coins + 1e-6 < left) { g.audio.play('denied', { vol: 0.6 }); return false; }
    prof.coins = Math.max(0, prof.coins - left);
    g.hud.coinsDirty = true;
    this._buy(pad);
    return true;
  }

  _buy(pad) {
    const g = this.game, prof = g.profile;
    prof.paid[pad.u.id] = 0;
    prof.levels[pad.u.id]++;
    pad.pulse = 1; pad.rate = 0;
    g.rig.recalc();
    g.audio.play('buy');
    g.fx.ring(pad.x, pad.z, 0x39d98a, 0.5, 3.4, 0.5);
    g.fx.flare(pad.x, 0.8, pad.z, 0x7dffb0, 1500, 0.4);
    g.fx.sparks(pad.x, 0.5, pad.z, 0x7dffb0, 22, 1.6);
    g.fx.text(pad.x, 2.2, pad.z, `${L(pad.u.name)} ${t('lv')} ${prof.levels[pad.u.id]}`, 'good', 1.4);
    g.gfx.addShake(0.2);
    g.emit('upgrade', pad.u.id);
    g.save();
    this.refreshPads(true);
  }

  // Wartet noch etwas in der Schmelze oder auf der Ablage?
  get busy() { return this.queue > 0 || this.pending > 0; }

  setVisible(v) { this.group.visible = v; }
}
