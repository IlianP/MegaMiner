// Prüfschnittstelle window.__mm. Ohne ?debug=1 kann sie nur lesen; mit ?debug=1 auch steuern
// (Zeitraffer, Autopilot, Werte setzen). Die Tests benutzen genau diese Schnittstelle.
import { WORLDS, T, UPGRADES } from './config.js';

export function installDebug(app, params) {
  const { game, gfx, audio, input } = app;
  const log = { counts: {}, first: {}, sfx: {}, errors: [], events: [], worlds: [] };

  game.on((type, data) => {
    log.counts[type] = (log.counts[type] || 0) + 1;
    if (!(type in log.first)) log.first[type] = game.playTime;
    if (type === 'event') log.events.push({ type: data, at: game.playTime, calm: game.playTime - game.fightTime });
    if (type === 'bossStart' || type === 'bossDead') log.events.push({ type: 'boss', at: game.playTime, calm: game.playTime - game.fightTime });
    if (type === 'arrived' || type === 'bossDead' || type === 'world') log.worlds.push({ type, world: game.worldIndex, at: game.profile.stats.time, wt: game.wstats ? game.wstats.time : 0, drill: game.profile.levels.drill });
  });

  const api = {
    snapshot: () => game.snapshot(),
    log,
    version: 1,
    get menu() { return app.menus.kind; },
    get travelBusy() { return app.travel.busy; },
    get paused() { return app.paused || !!app.hiddenPause; },
    get device() { return input.device; },
    get audioReady() { return audio.ready; },
    perf: () => ({ ...app.perf, avg: app.perf.steps ? app.perf.ms / app.perf.steps : 0, fps: gfx.fps, calls: gfx.info.calls, tris: gfx.info.triangles, quality: gfx.quality }),
  };

  if (app.debug) {
    // Klänge mitzählen
    const play = audio.play.bind(audio);
    audio.play = (name, opts) => { log.sfx[name] = (log.sfx[name] || 0) + 1; play(name, opts); };
    window.addEventListener('error', (e) => log.errors.push(String(e.message)));
    window.addEventListener('unhandledrejection', (e) => log.errors.push(String(e.reason)));

    Object.assign(api, {
      app, game, gfx, audio, input,
      start() { if (game.state !== 'play') app.startGame(); },
      speed(n) { app.timeScale = Math.max(1, n | 0); },
      render(on) { app.render = !!on; },
      fast(on) { app.fast = !!on; },
      autopilot(on) { app.setAutopilot(on); },
      god(on) { game.godMode = !!on; },
      calm(on) { game.calm = !!on; },
      coins(n) { game.profile.coins = n; },
      levels(v) { for (const u of UPGRADES) game.profile.levels[u.id] = typeof v === 'number' ? v : v[u.id] ?? game.profile.levels[u.id]; game.rig.recalc(); game.base.refreshPads(true); },
      tp(x, z, heading) { game.rig.placeAt(x, z, heading); gfx.updateCamera(game.rig.pos, game.rig.heading, game.rig.vel, 0.016, true); },
      world(i, opts) { game.loadWorld(i, opts || {}); },
      event(type) { return game.events.start(type); },
      hurt(d) { return game.rig.hurt(d); },
      turbo(v = 100) { game.rig.turbo = v; },
      quest(i) { game.qi = i; game.qn = 0; game.profile.quest[game.worldIndex] = i; game._checkQuest(); },
      // Blockzähler je Typ rund um einen Punkt (für Tests)
      cells(pred) { const w = game.world, out = []; for (let i = 0; i < w.type.length; i++) if (pred(w.type[i], i)) out.push(i); return out; },
      T, WORLDS,
      // Logik ohne Bild so schnell wie möglich laufen lassen (für lange Autopilot-Läufe)
      async run(seconds, opts = {}) {
        const dt = 1 / 60, total = Math.round(seconds / dt);
        const stop = opts.until || (() => false);
        app.external = true;                    // Hauptschleife ruht, wir treiben selbst
        let i = 0;
        while (i < total) {
          const t0 = performance.now();
          while (i < total && performance.now() - t0 < 30) {
            if (game.state === 'idle') break;   // Reise-Einblendung wartet auf echte Zeit
            game.step(dt, 0, 0, false); app.count(); i++;
            if ((i & 15) === 0) game.fx.update(dt * 16);
            if (stop()) { i = total; break; }
          }
          await new Promise((r) => setTimeout(r, game.state === 'idle' ? 20 : 0));
          if (game.state === 'idle' && !app.travel.busy && !app.menus.open) break;
        }
        app.external = false;
        return game.snapshot();
      },
    });

    if (params.get('speed')) app.timeScale = Math.max(1, +params.get('speed') | 0);
    if (params.get('fast') === '1') app.fast = true;
    if (params.get('norender') === '1') app.render = false;
    if (params.get('auto') === '1') { app.startGame(); app.setAutopilot(true); }
  }

  window.__mm = api;
}
