// Autopilot: spielt das Spiel über dieselbe Eingabe wie ein Mensch (Richtung + Turbo).
// Dient den Tests und dem Abstimmen der Spielwerte. Er sieht nur, was auch der Spieler sieht:
// das aktuelle Ziel, die Blöcke, Gegner und Warnmarkierungen.
import { GRID, LAYOUT, T, TUNING, worldTier } from '../config.js';
import { cx, cz, ci, cj } from './world.js';

const W = GRID.W, H = GRID.H, N = W * H;
const WEIGHT = { drill: 0.7, cargo: 0.85, speed: 1, smelter: 1, armor: 1.1, magnet: 1.25 };
const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

export class Autopilot {
  constructor(game) {
    this.g = game;
    this.out = { x: 0, z: 0, action: false };
    this.cost = new Float32Array(N);
    this.dist = new Float32Array(N);
    this.prev = new Int32Array(N);
    this.hk = new Float32Array(N * 8); this.hi = new Int32Array(N * 8); this.hn = 0;
    this.path = []; this.pi = 0; this.pathT = 0; this.pathGoal = -1;
    this.goal = null; this.decT = 0;
    this.healing = false; this.unloading = false; this.shopping = false;
    this.stuckT = 0; this.sideT = 0; this.sideX = 0; this.sideZ = 0;
    this.mode = '';
    // Rückschläge im Bosskampf: Nach einer Zerstörung oder einem Anlauf ohne Fortschritt rüstet er erst auf.
    this.setbacks = 0; this.needUp = false; this.upGoal = 0; this.lastRetreat = 1;
    game.on((type) => {
      if (type === 'destroyed') this._setback();
      else if (type === 'world') { this.setbacks = 0; this.needUp = false; this.lastRetreat = 1; }
      else if (type === 'bossDead') { this.needUp = false; this.lastRetreat = 1; }
    });
    this.clumsy = false;             // weicht nicht aus und stellt sich Gegnern nicht (zum Prüfen der Gefahr)
  }

  _setback() {
    const g = this.g;
    this.setbacks++;
    if (g.quest && g.quest.t === 'boss') { this.needUp = true; this.upGoal = g.profile.levels.drill + 1; }
    this.lastRetreat = 1;
  }

  // ---------- Entscheiden ----------
  // Kaufregel wie ein umsichtiger Spieler: Bohrer zuerst, die anderen Aufrüstungen bleiben dicht dahinter.
  _wantPad() {
    const g = this.g, prof = g.profile, q = g.quest, base = g.base;
    const left = (pad) => base.padCost(pad) - (prof.paid[pad.u.id] || 0);
    const lag = (id) => (id === 'cargo' ? 1 : 2);
    let questPad = null, goalLv = 0;
    if (q && q.t === 'upgrade' && prof.levels[q.id] < q.level) { questPad = base.pads.find((p) => p.u.id === q.id); goalLv = q.level; }
    // Nach Niederlagen rüstet er weiter auf, so wie es ein Spieler täte
    const drill = prof.levels.drill, cap = Math.max(6 + 5 * worldTier(g.worldIndex) + this.setbacks, this.needUp ? this.upGoal : 0);
    let best = null, bs = Infinity;
    for (const pad of base.pads) {
      if (pad === questPad) continue;
      const id = pad.u.id, lv = prof.levels[id], l = left(pad);
      if (l > prof.coins) continue;
      if (id === 'drill') { if (lv >= cap) continue; }
      else if (questPad) { if (lv >= goalLv - lag(id)) continue; }
      else if (lv >= drill + 1 - lag(id)) continue;
      const s = l * WEIGHT[id];
      if (s < bs) { bs = s; best = pad; }
    }
    if (best) return best;
    if (questPad && prof.coins >= left(questPad)) return questPad;
    return null;
  }

  // Was die Fracht ungefähr einbringt
  _cargoWorth() { const g = this.g; return g.coinValue(g.rig.cargoValue); }

  _questNeed() {
    const g = this.g, prof = g.profile, q = g.quest;
    if (!q || q.t !== 'upgrade' || prof.levels[q.id] >= q.level) return 0;
    const pad = g.base.pads.find((p) => p.u.id === q.id);
    return g.base.padCost(pad) - (prof.paid[q.id] || 0);
  }

  _decide() {
    const g = this.g, rig = g.rig, prof = g.profile, w = g.world, q = g.quest;
    const x = rig.pos.x, z = rig.pos.z;
    const G = (gx, gz, kind, stopR = 0, direct = false) => { this.goal = { x: gx, z: gz, kind, stopR, direct }; this.mode = kind; };
    const hpF = rig.hp / rig.maxHp;
    const dBase = Math.hypot(x, z);
    if (this.needUp && prof.levels.drill >= this.upGoal) this.needUp = false;
    // Im Kampf zählt nur der Boss; wer erst aufrüsten will, spielt normal weiter
    const inFight = g.boss.active && !this.needUp;

    // Reparieren, wenn es eng wird
    if (this.healing) { if (hpF > 0.92) this.healing = false; }
    else if (hpF < (inFight ? Math.min(0.6, Math.max(0.3, 2.3 * g.scaledDamage(20) / rig.maxHp)) : 0.4)) {
      this.healing = true;
      if (inFight) {
        // Rückzug aus dem Bosskampf: Hat der Anlauf kaum etwas gebracht, wird erst aufgerüstet
        const f = g.boss.hp / g.boss.maxHp;
        if (f > this.lastRetreat - 0.1) this._setback(); else this.lastRetreat = f;
      }
    }
    if (this.healing) return G(1.5, 1.2, 'heal', 0.7);

    // Gegner in der Nähe: zudrehen und fräsen (von vorn sind sie harmlos)
    const e = g.enemies.nearest(x, z, inFight ? 4.5 : 7);
    if (e && !this.clumsy && dBase > LAYOUT.baseR + 1) return G(e.x, e.z, 'enemy', 0, true);

    // Abladen
    const worth = this._cargoWorth(), need = this._questNeed();
    if (rig.full) this.unloading = true;
    else if (rig.cargoCount > 0 && !inFight) {
      if (need > 0 && prof.coins + g.pickups.coinValueOnGround() + worth >= need && rig.cargoCount >= Math.min(20, rig.capacity * 0.3)) this.unloading = true;
      else if (dBase < 12 && rig.cargoCount >= rig.capacity * 0.5) this.unloading = true;
      else if (q && q.t === 'deliver') this.unloading = true;
    }
    if (rig.cargoCount === 0) this.unloading = false;
    if (this.unloading) return G(LAYOUT.drop.x, LAYOUT.drop.z, 'unload', 0.8);

    // Münzen an der Basis einsammeln
    if (dBase < 14 && !inFight) {
      const c = g.pickups.nearestCoin(x, z, 16);
      if (c && Math.hypot(c.x, c.z) < 15) return G(c.x, c.z, 'coins');
      if (g.base.busy) return G(LAYOUT.tray.x + 0.4, LAYOUT.tray.z + 1.1, 'wait', 0.6);
    }

    // Einkaufen: Zielkauf von überall, andere Käufe nur, wenn die Basis nah ist
    const pad = this._wantPad();
    if (pad && (inFight ? dBase < (this.mode === 'buy' ? 14 : 9) : dBase < 16 || (need > 0 && prof.coins >= need))) return G(pad.x, pad.z, 'buy', 0.5);

    // Truhe mitnehmen, wenn sie nah ist
    const a = g.events.active;
    if (a && a.type === 'chest' && !inFight && Math.hypot(a.x - x, a.z - z) < 22) return G(a.x, a.z, 'chest');

    // Bosskampf: erst Pylonen, dann der Boss
    if (q && q.t === 'boss' && !this.needUp) {
      const b = g.boss;
      if (b.shielded) { let best = null, bd = Infinity; for (const p of b.pylons) if (p.on) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = p; } } if (best) return G(best.x, best.z, 'pylon'); }
      return G(b.x, b.z, 'boss');
    }
    if (q && q.t === 'lift') return G(LAYOUT.lift.x, LAYOUT.lift.z, 'lift', 0.9);
    if (!q) return G(1.5, 1.2, 'idle', 0.7);

    // Goldrausch nutzen
    if (a && a.type === 'gold') { const i = w.nearest(x, z, (ty) => ty === T.GOLD, 30); if (i >= 0) { const p = w.cellPos(i); return G(p.x, p.z, 'ore'); } }

    // Sonst dem Zielpfeil folgen
    const tg = this.needUp ? null : g._findTarget();
    if (tg) {
      const stop = tg.kind === 'drop' ? 0.8 : tg.kind === 'pad' ? 0.5 : tg.kind === 'lift' ? 0.9 : 0;
      return G(tg.x, tg.z, tg.kind, stop, tg.kind === 'enemy');
    }
    const lvl = prof.levels.drill;
    const i = w.nearest(x, z, (ty) => (ty === T.A || ty === T.B || ty === T.C) && w.ores[ty].minLevel <= lvl, 40);
    if (i >= 0) { const p = w.cellPos(i); return G(p.x, p.z, 'ore'); }
    return G(0, 3, 'idle', 1);
  }

  // ---------- Wegsuche (Dijkstra über die Zellkarte) ----------
  _buildCost() {
    const g = this.g, w = g.world, rig = g.rig, lvl = g.profile.levels.drill;
    const type = w.type, hp = w.hp, floor = w.floor, ores = w.ores, cost = this.cost;
    const k = (rig.maxSpeed * 0.55) / rig.dps;
    for (let idx = 0; idx < N; idx++) {
      const ty = type[idx];
      let c = 1;
      if (ty !== T.EMPTY) {
        const o = ores[ty];
        if (o.hp === Infinity) c = Infinity;
        else if (lvl < o.minLevel) c = 40 + hp[idx] * k * 33;
        else c = 1 + hp[idx] * k;
      } else if (floor[idx] === 1) c = 9;
      cost[idx] = c;
    }
    // Abstand zu Unpassierbarem halten
    for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
      const idx = j * W + i;
      if (cost[idx] < 30) continue;
      for (const [di, dj] of NB) { const n = idx + dj * W + di; if (cost[n] < 30) cost[n] += 1.6; }
    }
    // Die Schmelze steht im Weg
    const S = LAYOUT.smelter, si = ci(S.x), sj = cj(S.z);
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) if (di * di + dj * dj <= 10) cost[(sj + dj) * W + si + di] += 25;
  }

  _push(key, idx) {
    const hk = this.hk, hi = this.hi;
    let n = this.hn++;
    while (n > 0) { const p = (n - 1) >> 1; if (hk[p] <= key) break; hk[n] = hk[p]; hi[n] = hi[p]; n = p; }
    hk[n] = key; hi[n] = idx;
  }

  _pop() {
    const hk = this.hk, hi = this.hi;
    const top = hi[0], key = hk[--this.hn], idx = hi[this.hn];
    let n = 0;
    for (;;) {
      let c = n * 2 + 1;
      if (c >= this.hn) break;
      if (c + 1 < this.hn && hk[c + 1] < hk[c]) c++;
      if (hk[c] >= key) break;
      hk[n] = hk[c]; hi[n] = hi[c]; n = c;
    }
    hk[n] = key; hi[n] = idx;
    return top;
  }

  _plan(sx, sz, gx, gz) {
    const w = this.g.world;
    const s = w.idxAt(sx, sz), e = w.idxAt(gx, gz);
    this.path.length = 0; this.pi = 0;
    if (s < 0 || e < 0) return;
    this._buildCost();
    const cost = this.cost, dist = this.dist, prev = this.prev;
    if (!(cost[e] < 1e9)) cost[e] = 1;
    dist.fill(Infinity); prev.fill(-1);
    this.hn = 0; dist[s] = 0; this._push(0, s);
    const cap = this.hk.length - 16;
    while (this.hn > 0) {
      const d = this.hk[0], u = this._pop();
      if (d > dist[u]) continue;
      if (u === e) break;
      const ui = u % W, uj = (u / W) | 0;
      for (const [di, dj, len] of NB) {
        const vi = ui + di, vj = uj + dj;
        if (vi < 0 || vj < 0 || vi >= W || vj >= H) continue;
        const v = vj * W + vi, cv = cost[v];
        if (!(cv < 1e9)) continue;
        // nicht schräg an einer Ecke vorbei
        if (di && dj && (!(cost[uj * W + vi] < 30) || !(cost[vj * W + ui] < 30))) continue;
        const nd = d + cv * len;
        if (nd < dist[v] && this.hn < cap) { dist[v] = nd; prev[v] = u; this._push(nd, v); }
      }
    }
    if (prev[e] < 0 && e !== s) return;
    for (let c = e; c >= 0; c = prev[c]) { this.path.push(c); if (c === s) break; }
    this.path.reverse();
  }

  // ---------- Fahren ----------
  think(dt) {
    const g = this.g, rig = g.rig, out = this.out;
    out.x = 0; out.z = 0; out.action = false;
    if (rig.dead || g.state !== 'play') { this.path.length = 0; this.goal = null; return out; }
    const x = rig.pos.x, z = rig.pos.z;

    this.decT -= dt;
    if (this.decT <= 0 || !this.goal) { this.decT = 0.25; this._decide(); }
    const goal = this.goal;
    const dx = goal.x - x, dz = goal.z - z, dGoal = Math.hypot(dx, dz);

    // Turbo: wenn er bereit ist und es etwas zu fräsen gibt
    if (rig.turbo >= TUNING.turboNeed && !rig.turboOn && (rig.drilling || g.boss.active)) out.action = true;

    let mx = 0, mz = 0, mag = 1;
    if (goal.stopR > 0 && dGoal < goal.stopR) {
      mag = 0;
    } else if (goal.direct || dGoal < 2.4) {
      mx = dx; mz = dz;
      if (goal.stopR > 0) mag = Math.min(1, Math.max(0.3, dGoal / 2.5));
    } else {
      this.pathT -= dt;
      const gi = g.world.idxAt(goal.x, goal.z);
      if (this.pathT <= 0 || gi !== this.pathGoal || this.pi >= this.path.length - 1) { this.pathT = 0.45; this.pathGoal = gi; this._plan(x, z, goal.x, goal.z); }
      const p = this.path;
      if (p.length > 1) {
        const d2 = (c) => { const px = cx(c % W) - x, pz = cz((c / W) | 0) - z; return px * px + pz * pz; };
        while (this.pi < p.length - 1 && d2(p[this.pi + 1]) <= d2(p[this.pi])) this.pi++;
        const c = p[Math.min(p.length - 1, this.pi + 2)];
        mx = cx(c % W) - x; mz = cz((c / W) | 0) - z;
        if (this.pi + 2 >= p.length - 1) { mx = dx; mz = dz; }
      } else { mx = dx; mz = dz; }
      if (goal.stopR > 0) mag = Math.min(1, Math.max(0.35, dGoal / 2.5));
    }
    let m = Math.hypot(mx, mz);
    if (m > 1e-4) { mx /= m; mz /= m; } else { mx = 0; mz = 0; }

    // Warnmarkierungen ausweichen
    const th = g.hazards.threat(x, z);
    if (th && !this.clumsy) {
      const tm = Math.hypot(th.x, th.z) || 1;
      mx = mx * 0.3 + (th.x / tm); mz = mz * 0.3 + (th.z / tm);
      m = Math.hypot(mx, mz) || 1; mx /= m; mz /= m; mag = 1;
    }

    // Festgefahren? Kurz seitlich ausbrechen.
    if (mag > 0.2 && rig.speedNow < 0.5 && !rig.drilling) this.stuckT += dt; else this.stuckT = Math.max(0, this.stuckT - dt * 2);
    if (this.stuckT > 0.9) {
      this.stuckT = 0; this.sideT = 0.6;
      const a = Math.random() * Math.PI * 2;
      this.sideX = Math.cos(a); this.sideZ = Math.sin(a);
      this.pathT = 0;
    }
    if (this.sideT > 0) { this.sideT -= dt; mx = this.sideX; mz = this.sideZ; mag = 1; }

    out.x = mx * mag; out.z = mz * mag;
    return out;
  }
}
