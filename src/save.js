// Spielstand im localStorage. Nur dauerhafte Werte; die Blöcke einer Welt entstehen beim Laden neu.
const KEY = 'megaminer.save.v1';

export function defaultProfile() {
  return {
    v: 1,
    coins: 0,
    levels: { drill: 1, speed: 1, cargo: 1, magnet: 1, armor: 1, smelter: 1 },
    paid: {},                 // angezahlte Beträge je Kauffeld
    modules: [],
    world: 0,                 // aktuelle Welt
    maxWorld: 0,              // höchste freigeschaltete Welt
    done: [false, false, false, false, false],
    quest: [0, 0, 0, 0, 0],   // Zielschritt je Welt
    questN: 0,                // Fortschritt im laufenden Schritt
    keys: [[], [], [], [], []],
    relics: [[], [], [], [], []],
    gate: [false, false, false, false, false],
    cargo: [],                // Fracht als Liste [typ, welt]
    smelt: [],                // Schmelze: [Stück in Arbeit, deren Wert, fertige Münzen]
    turbo: 0,
    ngPlus: 0,
    stats: { time: 0, blocks: 0, kills: 0, earned: 0, bestCombo: 0, deaths: 0 },
    worldStats: [0, 0, 0, 0, 0].map(() => ({ time: 0, blocks: 0, kills: 0, earned: 0, bestCombo: 0 })),
    settings: { difficulty: 'normal', quality: 'auto', music: 0.6, sfx: 0.8, muted: false, lang: null },
    seenHints: {},
  };
}

function merge(base, data) {
  for (const k in data) {
    if (data[k] && typeof data[k] === 'object' && !Array.isArray(data[k]) && base[k] && typeof base[k] === 'object') merge(base[k], data[k]);
    else base[k] = data[k];
  }
  return base;
}

export const SLOTS = 4;
const SLOT_KEY = 'megaminer.slot';
const keyOf = (s) => (s === 0 ? KEY : `${KEY}.s${s}`);   // Spielstand 1 liegt am bisherigen Platz

export function activeSlot() {
  try { const s = +localStorage.getItem(SLOT_KEY); return Number.isInteger(s) && s >= 0 && s < SLOTS ? s : 0; } catch (e) { return 0; }
}
export function setActiveSlot(s) { try { localStorage.setItem(SLOT_KEY, String(s)); } catch (e) { /* egal */ } }

function read(slot) {
  try {
    const raw = localStorage.getItem(keyOf(slot));
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data && data.v === 1 ? merge(defaultProfile(), data) : null;
  } catch (e) { return null; }
}

export function loadProfile() {
  const p = read(activeSlot());
  return p ? { profile: p, existed: true } : { profile: defaultProfile(), existed: false };
}

// Vor einem Neuladen (Platzwechsel, Import, Löschen) darf der laufende Stand nichts mehr überschreiben
let locked = false;
export function lockSaves() { locked = true; }

export function saveProfile(p) {
  if (locked) return false;
  try { localStorage.setItem(keyOf(activeSlot()), JSON.stringify(p)); return true; } catch (e) { return false; }
}

export function clearProfile(slot = activeSlot()) {
  try { localStorage.removeItem(keyOf(slot)); } catch (e) { /* egal */ }
}

// Kurzangaben zu allen Spielständen (null = leer)
export function slotInfos() {
  const out = [];
  for (let s = 0; s < SLOTS; s++) {
    const p = read(s);
    out.push(p && (p.stats.time > 0 || p.coins > 0 || p.maxWorld > 0) ? {
      world: p.maxWorld, done: p.done.filter(Boolean).length, time: p.stats.time, coins: p.coins, drill: p.levels.drill,
      blocks: p.stats.blocks, kills: p.stats.kills, relics: p.relics.reduce((n, r) => n + r.length, 0), ngPlus: p.ngPlus, difficulty: p.settings.difficulty,
    } : null);
  }
  return out;
}

// Spielstand als Text für eine Datei
export function exportSlot(slot) {
  const p = read(slot);
  return p ? JSON.stringify({ game: 'megaminer', format: 1, saved: new Date().toISOString(), profile: p }) : null;
}

// Text aus einer Datei prüfen und in einen Spielstand schreiben; liefert true bei Erfolg
export function importSlot(slot, text) {
  try {
    if (typeof text !== 'string' || text.length > 400000) return false;
    const data = JSON.parse(text);
    const src = data && data.game === 'megaminer' ? data.profile : data;
    if (!src || typeof src !== 'object' || src.v !== 1 || typeof src.levels !== 'object' || typeof src.stats !== 'object') return false;
    const p = merge(defaultProfile(), src);
    const num = (v, lo, hi) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : lo);
    p.coins = num(p.coins, 0, 1e15);
    p.world = Math.round(num(p.world, 0, 4)); p.maxWorld = Math.round(num(p.maxWorld, p.world, 4));
    for (const k of Object.keys(defaultProfile().levels)) p.levels[k] = Math.round(num(p.levels[k], 1, 999));
    for (const k of ['done', 'quest', 'keys', 'relics', 'gate', 'worldStats']) if (!Array.isArray(p[k]) || p[k].length !== 5) return false;
    if (!Array.isArray(p.modules)) return false;
    localStorage.setItem(keyOf(slot), JSON.stringify(p));
    return true;
  } catch (e) { return false; }
}
