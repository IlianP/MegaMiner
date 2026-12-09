// Technik und Hosting: T1–T6
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { openGame, ok, sleep } from '../lib.mjs';

export default [
  {
    id: 'T1', name: 'Statische Seite, keine Anfragen an fremde Adressen', long: true,
    async run(env) {
      const g = await openGame(env);
      const page = g.page;
      await page.click('[data-a="play"]');
      await page.evaluate(async () => { __mm.autopilot(true); });
      await sleep(6000);
      const own = new URL(g.url).host;
      const hosts = [...g.hosts];
      await g.close();
      ok(hosts.every((h) => h === own), `fremde Adressen: ${hosts.filter((h) => h !== own).join(', ')}`);
      const d = await env.longRun();
      ok(d.hosts.every((h) => h === d.host), `im Durchlauf fremde Adressen: ${d.hosts.join(', ')}`);
      const files = existsSync(resolve(env.root, 'dist')) ? readdirSync(resolve(env.root, 'dist'), { recursive: true }).filter((f) => /\.(html|js|css)$/.test(String(f))) : [];
      return `nur ${own} angefragt (Spielstart mit Ton und kompletter Durchlauf); ausgeliefert werden ${files.length} statische Dateien, kein Server-Code`;
    },
  },
  {
    id: 'T2', name: 'JavaScript und CSS zusammen ≤ 500 kB (gzip)',
    async run(env) {
      const dir = resolve(env.root, 'dist/assets');
      ok(existsSync(dir), 'kein Build vorhanden (dist/assets fehlt)');
      let total = 0; const parts = [];
      for (const f of readdirSync(dir)) {
        if (!/\.(js|css)$/.test(f)) continue;
        const gz = gzipSync(readFileSync(resolve(dir, f)), { level: 9 }).length;
        total += gz; parts.push(`${f.replace(/-[\w-]{8}\./, '.')} ${(gz / 1000).toFixed(0)} kB`);
      }
      ok(total > 0 && total <= 500000, `${(total / 1000).toFixed(0)} kB`);
      return `${(total / 1000).toFixed(0)} kB (${parts.join(', ')})`;
    },
  },
  {
    id: 'T3', name: 'Autopilot-Durchlauf ohne Konsolenfehler', long: true,
    async run(env) {
      const d = await env.longRun();
      ok(d.done.every(Boolean), 'Durchlauf nicht vollständig');
      ok(d.errors.length === 0 && d.consoleErrors.length === 0, `Fehler: ${[...d.errors, ...d.consoleErrors].slice(0, 3).join(' | ')}`);
      return `fünf Welten in ${d.total.toFixed(0)} Spielminuten, 0 Fehler in der Konsole`;
    },
  },
  {
    id: 'T4', name: 'Läuft in Chrome, keine Browser-Sonderwege',
    async run(env) {
      const version = env.browser.version();
      const src = resolve(env.root, 'src');
      const sniff = [];
      for (const f of readdirSync(src, { recursive: true })) {
        if (!String(f).endsWith('.js')) continue;
        const text = readFileSync(resolve(src, String(f)), 'utf8');
        if (/navigator\.userAgent|navigator\.vendor|\bfirefox\b|\bsafari\b/i.test(text.replace(/\/\/.*$/gm, ''))) sniff.push(String(f));
      }
      ok(sniff.length === 0, `Browser-Weichen in: ${sniff.join(', ')}`);
      return `alle Prüfungen laufen in Chromium ${version}; im Code keine Browser-Weichen`;
    },
  },
  {
    id: 'T5', name: 'Unter https auf Cloudflare erreichbar', live: true,
    async run(env) {
      ok(/^https:\/\//.test(env.live), 'Adresse ist nicht https');
      const res = await fetch(env.live, { redirect: 'follow' });
      ok(res.status === 200, `Status ${res.status}`);
      const server = res.headers.get('server') || '';
      ok(/cloudflare/i.test(server), `Server-Kennung: ${server}`);
      const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
      const { chromium } = await import('../lib.mjs').then((m) => m.loadPlaywright());
      const browser = await chromium.launch({ proxy: proxy ? { server: proxy } : undefined, args: (await import('../lib.mjs')).GL_ARGS });
      try {
        const g = await openGame({ browser, url: env.live.replace(/\/$/, '') }, { query: 'debug=1&fresh=1&q=low&lang=de', start: true });
        const r = await g.page.evaluate(async () => { __mm.autopilot(true); await __mm.run(30); return { blocks: __mm.snapshot().stats.blocks, errors: __mm.log.errors.length }; });
        const hosts = [...g.hosts];
        await g.page.screenshot({ path: `${env.out}/t5-live.png` });
        await g.close();
        ok(r.blocks > 5 && r.errors === 0 && g.errors.length === 0, `live: ${r.blocks} Blöcke, Fehler ${g.errors[0] || r.errors}`);
        ok(hosts.length === 1, `live fremde Adressen: ${hosts.join(', ')}`);
        return `${env.live} antwortet mit 200 über Cloudflare; Spiel startet dort und läuft fehlerfrei (${r.blocks} Blöcke in 30 s)`;
      } finally { await browser.close(); }
    },
  },
  {
    id: 'T6', name: 'README beschreibt Start, Build, Tests, Veröffentlichung',
    async run(env) {
      const p = resolve(env.root, 'README.md');
      ok(existsSync(p), 'README.md fehlt');
      const text = readFileSync(p, 'utf8');
      for (const [what, re] of [['Start', /npm run dev/], ['Build', /npm run build/], ['Tests', /npm test/], ['Veröffentlichung', /wrangler|Cloudflare/i]]) ok(re.test(text), `Abschnitt „${what}“ fehlt`);
      return `README.md, ${text.split('\n').length} Zeilen, mit Start, Build, Tests und Veröffentlichung`;
    },
  },
];
