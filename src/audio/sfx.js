// Alle Einzelklänge (One-Shots) und ihre Verwaltung.
// Jeder Klang ist eine Funktion (v, o): v = Voice (Schichten-Baukasten),
// o = normalisierte Optionen { vol, pitch, pan, step, mat, world, level }.
// Bauprinzip fast überall: kurzer Klick (Anschlag) + Körper (Ton/Schlag) +
// Rauschfahne, dazu je Aufruf gewürfelte Tonhöhe und Klangfarbe.
import { rnd, rpm, pick, clamp, num } from './core.js';
import { Voice } from './voice.js';

export const MATERIALS = ['rock', 'metal', 'crystal', 'ember', 'ice', 'alien'];

const r3 = () => (Math.random() * 3) | 0;

// Glitzern: Knisterimpulse regen ein schmales Hochtonfilter an – jedes Körnchen klingelt kurz.
const glitter = (v, at, d, f, g = 0.5, q = 10) =>
  v.noise({ c: 'crackle', rate: rnd(1.3, 2.4), f, q, at, a: 0.01, d, g: g * 2.4, w: 1 });

// Explosion in beliebiger Größe (size ≈ 0.5 klein … 1.2 riesig). `light` lässt
// Grollen und Trümmer weg, für Kaskaden aus vielen Einschlägen.
function boom(v, at, size = 1, g = 1, light = false) {
  const cr = v.drive('hard', 2.6, 0.55);
  v.noise({ at, type: 'highpass', f: 1200, d: 0.014, g: 0.8 * g }); // Zündknall
  // Subschlag, leicht gesättigt: die Obertöne tragen ihn auch auf Handylautsprechern
  v.tone({ at, f: 135 / size, to: 34 / size, gl: 0.3 * size, d: 0.9 * size, g: g, dst: v.drive('warm', 1.6, 0.8) });
  v.tone({ at, type: 'triangle', f: 215 / size, to: 55, gl: 0.16, d: 0.32 * size, g: 0.55 * g, dst: cr });
  // Druckwelle: Rauschen, dessen Tiefpass schnell zufällt
  v.noise({ at, dst: cr, c: 'pink', type: 'lowpass', f: 4000, to: 170, gl: 0.45 * size, q: 0.6, a: 0.003, d: size, g: 0.9 * g });
  if (light) return;
  v.noise({ at: at + 0.02, c: 'brown', type: 'lowpass', f: 380, a: 0.02, d: 1.25 * size, g: 0.6 * g, w: 1 }); // Grollen
  v.noise({ at: at + 0.08, c: 'crackle', rate: rnd(0.7, 1.3), f: rnd(1400, 2600), q: 0.8, a: 0.04, d: 1.15 * size, g: 0.7 * g, w: 1 }); // Trümmerregen
}

// --- Material: Anschlag (kurzes Ticken des Bohrers) ------------------------
const HIT = {
  rock(v, vr) {
    v.noise({ rate: rnd(0.4, 0.9), f: rnd(1500, 2600), q: 1.2, d: 0.035, g: 0.5 });
    v.tone({ f: rnd(150, 210), to: 95, gl: 0.04, d: 0.06, g: 0.5 });
    if (vr === 2) v.noise({ c: 'crackle', rate: 2, f: 2800, q: 1, d: 0.07, g: 0.5 });
  },
  metal(v, vr) {
    v.fm({ f: [620, 830, 990][vr], r: pick([2.76, 3.53, 1.41]), i: 2.2, i2: 0.1, id: 0.03, d: rnd(0.07, 0.12), g: 0.4, w: 1 });
    v.noise({ type: 'highpass', f: 6500, d: 0.01, g: 0.4 });
    v.tone({ f: 240, to: 150, gl: 0.03, d: 0.04, g: 0.3 });
  },
  crystal(v, vr) {
    const f = [2093, 2637, 3136][vr] * rnd(0.98, 1.02);
    v.tone({ f, d: rnd(0.07, 0.11), g: 0.35, w: 1 });
    v.tone({ f: f * 2.76, d: 0.04, g: 0.12 });
    v.noise({ type: 'highpass', f: 7000, d: 0.008, g: 0.3 });
  },
  ember(v, vr) {
    v.noise({ c: 'crackle', rate: rnd(1.5, 3), type: 'highpass', f: 2500, d: 0.07, g: 0.9 });
    v.tone({ type: 'triangle', f: rnd(300, 380), to: 240, gl: 0.04, d: 0.05, g: 0.4, lp: 900 });
    if (vr) v.noise({ f: rnd(5500, 7000), q: 2, d: 0.05, g: 0.15 });
  },
  ice(v, vr) {
    v.noise({ type: 'highpass', f: 3500, d: 0.016, g: 0.6 });
    v.tone({ f: rnd(4200, 6200), d: 0.035, g: 0.2 });
    if (vr !== 1) v.tone({ f: 2800, to: 1100, gl: 0.02, d: 0.03, g: 0.25 });
  },
  alien(v, vr) {
    const f = rnd(500, 700);
    v.tone({ type: 'square', f, pts: vr ? [[0.02, f * 1.5], [0.06, f * 0.7]] : [[0.05, f * 0.6]], d: 0.07, g: 0.3, ft: 'bandpass', lp: 800, lpTo: 2200, lpGl: 0.05, q: 3 });
    v.tone({ f: 180, to: 320, gl: 0.04, d: 0.05, g: 0.3 });
  },
};

// --- Material: Bruch (das Herzstück) ---------------------------------------
// Klick + knirschender Rauschstoß + dumpfer Körper + gestimmter Kern, der mit
// `step` die Pentatonik hinaufklettert + Splitterfahne.
const BREAK = {
  rock(v, o, vr) {
    const f = v.lad(55, o.step);
    const cr = v.drive('hard', 3, 0.5);
    v.noise({ type: 'highpass', f: 5200, d: 0.012, g: 0.6 });
    v.noise({ dst: cr, rate: rnd(0.25, 0.5), f: rnd(1300, 1900), to: 380, gl: 0.09, q: 0.8, d: rnd(0.11, 0.16), g: 0.55 });
    if (vr === 1) v.noise({ dst: cr, rate: 0.3, f: 900, to: 300, gl: 0.08, q: 1, at: rnd(0.02, 0.035), d: 0.1, g: 0.4 }); // Doppelknacks
    v.tone({ f: vr === 1 ? 125 : 155, to: 62, gl: 0.07, d: 0.17, g: 0.75 });
    // gestimmter Kern: klingt wie eine Steinmarimba
    v.tone({ type: 'triangle', f, mus: 1, d: vr === 2 ? 0.28 : 0.2, g: 0.36, w: 1 });
    v.tone({ f: f * 3.94, mus: 1, d: 0.06, g: 0.12 });
    if (!v.lite) v.noise({ c: 'crackle', rate: rnd(0.8, 1.6), f: rnd(1800, 3200), q: 0.9, at: 0.03, a: 0.01, d: rnd(0.16, 0.26), g: 0.7 }); // Geröll
  },
  metal(v, o, vr) {
    const f = v.lad(64, o.step);
    const set = [[2.756, 5.404], [2.32, 4.25], [1.506, 3.011]][vr];
    v.noise({ type: 'highpass', f: 6000, d: 0.012, g: 0.55 });
    v.fm({ f, mus: 1, r: pick([1.414, 2.756, 3.53]), i: rnd(2.4, 3.8), i2: 0.15, id: 0.05, d: rnd(0.24, 0.34), g: 0.4, w: 1 });
    v.tone({ f: f * set[0], mus: 1, d: 0.3, g: 0.12, w: 1 }); // nachklingende Teiltöne
    if (!v.lite) v.tone({ f: f * set[1], mus: 1, d: 0.17, g: 0.07, w: 1 });
    v.tone({ f: 230, to: 120, gl: 0.05, d: 0.09, g: 0.6 });
    v.noise({ dst: v.drive('hard', 3, 0.35), rate: 0.6, f: rnd(2600, 3600), q: 1.4, d: 0.07, g: 0.5 });
    if (!v.lite) v.noise({ c: 'crackle', rate: 1.5, f: 5200, q: 3, at: 0.02, d: 0.18, g: 0.7 }); // Späne
  },
  crystal(v, o, vr) {
    const f = v.lad(72, o.step);
    const set = [
      [[1, 1, 1], [2.76, 0.32, 0.5], [5.4, 0.12, 0.25]],
      [[1, 1, 1], [2.0, 0.35, 0.7], [3.01, 0.2, 0.45]],
      [[1, 1, 1], [1.5, 0.22, 0.8], [3.98, 0.14, 0.3]],
    ][vr];
    v.noise({ type: 'highpass', f: 5500, d: 0.014, g: 0.7 });
    v.noise({ type: 'highpass', f: 3800, d: rnd(0.08, 0.13), g: 0.28 }); // Scherben
    v.partials(f, v.lite ? set.slice(0, 2) : set, { mus: 1, d: rnd(0.36, 0.5), g: 0.36, w: 1 });
    v.tone({ f: 300, to: 170, gl: 0.04, d: 0.06, g: 0.4 }); // kleiner Körper, sonst klingt Glas dünn
    if (!v.lite) glitter(v, 0.02, rnd(0.2, 0.3), f * pick([4, 5.04, 6]), 0.5, 14);
  },
  ember(v, o, vr) {
    const f = v.lad(50, o.step);
    v.noise({ type: 'highpass', f: 3000, d: 0.01, g: 0.5 });
    // hohles Obsidian-Klopfen: Rechteck durch engen Bandpass
    v.tone({ type: 'square', f, mus: 1, ft: 'bandpass', lp: f * (vr === 2 ? 3 : 2.1), q: 3.5, d: rnd(0.15, 0.21), g: 0.75, w: 1 });
    v.tone({ f: f * 2.72, mus: 1, d: 0.07, g: 0.12 });
    v.tone({ f: 170, to: 80, gl: 0.06, d: 0.12, g: 0.6 });
    v.noise({ dst: v.drive('hard', 3, 0.4), rate: rnd(0.3, 0.5), f: rnd(900, 1400), to: 500, gl: 0.08, q: 0.9, d: 0.1, g: 0.45 });
    v.noise({ c: 'crackle', rate: rnd(1.5, 2.6), type: 'highpass', f: 1800, at: 0.01, d: rnd(0.2, 0.3), g: 0.8 }); // Knistern
    if (!v.lite) v.noise({ f: rnd(5500, 7500), q: 1.5, at: 0.02, a: 0.01, d: rnd(0.18, 0.28), g: 0.14 }); // Zischen
  },
  ice(v, o, vr) {
    const f = v.lad(76, o.step);
    v.noise({ type: 'highpass', f: 2600, d: 0.022, g: 0.9 }); // scharfer Knack
    v.tone({ f: rnd(2800, 3400), to: 900, gl: 0.022, d: 0.035, g: 0.4 });
    v.noise({ dst: v.drive('hard', 2.5, 0.4), rate: 0.7, f: rnd(700, 1000), q: 1.6, d: vr === 1 ? 0.08 : 0.05, g: 0.5 });
    v.tone({ f: 210, to: 110, gl: 0.04, d: 0.07, g: 0.45 });
    v.partials(f, [[1, 1, 1], [2.41, 0.3, 0.6], [4.13, 0.12, 0.35]], { mus: 1, d: rnd(0.15, 0.21), g: 0.3, w: 1 });
    glitter(v, 0.012, rnd(0.12, 0.2), rnd(5500, 8500), 0.55, vr === 2 ? 5 : 9); // Splitter
  },
  alien(v, o, vr) {
    const f = v.lad(57, o.step);
    const up = vr !== 1;
    // Formant-Blip: Sägezahn mit Vibrato durch einen wandernden Bandpass ("wuip" / "juop")
    v.tone({ type: 'sawtooth', f, mus: 1, vib: rnd(16, 30), vibD: 0.05, ft: 'bandpass', lp: up ? 500 : 2400, lpTo: up ? 2600 : 450, lpGl: rnd(0.09, 0.16), q: 5, d: rnd(0.2, 0.28), g: 1.1, w: 1 });
    v.fm({ f: f * 2, mus: 1, r: pick([0.5, 1.5, 2.5]), i: 5, i2: 0.2, id: 0.08, d: 0.12, g: 0.22, w: 1 });
    v.tone({ f: 165, to: 70, gl: 0.08, d: 0.12, g: 0.55 });
    v.noise({ f: 900, to: 2600, gl: 0.05, q: 2, d: 0.06, g: 0.4 }); // feuchter Plopp
    if (vr === 2 && !v.lite) v.tone({ type: 'square', f: f * 4, mus: 1, at: 0.06, d: 0.06, g: 0.08, lp: 3000 });
  },
};

const S = {};

// ---- Abbau ----------------------------------------------------------------
S.hit = (v, o) => {
  v.wet(0.08);
  HIT[o.mat](v, r3());
};

S.break = (v, o) => {
  v.wet(o.mat === 'crystal' ? 0.3 : 0.14);
  BREAK[o.mat](v, o, r3());
};

S.tooHard = (v) => {
  v.wet(0.15);
  v.fm({ f: rnd(165, 200), r: pick([1.41, 1.47, 1.53]), i: 3.2, i2: 0.3, id: 0.05, d: 0.16, g: 0.55, lp: 1400 }); // dumpfes Blech
  v.tone({ f: 110, to: 68, gl: 0.06, d: 0.1, g: 0.6 });
  v.partials(rnd(400, 450), [[1, 1, 1], [2.32, 0.5, 0.7], [3.9, 0.25, 0.5]], { d: 0.11, g: 0.16 });
  v.noise({ type: 'highpass', f: 2500, d: 0.015, g: 0.5 });
  v.noise({ c: 'crackle', rate: rnd(1.5, 3), type: 'highpass', f: 4200, at: 0.01, d: rnd(0.2, 0.32), g: 1 }); // Funken
  v.noise({ f: rnd(6500, 8000), q: 2, at: 0.01, a: 0.01, d: 0.16, g: 0.1 });
};

S.pickup = (v, o) => {
  v.wet(0.1);
  const f = v.lad(69, o.step), vr = r3();
  v.noise({ f: 700, to: 3200, gl: 0.045, q: 2.5, a: 0.02, d: 0.035, g: 0.2 }); // Ansaugen
  // Blubb: schneller Aufwärtsbogen, landet auf dem Leiterton
  v.tone({ f: f / [1.5, 1.26, 2][vr], to: f, gl: rnd(0.03, 0.05), mus: 1, a: 0.004, d: rnd(0.1, 0.14), g: 0.55, w: 1 });
  v.tone({ type: 'triangle', f: f * 2, mus: 1, at: 0.035, d: 0.07, g: 0.12, w: 1 });
  if (vr === 2 && !v.lite) v.tone({ f: f * 1.5, to: f * 2, gl: 0.03, mus: 1, at: 0.06, d: 0.06, g: 0.16 }); // zweites Bläschen
};

S.cargoFull = (v) => {
  v.wet(0.2);
  const len = rnd(0.11, 0.14);
  v.tone({ f: 150, to: 85, gl: 0.05, d: 0.1, g: 0.45 }); // Klappe schlägt zu
  v.noise({ f: 1200, q: 1, d: 0.03, g: 0.25 });
  v.note('square', v.hz(5, 5), 0.01, len, 0.32);
  v.note('bell', v.hz(5, 5), 0.01, 0.2, 0.12);
  v.note('square', v.hz(3, 5), 0.04 + len, len * 1.4, 0.32);
  v.note('bell', v.hz(3, 5), 0.04 + len, 0.3, 0.12);
};

S.regrow = (v) => {
  const f = rnd(300, 380);
  v.tone({ f, to: f * rnd(1.5, 1.8), gl: 0.04, a: 0.006, d: 0.08, g: 0.4 });
  v.noise({ type: 'lowpass', f: rnd(700, 1100), a: 0.004, d: 0.05, g: 0.2 });
};

// ---- Wirtschaft -----------------------------------------------------------
S.unload = (v, o) => {
  const f = v.lad(64, o.step), vr = r3();
  v.noise({ type: 'highpass', f: 2200, d: 0.008, g: 0.4 });
  v.tone({ type: 'triangle', f, mus: 1, d: rnd(0.06, 0.09), g: 0.5 }); // Holzblock
  v.tone({ f: f * pick([2.7, 3.9]), mus: 1, d: 0.03, g: 0.14 });
  v.fm({ f: rnd(700, 900), r: 3.2, i: 2, i2: 0.1, id: 0.02, at: 0.012, d: 0.05, g: vr ? 0.12 : 0.22 }); // Trichterblech
  v.tone({ f: 130, to: 80, gl: 0.04, d: 0.06, g: 0.4 });
};

S.smelt = (v) => {
  v.wet(0.15);
  v.noise({ f: rnd(2200, 3000), to: rnd(4500, 6000), gl: 0.2, q: 1.2, a: 0.012, d: rnd(0.26, 0.36), g: 0.4, w: 1 }); // Dampf
  v.noise({ c: 'brown', type: 'lowpass', f: 320, a: 0.005, d: 0.16, g: 0.7 }); // "Fwump"
  v.tone({ f: 95, to: 58, gl: 0.08, d: 0.13, g: 0.5 });
  v.noise({ c: 'crackle', rate: rnd(1.5, 2.5), type: 'highpass', f: 3000, at: 0.02, d: 0.26, g: 0.7 });
};

S.coinSpawn = (v) => {
  const f = rnd(880, 1050);
  v.tone({ f, to: f * 1.6, gl: 0.035, a: 0.003, d: 0.07, g: 0.4 });
  v.fm({ f: rnd(2300, 2700), r: 3.5, i: 1.5, i2: 0.1, id: 0.02, at: 0.02, d: 0.06, g: 0.14 });
  v.noise({ f: 1500, q: 1.5, d: 0.02, g: 0.2 });
};

S.coin = (v, o) => {
  v.wet(0.16);
  const vr = r3();
  const f1 = v.lad(76, o.step, 8), f2 = v.lad(76, o.step, 8, vr === 1 ? 2 : 3);
  v.noise({ type: 'highpass', f: 7000, d: 0.006, g: 0.22 });
  if (v.lite) {
    // im Münzregen nur der obere Ton: bleibt perlend statt klingelnd
    v.note('glass', f2, 0, rnd(0.14, 0.2), 0.4);
    return;
  }
  v.note('glass', f1, 0, 0.08, 0.34); // "cha-
  v.note(vr === 2 ? 'bell' : 'glass', f2, rnd(0.045, 0.06), rnd(0.22, 0.3), 0.4); // -ching"
};

S.pay = (v, o) => {
  const f = v.lad(81, o.step, 10);
  v.tone({ f, mus: 1, a: 0.002, d: rnd(0.05, 0.07), g: 0.4, w: 1 });
  v.tone({ f: f * pick([2, 3]), mus: 1, d: 0.03, g: 0.1 });
  v.noise({ f: rnd(3000, 4500), q: 2, d: 0.012, g: 0.18 });
};

S.buy = (v) => {
  v.wet(0.3);
  v.noise({ type: 'highpass', f: 4000, d: 0.015, g: 0.35 }); // Kassenklick
  v.fm({ f: 1900, r: 3.3, i: 2, i2: 0.1, id: 0.02, d: 0.06, g: 0.15 });
  const seq = pick([[1, 3, 5, 8], [1, 5, 8, 10], [3, 5, 8, 10]]);
  seq.forEach((d, i) => {
    v.note('pluck', v.hz(d, 4), i * 0.075, 0.16, 0.34);
    v.note('bell', v.hz(d, 5), i * 0.075, 0.2, 0.12);
  });
  const T = 0.3;
  for (const d of [1, 5, 8, 10]) v.note('brass', v.hz(d, 4), T, 0.42, 0.2);
  v.note('bell', v.hz(pick([12, 15]), 5), T, 0.6, 0.2);
  v.tone({ f: v.hz(1, 2) * 1.5, to: v.hz(1, 2), gl: 0.04, raw: 1, at: T, d: 0.3, g: 0.5 });
  glitter(v, T, 0.5, rnd(6500, 8000), 0.5, 8);
};

S.denied = (v) => {
  const f = rnd(98, 110);
  for (const at of [0, 0.13]) {
    v.tone({ type: 'sawtooth', f, at, a: 0.008, h: 0.06, d: 0.05, g: 0.35, lp: 700, q: 1.5 });
    v.tone({ type: 'square', f: f * 0.943, at, a: 0.008, h: 0.06, d: 0.05, g: 0.25, lp: 500 }); // kleine Sekunde darunter: "nein"
    v.tone({ type: 'triangle', f: f * 2, at, a: 0.008, h: 0.06, d: 0.05, g: 0.2 });
  }
  v.noise({ type: 'lowpass', f: 400, d: 0.03, g: 0.2 });
};

// ---- Oberfläche und Ziele -------------------------------------------------
S.uiClick = (v) => {
  v.tone({ f: rnd(1150, 1350), to: 780, gl: 0.012, d: 0.03, g: 0.4 });
  v.tone({ type: 'triangle', f: rnd(380, 440), d: 0.035, g: 0.3 });
  v.noise({ f: 3200, q: 1.5, d: 0.008, g: 0.25 });
};

S.uiOpen = (v) => {
  v.wet(0.15);
  v.noise({ f: 900, to: 3600, gl: 0.1, q: 2, a: 0.03, d: 0.09, g: 0.16 });
  v.note('soft', v.hz(1, 5), 0, 0.09, 0.3);
  v.note('soft', v.hz(5, 5), 0.06, 0.16, 0.34);
};

S.uiClose = (v) => {
  v.wet(0.15);
  v.noise({ f: 3200, to: 800, gl: 0.1, q: 2, a: 0.01, d: 0.1, g: 0.14 });
  v.note('soft', v.hz(5, 5), 0, 0.08, 0.28);
  v.note('soft', v.hz(1, 5), 0.06, 0.14, 0.3);
};

S.questStep = (v) => {
  v.wet(0.3);
  const hi = pick([8, 10]);
  v.note('chime', v.hz(5, 5), 0, 0.22, 0.34);
  v.note('chime', v.hz(hi, 5), 0.09, 0.45, 0.4);
  v.note('bell', v.hz(hi, 6), 0.09, 0.3, 0.08);
  glitter(v, 0.09, 0.3, rnd(6000, 8000), 0.3);
};

S.questDone = (v) => {
  v.wet(0.35);
  // "ta-ta-ta-taa  ta-TAAA": Lauf nach oben, Auftakt, strahlender Schlussakkord
  for (const [d, at, len] of [[1, 0, 0.09], [3, 0.1, 0.09], [5, 0.2, 0.09], [8, 0.3, 0.24], [5, 0.58, 0.09]]) {
    v.note('brass', v.hz(d, 4), at, len, 0.3);
    v.note('bell', v.hz(d, 5), at, 0.25, 0.14);
  }
  const T = 0.72, top = pick([10, 12]);
  for (const d of [1, 5, 8, top]) v.note('brass', v.hz(d, 4), T, 0.5, 0.22);
  v.note('saw', v.hz(1, 3), T, 0.5, 0.2);
  v.note('bell', v.hz(top, 5), T, 0.8, 0.2);
  v.note('chime', v.hz(8, 6), T + 0.06, 0.7, 0.12);
  for (const at of [0, T]) v.tone({ f: v.hz(1, 2) * 1.5, to: v.hz(1, 2), gl: 0.05, raw: 1, at, d: 0.4, g: 0.55 }); // Pauke
  v.noise({ type: 'highpass', f: 5000, at: T, a: 0.005, d: 0.7, g: 0.12, w: 1 }); // Beckenhauch
  glitter(v, T, 0.75, rnd(6500, 8500), 0.5);
};

S.comboMilestone = (v, o) => {
  const L = o.level;
  v.wet(0.2 + 0.06 * L);
  const run = [[5, 8, 10], [3, 5, 8, 10], [1, 3, 5, 8, 10, 12], [1, 3, 5, 8, 10, 12, 15, 17]][L - 1];
  const gap = L >= 3 ? 0.05 : 0.065;
  if (L >= 3) v.noise({ f: 500, to: 6000, gl: 0.25, q: 2, a: 0.22, d: 0.08, g: 0.22 }); // Anlauf
  run.forEach((d, i) => {
    v.note('pluck', v.hz(d, 4), i * gap, 0.14, 0.3);
    v.note('bell', v.hz(d, 5), i * gap, 0.22, 0.14);
  });
  const T = run.length * gap;
  const chord = [[8, 12], [5, 8, 10], [1, 5, 8, 10], [1, 5, 8, 10, 12]][L - 1];
  for (const d of chord) v.note(L >= 2 ? 'brass' : 'chime', v.hz(d, L >= 3 ? 4 : 5), T, 0.25 + 0.12 * L, 0.2);
  v.note('bell', v.hz(run[run.length - 1], 5), T, 0.4 + 0.15 * L, 0.2);
  glitter(v, T, 0.3 + 0.2 * L, rnd(6000, 8500), 0.3 + 0.12 * L);
  if (L >= 2) v.tone({ f: v.hz(1, 2) * 1.6, to: v.hz(1, 2), gl: 0.05, raw: 1, at: T, d: 0.3 + 0.1 * L, g: 0.4 + 0.1 * L });
  if (L >= 3) v.noise({ type: 'highpass', f: 4500, at: T, a: 0.004, d: 0.5 + 0.2 * (L - 3), g: 0.14, w: 1 }); // Becken
  if (L === 4) {
    for (const d of [1, 5, 8]) v.note('saw', v.hz(d, 3), T, 0.6, 0.16);
    v.noise({ dst: v.drive('hard', 2, 0.5), c: 'pink', type: 'lowpass', f: 2500, to: 200, gl: 0.3, at: T, d: 0.5, g: 0.5 });
    glitter(v, T + 0.2, 0.9, rnd(4500, 6000), 0.5);
  }
};

S.comboLost = (v) => {
  const f = rnd(560, 660);
  v.tone({ type: 'triangle', f, to: f * 0.38, gl: 0.2, vib: 14, vibD: 0.03, a: 0.005, d: 0.24, g: 0.4 });
  v.tone({ f: f * 0.5, to: f * 0.2, gl: 0.2, d: 0.2, g: 0.25 });
  v.noise({ f: 1800, to: 400, gl: 0.15, q: 1.5, d: 0.15, g: 0.1 });
};

S.moduleGet = (v) => {
  v.wet(0.4);
  // aufsteigende Glockenkaskade, die schneller wird …
  let at = 0;
  [1, 3, 5, 8, 10, 12, 15, 17].forEach((d, i) => {
    v.note('bell', v.hz(d, 4), at, 0.35, 0.2);
    v.note('soft', v.hz(d, 5), at, 0.2, 0.12);
    at += 0.12 - i * 0.009;
  });
  const T = at;
  v.noise({ f: 400, to: 7000, gl: T, q: 2.5, a: T * 0.9, d: 0.12, g: 0.2, w: 1 });
  // … mündet in einen aufblühenden Akkord mit None
  for (const d of [1, 5, 8, 9, 10]) v.note('saw', v.hz(d, 4), T, 0.55, 0.13);
  v.note('chime', v.hz(12, 5), T, 0.8, 0.22);
  v.note('chime', v.hz(15, 5), T + 0.08, 0.7, 0.16);
  v.tone({ f: 110, to: 52, gl: 0.12, at: T, d: 0.5, g: 0.6 }); // "Whoom"
  glitter(v, T, 0.8, rnd(6500, 8000), 0.6);
  glitter(v, T + 0.15, 0.7, rnd(4200, 5200), 0.4);
};

S.worldIntro = (v, o) => {
  v.wet(0.4);
  // Ankunft: tiefer Schlag und Luftzug, danach die Visitenkarte der Welt in
  // deren Tonart und Leitinstrument.
  v.tone({ f: 120, to: 42, gl: 0.2, d: 0.7, g: 0.7, dst: v.drive('warm', 1.5, 0.8) });
  v.noise({ c: 'pink', f: 300, to: 2400, gl: 0.5, q: 1, a: 0.4, d: 0.5, g: 0.2, w: 1 });
  const T = 0.12;
  if (o.world === 0) {
    // Rostcanyon: Gitarrenschlag aufwärts und ein Pfiff
    [1, 5, 8, 10, 12, 15].forEach((d, i) => v.note('pluck', v.mhz(d, 3), T + i * 0.035, 0.9, 0.3));
    v.tone({ f: v.mhz(10, 5), mus: 1, vib: 5.5, vibD: 0.012, at: T + 0.35, a: 0.05, h: 0.5, d: 0.5, g: 0.2, w: 1 });
  } else if (o.world === 1) {
    // Kristallhöhle: Glasglocken (Moll mit None) über tiefer Fläche
    [1, 5, 8, 10, 12, 16].forEach((d, i) => v.note('bell', v.mhz(d, 4), T + i * 0.09, 1.2, 0.24));
    for (const d of [1, 5, 10]) v.note('saw', v.mhz(d, 2), T, 1.2, 0.16);
  } else if (o.world === 2) {
    // Magmaschlund: tiefe Bläser mit phrygischem Vorhalt (♭2 → 1) und Trommeln
    for (const d of [2, 6, 9]) v.note('brass', v.mhz(d, 2), T, 0.22, 0.26);
    for (const d of [1, 5, 8]) v.note('brass', v.mhz(d, 2), T + 0.3, 1.0, 0.3);
    for (const at of [T, T + 0.15, T + 0.3]) v.tone({ f: 150, to: 70, gl: 0.06, at, d: 0.3, g: 0.5 });
  } else if (o.world === 3) {
    // Frostgipfel: schneller lydischer Glaslauf
    [1, 3, 5, 7, 9, 11, 12, 15].forEach((d, i) => v.note('glass', v.mhz(d, 4), T + i * 0.055, 0.9, 0.2));
    for (const d of [1, 5, 7, 10]) v.note('soft', v.mhz(d, 3), T, 1.3, 0.16);
    glitter(v, T + 0.3, 1.1, 7000, 0.6);
  } else {
    // Asteroid X-9: Synthakkord mit Filterfahrt, Arpeggio, Sweep
    for (const d of [1, 5, 8, 10]) v.note('saw', v.mhz(d, 3), T, 1.2, 0.2);
    [8, 10, 12, 15, 12, 10, 12, 15].forEach((d, i) => v.note('square', v.mhz(d, 4), T + i * 0.08, 0.07, 0.16));
    v.tone({ f: 2400, to: 300, gl: 0.5, at: T, d: 0.5, g: 0.08, w: 1 });
  }
};

// ---- Turbo ----------------------------------------------------------------
S.turboReady = (v) => {
  v.wet(0.3);
  pick([[5, 8, 10], [5, 8, 12], [3, 5, 8]]).forEach((d, i) => v.note('glass', v.hz(d, 5), i * 0.06, 0.3, 0.26));
  v.noise({ f: 2500, to: 7500, gl: 0.3, q: 3, a: 0.2, d: 0.2, g: 0.12, w: 1 });
  glitter(v, 0.05, 0.45, rnd(6500, 8500), 0.5);
};

S.turboStart = (v) => {
  v.wet(0.3);
  const R = rnd(0.3, 0.36), root = v.hz(1, 2);
  // Anlauf: Sägezahn und Rauschen jagen nach oben …
  v.tone({ type: 'sawtooth', f: root, to: root * 8, gl: R, raw: 1, a: R * 0.9, d: 0.06, g: 0.3, lp: 400, lpTo: 6000, lpGl: R, q: 3 });
  v.noise({ f: 300, to: 5500, gl: R, q: 2, a: R * 0.95, d: 0.05, g: 0.35 });
  // … und schlagen ein
  v.tone({ f: 150, to: 40, gl: 0.2, at: R, d: 0.6, g: 0.9, dst: v.drive('warm', 1.5, 0.8) });
  v.noise({ dst: v.drive('hard', 2.2, 0.5), c: 'pink', type: 'lowpass', f: 5000, to: 300, gl: 0.35, at: R, d: 0.5, g: 0.6 });
  for (const m of [1, 1.5, 2, 3]) {
    v.tone({ type: 'sawtooth', f: root * 4 * m, raw: 1, det: rpm(12), at: R, a: 0.004, d: 0.6, g: 0.12, lp: 5000, lpTo: 900, lpGl: 0.5, w: 1 });
  }
  v.noise({ f: 6000, to: 900, gl: 0.6, q: 1.2, at: R, a: 0.01, d: 0.7, g: 0.25, w: 1 }); // Fahrtwind
  glitter(v, R, 0.6, 7500, 0.5);
};

S.turboEnd = (v) => {
  v.wet(0.2);
  const f = rnd(480, 560);
  v.tone({ type: 'sawtooth', f, to: 55, gl: 0.55, a: 0.01, d: 0.65, g: 0.3, lp: 3200, lpTo: 220, lpGl: 0.55, q: 2 });
  v.tone({ type: 'square', f: f * 0.5, to: 30, gl: 0.55, d: 0.6, g: 0.16, lp: 1500, lpTo: 150, lpGl: 0.5 });
  v.noise({ f: 4500, to: 250, gl: 0.5, q: 1.5, a: 0.01, d: 0.55, g: 0.25, w: 1 });
  v.tone({ f: 110, to: 60, gl: 0.05, at: 0.52, d: 0.12, g: 0.4 }); // setzt auf
};

// ---- Gegner und Kampf -----------------------------------------------------
S.enemyAlert = (v) => {
  v.wet(0.15);
  const vr = r3(), f = rnd(260, 340);
  v.tone({ type: 'sawtooth', f: rnd(80, 95), am: rnd(24, 32), amD: 0.8, lp: 900, a: 0.02, h: 0.12, d: 0.12, g: 0.5 }); // Knurren
  v.tone({ type: 'square', f, pts: [[0.05, f * 2.3], [0.16, f * 1.4]], vib: 38, vibD: 0.04, ft: 'bandpass', lp: 1300, lpTo: 2200, q: 4, at: vr ? 0.06 : 0, a: 0.01, d: 0.2, g: 0.6, w: 1 }); // Kreischer
};

S.enemyHit = (v) => {
  v.noise({ dst: v.drive('hard', 2.5, 0.45), type: 'lowpass', f: rnd(2400, 3200), to: 380, gl: 0.06, d: 0.08, g: 0.6 });
  v.tone({ f: rnd(210, 250), to: 85, gl: 0.07, d: 0.1, g: 0.7 });
  v.noise({ f: rnd(1500, 2000), to: 320, gl: 0.07, q: 4, a: 0.004, d: 0.1, g: 0.5 }); // nasses "Splk"
  v.fm({ f: rnd(300, 380), to: 150, gl: 0.09, r: 0.5, i: 4, i2: 0.3, id: 0.06, d: 0.1, g: 0.25 });
};

S.enemyDie = (v) => {
  v.wet(0.22);
  const f = rnd(460, 560);
  v.tone({ f, to: f * 2.8, gl: 0.03, d: 0.06, g: 0.5 }); // Plopp
  v.noise({ dst: v.drive('hard', 2, 0.45), f: 2600, to: 300, gl: 0.14, q: 1, d: 0.17, g: 0.5 }); // Platscher
  v.noise({ c: 'crackle', rate: rnd(1.5, 2.5), type: 'lowpass', f: 1600, at: 0.03, d: 0.22, g: 1 });
  v.tone({ f: 190, to: 70, gl: 0.08, d: 0.12, g: 0.5 });
  v.note('glass', v.hz(5, 6), 0.08, 0.14, 0.14); // kleine Belohnung
  v.note('glass', v.hz(pick([8, 10]), 6), 0.15, 0.28, 0.18);
};

S.enemyShoot = (v) => {
  const f = rnd(950, 1250);
  v.tone({ type: 'triangle', f, to: f * 0.28, gl: 0.11, a: 0.004, d: 0.14, g: 0.4, lp: 2600 });
  v.fm({ f: f * 0.5, to: f * 0.15, gl: 0.1, r: 1.5, i: 2, i2: 0.2, d: 0.1, g: 0.12 });
  v.noise({ f: rnd(1600, 2200), q: 1.5, a: 0.003, d: 0.05, g: 0.25 }); // "Pft"
};

S.chargerWindup = (v) => {
  v.wet(0.15);
  const D = 0.8;
  v.tone({ type: 'sawtooth', f: 52, to: 165, gl: D, am: 18, amTo: 46, amD: 0.75, lp: 300, lpTo: 2400, lpGl: D, q: 2, a: D * 0.85, d: 0.12, g: 0.6 });
  v.tone({ type: 'square', f: 26, to: 82, gl: D, lp: 200, lpTo: 700, lpGl: D, a: D * 0.85, d: 0.12, g: 0.35 });
  v.noise({ f: 350, to: 2800, gl: D, q: 1.5, a: D * 0.9, d: 0.1, g: 0.3 });
  v.fm({ f: 104, to: 330, gl: D, r: 0.5, i: 3, i2: 6, id: D, a: D * 0.85, d: 0.1, g: 0.15 }); // Rauheit wächst mit
};

S.chargerDash = (v) => {
  v.noise({ f: 400, pts: [[0.1, rnd(3200, 4200)], [0.32, 700]], q: 1.6, a: 0.05, d: 0.3, g: 0.6, w: 1 });
  v.noise({ c: 'pink', type: 'highpass', f: 2500, a: 0.06, d: 0.2, g: 0.15 });
  v.tone({ type: 'sawtooth', f: 330, to: 110, gl: 0.28, a: 0.03, d: 0.26, g: 0.2, lp: 1400, lpTo: 400 }); // Doppler
  v.tone({ f: 130, to: 60, gl: 0.06, d: 0.12, g: 0.5 });
};

S.hurt = (v) => {
  v.wet(0.12);
  const cr = v.drive('hard', 3, 0.45);
  v.noise({ dst: cr, type: 'lowpass', f: rnd(2800, 3600), to: 300, gl: 0.1, d: 0.13, g: 0.6 });
  v.tone({ f: 165, to: 52, gl: 0.1, d: 0.2, g: 0.8 });
  v.fm({ dst: cr, f: rnd(140, 165), r: 1.414, i: 5, i2: 0.3, id: 0.07, d: 0.14, g: 0.35 }); // verbogenes Blech
  // zwei fallende Sägezähne im Abstand einer kleinen Sekunde: klar negativ, aber kurz
  const f = rnd(225, 245);
  v.tone({ type: 'sawtooth', f, to: f * 0.8, gl: 0.22, a: 0.006, d: 0.26, g: 0.2, lp: 1300, lpTo: 500 });
  v.tone({ type: 'sawtooth', f: f * 1.06, to: f * 0.84, gl: 0.22, a: 0.006, d: 0.26, g: 0.2, lp: 1300, lpTo: 500 });
  v.noise({ c: 'crackle', rate: 2, f: 2600, q: 1, at: 0.03, d: 0.16, g: 0.7 });
};

S.lowHp = (v) => {
  const f = rnd(700, 760);
  const pts = [[0.1, f], [0.16, f * 0.9]];
  v.tone({ type: 'square', f, pts, a: 0.008, h: 0.08, d: 0.08, g: 0.2, lp: 2200 });
  v.tone({ f, pts, a: 0.008, h: 0.08, d: 0.08, g: 0.4 });
  v.tone({ f: f * 0.5, a: 0.008, h: 0.06, d: 0.08, g: 0.25 });
};

S.shieldBlock = (v) => {
  v.wet(0.3);
  const f = rnd(1350, 1650);
  v.noise({ type: 'highpass', f: 6000, d: 0.012, g: 0.5 });
  v.fm({ f, to: f * 0.93, gl: 0.3, r: pick([1.4, 2.76, 3.5]), i: 2.5, i2: 0.1, id: 0.08, d: 0.34, g: 0.4, w: 1 });
  v.tone({ f: f * 1.9, to: f * 0.9, gl: 0.07, d: 0.09, g: 0.25 }); // Energie prallt ab
  v.noise({ type: 'highpass', f: 6500, a: 0.004, d: 0.13, g: 0.15, w: 1 });
  v.tone({ f: 260, to: 140, gl: 0.04, d: 0.07, g: 0.4 });
};

S.shieldReady = (v) => {
  v.wet(0.35);
  v.note('soft', v.hz(1, 6), 0, 0.35, 0.22);
  v.note('soft', v.hz(5, 6), 0.05, 0.4, 0.22);
  v.noise({ f: 3000, to: 7500, gl: 0.3, q: 3, a: 0.15, d: 0.3, g: 0.12, w: 1 });
  glitter(v, 0.05, 0.4, rnd(7000, 9000), 0.3);
};

S.destroyed = (v) => {
  v.wet(0.3);
  boom(v, 0, 0.9, 0.85);
  // Systeme fahren herunter
  v.tone({ type: 'sawtooth', f: 420, to: 38, gl: 1.0, at: 0.08, a: 0.02, d: 1.1, g: 0.3, lp: 2600, lpTo: 180, lpGl: 1.0, q: 2 });
  v.tone({ type: 'square', f: 210, to: 22, gl: 1.0, at: 0.08, d: 1.0, g: 0.15, lp: 900, lpTo: 120, lpGl: 1 });
  for (let i = 0; i < 4; i++) {
    v.noise({ c: 'crackle', rate: rnd(2, 4), type: 'highpass', f: rnd(2500, 5000), at: 0.15 + i * rnd(0.18, 0.3), d: rnd(0.06, 0.14), g: 0.8 }); // Kurzschlüsse
  }
  // drei fallende Töne in Moll
  const root = v.mhz(1, 3);
  [[7, 0.5], [3, 0.8], [0, 1.1]].forEach(([s, at]) => v.note('square', root * Math.pow(2, s / 12), at, 0.22, 0.2));
};

S.respawn = (v) => {
  v.wet(0.3);
  v.tone({ f: 180, to: 760, gl: 0.26, a: 0.02, d: 0.3, g: 0.25, lp: 2400 }); // hochfahren
  v.noise({ f: 500, to: 3500, gl: 0.26, q: 3, a: 0.2, d: 0.08, g: 0.16 });
  v.tone({ f: 120, to: 70, gl: 0.05, at: 0.3, d: 0.1, g: 0.35 });
  [[1, 0.3], [5, 0.41], [8, 0.52]].forEach(([d, at]) => v.note('square', v.hz(d, 5), at, 0.08, 0.26));
  const T = 0.66;
  for (const d of [1, 5, 10]) v.note('chime', v.hz(d, 5), T, 0.5, 0.2);
  glitter(v, T, 0.4, 7500, 0.4);
};

S.repair = (v, o) => {
  const f = v.lad(74, o.step, 10);
  for (const at of [0, rnd(0.03, 0.045)]) {
    v.fm({ f: rnd(2100, 2600), r: 4.2, i: 1.5, i2: 0.1, id: 0.01, at, d: 0.03, g: 0.25 }); // Ratsche
    v.noise({ type: 'highpass', f: 4500, at, d: 0.006, g: 0.3 });
  }
  v.tone({ type: 'triangle', f, mus: 1, at: 0.04, d: 0.08, g: 0.35, w: 1 });
};

S.laser = (v) => {
  v.wet(0.15);
  const f = rnd(1600, 2100), D = rnd(0.1, 0.14);
  v.tone({ type: 'sawtooth', f, to: 230, gl: D, a: 0.002, d: D + 0.03, g: 0.4, ft: 'bandpass', lp: f * 1.5, lpTo: 400, lpGl: D, q: 3, w: 1 });
  v.fm({ f: f * 0.5, to: 120, gl: D, r: 2, i: 3, i2: 0.3, d: D, g: 0.2 });
  v.noise({ type: 'highpass', f: 5000, d: 0.015, g: 0.3 });
  v.tone({ f: 200, to: 90, gl: 0.05, d: 0.06, g: 0.3 });
};

// ---- Welt und Gefahren ----------------------------------------------------
S.explosion = (v) => {
  v.wet(0.35);
  boom(v, 0, rnd(0.95, 1.1), 1);
  if (Math.random() < 0.5) {
    v.noise({ dst: v.drive('hard', 2, 0.5), c: 'pink', type: 'lowpass', f: 1800, to: 150, gl: 0.3, at: rnd(0.09, 0.14), d: 0.6, g: 0.4 }); // Nachschlag
  }
};

S.telegraph = (v) => {
  v.wet(0.15);
  const f = rnd(1400, 1600);
  [0, 0.075].forEach((at, i) => {
    v.fm({ f: f * (1 + i * 0.26), r: 2.5, i: 1.6, i2: 0.1, id: 0.02, at, d: 0.06, g: 0.4, w: 1 });
    v.noise({ type: 'highpass', f: 4000, at, d: 0.006, g: 0.3 });
  });
  v.tone({ f: 220, a: 0.05, d: 0.15, g: 0.15 });
};

S.impact = (v) => {
  v.wet(0.3);
  const cr = v.drive('hard', 2.6, 0.5);
  v.noise({ type: 'highpass', f: 1500, d: 0.012, g: 0.6 });
  v.tone({ f: 115, to: 36, gl: 0.2, d: 0.55, g: 1, dst: v.drive('warm', 1.5, 0.8) });
  v.tone({ type: 'triangle', f: 190, to: 60, gl: 0.1, d: 0.2, g: 0.5, dst: cr });
  v.noise({ dst: cr, rate: rnd(0.3, 0.5), type: 'lowpass', f: 2600, to: 240, gl: 0.25, d: 0.32, g: 0.7 }); // Fels bricht
  v.noise({ c: 'brown', type: 'lowpass', f: 160, a: 0.01, d: 0.6, g: 0.6 });
  v.noise({ c: 'crackle', rate: rnd(0.7, 1.2), f: rnd(1000, 1500), q: 0.8, at: 0.05, a: 0.03, d: 0.55, g: 0.9, w: 1 }); // Brocken
};

S.meteor = (v) => {
  v.wet(0.2);
  const D = 0.8, f = rnd(2200, 2700);
  v.tone({ f, to: f * 0.2, gl: D, vib: 9, vibTo: 22, vibD: 0.02, a: D * 0.8, d: 0.05, g: 0.3, w: 1 });
  v.tone({ type: 'triangle', f: f * 0.5, to: f * 0.1, gl: D, a: D * 0.85, d: 0.05, g: 0.15 });
  v.noise({ f: f * 1.2, to: f * 0.25, gl: D, q: 5, a: D * 0.85, d: 0.05, g: 0.5 }); // Luft pfeift mit
  v.noise({ c: 'brown', type: 'lowpass', f: 200, to: 500, a: D * 0.9, d: 0.04, g: 0.3 });
};

S.geyser = (v) => {
  v.wet(0.2);
  v.tone({ f: 80, pts: [[0.07, 170], [0.2, 55]], d: 0.25, g: 0.7 }); // "Blorp"
  v.noise({ f: 1100, to: rnd(4200, 5200), gl: 0.1, q: 0.9, a: 0.03, d: 0.25, g: 0.5 });
  v.noise({ type: 'highpass', f: 2600, at: 0.06, a: 0.05, d: rnd(0.6, 0.8), g: 0.3, w: 1 }); // Zischfahne
  v.noise({ c: 'crackle', rate: rnd(1.5, 2.5), type: 'highpass', f: 1800, at: 0.05, d: 0.6, g: 0.8 });
  v.noise({ c: 'brown', type: 'lowpass', f: 220, a: 0.02, d: 0.5, g: 0.6 });
};

S.geode = (v) => {
  v.wet(0.4);
  v.noise({ type: 'highpass', f: 2400, d: 0.02, g: 0.8 }); // Knack
  v.noise({ dst: v.drive('hard', 3, 0.45), rate: 0.4, f: 1500, to: 400, gl: 0.08, q: 0.9, d: 0.13, g: 0.5 });
  v.tone({ f: 170, to: 75, gl: 0.06, d: 0.15, g: 0.6 });
  // Schauer aus Glockentönen der Leiter, im Mittel fallend, dichter am Anfang
  const n = v.lite ? 6 : 10 + ((Math.random() * 5) | 0);
  for (let i = 0; i < n; i++) {
    const at = 0.06 + Math.pow(i / n, 1.3) * 0.85 + rnd(0, 0.03);
    const idx = Math.round((1 - i / n) * 6 + rnd(0, 3));
    v.note(i % 3 ? 'glass' : 'bell', v.lad(84, 0, 12, idx), at, rnd(0.3, 0.5), 0.17 * (1 - (0.4 * i) / n));
  }
  glitter(v, 0.05, 1.0, rnd(6500, 8500), 0.7);
};

S.keyGet = (v) => {
  v.wet(0.3);
  const ds = [1, 3, 5, 8, 10];
  ds.forEach((d, i) => {
    const last = i === ds.length - 1;
    v.note('pluck', v.hz(d, 4), i * 0.07, last ? 0.5 : 0.14, 0.3);
    v.note('bell', v.hz(d, 5), i * 0.07, last ? 0.6 : 0.2, 0.16);
  });
  const T = 0.28;
  v.note('chime', v.hz(12, 5), T, 0.6, 0.14);
  v.tone({ f: v.hz(1, 2) * 1.5, to: v.hz(1, 2), gl: 0.04, raw: 1, at: T, d: 0.3, g: 0.45 });
  glitter(v, T, 0.5, 7500, 0.5);
};

S.relic = (v) => {
  v.wet(0.5);
  // langsam anschwellend und schwebend: Grundton doppelt (leicht verstimmt), Quinte, None
  for (const [d, det] of [[1, -5], [1, 6], [5, 4], [9, -4]]) {
    v.tone({ f: v.hz(d, 4), det, mus: 1, a: 0.45, h: 0.2, d: 0.9, g: 0.16, w: 1 });
  }
  v.fm({ f: v.hz(5, 5), mus: 1, r: 1.5, i: 0.3, i2: 2.5, id: 0.7, a: 0.5, d: 1.0, g: 0.08, w: 1 }); // Oberton öffnet sich
  v.tone({ f: v.hz(1, 3), mus: 1, a: 0.3, h: 0.3, d: 0.8, g: 0.2 });
  v.note('glass', v.hz(1, 6) * Math.pow(2, 0.5), 0.55, 0.6, 0.08); // Tritonus blitzt auf: das Geheimnisvolle
  v.note('glass', v.hz(8, 6), 0.8, 0.7, 0.1);
  glitter(v, 0.3, 1.2, rnd(7000, 9000), 0.35);
};

S.gateOpen = (v) => {
  v.wet(0.35);
  const D = 1.05;
  // Stein schleift über Stein …
  v.noise({ c: 'brown', type: 'lowpass', f: 190, am: 13, amD: 0.5, a: 0.1, h: D - 0.3, d: 0.25, g: 0.9 });
  v.noise({ dst: v.drive('hard', 2.5, 0.4), c: 'crackle', rate: 0.6, type: 'lowpass', f: 700, a: 0.1, h: D - 0.3, d: 0.25, g: 1 });
  v.noise({ c: 'crackle', rate: 1.2, f: 1500, q: 0.8, a: 0.2, h: D - 0.4, d: 0.2, g: 0.5, w: 1 });
  v.tone({ f: 48, to: 62, gl: D, am: 9, amD: 0.4, a: 0.1, h: D - 0.3, d: 0.2, g: 0.6, dst: v.drive('warm', 2, 0.6) });
  // … schlägt an …
  v.tone({ f: 100, to: 38, gl: 0.15, at: D, d: 0.5, g: 0.9 });
  v.noise({ dst: v.drive('hard', 2, 0.5), type: 'lowpass', f: 1800, to: 200, gl: 0.2, at: D, d: 0.3, g: 0.5 });
  // … und der Akkord löst auf
  for (const d of [1, 5, 8, 10]) v.note('brass', v.hz(d, 3), D, 0.35, 0.2);
  v.note('bell', v.hz(12, 5), D, 0.6, 0.14);
  v.note('chime', v.hz(8, 5), D, 0.55, 0.14);
};

S.chest = (v) => {
  v.wet(0.3);
  // Knarren: schmal gefilterter Sägezahn mit Ruck-Gleit-Modulation
  const f = rnd(150, 190);
  v.tone({ type: 'sawtooth', f, pts: [[0.12, f * 1.25], [0.2, f * 1.15], [0.3, f * 1.7]], am: 34, amTo: 55, amD: 0.9, ft: 'bandpass', lp: 900, lpTo: 1700, lpGl: 0.3, q: 9, a: 0.03, h: 0.2, d: 0.08, g: 1.4 });
  v.noise({ f: 2200, q: 2, at: 0.3, d: 0.02, g: 0.4 }); // Riegel
  v.tone({ f: 300, to: 160, gl: 0.03, at: 0.3, d: 0.05, g: 0.4 });
  const T = 0.34;
  [5, 8, 10, 12, 15, 17].forEach((d, i) => v.note('glass', v.hz(d, 5), T + i * 0.04, 0.4, 0.18));
  for (const d of [1, 5, 10]) v.note('chime', v.hz(d, 4), T, 0.5, 0.14);
  glitter(v, T, 0.6, rnd(6500, 8500), 0.7);
  v.noise({ f: 2500, to: 8000, gl: 0.2, q: 2, at: T, a: 0.1, d: 0.3, g: 0.12, w: 1 });
};

// ---- Boss -----------------------------------------------------------------
S.bossRoar = (v) => {
  v.wet(0.4);
  const D = 1.5, f = rnd(62, 74);
  const cr = v.drive('hard', 2.4, 0.5, true);
  const pts = [[0.25, f * 1.45], [0.9, f * 1.2], [D, f * 0.7]];
  // Stimmbänder: rauer Sägezahn durch zwei wandernde Formanten (Maul geht auf und zu)
  for (const [f1, f2, q, g] of [[320, 760, 3, 0.9], [900, 1500, 4, 0.5]]) {
    v.tone({ dst: cr, type: 'sawtooth', f, pts, am: rnd(24, 30), amTo: 19, amD: 0.7, ft: 'bandpass', lp: f1, lpPts: [[0.3, f2], [D, f1 * 0.8]], q, a: 0.1, h: D - 0.75, d: 0.6, g });
  }
  v.tone({ type: 'square', f: f * 0.5, pts: pts.map(([t, x]) => [t, x * 0.5]), am: 27, amD: 0.5, lp: 260, a: 0.08, h: D - 0.7, d: 0.55, g: 0.55 });
  v.noise({ dst: cr, c: 'pink', f: 500, pts: [[0.3, 1500], [D, 500]], q: 1, am: 31, amD: 0.6, a: 0.12, h: D - 0.8, d: 0.6, g: 0.5 }); // Atem
  v.noise({ c: 'brown', type: 'lowpass', f: 140, a: 0.1, h: D - 0.7, d: 0.6, g: 0.7 }); // der Boden bebt
};

S.bossHit = (v) => {
  v.wet(0.25);
  const cr = v.drive('hard', 2.6, 0.5);
  v.tone({ f: 135, to: 44, gl: 0.12, d: 0.34, g: 1, dst: v.drive('warm', 1.6, 0.8) });
  v.fm({ dst: cr, f: rnd(88, 102), r: 1.414, i: 6, i2: 0.4, id: 0.15, d: 0.38, g: 0.4 }); // Panzerplatte
  v.noise({ dst: cr, c: 'crackle', rate: 0.7, f: 700, q: 2, a: 0.01, d: 0.3, g: 1.2 }); // Mahlen
  v.noise({ dst: cr, rate: 0.4, type: 'lowpass', f: 2200, to: 300, gl: 0.12, d: 0.16, g: 0.6 });
  v.noise({ type: 'highpass', f: 3000, d: 0.012, g: 0.4 });
  v.partials(rnd(300, 340), [[1, 1, 1], [2.32, 0.5, 0.7], [4.25, 0.25, 0.5]], { d: 0.3, g: 0.1, w: 1 });
};

S.bossPhase = (v) => {
  v.wet(0.4);
  const root = v.mhz(1, 2);
  const timp = (at, g) => v.tone({ f: root * 2, to: root, gl: 0.06, raw: 1, at, d: 0.6, g, dst: v.drive('warm', 1.5, 0.8) });
  timp(0, 0.8);
  v.noise({ dst: v.drive('hard', 2, 0.5), c: 'pink', type: 'lowpass', f: 3000, to: 250, gl: 0.3, d: 0.5, g: 0.5 });
  // Blechcluster in Moll plus Tritonus: harter Einsatz (sfz), zurück, dann anschwellen
  for (const s of [0, 7, 12, 15, 18]) {
    const f = root * Math.pow(2, s / 12);
    v.tone({ type: 'sawtooth', f, raw: 1, det: rpm(10), a: 0.02, d: 0.35, g: 0.2, lp: f * 5, lpTo: f * 1.5, q: 1.5, w: 1 });
    v.tone({ type: 'sawtooth', f, raw: 1, det: rpm(10), at: 0.3, a: 0.75, d: 0.5, g: 0.2, lp: f * 1.5, lpTo: f * 6, lpGl: 0.75, q: 1.5, w: 1 });
  }
  v.noise({ f: 300, to: 3000, gl: 0.75, q: 1.5, at: 0.3, a: 0.75, d: 0.1, g: 0.2 });
  timp(1.05, 0.6);
  v.noise({ type: 'highpass', f: 5000, at: 1.05, a: 0.01, d: 0.6, g: 0.15, w: 1 }); // Becken am Höhepunkt
};

S.bossDie = (v) => {
  v.wet(0.4);
  // Kaskade kleiner Explosionen, die sich zum großen Knall steigert …
  [0, 0.26, 0.5, 0.78, 1.05].forEach((at, i) => boom(v, at + rnd(0, 0.04), rnd(0.55, 0.75), 0.45 + i * 0.05, true));
  boom(v, 1.35, 1.15, 1);
  // … und dann der Triumph
  const T = 1.45;
  for (const d of [1, 5, 8, 10]) v.note('brass', v.hz(d, 3), T, 0.85, 0.22);
  for (const d of [1, 5]) v.note('saw', v.hz(d, 2), T, 0.85, 0.16);
  [8, 10, 12, 15].forEach((d, i) => v.note('glass', v.hz(d, 5), T + i * 0.07, 0.8, 0.16));
  v.note('bell', v.hz(15, 5), T + 0.28, 0.75, 0.2);
  glitter(v, T, 1.0, rnd(6500, 8500), 0.6);
};

// ---- Ereignisse und Reise -------------------------------------------------
S.eventStart = (v) => {
  v.wet(0.3);
  v.noise({ f: 600, to: 4500, gl: 0.16, q: 2, a: 0.14, d: 0.06, g: 0.2 });
  for (const [d, at, len] of [[5, 0, 0.07], [5, 0.09, 0.07], [8, 0.18, 0.1], [10, 0.31, 0.4]]) {
    v.note('brass', v.hz(d, 4), at, len, 0.3);
    v.note('bell', v.hz(d, 5), at, len + 0.15, 0.16);
  }
  for (const d of [1, 5]) v.note('saw', v.hz(d, 3), 0.31, 0.4, 0.14);
  glitter(v, 0.31, 0.4, 7000, 0.4);
};

S.eventEnd = (v) => {
  v.wet(0.3);
  v.note('chime', v.hz(pick([3, 5]), 5), 0, 0.2, 0.28);
  v.note('chime', v.hz(1, 5), 0.12, 0.5, 0.32);
  v.note('soft', v.hz(1, 4), 0.12, 0.45, 0.2);
  v.note('soft', v.hz(5, 4), 0.12, 0.45, 0.14);
};

S.buff = (v) => {
  v.wet(0.3);
  const f0 = rnd(280, 340);
  v.tone({ f: f0, to: f0 * 4, gl: 0.26, a: 0.02, d: 0.28, g: 0.22, lp: 3000 }); // "Whoop"
  for (let i = 0; i < 8; i++) v.note('glass', v.lad(72, i, 12), 0.02 + i * 0.03, 0.14, 0.2); // Perlenkette nach oben
  const T = 0.28;
  for (const d of [1, 5, 8, 10]) v.note('chime', v.hz(d, 5), T, 0.4, 0.14);
  glitter(v, T, 0.35, 7500, 0.4);
};

S.drone = (v) => {
  v.wet(0.15);
  const n = 2 + ((Math.random() * 2) | 0), base = rnd(1200, 1500);
  for (let i = 0; i < n; i++) {
    const f = base * pick([1, 1.26, 1.5, 0.84]), at = i * 0.085;
    const pts = [[0.03, f * 1.12], [0.06, f]];
    v.tone({ type: 'square', f, pts, at, a: 0.004, h: 0.03, d: 0.03, g: 0.14, lp: 3500 });
    v.tone({ f, pts, at, a: 0.004, h: 0.03, d: 0.03, g: 0.3 });
  }
  v.noise({ f: 2500, to: 4000, gl: 0.2, q: 6, a: 0.05, d: 0.2, g: 0.2 }); // Servo
};

S.liftStart = (v) => {
  v.wet(0.25);
  const cr = v.drive('hard', 2.4, 0.5);
  for (const [at, g] of [[0, 1], [0.13, 0.6]]) {
    // Verriegelung rastet ein
    v.tone({ f: 105, to: 52, gl: 0.06, at, d: 0.16, g: 0.8 * g });
    v.fm({ dst: cr, f: rnd(170, 210), r: 1.47, i: 4, i2: 0.3, id: 0.05, at, d: 0.14, g: 0.35 * g });
    v.noise({ type: 'highpass', f: 2500, at, d: 0.012, g: 0.4 * g });
  }
  // Motor läuft hoch: Tonhöhe, Zahnradtakt und Filter steigen gemeinsam
  const D = 1.3, T = 0.2;
  v.tone({ type: 'sawtooth', f: 38, to: 175, gl: D, am: 11, amTo: 48, amD: 0.5, lp: 300, lpTo: 1900, lpGl: D, q: 1.5, at: T, a: 0.25, h: D - 0.45, d: 0.25, g: 0.4 });
  v.tone({ type: 'square', f: 19, to: 87, gl: D, lp: 200, lpTo: 600, lpGl: D, at: T, a: 0.25, h: D - 0.45, d: 0.25, g: 0.25 });
  v.tone({ f: 280, to: 1350, gl: D, at: T, a: 0.4, h: D - 0.6, d: 0.25, g: 0.07, w: 1 });
  v.noise({ c: 'pink', f: 400, to: 2600, gl: D, q: 1.2, at: T, a: 0.5, h: D - 0.7, d: 0.25, g: 0.2, w: 1 });
};

S.rocket = (v) => {
  v.wet(0.3);
  const D = 3;
  const cr = v.drive('hard', 2.2, 0.5, true);
  v.noise({ type: 'highpass', f: 1500, d: 0.02, g: 0.6 }); // Zündung
  v.tone({ f: 140, to: 40, gl: 0.25, d: 0.6, g: 0.9, dst: v.drive('warm', 1.5, 0.8) });
  // Triebwerk: flatterndes Rauschen, dessen Filter sich öffnet
  v.noise({ dst: cr, c: 'pink', type: 'lowpass', f: 350, pts: [[1.2, 2800], [D, 900]], q: 0.7, am: 23, amD: 0.35, a: 0.5, h: 1.5, d: 1.0, g: 0.8 });
  v.noise({ c: 'brown', type: 'lowpass', f: 160, pts: [[1.5, 260], [D, 120]], a: 0.4, h: 1.6, d: 1.0, g: 0.9 });
  v.noise({ dst: cr, c: 'crackle', rate: 1.6, f: 1400, to: 2400, gl: D, q: 0.7, a: 0.6, h: 1.4, d: 1.0, g: 0.8 }); // Abgasknattern
  v.tone({ dst: cr, type: 'sawtooth', f: 44, pts: [[1.5, 70], [D, 95]], am: 17, amD: 0.5, lp: 400, a: 0.4, h: 1.6, d: 1.0, g: 0.4 });
  v.noise({ f: 2000, to: 6000, gl: D, q: 1, a: 1.0, h: 1.0, d: 1.0, g: 0.14, w: 1 }); // wird heller: sie hebt ab
};

// ---------------------------------------------------------------------------
// Tabelle: Name → [Funktion, Pegel, Mindestabstand (s), Priorität, max. gleichzeitig]
// Priorität 0 = Massenklänge (dürfen verdrängt werden), 2 = wichtig (nie von Massenware verdrängt).
const DEFS = {
  hit: [S.hit, 0.55, 0.04, 0, 5],
  break: [S.break, 0.9, 0.025, 0, 10],
  tooHard: [S.tooHard, 0.8, 0.08, 1, 3],
  pickup: [S.pickup, 0.7, 0.03, 0, 8],
  cargoFull: [S.cargoFull, 0.8, 0.3, 1, 2],
  regrow: [S.regrow, 0.3, 0.05, 0, 4],
  unload: [S.unload, 0.75, 0.03, 0, 8],
  smelt: [S.smelt, 0.7, 0.08, 0, 4],
  coinSpawn: [S.coinSpawn, 0.55, 0.03, 0, 6],
  coin: [S.coin, 0.65, 0.03, 0, 8],
  pay: [S.pay, 0.6, 0.03, 0, 8],
  buy: [S.buy, 1, 0.15, 2, 2],
  denied: [S.denied, 0.8, 0.15, 1, 2],
  uiClick: [S.uiClick, 0.6, 0.03, 1, 3],
  uiOpen: [S.uiOpen, 0.7, 0.08, 1, 2],
  uiClose: [S.uiClose, 0.7, 0.08, 1, 2],
  questStep: [S.questStep, 0.9, 0.15, 2, 2],
  questDone: [S.questDone, 1, 0.3, 2, 2],
  comboMilestone: [S.comboMilestone, 1, 0.2, 2, 2],
  comboLost: [S.comboLost, 0.7, 0.2, 1, 2],
  moduleGet: [S.moduleGet, 1, 0.3, 2, 2],
  worldIntro: [S.worldIntro, 1, 0.5, 2, 1],
  turboReady: [S.turboReady, 0.85, 0.3, 1, 2],
  turboStart: [S.turboStart, 1, 0.3, 2, 2],
  turboEnd: [S.turboEnd, 0.8, 0.3, 1, 2],
  enemyAlert: [S.enemyAlert, 0.7, 0.08, 1, 3],
  enemyHit: [S.enemyHit, 0.8, 0.04, 1, 5],
  enemyDie: [S.enemyDie, 0.85, 0.05, 1, 4],
  enemyShoot: [S.enemyShoot, 0.6, 0.05, 1, 4],
  chargerWindup: [S.chargerWindup, 0.8, 0.15, 1, 3],
  chargerDash: [S.chargerDash, 0.8, 0.1, 1, 3],
  hurt: [S.hurt, 0.95, 0.1, 2, 2],
  lowHp: [S.lowHp, 0.6, 0.2, 1, 2],
  shieldBlock: [S.shieldBlock, 0.85, 0.06, 1, 3],
  shieldReady: [S.shieldReady, 0.75, 0.3, 1, 2],
  destroyed: [S.destroyed, 1, 0.5, 2, 1],
  respawn: [S.respawn, 0.9, 0.5, 2, 1],
  repair: [S.repair, 0.55, 0.05, 0, 4],
  laser: [S.laser, 0.65, 0.05, 1, 5],
  explosion: [S.explosion, 1.15, 0.06, 2, 4],
  telegraph: [S.telegraph, 0.7, 0.06, 1, 3],
  impact: [S.impact, 1, 0.06, 1, 4],
  meteor: [S.meteor, 0.7, 0.08, 1, 4],
  geyser: [S.geyser, 0.85, 0.1, 1, 3],
  geode: [S.geode, 0.95, 0.2, 2, 2],
  keyGet: [S.keyGet, 1, 0.3, 2, 2],
  relic: [S.relic, 0.95, 0.5, 2, 2],
  gateOpen: [S.gateOpen, 1, 0.5, 2, 1],
  chest: [S.chest, 0.95, 0.3, 2, 2],
  bossRoar: [S.bossRoar, 1.1, 0.4, 2, 2],
  bossHit: [S.bossHit, 1, 0.07, 1, 4],
  bossPhase: [S.bossPhase, 1.05, 0.5, 2, 1],
  bossDie: [S.bossDie, 1.1, 1, 2, 1],
  eventStart: [S.eventStart, 0.95, 0.3, 2, 2],
  eventEnd: [S.eventEnd, 0.8, 0.3, 1, 2],
  buff: [S.buff, 0.9, 0.2, 1, 2],
  drone: [S.drone, 0.6, 0.15, 1, 2],
  liftStart: [S.liftStart, 0.95, 0.5, 2, 1],
  rocket: [S.rocket, 1.1, 1, 2, 1],
};

export const SFX_NAMES = Object.keys(DEFS);

const MAX_VOICES = 28;
const warned = new Set();

// Verwaltet die klingenden One-Shots eines Rigs: Mindestabstände, Dichte-
// abhängige Lautstärke und die Stimmenobergrenze. Arbeitet nur mit übergebenen
// Zeitpunkten und ist damit auch offline (für die Tests) benutzbar.
export class SfxPlayer {
  constructor(rig) {
    this.rig = rig;
    this.active = [];
    this.lastAt = new Map();
  }

  // raw = true umgeht Abstände und Obergrenzen (nur für den Begrenzer-Härtetest).
  trigger(name, opts, when, raw = false) {
    const def = DEFS[name];
    if (!def) {
      if (!warned.has(name)) {
        warned.add(name);
        console.warn(`[audio] unbekannter Klang "${name}"`);
      }
      return false;
    }
    const [fn, gain, gap, prio, maxSame] = def;
    const t = when;
    const p = opts || {};
    let dense = 0;

    if (!raw) {
      const last = this.lastAt.get(name);
      if (last !== undefined && t - last < gap && t >= last) return false;

      this.active = this.active.filter((a) => a.v.end > t);
      let same = 0, oldestSame = null;
      for (const a of this.active) {
        if (a.name !== name) continue;
        same++;
        if (t - a.t < 0.15) dense++;
        if (!oldestSame || a.t < oldestSame.t) oldestSame = a;
      }
      if (same >= maxSame && oldestSame) this._steal(oldestSame, t);
      if (this.active.length >= MAX_VOICES) {
        // Platz schaffen: die älteste Stimme der niedrigsten Priorität weicht.
        // Ist alles Klingende wichtiger als die Anfrage, fällt die Anfrage weg.
        let victim = null;
        for (const a of this.active) {
          if (a.prio > prio) continue;
          if (!victim || a.prio < victim.prio || (a.prio === victim.prio && a.t < victim.t)) victim = a;
        }
        if (!victim) return false;
        this._steal(victim, t);
      }
    }
    this.lastAt.set(name, t);

    const o = {
      // Im dichten Hagel wird jede Stimme leiser, die Summe bleibt ein sattes Rauschen.
      vol: clamp(num(p.vol, 1), 0, 2) / (1 + 0.16 * dense),
      pitch: clamp(num(p.pitch, 1), 0.25, 4),
      pan: clamp(num(p.pan, 0), -1, 1),
      step: Math.max(0, num(p.step, 0) | 0),
      mat: MATERIALS.includes(p.mat) ? p.mat : 'rock',
      world: clamp(num(p.world, this.rig.world) | 0, 0, 4),
      level: clamp(num(p.level, 1) | 0, 1, 4),
      lite: dense >= 3 || this.active.length > 18,
    };
    const v = new Voice(this.rig, t, o, gain);
    fn(v, o);
    v.finish();
    if (!raw) this.active.push({ name, v, t, prio });
    return true;
  }

  _steal(a, t) {
    a.v.kill(t);
    this.active.splice(this.active.indexOf(a), 1);
  }

  stopAll(t) {
    for (const a of this.active) a.v.kill(t);
    this.active.length = 0;
  }
}
