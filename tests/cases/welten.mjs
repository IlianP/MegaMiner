// Levelwechsel: L1–L5
import { openGame, ok, sleep } from '../lib.mjs';

// Bereitet einen Rover mit Fracht und Münzen vor und stellt ihn auf den Lift.
const PREP = `(() => {
  const game = __mm.game, rig = game.rig;
  __mm.levels({ drill: 4, speed: 3, cargo: 3, magnet: 2, armor: 3, smelter: 2 });
  __mm.coins(1234);
  for (let i = 0; i < 7; i++) rig.addCargo(3, 0xe9793a);
  __mm.quest(game.quests.findIndex((q) => q.t === 'lift'));
  game.base.liftAsked = false;
  __mm.tp(6.4, -2.4, 0);
  const p = game.profile;
  return { coins: p.coins, levels: { ...p.levels }, modules: p.modules.slice(), cargo: rig.cargoCount, cargoValue: rig.cargoValue };
})()`;

const STATE = `(() => { const game = __mm.game, p = game.profile, rig = game.rig; return { coins: p.coins, levels: { ...p.levels }, modules: p.modules.slice(), cargo: rig.cargoCount, cargoValue: rig.cargoValue, world: game.worldIndex, done: p.done.slice(), quest: game.qi, quests: game.quests.length, boss: game.boss.state, state: game.state, menu: __mm.menu }; })()`;

export default [
  {
    id: 'L1,L4', name: 'Weltwechsel: nichts geht verloren, Fahrt ≤ 10 s, nie ins Hauptmenü',
    async run(env) {
      const g = await openGame(env, { start: true });
      const page = g.page;
      await page.evaluate(() => { __mm.render(false); });
      const a = await page.evaluate(PREP);
      // echte Zeit: der Spieler klickt nichts, die Fahrt läuft von selbst weiter
      const menus = new Set(); let sawTravel = false;
      const t0 = Date.now();
      while (Date.now() - t0 < 16000) {
        const st = await page.evaluate(() => ({ menu: __mm.menu, busy: __mm.travelBusy, arrived: __mm.log.counts.arrived || 0, shown: !document.getElementById('travel').classList.contains('hidden') }));
        if (st.menu) menus.add(st.menu);
        if (st.shown) sawTravel = true;
        if (st.arrived && !st.busy) break;
        await sleep(100);
      }
      await page.screenshot({ path: `${env.out}/l4-ankunft.png` });
      const b = await page.evaluate(STATE);
      const dur = await page.evaluate(() => __mm.app.travel.lastDuration);
      await g.close();
      ok(b.world === 1, `nicht in Welt 2 angekommen (Welt ${b.world + 1}, Zustand ${b.state})`);
      ok(sawTravel, 'keine Fahrt-Einblendung gesehen');
      ok(!menus.has('title'), 'Übergang führte ins Hauptmenü');
      ok(dur > 0 && dur <= 10, `Übergang dauerte ${dur.toFixed(1)} s`);
      ok(b.coins === a.coins, `Münzen ${a.coins} → ${b.coins}`);
      ok(JSON.stringify(a.levels) === JSON.stringify(b.levels), 'Upgrade-Stufen verändert');
      ok(b.cargo === a.cargo && b.cargoValue === a.cargoValue, `Fracht ${a.cargo} → ${b.cargo}`);
      ok(a.modules.every((m) => b.modules.includes(m)) && b.modules.length === a.modules.length + 1, `Module ${a.modules} → ${b.modules}`);
      return `Fahrt ${dur.toFixed(1)} s ohne Klick; Münzen ${b.coins}, Stufen ${Object.values(b.levels).join('/')} (Schmelze ${b.levels.smelter}), Fracht ${b.cargo} unverändert; neues Modul: ${b.modules.join(',')}`;
    },
  },
  {
    id: 'L2', name: 'Jede Welt schaltet ein sichtbares, wirksames Modul frei',
    async run(env) {
      const g = await openGame(env, { start: true });
      const r = await g.page.evaluate(async () => {
        const game = __mm.game, rig = game.rig, p = game.profile, out = [];
        __mm.god(true);
        for (let w = 0; w < 5; w++) {
          __mm.world(w);
          const before = { drillR: rig.drillR, speed: rig.maxSpeed, laser: rig.hasLaser, shield: rig.hasShield, n: p.modules.length };
          const res = game.completeWorld();
          const id = res.module;
          let effect = '', visible = false;
          if (id === 'saws') { effect = rig.drillR > before.drillR * 1.3 ? 'breitere Bahn' : ''; visible = rig.saws.every((s) => s.visible); }
          if (id === 'laser') { effect = rig.hasLaser && !before.laser ? 'schießt selbst' : ''; visible = rig.laserMesh.visible; }
          if (id === 'afterburner') { effect = rig.maxSpeed > before.speed * 1.1 ? 'schneller' : ''; visible = rig.flames.every((f) => f.visible); }
          if (id === 'shield') {
            __mm.tp(0, 3, 0); await __mm.run(10);                 // Schild lädt sich auf
            visible = rig.shieldUp && rig.shieldMesh.visible;
            __mm.god(false); rig.invuln = 0; const hp = rig.hp; rig.hurt(10); __mm.god(true);
            effect = rig.hp === hp && !rig.shieldUp ? 'fängt Treffer ab' : '';
          }
          if (id === 'core') { const d0 = rig.dps; p.ngPlus = 1; rig.recalc(); effect = rig.dps > d0 * 1.9 ? 'doppelte Bohrkraft im Neuen Spiel+' : ''; p.ngPlus = 0; rig.recalc(); visible = !!rig.coreMesh && rig.coreMesh.visible; }
          out.push({ w, id, added: p.modules.length === before.n + 1, effect, visible });
        }
        return out;
      });
      await g.close();
      for (const m of r) {
        ok(m.id && m.added, `Welt ${m.w + 1} schaltet kein Modul frei`);
        ok(m.effect, `Modul ${m.id} wirkt nicht`);
        ok(m.visible, `Modul ${m.id} ist am Rover nicht sichtbar`);
      }
      return r.map((m) => `${m.id}: ${m.effect}`).join(' · ');
    },
  },
  {
    id: 'L3', name: 'Start-Erz der neuen Welt bricht in ≤ 1 s und ist wertvoll genug', long: true,
    async run(env) {
      const d = await env.longRun();
      // erste Ankunft in jeder neuen Welt (die Rückkehr in Welt 1 nach dem Abspann zählt nicht)
      const arr = [1, 2, 3, 4].map((w) => d.arrivals.find((a) => a.world === w));
      ok(arr.every(Boolean), `Ankünfte nur in Welt ${d.arrivals.map((a) => a.world + 1).join(', ')}`);
      for (const a of arr) {
        ok(a.breakTime <= 1, `Welt ${a.world + 1}: erstes Erz braucht ${a.breakTime.toFixed(2)} s (Bohrer ${a.drill})`);
        ok(a.valueA >= a.prevBest, `Welt ${a.world + 1}: Start-Erz ${a.valueA} < bestes Erz der Vorwelt ${a.prevBest}`);
      }
      return arr.map((a) => `Welt ${a.world + 1}: ${a.breakTime.toFixed(2)} s, Wert ${a.valueA} ≥ ${a.prevBest}`).join(' · ');
    },
  },
  {
    id: 'L5', name: 'Frühere Welten bleiben erreichbar und abgeschlossen',
    async run(env) {
      const g = await openGame(env, { start: true });
      const page = g.page;
      await page.evaluate(() => { __mm.render(false); __mm.fast(true); });
      await page.evaluate(PREP);
      await page.waitForFunction(() => __mm.game.worldIndex === 1 && !__mm.travelBusy && __mm.game.state === 'play', null, { timeout: 20000 });
      const inW2 = await page.evaluate(async () => { __mm.autopilot(true); await __mm.run(40); __mm.autopilot(false); return { quest: __mm.game.qi, qn: __mm.game.qn }; });
      // Zum Lift fahren öffnet die Weltkarte; Welt 1 wählen
      await page.evaluate(() => { __mm.game.base.liftAsked = false; __mm.tp(6.4, -2.4, 0); });
      await page.waitForFunction(() => __mm.menu === 'map', null, { timeout: 10000 });
      await page.screenshot({ path: `${env.out}/l5-weltkarte.png` });
      const cards = await page.evaluate(() => [...document.querySelectorAll('.wcard')].map((c) => ({ w: +c.dataset.w, disabled: c.disabled })));
      await page.click('.wcard[data-w="0"]');
      await page.waitForFunction(() => __mm.game.worldIndex === 0 && !__mm.travelBusy && __mm.game.state === 'play', null, { timeout: 20000 });
      const back = await page.evaluate(STATE);
      // … und wieder zurück in Welt 2
      await page.evaluate(() => { __mm.game.base.liftAsked = false; __mm.tp(6.4, -2.4, 0); });
      await page.waitForFunction(() => __mm.menu === 'map', null, { timeout: 10000 });
      await page.click('.wcard[data-w="1"]');
      await page.waitForFunction(() => __mm.game.worldIndex === 1 && !__mm.travelBusy && __mm.game.state === 'play', null, { timeout: 20000 });
      const again = await page.evaluate(STATE);
      await g.close();
      ok(cards.length === 5 && cards.filter((c) => !c.disabled).map((c) => c.w).join() === '0', `Weltkarte: ${JSON.stringify(cards)}`);
      ok(back.world === 0 && back.done[0], 'Welt 1 nicht mehr abgeschlossen');
      ok(back.quest === back.quests && back.boss === 'dead', `Welt 1 beginnt von vorn (Ziel ${back.quest}/${back.quests}, Boss ${back.boss})`);
      ok(again.quest === inW2.quest, `Fortschritt in Welt 2 verloren (Ziel ${inW2.quest} → ${again.quest})`);
      return `Weltkarte bietet Welt 1 an (3–5 gesperrt); Welt 1 bleibt abgeschlossen (Boss besiegt, freies Spiel); Fortschritt in Welt 2 (Ziel ${again.quest}) bleibt`;
    },
  },
];
