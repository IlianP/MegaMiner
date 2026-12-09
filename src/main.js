// Einstieg: baut alles zusammen und treibt die Hauptschleife.
import './style.css';
import { Gfx } from './gfx.js';
import { Input } from './input.js';
import { audio } from './audio/audio.js';
import { Hud } from './ui/hud.js';
import { Menus } from './ui/menus.js';
import { Travel } from './ui/travel.js';
import { Game } from './game/game.js';
import { Autopilot } from './game/autopilot.js';
import { loadProfile, saveProfile, clearProfile, defaultProfile, setActiveSlot } from './save.js';
import { initLang, setLang, t, L } from './i18n.js';
import { WORLDS, T, setCycle } from './config.js';
import { installDebug } from './debug.js';

const params = new URLSearchParams(location.search);
const debug = params.get('debug') === '1';
const $ = (id) => document.getElementById(id);

function boot() {
  const canvas = $('game');
  let gfx;
  try { gfx = new Gfx(canvas); } catch (e) {
    $('boot').textContent = 'WebGL wird benötigt · WebGL is required';
    console.error(e);
    return;
  }

  let { profile, existed } = loadProfile();
  if (debug && params.get('fresh') === '1') { profile = defaultProfile(); existed = false; }
  if (debug) {
    if (params.get('lang')) profile.settings.lang = params.get('lang');
    if (params.get('q')) profile.settings.quality = params.get('q');
    if (params.get('diff')) profile.settings.difficulty = params.get('diff');
  }
  profile.settings.lang = initLang(profile.settings.lang);

  const input = new Input(canvas, $('stick'));
  const hud = new Hud();
  const game = new Game({ gfx, audio, input, hud, profile });

  const app = {
    game, gfx, audio, input, hud, profile, debug,
    hasSave: existed,
    paused: false,          // Menü offen oder Tab verborgen
    timeScale: 1,           // Logikschritte je Bild (Tests, Autopilot)
    render: true,
    fast: false,            // verkürzt die Reise (Tests)
    perf: { steps: 0, ms: 0, max: 0 },

    applySettings() {
      const s = profile.settings;
      if (gfx.setting !== s.quality) { gfx.setting = s.quality; gfx.setQuality(s.quality); }
      audio.setVolume('music', s.music);
      audio.setVolume('sfx', s.sfx);
      audio.setMuted(s.muted);
      hud.setMuted(s.muted);
      saveProfile(profile);
    },

    setLanguage(l) {
      setLang(l); profile.settings.lang = l;
      hud.refreshAll();
      game.base.refreshPads(true);
      game.base.liftState = '';
      game.base.relabel();
      saveProfile(profile);
    },

    toggleMute() { profile.settings.muted = !profile.settings.muted; app.applySettings(); },

    toggleFullscreen() {
      const d = document;
      if (d.fullscreenElement) d.exitFullscreen().catch(() => {});
      else {
        // Im Vollbild bleibt die Ausrichtung so, wie man das Gerät gerade hält – sonst kippt das Bild mitten im Spiel
        d.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => {
          const o = screen.orientation;
          if (o && o.lock) o.lock(o.type).catch(() => {});
        }).catch(() => {});
      }
    },

    setPaused(p) {
      app.paused = p;
      if (p) audio.stopLoops();
    },

    // Wird von den Menüs gemeldet
    onMenu(open, kind) {
      input.menu = open;
      // Solange ein Menü über dem laufenden Spiel liegt, steht die Zeit (auch in Erfolgen, Vision und Einstellungen)
      if (open) { app.setPaused(kind === 'pause' || kind === 'map' || game.state === 'play'); input.enabled = false; }
      else { input.enabled = game.state === 'play'; }
    },

    startGame() {
      audio.unlock();
      app.menus.close();
      app.setPaused(false);
      hud.show(true);
      hud.setDevice(input.device);
      game.state = 'play';
      input.enabled = true;
      app.hasSave = true;
      audio.play('worldIntro', { world: game.worldIndex });
      // Der Hinweis zur umgestellten Runde ersetzt einmalig den Weltnamen und bleibt länger stehen
      if (app.ngNote) { app.ngNote = false; hud.banner(t('ngHardNote'), 'good'); hud._bannerT = 7; }
      else hud.banner(L(game.worldCfg.name), 'good');
      game.save();
    },

    resume() {
      app.menus.close();
      app.setPaused(false);
      saveProfile(profile);
    },

    pause() {
      if (game.state !== 'play' || app.menus.open || app.travel.busy) return;
      game.save();
      audio.play('uiOpen');
      app.menus.pause();
    },

    toTitle() {
      game.save();
      game.state = 'idle';
      hud.show(false);
      app.menus.title();
    },

    // Mit freiem Platz beginnt das neue Spiel dort, der bisherige Spielstand bleibt liegen
    newGame(slot = -1) {
      const keep = profile.settings;
      if (slot >= 0) { saveProfile(profile); setActiveSlot(slot); } else clearProfile();
      const fresh = defaultProfile();
      fresh.settings = keep;
      for (const k of Object.keys(profile)) delete profile[k];
      Object.assign(profile, fresh);
      game.rig.setCargo(0, 0, []);
      game.rig.turbo = 0; game.rig.turboT = 0;
      game.loadWorld(0, {});
      app.startGame();
      if (slot >= 0) hud.toast(t('newSlotNote', slot + 1), 'good');
    },

    // Zustand zum Kopieren, wenn etwas seltsam wirkt (enthält nur Spieldaten)
    diagnose() {
      const rig = game.rig, foes = game.enemies.list.filter((e) => e.on);
      const r1 = (v) => Math.round(v * 10) / 10;
      return JSON.stringify({
        game: 'megaminer', build: typeof __BUILD__ === 'string' ? __BUILD__ : 'dev', at: new Date().toISOString(),
        snapshot: game.snapshot(), round: profile.ngPlus + 1,
        rig: { dps: r1(rig.dps), maxHp: r1(rig.maxHp), capacity: rig.capacity, cargo: rig.cargoCount },
        diff: game.diff, boss: { id: game.worldCfg.boss.id, state: game.boss.state, hp: r1(game.boss.hp), max: r1(game.boss.maxHp) },
        enemies: foes.slice(0, 12).map((e) => ({ type: e.type, hp: r1(e.hp), max: r1(e.maxHp), dmg: r1(e.dmg) })), enemyCount: foes.length,
        ores: [1, 2, 3, 4].map((ty) => { const o = game.world.ores[ty]; return { hp: r1(o.hp), value: o.value, minLevel: o.minLevel }; }),
        profile: { ...profile, ach: profile.ach },
        device: input.device, view: [innerWidth, innerHeight, devicePixelRatio], fullscreen: !!document.fullscreenElement, touchPoints: navigator.maxTouchPoints || 0,
      });
    },

    setAutopilot(on) { game.auto = on ? new Autopilot(game) : null; },
  };

  app.menus = new Menus(app);
  app.travel = new Travel(app);
  game.onLift = () => app.travel.onLift();

  // ---------- Verdrahtung ----------
  const unlock = () => audio.unlock();
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
  input.onAny = unlock;
  input.onDevice = (d) => hud.setDevice(d);
  input.onPause = () => { if (app.menus.open) app.menus.back(); else app.pause(); };
  input.onMute = () => app.toggleMute();
  input.onMenu = (what) => { if (!app.menus.open) { app.travel.pad(what); return; } if (what === 'ok') app.menus.activate(); else if (what === 'back') app.menus.back(); else app.menus.move(what === 'down' ? 1 : -1); };
  gfx.onAutoLower = () => hud.toast(t('autoQuality'), 'warn');

  $('shop-buy').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); game.base.buy(); });
  $('shop').addEventListener('pointerdown', (e) => { e.stopPropagation(); });
  const turbo = $('btn-turbo');
  turbo.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); input.triggerAction(e.pointerType === 'mouse' ? 'mouse' : 'touch'); });
  $('btn-pause').addEventListener('click', () => app.pause());
  $('btn-mute').addEventListener('click', () => app.toggleMute());
  for (const b of [turbo, $('btn-pause'), $('btn-mute')]) b.addEventListener('keydown', (e) => { if (e.code === 'Space') e.preventDefault(); });

  const onResize = () => gfx.resize();
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);

  // Zweimal kurz hintereinander gekippt (hin und zurück) deutet auf ein Versehen: Vollbild anbieten, dort bleibt die Ausrichtung fest
  const tilt = { last: 0, shown: 0, el: null, timer: 0 };
  const hideTilt = () => { if (tilt.el) { tilt.el.remove(); tilt.el = null; } clearTimeout(tilt.timer); };
  const showTilt = () => {
    hideTilt(); tilt.shown++;
    const el = tilt.el = document.createElement('div');
    el.id = 'tilt'; el.className = 'panel';
    el.innerHTML = `<span>${t('tiltHint')}</span><button class="btn primary" data-k="fs">${t('fullscreen')}</button><button class="x" data-k="off" aria-label="${t('tiltOff')}" title="${t('tiltOff')}">×</button>`;
    // Vollbild erlaubt der Browser bei Touch erst beim Loslassen (click), nicht schon beim Aufsetzen
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const k = e.target.closest('[data-k]'); if (!k) return;
      if (k.dataset.k === 'fs') { if (!document.fullscreenElement) app.toggleFullscreen(); } else { profile.settings.noTilt = true; saveProfile(profile); }
      hideTilt();
    });
    document.body.appendChild(el);
    tilt.timer = setTimeout(hideTilt, 7000);
  };
  const mqPortrait = window.matchMedia('(orientation: portrait)');
  mqPortrait.addEventListener('change', () => {
    const now = performance.now(), quick = now - tilt.last < 4500;
    tilt.last = quick ? 0 : now;                    // nach einem Hin-und-Zurück beginnt die Zählung neu
    if (!quick || game.state !== 'play' || app.paused) return;
    if (!document.fullscreenEnabled || document.fullscreenElement || profile.settings.noTilt || tilt.shown >= 2) return;
    showTilt();
  });
  document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) hideTilt(); });
  if (new URLSearchParams(location.search).has('debug')) window.__tilt = showTilt;

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      audio.setPaused(true);
      if (game.state === 'play') { game.save(); if (!app.menus.open && !app.travel.busy && !game.auto) app.menus.pause(); else app.hiddenPause = true; }
    } else { audio.setPaused(false); app.hiddenPause = false; }
  });
  window.addEventListener('pagehide', () => { if (game.worldIndex >= 0) game.save(); });

  // ---------- Start ----------
  let startWorld = debug && params.get('world') !== null ? +params.get('world') : profile.world;
  // Ältere „Neues Spiel+“-Stände stammen aus der Zeit, als die zweite Runde kaum härter war. Wer dort mit seinem Bohrer
  // nicht einmal das Starterz der gespeicherten Welt schafft, beginnt die Runde in Welt 1 neu (alles Gekaufte bleibt).
  if (profile.ngPlus > 0 && !profile.ngHard) {
    profile.ngHard = true;
    setCycle(profile.ngPlus);
    const tooHard = (w) => WORLDS[w].ores[T.A].minLevel > profile.levels.drill;
    if (tooHard(startWorld) || tooHard(profile.maxWorld)) {
      profile.done = [false, false, false, false, false]; profile.quest = [0, 0, 0, 0, 0]; profile.questN = 0;
      profile.keys = [[], [], [], [], []]; profile.gate = [false, false, false, false, false];
      profile.maxWorld = 0; profile.world = 0; startWorld = 0; app.ngNote = true;
    }
    saveProfile(profile);
  }
  game.loadWorld(startWorld, { keepProgress: true });
  game.restoreCargo();
  gfx.setting = profile.settings.quality;
  gfx.setQuality(profile.settings.quality);
  audio.setVolume('music', profile.settings.music);
  audio.setVolume('sfx', profile.settings.sfx);
  audio.setMuted(profile.settings.muted);
  hud.setMuted(profile.settings.muted);
  hud.setDevice(input.device);
  app.menus.title();
  $('boot').remove();

  installDebug(app, params);

  // ---------- Hauptschleife ----------
  let last = performance.now(), n = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const real = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    n++;
    input.update();
    if (app.external) return;
    if (app.paused || app.hiddenPause) { if (n % 6 === 0 && app.render) gfx.render(0, false); return; }
    const mx = input.move.x, mz = -input.move.y;
    const action = input.consumeAction();
    let dt = Math.min(0.05, real);
    if (app.timeScale > 1) {
      const steps = Math.round(app.timeScale);
      for (let i = 0; i < steps; i++) { game.step(1 / 60, mx, mz, i === 0 && action); app.count(); }
      dt = Math.min(0.05, steps / 60);
    } else { game.step(dt, mx, mz, action); app.count(); }
    game.frame(dt);
    if (app.render) gfx.render(real, game.state === 'play' && app.timeScale <= 1);
  }
  app.count = () => { const p = app.perf; if (game.state === 'play') { p.steps++; p.ms += game.logicMs; if (game.logicMs > p.max) p.max = game.logicMs; } };
  requestAnimationFrame(frame);
}

boot();
