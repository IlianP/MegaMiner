// Menüs: Titel, Pause mit Einstellungen, Weltkarte, Abspann. Alles in einem Overlay,
// bedienbar mit Finger, Maus, Tastatur (Pfeile, Enter, Esc) und Gamepad.
import { WORLDS, DIFFICULTY } from '../config.js';
import { t, L, getLang } from '../i18n.js';
import { iconSvg } from '../icons.js';
import { fmt } from '../util.js';

export const css = (c) => '#' + c.toString(16).padStart(6, '0');

const QUALITIES = [['auto', 'qAuto'], ['low', 'qLow'], ['med', 'qMed'], ['high', 'qHigh']];
const DIFF_NOTE = { easy: 'diffEasy', normal: 'diffNormal', hard: 'diffHard' };

export function fmtTime(s) {
  s = Math.floor(s);
  const m = Math.floor(s / 60), h = Math.floor(m / 60);
  return h > 0 ? `${h}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function statsHtml(st, withDeaths) {
  const cell = (v, k) => `<div class="stat"><b>${v}</b><small>${t(k)}</small></div>`;
  return `<div class="stats">${cell(fmtTime(st.time), 'stTime')}${cell(fmt(st.blocks), 'stBlocks')}${cell(fmt(st.kills), 'stEnemies')}${cell(fmt(st.earned), 'stCoins')}${cell('×' + st.bestCombo, 'stCombo')}${withDeaths ? cell(st.deaths, 'stDeaths') : ''}</div>`;
}

export class Menus {
  constructor(app) {
    this.app = app;
    this.el = document.getElementById('overlay');
    this.kind = null;
    this.el.addEventListener('click', (e) => this._click(e));
    this.el.addEventListener('input', (e) => this._input(e));
    window.addEventListener('keydown', (e) => { if (this.kind && !e.mmHandled) { e.mmHandled = true; this._key(e); } });
  }

  get open() { return this.kind !== null; }

  _show(kind, html) {
    this.kind = kind;
    this.el.className = kind === 'title' ? 'title' : '';
    this.el.innerHTML = html;
    this.app.onMenu(true, kind);
    const first = this.el.querySelector('.btn.primary') || this.el.querySelector('button');
    if (first && this.app.input.device !== 'touch') first.focus({ preventScroll: true });
    this.el.scrollTop = 0;
  }

  close() {
    if (!this.kind) return;
    const kind = this.kind;
    this.kind = null;
    this.el.className = 'hidden';
    this.el.innerHTML = '';
    this.app.onMenu(false, kind);
  }

  // ---------- Bausteine ----------
  _seg(key, items, cur) {
    return `<div class="seg" data-set="${key}">${items.map(([v, label]) => `<button data-v="${v}" class="${v === cur ? 'on' : ''}" aria-pressed="${v === cur}">${label}</button>`).join('')}</div>`;
  }

  _diffSeg() {
    const s = this.app.profile.settings;
    return `${this._seg('difficulty', Object.keys(DIFFICULTY).map((k) => [k, L(DIFFICULTY[k].name)]), s.difficulty)}<div class="note" id="diff-note">${t(DIFF_NOTE[s.difficulty])}</div>`;
  }

  _settings() {
    const s = this.app.profile.settings;
    const slider = (key, label) => `<label class="slider"><span>${label}</span><input type="range" min="0" max="100" step="5" value="${Math.round(s[key] * 100)}" data-set="${key}" aria-label="${label}"></label>`;
    return `<div class="set-grid"><div>
        <h3>${t('difficulty')}</h3>${this._diffSeg()}
        <h3>${t('quality')}</h3>${this._seg('quality', QUALITIES.map(([v, k]) => [v, t(k)]), s.quality)}
      </div><div>
        <h3>${t('music')} · ${t('sfx')}</h3>${slider('music', t('music'))}${slider('sfx', t('sfx'))}
        <h3>${t('language')}</h3>${this._seg('lang', [['de', 'Deutsch'], ['en', 'English']], getLang())}
        ${document.fullscreenEnabled ? `<button class="btn ghost" data-a="fs" style="margin-top:.8em">${iconSvg('fullscreen')} ${t('fullscreen')}</button>` : ''}
      </div></div>`;
  }

  // ---------- Ansichten ----------
  title() {
    const app = this.app, has = app.hasSave;
    const hint = { touch: 'hintTouch', mouse: 'hintMouse', keyboard: 'hintKeys', gamepad: 'hintPad' }[app.input.device] || 'hintMouse';
    this._show('title', `<div class="title-box">
      <div class="logo">Mega<span>Miner</span></div>
      <div class="sub">${t('subtitle')}</div>
      <button class="btn primary" data-a="play">${has ? t('continue') : t('play')}</button>
      ${has ? '' : this._diffSeg()}
      <div class="row" id="title-row">
        <button class="btn ghost" data-a="settings">${t('settings')}</button>
        ${has ? `<button class="btn ghost" data-a="new">${t('newGame')}</button>` : ''}
      </div>
      <div class="title-hint">${t(hint)}</div>
    </div>`);
  }

  pause() {
    this._show('pause', `<div class="card wide">
      <h2>${t('paused')}</h2>
      <button class="btn primary" data-a="resume">${t('resume')}</button>
      ${this._settings()}
      <div class="row" style="margin-top:1em"><button class="btn ghost" data-a="title">${t('toTitle')}</button></div>
    </div>`);
  }

  settings() {
    this._show('settings', `<div class="card wide">
      <h2>${t('settings')}</h2>
      ${this._settings()}
      <div class="row" style="margin-top:1em"><button class="btn primary" data-a="back">${t('close')}</button></div>
    </div>`);
  }

  worldMap() {
    const app = this.app, prof = app.profile, cur = app.game.worldIndex;
    const cards = WORLDS.map((W, i) => {
      const locked = i > prof.maxWorld, here = i === cur;
      const state = locked ? `${iconSvg('lock')} ${t('locked')}` : here ? `${iconSvg('flag')} ${t('current')}` : prof.done[i] ? `${iconSvg('check')} ${t('done')}` : L(W.tagline);
      return `<button class="wcard${locked ? ' locked' : ''}${here ? ' sel' : ''}" data-w="${i}" ${locked || here ? 'disabled' : ''} style="--c1:${css(W.pal.accent)};--c2:${css(W.pal.ground2)}">
        <span class="num">${t('world').toUpperCase()} ${i + 1}</span><b>${L(W.name)}</b>
        <small>${state}</small><small>${iconSvg('relic')} ${t('relics')} ${prof.relics[i].length}/3</small></button>`;
    }).join('');
    this._show('map', `<div class="card wide">
      <h2>${t('worldMap')}</h2><p>${t('chooseWorld')}</p>
      <div class="worlds">${cards}</div>
      <p class="note">${t('relicsInfo')}</p>
      <div class="row"><button class="btn ghost" data-a="stay">${t('stay')}</button>${prof.done[WORLDS.length - 1] ? `<button class="btn good" data-a="ng">${t('ngPlus')}</button>` : ''}</div>
      ${prof.done[WORLDS.length - 1] ? `<p class="note">${t('ngPlusInfo')}</p>` : ''}
    </div>`);
  }

  // ---------- Bedienung ----------
  _click(e) {
    const app = this.app;
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    app.audio.unlock();
    app.audio.play('uiClick');
    const seg = b.closest('.seg');
    if (seg) { this._set(seg.dataset.set, b.dataset.v, seg); return; }
    if (b.dataset.w !== undefined) { const w = +b.dataset.w; this.close(); app.travel.go(w, null); return; }
    switch (b.dataset.a) {
      case 'play': app.startGame(); break;
      case 'resume': app.resume(); break;
      case 'settings': this.settings(); break;
      case 'back': this.title(); break;
      case 'title': app.toTitle(); break;
      case 'stay': app.resume(); break;
      case 'ng': this.close(); app.game.startNgPlus(); app.travel.go(0, null); break;
      case 'fs': app.toggleFullscreen(); break;
      case 'new': {
        const row = document.getElementById('title-row');
        row.innerHTML = `<span style="align-self:center;font-weight:800;text-shadow:0 2px 5px #000">${t('newGameAsk')}</span><button class="btn ghost" data-a="new-yes">${t('yes')}</button><button class="btn ghost" data-a="new-no">${t('no')}</button>`;
        row.querySelector('[data-a="new-no"]').focus({ preventScroll: true });
        break;
      }
      case 'new-yes': app.newGame(); break;
      case 'new-no': this.title(); break;
      default: break;
    }
  }

  _set(key, v, seg) {
    const app = this.app, s = app.profile.settings;
    if (key === 'lang') { app.setLanguage(v); this._again(); return; }
    s[key] = v;
    for (const x of seg.children) { const on = x.dataset.v === v; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }
    if (key === 'difficulty') { const n = document.getElementById('diff-note'); if (n) n.textContent = t(DIFF_NOTE[v]); }
    app.applySettings();
  }

  _input(e) {
    const el = e.target, key = el.dataset && el.dataset.set;
    if (!key || el.type !== 'range') return;
    const app = this.app;
    app.profile.settings[key] = +el.value / 100;
    app.applySettings();
    if (key === 'sfx') app.audio.play('coin', { step: Math.round(+el.value / 9) });
  }

  // Ansicht nach einem Sprachwechsel neu aufbauen
  _again() {
    const k = this.kind;
    if (k === 'title') this.title(); else if (k === 'pause') this.pause(); else if (k === 'settings') this.settings(); else if (k === 'map') this.worldMap();
  }

  _focusables() { return [...this.el.querySelectorAll('button:not([disabled]), input')]; }

  move(dir) {
    const list = this._focusables();
    if (!list.length) return;
    let i = list.indexOf(document.activeElement);
    i = i < 0 ? 0 : (i + dir + list.length) % list.length;
    list[i].focus({ preventScroll: false });
  }

  activate() { const a = document.activeElement; if (a && this.el.contains(a) && a.click) a.click(); }

  back() {
    const k = this.kind;
    if (k === 'pause' || k === 'map') this.app.resume();
    else if (k === 'settings') this.title();
  }

  _key(e) {
    const range = document.activeElement && document.activeElement.type === 'range';
    if (e.code === 'ArrowDown' || (e.code === 'ArrowRight' && !range)) { this.move(1); e.preventDefault(); }
    else if (e.code === 'ArrowUp' || (e.code === 'ArrowLeft' && !range)) { this.move(-1); e.preventDefault(); }
    else if (e.code === 'Escape') { this.back(); e.preventDefault(); }
  }
}
