// Gemeinsame Bausteine der Klangerzeugung: Zufall, Tonarten, Rauschpuffer,
// Hall-Impulsantwort, Kennlinien und die Master-Kette ("Rig").
// Alles hier ist kontextunabhängig geschrieben: dieselben Funktionen bauen die
// Kette für den echten AudioContext und für den OfflineAudioContext der Tests.

export const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const rpm = (x) => (Math.random() * 2 - 1) * x; // ±x
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mod = (n, m) => ((n % m) + m) % m;
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);

export const MAJ = [0, 2, 4, 5, 7, 9, 11];
export const PENT = [0, 2, 4, 7, 9];

// Tonart je Welt. `tonic`/`scale` gehören zum Musikthema. `happy` ist der Grundton
// der Dur-Pentatonik, die vollständig in dieser Skala liegt: darauf laufen alle
// Tonleitern und Jingles der Effekte, damit Münzen, Brüche und Fanfaren immer
// zur Musik passen (auch in den Moll-Welten klingen Belohnungen dadurch hell).
export const WORLD_KEYS = [
  { tonic: 7, scale: [0, 2, 4, 5, 7, 9, 11], happy: 7 }, // 0 Rostcanyon: G-Dur
  { tonic: 2, scale: [0, 2, 3, 5, 7, 9, 10], happy: 5 }, // 1 Kristallhöhle: D-dorisch → F-Pentatonik
  { tonic: 4, scale: [0, 1, 3, 5, 7, 8, 10], happy: 7 }, // 2 Magmaschlund: E-phrygisch → G-Pentatonik
  { tonic: 2, scale: [0, 2, 4, 6, 7, 9, 11], happy: 2 }, // 3 Frostgipfel: D-lydisch → D-Pentatonik
  { tonic: 9, scale: [0, 2, 3, 5, 7, 8, 10], happy: 0 }, // 4 Asteroid X-9: a-Moll → C-Pentatonik
];

// ---------------------------------------------------------------------------
// Puffer und Kennlinien werden einmal je Abtastrate erzeugt und geteilt.
// AudioBuffer sind nicht an einen Kontext gebunden; so kosten die vielen
// Offline-Renderings der Tests keine neue Rauscherzeugung.
const cache = new Map();
const cached = (key, make) => {
  let v = cache.get(key);
  if (!v) cache.set(key, (v = make()));
  return v;
};

const NOISE_LEN = 1 << 17; // ≈ 3 s bei 44,1 kHz
const SEAM = 4096; // Überblendlänge, damit die Schleife nicht knackt

function normalize(d, peak) {
  let m = 0;
  for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
  const k = m > 0 ? peak / m : 1;
  for (let i = 0; i < d.length; i++) d[i] *= k;
}

function fillNoise(type, d, sr) {
  const n = d.length;
  if (type === 'white') {
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return;
  }
  if (type === 'crackle') {
    // Knistern: vereinzelte, kurze Rauschsplitter (≈55 pro Sekunde) mit stark
    // streuender Lautstärke. Durch Filter gejagt werden daraus Geröll, Funken,
    // Glitzern oder Eissplitter – ein Puffer, viele Texturen.
    const p = 55 / sr;
    let i = 0;
    while (i < n) {
      if (Math.random() < p) {
        const amp = Math.pow(Math.random(), 1.6) * (Math.random() < 0.5 ? -1 : 1);
        const len = 6 + ((Math.random() * 26) | 0);
        for (let j = 0; j < len && i + j < n; j++) d[i + j] += amp * (Math.random() * 2 - 1) * (1 - j / len);
        i += len;
      } else i++;
    }
    normalize(d, 0.98);
    return;
  }
  // Rosa und braunes Rauschen mit Vorlauf erzeugen und das Ende in den Anfang blenden.
  const raw = new Float32Array(n + SEAM);
  if (type === 'pink') {
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < raw.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      raw[i] = b0 + b1 + b2 + w * 0.1848;
    }
  } else {
    let b = 0;
    for (let i = 0; i < raw.length; i++) {
      b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      raw[i] = b;
    }
  }
  for (let i = 0; i < n; i++) d[i] = raw[i];
  for (let i = 0; i < SEAM; i++) {
    const x = i / SEAM;
    d[i] = raw[i] * Math.sqrt(x) + raw[n + i] * Math.sqrt(1 - x);
  }
  normalize(d, 0.98);
}

export function noiseBuffer(ctx, type) {
  return cached(type + '@' + ctx.sampleRate, () => {
    const buf = ctx.createBuffer(1, NOISE_LEN, ctx.sampleRate);
    fillNoise(type, buf.getChannelData(0), ctx.sampleRate);
    return buf;
  });
}

// Hall: künstliche Impulsantwort (1,15 s), exponentiell abklingendes Rauschen,
// das mit der Zeit dunkler wird, plus ein paar frühe Reflexionen. Wird einmal
// gebaut und von allen Stimmen über einen Send geteilt.
function reverbBuffer(ctx) {
  const sr = ctx.sampleRate;
  return cached('ir@' + sr, () => {
    const len = Math.floor(sr * 1.15);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const decay = Math.pow(10, (-3 * t) / 1.05);
        const a = 0.72 * Math.exp(-t * 3) + 0.1; // Tiefpass schließt sich über die Zeit
        lp += (Math.random() * 2 - 1 - lp) * a;
        d[i] = lp * decay * Math.min(1, t / 0.01);
      }
      for (let k = 0; k < 7; k++) {
        const t = 0.006 + Math.random() * 0.07;
        d[Math.floor(t * sr)] += (Math.random() < 0.5 ? -1 : 1) * (0.9 - t * 6);
      }
      const fade = Math.floor(sr * 0.06);
      for (let i = 0; i < fade; i++) d[len - 1 - i] *= i / fade;
    }
    return buf;
  });
}

// Ausgangsbegrenzer: bis KNEE linear, darüber weich gegen CEILING. Die Kennlinie
// deckt Eingänge bis ±LIMIT_RANGE ab (davor sitzt ein Gain von 1/LIMIT_RANGE);
// was noch lauter ist, bleibt hart bei CEILING. Der Ausgang kann CEILING daher
// nie überschreiten – egal wie viele Stimmen gleichzeitig spielen.
const LIMIT_RANGE = 4;
const KNEE = 0.6;
export const CEILING = 0.93;

function limiterCurve() {
  return cached('limit', () => {
    const n = 8193;
    const c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = ((i / (n - 1)) * 2 - 1) * LIMIT_RANGE;
      const ax = Math.abs(x);
      const y = ax <= KNEE ? ax : KNEE + (CEILING - KNEE) * Math.tanh((ax - KNEE) / (CEILING - KNEE));
      c[i] = x < 0 ? -y : y;
    }
    return c;
  });
}

// Verzerrer-Kennlinien für einzelne Stimmen (Knirschen, Sättigung).
const SHAPES = {
  warm: (x) => Math.tanh(1.8 * x) / Math.tanh(1.8),
  hard: (x) => Math.tanh(5 * x),
  fold: (x) => Math.sin(x * Math.PI * 1.5),
};
export function shapeCurve(kind) {
  return cached('shape:' + kind, () => {
    const n = 1025;
    const c = new Float32Array(n);
    const fn = SHAPES[kind] || SHAPES.warm;
    for (let i = 0; i < n; i++) c[i] = fn((i / (n - 1)) * 2 - 1);
    return c;
  });
}

// Grundpegel der Busse bei Reglerstellung 1.
const TRIM = { sfx: 0.62, music: 0.4, amb: 0.5, reverb: 0.8 };

// Baut die komplette Ausgangskette für einen beliebigen (Offline-)AudioContext:
//   sfx / music / amb → master → Kompressor → weicher Begrenzer → out → Ziel
// plus ein geteilter Faltungshall, den jeder Bus über einen eigenen Send speist
// (so folgt auch der Hallanteil dem jeweiligen Lautstärkeregler).
export function createRig(ctx) {
  const G = (v = 1) => {
    const n = ctx.createGain();
    n.gain.value = v;
    return n;
  };
  const rig = { ctx, G, world: 0 };

  rig.out = G(1); // Pause-Blende, ganz am Ende der Kette
  rig.out.connect(ctx.destination);

  const shaper = ctx.createWaveShaper();
  shaper.curve = limiterCurve();
  shaper.connect(rig.out);
  const pre = G(1 / LIMIT_RANGE);
  pre.connect(shaper);

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -17;
  comp.knee.value = 12;
  comp.ratio.value = 5;
  comp.attack.value = 0.004;
  comp.release.value = 0.2;
  comp.connect(pre);
  rig.comp = comp;

  rig.master = G(1); // Gesamtlautstärke und Stummschaltung
  rig.master.connect(comp);

  rig.sfx = G(TRIM.sfx);
  rig.music = G(TRIM.music);
  rig.amb = G(TRIM.amb);
  rig.sfx.connect(rig.master);
  rig.music.connect(rig.master);
  rig.amb.connect(rig.master);
  rig.loops = G(1); // Dauergeräusche laufen über den Effektbus
  rig.loops.connect(rig.sfx);

  const conv = ctx.createConvolver();
  conv.buffer = reverbBuffer(ctx);
  const wet = G(TRIM.reverb);
  conv.connect(wet);
  wet.connect(rig.master);
  rig.sfxRev = G(TRIM.sfx);
  rig.musicRev = G(TRIM.music);
  rig.ambRev = G(TRIM.amb);
  rig.sfxRev.connect(conv);
  rig.musicRev.connect(conv);
  rig.ambRev.connect(conv);

  rig.noise = (type) => noiseBuffer(ctx, type);
  return rig;
}

// Reglerwerte auf die Busse legen. Quadratische Kennlinie: Stellung 0,5 ≈ −12 dB,
// das fühlt sich an einem Schieberegler natürlicher an als lineare Verstärkung.
export function applyVolumes(rig, vol, muted, instant) {
  const t = rig.ctx.currentTime;
  const set = (param, v) => {
    if (instant) param.value = v;
    else param.setTargetAtTime(v, t, 0.03);
  };
  const sq = (x) => x * x;
  set(rig.master.gain, muted ? 0 : sq(vol.master));
  set(rig.sfx.gain, TRIM.sfx * sq(vol.sfx));
  set(rig.sfxRev.gain, TRIM.sfx * sq(vol.sfx));
  set(rig.music.gain, TRIM.music * sq(vol.music));
  set(rig.musicRev.gain, TRIM.music * sq(vol.music));
  const amb = TRIM.amb * sq(vol.music) * sq(vol.ambient);
  set(rig.amb.gain, amb);
  set(rig.ambRev.gain, amb);
}
