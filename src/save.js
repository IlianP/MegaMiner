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

export function loadProfile() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { profile: defaultProfile(), existed: false };
    const data = JSON.parse(raw);
    if (!data || data.v !== 1) return { profile: defaultProfile(), existed: false };
    return { profile: merge(defaultProfile(), data), existed: true };
  } catch (e) {
    return { profile: defaultProfile(), existed: false };
  }
}

export function saveProfile(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); return true; } catch (e) { return false; }
}

export function clearProfile() {
  try { localStorage.removeItem(KEY); } catch (e) { /* egal */ }
}
