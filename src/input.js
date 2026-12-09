// Vereinte Eingabe: Touch, Maus, Tastatur und Gamepad liefern denselben Richtungswert und dieselbe Aktionstaste.
// Touch und Maus teilen eine Logik: Richtung = Vektor vom Ankerpunkt zum Zeiger.
// Bei Touch ist der Anker der erste Berührpunkt, bei der Maus der Rover auf dem Bildschirm.
import { clamp } from './util.js';

const KEYMAP = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

export class Input {
  constructor(surface, stickEl) {
    this.surface = surface;
    this.stickEl = stickEl;
    this.knobEl = stickEl.querySelector('.knob');
    this.move = { x: 0, y: 0 };        // Bildschirmrichtung, y nach oben, Länge 0..1
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
    this.onDevice = null;
    this.onPause = null;
    this.onMute = null;
    this.onAny = null;                 // erste Eingabe (Ton freischalten)
    this.enabled = true;
    this.menu = false;                 // Menü offen: Tasten und Gamepad bedienen das Menü
    this.onMenu = null;
    this._padNav = 0;
    this._action = false;
    this._keys = new Set();
    this._ptr = null;                  // { id, type, ax, ay, x, y }
    this._rig = { x: 0, y: 0 };
    this._padAction = false;
    this._padPause = false;
    this._zoom = 0;
    this._bind();
  }

  setRigScreen(x, y) { this._rig.x = x; this._rig.y = y; }

  consumeAction() { const a = this._action; this._action = false; return a; }
  consumeZoom() { const z = this._zoom; this._zoom = 0; return z; }
  triggerAction(device) { this._action = true; if (device) this._setDevice(device); }

  _setDevice(d) {
    if (this.device !== d) { this.device = d; if (this.onDevice) this.onDevice(d); }
  }

  _bind() {
    const s = this.surface;
    const opts = { passive: false };
    s.addEventListener('pointerdown', (e) => this._down(e), opts);
    window.addEventListener('pointermove', (e) => this._moveEv(e), opts);
    window.addEventListener('pointerup', (e) => this._up(e), opts);
    window.addEventListener('pointercancel', (e) => this._up(e), opts);
    // Browser-Gesten unterbinden, die das Spiel stören würden
    for (const ev of ['touchstart', 'touchmove', 'touchend']) s.addEventListener(ev, (e) => { if (e.cancelable) e.preventDefault(); }, opts);
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) window.addEventListener(ev, (e) => e.preventDefault(), opts);
    s.addEventListener('wheel', (e) => { e.preventDefault(); this._zoom += Math.sign(e.deltaY); }, opts);

    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.mmHandled) return;
      if (this.onAny) this.onAny();
      if (this.menu) { if (e.code === 'KeyM' && this.onMute) this.onMute(); return; }
      if (KEYMAP[e.code]) { this._keys.add(e.code); this._setDevice('keyboard'); e.preventDefault(); }
      else if (e.code === 'Space' || e.code === 'Enter') {
        if (document.activeElement && document.activeElement.tagName === 'BUTTON' && e.code === 'Enter') return;
        this._action = true; this._setDevice('keyboard'); e.preventDefault();
      } else if (e.code === 'Escape' || e.code === 'KeyP') { e.mmHandled = true; if (this.onPause) this.onPause(); }   // dieselbe Taste darf das Menü nicht gleich wieder schließen
      else if (e.code === 'KeyM') { if (this.onMute) this.onMute(); }
    });
    window.addEventListener('keyup', (e) => { this._keys.delete(e.code); });
    window.addEventListener('blur', () => { this._keys.clear(); this._release(); });
  }

  _down(e) {
    if (this.onAny) this.onAny();
    if (!this.enabled) return;
    if (e.pointerType === 'mouse') {
      this._setDevice('mouse');
      if (e.button === 2) { this._action = true; return; }
      if (e.button !== 0) return;
      this._ptr = { id: e.pointerId, type: 'mouse', ax: 0, ay: 0, x: e.clientX, y: e.clientY };
    } else {
      this._setDevice('touch');
      if (this._ptr) return;             // zweiter Finger steuert nicht
      this._ptr = { id: e.pointerId, type: 'touch', ax: e.clientX, ay: e.clientY, x: e.clientX, y: e.clientY };
      this._showStick(true);
    }
    try { this.surface.setPointerCapture(e.pointerId); } catch (err) { /* ohne Capture geht es auch */ }
    if (e.cancelable) e.preventDefault();
  }

  _moveEv(e) {
    const p = this._ptr;
    if (!p || p.id !== e.pointerId) return;
    p.x = e.clientX; p.y = e.clientY;
    if (p.type === 'touch') {
      // Der Knüppel wandert mit, wenn der Daumen über den Rand zieht – so bleibt Umkehren kurz.
      const R = this._stickR();
      const dx = p.x - p.ax, dy = p.y - p.ay;
      const d = Math.hypot(dx, dy);
      if (d > R * 1.25) { const k = (d - R * 1.25) / d; p.ax += dx * k; p.ay += dy * k; }
    }
    if (e.cancelable) e.preventDefault();
  }

  _up(e) {
    const p = this._ptr;
    if (!p || p.id !== e.pointerId) return;
    this._release();
  }

  _release() {
    this._ptr = null;
    this._showStick(false);
  }

  _stickR() { return clamp(Math.min(innerWidth, innerHeight) * 0.13, 44, 72); }

  _showStick(on) {
    this.stickEl.classList.toggle('on', on);
    if (on && this._ptr) {
      const R = this._stickR();
      this.stickEl.style.setProperty('--r', R + 'px');
    }
  }

  // Einmal je Bild aufrufen
  update() {
    let x = 0, y = 0;
    // Tastatur
    for (const k of this._keys) { const v = KEYMAP[k]; if (v) { x += v[0]; y += v[1]; } }
    let m = Math.hypot(x, y);
    if (m > 0) { x /= m; y /= m; m = 1; }

    // Gamepad
    if (m === 0 && navigator.getGamepads) {
      const pads = navigator.getGamepads();
      for (const gp of pads) {
        if (!gp) continue;
        const gx = gp.axes[0] || 0, gy = -(gp.axes[1] || 0);
        const gm = Math.hypot(gx, gy);
        if (this.menu) {
          // Im Menü: Stick oder Steuerkreuz wählt, A bestätigt, B geht zurück
          const btn = (i) => gp.buttons[i] && gp.buttons[i].pressed;
          const nav = gy > 0.5 || btn(12) ? -1 : gy < -0.5 || btn(13) ? 1 : 0;
          if (nav && nav !== this._padNav && this.onMenu) { this._setDevice('gamepad'); this.onMenu(nav > 0 ? 'down' : 'up'); }
          this._padNav = nav;
          const a = btn(0), b = btn(1);
          if (a && !this._padAction && this.onMenu) { if (this.onAny) this.onAny(); this.onMenu('ok'); }
          if (b && !this._padBack && this.onMenu) this.onMenu('back');
          this._padAction = !!a; this._padBack = !!b;
          break;
        }
        if (gm > 0.22) { const k = clamp((gm - 0.22) / 0.7, 0, 1) / gm; x = gx * k; y = gy * k; m = Math.hypot(x, y); this._setDevice('gamepad'); }
        const a = gp.buttons[0] && gp.buttons[0].pressed;
        if (a && !this._padAction) { this._action = true; this._setDevice('gamepad'); if (this.onAny) this.onAny(); }
        this._padAction = !!a;
        const st = gp.buttons[9] && gp.buttons[9].pressed;
        if (st && !this._padPause && this.onPause) this.onPause();
        this._padPause = !!st;
        break;
      }
    }

    // Zeiger (Touch oder Maus)
    const p = this._ptr;
    if (m === 0 && p && this.enabled) {
      if (p.type === 'touch') {
        const R = this._stickR();
        const dx = p.x - p.ax, dy = p.y - p.ay;
        const d = Math.hypot(dx, dy);
        const k = clamp(d / R, 0, 1);
        if (k > 0.14) { x = (dx / d) * k; y = (-dy / d) * k; }
        this.stickEl.style.transform = `translate(${p.ax}px, ${p.ay}px)`;
        const kd = Math.min(d, R);
        this.knobEl.style.transform = d > 0 ? `translate(${(dx / d) * kd}px, ${(dy / d) * kd}px)` : '';
      } else {
        const dx = p.x - this._rig.x, dy = p.y - this._rig.y;
        const d = Math.hypot(dx, dy);
        const dead = 22, full = Math.min(innerWidth, innerHeight) * 0.2;
        if (d > dead) { const k = clamp((d - dead) / (full - dead), 0.25, 1); x = (dx / d) * k; y = (-dy / d) * k; }
      }
    }
    if (!this.enabled) { x = 0; y = 0; }
    this.move.x = x; this.move.y = y;
    return this.move;
  }
}
