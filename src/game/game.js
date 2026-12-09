// Das Spiel: hält alle Systeme zusammen, führt Ziele, Combo, Münzen, Weltwechsel und Speichern.
import { WORLDS, LAYOUT, T, ZONE, TUNING, DIFFICULTY, MODULES, STATS, UPGRADES, questsFor, dmgScale, valueScale, setCycle, worldTier } from '../config.js';
import { clamp } from '../util.js';
import { t, L } from '../i18n.js';
import { saveProfile } from '../save.js';
import { checkAchievements } from '../achievements.js';
import { World } from './world.js';
import { Rig } from './rig.js';
import { Fx } from './fx.js';
import { Pickups } from './pickups.js';
import { Hazards } from './hazards.js';
import { Enemies } from './enemies.js';
import { Boss } from './boss.js';
import { Base } from './base.js';
import { Events } from './events.js';

const ORE = (ty) => ty === T.A || ty === T.B || ty === T.C || ty === T.GOLD || ty === T.GEODE;
const MILESTONES = [10, 25, 50, 100];

export class Game {
  constructor({ gfx, audio, input, hud, profile }) {
    this.gfx = gfx; this.audio = audio; this.input = input; this.hud = hud; this.profile = profile;
    hud.game = this;
    this.time = 0; this.playTime = 0; this.fightTime = 0;
    this.state = 'idle';            // idle | play | seq
    this.buffs = { coins: 0, magnet: 0, turbo: 0 };
    this.combo = 0; this.comboT = 0; this.comboStep = 0;
    this.godMode = false; this.calm = false;
    this.listeners = [];
    this.worldIndex = -1; this.world = null;
    this.seq = null;
    this.logicMs = 0;
    this.auto = null;               // Autopilot, falls aktiv
    this.target = null; this._targetT = 0;
    this._saveT = 0; this._gateMsg = 0; this._shake = 0;
    this.eventsSeen = 0;

    this.fx = new Fx(this);
    this.pickups = new Pickups(this);
    this.hazards = new Hazards(this);
    this.enemies = new Enemies(this);
    this.boss = new Boss(this);
    this.rig = new Rig(this);
    this.base = new Base(this);
    this.events = new Events(this);
  }

  get diff() { return DIFFICULTY[this.profile.settings.difficulty] || DIFFICULTY.normal; }
  get worldCfg() { return WORLDS[this.worldIndex]; }
  get quest() { return this.quests[this.qi] || null; }
  get liftOpen() { const q = this.quest; return this.profile.done[this.worldIndex] || (q && q.t === 'lift') || this.profile.maxWorld > 0; }
  get wstats() { return this.profile.worldStats[this.worldIndex]; }

  on(fn) { this.listeners.push(fn); }

  // ---------- Welt laden ----------
  loadWorld(index, opts = {}) {
    const prof = this.profile;
    index = clamp(index, 0, WORLDS.length - 1);
    if (this.world) this.world.dispose();
    this.fx.clear(); this.pickups.clear(); this.hazards.clear(); this.enemies.clear();
    this.hud.bossBar(false);
    this.worldIndex = index; prof.world = index;
    setCycle(prof.ngPlus);
    const cfg = WORLDS[index];
    this.gfx.applyWorld(cfg);
    this.dustColor = cfg.pal.ground2;
    this.world = new World(this, index, cfg);
    this.quests = questsFor(index);
    this.qi = prof.done[index] ? this.quests.length : Math.min(prof.quest[index] || 0, this.quests.length);
    this.qn = opts.keepProgress ? prof.questN || 0 : 0;
    const bossStep = this.quests.findIndex((q) => q.t === 'boss');
    this.enemies.setWorld(cfg, index);
    this.boss.setWorld(cfg, index, prof.done[index] || this.qi > bossStep);
    this.events.reset();
    this.pickups.setGravity(!!cfg.hazard.lowGravity);
    this.rig.recalc();
    this.rig.dead = false; this.rig.invuln = 1.5; this.rig.hp = this.rig.maxHp;
    if (opts.atLift) this.rig.placeAt(LAYOUT.lift.x, LAYOUT.lift.z, Math.PI * 1.25);
    else this.rig.placeAt(LAYOUT.spawn.x, LAYOUT.spawn.z, Math.PI);
    this.base.refreshPads(true);
    this.base.liftAsked = true;     // nicht sofort wieder auslösen
    this.combo = 0; this.comboT = 0;
    this.buffs.coins = this.buffs.magnet = this.buffs.turbo = 0;
    this.audio.setWorld(index);
    this.audio.setIntensity(0);
    this.gfx.updateCamera(this.rig.pos, this.rig.heading, this.rig.vel, 0.016, true);
    this._checkQuest();
    this._targetT = 0;
    this.hud.refreshAll();
    this.emit('world', index);
  }

  // ---------- Ereignisse aus den Systemen ----------
  emit(type, data) {
    const q = this.quest;
    if (q) {
      if (q.t === 'mine' && type === 'break') this.qn++;
      else if (q.t === 'mineOre' && type === 'break' && data === q.ore) this.qn++;
      else if (q.t === 'deliver' && type === 'deliver') this.qn += data;
      else if (q.t === 'kill' && type === 'kill') this.qn++;
      else if (q.t === 'boss' && type === 'bossDead') this.qn = 1;
      this._checkQuest();
    }
    for (const fn of this.listeners) fn(type, data);
  }

  _questDone(q) {
    const prof = this.profile, w = this.worldIndex;
    switch (q.t) {
      case 'mine': case 'mineOre': case 'deliver': case 'kill': return this.qn >= q.n;
      case 'combo': return this.combo >= q.n;
      case 'upgrade': return prof.levels[q.id] >= q.level;
      case 'reach': { const z = this.world.zoneAt(this.rig.pos.x, this.rig.pos.z); return z === ZONE.B || z === ZONE.ARENA || prof.gate[w]; }
      case 'keys': return prof.keys[w].length >= q.n;
      case 'gate': return prof.gate[w];
      case 'boss': return this.qn >= 1 || this.boss.state === 'dead';
      default: return false;
    }
  }

  _checkQuest() {
    let advanced = false;
    while (this.quest && this._questDone(this.quest)) {
      this.qi++; this.qn = 0; advanced = true;
    }
    if (advanced) {
      this.profile.quest[this.worldIndex] = this.qi; this.profile.questN = 0;
      if (this.state === 'play') { this.audio.play('questStep'); this.hud.questPop(); }
      this._targetT = 0;
      this.save();
    }
    this.profile.questN = this.qn;
    this.hud.questDirty = true;
  }

  questProgress() {
    const q = this.quest, prof = this.profile, w = this.worldIndex;
    if (!q) return null;
    if (q.n && (q.t === 'mine' || q.t === 'mineOre' || q.t === 'deliver' || q.t === 'kill')) return [Math.min(this.qn, q.n), q.n];
    if (q.t === 'keys') return [prof.keys[w].length, q.n];
    if (q.t === 'combo') return [Math.min(this.combo, q.n), q.n];
    if (q.t === 'upgrade') return [prof.levels[q.id], q.level];
    return null;
  }

  // Wohin zeigt der Zielpfeil?
  _findTarget() {
    const q = this.quest, rig = this.rig, w = this.world, prof = this.profile, wi = this.worldIndex;
    const P = (x, z, kind) => ({ x, z, kind });
    const drop = P(LAYOUT.drop.x, LAYOUT.drop.z, 'drop');
    const oreNear = (pred) => { const i = w.nearest(rig.pos.x, rig.pos.z, pred, 34); if (i < 0) return null; const p = w.cellPos(i); return P(p.x, p.z, 'ore'); };
    const lvl = prof.levels.drill;
    const minable = (ty) => (ty === T.A || ty === T.B || ty === T.C || ty === T.GOLD) && w.ores[ty].minLevel <= lvl;
    if (rig.full) return drop;
    if (!q) return this.liftOpen && prof.maxWorld > wi ? null : null;
    switch (q.t) {
      case 'mine': return oreNear(minable);
      case 'mineOre': return oreNear((ty) => ty === q.ore);
      case 'combo': return oreNear((ty) => ty === T.A || ty === T.GOLD) || oreNear(minable);
      case 'deliver': return rig.cargoCount > 0 ? drop : oreNear(minable);
      case 'upgrade': {
        const pad = this.base.pads.find((p) => p.u.id === q.id);
        const left = this.base.padCost(pad) - (prof.paid[q.id] || 0);
        if (prof.coins >= left) return P(pad.x, pad.z, 'pad');
        if (prof.coins + this.pickups.coinValueOnGround() >= left) { const c = this.pickups.nearestCoin(rig.pos.x, rig.pos.z); if (c) return P(c.x, c.z, 'coin'); }
        if (rig.cargoCount >= rig.capacity * 0.7 || (rig.cargoCount > 0 && Math.hypot(rig.pos.x, rig.pos.z) < 12)) return drop;
        if (this.base.busy) return P(LAYOUT.tray.x, LAYOUT.tray.z + 0.6, 'coin');
        return oreNear(minable);
      }
      case 'reach': return oreNear((ty) => ty === T.WALL) || P(0, -LAYOUT.wall, 'ore');
      case 'kill': { const e = this.enemies.nearest(rig.pos.x, rig.pos.z, 60); return e ? P(e.x, e.z, 'enemy') : oreNear((ty, idx) => minable(ty) && w.zone[idx] === ZONE.B) || oreNear(minable); }
      case 'keys': { let best = null, bd = Infinity; for (const k of w.keyCells) { if (w.type[k.idx] !== T.KEY) continue; const d = (k.x - rig.pos.x) ** 2 + (k.z - rig.pos.z) ** 2; if (d < bd) { bd = d; best = k; } } return best ? P(best.x, best.z, 'key') : null; }
      case 'gate': return P(LAYOUT.gate.x, LAYOUT.gate.z1 + 0.5, 'gate');
      case 'boss': return P(this.boss.x, this.boss.z, 'boss');
      case 'lift': return P(LAYOUT.lift.x, LAYOUT.lift.z, 'lift');
      default: return null;
    }
  }

  onBlockBroken(idx, ty, o, x, z, cause) {
    const fx = this.fx, lowG = this.worldCfg.hazard.lowGravity ? 0.45 : 1;
    fx.chunks(x, 0.7, z, o.color, cause === 'boom' ? 2 : 3, 1, lowG);
    fx.dustBurst(x, 0.5, z, o.color, cause === 'boom' ? 2 : 4, 1);
    if (o.glow > 0.3) fx.sparks(x, 0.9, z, o.color, 4, 1);
    this._shake = Math.min(0.1, this._shake + 0.03);
    if (ORE(ty)) {
      this.combo++; this.comboT = TUNING.comboWindow;
      if (this.combo > this.wstats.bestCombo) this.wstats.bestCombo = this.combo;
      if (this.combo > this.profile.stats.bestCombo) this.profile.stats.bestCombo = this.combo;
      this.comboStep = Math.min(14, Math.floor(this.combo / 2));
      this.audio.play('break', { mat: o.mat, step: this.comboStep, vol: cause === 'boom' ? 0.6 : 1 });
      this.rig.addTurbo(0.75 * (1 + Math.min(1.5, this.combo / 40)));
      const mi = MILESTONES.indexOf(this.combo);
      if (mi >= 0) {
        this.audio.play('comboMilestone', { level: mi + 1 });
        this.hud.comboShout(t('combo' + (mi + 1)), mi);
        this.pickups.spawnCoins(x, 1, z, this.coinValue(this.world.ores[T.A].value * this.combo * 0.6), 4 + mi * 2, 1.4);
        this.gfx.addShake(0.15 + mi * 0.08);
      }
      this.profile.stats.blocks++; this.wstats.blocks++;
      if (ty === T.GEODE) {
        this.audio.play('geode');
        for (let k = 0; k < 10; k++) this.pickups.spawnOre(x, 1, z, [0xd9c9ff, 0x7df2ff, 0xff9af0][k % 3], o.value, 1.6);
        fx.flare(x, 1, z, 0xd9c9ff, 1200, 0.35);
      } else this.pickups.spawnOre(x, 0.8, z, o.color, o.value, cause === 'boom' ? 1.6 : 1);
      this.emit('break', ty);
    } else {
      this.audio.play('break', { mat: o.mat, step: 0, vol: 0.8, pitch: 0.8 });
      if (ty === T.TNT) this.world.pendingBooms.push({ x, z, t: 0.14 });
      else if (ty === T.KEY) this._onKey(idx, x, z);
      else if (ty === T.RELIC) this._onRelic(idx, x, z);
      else if (ty === T.WALL) { this.gfx.addShake(0.12); this._checkQuest(); }
    }
  }

  onExplosion(x, z, r) {
    this.fx.explosion(x, z, r);
    this.audio.play('explosion');
    this.world.explode(x, z, r);
    this.enemies.areaHit(x, z, r, this.rig.dps * 6);
    this.rig.addTurbo(8);
    this.emit('boom');
  }

  _onKey(idx, x, z) {
    const prof = this.profile, w = this.worldIndex;
    const k = this.world.keyCells.find((c) => c.idx === idx);
    if (!k || prof.keys[w].includes(k.n)) return;
    prof.keys[w].push(k.n);
    this.world.removeBeacon(k.beacon);
    this.audio.play('keyGet');
    this.fx.flare(x, 1.5, z, 0x3df5d0, 2200, 0.5);
    this.fx.ring(x, z, 0x3df5d0, 0.5, 5, 0.6);
    this.fx.sparks(x, 1, z, 0x3df5d0, 30, 1.8);
    this.hud.banner(t('keyFound', prof.keys[w].length), 'good');
    this.rig.addTurbo(30);
    this.emit('key');
    this.save();
  }

  _onRelic(idx, x, z) {
    const prof = this.profile, w = this.worldIndex;
    const k = this.world.relicCells.find((c) => c.idx === idx);
    if (!k || prof.relics[w].includes(k.n)) return;
    prof.relics[w].push(k.n);
    this.audio.play('relic');
    this.fx.flare(x, 1.5, z, 0xfff1a8, 2000, 0.6);
    this.fx.sparks(x, 1, z, 0xfff1a8, 26, 1.6);
    this.hud.banner(t('relicFound'), 'good');
    this.emit('relic');
    this.save();
  }

  onGateTouched() {
    const prof = this.profile, w = this.worldIndex;
    if (prof.gate[w]) return;
    if (prof.keys[w].length >= 3) {
      prof.gate[w] = true;
      this.world.openGate();
      this.audio.play('gateOpen');
      this.gfx.addShake(0.7);
      this.hud.banner(t('gateOpen'), 'good');
      this.emit('gate');
      this.save();
    } else if (this._gateMsg <= 0) {
      this._gateMsg = 3;
      this.audio.play('denied');
      this.hud.toast(t('gateNeedKeys'), 'warn');
    }
  }

  onEnemyKilled() {
    this.profile.stats.kills++; this.wstats.kills++;
    this.emit('kill');
  }

  onRigDestroyed() {
    const prof = this.profile, d = this.diff, rig = this.rig;
    prof.stats.deaths++;
    this.audio.play('destroyed');
    this.fx.explosion(rig.pos.x, rig.pos.z, 4, 0xff7a3a);
    this.fx.chunks(rig.pos.x, 1, rig.pos.z, 0xffb21a, 10, 1.6);
    this.hud.banner(t('destroyed'), 'danger');
    if (d.loseCargo && rig.cargoCount > 0) { rig.setCargo(0, 0, []); this.hud.toast(t('lostCargo'), 'bad'); }
    if (d.loseCoins > 0 && prof.coins > 0) { const lost = Math.floor(prof.coins * d.loseCoins); prof.coins -= lost; this.hud.toast(t('lostCoins', lost), 'bad'); this.hud.coinsDirty = true; }
    this.boss.retreat(d.bossHeal);
    this.hazards.clear();
    this.combo = 0;
    this.respawnT = 2.2;
    this.emit('destroyed');
  }

  _respawn() {
    const rig = this.rig;
    rig.dead = false; rig.hp = rig.maxHp; rig.invuln = 2;
    rig.placeAt(LAYOUT.spawn.x, LAYOUT.spawn.z, Math.PI);
    this.audio.play('respawn');
    this.fx.ring(rig.pos.x, rig.pos.z, 0x5dff9a, 0.5, 4, 0.5);
    this.gfx.updateCamera(rig.pos, rig.heading, rig.vel, 0.016, true);
    this.emit('respawn');
    this.save();
  }

  onLiftEntered() {
    if (this.state !== 'play') return;
    this.emit('lift');
    if (this.onLift) this.onLift();
  }

  collectOre(value, color) {
    this.rig.addCargo(value, color);
    this.audio.play('pickup', { step: Math.min(14, Math.floor((this.rig.cargoCount / this.rig.capacity) * 14)), vol: 0.6 });
    this.hud.cargoDirty = true;
  }

  // Münzwert mit allen dauerhaften und zeitweisen Boni
  coinValue(v) {
    const prof = this.profile;
    let relics = 0; for (const r of prof.relics) relics += r.length;
    return v * this.diff.coinBonus * (1 + relics * TUNING.relicBonus) * (this.buffs.coins > 0 ? 2 : 1);
  }

  addCoins(v, x, z, silent) {
    const prof = this.profile;
    prof.coins += v; prof.stats.earned += v; this.wstats.earned += v;
    this.hud.coinsDirty = true; this.hud.coinPulse();
    if (!silent && this.rigScreen) this.hud.coinFly(this.rigScreen.x, this.rigScreen.y);
    if (!silent) {
      this._coinStep = ((this._coinStep || 0) + 1) % 12;
      this.audio.play('coin', { step: this._coinStep, vol: 0.55 });
    }
    this.emit('coins', v);
  }

  scaledDamage(base) { return base * dmgScale(this.worldIndex) * this.diff.dmg; }

  collideSolids(pos, r) {
    for (const s of this.base.solids) this._push(pos, r, s.x, s.z, s.r);
    const b = this.boss;
    if (b.solid) this._push(pos, r, b.x, b.z, b.r);
    for (const p of b.pylons) if (p.on) this._push(pos, r, p.x, p.z, 0.7);
    const a = this.events.active;
    if (a && a.type === 'chest') this._push(pos, r, a.x, a.z, 0.7);
  }

  _push(pos, r, x, z, sr) {
    const dx = pos.x - x, dz = pos.z - z, d = Math.hypot(dx, dz), m = r + sr;
    if (d < m && d > 1e-4) { pos.x = x + (dx / d) * m; pos.z = z + (dz / d) * m; }
  }

  save() {
    const prof = this.profile, rig = this.rig;
    prof.cargo = [rig.cargoCount, Math.round(rig.cargoValue), rig.cargoColors.slice(0, 120)];
    prof.turbo = rig.turbo;
    // auch was schon abgeladen ist, aber noch in der Schmelze steckt
    prof.smelt = [this.base.queue, Math.round(this.base.queueValue * 100) / 100, Math.round(this.base.pending * 100) / 100];
    saveProfile(prof);
    this._saveT = 0;
  }

  restoreCargo() {
    const c = this.profile.cargo;
    if (c && c.length === 3) this.rig.setCargo(c[0], c[1], c[2] || []);
    this.rig.turbo = this.profile.turbo || 0;
    const s = this.profile.smelt;
    if (s && s.length === 3) { this.base.queue = Math.max(0, s[0] | 0); this.base.queueValue = Math.max(0, +s[1] || 0); this.base.pending = Math.max(0, +s[2] || 0); }
  }

  // ---------- Weltabschluss und Reise ----------
  // Welt als geschafft markieren und Belohnung vergeben. Liefert die Bilanz für die Einblendung.
  completeWorld() {
    const prof = this.profile, w = this.worldIndex, cfg = this.worldCfg;
    const first = !prof.done[w];
    let module = null;
    if (first) {
      prof.done[w] = true;
      prof.maxWorld = Math.max(prof.maxWorld, Math.min(WORLDS.length - 1, w + 1));
      if (cfg.module && !prof.modules.includes(cfg.module)) { prof.modules.push(cfg.module); module = cfg.module; }
      this.qi = this.quests.length; prof.quest[w] = this.qi;
    }
    this.rig.recalc();
    this.save();
    return { first, module, stats: { ...this.wstats }, world: w };
  }

  startNgPlus() {
    const prof = this.profile;
    prof.ngPlus++; prof.ngHard = true;
    prof.done = [false, false, false, false, false];
    prof.quest = [0, 0, 0, 0, 0]; prof.questN = 0;
    prof.keys = [[], [], [], [], []]; prof.gate = [false, false, false, false, false];
    prof.maxWorld = 0;
    prof.worldStats = prof.worldStats.map(() => ({ time: 0, blocks: 0, kills: 0, earned: 0, bestCombo: 0 }));
    this.save();
  }

  // Kleine Abfolge beim Reisen: einpacken, abfahren, ankommen. Schritte sind [Dauer, Funktion(k)].
  runSeq(steps, done) { this.seq = { steps, i: 0, t: 0, done }; this.state = 'seq'; this.input.enabled = false; }

  _stepSeq(dt) {
    const s = this.seq;
    const cur = s.steps[s.i];
    s.t += dt;
    const k = cur[0] > 0 ? Math.min(1, s.t / cur[0]) : 1;
    if (cur[1]) cur[1](k, dt);
    if (k >= 1) { s.i++; s.t = 0; if (s.i >= s.steps.length) { this.seq = null; this.state = 'play'; this.input.enabled = true; if (s.done) s.done(); } }
  }

  // ---------- Ablauf ----------
  step(dt, mx, mz, action) {
    const t0 = performance.now();
    this.time += dt;
    const rig = this.rig;
    if (this.state === 'seq') {
      this._stepSeq(dt);
      rig._visuals(dt, false, 0);
      this.base.update(dt, { ...rig, pos: rig.pos, dead: true, cargoCount: 0, speedNow: 9 });
      this.world.update(dt, rig.pos.x, rig.pos.z);
      this.logicMs = performance.now() - t0;
      return;
    }
    if (this.state !== 'play') { this.logicMs = 0; return; }
    this.playTime += dt;
    if (this.boss.active) this.fightTime += dt;
    this.profile.stats.time += dt; this.wstats.time += dt;
    this.achT = (this.achT || 0) - dt;
    if (this.achT <= 0) { this.achT = 2; for (const a of checkAchievements(this.profile)) { this.hud.toast(`${t('achGot')}: ${L(a.name)}`, 'good'); this.audio.play('relic', { vol: 0.5 }); } }

    if (this.auto) { const a = this.auto.think(dt); mx = a.x; mz = a.z; action = a.action; }
    const shop = this.base.shopPad;
    // Der Autopilot kauft, sobald er auf dem Feld steht (auch wenn ihn Gegner dort herumschubsen)
    let botPad = this.auto && this.auto.goal && this.auto.goal.kind === 'buy' ? this.base.padAt(rig.pos.x, rig.pos.z) : null;
    if (botPad && Math.abs(botPad.x - this.auto.goal.x) > 0.1) botPad = null;
    // … aber erst nach der Zeit, die ein Mensch zum Lesen und Drücken braucht
    this.botBuyT = botPad && this.profile.coins >= this.base.padLeft(botPad) ? (this.botBuyT || 0) + dt : 0;
    if (this.botBuyT > 2) { this.botBuyT = 0; this.base.buy(botPad); }
    else if (action && shop) this.base.buy(shop);
    else if (action) rig.startTurbo();
    rig.update(dt, mx, mz);
    if (rig.dead) { this.respawnT -= dt; if (this.respawnT <= 0) this._respawn(); }
    this.world.update(dt, rig.pos.x, rig.pos.z);
    this.pickups.update(dt, rig);
    this.enemies.update(dt, rig);
    this.boss.update(dt, rig);
    this.hazards.update(dt, rig);
    this.base.update(dt, rig);
    this.events.update(dt, rig);

    // Combo verfällt
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) { if (this.combo >= 10) this.audio.play('comboLost', { vol: 0.5 }); this.combo = 0; this.comboStep = 0; }
    }
    for (const k in this.buffs) if (this.buffs[k] > 0) this.buffs[k] = Math.max(0, this.buffs[k] - dt);
    if (this._gateMsg > 0) this._gateMsg -= dt;

    // Tor öffnet sich auch beim Näherkommen
    const G = LAYOUT.gate;
    if (!this.profile.gate[this.worldIndex] && this.profile.keys[this.worldIndex].length >= 3 && Math.abs(rig.pos.x - G.x) < 5 && Math.abs(rig.pos.z - G.z1) < 4.5) this.onGateTouched();

    // Ziele, die vom Ort abhängen
    this._qT = (this._qT || 0) - dt;
    if (this._qT <= 0) { this._qT = 0.25; const q = this.quest; if (q && (q.t === 'reach' || q.t === 'upgrade' || q.t === 'gate' || q.t === 'keys' || q.t === 'boss')) this._checkQuest(); }
    this._targetT -= dt;
    if (this._targetT <= 0) { this._targetT = 0.45; this.target = this._findTarget(); }

    // Musik folgt dem Geschehen
    const want = this.boss.active || rig.turboOn ? 2 : this.combo >= 12 || this.enemies.alive >= 3 || (this.events.active && this.events.active.type === 'wave') ? 1 : 0;
    if (want !== this._intensity) { this._intensity = want; this.audio.setIntensity(want); }

    this._saveT += dt;
    if (this._saveT > 8) this.save();
    this.logicMs = performance.now() - t0;
  }

  // Nur Darstellung: Kamera, Effekte, Umgebungspartikel
  frame(dt) {
    const rig = this.rig, gfx = this.gfx;
    if (this._shake > 0) { gfx.addShake(this._shake * dt * 6); this._shake = Math.max(0, this._shake - dt * 0.5); }
    const wantZoom = rig.turboOn ? 1.12 : this.boss.active ? 1.18 : 1;
    gfx.dynZoom += (wantZoom - gfx.dynZoom) * Math.min(1, dt * 2.5);
    const z = this.input.consumeZoom();
    if (z) gfx.userZoom = clamp(gfx.userZoom + z * 0.08, 0.8, 1.3);
    gfx.updateCamera(rig.pos, rig.heading, rig.vel, dt);
    this._ambient(dt);
    this.fx.update(dt);
    const s = gfx.toScreen(rig.pos.x, 0.8, rig.pos.z);
    this.input.setRigScreen(s.x, s.y);
    (this.rigScreen ||= { x: 0, y: 0 }).x = s.x; this.rigScreen.y = s.y;
    this.hud.update(dt);
  }

  // Schwebeteilchen je Welt: Staub, Funkeln, Glut, Schnee, Sternenstaub
  _ambient(dt) {
    if (this.worldIndex < 0) return;
    const id = this.worldCfg.id, rig = this.rig, fx = this.fx;
    const rate = { canyon: 5, crystal: 9, magma: 12, frost: 22, asteroid: 8 }[id] * this.gfx.particleScale;
    if (Math.random() > rate * dt) return;
    const x = rig.pos.x + (Math.random() - 0.5) * 30, z = rig.pos.z + (Math.random() - 0.5) * 24 - 3;
    if (id === 'canyon') fx.dust.emit(x, 0.3 + Math.random() * 2, z, 0.8, 0.1, 0.2, 2.5, 60, 0.95, 0.8, 0.6, 0.18, 0, 0.5);
    else if (id === 'crystal') fx.glow.emit(x, 0.5 + Math.random() * 3, z, 0, 0.25, 0, 2.2, 26, 0.7, 0.5, 1, 0.7, 0, -0.5);
    else if (id === 'magma') fx.glow.emit(x, 0.2, z, (Math.random() - 0.5) * 0.5, 1.5 + Math.random() * 1.5, 0, 2, 22, 1, 0.5, 0.15, 0.9, -0.2, -0.6);
    else if (id === 'frost') fx.dust.emit(x, 7, z, -1.2, -3.2, 0.6, 2.4, 34, 1, 1, 1, 0.75, 0, 0);
    else fx.glow.emit(x, 0.5 + Math.random() * 4, z, 0.15, 0.05, 0, 3, 18, 0.7, 0.9, 1, 0.6, 0, -0.3);
  }

  // Kurzfassung des Zustands (für Tests und den Autopiloten)
  snapshot() {
    const prof = this.profile, rig = this.rig;
    return {
      state: this.state, world: this.worldIndex, time: this.time, playTime: this.playTime,
      coins: prof.coins, levels: { ...prof.levels }, modules: prof.modules.slice(), done: prof.done.slice(), maxWorld: prof.maxWorld,
      quest: this.qi, questType: this.quest ? this.quest.t : null, questText: this.quest ? L(this.quest.text) : null, questN: this.qn,
      keys: prof.keys[this.worldIndex].length, gate: prof.gate[this.worldIndex],
      rig: { x: rig.pos.x, z: rig.pos.z, hp: rig.hp, maxHp: rig.maxHp, cargo: rig.cargoCount, cap: rig.capacity, turbo: rig.turbo, turboT: rig.turboT, dead: rig.dead, speed: rig.speedNow, invuln: rig.invuln, shieldUp: rig.shieldUp },
      combo: this.combo, enemies: this.enemies.alive, boss: { state: this.boss.state, hp: this.boss.hp, max: this.boss.maxHp },
      event: this.events.active ? this.events.active.type : null, events: this.events.log.length,
      target: this.target, logicMs: this.logicMs, fps: this.gfx.fps, calls: this.gfx.info.calls, tris: this.gfx.info.triangles,
      stats: { ...prof.stats }, difficulty: prof.settings.difficulty, quality: this.gfx.quality,
      oreLeft: this.world ? this.world._countOre() : 0, liftOpen: !!this.liftOpen,
    };
  }
}

export { MODULES, UPGRADES, STATS, valueScale };
