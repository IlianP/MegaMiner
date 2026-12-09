// Steuerung: S1–S9. Das Spiel wird mit echten Eingaben bedient (Touch, Maus, Tastatur).
import { openGame, ok, sleep, driveTo, rects, overlap, VIEWS } from '../lib.mjs';

const press = {
  // Schaltfläche so betätigen, wie es das Gerät tut
  async button(page, kind, sel) {
    if (kind === 'keyboard') { await page.focus(sel); await page.keyboard.press('Enter'); return; }
    const el = await page.waitForSelector(sel, { state: 'visible', timeout: 8000 });
    const b = await el.boundingBox();
    if (kind === 'touch') await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  },
};

// Einmal durch alles, was der Spieler tun muss – nur mit einer Eingabeart.
async function playWith(env, kind, view) {
  const g = await openGame(env, { view });
  const page = g.page, steps = [];
  const state = () => page.evaluate(() => { const s = __mm.snapshot(); return { blocks: s.stats.blocks, cargo: s.rig.cargo, coins: s.coins, drill: s.levels.drill, turboT: s.rig.turboT, world: s.world, state: s.state, menu: __mm.menu, paused: __mm.paused, device: __mm.device, x: s.rig.x, z: s.rig.z }; });
  try {
    // 1) Start aus dem Titelmenü
    if (kind === 'keyboard') await page.keyboard.press('Enter'); else await press.button(page, kind, '[data-a="play"]');
    await page.waitForFunction(() => __mm.snapshot().state === 'play' && !__mm.menu, null, { timeout: 8000 });
    steps.push('starten');

    // 2) Fahren und fräsen: nach Norden ins Gestein
    await driveTo(page, kind, 0, -13.5, { timeout: 15000, until: '__mm.snapshot().stats.blocks >= 4' });
    let s = await state();
    ok(s.blocks >= 4, `${kind}: nur ${s.blocks} Blöcke gefräst (Rover bei ${s.x.toFixed(1)}/${s.z.toFixed(1)})`);
    ok(s.device === kind, `${kind}: erkannte Eingabe ist ${s.device}`);
    steps.push(`fräsen (${s.blocks} Blöcke)`);

    // 3) Abliefern
    ok(await driveTo(page, kind, -3.6, -0.6, { timeout: 15000, stopR: 0.8, until: '(__mm.log.counts.deliver || 0) > 0' }), `${kind}: Schmelze nicht erreicht`);
    await page.waitForFunction(() => (__mm.log.counts.deliver || 0) > 0, null, { timeout: 8000 });
    steps.push('abliefern');

    // 4) Kaufen: aufs Bohrer-Feld fahren und stehen bleiben
    await page.evaluate(() => { __mm.coins(500); });
    const pad = await page.evaluate(() => { const p = __mm.game.base.pads.find((q) => q.u.id === 'drill'); return { x: p.x, z: p.z }; });
    ok(await driveTo(page, kind, pad.x, pad.z, { timeout: 15000, stopR: 0.6, until: '!!__mm.game.base.shopPad' }), `${kind}: Kauffeld nicht erreicht`);
    // stehen bleiben öffnet das Kauf-Fenster; gekauft wird erst auf Knopfdruck
    await page.waitForSelector('#shop:not(.hidden)', { timeout: 8000 });
    await sleep(700);
    ok((await page.evaluate(() => __mm.snapshot().levels.drill)) === 1, `${kind}: Kauf ohne Knopfdruck`);
    const shopText = await page.$eval('#shop', (e) => e.textContent);
    ok(/Bohrkraft/.test(shopText) && /10 → 12/.test(shopText), `${kind}: Kauf-Fenster erklärt die Stufe nicht: ${shopText}`);
    if (kind === 'keyboard') await page.keyboard.press('Space'); else await press.button(page, kind, '#shop-buy');
    await page.waitForFunction(() => __mm.snapshot().levels.drill >= 2, null, { timeout: 8000 });
    steps.push('kaufen');

    // 5) Turbo (erst vom Kauffeld herunter: dort kauft die Aktionstaste)
    ok(await driveTo(page, kind, 0, 2.2, { timeout: 15000, stopR: 0.9 }), `${kind}: kommt vom Kauffeld nicht weg`);
    await page.waitForFunction(() => !__mm.game.base.shopPad, null, { timeout: 4000 });
    await page.evaluate(() => { __mm.turbo(100); });
    if (kind === 'keyboard') await page.keyboard.press('Space');
    else if (kind === 'mouse') await page.mouse.click(view.w * 0.5, view.h * 0.45, { button: 'right' });
    else await press.button(page, kind, '#btn-turbo');
    await page.waitForFunction(() => __mm.snapshot().rig.turboT > 0, null, { timeout: 4000 });
    steps.push('Turbo');

    // 6) Pause und weiter
    if (kind === 'keyboard') await page.keyboard.press('Escape'); else await press.button(page, kind, '#btn-pause');
    await page.waitForFunction(() => __mm.menu === 'pause' && __mm.paused, null, { timeout: 4000 });
    if (kind === 'keyboard') await page.keyboard.press('Enter'); else await press.button(page, kind, '[data-a="resume"]');
    await page.waitForFunction(() => !__mm.menu && !__mm.paused, null, { timeout: 4000 });
    steps.push('Menü');

    // 7) Weltwechsel: zum Lift fahren, Bilanz bestätigen
    await page.evaluate(() => { __mm.quest(__mm.game.quests.findIndex((q) => q.t === 'lift')); });
    ok(await driveTo(page, kind, 6.4, -2.4, { timeout: 15000, stopR: 0.5, until: '__mm.travelBusy' }), `${kind}: Lift nicht erreicht`);
    await page.waitForSelector('#travel [data-a="go"]', { state: 'visible', timeout: 25000 }); // ohne Grafikkarte läuft die Spielzeit langsamer als die Uhr
    await sleep(300);
    if (kind === 'keyboard') await page.keyboard.press('Enter'); else await press.button(page, kind, '#travel [data-a="go"]');
    await page.waitForFunction(() => __mm.game.worldIndex === 1 && !__mm.travelBusy && __mm.snapshot().state === 'play', null, { timeout: 30000 });
    steps.push('Weltwechsel');
    ok(g.errors.length === 0, `Konsolenfehler: ${g.errors[0]}`);
    return steps.join(' → ');
  } catch (e) {
    await page.screenshot({ path: `${env.out}/fehler-${kind}.png` }).catch(() => {});
    e.message = `${kind}: nach „${steps[steps.length - 1] || 'Start'}“ – ${e.message}`;
    throw e;
  } finally { await g.close(); }
}

const HUD = ['#quest', '.meters', '#coins', '#btn-mute', '#btn-pause', '#btn-turbo'];

async function layout(page, view, label) {
  const problems = [];
  const boxes = [];
  for (const sel of HUD) { const r = await rects(page, sel); if (!r.length) problems.push(`${label}: ${sel} fehlt`); else boxes.push({ ...r[0], sel }); }
  for (const b of boxes) if (b.x < -0.5 || b.y < -0.5 || b.x + b.w > view.w + 0.5 || b.y + b.h > view.h + 0.5) problems.push(`${label}: ${b.sel} ragt aus dem Bild`);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i], boxes[j]) > 4) problems.push(`${label}: ${boxes[i].sel} überdeckt ${boxes[j].sel}`);
  const canvas = await page.evaluate(() => { const c = document.getElementById('game').getBoundingClientRect(); return { w: Math.round(c.width), h: Math.round(c.height), sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight }; });
  if (canvas.w !== view.w || canvas.h !== view.h) problems.push(`${label}: Spielfläche ${canvas.w}×${canvas.h} statt ${view.w}×${view.h}`);
  if (canvas.sw > view.w || canvas.sh > view.h) problems.push(`${label}: Seite ist größer als der Bildschirm (${canvas.sw}×${canvas.sh})`);
  return problems;
}

// Menükarte: alles Bedienbare muss im Bild liegen oder die Karte muss rollen können
async function menuFits(page, view, label) {
  return page.evaluate(([w, h, label]) => {
    const out = [], box = document.querySelector('#overlay .card, #overlay .title-box, #travel .card');
    if (!box) return [`${label}: kein Menü`];
    const scroller = [box, box.parentElement].find((el) => /auto|scroll/.test(getComputedStyle(el).overflowY));
    for (const el of box.querySelectorAll('button, input')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue;
      if (r.left < -0.5 || r.right > w + 0.5) out.push(`${label}: „${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20)}“ ragt seitlich heraus`);
      if ((r.top < -0.5 || r.bottom > h + 0.5) && !(scroller && scroller.scrollHeight > scroller.clientHeight)) out.push(`${label}: „${(el.textContent || '').trim().slice(0, 20)}“ liegt außerhalb und lässt sich nicht herrollen`);
    }
    return out;
  }, [view.w, view.h, label]);
}

export default [
  { id: 'S1', name: 'Nur mit Touch spielbar (Hochformat 360×740)', run: (env) => playWith(env, 'touch', VIEWS.portrait) },
  { id: 'S2', name: 'Nur mit Tastatur spielbar', run: (env) => playWith(env, 'keyboard', VIEWS.desktop) },
  { id: 'S3', name: 'Nur mit Maus spielbar', run: (env) => playWith(env, 'mouse', VIEWS.desktop) },
  {
    id: 'S5', name: 'Eingabeart wechselt von selbst, Hinweise folgen',
    async run(env) {
      const g = await openGame(env, { view: { w: 1280, h: 720, touch: true }, start: true });
      const page = g.page, seen = {};
      const read = () => page.evaluate(() => ({ device: __mm.device, hint: document.getElementById('hint').textContent.trim(), key: document.getElementById('turbo-key').textContent.trim() }));
      await page.keyboard.press('KeyW'); await sleep(150); seen.keyboard = await read();
      await page.mouse.move(700, 300); await page.mouse.down(); await sleep(150); await page.mouse.up(); seen.mouse = await read();
      await page.touchscreen.tap(640, 420); await sleep(150); seen.touch = await read();
      await page.keyboard.press('KeyD'); await sleep(150); seen.again = await read();
      await g.close();
      for (const k of ['keyboard', 'mouse', 'touch']) { ok(seen[k].device === k, `${k}: erkannt als ${seen[k].device}`); ok(seen[k].hint.length > 5, `${k}: kein Hinweis`); }
      ok(new Set([seen.keyboard.hint, seen.mouse.hint, seen.touch.hint]).size === 3, 'Hinweise unterscheiden sich nicht');
      ok(seen.again.device === 'keyboard' && seen.again.hint === seen.keyboard.hint, 'Rückwechsel zur Tastatur klappt nicht');
      return `Tastatur: „${seen.keyboard.hint}“ · Maus: „${seen.mouse.hint}“ · Touch: „${seen.touch.hint}“`;
    },
  },
  {
    id: 'S6', name: 'Hoch- und Querformat, Drehen im Spiel, nichts überdeckt',
    async run(env) {
      const problems = [];
      for (const [name, view] of Object.entries(VIEWS)) {
        const g = await openGame(env, { view, query: 'debug=1&fresh=1&q=med&lang=de' });
        const page = g.page;
        problems.push(...await menuFits(page, view, `${name} Titel`));
        await page.screenshot({ path: `${env.out}/s6-${name}-titel.png` });
        await page.evaluate(async () => { __mm.start(); __mm.autopilot(true); await __mm.run(35); });
        await sleep(900);
        problems.push(...await layout(page, view, `${name} Spiel`));
        await page.screenshot({ path: `${env.out}/s6-${name}-spiel.png` });
        await page.evaluate(() => { __mm.autopilot(false); __mm.app.pause(); });
        problems.push(...await menuFits(page, view, `${name} Pause`));
        await page.screenshot({ path: `${env.out}/s6-${name}-pause.png` });
        await page.evaluate(() => { __mm.app.menus.worldMap(); });
        problems.push(...await menuFits(page, view, `${name} Weltkarte`));
        await page.screenshot({ path: `${env.out}/s6-${name}-weltkarte.png` });
        await page.evaluate(() => { __mm.app.resume(); });
        if (view.touch) {
          // im laufenden Spiel drehen
          const turned = { w: view.h, h: view.w, touch: true };
          await page.setViewportSize({ width: turned.w, height: turned.h });
          await sleep(700);
          problems.push(...await layout(page, turned, `${name} gedreht`));
          await page.screenshot({ path: `${env.out}/s6-${name}-gedreht.png` });
          const st = await page.evaluate(() => __mm.snapshot().state);
          if (st !== 'play') problems.push(`${name}: nach dem Drehen Zustand ${st}`);
        }
        if (g.errors.length) problems.push(`${name}: Konsolenfehler ${g.errors[0]}`);
        await g.close();
      }
      ok(problems.length === 0, problems.join('\n'));
      return 'geprüft bei 1280×720, 360×740, 915×412 und nach dem Drehen: Anzeigen im Bild, keine Überdeckung, Menüs vollständig bedienbar';
    },
  },
  {
    id: 'S7', name: 'Bedienflächen mindestens 48 Pixel',
    async run(env) {
      const small = []; let count = 0;
      for (const [name, view] of Object.entries(VIEWS)) {
        const g = await openGame(env, { view });
        const page = g.page;
        const check = async (label) => {
          for (const r of await rects(page, '#hud button, #overlay button, #overlay input[type=range], #travel button')) {
            count++;
            if (r.w < 47.5 || r.h < 47.5) small.push(`${name} ${label}: ${r.id} ${Math.round(r.w)}×${Math.round(r.h)}`);
            if (r.x < 0 || r.y < 0 || r.x + r.w > view.w + 0.5) small.push(`${name} ${label}: ${r.id} außerhalb des Bildes`);
          }
        };
        await check('Titel');
        await page.evaluate(() => { __mm.app.menus.settings(); }); await check('Einstellungen');
        await page.evaluate(() => { __mm.start(); }); await sleep(300); await check('Spiel');
        await page.evaluate(() => { __mm.app.pause(); }); await check('Pause');
        await page.evaluate(() => { __mm.app.menus.worldMap(); }); await check('Weltkarte');
        await g.close();
      }
      ok(small.length === 0, small.slice(0, 12).join('\n'));
      return `${count} Bedienflächen in Titel, Einstellungen, Spiel, Pause und Weltkarte bei drei Bildgrößen: alle ≥ 48 px und im Bild`;
    },
  },
  {
    id: 'S8', name: 'Kein Scrollen, Zoomen, Markieren, Kontextmenü',
    async run(env) {
      const g = await openGame(env, { view: VIEWS.portrait, start: true });
      const page = g.page;
      const cdp = await page.context().newCDPSession(page);
      // wischen, doppelt tippen, lange drücken
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y: 500, id: 1 }] });
      for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 180, y: 500 - i * 40, id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.touchscreen.tap(180, 400); await page.touchscreen.tap(180, 400);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 420, id: 1 }] });
      await sleep(900);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      const r = await page.evaluate(() => {
        const c = document.getElementById('game'), cs = getComputedStyle(c), bs = getComputedStyle(document.body);
        const fire = (type) => { const e = new MouseEvent(type, { bubbles: true, cancelable: true }); c.dispatchEvent(e); return e.defaultPrevented; };
        return {
          touchAction: cs.touchAction, userSelect: bs.userSelect || bs.webkitUserSelect, overflow: bs.overflow,
          context: fire('contextmenu'), dbl: fire('dblclick'),
          scroll: scrollX + scrollY, scale: window.visualViewport ? window.visualViewport.scale : 1,
          selection: String(getSelection()).length, viewport: document.querySelector('meta[name=viewport]').content,
          state: __mm.snapshot().state,
        };
      });
      await g.close();
      ok(r.touchAction === 'none', `touch-action ist ${r.touchAction}`);
      ok(r.userSelect === 'none', `user-select ist ${r.userSelect}`);
      ok(r.context && r.dbl, 'Kontextmenü oder Doppelklick werden nicht unterdrückt');
      ok(r.scroll === 0 && r.scale === 1 && r.selection === 0, `gescrollt ${r.scroll}, Zoom ${r.scale}, markiert ${r.selection}`);
      ok(/user-scalable=no/.test(r.viewport), 'Viewport erlaubt Zoomen');
      ok(r.state === 'play', 'Spiel läuft nach den Gesten nicht weiter');
      return 'Wischen, Doppeltippen und langes Drücken: kein Scrollen, kein Zoom, keine Markierung, kein Kontextmenü';
    },
  },
  {
    id: 'S9', name: 'Tabwechsel pausiert und macht still',
    async run(env) {
      const g = await openGame(env);
      const page = g.page;
      await page.click('[data-a="play"]');                       // echte Eingabe schaltet auch den Ton frei
      await page.waitForFunction(() => __mm.snapshot().state === 'play' && __mm.audioReady, null, { timeout: 8000 });
      await sleep(400);
      const hide = (hidden) => page.evaluate((h) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
      await hide(true);
      await sleep(300);
      const a = await page.evaluate(() => ({ paused: __mm.paused, audio: __mm.audioReady, t: __mm.snapshot().playTime }));
      await sleep(600);
      const b = await page.evaluate(() => ({ t: __mm.snapshot().playTime }));
      await hide(false);
      await sleep(300);
      const c = await page.evaluate(() => ({ audio: __mm.audioReady, menu: __mm.menu }));
      await g.close();
      ok(a.paused, 'Spiel pausiert nicht');
      ok(!a.audio, 'Ton läuft im Hintergrund weiter');
      ok(b.t === a.t, 'Spielzeit läuft im Hintergrund weiter');
      ok(c.audio, 'Ton kommt nach der Rückkehr nicht wieder');
      return `versteckt: Spiel pausiert, Spielzeit steht, Ton angehalten; zurück: Ton läuft wieder, Pausenmenü wartet (${c.menu})`;
    },
  },
];
