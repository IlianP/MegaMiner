// Menüs: Titel, Pause mit Einstellungen, Weltkarte, Abspann. Alles in einem Overlay,
// bedienbar mit Finger, Maus, Tastatur (Pfeile, Enter, Esc) und Gamepad.
import { WORLDS, DIFFICULTY, GRID, T, ZONE } from '../config.js';
import { ACHIEVEMENTS, achieved, worlds } from '../achievements.js';
import { t, L, getLang } from '../i18n.js';
import { iconSvg } from '../icons.js';
import { fmt } from '../util.js';
import { slotInfos, activeSlot, setActiveSlot, lockSaves, exportSlot, importSlot, clearProfile } from '../save.js';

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
      <div class="row"><button class="btn ghost" data-a="saves">${t('saves')}</button><button class="btn ghost" data-a="achs">${t('achs')}</button></div>
      <div class="title-hint">${t(hint)}</div>
    </div>`);
  }

  saves(msg = '') {
    const infos = slotInfos(), cur = activeSlot();
    const time = (s) => { const m = Math.floor(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} h`; };
    const cards = infos.map((f, i) => `<div class="slot${i === cur ? ' sel' : ''}">
        <div class="slot-head"><b>${t('slot')} ${i + 1}</b><small>${i === cur ? t('slotActive') : ''}</small>${f ? `<button class="btn ghost icon" data-a="slot-delete" data-s="${i}" aria-label="${t('slotDelete')}" title="${t('slotDelete')}">${iconSvg('trash')}</button>` : ''}</div>
        ${f ? `<div class="slot-info"><span>${t('worldsOpen', f.world + 1)}${f.ngPlus ? ` · NG+${f.ngPlus}` : ''}</span><span>${t('playTime')} ${time(f.time)}</span><span>${t('coinsN', fmt(f.coins))} · ${t('drillLv', f.drill)} · ${iconSvg('relic')} ${f.relics}/15</span></div>`
          : `<div class="slot-info"><span>${t('slotEmpty')}</span></div>`}
        <div class="row">
          ${i === cur ? '' : `<button class="btn ghost" data-a="slot-load" data-s="${i}">${f ? t('slotLoad') : t('slotNew')}</button>`}
          ${f ? `<button class="btn ghost" data-a="slot-export" data-s="${i}">${t('slotExport')}</button>` : ''}
          <button class="btn ghost" data-a="slot-import" data-s="${i}" data-full="${f ? 1 : 0}">${t('slotImport')}</button>
        </div>
      </div>`).join('');
    this._show('saves', `<div class="card wide">
      <h2>${t('saves')}</h2>
      <p class="note">${msg || t('savesInfo')}</p>
      <div class="slots">${cards}</div>
      <input type="file" id="slot-file" accept=".json,application/json" hidden>
      <div class="row" style="margin-top:1em"><button class="btn primary" data-a="back">${t('close')}</button></div>
    </div>`);
  }

  // Zweiter Tipp bestätigt Löschen oder Überschreiben
  _confirm(b, key) {
    if (b.dataset.sure) return true;
    b.dataset.sure = '1'; b.textContent = t(key); b.classList.add('warn');
    return false;
  }

  _slotAction(b) {
    const app = this.app, s = +b.dataset.s, cur = activeSlot();
    switch (b.dataset.a) {
      case 'slot-load': lockSaves(); setActiveSlot(s); location.reload(); break;
      case 'slot-export': {
        const text = exportSlot(s); if (!text) break;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        a.download = `megaminer-spielstand-${s + 1}.json`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        break;
      }
      case 'slot-import': {
        if (b.dataset.full === '1' && !this._confirm(b, 'slotOverwriteAsk')) break;
        const inp = document.getElementById('slot-file');
        inp.onchange = async () => {
          const file = inp.files && inp.files[0]; if (!file) return;
          const good = importSlot(s, await file.text());
          if (good && s === cur) { lockSaves(); location.reload(); return; }
          this.saves(t(good ? 'importOk' : 'importBad'));
        };
        inp.value = ''; inp.click();
        break;
      }
      case 'slot-delete':
        if (!this._confirm(b, 'slotDeleteAsk')) break;
        clearProfile(s);
        if (s === cur) { lockSaves(); location.reload(); } else this.saves();
        break;
      default: break;
    }
  }

  pause() {
    this._show('pause', `<div class="card wide">
      <h2>${t('paused')}</h2>
      ${this._settings()}
      <div class="row" style="margin-top:1em">
        <button class="btn ghost" data-a="achs">${t('achs')}</button>
        ${this._visionRelic() ? `<button class="btn ghost" data-a="vision">${iconSvg('relic')} ${t('vision')}</button>` : ''}
        <button class="btn ghost" data-a="title">${t('toTitle')}</button>
      </div>
      <button class="btn primary" data-a="resume" style="margin-top:.8em">${t('resume')}</button>
      <button class="linky" data-a="diag">${t('diag')}</button>
    </div>`);
  }

  // ---------- Erfolge und Statistik ----------
  achievements() {
    const prof = this.app.profile, s = prof.stats;
    const from = this.kind === 'pause' || this._achFrom === 'pause' ? 'pause' : 'title';
    this._achFrom = from;
    const time = (sec) => { const m = Math.floor(sec / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
    const relics = prof.relics.reduce((n, r) => n + r.length, 0);
    const cells = [[t('playTime'), time(s.time)], [t('stBlocks'), fmt(s.blocks)], [t('stKills'), fmt(s.kills)], [t('stEarned'), fmt(Math.round(s.earned))],
      [t('stCombo'), s.bestCombo], [t('stDeaths'), s.deaths], [t('relics'), `${relics}/15`], [t('stWorlds'), prof.ngPlus ? `${worlds(prof)} · ${t('round', prof.ngPlus + 1)}` : `${worlds(prof)}/5`]];
    const got = ACHIEVEMENTS.filter((a) => achieved(a, prof)).length;
    const list = ACHIEVEMENTS.map((a) => {
      const ok = achieved(a, prof), v = ok ? a.goal : Math.min(a.goal, a.val(prof));
      return `<div class="ach${ok ? ' got' : ''}"><b>${L(a.name)}</b><small>${L(a.text)}</small><em>${ok ? iconSvg('check') : `${fmt(Math.floor(v))}/${fmt(a.goal)}`}</em><i style="width:${Math.round(v / a.goal * 100)}%"></i></div>`;
    }).join('');
    this._show('achs', `<div class="card wide">
      <h2>${t('achs')} <small style="font-size:.6em;color:var(--dim)">${got}/${ACHIEVEMENTS.length}</small></h2>
      <div class="stats">${cells.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
      <div class="achs">${list}</div>
      <div class="row" style="margin-top:1em"><button class="btn primary" data-a="achs-back">${t('close')}</button></div>
    </div>`);
  }

  // ---------- Relikt-Vision: ein Ausschnitt der Umgebung als Rätsel, ohne Pfeil ----------
  _visionRelic() {
    const g = this.app.game, w = g.world;
    if (!w || g.state === 'idle') return null;
    const found = this.app.profile.relics[g.worldIndex];
    return w.relicCells.find((c) => !found.includes(c.n)) || null;
  }

  vision() {
    const k = this._visionRelic();
    if (!k) { this.pause(); return; }
    const g = this.app.game, w = g.world, W = GRID.W, H = GRID.H, N = 9, px = 36;
    const zone = w.zone[k.idx] === ZONE.A ? 'visionA' : 'visionB';
    this._show('vision', `<div class="card">
      <h2>${t('vision')}</h2>
      <p>${t('visionInfo')}</p>
      <canvas class="vision" id="vision-c" width="${N * px}" height="${N * px}"></canvas>
      <p class="note">${t(zone)}</p>
      <div class="row"><button class="btn primary" data-a="vision-back">${t('close')}</button></div>
    </div>`);
    // Das Relikt liegt irgendwo im Bild, nicht in der Mitte – der Versatz ist je Relikt fest
    const i0 = (k.idx % W) - 2 - (k.idx * 7 + k.n * 3) % 5, j0 = ((k.idx / W) | 0) - 2 - (k.idx * 13 + k.n * 5) % 5;
    const c = document.getElementById('vision-c').getContext('2d');
    const pal = WORLDS[g.worldIndex].pal;
    c.fillStyle = css(pal.ground2); c.fillRect(0, 0, N * px, N * px);
    const near = (i, j) => { for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const tt = w.type[(j + b) * W + i + a]; if (tt && tt !== T.RELIC) return tt; } return T.A; };
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
      const i = i0 + a, j = j0 + b;
      if (i < 0 || j < 0 || i >= W || j >= H) continue;
      let tt = w.type[j * W + i];
      if (tt === T.RELIC) tt = near(i, j);       // das Relikt selbst verrät die Vision nicht
      if (!tt) continue;
      const o = w.ores[tt]; if (!o) continue;
      const x = a * px, y = b * px;
      c.fillStyle = css(o.color); c.fillRect(x + 2, y + 2, px - 4, px - 4);
      c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(x + 2, y + 2, px - 4, 5);
      c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(x + 2, y + px - 8, px - 4, 6);
    }
    const v = c.createRadialGradient(N * px / 2, N * px / 2, N * px * 0.25, N * px / 2, N * px / 2, N * px * 0.72);
    v.addColorStop(0, 'rgba(20,10,40,0)'); v.addColorStop(1, 'rgba(20,10,40,0.85)');
    c.fillStyle = v; c.fillRect(0, 0, N * px, N * px);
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
    if (b.dataset.a && b.dataset.a.startsWith('slot-')) { this._slotAction(b); return; }
    switch (b.dataset.a) {
      case 'saves': this.saves(); break;
      case 'achs': this.achievements(); break;
      case 'diag': {
        const text = app.diagnose(), done = (ok) => { b.textContent = t(ok ? 'diagOk' : 'diagBad'); if (!ok) { const ta = document.createElement('textarea'); ta.className = 'diag'; ta.readOnly = true; ta.value = text; b.after(ta); ta.focus(); ta.select(); } };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => done(true), () => done(false)); else done(false);
        break;
      }
      case 'achs-back': { const f = this._achFrom; this._achFrom = null; if (f === 'pause') this.pause(); else this.title(); break; }
      case 'vision': this.vision(); break;
      case 'vision-back': this.pause(); break;
      case 'play': app.startGame(); break;
      case 'resume': app.resume(); break;
      case 'settings': this.settings(); break;
      case 'back': this.title(); break;
      case 'title': app.toTitle(); break;
      case 'stay': app.resume(); break;
      case 'ng': this.close(); app.game.startNgPlus(); app.travel.go(0, null); break;
      case 'fs': app.toggleFullscreen(); break;
      case 'new': {
        const free = slotInfos().findIndex((f) => !f);
        if (free >= 0) { app.newGame(free); break; }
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
    if (k === 'title') this.title(); else if (k === 'pause') this.pause(); else if (k === 'settings') this.settings(); else if (k === 'map') this.worldMap(); else if (k === 'saves') this.saves(); else if (k === 'achs') this.achievements(); else if (k === 'vision') this.vision();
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
    else if (k === 'settings' || k === 'saves') this.title();
    else if (k === 'vision') this.pause();
    else if (k === 'achs') { const f = this._achFrom; this._achFrom = null; if (f === 'pause') this.pause(); else this.title(); }
  }

  _key(e) {
    const range = document.activeElement && document.activeElement.type === 'range';
    if (e.code === 'ArrowDown' || (e.code === 'ArrowRight' && !range)) { this.move(1); e.preventDefault(); }
    else if (e.code === 'ArrowUp' || (e.code === 'ArrowLeft' && !range)) { this.move(-1); e.preventDefault(); }
    else if (e.code === 'Escape') { this.back(); e.preventDefault(); }
  }
}
