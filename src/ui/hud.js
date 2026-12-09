// Anzeigen im Spiel: Ziel, Leben, Fracht, Münzen, Turbo, Combo, Zielpfeil, Meldungen.
// Schreibt nur ins DOM, wenn sich ein Wert geändert hat.
import { TUNING, MODULES, LAYOUT, upgradeEffect } from '../config.js';
import { fmt } from '../util.js';
import { t, L } from '../i18n.js';
import { iconSvg, COIN_SVG } from '../icons.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.game = null;
    this.el = $('hud');
    this.coinsDirty = this.cargoDirty = this.questDirty = true;
    this.device = 'mouse';
    this._c = {};                  // zuletzt geschriebene Werte
    this._shown = 0;               // angezeigter Münzstand (zählt hoch)
    this._toasts = [];
    this._hintT = 0; this._moved = 0;
    this._bannerT = 0; this._hurtT = 0; this._shoutT = 0; this._comboHit = 0;
    this.q = {
      box: $('quest'), label: $('quest-label'), prog: $('quest-prog'), text: $('quest-text'), bar: $('quest-bar'),
      hp: $('hp-bar'), hpTxt: $('hp-txt'), hpRow: $('hp-bar').closest('.meter'),
      cargo: $('cargo-bar'), cargoTxt: $('cargo-txt'), cargoRow: $('cargo-bar').closest('.meter'),
      keys: $('keys'), mods: $('mods'), buffs: $('buffs'),
      coins: $('coins'), coinsN: $('coins-n'),
      boss: $('boss'), bossName: $('boss-name'), bossBar: $('boss-bar'),
      banner: $('banner'), chip: $('event-chip'), chipName: $('event-name'), chipBar: $('event-bar'),
      toasts: $('toasts'), combo: $('combo'), comboN: $('combo-n'), shout: $('combo-shout'),
      arrow: $('arrow'), arrowI: $('arrow').querySelector('i'), arrowD: $('arrow-d'),
      arrow2: $('arrow2'), arrow2I: $('arrow2').querySelector('i'), arrow2D: $('arrow2-d'),
      shop: $('shop'), shopName: $('shop-name'), shopLv: $('shop-lv'), shopDesc: $('shop-desc'), shopFx: $('shop-fx'), shopBuy: $('shop-buy'), shopCost: $('shop-cost'), shopKey: $('shop-key'),
      smeltbar: $('smeltbar'), sbFill: $('sb-fill'), rigbars: $('rigbars'), rbHp: $('rb-hp'), rbHpN: $('rb-hp-n'), rbCargo: $('rb-cargo'),
      turbo: $('btn-turbo'), turboLabel: $('turbo-label'), turboKey: $('turbo-key'),
      hint: $('hint'), hurt: $('hurt'), mute: $('btn-mute'), pause: $('btn-pause'),
    };
    $('hp-ico').innerHTML = iconSvg('heart');
    $('cargo-ico').innerHTML = iconSvg('cargo');
    $('coin-ico').innerHTML = COIN_SVG;
    $('turbo-ico').innerHTML = iconSvg('bolt');
    this.q.pause.innerHTML = iconSvg('pause');
    this.setMuted(false);
  }

  show(v) { this.el.classList.toggle('hidden', !v); }

  setMuted(m) { this.q.mute.innerHTML = iconSvg(m ? 'mute' : 'sound'); }

  setDevice(d) {
    this.device = d;
    this._c.turboKey = null;
    this._hintT = 5;
    this._setHint();
  }

  _setHint() {
    const key = { touch: 'hintTouch', mouse: 'hintMouse', keyboard: 'hintKeys', gamepad: 'hintPad' }[this.device] || 'hintMouse';
    this.q.hint.textContent = t(key);
  }

  // Nach Sprach- oder Weltwechsel alles neu schreiben
  refreshAll() {
    this._c = {};
    this.coinsDirty = this.cargoDirty = this.questDirty = true;
    this.q.turboLabel.textContent = t('turbo');
    this._setHint();
    if (this.game && this.game.profile) this._shown = this.game.profile.coins;
  }

  toast(text, cls = '') {
    const box = this.q.toasts;
    // Gleiche Meldung nicht stapeln
    for (const o of this._toasts) if (o.text === text && o.t > 0.6) return;
    const el = document.createElement('div');
    el.className = 'toast ' + cls; el.textContent = text;
    box.appendChild(el);
    this._toasts.push({ el, t: 2.6, text });
    while (this._toasts.length > 3) { const o = this._toasts.shift(); o.el.remove(); }
  }

  banner(text, cls = '') {
    const b = this.q.banner;
    b.className = '';
    void b.offsetWidth;            // Animation neu starten
    b.textContent = text;
    b.className = 'on ' + cls;
    this._bannerT = 2.6;
  }

  bossBar(show, name, frac) {
    const q = this.q;
    if (this._c.boss !== show) { this._c.boss = show; q.boss.classList.toggle('hidden', !show); }
    if (!show) return;
    if (name) q.bossName.textContent = name;
    if (frac !== undefined) q.bossBar.style.width = (frac * 100).toFixed(1) + '%';
  }

  eventTimer(type, frac) {
    const q = this.q;
    const on = !!type;
    if (this._c.chip !== type) {
      this._c.chip = type; q.chip.classList.toggle('hidden', !on);
      if (on) q.chipName.textContent = t({ gold: 'chipGold', chest: 'chipChest', wave: 'chipWave', fall: 'chipFall', drone: 'chipDrone' }[type] || 'chipGold');
    }
    if (on) q.chipBar.style.width = (frac * 100).toFixed(0) + '%';
  }

  hurtFlash() { this.q.hurt.classList.add('on'); this._hurtT = 0.12; }

  coinPulse() {
    if (this._pulseT > 0) return;
    this._pulseT = 0.25; this.q.coins.classList.add('pulse');
  }

  // Eine Münze fliegt vom Rover zur Münzanzeige (höchstens acht gleichzeitig)
  coinFly(x, y) {
    if ((this._flying || 0) >= 8 || this.el.classList.contains('hidden') || document.hidden) return;
    const now = performance.now();
    if (now - (this._lastFly || 0) < 70) return;
    this._lastFly = now;
    const to = this.q.coins.getBoundingClientRect();
    const el = document.createElement('i');
    el.className = 'coin-fly';
    (this._fxLayer ||= document.getElementById('fx-layer')).appendChild(el);
    this._flying = (this._flying || 0) + 1;
    const dx = to.left + to.height * 0.5 - x, dy = to.top + to.height * 0.5 - y;
    const anim = el.animate([
      { transform: `translate(${x}px, ${y}px) scale(0.6)`, opacity: 0.2 },
      { transform: `translate(${x + dx * 0.35}px, ${y + dy * 0.35 - 46}px) scale(1.15)`, opacity: 1, offset: 0.35 },
      { transform: `translate(${x + dx}px, ${y + dy}px) scale(0.7)`, opacity: 0.9 },
    ], { duration: 420, easing: 'cubic-bezier(0.3, 0, 0.6, 1)' });
    const done = () => { el.remove(); this._flying--; };
    anim.onfinish = done; anim.oncancel = done;
  }

  comboShout(text) {
    const s = this.q.shout;
    s.textContent = text; s.classList.remove('on'); void s.offsetWidth; s.classList.add('on');
    this._shoutT = 1.6;
  }

  questPop() {
    const b = this.q.box;
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  }

  _set(key, value, fn) { if (this._c[key] !== value) { this._c[key] = value; fn(value); } }

  update(dt) {
    const g = this.game, q = this.q;
    if (!g || g.worldIndex < 0) return;
    const prof = g.profile, rig = g.rig;

    // Münzen zählen sichtbar hoch
    if (this._shown !== prof.coins) {
      const d = prof.coins - this._shown;
      this._shown = Math.abs(d) < 1 ? prof.coins : this._shown + d * Math.min(1, dt * 9);
    }
    this._set('coins', fmt(Math.round(this._shown)), (v) => { q.coinsN.textContent = v; });
    if (this._pulseT > 0) { this._pulseT -= dt; if (this._pulseT <= 0) q.coins.classList.remove('pulse'); }

    // Leben und Fracht
    const hpF = Math.max(0, rig.hp / rig.maxHp);
    this._set('hp', Math.round(hpF * 200), (v) => { q.hp.style.width = v / 2 + '%'; });
    this._set('hpTxt', Math.ceil(Math.max(0, rig.hp)), (v) => { q.hpTxt.textContent = v; });
    this._set('hpLow', hpF < 0.3 && !rig.dead, (v) => { q.hpRow.classList.toggle('low', v); q.hurt.classList.toggle('low', v); });
    const cF = Math.min(1, rig.cargoCount / rig.capacity);
    this._set('cargo', Math.round(cF * 200), (v) => { q.cargo.style.width = v / 2 + '%'; });
    this._set('cargoTxt', rig.cargoCount + '/' + rig.capacity, (v) => { q.cargoTxt.textContent = v; });
    this._set('cargoFull', rig.full, (v) => { q.cargoRow.classList.toggle('full', v); });
    if (this._hurtT > 0) { this._hurtT -= dt; if (this._hurtT <= 0) q.hurt.classList.remove('on'); }

    // Ziel
    const quest = g.quest;
    const n = g.quests.length;
    this._set('qLabel', quest ? `${t('goal')} ${g.qi + 1}/${n}` : t('done'), (v) => { q.label.textContent = v; });
    this._set('qText', quest ? L(quest.text) : t(g.worldIndex >= 4 ? 'freePlayLast' : 'freePlay'), (v) => { q.text.textContent = v; });
    const pr = g.questProgress();
    this._set('qProg', pr ? `${fmt(pr[0])}/${fmt(pr[1])}` : '', (v) => { q.prog.textContent = v; });
    this._set('qBar', pr ? Math.round((pr[0] / pr[1]) * 100) : -1, (v) => { q.bar.parentNode.classList.toggle('none', v < 0); q.bar.style.width = Math.max(0, v) + '%'; });

    // Schlüsselsteine, Module, Verstärkungen
    const keys = prof.keys[g.worldIndex].length;
    const showKeys = !prof.gate[g.worldIndex] && (keys > 0 || (quest && (quest.t === 'keys' || quest.t === 'gate')));
    this._set('keys', showKeys ? keys : -1, (v) => {
      q.keys.classList.toggle('hidden', v < 0);
      if (v >= 0) q.keys.innerHTML = [0, 1, 2].map((i) => iconSvg('key', i < v ? 'on' : '')).join('');
    });
    this._set('mods', prof.modules.join(','), (v) => {
      q.mods.classList.toggle('hidden', !v);
      q.mods.innerHTML = prof.modules.map((m) => `<span title="${L(MODULES[m].name)}">${iconSvg(m)}</span>`).join('');
    });
    const b = g.buffs;
    const bk = `${Math.ceil(b.coins)}|${Math.ceil(b.magnet)}|${Math.ceil(b.turbo)}`;
    this._set('buffs', bk, () => {
      let h = '';
      if (b.coins > 0) h += `<span class="buff">×2 ${Math.ceil(b.coins)}s</span>`;
      if (b.magnet > 0) h += `<span class="buff">${iconSvg('magnet')} ${Math.ceil(b.magnet)}s</span>`;
      if (b.turbo > 0) h += `<span class="buff">${iconSvg('bolt')} ${Math.ceil(b.turbo)}s</span>`;
      q.buffs.innerHTML = h;
    });

    // Combo
    const combo = g.combo;
    this._set('comboOn', combo >= 3 || this._shoutT > 0, (v) => { q.combo.classList.toggle('on', v); });
    if (combo >= 3) this._set('combo', combo, (v) => { q.comboN.textContent = '×' + v; q.comboN.classList.add('hit'); this._comboHit = 0.14; });
    if (this._comboHit > 0) { this._comboHit -= dt; if (this._comboHit <= 0) q.comboN.classList.remove('hit'); }
    if (this._shoutT > 0) { this._shoutT -= dt; if (this._shoutT <= 0) { q.shout.textContent = ''; q.shout.classList.remove('on'); } }

    // Turbo-Knopf
    const active = rig.turboOn;
    const p = active ? rig.turboT / TUNING.turboTime : Math.min(1, rig.turbo / TUNING.turboNeed);
    this._set('turboP', Math.round(p * 100), (v) => { q.turbo.style.setProperty('--p', v / 100); });
    this._set('turboState', active ? 'active' : rig.turbo >= TUNING.turboNeed ? 'ready' : '', (v) => { q.turbo.classList.toggle('active', v === 'active'); q.turbo.classList.toggle('ready', v === 'ready'); });
    this._set('turboKey', this.device, (v) => { q.turboKey.textContent = v === 'keyboard' ? t('keySpace') : v === 'mouse' ? t('keyRmb') : v === 'gamepad' ? 'A' : ''; });

    // Zielpfeil kreist um den Rover und zeigt zum nächsten Schritt; ein zweiter, kleinerer zeigt zum laufenden Ereignis
    const playing = !rig.dead && g.state === 'play';
    const point = (tg, el, elI, elD, key, radius, label) => {
      let show = false;
      if (tg && playing) {
        const dx = tg.x - rig.pos.x, dz = tg.z - rig.pos.z, dist = Math.hypot(dx, dz);
        if (dist > 3.4) {
          const a = g.gfx.toScreen(rig.pos.x, 0.8, rig.pos.z), bb = g.gfx.toScreen(tg.x, 0.8, tg.z);
          let sx = bb.x - a.x, sy = bb.y - a.y;
          if (bb.behind) { sx = -sx; sy = -sy; }
          const sl = Math.hypot(sx, sy) || 1;
          const R = Math.min(g.gfx.w, g.gfx.h) * radius;
          el.style.transform = `translate(${(a.x + (sx / sl) * R).toFixed(1)}px, ${(a.y + (sy / sl) * R).toFixed(1)}px)`;
          elI.style.rotate = Math.atan2(sx, -sy).toFixed(3) + 'rad';
          this._set(key + 'D', label + Math.round(dist), (v) => { elD.textContent = v + ' m'; });
          show = true;
        }
      }
      this._set(key, show, (v) => { el.classList.toggle('hidden', !v); });
    };
    point(g.target, q.arrow, q.arrowI, q.arrowD, 'arrow', 0.19, '');
    const ev = g.events.active;
    point(ev && ev.x !== undefined ? ev : null, q.arrow2, q.arrow2I, q.arrow2D, 'arrow2', 0.27, ev ? t({ gold: 'chipGold', chest: 'chipChest', drone: 'chipDrone' }[ev.type] || 'chipGold') + ' ' : '');

    // Kauf-Fenster: erklärt die nächste Stufe mit Zahlen, gekauft wird per Knopf oder Aktionstaste
    const pad = playing ? g.base.shopPad : null;
    const lv = pad ? prof.levels[pad.u.id] : 0, left = pad ? g.base.padLeft(pad) : 0, can = pad ? prof.coins >= left : false;
    this._set('shop', pad ? `${pad.u.id}|${lv}|${fmt(left)}|${can}|${this.device}|${can ? '' : fmt(left - prof.coins)}` : '', (v) => {
      q.shop.classList.toggle('hidden', !v);
      if (!v) return;
      q.shopName.textContent = L(pad.u.name);
      q.shopLv.textContent = `${t('lv')} ${lv} → ${lv + 1}`;
      q.shopDesc.textContent = t('shop_' + pad.u.id);
      q.shopFx.innerHTML = upgradeEffect(pad.u.id, lv).map(([k, a, b, u]) => `<div><span>${t(k)}</span><b>${a}${u} → <em>${b}${u}</em></b></div>`).join('');
      q.shopCost.innerHTML = can ? `${t('buy')} · ${COIN_SVG} ${fmt(left)}` : `${t('missing', fmt(left - prof.coins))}`;
      q.shopBuy.classList.toggle('off', !can);
      q.shopKey.textContent = !can ? '' : this.device === 'keyboard' ? t('keySpace') : this.device === 'mouse' ? t('keyRmb') : this.device === 'gamepad' ? 'A' : '';
    });

    // Leben und Ladung über dem Rover
    this._set('rigbars', playing, (v) => { q.rigbars.classList.toggle('hidden', !v); });
    if (playing) {
      const s = g.gfx.toScreen(rig.pos.x, 3.3, rig.pos.z);
      q.rigbars.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y - 6).toFixed(1)}px)`;
      this._set('rbHp', Math.round(hpF * 100), (v) => { q.rbHp.style.width = v + '%'; });
      this._set('rbHpN', Math.ceil(Math.max(0, rig.hp)), (v) => { q.rbHpN.textContent = v; });
      this._set('rbCargo', Math.round(cF * 100), (v) => { q.rbCargo.style.width = v + '%'; });
      this._set('rbFull', rig.full, (v) => { q.rbCargo.parentNode.classList.toggle('full', v); });
      this._set('rbCalm', hpF > 0.999, (v) => { q.rigbars.classList.toggle('calm', v); });
    }

    // Fortschritt der Schmelze: füllt sich, während der abgelieferte Schub eingeschmolzen wird
    const base = g.base, smelting = playing && base.queue > 0 && base.batch > 0;
    this._set('smeltbar', smelting, (v) => { q.smeltbar.classList.toggle('hidden', !v); });
    if (smelting) {
      const s = g.gfx.toScreen(LAYOUT.smelter.x, 5.2, LAYOUT.smelter.z);
      q.smeltbar.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
      this._set('sbFill', Math.round((1 - base.queue / base.batch) * 100), (v) => { q.sbFill.style.width = v + '%'; });
    }

    // Steuerhinweis: am Anfang und kurz nach einem Gerätewechsel
    if (g.state === 'play') {
      this._moved += rig.speedNow * dt;
      if (this._hintT > 0) this._hintT -= dt;
    }
    this._set('hint', g.state === 'play' && (this._moved < 14 || this._hintT > 0), (v) => { q.hint.classList.toggle('on', v); });

    // Meldungen altern
    for (let i = this._toasts.length - 1; i >= 0; i--) {
      const o = this._toasts[i]; o.t -= dt;
      if (o.t <= 0) { o.el.remove(); this._toasts.splice(i, 1); }
    }
    if (this._bannerT > 0) { this._bannerT -= dt; if (this._bannerT <= 0) q.banner.className = ''; }
    this.coinsDirty = this.cargoDirty = this.questDirty = false;
  }
}
