// Gegner und Schwierigkeit: G1–G5
import { openGame, ok } from '../lib.mjs';

const TABLE = {
  easy: { hp: 0.6, dmg: 0.5, count: 0.6, loseCargo: 0, loseCoins: 0, bossHeal: 0, coinBonus: 1 },
  normal: { hp: 1, dmg: 1, count: 1, loseCargo: 1, loseCoins: 0, bossHeal: 0.2, coinBonus: 1 },
  hard: { hp: 1.5, dmg: 1.6, count: 1.4, loseCargo: 1, loseCoins: 0.1, bossHeal: 1, coinBonus: 1.25 },
};

export default [
  {
    id: 'G1', name: 'Drei Gegnerverhalten, ab Welt 2 mindestens zwei je Welt',
    async run(env) {
      const g = await openGame(env, { start: true });
      const r = await g.page.evaluate(async () => {
        const kinds = __mm.WORLDS.map((W) => W.enemies.map((e) => e.type));
        // Jedes Verhalten einmal wirklich auftreten lassen
        const seen = new Set(), game = __mm.game;
        __mm.god(true);
        for (let w = 0; w < 5 && seen.size < 3; w++) { __mm.world(w); __mm.tp(0, -30, 0); await __mm.run(25); for (const e of game.enemies.list) if (e.on) seen.add(e.type); }
        return { kinds, seen: [...seen] };
      });
      await g.close();
      const all = new Set(r.kinds.flat());
      ok(['chaser', 'shooter', 'charger'].every((k) => all.has(k)), `Verhalten: ${[...all]}`);
      ok(r.kinds.slice(1).every((k) => new Set(k).size >= 2), `Gegner je Welt: ${JSON.stringify(r.kinds)}`);
      ok(r.seen.length === 3, `im Spiel aufgetreten: ${r.seen}`);
      return r.kinds.map((k, i) => `Welt ${i + 1}: ${k.join('+')}`).join(' · ');
    },
  },
  {
    id: 'G2', name: 'Bosse mit Lebensleiste, ≥ 2 Mustern und ≥ 0,8 s Vorwarnung', long: true,
    async run(env) {
      const g = await openGame(env);
      const pats = await g.page.evaluate(() => __mm.WORLDS.map((W) => ({ boss: W.boss.name.de, types: [...new Set(W.boss.patterns.map((p) => p.t))], minDelay: Math.min(...W.boss.patterns.filter((p) => p.delay !== undefined).map((p) => p.delay)) })));
      await g.close();
      for (const p of pats) { ok(p.types.length >= 2, `${p.boss}: nur ${p.types.length} Muster`); ok(p.minDelay >= 0.8, `${p.boss}: Vorwarnung ${p.minDelay} s`); }
      const d = await env.longRun();
      ok(d.bossBars.length >= 5 && d.bossBars.every(Boolean), `Lebensleiste sichtbar: ${d.bossBars}`);
      ok(d.hazards > 20 && d.hazardMin >= 0.8, `kürzeste Vorwarnung im Kampf: ${d.hazardMin} s bei ${d.hazards} Angriffen`);
      return `${pats.map((p) => `${p.boss}: ${p.types.join('/')}`).join(' · ')}; kürzeste Vorwarnung in ${d.hazards} Angriffen: ${d.hazardMin.toFixed(2)} s`;
    },
  },
  {
    id: 'G3', name: 'Drei Schwierigkeitsstufen, im Spiel umstellbar',
    async run(env) {
      const g = await openGame(env, { start: true });
      const page = g.page;
      await page.evaluate(() => { __mm.render(false); });
      const before = await page.evaluate(() => { __mm.coins(321); return { d: __mm.snapshot().difficulty, dmg: __mm.game.scaledDamage(10), coins: __mm.game.profile.coins, time: __mm.game.playTime }; });
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => __mm.menu === 'pause');
      const seen = {};
      for (const d of ['easy', 'hard', 'normal', 'hard']) {
        await page.click(`.seg[data-set="difficulty"] button[data-v="${d}"]`);
        seen[d] = await page.evaluate(() => ({ ...__mm.game.diff, name: undefined, cur: __mm.snapshot().difficulty, scaled: __mm.game.scaledDamage(10) }));
      }
      await page.screenshot({ path: `${env.out}/g3-pause-einstellungen.png` });
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !__mm.menu && !__mm.paused);
      const after = await page.evaluate(() => ({ d: __mm.snapshot().difficulty, coins: __mm.game.profile.coins, state: __mm.game.state }));
      await g.close();
      for (const k of Object.keys(TABLE)) for (const f of Object.keys(TABLE[k])) ok(seen[k][f] === TABLE[k][f], `${k}.${f} ist ${seen[k][f]} statt ${TABLE[k][f]}`);
      ok(before.d === 'normal' && after.d === 'hard' && after.state === 'play' && after.coins === before.coins, `Umstellen im Spiel: ${before.d} → ${after.d}, Zustand ${after.state}`);
      ok(seen.hard.scaled === 16 && seen.easy.scaled === 5, `Schaden skaliert nicht (${seen.easy.scaled}/${seen.hard.scaled})`);
      return 'Werte wie in B5 (Leben ×0,6/1/1,5 · Schaden ×0,5/1/1,6 · Anzahl ×0,6/1/1,4 · Boss heilt 0/20/100 %); im Pausenmenü umgestellt, Spiel läuft mit gleichem Stand weiter';
    },
  },
  {
    id: 'G4', name: 'Zerstörung: nach ≤ 3 s an der Basis, Verlust nach Tabelle',
    async run(env) {
      const g = await openGame(env, { start: true });
      const r = await g.page.evaluate(async () => {
        const game = __mm.game, rig = game.rig, app = __mm.app, out = {};
        for (const d of ['easy', 'normal', 'hard']) {
          app.profile.settings.difficulty = d; app.applySettings();
          __mm.coins(1000); rig.setCargo(0, 0, []); for (let i = 0; i < 10; i++) rig.addCargo(2, 0xe9793a);
          __mm.tp(7, -7, 0); rig.invuln = 0; rig.hp = rig.maxHp;
          rig.hurt(99999);
          const dead = rig.dead; let t = 0;
          while (t < 5 && (rig.dead || Math.hypot(rig.pos.x, rig.pos.z) > 6)) { await __mm.run(0.1); t += 0.1; }
          out[d] = { dead, t, alive: !rig.dead, hp: rig.hp / rig.maxHp, dist: Math.hypot(rig.pos.x, rig.pos.z), cargo: rig.cargoCount, coins: game.profile.coins, respawn: __mm.log.counts.respawn || 0 };
          await __mm.run(1.5);
        }
        return out;
      });
      await g.close();
      for (const d of ['easy', 'normal', 'hard']) {
        const o = r[d];
        ok(o.dead, `${d}: Rover wurde nicht zerstört`);
        ok(o.alive && o.t <= 3 && o.dist <= 6, `${d}: nach ${o.t.toFixed(1)} s ${o.alive ? 'wieder da' : 'noch zerstört'}, ${o.dist.toFixed(1)} m von der Basis`);
      }
      ok(r.easy.cargo === 10 && r.easy.coins === 1000, `Entspannt: Fracht ${r.easy.cargo}, Münzen ${r.easy.coins}`);
      ok(r.normal.cargo === 0 && r.normal.coins === 1000, `Normal: Fracht ${r.normal.cargo}, Münzen ${r.normal.coins}`);
      ok(r.hard.cargo === 0 && Math.abs(r.hard.coins - 900) < 1, `Hart: Fracht ${r.hard.cargo}, Münzen ${r.hard.coins}`);
      return `zurück an der Basis nach ${r.easy.t.toFixed(1)} / ${r.normal.t.toFixed(1)} / ${r.hard.t.toFixed(1)} s; Entspannt: kein Verlust · Normal: Fracht weg · Hart: Fracht und 10 % Münzen weg`;
    },
  },
  {
    id: 'G5', name: 'Treffer sichtbar und hörbar, danach 1 s unverwundbar',
    async run(env) {
      const g = await openGame(env, { start: true });
      const r = await g.page.evaluate(async () => {
        const game = __mm.game, rig = game.rig, o = {};
        await __mm.run(1.5); rig.invuln = 0; rig.hp = rig.maxHp;
        const s0 = __mm.log.sfx.hurt || 0;
        const hit = () => { const h = rig.hp; rig.hurt(10); return h - rig.hp; };   // an der Basis heilt der Rover, daher je Treffer messen
        o.hp1 = hit(); o.invuln = rig.invuln; o.sound = (__mm.log.sfx.hurt || 0) - s0;
        o.flash = document.getElementById('hurt').classList.contains('on');
        o.hp2 = hit();
        await __mm.run(0.9); o.hp3 = hit();
        await __mm.run(0.2); o.hp4 = hit();
        return o;
      });
      await g.close();
      ok(r.hp1 === 10, `erster Treffer zog ${r.hp1} ab`);
      ok(r.sound >= 1, 'kein Trefferklang');
      ok(r.flash, 'kein rotes Aufblitzen');
      ok(r.invuln > 0.95 && r.invuln <= 1.05, `Unverwundbarkeit ${r.invuln} s`);
      ok(r.hp2 === 0 && r.hp3 === 0, `Treffer während der Schonzeit zählte (${r.hp2}/${r.hp3})`);
      ok(r.hp4 === 10, `nach 1,1 s kein neuer Treffer möglich (${r.hp4})`);
      return `Treffer: −10 Leben, Klang und rotes Aufblitzen; Schonzeit ${r.invuln.toFixed(2)} s, danach wieder verwundbar`;
    },
  },
];
