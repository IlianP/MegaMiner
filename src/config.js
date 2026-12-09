// Alle Spielwerte an einer Stelle. Eine neue Welt ist ein neuer Eintrag in WORLDS.
import { nice } from './util.js';

export const GRID = { W: 88, H: 110, ox: -44, oz: -66, chunk: 8 };

export const LAYOUT = {
  baseR: 10.5,       // freie Fläche um die Basis
  zoneA: 24,         // Ende der Startzone
  wall: 26.5,        // Ende der Wand
  zoneB: 40,         // Ende der Mittelzone
  arena: { x: 0, z: -52, r: 11 },
  gate: { x: 0, z: -40.5, halfW: 2.5, z0: -43.5, z1: -38 },
  spawn: { x: 0, z: 3 },
  smelter: { x: -6.2, z: -3.2 },
  drop: { x: -3.6, z: -0.6, r: 1.7 },
  tray: { x: -6.6, z: 1.2 },
  lift: { x: 6.4, z: -2.4, r: 2.3 },
  pads: [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].map((x) => ({ x, z: 6.6 })),
};

// Blocktypen (Index in der Zellkarte)
export const T = { EMPTY: 0, A: 1, B: 2, C: 3, WALL: 4, BEDROCK: 5, KEY: 6, TNT: 7, GEODE: 8, GATE: 9, GOLD: 10, RELIC: 11 };

export const ZONE = { BASE: 0, A: 1, WALL: 2, B: 3, ARENA: 4, OUT: 5 };

// Skalierung je Welt: Werte ×6, Härte passend zu +5 Bohrerstufen.
export const DRILL_GROWTH = 1.18;
export const LEVELS_PER_WORLD = 5;
export const VALUE_PER_WORLD = 4.05;
// „Neues Spiel+“ zählt die Welten einfach weiter: im zweiten Durchgang ist Welt 1 so hart wie eine sechste Welt.
let CYCLE = 0;
export const worldTier = (w) => w + 5 * CYCLE;
export const valueScale = (w) => Math.pow(VALUE_PER_WORLD, worldTier(w));
export const hpScale = (w) => Math.pow(DRILL_GROWTH, LEVELS_PER_WORLD * worldTier(w));
export const dmgScale = (w) => Math.pow(1.12, LEVELS_PER_WORLD * worldTier(w));
export function setCycle(n) {
  n = Math.max(0, n | 0);
  if (n === CYCLE) return;
  CYCLE = n;
  WORLDS.forEach((W, i) => { W.ores = oresFor(i, ...W.ores.def); });
}

export const UPGRADES = [
  { id: 'drill', icon: '⛏', name: { de: 'Bohrer', en: 'Drill' }, base: 150, growth: 1.45,
    desc: { de: 'Mehr Bohrkraft', en: 'More drill power' } },
  { id: 'speed', icon: '⚙', name: { de: 'Motor', en: 'Engine' }, base: 165, growth: 1.45,
    desc: { de: 'Höheres Tempo', en: 'Higher speed' } },
  { id: 'cargo', icon: '▣', name: { de: 'Laderaum', en: 'Cargo' }, base: 122, growth: 1.45,
    desc: { de: 'Mehr Fracht', en: 'More cargo' } },
  { id: 'magnet', icon: '∩', name: { de: 'Magnet', en: 'Magnet' }, base: 112, growth: 1.45,
    desc: { de: 'Größere Reichweite', en: 'Longer reach' } },
  { id: 'armor', icon: '♥', name: { de: 'Panzerung', en: 'Armor' }, base: 150, growth: 1.45,
    desc: { de: 'Mehr Leben', en: 'More health' } },
  { id: 'smelter', icon: '♨', name: { de: 'Schmelze', en: 'Smelter' }, base: 190, growth: 1.45,
    desc: { de: 'Schneller, mehr Ertrag', en: 'Faster, better yield' } },
];

export const STATS = {
  dps: (L) => 10 * Math.pow(DRILL_GROWTH, L - 1),
  speed: (L) => 6.6 * (1 + Math.min(0.75, 0.03 * (L - 1))),
  cargo: (L) => Math.round(60 * Math.pow(1.085, L - 1)),
  magnet: (L) => Math.min(9, 2.8 + 0.22 * (L - 1)),
  hp: (L) => Math.round(100 * Math.pow(1.12, L - 1)),
  smeltRate: (L) => 9 * Math.pow(1.13, L - 1),
  smeltBonus: (L) => 1 + 0.03 * (L - 1),
  // Der allererste Kauf jeder Sorte ist günstig, damit die Schleife in der ersten Minute einmal ganz durchläuft.
  cost: (u, L) => nice(u.base * Math.pow(u.growth, L - 1) * (L === 1 ? 0.4 : 1)),
};

// Aussehen des Bohrers je Stufenbereich
export const DRILL_TIERS = [
  { from: 1, name: { de: 'Stahl', en: 'Steel' }, color: 0xb9c4d0, stripe: 0xe04a3a, glow: 0, scale: 1.0 },
  { from: 6, name: { de: 'Titan', en: 'Titanium' }, color: 0x39c6c0, stripe: 0x0e5c66, glow: 0.1, scale: 1.1 },
  { from: 11, name: { de: 'Gold', en: 'Gold' }, color: 0xffc533, stripe: 0xb86a00, glow: 0.2, scale: 1.2 },
  { from: 16, name: { de: 'Diamant', en: 'Diamond' }, color: 0xbff6ff, stripe: 0x4aa8ff, glow: 0.55, scale: 1.3 },
  { from: 21, name: { de: 'Plasma', en: 'Plasma' }, color: 0xff59e6, stripe: 0x7a2bff, glow: 1.0, scale: 1.4 },
];
export const drillTier = (L) => { let t = 0; for (let i = 0; i < DRILL_TIERS.length; i++) if (L >= DRILL_TIERS[i].from) t = i; return t; };

export const MODULES = {
  saws: { icon: '✹', name: { de: 'Seitensägen', en: 'Side saws' }, desc: { de: 'Fräst eine deutlich breitere Bahn.', en: 'Cuts a much wider path.' } },
  laser: { icon: '✦', name: { de: 'Kristall-Laser', en: 'Crystal laser' }, desc: { de: 'Schießt von selbst auf Gegner in der Nähe.', en: 'Fires at nearby enemies on its own.' } },
  afterburner: { icon: '➤', name: { de: 'Nachbrenner', en: 'Afterburner' }, desc: { de: 'Mehr Tempo, der Turbo lädt schneller.', en: 'More speed, turbo charges faster.' } },
  shield: { icon: '◈', name: { de: 'Kryo-Schild', en: 'Cryo shield' }, desc: { de: 'Fängt alle paar Sekunden einen Treffer ab.', en: 'Absorbs a hit every few seconds.' } },
  core: { icon: '★', name: { de: 'Sternenkern', en: 'Star core' }, desc: { de: 'Doppelte Bohrkraft im Neuen Spiel+.', en: 'Double drill power in New Game+.' } },
};

export const DIFFICULTY = {
  easy: { name: { de: 'Entspannt', en: 'Relaxed' }, hp: 0.6, dmg: 0.5, count: 0.6, loseCargo: 0, loseCoins: 0, bossHeal: 0, bossRegen: 0, coinBonus: 1 },
  normal: { name: { de: 'Normal', en: 'Normal' }, hp: 1, dmg: 1, count: 1, loseCargo: 1, loseCoins: 0, bossHeal: 0.2, bossRegen: 0.004, coinBonus: 1 },
  hard: { name: { de: 'Hart', en: 'Hard' }, hp: 1.5, dmg: 1.6, count: 1.4, loseCargo: 1, loseCoins: 0.1, bossHeal: 1, bossRegen: 0.005, coinBonus: 1.25 },
};

export const TUNING = {
  comboWindow: 1.2,
  turboTime: 6,
  turboNeed: 100,
  turboDps: 3,
  turboSpeed: 1.4,
  turboRadius: 1.3,
  iframes: 1.0,
  regenDelay: 6,
  regenField: 0.03,
  regenBase: 0.3,
  eventMin: 45,
  eventMax: 75,
  regrowA: 40,
  regrowB: 55,
  regrowDist: 15,
  relicBonus: 0.05,
};

// Gegner-Grundwerte (Welt 1, Normal)
export const ENEMY = {
  chaser: { hp: 14, speed: 3.3, dmg: 12, r: 0.55, coins: 4, aggro: 11 },
  shooter: { hp: 10, speed: 2.3, dmg: 11, r: 0.5, coins: 6, aggro: 13, range: 8.5, cooldown: 2.4, shotSpeed: 6.5 },
  charger: { hp: 26, speed: 2.0, dmg: 22, r: 0.7, coins: 10, aggro: 11, dash: 15, windup: 0.9, dashLen: 13 },
};

const ore = (de, en, color, mat, hp, value, minLevel, glow = 0, metal = 0.1, top = 0.35) => ({ name: { de, en }, color, mat, hp, value, minLevel, glow, metal, top });

function oresFor(w, a, b, c, wall) {
  const v = valueScale(w), h = hpScale(w), L = LEVELS_PER_WORLD * worldTier(w);
  const mk = (o, hp, val, min) => ({ ...o, hp: hp * h, value: nice(val * v), minLevel: Math.max(1, min + L) });
  const list = [];
  list.def = [a, b, c, wall];
  list[T.A] = mk(a, 2.5, 1, worldTier(w) === 0 ? 1 : -1);
  list[T.B] = mk(b, 6, 2.5, 1);
  list[T.C] = mk(c, 13, 4, 4);
  list[T.WALL] = { ...mk(wall, 32, 0, 3), value: 0, top: 0.6 };
  list[T.BEDROCK] = { name: { de: 'Urgestein', en: 'Bedrock' }, color: wall.bedrock, mat: 'rock', hp: Infinity, value: 0, minLevel: 999, glow: 0, metal: 0.05, top: 0.7 };
  list[T.KEY] = { name: { de: 'Schlüsselstein', en: 'Keystone' }, color: 0x3df5d0, mat: 'crystal', hp: 60 * h, value: 0, minLevel: Math.max(1, 4 + L), glow: 1.0, metal: 0.2, top: 1 };
  list[T.TNT] = { name: { de: 'TNT', en: 'TNT' }, color: 0xe2382c, mat: 'metal', hp: 3 * h, value: 0, minLevel: 1, glow: 0.35, metal: 0.3, top: 0 };
  list[T.GEODE] = { name: { de: 'Geode', en: 'Geode' }, color: 0xd9c9ff, mat: 'crystal', hp: 14 * h, value: nice(5 * v), minLevel: 1, glow: 0.5, metal: 0.2, top: 1 };
  list[T.GATE] = { name: { de: 'Tor', en: 'Gate' }, color: 0x2b3340, mat: 'metal', hp: Infinity, value: 0, minLevel: 999, glow: 0.15, metal: 0.7, top: 1 };
  list[T.GOLD] = { name: { de: 'Goldader', en: 'Gold vein' }, color: 0xffd23a, mat: 'metal', hp: 3 * h, value: nice(9 * v), minLevel: 1, glow: 0.6, metal: 0.9, top: 0.6 };
  list[T.RELIC] = { name: { de: 'Relikt', en: 'Relic' }, color: 0xfff1a8, mat: 'crystal', hp: 10 * h, value: 0, minLevel: 1, glow: 0.9, metal: 0.4, top: 0 };
  return list;
}

const N = (de, en) => ({ de, en });

export const WORLDS = [
  {
    id: 'canyon', name: N('Rostcanyon', 'Rust Canyon'), tagline: N('Tagebau an der Oberfläche', 'Open pit on the surface'),
    dark: 0, seed: 11,
    pal: { ground: 0xc58a5c, ground2: 0x9c6542, fog: 0xe9b88a, bg: 0xe9b88a, hemiSky: 0xfff0d8, hemiGround: 0x8a5a3c, hemi: 1.15, sun: 0xfff1d6, sunI: 2.3, accent: 0xffb020, baseFloor: 0xd9a274 },
    ores: oresFor(0,
      ore('Sandstein', 'Sandstone', 0xe6b877, 'rock'),
      ore('Kupfer', 'Copper', 0xe9793a, 'metal', 0, 0, 0, 0.05, 0.65),
      ore('Eisen', 'Iron', 0x93a0b3, 'metal', 0, 0, 0, 0, 0.85),
      { ...ore('Basaltwand', 'Basalt wall', 0x54403f, 'rock'), bedrock: 0x6e3c2b }),
    hazard: { tnt: 0.02 },
    enemies: [{ type: 'chaser', color: 0xc9482f, eye: 0xfff3a0, name: N('Sandkrabbler', 'Sand crawler') }],
    budget: { a: 2, b: 5 },
    keys: [{ a: 2.5, r: 19.5 }, { a: 0.4, r: 33.5 }, { a: 4.4, r: 33.5 }],
    relics: [{ a: 4.0, r: 21.5 }, { a: 1.9, r: 36 }, { a: 5.6, r: 37 }],
    boss: { id: 'warden', name: N('Torwächter', 'Gate Warden'), color: 0x8a5a44, glow: 0xffa040, hp: 1300, r: 2.5, move: 'static',
      patterns: [{ t: 'slam', n: 3, r: 2.2, delay: 1.1, spread: 3.5 }, { t: 'summon', kind: 'chaser', n: 3 }, { t: 'ring', n: 8, r: 1.7, d: 5, waves: 2, delay: 1.0 }] },
    module: 'saws', transition: 'lift',
  },
  {
    id: 'crystal', name: N('Kristallhöhle', 'Crystal Cave'), tagline: N('Licht nur, wo du es hinbringst', 'Light only where you bring it'),
    dark: 1, seed: 23,
    pal: { ground: 0x3b3470, ground2: 0x28234f, fog: 0x120e2a, bg: 0x120e2a, hemiSky: 0x7a6cff, hemiGround: 0x1a1535, hemi: 0.55, sun: 0x9f8cff, sunI: 0.75, accent: 0xb05cff, baseFloor: 0x4a4288 },
    ores: oresFor(1,
      ore('Quarz', 'Quartz', 0xa9b6ea, 'crystal', 0, 0, 0, 0.3, 0.2),
      ore('Amethyst', 'Amethyst', 0xb45cff, 'crystal', 0, 0, 0, 0.75, 0.2),
      ore('Smaragd', 'Emerald', 0x2fe58c, 'crystal', 0, 0, 0, 0.85, 0.2),
      { ...ore('Schieferwand', 'Slate wall', 0x34335a, 'rock'), bedrock: 0x1c1838 }),
    hazard: { cavein: 13 },
    enemies: [
      { type: 'chaser', color: 0x7b4dff, eye: 0x9fffe0, name: N('Splitterling', 'Shardling') },
      { type: 'shooter', color: 0x2fd0c0, eye: 0xffffff, name: N('Splitterspucker', 'Shard spitter') },
    ],
    budget: { a: 3, b: 6 },
    keys: [{ a: 5.3, r: 19.5 }, { a: 2.9, r: 33.5 }, { a: 0.9, r: 34 }],
    relics: [{ a: 1.3, r: 21 }, { a: 4.2, r: 36.5 }, { a: 3.5, r: 30 }],
    boss: { id: 'queen', name: N('Geodenkönigin', 'Geode Queen'), color: 0x6a3bd6, glow: 0xd9a0ff, hp: 1700, r: 2.6, move: 'static',
      patterns: [{ t: 'spiral', arms: 3, shots: 9, gap: 0.22 }, { t: 'lines', n: 5, len: 11, w: 1.5, delay: 1.0 }, { t: 'summon', kind: 'shooter', n: 2 }, { t: 'slam', n: 4, r: 2, delay: 1.0, spread: 4 }] },
    module: 'laser', transition: 'lift',
  },
  {
    id: 'magma', name: N('Magmaschlund', 'Magma Maw'), tagline: N('Bleib nicht in der Glut stehen', 'Do not linger in the embers'),
    dark: 0.55, seed: 37,
    pal: { ground: 0x4a322c, ground2: 0x33211e, fog: 0x3a120a, bg: 0x3a120a, hemiSky: 0xff9a5c, hemiGround: 0x2a0f08, hemi: 0.75, sun: 0xffb27a, sunI: 1.25, accent: 0xff5a1f, baseFloor: 0x5d443c },
    ores: oresFor(2,
      ore('Obsidian', 'Obsidian', 0x4b3f6b, 'ember', 0, 0, 0, 0.05, 0.6),
      ore('Rubin', 'Ruby', 0xff3458, 'crystal', 0, 0, 0, 0.7, 0.25),
      ore('Gold', 'Gold', 0xffc626, 'metal', 0, 0, 0, 0.25, 0.95),
      { ...ore('Glutwand', 'Ember wall', 0x6a2f1c, 'ember', 0, 0, 0, 0.3), bedrock: 0x2b1512 }),
    hazard: { lava: 0.42, geyser: 9 },
    enemies: [
      { type: 'chaser', color: 0xff6a1a, eye: 0xfff7b0, name: N('Glutkriecher', 'Ember creeper') },
      { type: 'charger', color: 0x8c2b12, eye: 0xffd040, name: N('Magmabulle', 'Magma bull') },
    ],
    budget: { a: 3, b: 6 },
    keys: [{ a: 1.2, r: 19.5 }, { a: 3.6, r: 33.5 }, { a: 5.6, r: 33.5 }],
    relics: [{ a: 3.1, r: 21.5 }, { a: 0.3, r: 36 }, { a: 2.2, r: 31 }],
    boss: { id: 'wyrm', name: N('Magmawurm', 'Magma Wyrm'), color: 0xb5341a, glow: 0xffb040, hp: 1900, r: 2.3, move: 'burrow',
      patterns: [{ t: 'burrow', r: 3, delay: 1.2 }, { t: 'pools', n: 4, r: 2, delay: 0.9, linger: 4, spread: 5 }, { t: 'burst', n: 12 }, { t: 'summon', kind: 'chaser', n: 3 }] },
    module: 'afterburner', transition: 'eruption',
  },
  {
    id: 'frost', name: N('Frostgipfel', 'Frost Peak'), tagline: N('Glatt, kalt und voller Diamanten', 'Slippery, cold and full of diamonds'),
    dark: 0, seed: 53,
    pal: { ground: 0xcfe2f2, ground2: 0xa4c3de, fog: 0xbdd9f1, bg: 0xbdd9f1, hemiSky: 0xffffff, hemiGround: 0x7fa3c7, hemi: 1.15, sun: 0xf2fbff, sunI: 2.0, accent: 0x49b6ff, baseFloor: 0xe3f0fa },
    ores: oresFor(3,
      ore('Eis', 'Ice', 0x9fe0ff, 'ice', 0, 0, 0, 0.12, 0.3),
      ore('Saphir', 'Sapphire', 0x2c6dff, 'crystal', 0, 0, 0, 0.6, 0.3),
      ore('Diamant', 'Diamond', 0xe8ffff, 'ice', 0, 0, 0, 0.8, 0.4),
      { ...ore('Frostwand', 'Frost wall', 0x5f7c96, 'ice'), bedrock: 0x6f8faa }),
    hazard: { ice: 0.4, icicle: 11 },
    enemies: [
      { type: 'shooter', color: 0x7fd6ff, eye: 0x10305a, name: N('Eisspucker', 'Ice spitter') },
      { type: 'charger', color: 0xe8f4ff, eye: 0x2c6dff, name: N('Lawinenbock', 'Avalanche ram') },
    ],
    budget: { a: 3, b: 6 },
    keys: [{ a: 3.9, r: 19.5 }, { a: 0.7, r: 33.5 }, { a: 2.6, r: 34 }],
    relics: [{ a: 0.2, r: 21 }, { a: 5.0, r: 36 }, { a: 1.6, r: 30.5 }],
    boss: { id: 'titan', name: N('Eistitan', 'Ice Titan'), color: 0x9cc9ee, glow: 0x7ff0ff, hp: 2300, r: 2.6, move: 'walker',
      patterns: [{ t: 'rain', n: 14, r: 1.5, delay: 1.0, dur: 3 }, { t: 'charge', len: 16, w: 3.2, delay: 1.1 }, { t: 'burst', n: 14 }, { t: 'summon', kind: 'shooter', n: 2 }] },
    module: 'shield', transition: 'rocket',
  },
  {
    id: 'asteroid', name: N('Asteroid X-9', 'Asteroid X-9'), tagline: N('Der Kern wartet', 'The core awaits'),
    dark: 0.75, seed: 71,
    pal: { ground: 0x343049, ground2: 0x232033, fog: 0x07061a, bg: 0x07061a, hemiSky: 0x8fa0ff, hemiGround: 0x15122a, hemi: 0.7, sun: 0xcfe0ff, sunI: 1.5, accent: 0x7dff3a, baseFloor: 0x45405e },
    ores: oresFor(4,
      ore('Iridium', 'Iridium', 0xa5b4cc, 'metal', 0, 0, 0, 0.05, 0.9),
      ore('Plasmakristall', 'Plasma crystal', 0xff45ee, 'alien', 0, 0, 0, 0.9, 0.2),
      ore('Xenit', 'Xenite', 0x7dff3a, 'alien', 0, 0, 0, 0.95, 0.2),
      { ...ore('Legierungswand', 'Alloy wall', 0x3d4870, 'metal', 0, 0, 0, 0.1, 0.8), bedrock: 0x1b1a2c }),
    hazard: { meteor: 9, lowGravity: 1 },
    enemies: [
      { type: 'chaser', color: 0x58ffd0, eye: 0xff3df0, name: N('Schwarmdrohne', 'Swarm drone') },
      { type: 'shooter', color: 0xff45ee, eye: 0xffffff, name: N('Wachdrohne', 'Sentry drone') },
      { type: 'charger', color: 0x9fb0c8, eye: 0x7dff3a, name: N('Rammdrohne', 'Ram drone') },
    ],
    budget: { a: 4, b: 7 },
    keys: [{ a: 0.6, r: 19.5 }, { a: 2.3, r: 33.5 }, { a: 4.8, r: 33.5 }],
    relics: [{ a: 5.2, r: 21 }, { a: 3.3, r: 36 }, { a: 1.1, r: 30 }],
    boss: { id: 'core', name: N('Kernwächter', 'Core Warden'), color: 0x3a4466, glow: 0x7dff3a, hp: 1700, r: 2.8, move: 'static', pylons: 3,
      patterns: [{ t: 'spiral', arms: 4, shots: 12, gap: 0.18 }, { t: 'slam', n: 5, r: 2.1, delay: 0.95, spread: 4.5 }, { t: 'lines', n: 6, len: 12, w: 1.4, delay: 0.95 }, { t: 'summon', kind: 'chaser', n: 4 }, { t: 'rain', n: 16, r: 1.5, delay: 0.95, dur: 3 }] },
    module: 'core', transition: 'credits',
  },
];

// Zielkette je Welt. Welt 1 enthält zusätzlich die Einführung. Bohrer-Ziele wechseln sich mit Aufgaben ab,
// damit nie lange dasselbe Ziel in der Anzeige steht.
// Die Welten 2 und 4 haben kürzere Wege; etwas größere Aufgaben gleichen die Spielzeit an.
const PACE = [2.4, 1.45, 1.15, 1.45, 1];

export function questsFor(w) {
  const L = LEVELS_PER_WORLD * worldTier(w), first = worldTier(w) === 0;
  const W = WORLDS[w], A = W.ores[T.A].name, B = W.ores[T.B].name;
  const q = [];
  const up = (lv, de, en) => q.push({ t: 'upgrade', id: 'drill', level: lv, text: N(`Bohrer auf Stufe ${lv} ${de}`, `Drill to level ${lv} ${en}`) });
  const ore = (ty, name, n) => q.push({ t: 'mineOre', ore: ty, n, text: N(`Baue ${n} ${name.de} ab`, `Mine ${n} ${name.en}`) });
  if (first) {
    q.push({ t: 'mine', n: 20, text: N('Fräse dich durch 20 Blöcke', 'Drill through 20 blocks') });
    q.push({ t: 'deliver', n: 15, text: N('Bring das Erz zur Schmelze', 'Take the ore to the smelter') });
    q.push({ t: 'upgrade', id: 'drill', level: 2, text: N('Kaufe ein Bohrer-Upgrade', 'Buy a drill upgrade') });
    ore(T.B, B, 60);
    up(3, 'für die Wand', 'for the wall');
  } else {
    ore(T.A, A, 80 + 30 * w);
    up(1 + L, `für ${B.de}`, `for ${B.en}`);
    ore(T.B, B, Math.round((40 + 10 * w) * PACE[w] / 5) * 5);
    up(2 + L, 'für mehr Kraft', 'for more power');
    q.push({ t: 'combo', n: 30 + 10 * w, text: N(`Schaffe eine ${30 + 10 * w}er-Combo`, `Reach a ${30 + 10 * w} combo`) });
    up(3 + L, 'für die Wand', 'for the wall');
  }
  q.push({ t: 'reach', zone: ZONE.B, text: N('Durchbrich die Wand', 'Break through the wall') });
  const kills = Math.round((6 + 2 * w) * PACE[w]);
  q.push({ t: 'kill', n: kills, text: N(`Besiege ${kills} Gegner`, `Defeat ${kills} enemies`) });
  if (first) q.push({ t: 'combo', n: 30, text: N('Schaffe eine 30er-Combo', 'Reach a 30 combo') });
  up(4 + L, 'für die Schlüsselsteine', 'for the keystones');
  q.push({ t: 'keys', n: 3, text: N('Hole 3 Schlüsselsteine', 'Collect 3 keystones') });
  up(5 + L, 'für den Boss', 'for the boss');
  q.push({ t: 'gate', text: N('Öffne das Tor zur Arena', 'Open the gate to the arena') });
  q.push({ t: 'boss', text: N(`Besiege: ${W.boss.name.de}`, `Defeat: ${W.boss.name.en}`) });
  q.push({ t: 'lift', text: w === 4 ? N('Fahre zur Rakete – geschafft!', 'Drive to the rocket – done!') : w === 3 ? N('Fahre zur Rakete', 'Drive to the rocket') : N('Fahre zum Lift', 'Drive to the lift') });
  return q;
}

// Was die nächste Stufe eines Upgrades konkret ändert: [Schlüssel für den Text, Wert jetzt, Wert danach, Einheit]
export function upgradeEffect(id, L) {
  const r1 = (v) => Math.round(v * 10) / 10;
  switch (id) {
    case 'drill': return [['fxDrill', Math.round(STATS.dps(L)), Math.round(STATS.dps(L + 1)), '']];
    case 'speed': return [['fxSpeed', r1(STATS.speed(L)), r1(STATS.speed(L + 1)), ' m/s']];
    case 'cargo': return [['fxCargo', STATS.cargo(L), STATS.cargo(L + 1), '']];
    case 'magnet': return [['fxMagnet', r1(STATS.magnet(L)), r1(STATS.magnet(L + 1)), ' m']];
    case 'armor': return [['fxArmor', STATS.hp(L), STATS.hp(L + 1), '']];
    case 'smelter': return [
      ['fxSmeltValue', '+' + Math.round((STATS.smeltBonus(L) - 1) * 100), '+' + Math.round((STATS.smeltBonus(L + 1) - 1) * 100), ' %'],
      ['fxSmeltRate', r1(STATS.smeltRate(L)), r1(STATS.smeltRate(L + 1)), '/s'],
    ];
    default: return [];
  }
}
