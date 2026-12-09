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
];
