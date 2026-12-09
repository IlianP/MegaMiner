// Abnahmetests für MegaMiner. Jede Prüfung gehört zu einem Akzeptanzkriterium aus docs/KONZEPT.md (Teil C).
//
//   node tests/run.mjs                  alle Prüfungen gegen den frischen Build
//   node tests/run.mjs --only K1,S6     nur einzelne Kriterien oder Gruppen (kern, welten, gefahr, steuerung, grafik, klang, technik)
//   node tests/run.mjs --kurz           ohne den langen Autopilot-Durchlauf
//   node tests/run.mjs --live https://… zusätzlich die veröffentlichte Adresse prüfen (T5)
//   node tests/run.mjs --dev            gegen den Entwicklungsserver statt gegen den Build
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { build, preview, createServer } from 'vite';
import { loadPlaywright, GL_ARGS, Fail } from './lib.mjs';
import { longRun } from './cases/durchlauf.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'tests/out');
mkdirSync(out, { recursive: true });

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const only = (value('--only') || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const live = value('--live') || process.env.MM_LIVE_URL || null;

const groups = ['kern', 'spielstand', 'welten', 'gefahr', 'steuerung', 'grafik', 'klang', 'technik'];
let tests = [];
for (const g of groups) {
  const mod = await import(`./cases/${g}.mjs`);
  for (const t of mod.default) tests.push({ ...t, group: g });
}
if (only.length) tests = tests.filter((t) => only.includes(t.group) || t.id.split(',').some((id) => only.includes(id.trim().toLowerCase())));
if (flag('--kurz')) tests = tests.filter((t) => !t.long);
if (!live) tests = tests.filter((t) => !t.live);

// ---------- Server ----------
let server, url;
if (flag('--dev')) {
  server = await createServer({ root, logLevel: 'error', server: { port: 5300 + Math.floor(Math.random() * 300), host: '127.0.0.1' } });
  await server.listen();
  url = `http://127.0.0.1:${server.httpServer.address().port}`;
} else {
  if (!flag('--no-build')) await build({ root, logLevel: 'error' });
  server = await preview({ root, logLevel: 'error', preview: { port: 5300 + Math.floor(Math.random() * 300), host: '127.0.0.1' } });
  url = `http://127.0.0.1:${server.httpServer.address().port}`;
}

const { chromium } = loadPlaywright();
const browser = await chromium.launch({ args: GL_ARGS, executablePath: process.env.MM_CHROME || undefined });

const env = { browser, url, root, out, live, _long: null };
env.longRun = () => (env._long ||= longRun(env));

console.log(`MegaMiner-Tests gegen ${url}${live ? ' und ' + live : ''} – ${tests.length} Prüfungen\n`);
if (tests.some((t) => t.long)) env.longRun().catch(() => {});   // läuft im Hintergrund schon los

const results = [];
for (const t of tests) {
  const t0 = Date.now();
  let status = 'ok', info = '';
  try {
    const r = await t.run(env);
    info = r === undefined ? '' : String(r);
  } catch (e) {
    status = 'FEHLER';
    info = e instanceof Fail ? e.message : `${e.message}\n${(e.stack || '').split('\n').slice(1, 4).join('\n')}`;
  }
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  results.push({ id: t.id, name: t.name, group: t.group, status, info, seconds: +secs });
  console.log(`${status === 'ok' ? '✓' : '✗'} ${t.id.padEnd(8)} ${t.name}  (${secs} s)\n    ${info.split('\n').join('\n    ')}`);
}

await browser.close();
await (server.close ? server.close() : server.httpServer.close());

const failed = results.filter((r) => r.status !== 'ok');
writeFileSync(resolve(out, 'report.json'), JSON.stringify({ date: new Date().toISOString(), url, live, results }, null, 2));
console.log(`\n${results.length - failed.length} von ${results.length} Prüfungen bestanden.${failed.length ? ' Fehlgeschlagen: ' + failed.map((f) => f.id).join(', ') : ''}`);
console.log(`Bericht: tests/out/report.json, Bildschirmfotos: tests/out/`);
process.exit(failed.length ? 1 : 0);
