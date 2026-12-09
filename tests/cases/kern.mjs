// Kernspiel: K1–K8
import { openGame, ok, Fail } from '../lib.mjs';

export default [
  {
    id: 'K1', name: 'Kernschleife in den ersten 90 Sekunden',
    async run(env) {
      const g = await openGame(env, { start: true });
      const r = await g.page.evaluate(async () => { __mm.autopilot(true); await __mm.run(90); return { first: __mm.log.first, pickup: __mm.log.sfx.pickup || 0, lv: __mm.snapshot().levels }; });
      await g.close();
      const f = r.first;
      for (const k of ['break', 'deliver', 'coins', 'upgrade']) ok(f[k] !== undefined && f[k] <= 90, `Schritt „${k}“ kam in 90 s nicht vor`);
      ok(r.pickup > 0, 'kein Erz eingesammelt');
      return `fräsen ${f.break.toFixed(1)} s · abliefern ${f.deliver.toFixed(1)} s · kassieren ${f.coins.toFixed(1)} s · aufrüsten ${f.upgrade.toFixed(1)} s`;
    },
  },
  {
    id: 'K2', name: 'Immer ein Ziel mit Fortschritt und Pfeil', long: true,
    async run(env) {
      const d = await env.longRun();
      ok(d.samples > 100, 'zu wenige Stichproben');
      ok(d.noQuest === 0, `${d.noQuest} Stichproben ohne Zieltext`);
      ok(d.noTarget <= d.samples * 0.02, `${d.noTarget} von ${d.samples} Stichproben ohne Richtungspfeil (${d.noTargetAt.join(', ')})`);
      return `${d.samples} Stichproben über den ganzen Durchlauf, Zieltext immer da, Pfeil fehlte ${d.noTarget}-mal`;
    },
  },
  {
    id: 'K3', name: 'Fünf eigenständige Welten, alle abschließbar', long: true,
    async run(env) {
      const g = await openGame(env);
      const cfg = await g.page.evaluate(() => __mm.WORLDS.map((W) => ({ ores: [W.ores[__mm.T.A].name.de, W.ores[__mm.T.B].name.de, W.ores[__mm.T.C].name.de], boss: W.boss.id, accent: W.pal.accent, ground: W.pal.ground, hazard: Object.keys(W.hazard || {}).join('+'), module: W.module })));
      await g.close();
      ok(cfg.length === 5, 'nicht fünf Welten');
      const uniq = (a) => new Set(a).size === a.length;
      ok(uniq(cfg.flatMap((c) => c.ores)), 'Erznamen wiederholen sich');
      ok(uniq(cfg.map((c) => c.boss)), 'Bosse wiederholen sich');
      ok(uniq(cfg.map((c) => c.ground)), 'Farbwelten wiederholen sich');
      ok(uniq(cfg.map((c) => c.hazard)) && cfg.every((c) => c.hazard), 'Besonderheiten fehlen oder wiederholen sich');
      const d = await env.longRun();
      ok(d.done.every(Boolean), `nicht alle Welten abgeschlossen: ${d.done}`);
      return `15 eigene Erze, 5 Bosse, Besonderheiten: ${cfg.map((c) => c.hazard).join(', ')}; Autopilot schließt alle fünf in ${d.total.toFixed(0)} min ab`;
    },
  },
  {
    id: 'K4', name: 'Spielzeit je Welt 8–15 Minuten (Normal)', long: true,
    async run(env) {
      const d = await env.longRun();
      const txt = d.minutes.map((m) => m.toFixed(1)).join(' / ');
      ok(d.minutes.every((m) => m >= 8 && m <= 15), `Minuten je Welt: ${txt}`);
      return `Minuten je Welt: ${txt} (gesamt ${d.total.toFixed(0)} min, ${d.deaths} Zerstörungen)`;
    },
  },
  {
    id: 'K5', name: 'Höchstens 90 Sekunden zwischen Ereignissen', long: true,
    async run(env) {
      const d = await env.longRun();
      ok(d.events >= 20, 'zu wenige Ereignisse');
      ok(d.gap <= 90, `größte Lücke ${d.gap.toFixed(0)} s`);
      return `größte Lücke ${d.gap.toFixed(0)} s bei ${d.events} Ereignissen (${d.eventTypes.join(', ')})`;
    },
  },
  {
    id: 'K6', name: 'Combo und Turbo',
    async run(env) {
      const g = await openGame(env, { start: true });
      const r = await g.page.evaluate(async () => {
        const game = __mm.game, rig = game.rig, o = {};
        __mm.autopilot(true);
        await __mm.run(40, { until: () => game.combo >= 6 });
        o.combo = game.combo; o.turboGain = rig.turbo;
        __mm.autopilot(false); __mm.tp(0, 3, 0);
        await __mm.run(1.0); o.after1 = game.combo;
        await __mm.run(0.4); o.after14 = game.combo;
        __mm.turbo(100); rig.startTurbo(); o.t0 = rig.turboT;
        await __mm.run(5.6); o.t56 = rig.turboT;
        await __mm.run(0.6); o.t62 = rig.turboT; o.turboLeft = rig.turbo;
        return o;
      });
      await g.close();
      ok(r.combo >= 6, `Combo zählt nicht hoch (${r.combo})`);
      ok(r.after1 >= 6, `Combo verfiel schon nach 1,0 s (${r.after1})`);
      ok(r.after14 === 0, `Combo nach 1,4 s noch ${r.after14}`);
      ok(r.turboGain > 0, 'Turbo lädt nicht');
      ok(r.t0 > 5.5 && r.t0 <= 6.01, `Turbo startet mit ${r.t0} s`);
      ok(r.t56 > 0, 'Turbo endet vor 5,6 s');
      ok(r.t62 <= 0, 'Turbo läuft nach 6,2 s noch');
      return `Combo ${r.combo} hält 1,0 s und ist nach 1,4 s weg; Turbo lädt (${r.turboGain.toFixed(0)} %), läuft 6,0 s`;
    },
  },
  {
    id: 'K7', name: 'Spielstand überlebt das Neuladen',
    async run(env) {
      const g = await openGame(env, { start: true });
      const a = await g.page.evaluate(async () => {
        const game = __mm.game, app = __mm.app;
        __mm.fast(true); __mm.autopilot(true);
        await __mm.run(150);
        // Welt abschließen und in Welt 2 fahren, damit auch Modul und Welt im Spielstand stehen
        __mm.quest(game.quests.findIndex((q) => q.t === 'lift'));
        await __mm.run(120, { until: () => game.worldIndex === 1 && game.state === 'play' });
        await __mm.run(30);
        __mm.autopilot(false);
        const s = app.profile.settings; s.difficulty = 'hard'; s.music = 0.3; s.sfx = 0.55; s.quality = 'med'; app.applySettings();
        app.setPaused(true); // sonst zahlt der Rover bis zum Neuladen weiter an einem Kauffeld
        game.base.queue = 7; game.base.queueValue = 70; game.base.pending = 12; // Erz, das noch in der Schmelze steckt
        game.save();
        const p = game.profile;
        return { coins: p.coins, levels: { ...p.levels }, modules: p.modules.slice(), world: game.worldIndex, quest: game.qi, settings: { ...p.settings } };
      });
      await g.page.goto(g.url.replace('fresh=1&', '').replace('&q=low', ''), { waitUntil: 'load' });
      await g.page.waitForFunction(() => window.__mm);
      const b = await g.page.evaluate(() => { const game = __mm.game, p = game.profile; window.__smelt = [game.base.queue, game.base.queueValue, game.base.pending].join('/'); __mm.start(); return { smelt: window.__smelt, coins: p.coins, levels: { ...p.levels }, modules: p.modules.slice(), world: game.worldIndex, quest: game.qi, settings: { ...p.settings } }; });
      await g.close();
      ok(b.smelt === '7/70/12', `Inhalt der Schmelze nach dem Neuladen: ${b.smelt}`);
      ok(a.world === 1 && a.modules.length === 1, `Vorbereitung: Welt ${a.world}, Module ${a.modules}`);
      for (const k of ['coins', 'world', 'quest']) ok(a[k] === b[k], `${k}: ${a[k]} → ${b[k]}`);
      ok(JSON.stringify(a.levels) === JSON.stringify(b.levels), 'Upgrade-Stufen weichen ab');
      ok(JSON.stringify(a.modules) === JSON.stringify(b.modules), 'Module weichen ab');
      for (const k of ['difficulty', 'music', 'sfx', 'quality', 'muted']) ok(a.settings[k] === b.settings[k], `Einstellung ${k}: ${a.settings[k]} → ${b.settings[k]}`);
      return `nach Neuladen: ${Math.round(b.coins)} Münzen, Stufen ${Object.values(b.levels).join('/')}, Modul ${b.modules.join(',')}, Welt ${b.world + 1}, Ziel ${b.quest}, Einstellungen gleich`;
    },
  },
  {
    id: 'K8', name: 'Erz wächst nach, nie ohne erreichbares Erz',
    async run(env) {
      const g = await openGame(env, { start: true });
      const r = await g.page.evaluate(async () => {
        const game = __mm.game, T = __mm.T, o = { worlds: [] };
        const minable = () => { const lv = game.profile.levels.drill, ores = game.world.ores; return __mm.cells((ty) => (ty === T.A || ty === T.B || ty === T.C) && ores[ty].minLevel <= lv).length; };
        o.start = minable();
        __mm.autopilot(true); await __mm.run(60);
        __mm.autopilot(false);
        o.mined = game.profile.stats.blocks; o.afterMining = minable();
        // Erz wächst nur nach, wenn der Rover nicht daneben steht: erst auf die abgewandte Seite der Basis, dann zurück
        let sx = 0, sz = 0; for (const i of game.world.broken) { const p = game.world.cellPos(i); sx += p.x; sz += p.z; }
        const m = Math.hypot(sx, sz) || 1;
        __mm.tp(-sx / m * 9, -sz / m * 9, 0); await __mm.run(60);
        __mm.tp(sx / m * 9, sz / m * 9, 0); await __mm.run(60);
        o.regrown = minable();
        // In jeder Welt muss es mit dem mitgebrachten Bohrer abbaubares Erz geben
        for (let w = 0; w < 5; w++) { __mm.world(w); __mm.levels({ drill: 1 + 5 * w }); o.worlds.push(minable()); }
        return o;
      });
      await g.close();
      ok(r.mined > 20, `Autopilot hat nur ${r.mined} Blöcke abgebaut`);
      ok(r.regrown > r.afterMining, `nichts nachgewachsen (${r.afterMining} → ${r.regrown})`);
      ok(r.regrown >= r.start * 0.98, `nach 120 s nur ${r.regrown} von ${r.start} Erzblöcken`);
      ok(r.worlds.every((n) => n >= 100), `abbaubares Erz je Welt beim Eintreffen: ${r.worlds}`);
      return `${r.start} → ${r.afterMining} nach Abbau → ${r.regrown} nach 120 s; abbaubares Erz beim Eintreffen je Welt: ${r.worlds.join(' / ')}`;
    },
  },
];
