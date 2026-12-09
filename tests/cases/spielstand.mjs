// Spielstände: vier Plätze, Export und Import
import { readFileSync } from 'node:fs';
import { openGame, ok, sleep } from '../lib.mjs';

export default [
  {
    id: 'K9', name: 'Vier Spielstände mit Export und Import',
    async run(env) {
      const g = await openGame(env, { query: 'debug=1&q=low&lang=de', start: true });
      const page = g.page;
      // Stand 1 anspielen und speichern
      await page.evaluate(async () => { __mm.coins(777); __mm.levels({ drill: 4 }); __mm.autopilot(true); await __mm.run(20); __mm.autopilot(false); __mm.game.save(); });
      const before = await page.evaluate(() => { const p = __mm.game.profile; return { coins: Math.round(p.coins), drill: p.levels.drill, time: Math.round(p.stats.time) }; });
      ok(before.time >= 19, `Spielzeit wird nicht gezählt (${before.time} s)`);
      await page.evaluate(() => { __mm.app.toTitle(); });
      await page.click('[data-a="saves"]');
      const cards = await page.$$eval('.slot', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
      ok(cards.length === 4, `${cards.length} Spielstände`);
      ok(/Welt 1 von 5/.test(cards[0]) && /Spielzeit/.test(cards[0]) && /aktiv/.test(cards[0]), `Karte 1: ${cards[0]}`);
      ok(cards.slice(1).every((c) => /leer/.test(c)), 'Plätze 2–4 sind nicht leer');
      await page.screenshot({ path: `${env.out}/k9-spielstaende.png` });
      // exportieren
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-a="slot-export"][data-s="0"]')]);
      const file = await dl.path(), text = readFileSync(file, 'utf8');
      ok(dl.suggestedFilename() === 'megaminer-spielstand-1.json' && JSON.parse(text).game === 'megaminer', 'Exportdatei stimmt nicht');
      // in Platz 3 importieren
      const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-a="slot-import"][data-s="2"]')]);
      await fc.setFiles(file);
      await page.waitForFunction(() => /importiert/.test(document.querySelector('.note').textContent), null, { timeout: 5000 });
      // kaputte Datei wird abgelehnt
      const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-a="slot-import"][data-s="3"]')]);
      await fc2.setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hallo":1}') });
      await page.waitForFunction(() => /kein MegaMiner/.test(document.querySelector('.note').textContent), null, { timeout: 5000 });
      // Platz 2 neu beginnen: leerer Stand, Platz 1 bleibt
      await Promise.all([page.waitForNavigation(), page.click('[data-a="slot-load"][data-s="1"]')]);
      await page.waitForFunction(() => window.__mm, null, { timeout: 30000 });
      const fresh = await page.evaluate(() => ({ coins: __mm.game.profile.coins, drill: __mm.game.profile.levels.drill }));
      ok(fresh.coins === 0 && fresh.drill === 1, `Platz 2 ist nicht leer: ${JSON.stringify(fresh)}`);
      // Platz 3 laden: gleicher Stand wie exportiert
      await page.click('[data-a="saves"]');
      await Promise.all([page.waitForNavigation(), page.click('[data-a="slot-load"][data-s="2"]')]);
      await page.waitForFunction(() => window.__mm, null, { timeout: 30000 });
      const got = await page.evaluate(() => { const p = __mm.game.profile; return { coins: Math.round(p.coins), drill: p.levels.drill, time: Math.round(p.stats.time) }; });
      ok(got.coins === before.coins && got.drill === before.drill && got.time === before.time, `Import weicht ab: ${JSON.stringify(got)} statt ${JSON.stringify(before)}`);
      // löschen (zweiter Tipp bestätigt)
      await page.click('[data-a="saves"]');
      await page.click('[data-a="slot-delete"][data-s="0"]'); await sleep(100);
      await page.click('[data-a="slot-delete"][data-s="0"]');
      await page.waitForFunction(() => /leer/.test(document.querySelector('.slot').textContent), null, { timeout: 5000 });
      // der aktive Platz 3 ist dabei unverändert geblieben
      ok(/Welt 1 von 5/.test(await page.$eval('.slot.sel', (e) => e.textContent)), 'aktiver Platz hat sich verändert');
      ok(g.errors.length === 0, `Konsolenfehler: ${g.errors[0]}`);
      await g.close();
      return `vier Plätze mit freigeschalteter Welt und Spielzeit; Export als Datei, Import in Platz 3 ergibt denselben Stand (${before.coins} Münzen, Bohrer ${before.drill}, ${before.time} s); fremde Datei wird abgelehnt; Löschen nach Rückfrage`;
    },
  },
  {
    id: 'K10', name: 'Neues Spiel nutzt einen freien Platz; Erfolge, Relikt-Vision und Schmelz-Balken',
    async run(env) {
      for (const [name, w, h] of [['hoch', 412, 915], ['quer', 915, 412]]) {
        const g = await openGame(env, { query: 'debug=1&q=low&lang=de', start: true, view: { w, h, touch: true } });
        const page = g.page;
        await page.evaluate(async () => { __mm.coins(4321); await __mm.run(2); __mm.game.save(); __mm.app.toTitle(); });
        // Spielstand-Knöpfe dürfen sich nicht überlappen oder abgeschnitten sein
        await page.click('[data-a="saves"]');
        const bad = await page.$$eval('.slot .row', (rows) => rows.flatMap((r) => { const b = [...r.querySelectorAll('.btn')].map((e) => ({ t: e.textContent.trim(), r: e.getBoundingClientRect(), cut: e.scrollWidth > e.clientWidth + 1 })); const out = b.filter((x) => x.cut).map((x) => x.t); for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const A = b[i].r, B = b[j].r; if (A.left < B.right - 1 && B.left < A.right - 1 && A.top < B.bottom - 1 && B.top < A.bottom - 1) out.push(b[i].t + '/' + b[j].t); } return out; }));
        ok(bad.length === 0, `${name}: Knöpfe überlappen oder sind abgeschnitten: ${bad.join(', ')}`);
        await page.screenshot({ path: `${env.out}/k10-spielstaende-${name}.png` });
        await page.keyboard.press('Escape');
        await page.click('[data-a="achs"]');
        ok(await page.$$eval('.ach', (e) => e.length) >= 10, `${name}: Erfolge fehlen`);
        await page.screenshot({ path: `${env.out}/k10-erfolge-${name}.png` });
        await page.click('[data-a="achs-back"]');
        // Neues Spiel: ohne Rückfrage auf Platz 2, Platz 1 bleibt
        await page.click('[data-a="new"]');
        await page.waitForFunction(() => __mm.game.state === 'play');
        const st = await page.evaluate(() => ({ slot: localStorage.getItem('megaminer.slot'), old: JSON.parse(localStorage.getItem('megaminer.save.v1')).coins, coins: __mm.game.profile.coins, toast: document.getElementById('toasts').textContent }));
        ok(st.slot === '1' && Math.round(st.old) === 4321 && st.coins === 0, `${name}: neuer Platz ${JSON.stringify(st)}`);
        ok(/bleibt erhalten/.test(st.toast), `${name}: Hinweis fehlt (${st.toast})`);
        // Kauf-Fenster liegt bei Touch-Bedienung unten in Daumennähe
        await page.evaluate(async () => { __mm.coins(500); __mm.tp(-7.5, 6.6); await __mm.run(1); __mm.app.external = false; });
        await page.waitForFunction(() => !document.getElementById('shop').classList.contains('hidden'), null, { timeout: 8000 });
        const sr = await page.$eval('#shop', (e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight }; });
        ok(sr.top > sr.h * 0.5 && sr.bottom <= sr.h, `${name}: Kauf-Fenster liegt nicht unten (${Math.round(sr.top)}–${Math.round(sr.bottom)} von ${sr.h})`);
        await page.screenshot({ path: `${env.out}/k10-kauf-${name}.png` });
        // Kipp-Hinweis mit Vollbild-Knopf
        await page.evaluate(() => __tilt());
        const tr = await page.$eval('#tilt', (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, w: innerWidth, txt: e.textContent }; });
        ok(tr.l >= 0 && tr.r <= tr.w && /Vollbild/.test(tr.txt), `${name}: Kipp-Hinweis passt nicht (${JSON.stringify(tr)})`);
        await page.screenshot({ path: `${env.out}/k10-kipp-${name}.png` });
        await page.click('#tilt .x');
        ok(await page.evaluate(() => !document.getElementById('tilt') && __mm.game.profile.settings.noTilt === true), `${name}: Hinweis lässt sich nicht abschalten`);
        await page.evaluate(async () => { __mm.tp(0, 2); await __mm.run(0.5); });
        // Schmelz-Balken
        await page.evaluate(async () => { __mm.game.rig.setCargo(40, 400, Array(40).fill(10)); __mm.tp(-3.6, -0.6); await __mm.run(2.5); __mm.app.external = false; });
        await page.waitForFunction(() => !document.getElementById('smeltbar').classList.contains('hidden') && parseInt(document.getElementById('sb-fill').style.width, 10) > 0, null, { timeout: 8000 });
        // Relikt-Vision
        await page.evaluate(() => __mm.app.menus.pause());
        await page.click('[data-a="vision"]');
        const px = await page.$eval('#vision-c', (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const set = new Set(); for (let i = 0; i < d.length; i += 4 * 97) set.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); return set.size; });
        ok(px >= 4, `${name}: Vision ist leer (${px} Farben)`);
        await page.screenshot({ path: `${env.out}/k10-vision-${name}.png` });
        await g.close();
      }
      return 'Hoch- und Querformat: Knöpfe der Spielstände sauber, Erfolge-Seite, neues Spiel landet ohne Rückfrage auf Platz 2 mit Hinweis, Schmelz-Balken läuft, Relikt-Vision zeigt einen Kartenausschnitt';
    },
  },
  {
    id: 'K11', name: 'Neues Spiel+ ist wirklich härter, Erfolge bleiben, Menüs halten die Zeit an',
    async run(env) {
      const g = await openGame(env, { query: 'debug=1&q=low&lang=de', start: true, view: { w: 412, h: 915, touch: true } });
      const page = g.page;
      const r = await page.evaluate(async () => {
        const G = __mm.game, p = G.profile;
        __mm.levels({ drill: 25, speed: 24, cargo: 24, magnet: 24, armor: 24, smelter: 24 });
        p.done = [true, true, true, true, true]; p.maxWorld = 4; p.stats.blocks = 30000;
        G.rig.recalc(); await __mm.run(2.5);
        const before = { ach: p.ach.slice(), boss: G.boss.maxHp };
        G.startNgPlus(); G.loadWorld(0, {}); G.rig.recalc(); await __mm.run(2.5);
        return { before, ach: p.ach.slice(), boss: G.boss.maxHp, dps: G.rig.dps, oreA: G.world.ores[1].minLevel, oreB: G.world.ores[2].minLevel, quest: G.quests.map((q) => q.text.de).join(' | ') };
      });
      ok(r.before.ach.includes('w1') && r.before.ach.includes('w2'), `Welt-Erfolge fehlen vor dem Neustart: ${r.before.ach}`);
      ok(['w1', 'w2', 'b3', 'n1'].every((id) => r.ach.includes(id)), `Erfolge nach dem Neustart: ${r.ach}`);
      const secs = r.boss / r.dps;
      ok(secs > 20, `Boss der zweiten Runde hält nur ${secs.toFixed(1)} s Dauerfeuer aus`);
      ok(r.oreA <= 25 && r.oreB > 25, `Erz der zweiten Runde passt nicht zum Bohrer 25 (A ab ${r.oreA}, B ab ${r.oreB})`);
      ok(/Stufe 26/.test(r.quest), `Ziele der zweiten Runde: ${r.quest}`);
      // Erfolge-Seite: nichts zurückgesetzt
      await page.evaluate(() => { __mm.app.external = false; __mm.app.menus.pause(); });
      // Weiter-Knopf liegt in der unteren Bildhälfte
      const rb = await page.$eval('[data-a="resume"]', (e) => { const b = e.getBoundingClientRect(); return (b.top + b.bottom) / 2 / innerHeight; });
      ok(rb > 0.5, `Weiter-Knopf liegt zu weit oben (${rb.toFixed(2)})`);
      await page.click('[data-a="achs"]');
      const txt = await page.$eval('.card', (e) => e.textContent);
      ok(!/\b0\/5\b|\b0\/1\b/.test(txt), `Erfolge-Seite zeigt zurückgesetzte Werte: ${txt.slice(0, 300)}`);
      // Im Erfolge-Menü steht die Zeit
      const t0 = await page.evaluate(() => __mm.game.playTime); await sleep(700);
      const t1 = await page.evaluate(() => [__mm.game.playTime, __mm.app.paused]);
      ok(t1[1] === true && t1[0] === t0, `Spiel läuft im Erfolge-Menü weiter (${t0} → ${t1[0]})`);
      await page.screenshot({ path: `${env.out}/k11-erfolge.png` });
      await page.click('[data-a="achs-back"]');
      // Diagnose
      const d = JSON.parse(await page.evaluate(() => __mm.app.diagnose()));
      ok(d.game === 'megaminer' && d.round === 2 && d.boss.max > 0 && d.profile.levels.drill === 25 && d.ores.length === 4, 'Diagnose unvollständig');
      ok(await page.$('[data-a="diag"]'), 'Diagnose-Knopf fehlt im Pausenmenü');
      await page.screenshot({ path: `${env.out}/k11-pause.png` });
      await g.close();
      // Älterer Neues-Spiel+-Stand in einer Welt, die mit dem Bohrer nicht mehr zu schaffen ist: Runde beginnt in Welt 1, Hinweis bleibt sichtbar
      const g2 = await openGame(env, { query: 'debug=1&q=low&lang=de', start: true, view: { w: 412, h: 915, touch: true } });
      await g2.page.evaluate(async () => {
        const G = __mm.game, p = G.profile;
        __mm.levels({ drill: 25, speed: 24, cargo: 24, magnet: 24, armor: 24, smelter: 24 });
        p.ngPlus = 1; delete p.ngHard; p.world = 2; p.maxWorld = 2; p.done = [true, true, false, false, false];
        G.save();
      });
      await g2.page.goto(g2.page.url().replace('fresh=1&', ''), { waitUntil: 'load' });
      await g2.page.waitForFunction(() => window.__mm && __mm.game.worldIndex >= 0);
      const mig = await g2.page.evaluate(() => { const p = __mm.game.profile; __mm.start(); return { world: __mm.game.worldIndex, max: p.maxWorld, drill: p.levels.drill, hard: p.ngHard, banner: document.getElementById('banner').textContent }; });
      ok(mig.world === 0 && mig.max === 0 && mig.drill === 25 && mig.hard === true, `Umstellung alter Stand: ${JSON.stringify(mig)}`);
      ok(/Runde 2/.test(mig.banner), `Hinweis zur Umstellung wird überdeckt („${mig.banner}“)`);
      await g2.close();
      return `zweite Runde: Boss hält ${secs.toFixed(0)} s Dauerfeuer aus, Ziele ab Bohrer 26; Erfolge bleiben erhalten; Zeit steht in allen Menüs; Diagnose kopierbar`;
    },
  },
];
