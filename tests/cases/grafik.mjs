// Grafik: V1–V6 und V8 (V1 und V3 zusätzlich über die Bildschirmfotos, V7 nur am echten Gerät)
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openGame, ok, sleep } from '../lib.mjs';

// wartet, bis nach einem Eingriff wieder echte Bilder gezeichnet wurden
async function frames(page, n = 4) {
  await page.evaluate(() => { __mm.app.external = false; window.__frames = 0; });
  await page.waitForFunction((n) => (window.__frames = (window.__frames || 0) + 1) > n, n, { polling: 'raf', timeout: 30000 });
}

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));

export default [
  {
    id: 'V1', name: '3D mit Schatten, eigener Beleuchtung und Nebel je Welt; „Hoch“ mit Leuchteffekt',
    async run(env) {
      const rows = {};
      for (const q of ['high', 'med', 'low']) {
        const g = await openGame(env, { query: `debug=1&fresh=1&q=${q}&lang=de`, start: true });
        rows[q] = await g.page.evaluate(async () => {
          const gfx = __mm.gfx, hex = (c) => c.getHexString(), out = { worlds: [] };
          for (let w = 0; w < 5; w++) {
            __mm.world(w); await __mm.run(0.3);
            out.worlds.push({ fog: hex(gfx.fog.color), sun: hex(gfx.sun.color), sky: hex(gfx.hemi.color), ground: hex(gfx.hemi.groundColor), sunI: +gfx.sun.intensity.toFixed(2), dark: gfx.worldDark });
          }
          out.shadows = gfx.renderer.shadowMap.enabled && gfx.sun.castShadow;
          out.bloom = !!gfx._composer && !!gfx.bloom && gfx.bloom.strength > 0;
          out.casters = 0; out.receivers = 0;
          gfx.scene.traverse((o) => { if (o.isMesh && o.castShadow) out.casters++; if (o.isMesh && o.receiveShadow) out.receivers++; });
          out.perspective = gfx.camera.isPerspectiveCamera === true;
          return out;
        });
        await g.close();
      }
      const h = rows.high;
      ok(h.perspective, 'keine perspektivische 3D-Kamera');
      ok(h.shadows && rows.med.shadows, 'Schatten sind auf „Hoch“/„Mittel“ aus');
      ok(h.casters >= 3 && h.receivers >= 1, `zu wenige Schattenwerfer (${h.casters}) oder -empfänger (${h.receivers})`);
      ok(h.bloom, 'Leuchteffekt fehlt auf „Hoch“');
      ok(!rows.med.bloom && !rows.low.bloom, 'Leuchteffekt läuft auch auf „Mittel“ oder „Niedrig“');
      ok(new Set(h.worlds.map((w) => w.fog)).size === 5, `Nebelfarben nicht je Welt eigen: ${h.worlds.map((w) => w.fog).join(', ')}`);
      ok(new Set(h.worlds.map((w) => `${w.sun}/${w.sky}/${w.ground}/${w.sunI}`)).size === 5, 'Beleuchtung nicht je Welt eigen');
      return `Schatten auf „Mittel“ und „Hoch“ (${h.casters} Schattenwerfer), Leuchteffekt nur auf „Hoch“; Nebel je Welt #${h.worlds.map((w) => w.fog).join(' #')}; Sonnenlicht je Welt #${h.worlds.map((w) => w.sun).join(' #')}`;
    },
  },
  {
    id: 'V3', name: 'Bohrer mit fünf Aussehensstufen; Ladung und Module am Rover sichtbar',
    async run(env) {
      const g = await openGame(env, { query: 'debug=1&fresh=1&q=high&lang=de', start: true });
      const page = g.page;
      // erst die Einfahrt am Spielstart abwarten, sonst steht der Rover noch nicht im Bild
      await page.evaluate(async () => { __mm.god(true); __mm.calm(true); await __mm.run(3); __mm.gfx.userZoom = 0.8; __mm.game.profile.modules.length = 0; __mm.game.rig.setCargo(0, 0, []); });
      ok(await page.evaluate(() => __mm.game.state === 'play' && __mm.game.rig.group.visible), 'Rover steht nach dem Start nicht im Spiel');
      const shot = async (name) => {
        await page.evaluate(async () => { __mm.tp(1.5, 4.5, 2.3); await __mm.run(0.4); });
        await frames(page);
        const p = await page.evaluate(() => ({ x: __mm.input._rig.x, y: __mm.input._rig.y }));
        const x = Math.max(0, Math.min(1280 - 440, p.x - 220)), y = Math.max(0, Math.min(720 - 360, p.y - 210));
        await page.screenshot({ path: `${env.out}/${name}.png`, clip: { x, y, width: 440, height: 360 } });
      };
      const tiers = [];
      for (const L of [1, 6, 11, 16, 21]) {
        tiers.push(await page.evaluate((L) => {
          __mm.levels({ drill: L });
          const r = __mm.game.rig, px = r.drillMat.map.image.getContext('2d').getImageData(2, 2, 1, 1).data;
          return { L, tier: r.tier, scale: +r.drillGroup.scale.x.toFixed(2), glow: +r.drillMat.emissiveIntensity.toFixed(2), color: [px[0], px[1], px[2]].join(',') };
        }, L));
        await shot(`v3-bohrer-${tiers.length}`);
      }
      ok(tiers.map((x) => x.tier).join() === '0,1,2,3,4', `Stufen: ${tiers.map((x) => x.tier).join()}`);
      ok(new Set(tiers.map((x) => x.color)).size === 5 && new Set(tiers.map((x) => x.scale)).size === 5, `Farbe oder Größe nicht je Stufe eigen: ${JSON.stringify(tiers)}`);
      // Ladung: leer, halb, voll
      const cargo = await page.evaluate(() => {
        const r = __mm.game.rig, out = [];
        for (const f of [0, 0.5, 1]) { const n = Math.round(r.capacity * f); r.setCargo(n, n * 3, Array(n).fill(0xffc533)); out.push(r.stackShown); }
        return out;
      });
      ok(cargo[0] === 0 && cargo[1] > 0 && cargo[2] > cargo[1], `sichtbare Ladung leer/halb/voll: ${cargo.join('/')}`);
      // Module: ohne keines sichtbar, mit allen jedes sichtbar
      const mods = await page.evaluate(async () => {
        const r = __mm.game.rig, prof = __mm.game.profile;
        const vis = () => ({ saws: r.saws.every((s) => s.visible), laser: r.laserMesh.visible, afterburner: r.flames.every((f) => f.visible), shield: r.shieldMesh.visible, core: r.coreMesh.visible });
        r.recalc(); await __mm.run(0.2); const none = vis();
        prof.modules.push('saws', 'laser', 'afterburner', 'shield', 'core'); r.recalc(); r.shieldUp = true; await __mm.run(0.2);
        return { none, all: vis() };
      });
      await shot('v3-module-ladung');
      await g.close();
      const off = Object.entries(mods.none).filter(([, v]) => v).map(([k]) => k), on = Object.entries(mods.all).filter(([, v]) => !v).map(([k]) => k);
      ok(off.length === 0, `ohne Modul trotzdem sichtbar: ${off.join(', ')}`);
      ok(on.length === 0, `Modul am Rover nicht sichtbar: ${on.join(', ')}`);
      return `Bohrerstufen bei Stufe 1/6/11/16/21: Größe ${tiers.map((x) => x.scale).join('/')}, fünf Farben; Ladung leer/halb/voll zeigt ${cargo.join('/')} Würfel; alle fünf Module am Rover sichtbar`;
    },
  },
  {
    id: 'V8', name: 'Keine fremden Grafiken, Marken oder Figuren',
    async run(env) {
      // Alles entsteht im Code: ausgeliefert und im Quelltext liegen keine Bild-, Ton- oder Schriftdateien, nichts wird nachgeladen
      const media = /\.(png|jpe?g|gif|webp|avif|svg|ico|mp3|ogg|wav|m4a|woff2?|ttf|otf|glb|gltf|obj|fbx)$/i;
      const found = [...files(join(env.root, 'dist')), ...files(join(env.root, 'src')), ...files(join(env.root, 'public'))].filter((f) => media.test(f));
      ok(found.length === 0, `Mediendateien gefunden: ${found.join(', ')}`);
      const code = files(join(env.root, 'src')).filter((f) => /\.(js|css)$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n') + readFileSync(join(env.root, 'index.html'), 'utf8');
      const urls = [...code.matchAll(/https?:\/\/[^\s'"`)<]+/g)].map((m) => m[0]).filter((u) => !/^http:\/\/www\.w3\.org\//.test(u));
      ok(urls.length === 0, `Verweise auf fremde Adressen: ${[...new Set(urls)].join(', ')}`);
      return 'keine Bild-, Ton-, Schrift- oder Modelldateien im Quelltext und in der Auslieferung, keine Verweise auf fremde Adressen; Formen, Texturen und Klänge entstehen im Code';
    },
  },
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
