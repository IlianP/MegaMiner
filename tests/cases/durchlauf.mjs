// Ein kompletter Autopilot-Durchlauf durch alle fünf Welten auf „Normal“.
// Mehrere Kriterien (K2–K5, L3, G2, A1, A4, V5, T1, T3) lesen ihre Messwerte aus diesem einen Lauf.
import { openGame } from '../lib.mjs';

export async function longRun(env) {
  const g = await openGame(env, { start: true });
  const data = await g.page.evaluate(async () => {
    const game = __mm.game, T = __mm.T;
    __mm.autopilot(true); __mm.fast(true);
    const d = { samples: 0, noQuest: 0, noTarget: 0, noTargetAt: [], arrivals: [], hazardMin: Infinity, hazards: 0, intensity: {}, bossBars: [], best: {} };

    // Vorwarnzeit aller Boss-Angriffe mitschreiben
    const hz = game.hazards;
    for (const [name, at] of [['zone', 3], ['line', 5]]) {
      const orig = hz[name].bind(hz);
      hz[name] = (...a) => { if (game.boss.active) { d.hazards++; if (a[at] < d.hazardMin) d.hazardMin = a[at]; } return orig(...a); };
    }
    const si = __mm.audio.setIntensity.bind(__mm.audio);
    __mm.audio.setIntensity = (l) => { d.intensity[l] = (d.intensity[l] || 0) + 1; si(l); };

    const best = () => { const o = game.world.ores; d.best[game.worldIndex] = Math.max(o[T.A].value, o[T.B].value, o[T.C].value); };
    best();
    game.on((type) => {
      if (type === 'bossStart') d.bossBars.push(!document.getElementById('boss').classList.contains('hidden'));
      if (type === 'arrived') {
        const w = game.worldIndex, o = game.world.ores;
        best();
        d.arrivals.push({ world: w, drill: game.profile.levels.drill, breakTime: o[T.A].hp / game.rig.dps, valueA: o[T.A].value, prevBest: d.best[w - 1] });
      }
    });

    let left = 6600;
    while (left > 0) {
      const s = await __mm.run(10); left -= 10;
      if (s.state === 'play' && s.questType) {
        d.samples++;
        if (!s.questText) d.noQuest++;
        if (!s.target) { d.noTarget++; if (d.noTargetAt.length < 6) d.noTargetAt.push(`Welt ${s.world + 1} Ziel ${s.questType}`); }
      }
      if (s.done[4]) break;
    }
    const s = __mm.snapshot(), prof = game.profile;
    const ev = __mm.log.events; let gap = 0;
    for (let i = 1; i < ev.length; i++) gap = Math.max(gap, ev[i].calm - ev[i - 1].calm);
    return {
      ...d, done: prof.done.slice(), modules: prof.modules.slice(), levels: { ...prof.levels },
      minutes: prof.worldStats.map((w) => w.time / 60), total: prof.stats.time / 60, deaths: prof.stats.deaths,
      gap, events: ev.length, eventTypes: [...new Set(ev.map((e) => e.type))],
      sfx: Object.keys(__mm.log.sfx), errors: __mm.log.errors.slice(0, 10), perf: __mm.perf(), endWorld: s.world,
    };
  });
  data.consoleErrors = g.errors.slice(0, 10);
  data.hosts = [...g.hosts];
  data.host = new URL(g.url).host;
  await g.close();
  return data;
}
