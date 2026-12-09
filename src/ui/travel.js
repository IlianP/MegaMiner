// Reise zwischen den Welten: einpacken, abfahren, Bilanz, ankommen, ausrollen.
// Nichts wird zurückgesetzt – der Rover fährt mit allem, was er hat, in die nächste Welt.
import { WORLDS, LAYOUT, MODULES } from '../config.js';
import { t, L } from '../i18n.js';
import { iconSvg } from '../icons.js';
import { lerp, smooth, angleDiff } from '../util.js';
import { statsHtml, css } from './menus.js';

// Höhenlage der Welten: Canyon an der Oberfläche, darunter Höhle und Magma, darüber Gipfel und Asteroid
const ALT = [0, -1, -2, 1, 2];
const SUMMARY_SECONDS = 6;

export class Travel {
  constructor(app) {
    this.app = app;
    this.el = document.getElementById('travel');
    this.busy = false;
    this._timers = [];
    this.lastDuration = 0;
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      app.audio.play('uiClick');
      if (this._onButton) this._onButton(b.dataset.a);
    });
  }

  get speed() { return this.app.fast ? 0.08 : 1; }

  _after(sec, fn) { const id = setTimeout(fn, sec * 1000 * this.speed); this._timers.push(id); return id; }

  // Vom Lift ausgelöst
  onLift() {
    const app = this.app, g = app.game, w = g.worldIndex;
    if (this.busy) return;
    const q = g.quest;
    if (q && q.t === 'lift') {
      const res = g.completeWorld();
      if (w >= WORLDS.length - 1) this.go(w, res, true);
      else this.go(w + 1, res);
    } else {
      app.setPaused(true);
      app.menus.worldMap();
    }
  }

  // Fahrt in die Welt `to`. summary: Ergebnis von completeWorld() oder null. finale: Abspann zeigen.
  go(to, summary, finale = false) {
    if (this.busy) return;
    const app = this.app, g = app.game, rig = g.rig, from = g.worldIndex;
    this.busy = true;
    this._t0 = performance.now();
    app.setPaused(false);
    const up = finale ? true : ALT[to] > ALT[from];
    const rocket = from === 4 || to === 4;
    const mode = rocket ? 'rocket' : from === 2 && up ? 'eruption' : 'lift';
    const Lf = LAYOUT.lift;
    const sp = this.speed;
    const sx = rig.pos.x, sz = rig.pos.z, h0 = rig.heading;
    app.audio.stopLoops();

    g.runSeq([
      // auf die Plattform rollen
      [0.45 * sp, (k) => {
        const e = smooth(k);
        rig.pos.x = lerp(sx, Lf.x, e); rig.pos.z = lerp(sz, Lf.z, e);
        rig.heading = h0 + angleDiff(h0, Math.PI) * e;
        if (k === 0 || !this._started) { this._started = true; app.audio.play(mode === 'lift' ? 'liftStart' : 'rocket'); }
      }],
      // abfahren
      [0.6 * sp, (k, dt) => {
        if (!this._shown) { this._shown = true; this._open(to, up, mode); }
        rig.pos.y = up ? k * k * 12 : -k * k * 3.4;
        if (up) { for (let i = 0; i < 3; i++) g.fx.ember(Lf.x + (Math.random() - 0.5) * 2, rig.pos.y + 0.2, Lf.z + (Math.random() - 0.5) * 2, mode === 'eruption' ? 0xff5a1f : 0xffd060, 4); g.gfx.addShake(dt * 3); }
        else if (Math.random() < 0.5) g.fx.smoke(Lf.x + (Math.random() - 0.5) * 3, 0.2, Lf.z + (Math.random() - 0.5) * 3, g.dustColor, 120, 0.6);
      }],
    ], () => {
      this._started = false; this._shown = false;
      g.state = 'idle'; g.input.enabled = false;
      app.hud.show(false);
      if (finale) this._credits(to, summary);
      else if (summary && summary.first) this._summary(to, summary, up);
      else this._after(0.5, () => this._arrive(to, up));
    });
  }

  _open(to, up, mode) {
    const el = this.el, W = WORLDS[to];
    el.className = up ? 'up' : '';
    el.style.setProperty('--tc', css(W.pal.bg));
    el.innerHTML = `<div class="lines"></div><div class="gauge" id="travel-gauge"></div><div id="travel-body"></div>`;
    void el.offsetWidth;
    el.classList.add('on');
    // Höhen- bzw. Tiefenmesser läuft, solange die Fahrt dauert
    const gauge = el.querySelector('#travel-gauge');
    const base = Math.abs(ALT[this.app.game.worldIndex]) * 400;
    const t0 = performance.now();
    clearInterval(this._gauge);
    this._gauge = setInterval(() => {
      const s = (performance.now() - t0) / 1000;
      const v = Math.round(base + s * (mode === 'rocket' ? 2600 : 140));
      gauge.textContent = `${up ? t('altitude') : t('depth')} ${v.toLocaleString(document.documentElement.lang)} m`;
    }, 60);
  }

  // Gamepad auf der Bilanz und im Abspann: Stick wählt, A bestätigt
  pad(what) {
    const btns = [...this.el.querySelectorAll('button')];
    if (!btns.length || !this._onButton) return;
    const i = Math.max(0, btns.indexOf(document.activeElement));
    if (what === 'ok') btns[i].click();
    else if (what !== 'back') btns[(i + (what === 'down' ? 1 : -1) + btns.length) % btns.length].focus({ preventScroll: true });
  }

    _body(html) { const b = this.el.querySelector('#travel-body'); if (b) b.innerHTML = html; return b; }

  _summary(to, res, up) {
    const app = this.app, W = WORLDS[res.world];
    const mod = res.module ? MODULES[res.module] : null;
    app.audio.play('questDone');
    this._body(`<div class="card wide">
      <div class="kicker">${t('worldDone')}</div>
      <h2>${L(W.name)}</h2>
      ${statsHtml(res.stats)}
      ${mod ? `<div class="module">${iconSvg(res.module)}<div><div class="kicker">${t('newModule')}</div><b>${L(mod.name)}</b><small>${L(mod.desc)}</small></div></div>` : ''}
      <button class="btn primary go" data-a="go">${t('nextStop')}: ${L(WORLDS[to].name)}<i id="go-bar"></i></button>
    </div>`);
    if (mod) this._after(0.9, () => app.audio.play('moduleGet'));
    app.input.menu = true;
    const btn = this.el.querySelector('[data-a="go"]');
    if (app.input.device !== 'touch') btn.focus({ preventScroll: true });
    // Der Knopf läuft von selbst ab, damit die Reise nie hängen bleibt
    const bar = this.el.querySelector('#go-bar');
    bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: SUMMARY_SECONDS * 1000 * this.speed, fill: 'forwards' });
    let done = false;
    const next = () => { if (done) return; done = true; this._onButton = null; this._arrive(to, up); };
    this._onButton = next;
    this._after(SUMMARY_SECONDS, next);
  }

  _credits(to, res) {
    const app = this.app, prof = app.profile;
    const mod = res && res.module ? MODULES[res.module] : null;
    app.audio.play('questDone');
    this._body(`<div class="card wide">
      <div class="kicker">${t('worldDone')}</div>
      <h2>${t('creditsTitle')}</h2>
      <p>${t('creditsText')}</p>
      <h3>${t('totalStats')}</h3>
      ${statsHtml(prof.stats, true)}
      ${mod ? `<div class="module">${iconSvg(res.module)}<div><div class="kicker">${t('newModule')}</div><b>${L(mod.name)}</b><small>${L(mod.desc)}</small></div></div>` : ''}
      <div class="row"><button class="btn good" data-a="ng">${t('ngPlus')}</button><button class="btn ghost" data-a="keep">${t('keepPlaying')}</button></div>
      <p class="note">${t('ngPlusInfo')}</p>
    </div>`);
    if (mod) this._after(0.9, () => app.audio.play('moduleGet'));
    app.input.menu = true;
    const first = this.el.querySelector('[data-a="keep"]');
    if (app.input.device !== 'touch') first.focus({ preventScroll: true });
    this._onButton = (a) => {
      if (a !== 'ng' && a !== 'keep') return;
      this._onButton = null;
      if (a === 'ng') { app.game.startNgPlus(); this._arrive(0, false); }
      else this._arrive(to, false);
    };
    if (app.fast) this._after(4, () => { if (this._onButton) this._onButton('keep'); });
  }

  _arrive(to, up) {
    const app = this.app, g = app.game, rig = g.rig, W = WORLDS[to], Lf = LAYOUT.lift;
    const firstVisit = !g.profile.done[to] && (g.profile.quest[to] || 0) === 0;
    app.input.menu = false;
    g.loadWorld(to, { atLift: true, keepProgress: to === g.profile.world });
    g.state = 'idle';
    // Wer nach oben gefahren ist, kommt von unten an – und umgekehrt
    const y0 = up ? -3.4 : 12;
    rig.pos.y = y0; rig.group.position.y = y0;
    this._body(`<div class="arrive"><div class="kicker">${t('world')} ${to + 1}/${WORLDS.length}</div><h1>${L(W.name)}</h1><p>${L(W.tagline)}</p></div>`);
    app.audio.play('worldIntro', { world: to });
    this._after(0.9, () => {
      this.el.classList.remove('on');
      clearInterval(this._gauge);
      this._after(0.45, () => { this.el.className = 'hidden'; this.el.innerHTML = ''; });
      app.hud.show(true);
      const ox = Lf.x - 3.4, oz = Lf.z + 2.6;
      g.runSeq([
        [0.7 * this.speed, (k) => {
          const e = 1 - (1 - k) * (1 - k);
          rig.pos.y = lerp(y0, 0, e);
          if (k >= 1) { rig.pos.y = 0; g.fx.ring(Lf.x, Lf.z, W.pal.accent, 0.6, 4.5, 0.5); g.fx.dustBurst(Lf.x, 0.3, Lf.z, g.dustColor, 14, 2); g.gfx.addShake(0.35); app.audio.play('impact', { vol: 0.6 }); }
        }],
        [0.6 * this.speed, (k) => {
          const e = smooth(k);
          rig.pos.x = lerp(Lf.x, ox, e); rig.pos.z = lerp(Lf.z, oz, e);
          rig.heading = Math.atan2(ox - Lf.x, oz - Lf.z);
          rig.speedNow = 5;
        }],
      ], () => {
        rig.pos.y = 0;
        g.base.liftAsked = true;
        app.hud.banner(t('welcomeBack', L(W.name)), 'good');
        if (firstVisit && to > 0) app.hud.toast(t('richStart'), 'good');
        g.save();
        this.busy = false;
        this.lastDuration = (performance.now() - this._t0) / 1000;
        g.emit('arrived', to);
      });
    });
  }
}
