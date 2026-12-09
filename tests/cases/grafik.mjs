// Grafik: V2, V4, V5, V6 (V1, V3, V8 werden über die Bildschirmfotos belegt)
import { openGame, ok, sleep } from '../lib.mjs';

export default [
  {
    id: 'V2', name: 'Blockbruch erzeugt Trümmer und Staub, Münzen fliegen zur Anzeige',
    async run(env) {
      const g = await openGame(env, { start: true });
      const page = g.page;
      const r = await page.evaluate(async () => {
        const game = __mm.game, fx = game.fx, c = { chunks: 0, dust: 0, breaks: 0 };
        const ch = fx.chunks.bind(fx), du = fx.dustBurst.bind(fx);
        fx.chunks = (...a) => { c.chunks++; return ch(...a); };
        fx.dustBurst = (...a) => { c.dust++; return du(...a); };
        game.on((type) => { if (type === 'break') c.breaks++; });
        __mm.autopilot(true); await __mm.run(20);
        return c;
      });
      // Münzflug braucht echte Bilder: Autopilot liefert ab und sammelt die Münzen ein
      let maxFly = 0;
      const t0 = Date.now();
      while (Date.now() - t0 < 25000 && maxFly < 1) {
        maxFly = Math.max(maxFly, await page.evaluate(() => document.querySelectorAll('#fx-layer .coin-fly').length));
        await sleep(60);
      }
      await page.screenshot({ path: `${env.out}/v2-muenzflug.png` });
      await g.close();
      ok(r.breaks > 10, `nur ${r.breaks} Brüche`);
      ok(r.chunks >= r.breaks && r.dust >= r.breaks, `Trümmer ${r.chunks}, Staub ${r.dust} bei ${r.breaks} Brüchen`);
      ok(maxFly >= 1, 'keine fliegende Münze gesehen');
      return `${r.breaks} Brüche → ${r.chunks}-mal Trümmer, ${r.dust}-mal Staub; fliegende Münzen zur Anzeige gesehen`;
    },
  },
  {
    id: 'V4', name: 'Höchstens 200 Zeichenaufrufe und 500.000 Dreiecke je Welt',
    async run(env) {
      const g = await openGame(env, { query: 'debug=1&fresh=1&q=high&lang=de', start: true });
      const page = g.page, rows = [];
      await page.evaluate(() => { __mm.god(true); __mm.levels(12); });
      for (let w = 0; w < 5; w++) {
        let calls = 0, tris = 0;
        // an der Basis, mitten im Feld mit Gegnern und in der Arena messen
        for (const [x, z] of [[0, 3], [0, -30], [0, -47]]) {
          await page.evaluate(async ([w, x, z]) => { if (__mm.game.worldIndex !== w) __mm.world(w); __mm.tp(x, z, 3.14); await __mm.run(6); __mm.app.external = false; }, [w, x, z]);
          await page.waitForFunction(() => { const n = (window.__frames = (window.__frames || 0) + 1); return n > 3; }, null, { polling: 'raf', timeout: 30000 });
          await page.evaluate(() => { window.__frames = 0; });
          const p = await page.evaluate(() => __mm.perf());
          calls = Math.max(calls, p.calls); tris = Math.max(tris, p.tris);
          if (x === 0 && z === 3) await page.screenshot({ path: `${env.out}/v1-welt-${w + 1}.png` });
          if (z === -47) await page.screenshot({ path: `${env.out}/v1-welt-${w + 1}-boss.png` });
        }
        rows.push({ w, calls, tris });
      }
      await g.close();
      for (const r of rows) ok(r.calls <= 200 && r.tris <= 500000, `Welt ${r.w + 1}: ${r.calls} Aufrufe, ${r.tris} Dreiecke`);
      return 'Stufe „Hoch“, Höchstwerte je Welt: ' + rows.map((r) => `${r.calls} Aufrufe / ${Math.round(r.tris / 1000)}k Dreiecke`).join(' · ');
    },
  },
  {
    id: 'V5', name: 'Spiellogik im Mittel ≤ 4 ms je Bild', long: true,
    async run(env) {
      const d = await env.longRun();
      ok(d.perf.steps > 100000, 'zu wenige Schritte gemessen');
      ok(d.perf.avg <= 4, `Mittel ${d.perf.avg.toFixed(2)} ms`);
      return `Mittel ${d.perf.avg.toFixed(2)} ms, Höchstwert ${d.perf.max.toFixed(1)} ms über ${d.perf.steps} Schritte`;
    },
  },
  {
    id: 'V6', name: 'Automatik senkt die Qualität bei niedriger Bildrate',
    async run(env) {
      // Stufe „Hoch“ ist im Test-Browser (Software-Grafik) weit unter 40 Bildern pro Sekunde
      const g = await openGame(env, { query: 'debug=1&fresh=1&lang=de', start: true });
      const page = g.page;
      const a = await page.evaluate(() => ({ q: __mm.perf().quality, set: __mm.app.profile.settings.quality, auto: __mm.gfx.autoQuality }));
      let b = a; const t0 = Date.now(); let minFps = 999;
      while (Date.now() - t0 < 40000) {
        await sleep(500);
        b = await page.evaluate(() => ({ q: __mm.perf().quality, fps: __mm.perf().fps, set: __mm.app.profile.settings.quality }));
        minFps = Math.min(minFps, b.fps);
        if (b.q !== a.q) break;
      }
      const secs = (Date.now() - t0) / 1000;
      await g.close();
      ok(a.set === 'auto' && a.auto, 'Automatik ist nicht die Voreinstellung');
      ok(minFps < 40, `Bildrate im Test zu hoch für diese Prüfung (${minFps.toFixed(0)})`);
      const order = ['low', 'med', 'high'];
      ok(order.indexOf(b.q) < order.indexOf(a.q), `Qualität blieb auf ${b.q} bei ${b.fps.toFixed(0)} Bildern pro Sekunde`);
      ok(b.set === 'auto', 'Einstellung wurde überschrieben');
      return `bei ${minFps.toFixed(0)} Bildern pro Sekunde nach ${secs.toFixed(0)} s von „${a.q}“ auf „${b.q}“ gesenkt; Einstellung bleibt „auto“`;
    },
  },
];
