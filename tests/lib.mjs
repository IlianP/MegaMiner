// Gemeinsame Helfer für die Tests: Browser starten, Spiel öffnen, prüfen, mit echter Eingabe fahren.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export function loadPlaywright() {
  try { return require('playwright'); } catch (e) { /* weiter unten */ }
  try { return require('@playwright/test'); } catch (e) { /* weiter unten */ }
  throw new Error('Playwright fehlt. Installieren mit: npm i -D playwright && npx playwright install chromium');
}

export const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=user-gesture-required'];

export class Fail extends Error {}

export function ok(cond, msg) { if (!cond) throw new Fail(msg); }
export function near(a, b, tol, msg) { if (Math.abs(a - b) > tol) throw new Fail(`${msg}: ${a} statt ${b} (±${tol})`); }
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const VIEWS = {
  desktop: { w: 1280, h: 720, touch: false },
  portrait: { w: 360, h: 740, touch: true },
  landscape: { w: 915, h: 412, touch: true },
};

// Öffnet das Spiel in einem frischen Kontext (leerer Spielstand).
export async function openGame(env, opts = {}) {
  const v = opts.view || VIEWS.desktop;
  const ctx = await env.browser.newContext({
    viewport: { width: v.w, height: v.h }, deviceScaleFactor: 1, hasTouch: !!v.touch, isMobile: !!v.touch, locale: opts.locale || 'de-DE',
  });
  const page = await ctx.newPage();
  const errors = [], hosts = new Set();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('Seitenfehler: ' + e.message));
  page.on('request', (r) => { try { const u = new URL(r.url()); if (u.protocol.startsWith('http')) hosts.add(u.host); } catch (e) { /* data: usw. */ } });
  const query = opts.query === undefined ? 'debug=1&fresh=1&q=low&lang=de' : opts.query;
  const url = (opts.base || env.url) + '/' + (query ? '?' + query : '');
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__mm, null, { timeout: 30000 });
  if (opts.start) await page.evaluate(() => { __mm.start(); });
  return { ctx, page, errors, hosts, url, close: () => ctx.close() };
}

export const snap = (page) => page.evaluate(() => __mm.snapshot());

// Wartet, bis eine Bedingung im Spiel gilt (echte Zeit).
export async function until(page, fn, arg, timeout = 15000) {
  await page.waitForFunction(fn, arg, { timeout, polling: 50 });
}

// Fährt mit echter Eingabe zu einem Punkt der Welt. kind: 'keyboard' | 'mouse' | 'touch'.
// Die Kamera schaut immer nach Norden: Welt +x ist rechts, Welt −z ist oben.
export async function driveTo(page, kind, tx, tz, opts = {}) {
  const stopR = opts.stopR ?? 0.9, timeout = opts.timeout ?? 20000;
  const t0 = Date.now();
  const keys = new Set();
  const setKeys = async (want) => {
    for (const k of [...keys]) if (!want.has(k)) { await page.keyboard.up(k); keys.delete(k); }
    for (const k of want) if (!keys.has(k)) { await page.keyboard.down(k); keys.add(k); }
  };
  const vp = page.viewportSize();
  let cdp = null, touching = false;
  const anchor = { x: Math.round(vp.width * 0.5), y: Math.round(vp.height * 0.62) };
  const touch = async (type, x, y) => {
    if (!cdp) cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  };
  let reached = false, mouseDown = false, tick = 0;
  try {
    while (Date.now() - t0 < timeout) {
      const s = await page.evaluate(() => { const r = __mm.game.rig, i = __mm.input; return { x: r.pos.x, z: r.pos.z, sx: i._rig ? i._rig.x : innerWidth / 2, sy: i._rig ? i._rig.y : innerHeight / 2, state: __mm.game.state }; });
      const dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz);
      if (d < stopR || (opts.until && await page.evaluate(opts.until))) { reached = true; break; }
      const ux = dx / d, uz = dz / d;
      if (kind === 'keyboard') {
        const want = new Set();
        if (d > 2.5) {
          if (ux > 0.38) want.add('KeyD'); else if (ux < -0.38) want.add('KeyA');
          if (uz < -0.38) want.add('KeyW'); else if (uz > 0.38) want.add('KeyS');
        } else {
          // kurz vor dem Ziel: nur noch die Achse mit echtem Abstand, und in kurzen Tastendrücken (sonst schießt der Rover drüber)
          const m = Math.min(0.3, stopR * 0.6);
          if (dx > m) want.add('KeyD'); else if (dx < -m) want.add('KeyA');
          if (dz < -m) want.add('KeyW'); else if (dz > m) want.add('KeyS');
          if (tick++ % 2) want.clear();
        }
        await setKeys(want);
      } else if (kind === 'mouse') {
        // weit weg: Vollgas; kurz vor dem Ziel den Zeiger nah an den Rover legen (langsam heranfahren)
        const r = d > 3 ? Math.min(vp.width, vp.height) * 0.3 : 34;
        await page.mouse.move(s.sx + ux * r, s.sy + uz * r);
        if (!mouseDown) { await page.mouse.down(); mouseDown = true; }
      } else {
        if (!touching) { await touch('touchStart', anchor.x, anchor.y); touching = true; }
        const k = d > 3 ? 60 : 22;
        await touch('touchMove', anchor.x + ux * k, anchor.y + uz * k);
      }
      await sleep(40);
    }
  } finally {
    if (kind === 'keyboard') await setKeys(new Set());
    if (mouseDown) await page.mouse.up();
    if (touching) await touch('touchEnd', 0, 0);
  }
  return reached;
}

// Rechtecke sichtbarer Elemente (für Layout- und Größenprüfungen)
export function rects(page, selector) {
  return page.evaluate((sel) => [...document.querySelectorAll(sel)].map((el) => {
    const r = el.getBoundingClientRect(), st = getComputedStyle(el);
    const visible = r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none' && +st.opacity > 0.05 && !el.closest('.hidden');
    return { id: el.id || el.getAttribute('data-a') || el.getAttribute('data-set') || el.className, x: r.left, y: r.top, w: r.width, h: r.height, visible };
  }).filter((r) => r.visible), selector);
}

export const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
