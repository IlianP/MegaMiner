// Sound: A1–A6. Die Klänge werden über dieselbe Synthese in einen Offline-Kontext gerechnet und vermessen.
import { openGame, ok, sleep } from '../lib.mjs';

// Läuft im Browser: rechnet einen Klang und liefert Kennwerte (Pegel, Helligkeit, Dauer).
const MEASURE = `window.__measure = async (spec, n = 1) => {
  const acc = { peak: 0, rms: 0, zcr: 0, bright: 0, dur: 0, bad: 0, list: [] };
  for (let k = 0; k < n; k++) {
    const r = await __mm.audio.renderOffline({ ...spec, samples: true });
    const x = r.samples, sr = r.sampleRate, gate = Math.max(1e-5, r.peak * 0.02);
    let zc = 0, act = 0, diff = 0, abs = 0, last = 0, prev = 0;
    for (let i = 1; i < x.length; i++) {
      const a = Math.abs(x[i]);
      if (a > gate) { act++; last = i; }
      if ((x[i] >= 0) !== (prev >= 0)) zc++;
      diff += Math.abs(x[i] - prev); abs += a; prev = x[i];
    }
    const zcr = zc / (x.length / sr), bright = abs > 0 ? diff / abs : 0;
    acc.peak = Math.max(acc.peak, r.peak); acc.rms += r.rms / n; acc.zcr += zcr / n; acc.bright += bright / n; acc.dur += last / sr / n; acc.bad += r.nonFinite;
    acc.list.push(bright);
    if (r.notes != null) {
      // Musik: gespielte Noten, dazu aus dem Klang selbst die hörbaren Einsätze und der Höhenanteil
      acc.notes = r.notes;
      const win = Math.round(sr * 0.01), m = Math.floor(x.length / win), e = new Float32Array(m);
      for (let j = 0; j < m; j++) { let s = 0; for (let q = 1; q < win; q++) { const d = x[j * win + q] - x[j * win + q - 1]; s += d * d; } e[j] = Math.sqrt(s / win); }
      let top = 0, on = 0, hold = 0, hf = 0;
      for (let j = 0; j < m; j++) { if (e[j] > top) top = e[j]; hf += e[j] / m; }
      for (let j = 4; j < m; j++) { if (hold > 0) { hold--; continue; } if (e[j] > top * 0.03 && e[j] > (e[j - 1] + e[j - 2] + e[j - 3] + e[j - 4]) * 0.4) { on++; hold = 4; } }
      acc.onsets = on; acc.hf = hf;
    }
  }
  return acc;
};`;

async function audioPage(env) {
  const g = await openGame(env);
  await g.page.evaluate(MEASURE);
  return g;
}

const rel = (a, b) => Math.abs(a - b) / Math.max(1e-9, Math.max(Math.abs(a), Math.abs(b)));
const db = (p) => (20 * Math.log10(p)).toFixed(1);

export default [
  {
    id: 'A1', name: 'Mindestens 40 Geräusche, im Spiel ausgelöst, keines stumm', long: true,
    async run(env) {
      const g = await audioPage(env);
      const r = await g.page.evaluate(async () => { const out = {}; for (const n of __mm.audio.SFX_NAMES) out[n] = await __measure({ kind: 'sfx', name: n }); return out; });
      await g.close();
      const names = Object.keys(r);
      const silent = names.filter((n) => !(r[n].peak > 0.02 && r[n].rms > 0.0008) || r[n].bad > 0);
      ok(names.length >= 40, `nur ${names.length} Geräusche`);
      ok(silent.length === 0, `stumm oder fehlerhaft: ${silent.join(', ')}`);
      const d = await env.longRun();
      const unknown = d.sfx.filter((n) => !names.includes(n));
      ok(unknown.length === 0, `im Spiel verwendet, aber nicht vorhanden: ${unknown.join(', ')}`);
      ok(d.sfx.length >= 40, `im Durchlauf nur ${d.sfx.length} verschiedene Geräusche ausgelöst`);
      return `${names.length} Geräusche, keines stumm (leisestes ${db(Math.min(...names.map((n) => r[n].peak)))} dBFS); im Autopilot-Durchlauf ${d.sfx.length} verschiedene ausgelöst`;
    },
  },
  {
    id: 'A2', name: 'Sechs Materialklassen mit eigenem Anschlag- und Bruchklang',
    async run(env) {
      const g = await audioPage(env);
      const r = await g.page.evaluate(async () => {
        const out = { mats: __mm.audio.MATERIALS, hit: {}, brk: {} };
        for (const m of out.mats) { out.hit[m] = await __measure({ kind: 'sfx', name: 'hit', opts: { mat: m } }, 4); out.brk[m] = await __measure({ kind: 'sfx', name: 'break', opts: { mat: m, step: 0 } }, 4); }
        return out;
      });
      await g.close();
      ok(r.mats.length === 6, `${r.mats.length} Materialklassen`);
      const same = [];
      for (const kind of ['hit', 'brk']) for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
        const a = r[kind][r.mats[i]], b = r[kind][r.mats[j]];
        ok(a.peak > 0.02 && b.peak > 0.02, `${kind} ${r.mats[i]}/${r.mats[j]} stumm`);
        if (Math.max(rel(a.bright, b.bright), rel(a.dur, b.dur), rel(a.zcr, b.zcr)) < 0.08) same.push(`${kind}: ${r.mats[i]} ≈ ${r.mats[j]}`);
      }
      ok(same.length === 0, `kaum unterscheidbar: ${same.join(', ')}`);
      return 'Bruchklang (Helligkeit/Dauer): ' + r.mats.map((m) => `${m} ${r.brk[m].bright.toFixed(2)}/${r.brk[m].dur.toFixed(2)} s`).join(' · ');
    },
  },
  {
    id: 'A3', name: 'Tonhöhe streut, Bruchklang steigt mit der Combo',
    async run(env) {
      const g = await audioPage(env);
      const r = await g.page.evaluate(async () => {
        const spread = await __measure({ kind: 'sfx', name: 'hit', opts: { mat: 'rock' } }, 10);
        const steps = [];
        for (const s of [0, 3, 6, 9, 12]) steps.push((await __measure({ kind: 'sfx', name: 'break', opts: { mat: 'rock', step: s } }, 6)).zcr);
        const coin = [];
        for (const s of [0, 4, 8]) coin.push((await __measure({ kind: 'sfx', name: 'coin', opts: { step: s } }, 4)).zcr);
        return { list: spread.list, steps, coin };
      });
      await g.close();
      const lo = Math.min(...r.list), hi = Math.max(...r.list);
      ok((hi - lo) / hi > 0.01, `zehn Anschläge klingen gleich (${lo.toFixed(3)}–${hi.toFixed(3)})`);
      ok(r.steps[4] > r.steps[0] * 1.08 && r.steps[2] > r.steps[0], `Bruchklang steigt nicht mit der Combo: ${r.steps.map((v) => v.toFixed(0)).join(' → ')}`);
      ok(r.coin[2] > r.coin[0] * 1.05, `Münzklang steigt nicht: ${r.coin.map((v) => v.toFixed(0)).join(' → ')}`);
      return `zehn Anschläge streuen um ${(((hi - lo) / hi) * 100).toFixed(0)} %; Bruchklang über Combo-Stufen 0/3/6/9/12: ${r.steps.map((v) => v.toFixed(0)).join(' → ')} Nulldurchgänge/s`;
    },
  },
  {
    id: 'A4', name: 'Fünf Musikthemen, fünf Klangteppiche, drei Dichten', long: true,
    async run(env) {
      const g = await audioPage(env);
      const r = await g.page.evaluate(async () => {
        const music = [], amb = [];
        for (let w = 0; w < 5; w++) {
          const row = [];
          for (let i = 0; i < 3; i++) row.push(await __measure({ kind: 'music', world: w, intensity: i, seconds: 8 }));
          music.push(row);
          amb.push(await __measure({ kind: 'ambient', world: w, seconds: 4 }));
        }
        return { music, amb };
      });
      await g.close();
      const prob = [];
      for (let w = 0; w < 5; w++) {
        const m = r.music[w];
        if (!m.every((x) => x.rms > 0.003)) prob.push(`Musik Welt ${w + 1} zu leise`);
        // Dichte = gespielte Noten je Zeit; die dichteste Stufe darf dabei nicht leiser sein als die ruhigste
        if (!(m[1].notes >= m[0].notes * 1.15 && m[2].notes >= m[1].notes * 1.15)) prob.push(`Musik Welt ${w + 1}: Dichten nicht steigend (${m.map((x) => x.notes).join('/')} Noten in 8 s)`);
        if (!(m[2].rms >= m[0].rms * 0.95)) prob.push(`Musik Welt ${w + 1}: dichteste Stufe leiser als die ruhigste (${m.map((x) => x.rms.toFixed(3)).join('/')})`);
        // … und die Stufen müssen sich auch im Klang unterscheiden: mehr hörbare Einsätze, dann mehr Höhen
        if (!(m[1].onsets >= m[0].onsets * 1.4 + 3)) prob.push(`Musik Welt ${w + 1}: mittlere Stufe nicht hörbar dichter als die ruhige (${m[0].onsets}/${m[1].onsets} Einsätze)`);
        if (!(m[2].hf >= m[1].hf * 1.2)) prob.push(`Musik Welt ${w + 1}: dichte Stufe nicht hörbar kräftiger als die mittlere (${m[1].hf.toFixed(4)}/${m[2].hf.toFixed(4)})`);
        if (!(r.amb[w].rms > 0.0005)) prob.push(`Klangteppich Welt ${w + 1} stumm`);
        for (let v = w + 1; v < 5; v++) {
          if (Math.max(rel(m[1].bright, r.music[v][1].bright), rel(m[1].zcr, r.music[v][1].zcr), rel(m[1].rms, r.music[v][1].rms)) < 0.02) prob.push(`Musik Welt ${w + 1} ≈ Welt ${v + 1}`);
          if (Math.max(rel(r.amb[w].bright, r.amb[v].bright), rel(r.amb[w].zcr, r.amb[v].zcr), rel(r.amb[w].rms, r.amb[v].rms)) < 0.02) prob.push(`Klangteppich Welt ${w + 1} ≈ Welt ${v + 1}`);
        }
      }
      ok(prob.length === 0, prob.join('\n'));
      const d = await env.longRun();
      ok([0, 1, 2].every((l) => d.intensity[l] > 0), `im Spiel benutzte Dichten: ${JSON.stringify(d.intensity)}`);
      return `Noten in 8 s je Welt (ruhig<mittel<dicht): ${r.music.map((m) => m.map((x) => x.notes).join('<')).join(' · ')}; im Durchlauf wechselte die Dichte ${Object.values(d.intensity).reduce((a, b) => a + b, 0)}-mal`;
    },
  },
  {
    id: 'A5', name: 'Kein Übersteuern (Spitze unter 0 dBFS)',
    async run(env) {
      const g = await audioPage(env);
      const r = await g.page.evaluate(async () => {
        const names = __mm.audio.SFX_NAMES; let single = 0, worst = '';
        for (const n of names) { const m = await __measure({ kind: 'sfx', name: n }); if (m.peak > single) { single = m.peak; worst = n; } }
        // Lastfall: 40 laute Klänge in anderthalb Sekunden
        const loud = ['explosion', 'bossRoar', 'bossDie', 'break', 'coin', 'turboStart', 'destroyed', 'impact', 'meteor', 'questDone'];
        const events = []; for (let i = 0; i < 40; i++) events.push({ name: loud[i % loud.length], opts: { step: i % 12 }, at: (i * 0.037) % 1.5 });
        const multi = await __measure({ kind: 'multi', events, seconds: 3 });
        let music = 0; for (let w = 0; w < 5; w++) music = Math.max(music, (await __measure({ kind: 'music', world: w, intensity: 2, seconds: 8 })).peak);
        return { single, worst, multi: multi.peak, music };
      });
      await g.close();
      for (const [k, v] of [['Einzelklang ' + r.worst, r.single], ['40 Klänge zugleich', r.multi], ['Musik', r.music]]) ok(v < 1, `${k}: Spitze ${v.toFixed(3)}`);
      return `Spitzen: lautester Einzelklang (${r.worst}) ${db(r.single)} dBFS · 40 Klänge zugleich ${db(r.multi)} dBFS · Musik ${db(r.music)} dBFS`;
    },
  },
  {
    id: 'A6', name: 'Getrennte Regler, Stummtaste, Ton erst nach der ersten Eingabe',
    async run(env) {
      const g = await openGame(env);
      const page = g.page;
      await sleep(700);
      const before = await page.evaluate(() => __mm.audioReady);
      await page.evaluate(() => {
        window.__calls = [];
        const a = __mm.audio, sv = a.setVolume.bind(a), sm = a.setMuted.bind(a);
        a.setVolume = (k, v) => { window.__calls.push([k, v]); sv(k, v); };
        a.setMuted = (m) => { window.__calls.push(['muted', m]); sm(m); };
      });
      await page.click('[data-a="settings"]');                      // erste echte Eingabe
      await page.waitForFunction(() => __mm.audioReady, null, { timeout: 5000 });
      await page.locator('input[data-set="music"]').fill('20');
      const a = await page.evaluate(() => ({ ...__mm.app.profile.settings }));
      await page.locator('input[data-set="sfx"]').fill('35');
      const b = await page.evaluate(() => ({ ...__mm.app.profile.settings }));
      await page.click('[data-a="back"]');
      await page.click('[data-a="play"]');
      await page.waitForFunction(() => __mm.snapshot().state === 'play');
      await page.click('#btn-mute');
      const c = await page.evaluate(() => __mm.app.profile.settings.muted);
      await page.keyboard.press('KeyM');
      const d = await page.evaluate(() => __mm.app.profile.settings.muted);
      const calls = await page.evaluate(() => window.__calls);
      await g.close();
      ok(before === false, 'Ton läuft schon vor der ersten Eingabe');
      ok(a.music === 0.2 && a.sfx === 0.8, `nach Musikregler: Musik ${a.music}, Effekte ${a.sfx}`);
      ok(b.music === 0.2 && b.sfx === 0.35, `nach Effektregler: Musik ${b.music}, Effekte ${b.sfx}`);
      ok(calls.some((x) => x[0] === 'music' && x[1] === 0.2) && calls.some((x) => x[0] === 'sfx' && x[1] === 0.35), 'Regler erreichen den Ton nicht');
      ok(c === true && d === false && calls.some((x) => x[0] === 'muted' && x[1] === true), `Stummtaste: ${c}/${d}`);
      return 'vor der ersten Eingabe kein Ton; Musik- und Effektregler wirken getrennt (20 % / 35 %); Stummtaste und Taste M schalten um';
    },
  },
];
